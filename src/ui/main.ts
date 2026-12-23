/** UI wiring: tools, pointer/keyboard input, image loading, the orbifold fit. */
import { expose, inspect } from "../shared/inspect";
import { sketchFrom } from "../construct/files";
import "./style.css";
import "./layout.css";
import { createMenubar, SEPARATOR, type MenuItem } from "./menu";
import { createFold } from "./fold";
import { createToolList, ICONS, type ToolList } from "./toollist";
import type { AidElement, AidMode } from "../analysis/aid";
import { draw, type ImageMode, type Preview, type SnapShown } from "../analysis/draw";
import { movedMarks, sketchMarks, strippedSvg, type SketchMarks } from "../construct/overlay";
import { constructionPrimitives, cornerAt, edgeAlong, primitivesOf, rootMatrix, sketchMatrix, svgSize, svgTree, type Primitives } from "../analysis/primitives";
import { Plane, type PlaneSketch } from "../generate/plane";
import { isBandFile, isTileFile, TileEditor, type TileTool } from "../generate/tiles";
import { isMosaicFile, MosaicEditor, type MosaicTool } from "../mosaic/editor";
import { ConstructEditor, type ConstructAction, type ConstructTool } from "../construct/editor";
import { hasSketch, isConstructionFile, readSketch, restyledSvg, sketchName, sketchSvg } from "../construct/files";
import { tagsOf, type Sketch } from "../core/construct";
import { createGroupForm } from "../construct/groups";
import { sizeOf, type Affine, type Patch } from "../groups/patch";
import type { Point } from "../geometry/isometry";
import { domainOf, type OrbifoldDomain } from "../groups/domain";
import { overlayCheck, type OverlayResult } from "../analysis/deviation";
import { contentRectOf, pictureOf, sourceFor, svgDataUrl, svgPicture, thumbnail, type AppOrbifold } from "../orbifold/picture";
import { History } from "../shared/history";
import { placedOrbifold, tableGroup, withGroup, withoutStrokes, withStrokes } from "../orbifold/orbifold";
import { saveFile } from "../shared/savefile";
import { exposeOrbifold, isOrbifoldFile as isOrbifoldName, nameOrbifoldAfter, openOrbifoldFile, saveOrbifoldFile } from "../orbifold/files";
import { GROUPS } from "../groups/table";
import { buildGroupGrid, orbifoldState, showGroupGrid } from "./orbifold-ui";
import { drawTemplateIn, templateHitAt, type TemplateHit } from "./analysis-ui";
import {
  corrected,
  fittedPatch,
  fitTemplate,
  incompatibility,
  matches,
  templateOf,
  uniqueAssignments,
  type Feature,
  type FitResult,
  type Template,
} from "../analysis/fit";
import {
  addElement,
  withoutUnknown,
  dist,
  emptyScene,
  hitElement,
  labels,
  removeElement,
  ROTATION_ORDERS,
  type HandleRef,
  type RotationOrder,
  type Scene,
  selectedElements,
  orbifoldElements,
  isFixed,
  hitsAt,
  handlesAt,
  elementsInRect,
} from "../analysis/scene";
import { fitRect, toScreen, toWorld, wheelFactor, zoomAt, type View } from "../geometry/view";
import * as gen from "../generate/generate";
import type { TorusSettings } from "../space/orbifold3d";

// The 3D view (three.js) is loaded only when the orbifold mode is first opened.
type Orb = typeof import("../space/orbifold3d");
let orb: Orb | null = null;
let orbLoading: Promise<Orb> | null = null;
function loadOrb(): Promise<Orb> {
  orbLoading ??= import("../space/orbifold3d").then((m) => {
    m.init(stage, (pieces) => orbifold.apply(withStrokes(orbifold.current, pieces)));
    orb = m;
    return m;
  });
  return orbLoading;
}

type Mode = "construct" | "analyse" | "orbifold" | "generate" | "mosaic";

/** "select": no tool active – dragging moves handles or the view (L7). */
type Tool = "select" | "translation" | "rotation" | "mirror" | "glide";

const HIT_PX = 8;
const STORAGE_KEY = "tiler.scene";

// --- DOM ------------------------------------------------------------------------

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const stage = $<HTMLDivElement>("#stage");
const canvas = $<HTMLCanvasElement>("#canvas");
/** The plane of the generation (SVG, under the canvas; the canvas adds D's outline and takes the pointer). */
const plane = new Plane($("#stage"), canvas);
/** The construction view: its own drawing, input and history. */
const construct = new ConstructEditor(canvas, $("#construct-steps"), document.querySelector<SVGSVGElement>("#construct-graph-view")!, $("#construct-groups"), () => requestRender());
const ctx = canvas.getContext("2d")!;
const status = $<HTMLElement>("#status");

// --- state ----------------------------------------------------------------------

let scene: Scene = emptyScene();
const history: string[] = [];
let tool: Tool = "select";
let order: RotationOrder = 4;
let image: HTMLImageElement | null = null;
/** A vector image (SVG) can be rasterized at any resolution: its content is taken finer. */
/** The source of the analysis' image if it is an SVG (the orbifold takes a part of it as a vector image); null: a photo. */
let imageSvg: string | null = null;
/** The corners and straight edges of that SVG, in image pixels: where elements snap to and are pinned. */
let primitives: Primitives | null = null;
/** The construction that SVG carries (a ».construction.svg«), as its drawing shows it; null: none. */
let imageSketch: Sketch | null = null;
/** For a construction: the image without its own elements, and those as marks drawn at a fixed size (construct/overlay). */
let imagePicture: HTMLImageElement | null = null;
/** An SVG's own size, unrounded (its pixels are the picture's coordinates); null: a photo, or an SVG without a size. */
let imageSize: { w: number; h: number } | null = null;

/** A fingerprint of a picture: an SVG by its text, a photo by its size (and its credit, for the examples). */
function pictureKey(svg: string | null, img: HTMLImageElement, credit: string | null): string {
  if (!svg) return `photo:${img.naturalWidth}x${img.naturalHeight}:${credit ?? ""}`;
  let h = 5381;
  for (let i = 0; i < svg.length; i++) h = ((h * 33) ^ svg.charCodeAt(i)) >>> 0;
  return `svg:${svg.length}:${h.toString(36)}`;
}

function svgSizeOf(text: string): { w: number; h: number } | null {
  try {
    const tree = svgTree(new DOMParser().parseFromString(text, "image/svg+xml"));
    return tree ? svgSize(tree) : null;
  } catch {
    return null;
  }
}
let imageMarks: SketchMarks | null = null;
/** Snapping to them is on (Einrasten); Alt held turns it the other way for a moment. */
let snapping = true;
let altDown = false;

function setSnapping(on: boolean): void {
  snapping = on;
  renderSnapToggle();
  requestRender();
}

/** Whether the tools snap now. */
function snapOn(): boolean {
  return !!primitives && snapping !== altDown;
}

/** A point of a tool: the corner of the SVG it snaps to (pinned), or where it is. */
function snapped(w: Point): { at: Point; pinned: boolean } {
  const corner = snapOn() ? cornerAt(primitives!, w, HIT_PX / view.scale) : null;
  return corner ? { at: corner, pinned: true } : { at: w, pinned: false };
}

/**
 * An element drawn from `from` to `to`: pinned if both ends are corners of the SVG; an axis (mirror, glide) laid along a straight
 * edge also, if it is a mirror (a glide's length needs both ends at corners).
 */
function snappedLine(d: Extract<Drag, { type: "create" }>): { points: [Point, Point]; pinned: boolean; edge: [Point, Point] | null } {
  if (d.pinFrom && d.pinTo) return { points: [d.from, d.to], pinned: true, edge: null };
  const along = snapOn() && d.kind === "mirror" ? edgeAlong(primitives!, d.from, d.to, HIT_PX / view.scale) : null;
  return along ? { points: along.points, pinned: true, edge: along.edge } : { points: [d.from, d.to], pinned: false, edge: null };
}

/**
 * The corners and edges of an SVG document; null where it cannot be read. A construction is taken from its metadata: its points
 * and lines exactly as it computes them, intersections and lines without end included, only what its style shows.
 */
function primitivesFromSvg(text: string, width: number, height: number, sketch: Sketch | null): Primitives | null {
  try {
    const tree = svgTree(new DOMParser().parseFromString(text, "image/svg+xml"));
    if (!tree) return null;
    return sketch ? constructionPrimitives(sketch, rootMatrix(tree, width, height)) : primitivesOf(tree, width, height);
  } catch {
    return null;
  }
}
let mode: Mode = "analyse";
let view: View = { scale: 1, ox: 0, oy: 0 };
const views: Record<Mode, View | null> = { construct: null, analyse: null, orbifold: null, generate: null, mosaic: null };
/** Orbifold mode: which pattern it shows, and the torus settings. */
const torus: TorusSettings = { view: "orbifold", swap: false, shift: 0, inflate: 0.35, slide: 0, marks: true };
let size = { width: 0, height: 0, dpr: 1 };
let pointer: Point | null = null; // screen coordinates
let spaceDown = false;
let shiftDown = false;

let imageMode: ImageMode = "original";
/** How the placement aid shows the element being placed (aid.ts). */
let aidMode: AidMode = "blend";

function setAidMode(m: AidMode): void {
  aidMode = m;
  requestRender();
}

type Drag =
  /** `click`: in the Parkettierung, released without moving it is a click for the tiles. */
  | { type: "pan"; start: Point; startView: View; click?: boolean }
  /**
   * The selection tool pressed on elements (`ids`, in pick order): a click picks one of them,
   * dragging moves the handle `ref` if there is one. `moved`: false while it is still a click.
   */
  | { type: "handle"; ref: HandleRef | null; last: Point; start: Point; moved: boolean; ids: number[]; additive: boolean }
  /** A new element drawn from `from` to `to`; `pinFrom`, `pinTo`: that end lies on a corner of the SVG. */
  | { type: "create"; kind: Preview["kind"]; from: Point; to: Point; pinFrom: boolean; pinTo: boolean }
  /** Selection rectangle, in screen coordinates; with Shift it adds to the selection. */
  | { type: "rect"; from: Point; to: Point; additive: boolean }
  /** The Mosaik: placements moved (the editor keeps the rest). */
  | { type: "mosaic" }
  ;
let drag: Drag | null = null;

// --- persistence & undo -----------------------------------------------------------

/** The scene as the browser tests see it (shared/inspect); tiler keeps nothing across a reload. */
function saveScene(): void {
  expose(STORAGE_KEY, () => scene);
}

/** Call before every change to the scene. */
function checkpoint(): void {
  history.push(JSON.stringify(scene));
  if (history.length > 200) history.shift();
}

function undo(): void {
  const prev = history.pop();
  if (!prev) return;
  scene = withoutUnknown(JSON.parse(prev));
  changed();
}

function changed(): void {
  applyFit();
  saveScene();
  syncOrbifoldFromAnalysis();
  requestRender();
}

// --- selection: it decides which groups fit and where the orbifold lies ---------------

function isSelected(id: number): boolean {
  return (scene.selected ?? []).includes(id);
}

/** Select exactly these elements (undoable: the selection decides the orbifold). */
function setSelection(ids: number[]): void {
  const next = [...new Set(ids)];
  const now = scene.selected ?? [];
  if (next.length === now.length && next.every((id) => now.includes(id))) return;
  checkpoint();
  scene.selected = next;
  changed();
}

/**
 * The last click of the selection tool. Clicking the same spot again takes the
 * next element lying there (with Shift: the one added before is swapped for it).
 */
let lastPick: { at: Point; ids: number[]; id: number; additive: boolean; before: number[] } | null = null;

/**
 * Which of the elements `ids` under screen point s a click picks. With Shift,
 * only those not selected before take turns (all of them if every one is).
 */
function pickAt(s: Point, ids: number[], additive: boolean): { id: number; cycling: boolean; before: number[]; position: number; of: number } {
  const l = lastPick;
  const cycling = !!l && dist(l.at, s) < 5 && l.additive === additive && l.ids.length === ids.length && l.ids.every((id, k) => id === ids[k]);
  const before = additive ? (cycling ? l!.before : (scene.selected ?? [])) : [];
  const fresh = ids.filter((id) => !before.includes(id));
  const pool = fresh.length ? fresh : ids;
  const k = cycling ? (pool.indexOf(l!.id) + 1) % pool.length : 0;
  return { id: pool[k], cycling, before, position: k + 1, of: pool.length };
}

/** A click of the selection tool on the elements `ids`: select one (Shift: add or remove it). */
function applyPick(s: Point, ids: number[], additive: boolean): void {
  const { id, before } = pickAt(s, ids, additive);
  setSelection(additive ? (before.includes(id) ? before.filter((x) => x !== id) : [...before, id]) : [id]);
  lastPick = { at: s, ids, id, additive, before };
}

/** What the next click would pick under the pointer, for the highlight and the label at the pointer. */
function hoverPick(): { id: number; text: string; at: Point } | null {
  if (mode !== "analyse" || tool !== "select" || drag || !pointer || spaceDown) return null;
  const ids = hitsAt(scene, toWorld(view, pointer), HIT_PX / view.scale);
  if (!ids.length) return null;
  const { id, position, of } = pickAt(pointer, ids, shiftDown);
  const name = labels(scene).get(id) ?? "?";
  const action = shiftDown ? (isSelected(id) ? " abwählen" : " dazunehmen") : "";
  const more = of > 1 ? ` · hier liegen ${of} Elemente übereinander, dies ist das ${position}. – nochmals klicken wählt das nächste` : "";
  const pinned = scene.elements.find((x) => x.id === id)?.pinned ? " (verankert)" : "";
  return { id, text: name + pinned + action + more, at: pointer };
}

/** Delete the selected elements. */
function deleteSelected(): void {
  const ids = scene.selected ?? [];
  if (ids.length === 0) return;
  checkpoint();
  for (const id of ids) removeElement(scene, id);
  changed();
}

/** Bearbeiten → Alle Elemente löschen: elements, selection, group choice and assignments (undoable). */
function deleteAllElements(): void {
  if (scene.elements.length === 0) return;
  checkpoint();
  scene.elements = [];
  scene.selected = [];
  scene.group = undefined;
  scene.assign = {};
  changed();
}

