/**
 * Constructions as files (".construction.svg") and in the browser's storage.
 *
 * The file is the drawing (core toSvg) with the construction as JSON in its
 * metadata. The locations of the free points and the look of the groups are read
 * from the drawing itself: a point moved in a graphics program is moved in the
 * construction.
 */
import { defaultStyle, evaluate, evaluateTiles, frameAround, namesSheet, namesShownIn, parseConstruction, placementFrom, styleFrom, styleSheet, tileStylesFrom, tileStyleSheet, toSvg, type Sketch, type Vec } from "../core/construct";
import { saveFile } from "../shared/savefile";
import { hiddenIn } from "./groups";

const STORAGE_KEY = "tiler.construction";
const EXTENSION = ".construction.svg";
let currentName = "konstruktion";

export const isConstructionFile = (name: string): boolean => name.toLowerCase().endsWith(EXTENSION);

/** The next file saved is a new one. */
export function forgetName(): void {
  currentName = "konstruktion";
}

/** The file of a construction: its drawing, around what is visible, with the construction in the metadata. */
export function sketchSvg(sketch: Sketch, title = currentName): string {
  const values = evaluate(sketch.construction, sketch.placement);
  const hidden = hiddenIn(sketch);
  const visible = Object.fromEntries(Object.entries(values).filter(([id]) => !hidden.has(id)));
  const tiles = Object.fromEntries(Object.entries(evaluateTiles(sketch.construction, values)).filter(([id]) => !hidden.has(id)));
  const frame = frameAround(visible, 0.1, tiles) ?? frameAround(values, 0.1) ?? { x: -100, y: -100, w: 200, h: 200 };
  return toSvg(sketch.construction, values, {
    frame,
    title,
    ...(sketch.style ? { style: sketch.style } : {}),
    ...(sketch.tileStyles ? { tileStyles: sketch.tileStyles } : {}),
    ...(sketch.names === false ? { names: false } : {}),
  });
}

/** The name the construction is saved under. */
export const sketchName = (): string => currentName;

export async function saveSketch(sketch: Sketch): Promise<void> {
  const svg = sketchSvg(sketch);
  const saved = await saveFile(new Blob([svg], { type: "image/svg+xml" }), currentName + EXTENSION, {
    description: "tiler-Konstruktion (SVG)",
    accept: { "image/svg+xml": [".svg"] },
  });
  if (saved) currentName = saved.replace(/(\.construction)?\.svg$/i, "");
}

/** The center of a point's <circle> in the document's coordinates: graphics programs may move it by transforms, on it or its groups. */
function centerOf(circle: SVGCircleElement): Vec | null {
  let x = parseFloat(circle.getAttribute("cx") ?? "0");
  let y = parseFloat(circle.getAttribute("cy") ?? "0");
  for (let el: Element | null = circle; el instanceof SVGGraphicsElement && !(el instanceof SVGSVGElement); el = el.parentElement) {
    const m = el.transform.baseVal.consolidate()?.matrix;
    if (m) [x, y] = [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
  }
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

/** Read a construction from a file the user picked; throws an Error with a message for the user. */
export async function openSketch(file: File): Promise<Sketch> {
  const sketch = readSketch(await file.text());
  currentName = file.name.replace(/(\.construction)?\.svg$/i, "");
  return sketch;
}

/** Whether an SVG document carries a construction. */
export const hasSketch = (text: string): boolean => /<metadata[^>]*id=["']tiler-construction["']/.test(text);

/** The construction in an SVG document, with the locations and looks the drawing gives it; throws an Error with a message for the user. */
export function readSketch(text: string): Sketch {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const json = doc.querySelector("#tiler-construction")?.textContent;
  if (!json) throw new Error("Die Datei enthält keine Konstruktion (erwartet: »name.construction.svg« mit ihren Metadaten).");
  let data: unknown = null;
  try {
    data = JSON.parse(json);
  } catch {
    /* reported below */
  }
  const parsed = parseConstruction(data);
  if (!parsed.ok) throw new Error("Die Konstruktion in der Datei ist beschädigt.");
  const locations: Record<string, Vec> = {};
  for (const el of doc.querySelectorAll('[data-op="point"]')) {
    const at = el instanceof SVGCircleElement ? centerOf(el) : null;
    if (at) locations[el.id] = at;
  }
  const { placement, missing } = placementFrom(parsed.construction, locations);
  if (missing.length) throw new Error(`In der Zeichnung fehlen freie Punkte der Konstruktion: ${missing.join(", ")}.`);
  const css = [...doc.querySelectorAll("style")].map((el) => el.textContent).join("\n");
  // Graphics programs write the look of a single element into the element itself.
  const own = [...doc.querySelectorAll('[data-op="tile"][style]')].map((el) => `#${el.id} { ${el.getAttribute("style")} }`).join("\n");
  const sketch: Sketch = { construction: parsed.construction, placement, style: styleFrom(css), tileStyles: tileStylesFrom(parsed.construction, css + "\n" + own) };
  return namesShownIn(css) ? sketch : { ...sketch, names: false };
}

/**
 * The document with the look of `sketch`: its <style> written anew (groups, tiles, names), everything else as it was – also what a
 * graphics program has added. Lengths as `toSvg` gives them, in proportion to the viewBox.
 */
export function restyledSvg(text: string, sketch: Sketch): string {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const root = doc.documentElement;
  const box = (root.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  const unit = box.length === 4 && box.every(Number.isFinite) ? Math.max(box[2], box[3]) / 400 : 1;
  const css = [styleSheet(sketch.style ?? defaultStyle(), unit), tileStyleSheet(sketch.tileStyles ?? {}, unit), namesSheet(sketch.names ?? true)].filter(Boolean).join("\n");
  let style: Element | null = root.querySelector("style");
  if (!style) {
    style = doc.createElementNS("http://www.w3.org/2000/svg", "style");
    root.insertBefore(style, root.firstChild);
  }
  style.textContent = css;
  return new XMLSerializer().serializeToString(doc);
}

export function autosaveSketch(sketch: Sketch): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...sketch, style: sketch.style && styleSheet(sketch.style, 1), tileStyles: tileStyleSheet(sketch.tileStyles ?? {}, 1) }));
    // `names` is kept as it is (false: hidden).
  } catch {
    /* storage unavailable or full */
  }
}

export function restoreSketch(): Sketch | null {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as (Partial<Omit<Sketch, "style" | "tileStyles">> & { style?: unknown; tileStyles?: unknown }) | null;
    const parsed = parseConstruction(data?.construction);
    if (!parsed.ok) return null;
    const { placement, missing } = placementFrom(parsed.construction, data?.placement ?? {});
    if (missing.length) return null;
    const sketch: Sketch = { construction: parsed.construction, placement, style: styleFrom(String(data?.style ?? "")), tileStyles: tileStylesFrom(parsed.construction, String(data?.tileStyles ?? "")) };
    return data?.names === false ? { ...sketch, names: false } : sketch;
  } catch {
    return null;
  }
}
