/**
 * Constructions as files (".construction.svg") and in the browser's storage.
 *
 * The file is the drawing (core toSvg) with the construction as JSON in its
 * metadata. The locations of the free points and the look of the groups are read
 * from the drawing itself: a point moved in a graphics program is moved in the
 * construction.
 */
import { evaluate, evaluateShapes, frameAround, parseConstruction, placementFrom, styleFrom, styleSheet, tileStylesFrom, tileStyleSheet, toSvg, type Sketch, type Vec } from "../core/construct";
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

export async function saveSketch(sketch: Sketch): Promise<void> {
  const values = evaluate(sketch.construction, sketch.placement);
  const hidden = hiddenIn(sketch);
  const visible = Object.fromEntries(Object.entries(values).filter(([id]) => !hidden.has(id)));
  const shapes = Object.fromEntries(Object.entries(evaluateShapes(sketch.construction, values)).filter(([id]) => !hidden.has(id)));
  const frame = frameAround(visible, 0.1, shapes) ?? frameAround(values, 0.1) ?? { x: -100, y: -100, w: 200, h: 200 };
  const svg = toSvg(sketch.construction, values, { frame, title: currentName, ...(sketch.style ? { style: sketch.style } : {}), ...(sketch.tileStyles ? { tileStyles: sketch.tileStyles } : {}) });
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
  const doc = new DOMParser().parseFromString(await file.text(), "image/svg+xml");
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
  currentName = file.name.replace(/(\.construction)?\.svg$/i, "");
  const css = [...doc.querySelectorAll("style")].map((el) => el.textContent).join("\n");
  // Graphics programs write the look of a single element into the element itself.
  const own = [...doc.querySelectorAll('[data-op="tile"][style]')].map((el) => `#${el.id} { ${el.getAttribute("style")} }`).join("\n");
  return { construction: parsed.construction, placement, style: styleFrom(css), tileStyles: tileStylesFrom(parsed.construction, css + "\n" + own) };
}

export function autosaveSketch(sketch: Sketch): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...sketch, style: sketch.style && styleSheet(sketch.style, 1), tileStyles: tileStyleSheet(sketch.tileStyles ?? {}, 1) }));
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
    return missing.length ? null : { construction: parsed.construction, placement, style: styleFrom(String(data?.style ?? "")), tileStyles: tileStylesFrom(parsed.construction, String(data?.tileStyles ?? "")) };
  } catch {
    return null;
  }
}
