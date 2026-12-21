/**
 * The mosaic in the browser: saving it as a picture file and opening it again
 * (design doc O5), and keeping the current mosaic across reloads.
 *
 * File formats:
 * - "<name>.<symbol>.tiling.png" – an ordinary PNG showing the pattern (a
 *   seamless tile where the translations allow one), painting baked in, with
 *   the exact group inside as text. Without that text (e.g. after an image
 *   editor dropped it), group and tile are derived from the file name and the
 *   picture's size.
 * - "<name>.<symbol>.tiling.svg" – the same tile as SVG (mosaic/svg.ts): the
 *   content embedded once, the painting as paths, and the whole mosaic in
 *   <metadata> (the content referenced as "#t-content") – it opens again
 *   with the strokes as strokes.
 * Older ".tiler.json" files still open.
 */
import { normalized, transformed, translations } from "../groups/patch";
import { groupOf } from "../groups/table";
import {
  baseName,
  fromFile,
  parsePictureFileName,
  pictureFileName,
  pictureMeta,
  PNG_KEY,
  readPictureMeta,
  rectangularPeriod,
  tableGroup,
  toFile,
  type MosaicGroup,
  type Rect,
} from "./mosaic";
import { contentFromPicture, loadSvgPicture, rasterPicture, tileOf, tileRegion, type AppMosaic, type Picture } from "./picture";
import { planeDocument } from "./svg";
import { isPng, readText, withText } from "./pngtext";

const AUTOSAVE_KEY = "tiler.mosaic";

/** The name the mosaic was last opened or saved under (offered when saving again). */
let currentName = "mosaik";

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

/** The mosaic as PNG bytes with its data inside; null while it has no group. */
async function mosaicPng(m: AppMosaic): Promise<Uint8Array | null> {
  const tile = tileOf(m);
  if (!tile || !m.group) return null;
  const blob = await new Promise<Blob | null>((resolve) => tile.canvas.toBlob(resolve, "image/png"));
  if (!blob) return null;
  const png = new Uint8Array(await blob.arrayBuffer());
  return withText(png, PNG_KEY, JSON.stringify(pictureMeta(m.group, tile.rect, tile.seamless)));
}

/** Where the content of a mosaic saved as SVG is referenced in its metadata. */
const SVG_CONTENT = "#t-content";

/** The mosaic as an SVG document with its data inside; null while it has no group. */
export function mosaicSvg(m: AppMosaic): string | null {
  const region = tileRegion(m);
  if (!region || !m.group) return null;
  const href = m.content ? m.content.image.url() : null;
  return planeDocument({ patch: m.group.patch, picture: m.content, strokes: m.strokes }, region.rect, region.size.width, region.size.height, href, {
    title: `tiler-Mosaik ${m.group.patch.conway}`,
    metadata: JSON.stringify(toFile(m, () => SVG_CONTENT)),
  });
}

/**
 * Save the mosaic as "<name>.<symbol>.tiling.png" or ".svg" – with a save
 * dialog where the browser has one.
 */