/**
 * After every operation in the analysis that yields an orbifold, the orbifold takes
 * over group and image content (design doc L8 / O4) – undoable via the orbifold's
 * history.
 */
function syncOrbifoldFromAnalysis(): void {
  const m = analysisToOrbifold();
  if (m) orbifold.apply(m);
}

// --- coordinates ----------------------------------------------------------------

function screenPos(e: MouseEvent): Point {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

// --- the fitted orbifold: the analysis' result -------------------------------------

/**
 * What the analysis says (design doc 9): nothing fitted yet, fitted, or the
 * marked elements contradict each other (red, at the elements, with a next step).
 */
type AnalysisState =
  | { kind: "empty" }
  | { kind: "contradiction"; text: string; next: string; culprits: number[] }
  | { kind: "complete" };

interface Placed {
  /** Changes whenever the fitted patch changes. */
  key: string;
  patch: Patch;
  /** The patch in the drawing format of the orbifold. */
  orbifold: OrbifoldDomain;
}
let placedCache: Placed | null = null;

/** The orbifold patch fitted into the image; null until the marked elements are fitted (design doc 4.6). */
function placed(): Placed | null {
  const f = fitState();
  if (f.result?.status !== "fitted" || !f.template) return null;
  const key = JSON.stringify([f.template.conway, f.result.T]);
  if (placedCache?.key !== key) {
    const patch = fittedPatch(f.template, f.result.T);
    placedCache = { key, patch, orbifold: domainOf(patch) };
  }
  return placedCache;
}

// --- placing the orbifold (fit.ts): marked elements, group, assignments -------------

interface FitState {
  /** Groups that have elements of the identity of every marked one. */
  candidates: string[];
  /** The group: chosen by the user, or the only candidate left. */
  group: string | null;
  /** Why the chosen group does not fit the marked elements. */
  reason: string | null;
  template: Template | null;
  /** Element id → feature id, including those that need no choice. */
  assigned: Record<number, string>;
  result: FitResult | null;
}
let fitCache: { key: string; state: FitState } | null = null;

function fitState(): FitState {
  const marked = orbifoldElements(scene);
  const key = JSON.stringify([marked, scene.group, scene.assign]);
  if (fitCache?.key === key) return fitCache.state;
  const candidates = GROUPS.map((g) => g.conway).filter((c) => incompatibility(c, marked) === null);
  const group = scene.group ?? (marked.length && candidates.length === 1 ? candidates[0] : null);
  const reason = group ? incompatibility(group, marked) : null;
  const template = group ? templateOf(group) : null;
  let assigned: Record<number, string> = {};
  if (template) {
    for (const [id, fid] of Object.entries(scene.assign ?? {})) {
      const el = marked.find((e) => e.id === Number(id));
      const f = template.features.find((x) => x.id === fid);
      if (el && f && matches(el, f)) assigned[el.id] = fid;
    }
    assigned = uniqueAssignments(template, marked, assigned);
  }
  const result = template && marked.length && !reason ? fitTemplate(template, marked, assigned) : null;
  const state = { candidates, group, reason, template, assigned, result };
  fitCache = { key, state };
  return state;
}

/** Once the orbifold is placed, the selected elements are moved onto it (design: the correction replaces their position). */
function applyFit(): void {
  const f = fitState();
  if (f.result?.status !== "fitted" || !f.template || f.result.deviation < 1e-7) return;
  for (const el of orbifoldElements(scene)) {
    const feature = f.template.features.find((x) => x.id === f.assigned[el.id]);
    // Pinned elements are where the picture says; they are never moved.
    if (feature && !el.pinned) el.points = corrected(f.template, f.result.T, el, feature);
  }
}

/** The selected elements cannot be placed as one orbifold (design doc 9: a contradiction, red in the image). */
function fitContradiction(): Extract<AnalysisState, { kind: "contradiction" }> | null {
  const f = fitState();
  const r = f.result;
  if (r?.status === "inconsistent" && f.template) {
    const names = labels(scene);
    const which = r.elements.map((id) => names.get(id) ?? "?").join(", ");
    return {
      kind: "contradiction",
      text: `Widerspruch: Die verankerten Elemente liegen exakt fest, und kein Orbifold ${f.template.conway} passt genau zu ihnen – ${which} ${r.elements.length === 1 ? "läge" : "lägen"} neben ${r.elements.length === 1 ? "seiner Stelle" : "ihren Stellen"} (${(100 * r.deviation / r.size).toPrecision(2)} % der Orbifold-Größe).`,
      next: "Verankerte Elemente werden nie verschoben: eine andere Gruppe wählen, anders zuordnen, oder ein verankertes Element aus der Auswahl nehmen.",
      culprits: r.elements,
    };
  }
  if (r?.status !== "contradiction" || !f.template) return null;
  const names = labels(scene);
  const name = names.get(r.element) ?? "ein Element";
  const feature = f.template.features.find((x) => x.id === f.assigned[r.element]);
  const pct = Math.round((100 * r.deviation) / r.size);
  return {
    kind: "contradiction",
    text: `Widerspruch: Die ${chosenWord()} Elemente passen nicht als Ecken und Kanten eines Orbifolds ${f.template.conway} zusammen – ${name} läge ${pct} % der Orbifold-Größe neben ${feature ? feature.label : "seiner Stelle"}.`,
    next: isFixed(scene)
      ? "Liegen alle zugeordneten Elemente am Rand desselben Orbifolds (z. B. Drehzentren an den Ecken desselben Dreiecks)? Ein Element verschieben oder anders zuordnen (Buchstaben des Orbifolds ins Leere ziehen hebt die Zuordnung auf)."
      : "Liegen alle ausgewählten Elemente am Rand desselben Orbifolds (z. B. Drehzentren an den Ecken desselben Dreiecks)? Ein Element verschieben, es aus der Auswahl nehmen (Shift-Klick) oder anders zuordnen.",
    culprits: [r.element],
  };
}

/** The elements the orbifold is placed by, in words: the assigned ones once group and assignments are fixed. */
function chosenWord(): string {
  return isFixed(scene) ? "zugeordneten" : "ausgewählten";
}

/** Element id → label of the orbifold feature assigned to it. */
function featureTags(): Map<number, string> {
  const f = fitState();
  const out = new Map<number, string>();
  for (const [id, fid] of Object.entries(f.assigned)) {
    const feature = f.template?.features.find((x) => x.id === fid);
    if (feature) out.set(Number(id), feature.label);
  }
  return out;
}

/** Assign a feature of the orbifold to an element (dropped onto it); null: take the feature's assignment back. */
function assignFeature(f: Feature, id: number | null): void {
  const t = fitState().template;
  if (!t) return;
  const el = id === null ? null : scene.elements.find((e) => e.id === id);
  if (el && !matches(el, f)) return;
  checkpoint();
  // From the first assignment on, group and assignments are fixed: selecting other elements does not undo them.
  scene.group = t.conway;
  const assign = { ...fitState().assigned, ...(scene.assign ?? {}) };
  for (const k of Object.keys(assign)) if (assign[Number(k)] === f.id) delete assign[Number(k)];
  if (el) {
    assign[el.id] = f.id;
    if (!isSelected(el.id)) scene.selected = [...(scene.selected ?? []), el.id];
  }
  scene.assign = assign;
  changed();
}

/** Empty or complete (design doc 9): the fitted template is always a wallpaper group. */
function analysisState(): AnalysisState {
  return placed() ? { kind: "complete" } : { kind: "empty" };
}

// --- overlay check -------------------------------------------------------------------

let overlayCache: { key: string; result: OverlayResult } | null = null;

/** Computed on demand (when a check view is chosen), not while dragging. */
function currentOverlay(): OverlayResult | null {
  if (imageMode === "original" && overlayCache === null) return null;
  const p = placed();
  if (!image || !p) return null;
  const key = p.key + image.src;
  if (overlayCache?.key === key) return overlayCache.result;
  if (drag?.type === "handle" || imageMode === "original") return null;
  overlayCache = { key, result: overlayCheck(image, image.naturalWidth, image.naturalHeight, p.patch) };
  return overlayCache.result;
}

function setImageMode(mode: ImageMode): void {
  imageMode = mode;
  requestRender();
}

/** Why the check views are not available now, or null. */
function checkUnavailable(): string | null {
  if (mode !== "analyse") return "Die Prüfung am Bild gibt es in der Symmetrie.";
  if (!image) return "Braucht ein Foto.";
  if (!placed()) return "Braucht einen eingepassten Orbifold.";
  return null;
}

/** The result of the check, on the stage (only while a check view is chosen). */
function renderCheckInfo(available: boolean, result: OverlayResult | null): void {
  const box = $("#check-info");
  box.hidden = !available || imageMode === "original";
  if (box.hidden) return;
  let text = "";
  if (!result) {
    text = "wird berechnet, sobald nichts mehr gezogen wird …";
  } else {
    const pct = (x: number) => `${(100 * x).toFixed(1).replace(".", ",")} %`;
    text = `Mittlere Abweichung ${pct(result.mean)}`;
    if (result.baseline !== null && result.baseline > 0) {
      const ratio = result.mean / result.baseline;
      text += ` · zum Vergleich ohne Symmetrie (Bild gegen sich selbst verschoben): ${pct(result.baseline)}. `;
      text +=
        ratio < 0.3
          ? "Die Symmetrie passt gut zum Bild."
          : ratio < 0.6
            ? "Die Symmetrie passt nur teilweise – rote Stellen in der Differenz ansehen."
            : "Die Symmetrie passt nicht zum Bild.";
    }
    if (result.coverage < 0.95) text += ` Verglichen wurden ${pct(result.coverage)} des Bilds (der Rest liegt außerhalb der Kopien von D oder D ragt aus dem Bild).`;
  }
  $("#check-info").textContent = text;
}

/** A contradiction (design doc 9): red, in the image; the elements concerned are marked there. */
let shownContradiction = "";
function renderContradiction(c: Extract<AnalysisState, { kind: "contradiction" }> | null): void {
  const text = c ? `${c.text}\n${c.next}` : "";
  if (text === shownContradiction) return;
  shownContradiction = text;
  const box = $("#stage-contradiction");
  box.hidden = !c;
  if (!c) return;
  const title = document.createElement("b");
  title.textContent = c.text;
  const next = document.createElement("span");
  next.textContent = c.next;
  box.replaceChildren(title, next);
}

/** A system error (design doc 9): a message over the stage, until closed or replaced. */
function showMessage(text: string | null): void {
  const box = $("#message");
  box.hidden = text === null;
  $("#message-text").textContent = text ?? "";
}

// --- orbifold view ------------------------------------------------------------------

// --- the orbifold: group + content of the fundamental domain (design doc L1, L6) ---------------

// No group until one is chosen or found (the Symmetrie must not look as if one had been chosen already).
const orbifold = new History<AppOrbifold>(withGroup(null));
orbifold.subscribe(() => {
  exposeOrbifold(orbifold.current);
  requestRender();
});

// --- the orbifold from the analysis, and for the generation ------------------------------------

/** Analysis → orbifold: the fitted orbifold patch and the image cut out around it. */
function analysisToOrbifold(): AppOrbifold | null {
  const f = fitState();
  const img = image;
  if (f.result?.status !== "fitted" || !f.template || !img) return null;
  // The orbifold shows exactly the orbifold placed into the photo (not a copy or shape of its own choosing).
  const patch = fittedPatch(f.template, f.result.T);
  // Around the patch: an SVG stays a vector image (its part there), a photo is cut out at its own resolution (1 pixel per unit).
  const rect = contentRectOf(patch);
  const content = imageSvg
    ? { image: svgPicture(img, imageSvg, rect, imageSize), rect }
    : pictureOf((ctx) => ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight), rect, 1);
  // Where the orbifold lay in the photo is not part of the orbifold (placedOrbifold: normal form).
  return placedOrbifold(patch, "analyse", content);
}

/** The generation shows the current orbifold (pure output, L6); rebuilt when the orbifold changes. */
let generated: AppOrbifold | null = null;
function syncGeneration(): void {
  const m = orbifold.current;
  if (m === generated) return;
  const fresh = generated === null || generated.group !== m.group;
  generated = m;
  plane.show(m.group ? { patch: m.group.patch, picture: m.motif, strokes: m.strokes } : null, m.group ? motifSketch(m) : null);
  gen.show(m.group?.patch ?? null);
  tileEditor.setOrbifold(m.group?.patch ?? null, motifPrimitives(m));
  if (fresh && mode === "generate" && size.width > 0) view = gen.fitView(size.width, size.height);
}

/** The tiles of the Parkettierung, drawn on the orbifold spread over the plane. */
const tileEditor = new TileEditor($("#tile-panel"), () => requestRender());

/** The view Mosaik: tiles put together. */
const mosaicEditor = new MosaicEditor(
  $("#side-mosaic"),
  (cx, cy) => {
    const r = canvas.getBoundingClientRect();
    return mode === "mosaic" && cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom ? toWorld(view, { x: cx - r.left, y: cy - r.top }) : null;
  },
  () => requestRender(),
);

/**
 * Where the motif is a construction: the picture without its own elements, and those as marks in pattern coordinates, drawn
 * by the plane at a fixed size on the screen; null otherwise.
 */
function motifSketch(m: AppOrbifold): PlaneSketch | null {
  const motif = m.motif;
  if (!motif || motif.image.kind !== "svg") return null;
  const url = motif.image.url();
  try {
    const text = decodeURIComponent(url.slice(url.indexOf(",") + 1));
    if (!hasSketch(text)) return null;
    const tree = svgTree(new DOMParser().parseFromString(text, "image/svg+xml"));
    const { width, height } = motif.image;
    const toPicture = tree && sketchMatrix(tree, width, height);
    if (!toPicture) return null;
    const marks = sketchMarks(readSketch(text), toPicture);
    // picture pixels → pattern
    const toPattern = { a: motif.rect.w / width, b: 0, c: 0, d: motif.rect.h / height, e: motif.rect.x, f: motif.rect.y };
    return { href: svgDataUrl(strippedSvg(text)), marks: movedMarks(marks, toPattern) };
  } catch {
    return null;
  }
}

