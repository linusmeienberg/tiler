/**
 * Constructions as files (".construction.svg").
 *
 * The file is the drawing (core toSvg) with the construction as JSON in its
 * metadata. The locations of the free points and the look of the groups are read
 * from the drawing itself: a point moved in a graphics program is moved in the
 * construction.
 */
import { defaultStyle, evaluate, frameAround, namesSheet, namesShownIn, parseConstruction, placementFrom, styleFrom, styleSheet, toSvg, type Sketch, type Vec } from "../core/construct";
import { expose } from "../shared/inspect";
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
  const frame = frameAround(visible, 0.1) ?? frameAround(values, 0.1) ?? { x: -100, y: -100, w: 200, h: 200 };
  return toSvg(sketch.construction, values, {
    frame,
    title,
    ...(sketch.style ? { style: sketch.style } : {}),
    ...(sketch.names === false ? { names: false } : {}),
  });
}

/** The name the construction is saved under. */
export const sketchName = (): string => currentName;

export async function saveSketch(sketch: Sketch): Promise<void> {
  const svg = sketchSvg(sketch);
  const saved = await saveFile(new Blob([svg], { type: "image/svg+xml" }), { name: currentName, ending: EXTENSION, description: "tiler-Konstruktion (SVG)" });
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
  const sketch: Sketch = { construction: parsed.construction, placement, style: styleFrom(css) };
  return namesShownIn(css) ? sketch : { ...sketch, names: false };
}

/**
 * The document with the look of `sketch`: its <style> written anew (groups, names), everything else as it was – also what a
 * graphics program has added. Lengths as `toSvg` gives them, in proportion to the viewBox.
 */
export function restyledSvg(text: string, sketch: Sketch): string {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const root = doc.documentElement;
  const box = (root.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  const unit = box.length === 4 && box.every(Number.isFinite) ? Math.max(box[2], box[3]) / 400 : 1;
  const css = [styleSheet(sketch.style ?? defaultStyle(), unit), namesSheet(sketch.names ?? true)].filter(Boolean).join("\n");
  let style: Element | null = root.querySelector("style");
  if (!style) {
    style = doc.createElementNS("http://www.w3.org/2000/svg", "style");
    root.insertBefore(style, root.firstChild);
  }
  style.textContent = css;
  return new XMLSerializer().serializeToString(doc);
}

/** The construction as the browser tests see it (shared/inspect). */
export function exposeSketch(sketch: Sketch): void {
  // `names` is kept as it is (false: hidden).
  expose(STORAGE_KEY, () => ({ ...sketch, style: sketch.style && styleSheet(sketch.style, 1) }));
}

/** A sketch from its JSON data (as exposeSketch gives it); null where it is not one. */
export function sketchFrom(json: unknown): Sketch | null {
  try {
    const data = json as (Partial<Omit<Sketch, "style">> & { style?: unknown }) | null;
    const parsed = parseConstruction(data?.construction);
    if (!parsed.ok) return null;
    const { placement, missing } = placementFrom(parsed.construction, data?.placement ?? {});
    if (missing.length) return null;
    const sketch: Sketch = { construction: parsed.construction, placement, style: styleFrom(String(data?.style ?? "")) };
    return data?.names === false ? { ...sketch, names: false } : sketch;
  } catch {
    return null;
  }
}