export async function saveMosaicFile(m: AppMosaic, format: "png" | "svg" = "png"): Promise<void> {
  if (!m.group) throw new Error("Das Mosaik ist leer.");
  let blob: Blob;
  if (format === "svg") {
    const svg = mosaicSvg(m);
    if (!svg) throw new Error("Das Mosaik ist leer.");
    blob = new Blob([svg], { type: "image/svg+xml" });
  } else {
    const png = await mosaicPng(m);
    if (!png) throw new Error("Das Mosaik ist leer.");
    blob = new Blob([png as BlobPart], { type: "image/png" });
  }
  const suggested = pictureFileName(currentName, m.group.patch.conway, format);
  const type = format === "svg" ? { description: "tiler-Mosaik (SVG)", accept: { "image/svg+xml": [".svg"] } } : { description: "tiler-Mosaik (PNG)", accept: { "image/png": [".png"] } };
  const picker = (window as unknown as { showSaveFilePicker?: (o: object) => Promise<FileSystemFileHandle> }).showSaveFilePicker;
  if (picker) {
    try {
      const handle = await picker({ suggestedName: suggested, types: [type] });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      currentName = baseName(handle.name);
      return;
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return; // the user cancelled
      // otherwise fall back to a plain download
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = suggested;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** Read a mosaic from a file the user picked; throws an Error with a message for the user. */
export async function openMosaicFile(file: File): Promise<AppMosaic> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let m: AppMosaic;
  if (isPng(bytes)) {
    m = await fromPng(bytes, file.name);
  } else if (isSvg(bytes)) {
    m = await fromSvg(new TextDecoder().decode(bytes));
  } else {
    let data: unknown;
    try {
      data = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      throw new Error("Die Datei ist kein tiler-Mosaik (erwartet: »name.symbol.tiling.png« oder ».tiling.svg«).");
    }
    m = await fromFile(data, decodePicture);
  }
  currentName = baseName(file.name);
  return m.group ? { ...m, group: { ...m.group, origin: "file" } } : m;
}

function isSvg(bytes: Uint8Array): boolean {
  const head = new TextDecoder().decode(bytes.subarray(0, 512)).replace(/^\uFEFF/, "").trimStart();
  return head.startsWith("<") && /<svg[\s>]/.test(new TextDecoder().decode(bytes.subarray(0, 4096)));
}

/** A mosaic saved as SVG: its data in <metadata id="tiler-mosaic">, the content an embedded image. */
async function fromSvg(text: string): Promise<AppMosaic> {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  if (doc.querySelector("parsererror")) throw new Error("Die SVG-Datei ist beschädigt.");
  const meta = doc.getElementById("tiler-mosaic")?.textContent;
  if (!meta) throw new Error("Das SVG enthält keine tiler-Daten (erwartet: ein mit tiler gespeichertes »name.symbol.tiling.svg«).");
  let data: { content?: { image?: string } | null };
  try {
    data = JSON.parse(meta);
  } catch {
    throw new Error("Die tiler-Daten im SVG sind beschädigt.");
  }
  // The content is embedded once, as the image the metadata points to.
  const ref = data.content?.image;
  if (data.content && typeof ref === "string" && ref.startsWith("#")) {
    const image = doc.getElementById(ref.slice(1));
    const href = image?.getAttribute("href") ?? image?.getAttributeNS("http://www.w3.org/1999/xlink", "href");
    if (!href) throw new Error("Der Inhalt fehlt in der SVG-Datei.");
    data.content.image = href;
  }
  return fromFile(data, decodePicture);
}

async function fromPng(bytes: Uint8Array, fileName: string): Promise<AppMosaic> {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "image/png" }));
  let picture: HTMLCanvasElement;
  try {
    picture = await loadCanvas(url);
  } finally {
    URL.revokeObjectURL(url);
  }
  const text = readText(bytes).get(PNG_KEY);
  const { group, rect, seamless } = text ? readPictureMeta(text) : fromFileName(fileName, picture);
  const content = contentFromPicture(group, picture, rect, seamless);
  if (!content) throw new Error("Für die Symmetriegruppe in der Datei ließ sich kein Fundamentalbereich bauen.");
  return { group, content, strokes: [] };
}

/**
 * Without data inside: the group from the file name, the picture taken as one
 * rectangular period of its translations (the aspect ratio must fit).
 */
function fromFileName(fileName: string, picture: HTMLCanvasElement): { group: MosaicGroup; rect: Rect; seamless: boolean } {
  const parsed = parsePictureFileName(fileName);
  if (!parsed) {
    throw new Error("Das Bild enthält keine tiler-Daten, und der Dateiname nennt keine Symmetriegruppe (erwartet: »name.symbol.tiling.png«, z. B. »fliesen.★442.tiling.png«).");
  }
  const aspect = picture.height / picture.width;
  let group = tableGroup(parsed.symbol);
  // Groups that may be stretched along their axes take the picture's aspect ratio.
  const standard = translations(group.patch);
  const first = rectangularPeriod(standard.t1, standard.t2);
  if (groupOf(parsed.symbol).family === "stretch" && first) {
    const k = (aspect * first.w) / first.h;
    group = { ...group, patch: normalized(transformed(group.patch, { a: 1, b: 0, c: 0, d: k, tx: 0, ty: 0 })) };
  }
  const { t1, t2 } = translations(group.patch);
  const period = rectangularPeriod(t1, t2);
  if (!period || Math.abs(period.h / period.w - aspect) > 0.03 * aspect) {
    throw new Error(`Das Bild enthält keine tiler-Daten, und sein Seitenverhältnis passt nicht zu einer Kachel der Gruppe ${parsed.symbol}.`);
  }
  return { group: { ...group, origin: "file" }, rect: { x: 0, y: 0, ...period }, seamless: true };
}

/** Keep the current mosaic in the browser (best effort: storage may be full or unavailable). */
export function autosave(m: AppMosaic): void {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(toFile(m, encodePicture)));
  } catch {
    /* quota or no storage: the next save will try again */
  }
}

export async function restore(): Promise<AppMosaic | null> {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    return raw ? await fromFile(JSON.parse(raw), decodePicture) : null;
  } catch {
    return null;
  }
}