/** The corners, edges, lines and circles of the motif (pattern coordinates), for snapping; null for a photo or no motif. */
function motifPrimitives(m: AppOrbifold): Primitives | null {
  const motif = m.motif;
  if (!motif || motif.image.kind !== "svg") return null;
  const url = motif.image.url();
  try {
    const text = decodeURIComponent(url.slice(url.indexOf(",") + 1));
    const tree = svgTree(new DOMParser().parseFromString(text, "image/svg+xml"));
    if (!tree) return null;
    const { width, height } = motif.image;
    // A construction: its own points, lines without end and circles, as it computes them – what is shown of it only.
    let p: Primitives | null = null;
    const toPicture = hasSketch(text) ? sketchMatrix(tree, width, height) : null;
    if (toPicture) {
      try {
        p = constructionPrimitives(readSketch(text), toPicture);
      } catch {
        p = null;
      }
    }
    p ??= primitivesOf(tree, width, height);
    const [kx, ky] = [motif.rect.w / width, motif.rect.h / height];
    const at = (q: Point): Point => ({ x: motif.rect.x + q.x * kx, y: motif.rect.y + q.y * ky });
    return {
      corners: p.corners.map(at),
      edges: p.edges.map(([a, b]): [Point, Point] => [at(a), at(b)]),
      lines: (p.lines ?? []).map(([a, b]): [Point, Point] => [at(a), at(b)]),
      circles: (p.circles ?? []).map((c) => ({ center: at(c.center), radius: c.radius * kx })),
    };
  } catch {
    return null;
  }
}

/** Short name of the body shown for a group (explanations belong in the help, L3). */
const BODY_NAMES: Record<string, string> = {
  flat: "Spiegelvieleck",
  cylinder: "Zylinder",
  cone: "Kegel",
  pillow: "Kissen",
  tetrahedron: "Tetraeder",
  moebius: "Möbiusband",
  klein: "Kleinsche Flasche",
  crosscap: "Kreuzhaube",
};

// --- the 17 groups in the orbifold panel -------------------------------------------------

let groupButtons = new Map<string, HTMLButtonElement>();

/** Highlight the current group; in the analysis, fade the groups the marked elements exclude (by identity). */
function renderGroupGrid(): void {
  const inAnalysis = mode === "analyse" && !!image;
  const marked = inAnalysis ? orbifoldElements(scene) : [];
  showGroupGrid(groupButtons, {
    current: inAnalysis ? fitState().group : (orbifold.current.group?.patch.conway ?? null),
    inAnalysis,
    disabled: false,
    reason: (conway) => (inAnalysis ? incompatibility(conway, marked) : null),
  });
}

/**
 * A click on a group: in the analysis its elements go into the image, around
 * the middle of the view, to be dragged into place (they replace the drawn
 * ones, undoable). Elsewhere it starts a new, empty orbifold.
 */
function chooseGroup(conway: string): void {
  if (mode === "analyse" && image) {
    checkpoint();
    scene.group = scene.group === conway ? undefined : conway;
    scene.assign = {};
    setTool("select");
    changed();
    return;
  }
  orbifold.apply(withGroup(tableGroup(conway)));
  orb?.resetCamera();
  requestRender();
}

// --- the chosen group's orbifold in the picture, to drag its elements onto the elements there ---------

/** Where each feature's chip is on the stage (CSS pixels), for picking it up. */
let templateHits: TemplateHit[] = [];
/** Where the template lies while it is not fitted: template → image; set when a group is chosen, moved by its grip. */
let templateFree: { conway: string; T: Affine } | null = null;
/** A feature being dragged onto an element, and where it is (stage pixels). */
let carried: { f: Feature; at: Point } | null = null;
/** The template being moved by its grip: where the drag began (stage pixels) and its placement then. */
let gripDrag: { from: Point; T: Affine } | null = null;

/** The template's placement in the picture: fitted, or where it was put (at first the middle of the view, a third of it). */
function templatePlacement(t: Template): Affine {
  const f = fitState();
  if (f.result?.status === "fitted") return f.result.T;
  if (templateFree?.conway !== t.conway) {
    const P = t.domain.polygon;
    const xs = P.map((v) => v.x);
    const ys = P.map((v) => v.y);
    const k = (Math.min(size.width, size.height) / 3 / view.scale) / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const c = toWorld(view, { x: size.width / 2, y: size.height / 2 });
    const [mx, my] = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2];
    templateFree = { conway: t.conway, T: { a: k, b: 0, c: 0, d: k, tx: c.x - k * mx, ty: c.y - k * my } };
  }
  return templateFree.T;
}

/** The template on the screen: template coordinates → stage pixels. */
function templateToScreen(t: Template): (p: Point) => Point {
  const T = templatePlacement(t);
  return (p) => toScreen(view, { x: T.a * p.x + T.b * p.y + T.tx, y: T.c * p.x + T.d * p.y + T.ty });
}

/** The grip that moves the template (while it is not fitted): at the middle of its patch. */
function templateGrip(t: Template): Point | null {
  if (fitState().result?.status === "fitted") return null;
  const S = templateToScreen(t);
  const P = t.domain.polygon;
  return S({ x: P.reduce((a, v) => a + v.x, 0) / P.length, y: P.reduce((a, v) => a + v.y, 0) / P.length });
}

