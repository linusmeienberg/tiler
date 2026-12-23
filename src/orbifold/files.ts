/**
 * Orbifolds as files and in the browser's storage.
 *
 * "<name>.<symbol>.orbifold.svg" is a drawing of the orbifold, in pattern
 * coordinates, laid out as
 *
 *   <title>           "Orbifold *632"
 *   <metadata id="tiler-orbifold">
 *                     the orbifold as JSON (orbifold.ts: group with its patch,
 *                     where the motif lies, the strokes); the motif's picture is
 *                     not repeated there but referenced as "#orbifold-image"
 *   <style>           the look of the edges
 *   <defs>            the patch as clip path, the painting
 *   <g id="orbifold-motif">   the motif (embedded once: an SVG stays a vector
 *                     image, a photo a PNG) with the painting, clipped to the patch
 *   <g id="orbifold-edges">   the patch's edges: mirrors, and the glued ones in pairs
 *
 * Any SVG viewer shows the orbifold; tiler reads it back from the metadata.
 */
import { domainOf } from "../groups/domain";
import { baseName, fromFile, orbifoldFileName, toFile, FILE_FORMAT } from "./orbifold";
import { loadSvgPicture, rasterPicture, type AppOrbifold, type Picture } from "./picture";
import { buildTile, el } from "./svg";
import { saveFile } from "../shared/savefile";

const AUTOSAVE_KEY = "tiler.orbifold";
/** Where the motif's picture is, as the metadata refers to it. */
const IMAGE_REF = "#orbifold-image";

/** The name the orbifold was last opened or saved under (offered when saving again). */
let currentName = "orbifold";

/** The name to offer for the orbifold: that of the picture it is found in (a file's name without its endings). */
export function nameOrbifoldAfter(file: string): void {
  const name = file.replace(/^.*[\\/]/, "").replace(/(\.[a-z0-9]{1,12})+$/i, "").trim();
  if (name) currentName = name;
}

export function encodePicture(p: Picture): string {
  return p.url();
}

/** A picture from a data URL: an SVG stays a vector image, anything else becomes a raster. */
async function loadPicture(url: string): Promise<Picture> {
  if (/^data:image\/svg\+xml/i.test(url)) return loadSvgPicture(url);
  return rasterPicture(await loadCanvas(url));
}

function loadCanvas(url: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d")!.drawImage(img, 0, 0);
      resolve(c);
    };
    img.onerror = () => reject(new Error("Das Bild in der Datei ist beschädigt."));
    img.src = url;
  });
}

export const decodePicture = loadPicture;

/** Whether a file is an orbifold, by its name. */
export const isOrbifoldFile = (name: string): boolean => /\.orbifold\.svg$/i.test(name);

/** The orbifold as an SVG document (see above); null while it has no group. */
export function orbifoldSvg(m: AppOrbifold): string | null {
  if (!m.group) return null;
  const { patch } = m.group;
  const D = patch.polygon;
  const xs = D.map((p) => p.x);
  const ys = D.map((p) => p.y);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const margin = 0.05 * size;
  const frame = { x: Math.min(...xs) - margin, y: Math.min(...ys) - margin, w: Math.max(...xs) - Math.min(...xs) + 2 * margin, h: Math.max(...ys) - Math.min(...ys) + 2 * margin };
  // About 600 pixels across, whatever the units of the pattern.
  const scale = 600 / Math.max(frame.w, frame.h);
  const unit = size / 300;
  const n = (x: number): number => +x.toFixed(6);

  const svg = el("svg", { xmlns: "http://www.w3.org/2000/svg", width: n(frame.w * scale), height: n(frame.h * scale), viewBox: `${n(frame.x)} ${n(frame.y)} ${n(frame.w)} ${n(frame.h)}` });
  const title = el("title");
  title.textContent = `Orbifold ${patch.conway}`;
  const meta = el("metadata", { id: "tiler-orbifold" });
  const data = toFile(m, () => IMAGE_REF);
  meta.textContent = JSON.stringify(data);
  const style = el("style");
  style.textContent = [
    `.edge { fill: none; stroke-width: ${n(2 * unit)}; stroke-linecap: round }`,
    `.edge.mirror { stroke: #2563eb; stroke-width: ${n(3 * unit)} }`,
    `.edge.glued { stroke: #57534e; stroke-dasharray: ${n(6 * unit)} ${n(4 * unit)} }`,
  ].join("\n");
  const built = buildTile({ patch, picture: m.motif, strokes: m.strokes }, "orbifold", 0, m.motif ? m.motif.image.url() : null, false);
  const defs = el("defs");
  defs.append(...built.defs);
  // Edges: each with its role; a glued pair shares a number.
  const edges = el("g", { id: "orbifold-edges" });
  domainOf(patch).edges.forEach((e, i) => {
    const [a, b] = [D[i], D[(i + 1) % D.length]];
    const line = el("path", { class: `edge ${e.kind}`, d: `M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}` });
    if (e.kind === "glued") {
      line.setAttribute("data-pair", String(e.pair));
      line.setAttribute("data-via", String(e.via));
    }
    edges.append(line);
  });
  svg.append(title, meta, style, defs, built.tile, edges);
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(svg);
}