/** Draw the template into the picture (after the elements), with the feature being carried at the pointer. */
function drawTemplateOverlay(): void {
  const f = fitState();
  const t = mode === "analyse" && image ? f.template : null;
  templateHits = [];
  if (!t) return;
  const names = labels(scene);
  const holder = new Map(Object.entries(f.assigned).map(([id, fid]) => [fid, names.get(Number(id)) ?? "?"]));
  ctx.save();
  ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
  templateHits = drawTemplateIn(ctx, t, templateToScreen(t), holder, carried);
  const grip = templateGrip(t);
  if (grip && !carried) {
    ctx.fillStyle = "rgba(41, 37, 36, 0.75)";
    ctx.beginPath();
    ctx.arc(grip.x, grip.y, 9, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = "white";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      ctx.moveTo(grip.x - 5 * dx, grip.y - 5 * dy);
      ctx.lineTo(grip.x + 5 * dx, grip.y + 5 * dy);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** While a feature is carried: the elements it cannot go to (they are greyed out). */
function notCandidates(): Set<number> | null {
  if (!carried) return null;
  const f = carried.f;
  return new Set(scene.elements.filter((el) => !matches(el, f)).map((el) => el.id));
}

function renderTemplate(): void {
  const clear = $<HTMLButtonElement>("#group-clear");
  clear.hidden = mode !== "analyse" || !image || !scene.group;
  clear.textContent = `Gruppenwahl ${scene.group ?? ""} aufheben`;
}

/** Undo the choice of a group in the table (the assignments go with it). */
$("#group-clear").addEventListener("click", () => {
  if (!scene.group) return;
  checkpoint();
  scene.group = undefined;
  scene.assign = {};
  changed();
});

// Picking a chip of the template up, or its grip, before anything else on the stage.
canvas.addEventListener(
  "pointerdown",
  (e) => {
    if (mode !== "analyse" || e.button !== 0) return;
    const t = fitState().template;
    if (!t || !image) return;
    const r = canvas.getBoundingClientRect();
    const at = { x: e.clientX - r.left, y: e.clientY - r.top };
    const hit = templateHitAt(templateHits, at.x, at.y);
    const grip = templateGrip(t);
    if (hit) carried = { f: hit.f, at };
    else if (grip && Math.hypot(grip.x - at.x, grip.y - at.y) <= 11) gripDrag = { from: at, T: templatePlacement(t) };
    else return;
    e.stopImmediatePropagation();
    e.preventDefault();
    requestRender();
  },
  { capture: true },
);

window.addEventListener("pointermove", (e) => {
  if (!carried && !gripDrag) return;
  const r = canvas.getBoundingClientRect();
  const at = { x: e.clientX - r.left, y: e.clientY - r.top };
  if (carried) {
    carried = { ...carried, at };
    pointer = at;
  } else if (gripDrag && templateFree) {
    const [dx, dy] = [(at.x - gripDrag.from.x) / view.scale, (at.y - gripDrag.from.y) / view.scale];
    templateFree = { ...templateFree, T: { ...gripDrag.T, tx: gripDrag.T.tx + dx, ty: gripDrag.T.ty + dy } };
  }
  requestRender();
});

window.addEventListener("pointerup", (e) => {
  if (gripDrag) {
    gripDrag = null;
    requestRender();
    return;
  }
  if (!carried) return;
  const { f } = carried;
  carried = null;
  requestRender();
  const r = canvas.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
  const w = toWorld(view, { x: e.clientX - r.left, y: e.clientY - r.top });
  // only onto an element it can go to; elsewhere: its assignment taken back
  const id = hitElement(scene, w, (2 * HIT_PX) / view.scale);
  const el = id === null ? null : scene.elements.find((x) => x.id === id);
  assignFeature(f, el && matches(el, f) ? id : null);
});

/** The orbifold panel (L1): thumbnail of the flat orbifold, group, state. Rebuilt only when the orbifold changes. */
let shownOrbifold: AppOrbifold | null = null;
let shownState = "";
function renderOrbifoldPanel(): void {
  renderGroupGrid();
  renderTemplate();
  const m = orbifold.current;
  const pending = analysisPending();
  if (m !== shownOrbifold) {
    shownOrbifold = m;
    const thumb = $("#orbifold-thumb");
    const canvas = m.group ? thumbnail(m, 236, 150) : null;
    if (canvas) thumb.replaceChildren(canvas);
    else thumb.textContent = m.group ? "" : "leer – noch keine Symmetriegruppe";
  }
  const state = orbifoldState(m, pending);
  if (state === shownState) return;
  shownState = state;
  $("#orbifold-state").textContent = state;
  $("#orbifold-state").classList.toggle("pending", !!pending);
  $("#orbifold-thumb").classList.toggle("stale", !!pending);
}

/** In the analysis with a photo: what is still missing before the orbifold follows (null: nothing). */
function analysisPending(): string | null {
  if (mode !== "analyse" || !image) return null;
  const f = fitState();
  const names = labels(scene);
  const marked = orbifoldElements(scene);
  if (scene.elements.length === 0) return "Symmetrieelemente einzeichnen.";
  if (!f.group) return marked.length === 0 ? "Eine Gruppe wählen." : `Noch ${f.candidates.length} Gruppen möglich.`;
  if (f.reason) return `${f.group} passt nicht: ${f.reason}.`;
  const r = f.result;
  if (!r) return "Die Buchstaben des Orbifolds im Bild auf Elemente ziehen.";
  switch (r.status) {
    case "unassigned":
      return `Ohne Buchstaben: ${r.elements.map((id) => names.get(id) ?? "?").join(", ")}.`;
    case "underdetermined":
      return `Es fehlt noch: ${r.missing.map((x) => x.label).join(" oder ")}.`;
    case "failed":
      return "Einpassen fehlgeschlagen.";
    case "contradiction":
    case "inconsistent":
      return "Passt nicht zusammen – siehe Bild.";
    case "fitted":
      return null;
  }
}

function renderOrbifold(): void {
  const m = orbifold.current;
  const source = sourceFor(m);
  $<HTMLButtonElement>("#orb-undo").disabled = !orbifold.canUndo;
  if (!orb) {
    $("#orb-info").textContent = "3D-Ansicht wird geladen …";
    return;
  }
  orb.setBrush(brushNow()); // the width follows the size of the orbifold
  const info = orb.update(source, torus, m.strokes);
  $("#orb-body-controls").hidden = info?.view === "torus";
  $("#orb-width-value").textContent = brushLabel();
  const n = m.strokes.length;
  $("#orb-strokes").textContent = n ? `${n} Strich${n === 1 ? "" : "e"}` : "";
  $("#orb-inflate-value").textContent = `${Math.round(torus.inflate * 100)} %`;
  if (!source || !info) {
    $("#orb-info").textContent = m.group ? "Für diese Gruppe ließ sich kein Körper bauen." : "";
    return;
  }
  // One factual line: which body, and whether the texture is distorted.
  const f = (x: number) => `×${x.toFixed(2).replace(".", ",")}`;
  if (info.view === "torus") {
    $("#orb-info").textContent = `Torus · Textur außen ${f(info.stretch)}, innen ${f(info.squeeze)}`;
  } else {
    $("#orb-inflate-row").hidden = info.kind !== "pillow";
    $("#orb-slide-row").hidden = !info.shiftable;
    $("#orb-slide-value").textContent = `${Math.round(torus.slide * 100)} %`;
    const name = info.kind ? BODY_NAMES[info.kind] : "kein Körper";
    const distortion = info.stretch
      ? `Textur meist ${f(info.stretch[0])}–${f(info.stretch[1])}`
      : info.kind === "pillow" && torus.inflate > 0
        ? "aufgebläht leicht gedehnt"
        : "unverzerrt";
    $("#orb-info").textContent = `${name} · ${distortion}`;
  }
  status.textContent = brushOn
    ? "Pinsel: auf dem Körper ziehen malt, daneben ziehen dreht · B oder Esc beendet den Pinsel · ⌘Z nimmt zurück"
    : "Ziehen dreht · Pinsel (B, oder Shift halten) zum Malen · Scrollen zoomt · rechte Maustaste verschiebt · ⌘Z nimmt zurück";
}

// --- rendering ------------------------------------------------------------------

let renderQueued = false;
function requestRender(): void {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    render();
  });
}

function render(): void {
  renderToolbar();
  renderOrbifoldPanel();
  // Empty analysis (8.1): only the two ways in; the sidebar has nothing to show yet.
  const empty = mode === "analyse" && !image;
  $("#empty-start").hidden = !empty;
  $("#photo-credit").classList.toggle("off", mode !== "analyse" || empty);
  if (mode !== "analyse") renderContradiction(null);
  if (mode === "construct") {
    status.textContent = construct.render(size.width, size.height);
    return;
  }
  if (mode === "orbifold") {
    renderOrbifold();
    return;
  }
  if (mode === "mosaic") {
    mosaicEditor.draw(ctx, view, size.width, size.height, size.dpr);
    mosaicEditor.renderPanel();
    status.textContent = mosaicEditor.status();
    return;
  }
  if (mode === "generate") {
    syncGeneration();
    plane.setView(view, size.width, size.height);
    gen.draw(ctx, view, size.width, size.height, size.dpr);
    tileEditor.draw(ctx, view, size.dpr, altDown);
    tileEditor.renderPanel();
    status.textContent = tileEditor.status(altDown);
    return;
  }
  let ghost: { center: Point; order: RotationOrder } | null = null;
  let preview: Preview | null = null;
  // The element being placed, for the placement aid.
  let placing: AidElement | null = null;

  let snap: SnapShown | null = null;
  if (drag?.type === "create") {
    const line = snappedLine(drag);
    preview = { kind: drag.kind, from: line.points[0], to: line.points[1] };
    placing = { kind: drag.kind, points: [drag.from, drag.to] };
    snap = { corners: [...(drag.pinFrom ? [drag.from] : []), ...(drag.pinTo ? [drag.to] : [])], edge: line.edge, pinned: line.pinned };
  } else if (drag?.type === "handle" && drag.ref && drag.moved) {
    const id = drag.ref.id;
    placing = scene.elements.find((e) => e.id === id) ?? null;
  } else if (pointer && !drag && tool === "rotation" && !spaceDown) {
    const c = snapped(toWorld(view, pointer));
    ghost = { center: c.at, order };
    placing = { kind: "rotation", points: [ghost.center], order };
    snap = { corners: c.pinned ? [c.at] : [], edge: null, pinned: c.pinned };
  } else if (pointer && !drag && tool !== "select" && !spaceDown) {
    const c = snapped(toWorld(view, pointer));
    snap = { corners: c.pinned ? [c.at] : [], edge: null, pinned: c.pinned };
  }

  const domain = placed();
  const overlay = currentOverlay();
  const st = analysisState();
  const contradiction = fitContradiction() ?? (st.kind === "contradiction" ? st : null);
  draw(ctx, {
    view,
    ...size,
    image,
    imageSize,
    picture: imagePicture,
    marks: imageMarks,
    scene,
    preview,
    ghost,
    aid: placing && aidMode !== "off" ? { el: placing, mode: aidMode } : null,
    // the chosen group's orbifold is drawn over it all, with its letters (drawTemplateOverlay)
    orbifold: fitState().template ? null : domain?.orbifold ?? null,
    culprits: contradiction?.culprits ?? [],
    selected: new Set(scene.selected ?? []),
    selectionRect: drag?.type === "rect" ? { a: drag.from, b: drag.to } : null,
    hover: hoverPick(),
    // the letters stand at the orbifold in the picture, while it is there
    tags: fitState().template ? new Map() : featureTags(),
    snap: snap && { ...snap, all: tool !== "select" && snapOn() ? primitives!.corners : [] },
    overlay: overlay ? { mode: imageMode, result: overlay } : null,
    dim: notCandidates(),
  });
  drawTemplateOverlay();
  renderContradiction(image ? contradiction : null);
  renderCheckInfo(!!(image && domain), overlay);
  renderStatus();
}

/** When the picture has gone out of the view entirely (zoomed or scrolled away): how to get it back. */
function lostHint(): string {
  if (!image) return "";
  const w = imageSize?.w ?? image.naturalWidth;
  const h = imageSize?.h ?? image.naturalHeight;
  const a = { x: view.ox, y: view.oy };
  const b = { x: view.ox + w * view.scale, y: view.oy + h * view.scale };
  const out = b.x < 0 || b.y < 0 || a.x > canvas.clientWidth || a.y > canvas.clientHeight;
  return out ? "Das Bild liegt ausserhalb der Ansicht – F (Ansicht › Einpassen) holt es zurück · " : "";
}

function renderStatus(): void {
  const hints: Record<Tool, string> = {
    select: "Klick wählt aus, Shift-Klick ergänzt, nochmal klicken wechselt zum Element darunter · Leerfläche ziehen: Auswahlrechteck · die Auswahl bestimmt den Orbifold · Griffe ziehen · Entf löscht die Auswahl · Leertaste+Ziehen verschiebt",
    translation: "Von einem Punkt zu einem gleichwertigen Punkt ziehen, der nur durch Verschieben (ohne Drehen oder Spiegeln) entsteht",
    rotation: `Klicken setzt ein Drehzentrum der Ordnung ${order} (Tasten 2/3/4/6 wechseln)`,
    mirror: "Entlang der Spiegelachse ziehen",
    glide: "Entlang der Gleitachse ziehen – die Länge ist der Gleitvektor (meist eine halbe Verschiebung)",
  };
  let coords = "";
  if (pointer) {
    const w = toWorld(view, pointer);
    coords = ` · x ${w.x.toFixed(1)}, y ${w.y.toFixed(1)}`;
  }
  const snap = !primitives || tool === "select" ? "" : snapOn() ? " · rastet an Ecken und Kanten des SVG ein (verankert) – E schaltet es aus, Alt vorübergehend" : " · Einrasten aus – E schaltet es ein, Alt vorübergehend";
  status.textContent =
    lostHint() + hints[tool] + snap + " · Scrollen verschiebt, Pinch/⌘+Scrollen zoomt · ⌘Z rückgängig" + coords;
}

let constructTools: ToolList | null = null;
let analysisTools: ToolList | null = null;
let orbifoldTools: ToolList | null = null;
let generateTools: ToolList | null = null;
let mosaicTools: ToolList | null = null;
/** The brush, shared by the 3D body and the plane of the generation. */
let brushOn = false;

/** Colour and width of the brush (side panel). */
function brushNow(): { color: string; width: number } {
  const patch = orbifold.current.group?.patch;
  const percent = Number($<HTMLInputElement>("#orb-width").value);
  return { color: $<HTMLInputElement>("#orb-color").value, width: patch ? (percent / 100) * sizeOf(patch) : percent };
}

/** The brush width is a share of the orbifold's size: pattern units, the same on the body, on the plane and at every zoom. */
function brushLabel(): string {
  return `${Number($<HTMLInputElement>("#orb-width").value).toLocaleString("de-CH")} %`;
}

function renderToolbar(): void {
  constructTools?.render();
  analysisTools?.render();
  orbifoldTools?.render();
  generateTools?.render();
  mosaicTools?.render();
  canvas.style.cursor = mode === "generate" ? "grab" : tool === "select" ? "default" : "crosshair";
}

// --- actions --------------------------------------------------------------------

function setTool(t: Tool): void {
  tool = t;
  drag = null;
  renderToolbar();
  requestRender();
}

function setOrder(n: RotationOrder): void {
  order = n;
  // In the select tool, the order keys edit the selected rotation center;
  // in the rotation tool they only choose the order of the next one.
  const chosen = selectedElements(scene);
  const el = tool === "select" && chosen.length === 1 ? chosen[0] : undefined;
  if (el?.kind === "rotation" && el.order !== n) {
    checkpoint();
    el.order = n;
    changed();
  }
  renderToolbar();
  requestRender();
}

function finishCreate(d: Extract<Drag, { type: "create" }>): void {
  if (dist(d.from, d.to) * view.scale < 4) return; // just a click
  checkpoint();
  const { points, pinned } = snappedLine(d);
  addElement(scene, { kind: d.kind, points, ...(pinned ? { pinned: true } : {}) });
  changed();
}

/** The selection rectangle released: select what it touches (Shift: add); a mere click clears the selection. */
function finishRect(d: Extract<Drag, { type: "rect" }>): void {
  const clicked = dist(d.from, d.to) < 4;
  if (clicked) {
    if (!d.additive) setSelection([]);
    return;
  }
  const inside = elementsInRect(scene, toWorld(view, d.from), toWorld(view, d.to));
  setSelection(d.additive ? [...(scene.selected ?? []), ...inside] : inside);
}

function moveHandle(ref: HandleRef, to: Point): void {
  const el = scene.elements.find((e) => e.id === ref.id);
  if (!el) return;
  el.points[ref.index] = to;
}

function fitView(): void {
  if (mode === "construct") construct.fit();
  else if (mode === "orbifold") orb?.resetCamera();
  else if (mode === "generate") view = gen.fitView(size.width, size.height);
  else if (mode === "mosaic") {
    const b = mosaicEditor.bounds();
    view = b ? fitRect(b.w * 1.4, b.h * 1.4, size.width, size.height) : { scale: 1, ox: size.width / 2, oy: size.height / 2 };
    if (b) view = { ...view, ox: view.ox - (b.x - 0.2 * b.w) * view.scale, oy: view.oy - (b.y - 0.2 * b.h) * view.scale };
  }
  else if (image) view = fitRect(imageSize?.w ?? image.naturalWidth, imageSize?.h ?? image.naturalHeight, size.width, size.height);
  requestRender();
}

/** Load a photo (or an SVG, kept as a vector image) into the analysis. */
function loadImage(url: string, credit: string | null = null, vector = /\.svg$/i.test(url)): void {
  void loadImageAsync(url, credit, vector);
}

async function loadImageAsync(url: string, credit: string | null, vector: boolean): Promise<void> {
  // An SVG is read as text and shown from a data URL of it: the orbifold keeps that source.
  let svg: string | null = null;
  if (vector) {
    try {
      svg = await (await fetch(url)).text();
    } catch {
      svg = null; // shown as a picture all the same, taken as a raster
    }
  }
  showImage(svg, svg ? null : url, credit, false);
}

/** An SVG given as text into the analysis: a construction handed over, or shown anew in another look (`keepView`). */
function loadSvgText(svg: string, keepView: boolean): void {
  showImage(svg, null, null, keepView);
}

function showImage(svg: string | null, url: string | null, credit: string | null, keepView: boolean): void {
  let sketch: Sketch | null = null;
  if (svg && hasSketch(svg)) {
    try {
      sketch = readSketch(svg);
    } catch {
      sketch = null; // shown as a drawing all the same
    }
  }
  const img = new Image();
  // A construction: shown without its own elements, which are drawn over it at a fixed size on the screen.
  const shown = sketch && svg ? new Image() : null;
  if (shown && svg) shown.src = svgDataUrl(strippedSvg(svg));
  img.onload = () => {
    imageSvg = svg;
    imageSketch = sketch;
    // The SVG's own size, unrounded: the picture's pixels (see svgSize).
    const own = svg ? svgSizeOf(svg) : null;
    imageSize = own;
    const [w, h] = own ? [own.w, own.h] : [img.naturalWidth || 300, img.naturalHeight || 150];
    primitives = svg ? primitivesFromSvg(svg, w, h, sketch) : null;
    imageMarks = null;
    if (sketch && svg) {
      const tree = svgTree(new DOMParser().parseFromString(svg, "image/svg+xml"));
      const toPicture = tree && sketchMatrix(tree, w, h);
      if (toPicture) imageMarks = sketchMarks(sketch, toPicture);
    }
    imagePicture = imageMarks ? shown : null;
    if (imagePicture && !imagePicture.complete) imagePicture.onload = () => requestRender();
    renderSnapToggle();
    showMessage(null);
    // Example photos name their author and licence on the stage.
    $("#photo-credit").textContent = credit ?? "";
    $("#photo-credit").hidden = !credit;
    image = img;
    // Another picture than the one the elements were drawn on: it starts without them (⌘Z brings them back).
    const key = pictureKey(svg, img, credit);
    if (!keepView && scene.picture !== key) {
      if (scene.elements.length || scene.group) {
        checkpoint();
        scene = { ...emptyScene(), picture: key };
        showMessage("Ein neues Bild: die Symmetrieelemente und die Gruppe des vorigen Bildes sind weggeräumt. ⌘Z holt sie zurück.");
      } else scene.picture = key;
    } else if (keepView) scene.picture = key; // the same picture, restyled
    if (!keepView) fitView();
    requestRender();
    applyFit(); // a restored placement: its elements are corrected as after any change
    saveScene();
    syncOrbifoldFromAnalysis(); // a new photo with the elements already drawn
  };
  img.onerror = () => {
    showMessage("Das Bild konnte nicht geladen werden. Ist es ein Foto (JPEG, PNG, WebP) oder ein SVG? Ein anderes Bild öffnen: Datei → Bild öffnen … (⌘O).");
  };
  img.src = svg ? svgDataUrl(svg) : url!;
}

/** ⌘Z, ⇧⌘Z: construction and analysis have their own histories (the analysis none to redo); elsewhere the orbifold's. */
function undoInView(redo: boolean): void {
  if (mode === "construct") {
    if (redo) construct.redo();
    else construct.undo();
  } else if (mode === "analyse") {
    if (!redo) undo();
  } else if (mode === "generate") {
    if (redo) tileEditor.redo();
    else tileEditor.undo();
  } else if (mode === "mosaic") {
    if (redo) mosaicEditor.redo();
    else mosaicEditor.undo();
  } else if (redo) orbifold.redo();
  else orbifold.undo();
  requestRender();
}

/** Datei → Symmetrie bestimmen: the construction as its file shows it, as the picture of the analysis. */
function annotateConstruction(): void {
  setMode("analyse");
  nameOrbifoldAfter(sketchName());
  loadSvgText(sketchSvg(construct.sketch, sketchName()), false);
}

/** The look of the construction in the picture changed (groups shown or hidden, names): its CSS written anew, everything else as it was. */
function restyleImage(change: (s: Sketch) => Sketch): void {
  if (!imageSketch || !imageSvg) return;
  loadSvgText(restyledSvg(imageSvg, change(imageSketch)), true);
}

// --- input ------------------------------------------------------------------------

canvas.addEventListener("pointerdown", (e) => {
  const s = screenPos(e);
  pointer = s;
  canvas.setPointerCapture(e.pointerId);

  if (e.button === 1 || e.button === 2 || spaceDown) {
    drag = { type: "pan", start: s, startView: view };
    return;
  }
  if (e.button !== 0) return;
  if (mode === "mosaic") {
    // On a tile it is moved (or the rapport given); elsewhere the view.
    if (mosaicEditor.down(toWorld(view, s), view.scale, e.shiftKey, e.altKey)) drag = { type: "mosaic" };
    else drag = { type: "pan", start: s, startView: view };
    requestRender();
    return;
  }
  if (mode === "generate") {
    // Dragging moves the plane; a click without moving goes to the tiles (pointerup).
    drag = { type: "pan", start: s, startView: view, click: true };
    requestRender();
    return;
  }

  const w = toWorld(view, s);
  switch (tool) {
    case "select": {
      const radius = HIT_PX / view.scale;
      const ids = hitsAt(scene, w, radius);
      if (ids.length === 0) {
        // Empty area: a selection rectangle (a mere click clears the selection, see pointerup).
        drag = { type: "rect", from: s, to: s, additive: e.shiftKey };
        break;
      }
      // Dragging moves a handle – of a selected element if one lies here – and leaves the
      // selection (and with it the orbifold) as it is; a click picks an element (pointerup).
      const handles = handlesAt(scene, w, radius);
      const ref = handles.find((h) => isSelected(h.id)) ?? handles[0] ?? null;
      if (ref) checkpoint();
      drag = { type: "handle", ref, last: w, start: s, moved: false, ids, additive: e.shiftKey };
      break;
    }
    case "rotation": {
      checkpoint();
      const c = snapped(w);
      addElement(scene, { kind: "rotation", points: [c.at], order, ...(c.pinned ? { pinned: true } : {}) });
      changed();
      break;
    }
    default: {
      const c = snapped(w);
      drag = { type: "create", kind: tool, from: c.at, to: c.at, pinFrom: c.pinned, pinTo: c.pinned };
    }
  }
  requestRender();
});

canvas.addEventListener("pointermove", (e) => {
  const s = screenPos(e);
  pointer = s;
  shiftDown = e.shiftKey;
  altDown = e.altKey;
  if (mode === "generate") tileEditor.move(toWorld(view, s), view.scale);
  if (mode === "mosaic") {
    mosaicEditor.move(toWorld(view, s), view.scale, e.altKey);
    if (drag?.type === "mosaic") return requestRender();
  }
  if (drag?.type === "pan") {
    if (drag.click && dist(s, drag.start) < 4) return requestRender();
    if (drag.click) drag.click = false;
    view = { ...drag.startView, ox: drag.startView.ox + s.x - drag.start.x, oy: drag.startView.oy + s.y - drag.start.y };
  } else if (mode === "generate") {
    requestRender();
    return;
  } else if (drag?.type === "handle") {
    drag.moved ||= dist(s, drag.start) >= 4;
    const ref = drag.ref;
    if (!drag.moved || !ref) return;
    drag.last = toWorld(view, s);
    moveHandle(ref, drag.last);
  } else if (drag?.type === "create") {
    altDown = e.altKey;
    const c = snapped(toWorld(view, s));
    drag.to = c.at;
    drag.pinTo = c.pinned;
  } else if (drag?.type === "rect") {
    drag.to = s;
  }
  requestRender();
});

canvas.addEventListener("pointerup", (e) => {
  if (drag?.type === "pan" && drag.click && mode === "generate") tileEditor.click(toWorld(view, screenPos(e)), view.scale, e.shiftKey, e.altKey);
  if (drag?.type === "mosaic") mosaicEditor.up();
  if (drag?.type === "create") finishCreate(drag);
  if (drag?.type === "handle") {
    const d = drag;
    if (d.moved && d.ref) changed();
    else {
      if (d.ref) history.pop(); // nothing moved
      drag = null;
      applyPick(d.start, d.ids, d.additive);
    }
  }
  if (drag?.type === "rect") finishRect(drag);
  drag = null;
  requestRender();
});

canvas.addEventListener("pointerleave", () => {
  if (!drag) {
    pointer = null;
    requestRender();
  }
});

canvas.addEventListener("contextmenu", (e) => e.preventDefault());

canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : 1;
    if (e.ctrlKey || e.metaKey) {
      view = zoomAt(view, screenPos(e), wheelFactor(e.deltaY * unit));
    } else {
      view = { ...view, ox: view.ox - e.deltaX * unit, oy: view.oy - e.deltaY * unit };
    }
    requestRender();
  },
  { passive: false },
);

window.addEventListener("keydown", (e) => {
  // Shortcuts work everywhere except in text fields (checkboxes and sliders keep focus after a click).
  if (e.target instanceof HTMLInputElement && !["checkbox", "range"].includes(e.target.type)) return;
  // nor while a dialog is open: what is typed is for it
  if (document.querySelector("dialog[open]")) return;
  if (e.key === "Shift") {
    shiftDown = true;
    requestRender();
  }
  if (e.key === "Alt") {
    altDown = true;
    requestRender();
  }
  // Menu shortcuts.
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    if (mode === "construct") void saveConstruction();
    else if (mode === "generate") void saveTiles();
    else if (mode === "mosaic") void mosaicFile(() => mosaicEditor.save());
    else if (orbifold.current.group) void saveOrbifold();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "o") {
    e.preventDefault();
    if (mode === "construct") $<HTMLInputElement>("#construction-file").click();
    else if (mode === "generate") $<HTMLInputElement>("#tile-file").click();
    else if (mode === "mosaic") $<HTMLInputElement>("#mosaic-file").click();
    else openPhoto();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d" && mode === "mosaic") {
    e.preventDefault();
    mosaicEditor.duplicateSelected();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a" && (mode === "analyse" || mode === "construct" || mode === "generate" || mode === "mosaic")) {
    e.preventDefault();
    if (mode === "construct") construct.selectAll();
    else if (mode === "mosaic") mosaicEditor.selectAll();
    else if (mode === "generate") tileEditor.selectAll();
    else setSelection(scene.elements.map((x) => x.id));
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    undoInView(e.shiftKey);
    return;
  }
  if (e.metaKey || e.ctrlKey) return;

  if (mode === "construct") {
    if (e.key === "Enter" && construct.tool === "group") {
      e.preventDefault();
      $("#group-name").focus();
    } else if (!constructTools?.handleKey(e)) construct.handleKey(e);
    return;
  }
  if (mode === "orbifold") {
    if (orbifoldTools?.handleKey(e)) return;
    if (e.key === "f" || e.key === "F") fitView();
    if (e.key === "Escape" && brushOn) {
      brushOn = false;
      orb?.setPaintMode(false);
      requestRender();
    }
    return;
  }
  if (mode === "mosaic") {
    if (mosaicTools?.handleKey(e) || mosaicEditor.key(e)) {
      requestRender();
      return;
    }
    if (e.key === "f" || e.key === "F") fitView();
    else if (e.key === "+" || e.key === "=") view = zoomAt(view, { x: size.width / 2, y: size.height / 2 }, 1.25);
    else if (e.key === "-") view = zoomAt(view, { x: size.width / 2, y: size.height / 2 }, 0.8);
    requestRender();
    return;
  }
  if (mode === "generate") {
    if (generateTools?.handleKey(e) || tileEditor.key(e)) {
      requestRender();
      return;
    }
    if (e.key === "f" || e.key === "F") fitView();
    else if (e.key === "+" || e.key === "=") view = zoomAt(view, { x: size.width / 2, y: size.height / 2 }, 1.25);
    else if (e.key === "-") view = zoomAt(view, { x: size.width / 2, y: size.height / 2 }, 0.8);
    else if (e.key === " ") {
      e.preventDefault();
      spaceDown = true;
    }
    requestRender();
    return;
  }

  if (analysisTools?.handleKey(e)) {
    // a tool key (toggles, or activates while held)
  } else if (ROTATION_ORDERS.includes(Number(e.key) as RotationOrder)) setOrder(Number(e.key) as RotationOrder);
  else if ((e.key === "e" || e.key === "E") && primitives) setSnapping(!snapping);
  else if (e.key === "Delete" || e.key === "Backspace") deleteSelected();
  else if (e.key === "Escape") {
    drag = null;
    setSelection([]);
    setTool("select");
  } else if (e.key === "f" || e.key === "F") fitView();
  else if (e.key === "+" || e.key === "=") view = zoomAt(view, { x: size.width / 2, y: size.height / 2 }, 1.25);
  else if (e.key === "-") view = zoomAt(view, { x: size.width / 2, y: size.height / 2 }, 0.8);
  else if (e.key === " ") {
    e.preventDefault();
    spaceDown = true;
    canvas.style.cursor = "grab";
  }
  requestRender();
});

window.addEventListener("keyup", (e) => {
  if (e.key === "Shift") shiftDown = false;
  if (e.key === "Alt") altDown = false;
  if (!(e.target instanceof HTMLInputElement && !["checkbox", "range"].includes(e.target.type))) {
    if (mode === "construct") {
      if (!constructTools?.handleKey(e)) construct.handleKey(e);
    } else if (mode === "analyse") analysisTools?.handleKey(e);
    else if (mode === "orbifold") orbifoldTools?.handleKey(e);
    else if (mode === "generate") generateTools?.handleKey(e);
    else if (mode === "mosaic") mosaicTools?.handleKey(e);
  }
  if (e.key === " ") {
    spaceDown = false;
    renderToolbar();
  }
  requestRender();
});

window.addEventListener("blur", () => {
  shiftDown = false;
  spaceDown = false;
});

// Image: file picker, drag & drop, example.
$<HTMLInputElement>("#file").addEventListener("change", (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (file) nameOrbifoldAfter(file.name);
  if (file) loadImage(URL.createObjectURL(file), null, file.type === "image/svg+xml");
});
stage.addEventListener("dragover", (e) => {
  e.preventDefault();
  stage.classList.add("dragover");
});
stage.addEventListener("dragleave", () => stage.classList.remove("dragover"));
stage.addEventListener("drop", (e) => {
  e.preventDefault();
  stage.classList.remove("dragover");
  const file = e.dataTransfer?.files[0];
  if (!file) return;
  // A construction dropped onto the analysis is its picture there.
  if (isConstructionFile(file.name) && mode !== "analyse") void openConstruction(file);
  else if (isOrbifoldFile(file)) void openOrbifold(file);
  else if (isMosaicFile(file.name)) void mosaicFile(() => mosaicEditor.open(file), true);
  // Tiles dropped onto the Mosaik go into its library; elsewhere they are the tiles of the Parkettierung.
  else if (isTileFile(file.name) && mode === "mosaic") void mosaicFile(() => mosaicEditor.loadTiles(file));
  else if (isTileFile(file.name)) void openTiles(file);
  else if (isBandFile(file.name) && mode === "mosaic") void mosaicFile(() => mosaicEditor.loadTiles(file));
  else if (isBandFile(file.name)) void bandFile(() => tileEditor.openBands(file), true);
  else if (file.type.startsWith("image/")) {
    if (mode !== "analyse") setMode("analyse"); // photos go into the analysis (L6)
    nameOrbifoldAfter(file.name);
    loadImage(URL.createObjectURL(file), null, file.type === "image/svg+xml");
  }
});
// --- menu bar (L5) ------------------------------------------------------------------

/** Open a saved orbifold (».orbifold.svg«): it is the orbifold of every view from here on. */
async function openOrbifold(file: File): Promise<void> {
  try {
    orbifold.apply(await openOrbifoldFile(file));
    showMessage(null);
    orb?.resetCamera();
  } catch (err) {
    showMessage(`${err instanceof Error ? err.message : String(err)} Der bisherige Orbifold bleibt unverändert – eine andere Datei öffnen: Datei → Orbifold öffnen ….`);
  }
}

/** A file operation of the Mosaik; a message where it fails. `show`: go to the Mosaik. */
async function mosaicFile(run: () => Promise<void>, show = false): Promise<void> {
  try {
    await run();
    showMessage(null);
    if (show && mode !== "mosaic") setMode("mosaic");
    if (show) fitView();
  } catch (err) {
    showMessage(err instanceof Error ? err.message : String(err));
  }
}

/** A file operation on the bands of the Parkettierung; a message where it fails. `show`: go there. */
async function bandFile(run: () => Promise<void>, show = false): Promise<void> {
  try {
    await run();
    showMessage(null);
    if (show && mode !== "generate") setMode("generate");
  } catch (err) {
    showMessage(err instanceof Error ? err.message : String(err));
  }
}