/** Save the orbifold as "<name>.<symbol>.orbifold.svg" – with a save dialog where the browser has one. */
export async function saveOrbifoldFile(m: AppOrbifold): Promise<void> {
  const svg = orbifoldSvg(m);
  if (!svg || !m.group) throw new Error("Der Orbifold ist leer.");
  const saved = await saveFile(new Blob([svg], { type: "image/svg+xml" }), {
    name: orbifoldFileName(currentName, m.group.patch.conway).replace(/\.orbifold\.svg$/, ""),
    ending: ".orbifold.svg",
    description: "tiler-Orbifold (SVG)",
  });
  if (saved) currentName = baseName(saved);
}

/** Read an orbifold from a file the user picked; throws an Error with a message for the user. */
export async function openOrbifoldFile(file: File): Promise<AppOrbifold> {
  const m = await readOrbifold(await file.text());
  currentName = baseName(file.name);
  return m.group ? { ...m, group: { ...m.group, origin: "file" } } : m;
}

/** The orbifold in an SVG document saved by tiler; throws an Error with a message for the user. */
export async function readOrbifold(text: string): Promise<AppOrbifold> {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  if (doc.querySelector("parsererror")) throw new Error("Die Datei ist kein lesbares SVG.");
  const meta = doc.getElementById("tiler-orbifold")?.textContent;
  if (!meta) throw new Error(`Die Datei enthält keinen Orbifold (erwartet: ein mit tiler gespeichertes »name.symbol.orbifold.svg«).`);
  let data: { format?: string; motif?: { image?: string } | null };
  try {
    data = JSON.parse(meta);
  } catch {
    throw new Error("Die Orbifold-Daten in der Datei sind beschädigt.");
  }
  if (data.format !== FILE_FORMAT) throw new Error("Die Datei ist kein tiler-Orbifold.");
  // The motif is embedded once, as the image the metadata points to.
  const ref = data.motif?.image;
  if (data.motif && typeof ref === "string" && ref.startsWith("#")) {
    const image = doc.getElementById(ref.slice(1));
    const href = image?.getAttribute("href") ?? image?.getAttributeNS("http://www.w3.org/1999/xlink", "href");
    if (!href) throw new Error("Das Motiv fehlt in der Datei.");
    data.motif.image = href;
  }
  return fromFile(data, decodePicture);
}

/** Keep the current orbifold in the browser (best effort: storage may be full or unavailable). */
export function autosave(m: AppOrbifold): void {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(toFile(m, encodePicture)));
  } catch {
    /* quota or no storage: the next save will try again */
  }
}

export async function restore(): Promise<AppOrbifold | null> {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    return raw ? await fromFile(JSON.parse(raw), decodePicture) : null;
  } catch {
    return null;
  }
}