/** Save the tiles of the Parkettierung as a set. */
async function saveTiles(): Promise<void> {
  try {
    await tileEditor.save();
    showMessage(null);
  } catch (err) {
    showMessage(`Speichern fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** Open a set of tiles: it replaces the tiles of the Parkettierung, which it shows. */
async function openTiles(file: File): Promise<void> {
  try {
    await tileEditor.open(file);
    showMessage(null);
    if (mode !== "generate") setMode("generate");
  } catch (err) {
    showMessage(`${err instanceof Error ? err.message : String(err)} Die bisherigen Kacheln bleiben.`);
  }
}

async function saveOrbifold(): Promise<void> {
  try {
    await saveOrbifoldFile(orbifold.current);
    showMessage(null);
  } catch (err) {
    showMessage(`Speichern fehlgeschlagen: ${err instanceof Error ? err.message : String(err)} Erst eine Gruppe wählen oder in der Symmetrie bestimmen, dann noch einmal speichern.`);
  }
}

/** Updates the form under the tool that makes groups. */
let refreshGroupForm: (picked: number, suggested: string) => void = () => undefined;

/** The actions on the selected elements, under the selection tool. */
function constructActions(panel: HTMLElement): void {
  for (const { id, label, shortcut } of CONSTRUCT_ACTIONS) {
    const b = document.createElement("button");
    b.dataset.action = id;
    b.innerHTML = `${label} <kbd>${shortcut}</kbd>`;
    b.addEventListener("click", () => construct.act(id));
    b.addEventListener("pointerenter", () => construct.offer(id));
    b.addEventListener("pointerleave", () => construct.offer(null));
    panel.append(b);
  }
}

function refreshConstructActions(panel: HTMLElement): void {
  for (const { id, hint } of CONSTRUCT_ACTIONS) {
    const b = panel.querySelector<HTMLButtonElement>(`[data-action=${id}]`)!;
    const reason = construct.unavailable(id);
    b.disabled = reason !== null;
    b.title = reason ?? hint;
    if (id === "hide") b.firstChild!.textContent = construct.showsAgain ? "Einblenden " : "Ausblenden ";
  }
}

/** The groups that can be applied, under that tool: what each needs and what it makes. */
function refreshProcedures(panel: HTMLElement): void {
  const { procedures, procedure } = construct;
  const texts = procedures.map((p) => ({ p, text: `(${p.inputs.join(", ")}) → ${p.results.join(", ")}` }));
  const key = JSON.stringify([texts.map(({ p, text }) => p.group + text), procedure?.group]);
  if (panel.dataset.key === key) return;
  panel.dataset.key = key;
  panel.replaceChildren(
    ...texts.map(({ p, text }) => {
      const b = document.createElement("button");
      b.classList.toggle("active", p.group === procedure?.group);
      b.dataset.group = p.group;
      b.title = `${p.group}: aus ${p.inputs.length === 1 ? "einem Punkt" : `${p.inputs.length} Punkten`} in ${p.steps.length === 1 ? "einem Schritt" : `${p.steps.length} Schritten`}`;
      b.append(Object.assign(document.createElement("span"), { textContent: p.group }), Object.assign(document.createElement("small"), { textContent: text }));
      b.addEventListener("click", () => construct.choose(p.group));
      return b;
    }),
  );
  if (!procedures.length) panel.textContent = "Noch keine eigene Gruppe. Erst mit »Gruppieren« (G) eine bilden.";
}

async function openConstruction(file: File): Promise<void> {
  try {
    await construct.open(file);
    showMessage(null);
    if (mode !== "construct") setMode("construct");
  } catch (err) {
    showMessage(`${err instanceof Error ? err.message : String(err)} Die bisherige Konstruktion bleibt unverändert – eine andere Datei öffnen: Datei → Konstruktion öffnen ….`);
  }
}

async function saveConstruction(): Promise<void> {
  try {
    await construct.save();
    showMessage(null);
  } catch (err) {
    showMessage(`Speichern fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** Saved orbifolds are SVG drawings too; their name tells them apart from other pictures. */
const isOrbifoldFile = (file: File): boolean => isOrbifoldName(file.name);

/** Photos are only loaded into the analysis (L6). */
function openPhoto(): void {
  if (mode !== "analyse") setMode("analyse");
  $<HTMLInputElement>("#file").click();
}

/** Example photos (free licences, see public/beispiele/NACHWEIS.md) and the drawn test pattern. */
const EXAMPLES = [
  { label: "Die 17 Ornamentgruppen", file: "beispiele/ornamentgruppen.svg", credit: null },
  { label: "Alhambra: Alicatado mit Stern", file: "beispiele/alhambra-alicatado.jpg", credit: "Foto: Patrick.charpiat, CC BY 3.0, Wikimedia Commons" },
  { label: "Alhambra: Dreiecksmuster", file: "beispiele/alhambra-p3.jpg", credit: "Foto: Dmharvey, CC BY-SA 3.0, Wikimedia Commons" },
  { label: "Alhambra: Flechtband an der Wand", file: "beispiele/alhambra-wand.jpg", credit: "Foto: michael clarke stuff, CC BY-SA 2.0, Wikimedia Commons (verkleinert)" },
  { label: "Testmuster (gezeichnet)", file: "beispiel.svg", credit: null },
];

function loadExample(example = EXAMPLES[0]): void {
  if (mode !== "analyse") setMode("analyse");
  nameOrbifoldAfter(example.file);
  loadImage(import.meta.env.BASE_URL + example.file, example.credit);
}

async function exportTiling(format: "png" | "svg" = "png", resolution = 2): Promise<void> {
  const m = orbifold.current;
  const out = m.group ? await gen.exportView({ patch: m.group.patch, picture: m.motif, strokes: m.strokes }, view, size.width, size.height, format, resolution).catch(() => null) : null;
  if (!out) {
    showMessage("Export nicht möglich: Ist der Orbifold leer? Eine Gruppe wählen oder in der Symmetrie bestimmen, dann noch einmal exportieren.");
    return;
  }
  await saveFile(out.blob, { name: out.filename.replace(/\.(svg|png)$/, ""), ending: `.${format}`, description: `Parkettierung als ${format.toUpperCase()}` });
}

/** The documentation on GitHub (docs/): its start, and the page of each view. */
const DOCS = "https://github.com/linusmeienberg/tiler/blob/main/docs";
const VIEW_DOCS: Record<Mode, [string, string]> = {
  construct: ["konstruktion", "Konstruktion"],
  analyse: ["symmetrie", "Symmetrie"],
  orbifold: ["orbifold", "Orbifold"],
  generate: ["parkettierung", "Parkettierung"],
  mosaic: ["mosaik", "Mosaik"],
};
const CREDITS = "https://github.com/linusmeienberg/tiler/blob/main/public/beispiele/NACHWEIS.md";

/** Datei → Neu, in the construction: an empty one (undoable). Elsewhere: no photo, no elements, an empty orbifold (the orbifold's undo keeps the old one). */
function newWorkspace(): void {
  if (mode === "construct") {
    construct.clear();
    showMessage(null);
    return;
  }
  if (mode === "mosaic") {
    // A new mosaic from the same library (⌘Z takes it back).
    mosaicEditor.history.apply({ ...mosaicEditor.history.current, placements: [], rapport: undefined });
    showMessage(null);
    return;
  }
  checkpoint();
  scene = emptyScene();
  image = null;
  imageMode = "original";
  overlayCache = null;
  $("#photo-credit").hidden = true;
  showMessage(null);
  orbifold.apply(withGroup(null));
  setMode("analyse");
  setTool("select");
  changed();
}

$("#start-photo").addEventListener("click", openPhoto);
$("#start-example").addEventListener("click", () => loadExample());
$("#message-close").addEventListener("click", () => showMessage(null));

/** In which view an item has a function. */
const only = (...ms: Mode[]) => (): boolean => ms.includes(mode);
const ORBIFOLD_MODES: Mode[] = ["analyse", "orbifold", "generate"];

const menubar = createMenubar($("#menubar"), [
  {
    label: "Datei",
    // Made anew when it opens: the sizes of the PNG export, and what the library holds.
    items: () => [
      { label: "Neu", hint: "In der Konstruktion: ein leeres Blatt (⌘Z nimmt es zurück). Sonst: ein leerer Arbeitsbereich ohne Bild, Elemente und Orbifold", action: newWorkspace },
      SEPARATOR,
      { label: "Konstruktion öffnen …", shown: only("construct"), shortcut: "⌘O", hint: "Eine gespeicherte Konstruktion öffnen (».construction.svg«)", action: () => $<HTMLInputElement>("#construction-file").click() },
      {
        label: "Konstruktion speichern …",
        shown: only("construct"),
        shortcut: "⌘S",
        hint: "Als »name.construction.svg« speichern: eine Zeichnung für jedes Grafikprogramm, die Konstruktionsschritte stecken in der Datei",
        unavailable: () => (construct.isEmpty ? "Noch nichts konstruiert." : null),
        action: () => void saveConstruction(),
      },
      SEPARATOR,
      {
        label: "Symmetrie bestimmen",
        shown: only("construct"),
        hint: "Die Konstruktion als Bild in die Ansicht Symmetrie geben, so wie ihre Datei sie zeigt: Symmetrieelemente rasten dort exakt an ihren Punkten und Geraden ein",
        unavailable: () => (construct.isEmpty ? "Noch nichts konstruiert." : null),
        action: annotateConstruction,
      },
      SEPARATOR,
      { label: "Bild öffnen …", shown: only("analyse"), shortcut: "⌘O", hint: "Ein Bild öffnen, um seine Symmetrie zu bestimmen: ein Foto, eine Zeichnung als SVG oder eine gespeicherte Konstruktion (».construction.svg«)", action: openPhoto },
      { label: "Orbifold öffnen …", shown: only(...ORBIFOLD_MODES), hint: "Einen gespeicherten Orbifold öffnen (».orbifold.svg«): er gilt dann in Symmetrie, Orbifold und Parkettierung", action: () => $<HTMLInputElement>("#orbifold-file").click() },
      {
        label: "Orbifold speichern …",
        shown: only(...ORBIFOLD_MODES),
        shortcut: () => (mode === "generate" ? "" : "⌘S"),
        hint: "Als »name.symbol.orbifold.svg« speichern: der Orbifold mit Motiv und Malerei als Zeichnung, Gruppe und Patch in der Datei",
        unavailable: () => (orbifold.current.group ? null : "Der Orbifold ist noch leer: erst eine Symmetriegruppe wählen oder bestimmen."),
        action: () => void saveOrbifold(),
      },
      SEPARATOR,
      { label: "Mosaik öffnen …", shown: only("mosaic"), shortcut: "⌘O", hint: "Ein gespeichertes Mosaik öffnen (».mosaic.svg«), mit seiner Bibliothek und seinem Rapport", action: () => $<HTMLInputElement>("#mosaic-file").click() },
      {
        label: "Mosaik speichern …",
        shown: only("mosaic"),
        shortcut: "⌘S",
        hint: "Als »name.mosaic.svg« speichern: eine Zeichnung des Mosaiks, mit Bibliothek, Platzierungen und Rapport in der Datei",
        unavailable: () => (mosaicEditor.history.current.placements.length ? null : "Das Mosaik ist noch leer."),
        action: () => void mosaicFile(() => mosaicEditor.save()),
      },
      {
        label: "Kacheln und Bänder der Parkettierung übernehmen",
        shown: only("mosaic"),
        hint: "Die Kacheln und Bandlinien, die jetzt in der Parkettierung gezeichnet sind (auch zusammengesetzte), in die Bibliothek legen – ohne sie erst zu speichern",
        unavailable: () => (tileEditor.hasTiles || tileEditor.hasBands ? null : "In der Parkettierung ist noch nichts gezeichnet."),
        action: () => mosaicEditor.takeIn({ tiles: tileEditor.tiles, bands: tileEditor.bands, tileGroups: tileEditor.tileGroups, bandGroups: tileEditor.bandGroups }),
      },
      {
        label: "Bibliothek leeren",
        shown: only("mosaic"),
        hint: (() => {
          const { placed } = mosaicEditor.libraryCount;
          return placed ? `Alle Stücke aus der Bibliothek nehmen, die nicht im Mosaik liegen; die ${placed} im Mosaik bleiben (⌘Z nimmt es zurück)` : "Alle Stücke aus der Bibliothek nehmen (⌘Z nimmt es zurück)";
        })(),
        unavailable: () => {
          const { all, placed } = mosaicEditor.libraryCount;
          return all === 0 ? "Die Bibliothek ist leer." : all === placed ? "Alle Stücke der Bibliothek liegen im Mosaik: erst dort löschen." : null;
        },
        action: () => mosaicEditor.clearLibrary(),
      },
      { label: "Kacheln und Bänder laden …", shown: only("mosaic"), hint: "Kachel- und Bändersätze (».tile.svg«, ».band.svg« aus der Parkettierung) in die Bibliothek laden; auch mehrere", action: () => $<HTMLInputElement>("#mosaic-tiles-file").click() },
      SEPARATOR,
      ...(["svg", "png"] as const).flatMap((format) =>
        (["rapport", "mosaic"] as const).map((what) => ({
          label: `${what === "rapport" ? "Rapport" : "Mosaik"} als ${format.toUpperCase()} exportieren …`,
          shown: only("mosaic"),
          hint:
            what === "rapport"
              ? "Das Mosaik mit seinen Kopien, auf den Rapport zugeschnitten (bei einem rechteckigen Rapport eine nahtlose Kachel)"
              : "Das Mosaik, wie es ist – mit den Kopien des Rapports, wenn sie gezeigt sind",
          unavailable: () => (!mosaicEditor.history.current.placements.length ? "Das Mosaik ist noch leer." : what === "rapport" && !mosaicEditor.history.current.rapport ? "Noch kein Rapport: Werkzeug Rapport (T)." : null),
          action: () => void mosaicFile(() => mosaicEditor.export(what, format)),
        })),
      ),
      { label: "Bänder öffnen …", shown: only("generate"), hint: "Einen gespeicherten Bändersatz öffnen (».band.svg«); er ersetzt die Bänder hier (⌘Z nimmt es zurück)", action: () => $<HTMLInputElement>("#band-file").click() },
      {
        label: "Bänder speichern …",
        shown: only("generate"),
        hint: "Die Bandlinien als Satz »name.band.svg« speichern: eine Zeichnung mit ihren genauen Linien – Breite und Flechtung bekommen sie im Mosaik",
        unavailable: () => (tileEditor.hasBands ? null : "Noch keine Bandlinien: mit dem Werkzeug »Band« (N) welche zeichnen."),
        action: () => void bandFile(() => tileEditor.saveBands()),
      },
      { label: "Kacheln öffnen …", shown: only("generate"), shortcut: "⌘O", hint: "Einen gespeicherten Kachelsatz öffnen (».tile.svg«); er ersetzt die Kacheln hier (⌘Z nimmt es zurück)", action: () => $<HTMLInputElement>("#tile-file").click() },
      {
        label: "Kacheln speichern …",
        shown: only("generate"),
        shortcut: "⌘S",
        hint: "Die Kacheln als Satz »name.tile.svg« speichern: eine Zeichnung der Kacheln, mit ihren genauen Umrissen und Farben in der Datei – das Baumaterial für das Mosaik",
        unavailable: () => (tileEditor.hasTiles ? null : "Noch keine Kacheln: mit dem Werkzeug »Kachel« (M) welche zeichnen."),
        action: () => void saveTiles(),
      },
      SEPARATOR,
      // The visible part of the Parkettierung: as PNG at a resolution (its size in pixels in the tooltip), or as SVG.
      ...gen.RESOLUTIONS.map((k) => ({
        label: `Als PNG exportieren (${k}×) …`,
        hint: `Den sichtbaren Ausschnitt der Parkettierung als PNG speichern: ${Math.round(size.width * k)} × ${Math.round(size.height * k)} Pixel, ${k} je Bildschirmpunkt in jeder Richtung`,
        shown: only("generate"),
        unavailable: () => (!orbifold.current.group ? "Der Orbifold ist leer: erst eine Symmetriegruppe wählen oder bestimmen." : null),
        action: () => void exportTiling("png", k),
      })),
      {
        label: "Als SVG exportieren …",
        hint: "Den sichtbaren Ausschnitt der Parkettierung als SVG speichern: exakt, die Malerei als Pfade, das Bild eingebettet",
        shown: only("generate"),
        unavailable: () => (!orbifold.current.group ? "Der Orbifold ist leer: erst eine Symmetriegruppe wählen oder bestimmen." : null),
        action: () => void exportTiling("svg"),
      },
    ],
  },
  {
    label: "Bearbeiten",
    items: [
      {
        label: "Rückgängig",
        shortcut: "⌘Z",
        hint: "Den letzten Schritt zurücknehmen (Konstruktion und Symmetrie haben je ihren eigenen Verlauf, sonst der des Orbifolds)",
        action: () => undoInView(false),
      },
      {
        label: "Wiederholen",
        shortcut: "⇧⌘Z",
        hint: "Den zurückgenommenen Schritt wiederholen",
        shown: () => mode !== "analyse", // the analysis keeps no steps to redo
        action: () => undoInView(true),
      },
      SEPARATOR,
      ...(["prune", "detach"] as const).map((action) => ({
        label: action === "prune" ? "Elemente löschen" : "Elemente herauslösen",
        shown: only("construct"),
        shortcut: action === "prune" ? "Entf" : "⇧Entf",
        hint: action === "prune" ? "In der Konstruktion: die ausgewählten Elemente mit allem löschen, was davon abhängt" : "In der Konstruktion: nur die ausgewählten Elemente löschen; was darauf aufbaut, bekommt freie Punkte",
        unavailable: () => construct.unavailable(action),
        action: () => construct.act(action),
      })),
      {
        label: "Elemente aus- oder einblenden",
        shown: only("construct"),
        shortcut: "H",
        hint: "In der Konstruktion: die ausgewählten Elemente der Gruppe »konstruktionshelfer« zuteilen, die ausgeblendet ist, oder sie wieder herausnehmen",
        unavailable: () => construct.unavailable("hide"),
        action: () => construct.act("hide"),
      },
      SEPARATOR,
      {
        label: "Alle auswählen",
        shown: only("construct", "analyse", "generate", "mosaic"),
        shortcut: "⌘A",
        hint: "Alle Elemente oder Kacheln auswählen (in der Symmetrie bestimmen die Elemente dann den Orbifold)",
        unavailable: () => (mode === "construct" ? (construct.isEmpty ? "Noch nichts konstruiert." : null) : mode === "generate" ? (tileEditor.hasTiles ? null : "Noch keine Kacheln.") : mode === "mosaic" ? (mosaicEditor.history.current.placements.length ? null : "Noch keine Kacheln im Mosaik.") : scene.elements.length ? null : "Noch keine Elemente eingezeichnet."),
        action: () => (mode === "construct" ? construct.selectAll() : mode === "generate" ? tileEditor.selectAll() : mode === "mosaic" ? mosaicEditor.selectAll() : setSelection(scene.elements.map((x) => x.id))),
      },
      {
        label: "Auswahl löschen",
        shown: only("analyse", "generate", "mosaic"),
        shortcut: "Entf",
        hint: "Die ausgewählten Elemente bzw. Kacheln löschen",
        unavailable: () => ((mode === "generate" ? tileEditor.selectedCount : mode === "mosaic" ? mosaicEditor.selectedCount : scene.selected?.length) ? null : "Nichts ausgewählt."),
        action: () => (mode === "generate" ? tileEditor.deleteSelected() : mode === "mosaic" ? mosaicEditor.deleteSelected() : deleteSelected()),
      },
      {
        label: "Verdoppeln",
        shown: only("mosaic"),
        shortcut: "⌘D",
        hint: "Die ausgewählten Kacheln noch einmal, ein wenig daneben",
        unavailable: () => (mosaicEditor.selectedCount ? null : "Nichts ausgewählt."),
        action: () => mosaicEditor.duplicateSelected(),
      },
      {
        label: "Rapport löschen",
        shown: only("mosaic"),
        hint: "Den Rapport aufheben (die Kacheln bleiben)",
        unavailable: () => (mosaicEditor.history.current.rapport ? null : "Noch kein Rapport."),
        action: () => mosaicEditor.clearRapport(),
      },
      SEPARATOR,
      {
        label: "Alle Elemente löschen",
        shown: only("analyse"),
        hint: "Alle eingezeichneten Symmetrieelemente löschen, mit Auswahl, Gruppenwahl und Zuordnungen (⌘Z nimmt es zurück)",
        unavailable: () => (scene.elements.length ? null : "Noch keine Elemente eingezeichnet."),
        action: deleteAllElements,
      },
    ],
  },
  {
    label: "Beispiele",
    items: [
      ...EXAMPLES.map((e) => ({ label: e.label, shown: only("analyse"), hint: e.credit ? `In die Symmetrie laden – ${e.credit}` : "Ein gezeichnetes Testmuster mit der Symmetrie *442 in die Analyse laden", action: () => loadExample(e) })),
      SEPARATOR,
      { label: "Bildnachweise", shown: only("analyse"), hint: "Urheber und Lizenzen der Beispielfotos (öffnet GitHub)", action: () => window.open(CREDITS, "_blank", "noopener") },
    ],
  },
  {
    label: "Ansicht",
    // Made anew when it opens: the groups of a construction in the analysis' picture.
    items: () => [
      {
        label: "Einpassen",
        shortcut: "F",
        hint: "Bild bzw. Körper ganz in die Ansicht holen",
        action: () => {
          fitView();
          requestRender();
        },
      },
      {
        label: "Fundamentalbereich zeigen",
        shown: only("generate"),
        hint: "Den Umriss des Fundamentalbereichs über dem Muster zeigen – nur auf dem Bildschirm, nie im Export",
        checked: () => gen.domainShown(),
        action: () => {
          gen.showDomain(!gen.domainShown());
          requestRender();
        },
      },
      {
        label: "Kopien des Rapports",
        shown: only("mosaic"),
        hint: "Das Mosaik um seinen Rapport wiederholt zeigen, blasser",
        checked: () => mosaicEditor.showCopies,
        action: () => {
          mosaicEditor.showCopies = !mosaicEditor.showCopies;
          requestRender();
        },
      },
      {
        label: "Namen der Punkte",
        shown: only("construct"),
        shortcut: "N",
        hint: "Die Namen der Punkte in der Konstruktion zeigen oder verbergen – in der gespeicherten Datei als CSS (».name { display: none }«)",
        checked: () => construct.namesShown,
        action: () => {
          construct.toggleNames();
          requestRender();
        },
      },
      SEPARATOR,
      ...constructionLookItems(),
      SEPARATOR,
      ...(
        [
          ["original", "Bild: Original", "Das Foto, wie es ist"],
          ["reconstruction", "Bild: aus dem Orbifold", "Das Bild nur aus dem Inhalt des Orbifolds aufbauen, in jede Kopie gelegt"],
          ["difference", "Bild: Abweichung", "Wo das aufgebaute Bild vom Original abweicht"],
        ] as const
      ).map(([m, label, hint]) => ({
        label,
        hint,
        shown: only("analyse"),
        checked: () => imageMode === m,
        unavailable: m === "original" ? undefined : checkUnavailable,
        action: () => setImageMode(m),
      })),
      SEPARATOR,
      ...(
        [
          ["blend", "Platzierungshilfe: Überblenden", "Beim Platzieren eines Elements das Bild um das Element gespiegelt, gedreht bzw. verschoben darüberlegen: stimmt es, bleibt das Bild scharf, sonst entsteht ein Doppelbild"],
          ["difference", "Platzierungshilfe: Abweichung", "Beim Platzieren eines Elements zeigen, wo das bewegte Bild vom Original abweicht: stimmt es, wird es um das Element dunkel"],
          ["off", "Platzierungshilfe: aus", "Elemente ohne Hilfe platzieren"],
        ] as const
      ).map(([m, label, hint]) => ({ label, hint, shown: only("analyse"), checked: () => aidMode === m, action: () => setAidMode(m) })),
    ],
  },
  {
    label: "Hilfe",
    items: () => [
      {
        label: `Die Ansicht ${VIEW_DOCS[mode][1]} (öffnet GitHub)`,
        hint: "Was diese Ansicht kann: ihre Werkzeuge, Menüs und die Seitenleiste, mit Bildern",
        action: () => window.open(`${DOCS}/ansichten/${VIEW_DOCS[mode][0]}.md`, "_blank", "noopener"),
      },
      { label: "Dokumentation (öffnet GitHub)", hint: "Ansichten, durchgerechnete Beispiele, Dateiformate und die Begriffe dahinter", action: () => window.open(`${DOCS}/README.md`, "_blank", "noopener") },
    ],
  },
]);
// Tool lists (L2, L7).
const NEEDS_PHOTO = () => (image ? null : "Erst ein Bild öffnen: Datei → Bild öffnen … (⌘O) oder Beispiele.");
/** What can be done with the selected elements of the construction. */
const CONSTRUCT_ACTIONS: { id: ConstructAction; label: string; shortcut: string; hint: string }[] = [
  { id: "prune", label: "Löschen", shortcut: "Entf", hint: "Die ausgewählten Elemente löschen, mit allem, was davon abhängt" },
  { id: "detach", label: "Herauslösen", shortcut: "⇧Entf", hint: "Nur die ausgewählten Elemente löschen: ein Schnittpunkt wird ein freier Punkt; bei einer Geraden oder einem Kreis werden es die Schnittpunkte darauf. Alles Übrige bleibt, wo es ist" },
  { id: "hide", label: "Ausblenden", shortcut: "H", hint: "Die ausgewählten Elemente der Gruppe »konstruktionshelfer« zuteilen, die ausgeblendet ist (oder sie wieder herausnehmen)" },
];
constructTools = createToolList(
  $("#tools-construct"),
  [
    { id: "select", label: "Auswahl", icon: ICONS.select, key: "V", hint: "Elemente auswählen (Klick, Shift-Klick, Rechteck aufziehen) und freie Punkte ziehen – die Konstruktion folgt", options: constructActions, refreshOptions: refreshConstructActions },
    { id: "point", label: "Punkt", icon: ICONS.point, key: "P", hint: "einen Punkt setzen: frei oder auf den Schnitt zweier Linien" },
    { id: "line", label: "Lineal", icon: ICONS.line, key: "L", hint: "die Gerade durch zwei Punkte: zweimal klicken oder ziehen; fehlende Punkte entstehen dabei" },
    { id: "circle", label: "Zirkel", icon: ICONS.compass, key: "K", hint: "der Kreis um einen Punkt durch einen zweiten: Mittelpunkt, dann Punkt auf dem Kreis" },
    { id: "intersect", label: "Schnitt", icon: ICONS.intersect, key: "S", hint: "zwei Geraden oder Kreise nacheinander anklicken: alle ihre Schnittpunkte entstehen" },
    { id: "bind", label: "Anbinden", icon: ICONS.bind, key: "B", hint: "einen freien Punkt von der übrigen Konstruktion abhängig machen: den Punkt, dann einen Schnitt oder einen anderen Punkt anklicken (oder dorthin ziehen)" },
    { id: "group", label: "Gruppieren", icon: ICONS.group, key: "G", section: "Gruppen", hint: "Elemente zu einer benannten Gruppe zusammenfassen: gemeinsam anzeigen, ausblenden, färben und mit »Anwenden« wiederverwenden", options: (panel) => (refreshGroupForm = createGroupForm(panel, (name) => construct.makeGroup(name))), refreshOptions: () => refreshGroupForm(construct.selectedCount, construct.nextGroup) },
    { id: "apply", label: "Anwenden", icon: ICONS.apply, key: "A", hint: "eine eigene Gruppe als Konstruktion wiederverwenden: eine Kopie, die von anderen Punkten ausgeht; diese nacheinander anklicken", options: (panel) => panel.classList.add("procedures"), refreshOptions: refreshProcedures },
  ],
  () => construct.tool,
  (id) => (construct.tool = (id ?? "select") as ConstructTool),
);
analysisTools = createToolList(
  $("#tools-analyse"),
  [
    {
      id: "select",
      label: "Auswahl",
      icon: ICONS.select,
      key: "V",
      hint: "Elemente auswählen (Klick, Shift-Klick, Rechteck aufziehen) und ihre Griffe ziehen; die Auswahl bestimmt den Orbifold, die Tabelle zeigt, welche Gruppen dazu passen",
    },
    {
      id: "translation",
      label: "Verschiebung",
      icon: ICONS.translation,
      key: "T",
      hint: "von einem Punkt zu einem gleichwertigen ziehen, der nur durch Verschieben entsteht",
      unavailable: NEEDS_PHOTO,
    },
    {
      id: "rotation",
      label: "Drehzentrum",
      icon: ICONS.rotation,
      key: "D",
      hint: "auf einen Punkt klicken, um den sich das Muster drehen lässt",
      unavailable: NEEDS_PHOTO,
      options: (panel) => {
        panel.append(Object.assign(document.createElement("span"), { className: "caption", textContent: "Ordnung" }));
        for (const n of ROTATION_ORDERS) {
          const b = document.createElement("button");
          b.dataset.order = String(n);
          b.textContent = String(n);
          b.title = `${n}-zählig: das Muster wiederholt sich ${n}-mal bei einer vollen Umdrehung (Taste ${n})`;
          b.addEventListener("click", () => setOrder(n));
          panel.append(b);
        }
      },
      refreshOptions: (panel) => {
        for (const b of panel.querySelectorAll<HTMLButtonElement>("button")) b.classList.toggle("active", Number(b.dataset.order) === order);
      },
    },
    { id: "mirror", label: "Spiegelachse", icon: ICONS.mirror, key: "S", hint: "entlang einer Linie ziehen, an der das Muster gespiegelt ist", unavailable: NEEDS_PHOTO },
    { id: "glide", label: "Gleitachse", icon: ICONS.glide, key: "G", hint: "entlang der Achse ziehen; die Länge ist die Verschiebung", unavailable: NEEDS_PHOTO },
  ],
  () => tool,
  (id) => setTool((id ?? "select") as Tool),
);

/** Einrasten: the tools of the analysis snap to the corners and straight edges of an SVG, and pin what they place there. */
const snapToggle = Object.assign(document.createElement("label"), { className: "tool-toggle" });
const snapBox = Object.assign(document.createElement("input"), { type: "checkbox" });
snapToggle.append(snapBox, " Am SVG einrasten ", Object.assign(document.createElement("kbd"), { textContent: "E" }));
snapBox.addEventListener("change", () => setSnapping(snapBox.checked));
$("#tools-analyse").append(snapToggle);

function renderSnapToggle(): void {
  snapBox.checked = snapping;
  snapBox.disabled = !primitives;
  snapToggle.classList.toggle("disabled", !primitives);
  const what = !primitives
    ? ""
    : imageSketch
      ? `Punkte, Kreismittelpunkte und Geraden der Konstruktion, genau wie sie sie berechnet, nur was gezeigt ist (${primitives.corners.length} Punkte, ${(primitives.lines?.length ?? 0) + primitives.edges.length} Geraden und Kanten)`
      : `Ecken, Kreismittelpunkte und gerade Kanten des SVG (${primitives.corners.length} Ecken, ${primitives.edges.length} Kanten)`;
  snapToggle.title = primitives
    ? `${what}: ein Element, das dort einrastet, ist verankert – es liegt exakt und wird nie verschoben. Alt gedrückt halten schaltet das Einrasten vorübergehend um.`
    : "Nur bei einem SVG-Bild: seine Ecken und Kanten";
}

/** Ansicht, in the analysis with the picture of a construction: whether its names and each of its groups are shown (changes only its CSS). */
function constructionLookItems(): MenuItem[] {
  const sketch = imageSketch;
  if (!sketch) return [];
  const style = sketch.style ?? {};
  return [
    {
      label: "Konstruktion: Namen der Punkte",
      shown: only("analyse"),
      hint: "Die Namen der Punkte im Bild der Konstruktion zeigen oder verbergen (ändert nur das CSS des Bildes)",
      checked: () => sketch.names !== false,
      action: () =>
        restyleImage((s) => {
          const { names: _, ...rest } = s;
          return s.names === false ? rest : { ...rest, names: false };
        }),
    },
    ...tagsOf(sketch).map(
      (t): MenuItem => ({
        label: `Konstruktion: Gruppe »${t}«`,
        shown: only("analyse"),
        hint: `Die Gruppe »${t}« im Bild der Konstruktion zeigen oder verbergen (ändert nur das CSS des Bildes); nur Gezeigtes rastet ein`,
        checked: () => !style[t]?.hidden,
        action: () => restyleImage((s) => ({ ...s, style: { ...s.style, [t]: { ...(s.style?.[t] ?? { hidden: false }), hidden: !s.style?.[t]?.hidden } } })),
      }),
    ),
  ];
}
renderSnapToggle();
orbifoldTools = createToolList(
  $("#tools-orbifold"),
  [
    {
      id: "brush",
      label: "Pinsel",
      icon: ICONS.brush,
      key: "B",
      hint: "auf dem Körper malen; jeder Strich erscheint in allen Kopien (Shift hält den Pinsel kurz)",
      unavailable: () => (orbifold.current.group ? null : "Der Orbifold hat noch keine Symmetriegruppe."),
      options: (panel) => panel.append($("#brush-options")),
    },
  ],
  () => (brushOn ? "brush" : null),
  (id) => {
    brushOn = id === "brush";
    orb?.setPaintMode(brushOn);
    renderToolbar();
  },
);


generateTools = createToolList(
  $("#tools-generate"),
  [
    { id: "select", label: "Auswahl", icon: ICONS.select, key: "V", hint: "Kacheln auswählen (Klick, Shift-Klick); ihre Farben stehen rechts unter »Kacheln«; Ziehen verschiebt die Ansicht" },
    {
      id: "tile",
      label: "Kachel",
      icon: ICONS.tile,
      key: "M",
      hint: "eine Kachel: reihum ihre Ecken anklicken; sie rasten am Motiv und am Orbifold ein, in jeder seiner Kopien. Die Kachel selbst gibt es einmal; mit ihren Kopien zusammensetzen lässt sie sich mit dem Werkzeug Zusammensetzen. Für einen Bogen vor der nächsten Ecke einen Kreis des Motivs durch die letzte Ecke anklicken; zurück am Anfang ist sie fertig",
      unavailable: () => (orbifold.current.group ? null : "Noch kein Orbifold: in der Ansicht Symmetrie eine Gruppe wählen oder bestimmen."),
    },
    {
      id: "band",
      label: "Band",
      icon: ICONS.band,
      key: "N",
      hint: "eine Bandlinie, flach: reihum ihre Ecken anklicken, sie rasten ein wie bei der Kachel; die Eingabetaste beendet sie, zurück am Anfang ist sie geschlossen. Erst im Mosaik werden Linien, die aneinanderstossen, zu Bändern verbunden, mit Breite und Flechtung",
      unavailable: () => (orbifold.current.group ? null : "Noch kein Orbifold: in der Ansicht Symmetrie eine Gruppe wählen oder bestimmen."),
    },
    {
      id: "compose",
      label: "Zusammensetzen",
      icon: ICONS.compose,
      key: "G",
      hint: "Kacheln (oder Bandlinien) mit Kopien unter der Symmetrie zu einem Stück zusammensetzen: eine anklicken, ihre Kopien erscheinen gestrichelt und lassen sich anklicken; auch andere Kacheln und ihre Kopien. Eingabetaste: fertig",
      unavailable: () => (!orbifold.current.group ? "Noch kein Orbifold: in der Ansicht Symmetrie eine Gruppe wählen oder bestimmen." : tileEditor.hasTiles || tileEditor.hasBands ? null : "Noch nichts zum Zusammensetzen: erst Kacheln (M) oder Bandlinien (N) zeichnen."),
    },
  ],
  () => tileEditor.tool,
  (id) => tileEditor.setTool((id ?? "select") as TileTool),
);

mosaicTools = createToolList(
  $("#tools-mosaic"),
  [
    { id: "select", label: "Auswahl", icon: ICONS.select, key: "V", hint: "Kacheln auswählen und ziehen; nahe an einer anderen rasten sie ein, Ecke auf Ecke und Kante an Kante; R dreht, S spiegelt" },
    { id: "rapport", label: "Rapport", icon: ICONS.translation, key: "T", hint: "den Rapport festlegen: drei Punkte anklicken – den Ursprung und die Enden zweier Verschiebungen, um die sich das Mosaik wiederholt; sie rasten an Ecken ein und dort, wo die Kopie eine Ecke genau auf eine des Mosaiks legt. Einen festgelegten passt Ziehen an seinen Ecken und Seiten ein – eine Ecke rastet auch ein, wo eine Seite durch ein loses Bandende läuft oder die Ecke auf einer Kachelkante liegt; lose Bandenden zeigen grün, wo eine Kopie das Band fortsetzt, rot, wo nicht" },
  ],
  () => mosaicEditor.tool,
  (id) => mosaicEditor.setTool((id ?? "select") as MosaicTool),
);

// Canvas size follows its container, at device resolution.
new ResizeObserver(() => {
  const rect = stage.getBoundingClientRect();
  const firstLayout = size.width === 0;
  size = { width: rect.width, height: rect.height, dpr: window.devicePixelRatio || 1 };
  canvas.width = Math.round(rect.width * size.dpr);
  canvas.height = Math.round(rect.height * size.dpr);
  if (firstLayout) fitView();
  render();
}).observe(stage);

// Modes.

function setMode(m: Mode): void {
  if (size.width > 0) views[mode] = view;
  mode = m;
  menubar.refresh(); // only the menus with a function here
  drag = null;
  for (const btn of document.querySelectorAll<HTMLButtonElement>("#mode button")) {
    btn.classList.toggle("active", btn.dataset.mode === m);
  }
  $("#tools-construct").hidden = m !== "construct";
  $("#construct-side").hidden = m !== "construct";
  $("#orbifold-panel").hidden = m === "construct" || m === "mosaic"; // construction and mosaic hand over files, not the orbifold
  // The group is chosen or determined where the orbifold is made: in the view Symmetrie.
  $("#orbifold-groups").hidden = m !== "analyse";
  construct.visible = m === "construct";
  $("#tools-analyse").hidden = m !== "analyse";
  $("#tools-orbifold").hidden = m !== "orbifold";
  $("#tools-generate").hidden = m !== "generate";
  $("#tools-mosaic").hidden = m !== "mosaic";
  $("#side-mosaic").hidden = m !== "mosaic";
  // The brush panel, under the brush of the orbifold.
  if (m === "orbifold") document.querySelector(`#tools-orbifold .tool-options`)?.append($("#brush-options"));
  $("#panel").hidden = m === "analyse" || m === "construct"; // the analysis has nothing beside the orbifold panel, the construction its own sidebars
  $("#side-generate").hidden = m !== "generate";
  $("#side-orbifold").hidden = m !== "orbifold";
  canvas.hidden = m === "orbifold" || m === "construct";
  plane.visible = m === "generate";
  orb?.setActive(m === "orbifold");
  if (m === "orbifold" && !orb) {
    void loadOrb().then((o) => {
      o.setActive(mode === "orbifold");
      o.setPaintMode(brushOn);
      brushFromPanel();
      requestRender();
    });
  }
  canvas.style.cursor = m === "generate" ? "grab" : tool === "select" ? "default" : "crosshair";
  const saved = views[m];
  // The construction keeps its own view.
  if (saved) view = saved;
  else if (size.width > 0 && m !== "construct") fitView();
  requestRender();
}
for (const btn of document.querySelectorAll<HTMLButtonElement>("#mode button[data-mode]")) {
  btn.addEventListener("click", () => setMode(btn.dataset.mode as Mode));
}
createFold($("#construct-list"), () => requestRender());
createFold($("#construct-collections"), () => requestRender());
// With the graph open, the drawing takes over its colours.
// Folded at first: the drawing gets the room, and its colours stay plain.
createFold(
  $("#construct-graph"),
  (open) => {
    construct.showGraph = open;
    requestRender();
  },
  false,
);
groupButtons = buildGroupGrid($("#orbifold-groups"), chooseGroup);
// Painting on the 3D body.
const brushFromPanel = () => {
  orb?.setBrush(brushNow());
  requestRender();
};
for (const id of ["#orb-color", "#orb-width"]) $(id).addEventListener("input", brushFromPanel);
$<HTMLInputElement>("#orbifold-file").addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = ""; // the same file can be opened again
  if (file) void openOrbifold(file);
});
$<HTMLInputElement>("#mosaic-file").addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) void mosaicFile(() => mosaicEditor.open(file), true);
});
$<HTMLInputElement>("#mosaic-tiles-file").addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  const files = [...(input.files ?? [])];
  input.value = "";
  void mosaicFile(async () => {
    for (const f of files) await mosaicEditor.loadTiles(f);
  });
});
$<HTMLInputElement>("#band-file").addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) void bandFile(() => tileEditor.openBands(file));
});
$<HTMLInputElement>("#tile-file").addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) void openTiles(file);
});
$<HTMLInputElement>("#construction-file").addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) void openConstruction(file);
});
$("#orb-undo").addEventListener("click", () => {
  orbifold.undo();
});
$("#orb-clear").addEventListener("click", () => {
  orbifold.apply(withoutStrokes(orbifold.current));
});
$<HTMLInputElement>("#orb-marks").addEventListener("change", (e) => {
  torus.marks = (e.target as HTMLInputElement).checked;
  requestRender();
});
$<HTMLInputElement>("#orb-slide").addEventListener("input", (e) => {
  torus.slide = Number((e.target as HTMLInputElement).value);
  requestRender();
});
$<HTMLInputElement>("#orb-inflate").addEventListener("input", (e) => {
  torus.inflate = Number((e.target as HTMLInputElement).value);
  requestRender();
});

renderToolbar();
setImageMode("original");
setMode(mode);

// A handle for the browser tests (tests/e2e), in development only: where things are on the screen, so that the tests need no
// pixel positions of their own. Not part of the built app.
if (import.meta.env.DEV) {
  const onPage = (el: Element, x: number, y: number) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + x, y: r.top + y };
  };
  (window as unknown as { __tiler: unknown }).__tiler = {
    /** The state of a part of the app as JSON data (shared/inspect): "tiler.scene", "tiler.construction", …. */
    state: inspect,
    /** Take a construction up (its JSON data, as `state("tiler.construction")` gives it), as from a file. */
    loadSketch(data: unknown): boolean {
      const sketch = sketchFrom(data);
      if (sketch) construct.load(sketch);
      return !!sketch;
    },
    /** The view's coordinates (construction, image pixels, pattern, mosaic) → page coordinates. */
    toPage(p: Point): Point {
      const v = mode === "construct" ? construct.shownView : view;
      if (!v) throw new Error("no view yet");
      const stage = mode === "construct" ? document.querySelector("svg.construction") ?? canvas : canvas;
      return onPage(stage, p.x * v.scale + v.ox, p.y * v.scale + v.oy);
    },
    /** Symmetrie, for a construction as the picture: its coordinates → the picture's pixels (the view's coordinates there). */
    fromSketch(p: Point): Point | null {
      if (!imageSvg || !image) return null;
      const tree = svgTree(new DOMParser().parseFromString(imageSvg, "image/svg+xml"));
      const m = tree && sketchMatrix(tree, imageSize?.w ?? (image.naturalWidth || 300), imageSize?.h ?? (image.naturalHeight || 150));
      return m ? { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f } : null;
    },
    /** Parkettierung, Mosaik: a point of the construction that is the orbifold's motif, in pattern coordinates. */
    fromMotif(p: Point): Point | null {
      const motif = orbifold.current.motif;
      if (!motif || motif.image.kind !== "svg") return null;
      const url = motif.image.url();
      const text = decodeURIComponent(url.slice(url.indexOf(",") + 1));
      const tree = svgTree(new DOMParser().parseFromString(text, "image/svg+xml"));
      const m = tree && sketchMatrix(tree, motif.image.width, motif.image.height);
      if (!m) return null;
      const q = { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
      return { x: motif.rect.x + (q.x * motif.rect.w) / motif.image.width, y: motif.rect.y + (q.y * motif.rect.h) / motif.image.height };
    },
    /** The view's scale: screen pixels per unit. */
    scale: (): number => (mode === "construct" ? construct.shownView?.scale : view.scale) ?? 0,
    /** Symmetrie: where the grip of the orbifold in the picture is on the page (null: none, or fitted). */
    grip(): Point | null {
      const t = fitState().template;
      const g = t && image && mode === "analyse" ? templateGrip(t) : null;
      return g ? onPage(canvas, g.x, g.y) : null;
    },
    /** Where a chip of the orbifold template (Symmetrie) is on the page: A, B, … for centers, a, b, … for mirrors. */
    chip(label: string): Point | null {
      const h = templateHits.find((t) => t.f.label === label);
      return h ? onPage(canvas, h.x, h.y) : null;
    },
  };
}
