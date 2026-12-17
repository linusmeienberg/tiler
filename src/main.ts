/** UI wiring: tools, pointer/keyboard input, image loading, element list. */
import "./style.css";
import "./layout.css";
import { createMenubar, SEPARATOR } from "./menu";
import { createToolList, ICONS, type ToolList } from "./toollist";
import { construct, nearestOrbitIndex, type Construction } from "./construction";
import { CLASS_COLORS, COLORS, draw, drawOrbifold, type CoverState, type ImageMode, type Preview } from "./draw";
import { inventory, type Inventory } from "./inventory";
import type { Point } from "./isometry";
import { canonicalDomain, copyContaining, type CanonicalResult, type OrbifoldDomain } from "./canonical";
import { overlayCheck, type OverlayResult } from "./overlay";
import { realizationFromConstruction } from "./tiling";
import { DEFAULT_PARAMS, findGroup, GROUPS, realize } from "./groups";
import { contentRect, pictureOf, snapshot, sourceFor, thumbnail, type AppMosaic } from "./orbsource";
import { History, tableGroup, withGroup, withoutStrokes, withStrokes, type MosaicGroup } from "./mosaic";
import { autosave, openMosaicFile, restore, saveMosaicFile } from "./mosaicio";
import { TRAITS } from "./possible";
import {
  corrected,
  fittedDomain,
  fittedGenerators,
  fitTemplate,
  incompatibility,
  matches,
  templateOf,
  uniqueAssignments,
  type Feature,
  type FitResult,
  type Template,
} from "./fit";
import { assess, type AnalysisState } from "./feedback";
import {
  addElement,
  describe,
  dist,
  emptyScene,
  findLattice,
  hitElement,
  hitHandle,
  labels,
  latticeBasis,
  removeElement,
  ROTATION_ORDERS,
  snap,
  toGenerators,
  type HandleRef,
  type RotationOrder,
  type Scene,
  markedElements,
} from "./scene";
import { fitRect, toWorld, zoomAt, type View } from "./view";
import * as gen from "./generate";
import type { TorusSettings } from "./orbifold3d";

// The 3D view (three.js) is loaded only when the orbifold mode is first opened.
type Orb = typeof import("./orbifold3d");
let orb: Orb | null = null;
let orbLoading: Promise<Orb> | null = null;
function loadOrb(): Promise<Orb> {
  orbLoading ??= import("./orbifold3d").then((m) => {
    m.init(stage, (pieces) => mosaic.apply(withStrokes(mosaic.current, pieces)));
    orb = m;
    return m;
  });
  return orbLoading;
}

type Mode = "analyse" | "orbifold" | "generate";
const MODE_KEY = "tiler.mode";

/** "select": no tool active – dragging moves handles or the view (L7). */
type Tool = "select" | "lattice" | "rotation" | "mirror" | "glide" | "orbifold";

const SNAP_PX = 12;
const HIT_PX = 8;
const STORAGE_KEY = "tiler.scene";

// --- DOM ------------------------------------------------------------------------

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const stage = $<HTMLDivElement>("#stage");
const canvas = $<HTMLCanvasElement>("#canvas");
const ctx = canvas.getContext("2d")!;
const status = $<HTMLElement>("#status");
const list = $<HTMLUListElement>("#elements");

// --- state ----------------------------------------------------------------------

let scene: Scene = loadScene();
const history: string[] = [];
let tool: Tool = "select";
let order: RotationOrder = 4;
let selectedId: number | null = null;
let image: HTMLImageElement | null = null;
let mode: Mode = loadMode();
let view: View = { scale: 1, ox: 0, oy: 0 };
const views: Record<Mode, View | null> = { analyse: null, orbifold: null, generate: null };
/** Orbifold mode: which pattern it shows, and the torus settings. */
const torus: TorusSettings = { view: "orbifold", swap: false, shift: 0, inflate: 0.35, slide: 0, marks: true };
let size = { width: 0, height: 0, dpr: 1 };
let pointer: Point | null = null; // screen coordinates
let spaceDown = false;
let altDown = false;

// Construction display: copies/orbit up to word length `lengthLimit`.
let lengthLimit = 0;
let followMax = true; // keep lengthLimit at the maximum when the construction changes
let showCopies = true;
/** The orbit of the internal base point is no longer shown (no user-facing start point). */
const showOrbit = false;
let showDerived = true;
let playTimer: number | null = null;
let imageMode: ImageMode = "original";

type Drag =
  | { type: "pan"; start: Point; startView: View }
  | { type: "handle"; ref: HandleRef; last: Point }
  | { type: "create"; kind: Preview["kind"]; from: Point; to: Point };
let drag: Drag | null = null;

// --- persistence & undo -----------------------------------------------------------

function loadScene(): Scene {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as Scene;
  } catch {
    /* storage unavailable or corrupt: start empty */
  }
  return emptyScene();
}

function saveScene(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(scene));
  } catch {
    /* ignore */
  }
}

/** Call before every change to the scene. */
function checkpoint(): void {
  history.push(JSON.stringify(scene));
  if (history.length > 200) history.shift();
}

function undo(): void {
  const prev = history.pop();
  if (!prev) return;
  scene = JSON.parse(prev);
  if (selectedId !== null && !scene.elements.some((e) => e.id === selectedId)) selectedId = null;
  changed();
}

function changed(): void {
  applyFit();
  saveScene();
  renderList();
  syncMosaicFromAnalysis();
  requestRender();
}

/**
 * After every operation in the analysis that yields an orbifold, the mosaic takes
 * over group and image content (design doc L8 / O4) – undoable via the mosaic's
 * history.
 */
function syncMosaicFromAnalysis(): void {
  const m = analysisToMosaic();
  if (m) mosaic.apply(m);
}

// --- coordinates & snapping ---------------------------------------------------------

function screenPos(e: MouseEvent): Point {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

/** World point under screen point s, snapped unless Alt is held. */
function snapped(s: Point, exclude?: HandleRef): { point: Point; snappedTo: Point | null } {
  const w = toWorld(view, s);
  if (altDown) return { point: w, snappedTo: null };
  const target = snap(scene, w, SNAP_PX / view.scale, exclude);
  return { point: target ?? w, snappedTo: target };
}

// --- construction (orbit, Dirichlet domain, copies) ---------------------------------

interface Analysis {
  key: string;
  construction: Construction | null;
  inventory: Inventory | null;
  /** The point the construction is built around (near the image centre; chosen by the app). */
  base: Point;
  /** Radius the construction covers around base. */
  radius: number;
}
let cached: Analysis = { key: "", construction: null, inventory: null, base: { x: 0, y: 0 }, radius: 0 };

/**
 * Where the construction is built (fractions of the image size): near the image
 * centre, generic, so it rarely lies on a symmetry element; the next one is tried
 * if so. The highlighted copy of the fundamental domain is the one containing it
 * (design doc 4.6: no user-facing start point any more).
 */
const HELPER_POINTS = [
  [0.5137, 0.4871],
  [0.4613, 0.5329],
  [0.5421, 0.5582],
];

/**
 * The group generated by the drawn elements, built around a point near the
 * image centre, so that checks, inventory and the fundamental domain are
 * available as soon as elements are drawn. Recomputed only when elements or
 * image change.
 */
function analysis(): Analysis {
  // The group is the fitted template's (branch "einpassen"): drawn elements need not fit together.
  const f = fitState();
  const generators = f.result?.status === "fitted" && f.template ? fittedGenerators(f.template, f.result.T) : [];
  // Keep elements whose copies can reach the image (or a default area without one).
  const w = image?.naturalWidth ?? 1000;
  const h = image?.naturalHeight ?? 1000;
  const key = JSON.stringify([generators.map((g) => g.g), w, h]);
  if (key === cached.key) return cached;
  const candidates = HELPER_POINTS.map(([fx, fy]) => ({ x: fx * w, y: fy * h }));
  if (generators.length === 0) return (cached = { key, construction: null, inventory: null, base: candidates[0], radius: 0 });

  let construction: Construction | null = null;
  let base = candidates[0];
  let radius = 0;
  for (base of candidates) {
    const reach = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - base.x, y - base.y)));
    radius = 1.2 * reach + 100;
    construction = construct(generators, base, { radius });
    if (!construction.onElement) break;
  }
  if (followMax || lengthLimit > construction!.maxLength) lengthLimit = construction!.maxLength;
  cached = { key, construction, inventory: inventory(construction!, base), base, radius };
  return cached;
}

interface ShownDomain {
  polygon: Point[];
  orbifold: OrbifoldDomain;
}
let canonicalCache: { key: string; result: CanonicalResult | null } = { key: "", result: null };

/**
 * The standardized fundamental domain (the orbifold), in the copy near the image
 * centre; null until the drawn elements give a symmetry group (design doc 4.6).
 */
function currentDomain(): ShownDomain | null {
  const f = fitState();
  if (f.result?.status === "fitted" && f.template) {
    const d = fittedDomain(f.template, f.result.T);
    return { polygon: d.polygon, orbifold: d };
  }
  const a = analysis();
  const c = a.construction;
  if (!c || !a.inventory) return null;
  // Open choices are decided by the first drawn element (see canonical.ts).
  const reference = scene.elements[0]?.points[0] ?? a.base;
  if (canonicalCache.key !== a.key) canonicalCache = { key: a.key, result: canonicalDomain(c, a.inventory, a.base, reference) };
  const r = canonicalCache.result!;
  return "error" in r ? null : { polygon: r.domain.polygon, orbifold: r.domain };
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
  const marked = markedElements(scene);
  const key = JSON.stringify([marked, scene.group, scene.assign]);
  if (fitCache?.key === key) return fitCache.state;
  const candidates = TRAITS.map((t) => t.conway).filter((c) => incompatibility(c, marked) === null);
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

/** Once the orbifold is placed, the marked elements are moved onto it (design: the correction replaces their position). */
function applyFit(): void {
  const f = fitState();
  if (f.result?.status !== "fitted" || !f.template || f.result.deviation < 1e-7) return;
  for (const el of markedElements(scene)) {
    const feature = f.template.features.find((x) => x.id === f.assigned[el.id]);
    if (feature) el.points = corrected(f.template, f.result.T, el, feature);
  }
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

/** Mark an element for the orbifold, or unmark it. */
function toggleMarked(id: number): void {
  checkpoint();
  const marked = scene.orbifold ?? [];
  scene.orbifold = marked.includes(id) ? marked.filter((x) => x !== id) : [...marked, id];
  if (scene.assign && !scene.orbifold.includes(id)) delete scene.assign[id];
  changed();
}

/** Assign a feature of the orbifold to an element (dropped onto it); null: take the feature's assignment back. */
function assignFeature(f: Feature, id: number | null): void {
  const t = fitState().template;
  if (!t) return;
  const el = id === null ? null : scene.elements.find((e) => e.id === id);
  if (el && !matches(el, f)) {
    $("#template-info").textContent = `${f.label} ist ${featureName(f)} – das passt nicht zu ${labels(scene).get(el.id) ?? "diesem Element"}.`;
    return;
  }
  checkpoint();
  const assign = { ...fitState().assigned, ...(scene.assign ?? {}) };
  for (const k of Object.keys(assign)) if (assign[Number(k)] === f.id) delete assign[Number(k)];
  if (el) {
    assign[el.id] = f.id;
    if (!(scene.orbifold ?? []).includes(el.id)) scene.orbifold = [...(scene.orbifold ?? []), el.id];
  }
  scene.assign = assign;
  changed();
}

function featureName(f: Feature): string {
  switch (f.kind) {
    case "center":
      return f.corner ? `eine Spiegelecke mit ${f.order}-Zentrum` : `ein ${f.order}-Zentrum`;
    case "mirror":
      return "eine Spiegelkante";
    case "glide":
      return "eine Gleitachse";
    case "lattice":
      return "das Gitter";
  }
}

/** The construction of the drawn group (null without elements). */
function currentConstruction(): Construction | null {
  return analysis().construction;
}

let stateCache: { key: string; state: AnalysisState } | null = null;

/** State, contradiction or complete (design doc 9); cached per analysis. */
function analysisState(): AnalysisState {
  const a = analysis();
  if (stateCache?.key !== a.key) stateCache = { key: a.key, state: assess(scene, a.construction, a.inventory, a.base, a.radius) };
  return stateCache.state;
}

// --- overlay check -------------------------------------------------------------------

let overlayCache: { key: string; result: OverlayResult } | null = null;

/** Computed on demand (when a check view is chosen), not while dragging. */
function currentOverlay(): OverlayResult | null {
  if (imageMode === "original" && overlayCache === null) return null;
  const a = analysis();
  const c = a.construction;
  const domain = currentDomain();
  if (!image || !c || !domain) return null;
  const key = a.key + image.src;
  if (overlayCache?.key === key) return overlayCache.result;
  if (drag?.type === "handle" || imageMode === "original") return null;
  overlayCache = { key, result: overlayCheck(image, image.naturalWidth, image.naturalHeight, c, domain.polygon) };
  return overlayCache.result;
}

function setImageMode(mode: ImageMode): void {
  imageMode = mode;
  for (const btn of document.querySelectorAll<HTMLButtonElement>("#image-mode button")) {
    btn.classList.toggle("active", btn.dataset.mode === mode);
  }
  requestRender();
}

function renderCheckPanel(available: boolean, result: OverlayResult | null): void {
  $("#check").hidden = !available;
  $("#check-empty").hidden = available;
  if (!available) return;
  let text = "";
  if (!result) {
    text =
      imageMode === "original"
        ? "»Aus D« baut das Bild nur aus dem Inhalt des Fundamentalbereichs auf (D in jede Kopie g(D) gelegt); »Differenz« zeigt, wo es vom Original abweicht."
        : "wird berechnet, sobald nichts mehr gezogen wird …";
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

function setLengthLimit(n: number, c: Construction): void {
  lengthLimit = Math.max(0, Math.min(n, c.maxLength));
  followMax = lengthLimit === c.maxLength;
  requestRender();
}

function togglePlay(): void {
  if (playTimer !== null) {
    stopPlay();
    return;
  }
  const c = currentConstruction();
  if (!c) return;
  setLengthLimit(0, c);
  playTimer = window.setInterval(() => {
    const now = currentConstruction();
    if (!now || lengthLimit >= now.maxLength) return stopPlay();
    setLengthLimit(lengthLimit + 1, now);
  }, 450);
  $("#play").textContent = "■";
}

function stopPlay(): void {
  if (playTimer !== null) window.clearInterval(playTimer);
  playTimer = null;
  $("#play").textContent = "▶";
}

function renderCoverPanel(c: Construction | null, hovered: number | null, domain: ShownDomain | null): void {
  $("#cover").hidden = !c;
  $("#cover-empty").hidden = !!c;
  if (!c) return;

  const slider = $<HTMLInputElement>("#length");
  slider.max = String(c.maxLength);
  slider.value = String(lengthLimit);
  $("#length-value").textContent = `${lengthLimit} / ${c.maxLength}`;

  const corners = domain?.polygon.length ?? c.domain.length;
  const info = [`${c.elements.length} Gruppenelemente`, `${domain?.orbifold ? "Orbifold" : "Voronoi-Bereich"} mit ${corners} Ecken`];
  if (c.copiesPerCell !== null) {
    info.push(`${formatNumber(c.copiesPerCell)} Bereiche pro primitiver Gitterzelle`);
    const drawn = latticeBasis(scene);
    if (drawn && c.translations) {
      const ratio =
        Math.abs(drawn.a1.x * drawn.a2.y - drawn.a1.y * drawn.a2.x) /
        Math.abs(c.translations.t1.x * c.translations.t2.y - c.translations.t1.y * c.translations.t2.x);
      if (Math.abs(ratio - 1) > 1e-3) info.push(`die gezeichnete Zelle umfasst ${formatNumber(ratio)} primitive Zellen`);
    }
  }
  $("#cover-info").textContent = info.join(" · ");

  let hoverText = "";
  if (hovered !== null && c.elements[hovered].length <= lengthLimit) {
    const e = c.elements[hovered];
    hoverText =
      hovered === 0
        ? "Unter dem Zeiger: der Fundamentalbereich D selbst (Wortlänge 0)"
        : `Unter dem Zeiger: g(D) mit g = ${e.word.join(" · ")} (Wortlänge ${e.length})`;
  }
  $("#cover-hover").textContent = hoverText;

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

let shownInventory: Inventory | null | undefined;
function renderInventoryPanel(inv: Inventory | null): void {
  if (inv === shownInventory) return;
  shownInventory = inv;
  $("#inv").hidden = !inv;
  $("#inv-empty").hidden = !!inv;
  if (!inv) return;

  $("#inv-conway").textContent = inv.symbol;
  $("#inv-name").textContent = inv.name ? `(${inv.name})` : "";
  const row = (cells: (string | Node)[], className = "") => {
    const tr = document.createElement("tr");
    tr.className = className;
    for (const cell of cells) {
      const td = document.createElement("td");
      td.append(cell);
      tr.append(td);
    }
    return tr;
  };
  $("#inv-table").replaceChildren(
    ...inv.items.map((item) => {
      const feature = document.createElement("span");
      if (item.classIndex !== undefined) {
        const swatch = document.createElement("span");
        swatch.className = "swatch";
        swatch.style.background = CLASS_COLORS[item.classIndex % CLASS_COLORS.length];
        feature.append(swatch);
      }
      feature.append(item.feature);
      return row([feature, item.label, fraction(item.cost)]);
    }),
    row(["", "Summe", `${fraction(inv.total)} ${Math.abs(inv.total - 2) < 1e-9 ? "✓" : "✗"}`], "sum"),
  );
  $("#inv-check").textContent =
    inv.expectedCopies !== null && inv.problems.length === 0
      ? `Flächenprobe: ${inv.expectedCopies} Bereiche pro primitiver Zelle – passt zu ${inv.symbol} ✓`
      : "";
}

/** 3/8 instead of 0.375 (denominators up to 24). */
function fraction(x: number): string {
  for (let den = 1; den <= 24; den++) {
    const num = Math.round(x * den);
    if (Math.abs(num / den - x) < 1e-9) return den === 1 ? String(num) : `${num}/${den}`;
  }
  return x.toFixed(3);
}

function formatNumber(x: number): string {
  return Math.abs(x - Math.round(x)) < 1e-6 ? String(Math.round(x)) : x.toFixed(2);
}

// --- orbifold view ------------------------------------------------------------------

// --- the mosaic: group + content of the fundamental domain (design doc L1, L6) ---------------

const mosaic = new History<AppMosaic>(withGroup(tableGroup("442")));
let autosaveTimer: number | undefined;
mosaic.subscribe(() => {
  window.clearTimeout(autosaveTimer);
  autosaveTimer = window.setTimeout(() => autosave(mosaic.current), 400);
  requestRender();
});
// The mosaic from the last visit (no undo step for that).
void restore().then((m) => {
  if (m) mosaic.reset(m);
});

/** A table group on the default lattice. */

// --- the mosaic from the analysis, and for the generation ------------------------------------

/** Analysis → mosaic: the drawn group and the image cut out around its fundamental domain. */
function analysisToMosaic(): AppMosaic | null {
  const a = analysis();
  const c = a.construction;
  const r = c && c.copiesPerCell !== null ? realizationFromConstruction(c) : null;
  const img = image;
  if (!r || !img || !a.inventory) return null;
  const inv = a.inventory;
  const group: MosaicGroup = {
    label: `${inv.symbol}${inv.name ? ` (${inv.name})` : ""}`,
    symbol: inv.symbol,
    realization: r,
    base: a.base,
    reference: scene.elements[0]?.points[0] ?? a.base,
    origin: "analyse",
  };
  const rect = contentRect(group);
  return rect ? withGroup(group, pictureOf((ctx) => ctx.drawImage(img, 0, 0), rect)) : null;
}

/** The generation shows the current mosaic (pure output, L6); rebuilt when the mosaic changes. */
let generated: AppMosaic | null = null;
function syncGeneration(): void {
  const m = mosaic.current;
  if (m === generated) return;
  const fresh = generated === null || generated.group !== m.group;
  generated = m;
  const shot = snapshot(m);
  gen.show(shot && m.group ? { realization: m.group.realization, label: m.group.label, symbol: m.group.symbol, base: m.group.base, ...shot } : null);
  if (fresh && mode === "generate" && size.width > 0) view = gen.fitView(size.width, size.height);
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

// --- the 17 groups in the mosaic panel (Phase 2) ---------------------------------------

/** Grid position of each group: column = highest rotation order, row = kind of reflections. */
const COLUMNS = [1, 2, 3, 4, 6];
const groupButtons = new Map<string, HTMLButtonElement>();

function buildGroupGrid(): void {
  const grid = $("#mosaic-groups");
  for (const [i, n] of COLUMNS.entries()) {
    const head = Object.assign(document.createElement("div"), {
      className: "col-head",
      textContent: String(n),
      title: n === 1 ? "ohne Drehungen" : `höchste Drehung: Ordnung ${n}`,
    });
    head.style.gridColumn = String(i + 1);
    head.style.gridRow = "1";
    grid.append(head);
  }
  // Rows: 2 no reflections, 3 glide reflections only, (separator) 5.. mirrors.
  const separator = Object.assign(document.createElement("div"), { className: "row-gap" });
  separator.style.gridRow = "4";
  grid.append(separator);
  const mirrorRow = new Map<number, number>();
  for (const t of TRAITS) {
    const col = COLUMNS.indexOf(t.maxOrder) + 1;
    let row: number;
    if (!t.reflections) row = 2;
    else if (!t.mirrors) row = 3;
    else {
      row = 5 + (mirrorRow.get(col) ?? 0);
      mirrorRow.set(col, row - 4);
    }
    const g = findGroup(t.conway);
    const b = Object.assign(document.createElement("button"), { textContent: t.conway });
    b.style.gridColumn = String(col);
    b.style.gridRow = String(row);
    b.dataset.label = `${t.conway} (${g.iuc})`;
    b.addEventListener("click", () => chooseGroup(t.conway));
    groupButtons.set(t.conway, b);
    grid.append(b);
  }
}

/** Highlight the current group; in the analysis, fade the groups the marked elements exclude (by identity). */
function renderGroupGrid(): void {
  const inAnalysis = mode === "analyse";
  const current = inAnalysis ? fitState().group : (mosaic.current.group?.symbol ?? null);
  const marked = inAnalysis ? markedElements(scene) : [];
  for (const t of TRAITS) {
    const b = groupButtons.get(t.conway)!;
    const reason = inAnalysis ? incompatibility(t.conway, marked) : null;
    b.classList.toggle("current", t.conway === current);
    b.classList.toggle("excluded", reason !== null);
    b.disabled = inAnalysis && !image;
    b.title = b.disabled
      ? `${b.dataset.label}: erst ein Foto öffnen`
      : `${b.dataset.label}${t.conway === current ? " – die gewählte Gruppe" : ""}${reason ? ` – passt nicht zu den markierten Elementen: ${reason}` : ""}\n` +
        (inAnalysis ? "Klick: diese Gruppe wählen, um ihren Orbifold ins Bild zu legen (noch einmal: Wahl aufheben)" : "Klick: ein neues, leeres Mosaik mit dieser Gruppe");
  }
}

/**
 * A click on a group: in the analysis its elements go into the image, around
 * the middle of the view, to be dragged into place (they replace the drawn
 * ones, undoable). Elsewhere it starts a new, empty mosaic.
 */
function chooseGroup(conway: string): void {
  if (mode === "analyse") {
    if (!image) return;
    checkpoint();
    scene.group = scene.group === conway ? undefined : conway;
    scene.assign = {};
    setTool("orbifold");
    changed();
    return;
  }
  mosaic.apply(withGroup(tableGroup(conway)));
  orb?.resetCamera();
  requestRender();
}

// --- the chosen group's orbifold, to drag its elements onto the image ---------------

const TEMPLATE_W = 236;
const TEMPLATE_H = 160;
/** Where each feature sits on the template canvas (CSS pixels), for picking it up. */
let templateHits: { f: Feature; x: number; y: number }[] = [];
let shownTemplate = "";

function renderTemplate(): void {
  const f = fitState();
  const box = $("#orbifold-template");
  const t = mode === "analyse" && image ? f.template : null;
  box.hidden = !t;
  if (!t) return;
  const names = labels(scene);
  const holder = new Map(Object.entries(f.assigned).map(([id, fid]) => [fid, names.get(Number(id)) ?? "?"]));
  const key = JSON.stringify([t.conway, [...holder]]);
  if (key !== shownTemplate) {
    shownTemplate = key;
    drawTemplate(t, holder);
  }
  $("#template-info").textContent =
    f.result?.status === "fitted"
      ? `Eingepasst: ${t.conway} liegt im Bild, die markierten Elemente sind korrigiert. Zuordnung ändern: ein Element des Orbifolds auf ein anderes Element ziehen (ins Leere: Zuordnung aufheben).`
      : "Die Buchstaben auf die markierten Elemente im Bild ziehen: Ecken (A, B …) auf Drehzentren, Kanten (a, b …) auf Spiegel bzw. Gleitachsen, »Gitter« auf das Gitter.";
}

function drawTemplate(t: Template, holder: Map<string, string>): void {
  const canvas = $<HTMLCanvasElement>("#template-canvas");
  const dpr = window.devicePixelRatio || 1;
  canvas.width = TEMPLATE_W * dpr;
  canvas.height = TEMPLATE_H * dpr;
  canvas.style.width = `${TEMPLATE_W}px`;
  canvas.style.height = `${TEMPLATE_H}px`;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, TEMPLATE_W, TEMPLATE_H);
  const P = t.domain.polygon;
  const xs = P.map((v) => v.x);
  const ys = P.map((v) => v.y);
  const pad = 30;
  const k = Math.min((TEMPLATE_W - 2 * pad) / (Math.max(...xs) - Math.min(...xs)), (TEMPLATE_H - 2 * pad - 18) / (Math.max(...ys) - Math.min(...ys)));
  const ox = (TEMPLATE_W - k * (Math.max(...xs) + Math.min(...xs))) / 2;
  const oy = (TEMPLATE_H - 18 - k * (Math.max(...ys) + Math.min(...ys))) / 2;
  const S = (p: Point) => ({ x: ox + k * p.x, y: oy + k * p.y });
  ctx.fillStyle = "#fafaf9";
  ctx.beginPath();
  P.forEach((v, i) => (i ? ctx.lineTo(S(v).x, S(v).y) : ctx.moveTo(S(v).x, S(v).y)));
  ctx.closePath();
  ctx.fill();
  drawOrbifold(ctx, S, t.domain);
  const c = S({ x: xs.reduce((a, b) => a + b, 0) / xs.length, y: ys.reduce((a, b) => a + b, 0) / ys.length });
  templateHits = [];
  const chip = (f: Feature, at: Point, held: string | undefined) => {
    const text = held ? `${f.label} → ${held}` : f.label;
    ctx.font = "bold 12px system-ui, sans-serif";
    const w = ctx.measureText(text).width + 12;
    ctx.fillStyle = held ? "#15803d" : "#292524";
    ctx.beginPath();
    ctx.roundRect(at.x - w / 2, at.y - 9, w, 18, 9);
    ctx.fill();
    ctx.fillStyle = "white";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, at.x, at.y + 0.5);
    templateHits.push({ f, x: at.x, y: at.y });
  };
  for (const f of t.features) {
    if (f.kind === "lattice") {
      chip(f, { x: TEMPLATE_W / 2, y: TEMPLATE_H - 11 }, holder.get(f.id));
      continue;
    }
    // Centers just outside their vertex, edges just outside their middle.
    const p = f.kind === "center" ? S(f.points[0]) : S({ x: (f.points[0].x + f.points[1].x) / 2, y: (f.points[0].y + f.points[1].y) / 2 });
    const d = Math.hypot(p.x - c.x, p.y - c.y) || 1;
    chip(f, { x: p.x + ((p.x - c.x) / d) * 14, y: p.y + ((p.y - c.y) / d) * 14 }, holder.get(f.id));
  }
}

/** Drag and drop: a feature picked up on the template canvas, dropped onto an element in the image. */
let carried: { f: Feature; ghost: HTMLElement } | null = null;

$("#template-canvas").addEventListener("pointerdown", (e) => {
  const r = (e.target as HTMLElement).getBoundingClientRect();
  const x = e.clientX - r.left;
  const y = e.clientY - r.top;
  let best: (typeof templateHits)[number] | null = null;
  for (const h of templateHits) if (Math.hypot(h.x - x, h.y - y) < 16 && (!best || Math.hypot(h.x - x, h.y - y) < Math.hypot(best.x - x, best.y - y))) best = h;
  if (!best) return;
  e.preventDefault();
  const ghost = Object.assign(document.createElement("div"), { className: "drag-ghost", textContent: best.f.label });
  document.body.append(ghost);
  carried = { f: best.f, ghost };
  moveGhost(e);
});

function moveGhost(e: PointerEvent): void {
  if (!carried) return;
  carried.ghost.style.left = `${e.clientX + 8}px`;
  carried.ghost.style.top = `${e.clientY + 8}px`;
}

window.addEventListener("pointermove", (e) => {
  if (!carried) return;
  moveGhost(e);
  // Show which element it would go to.
  const r = canvas.getBoundingClientRect();
  pointer = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom ? { x: e.clientX - r.left, y: e.clientY - r.top } : null;
  requestRender();
});

window.addEventListener("pointerup", (e) => {
  if (!carried) return;
  const { f, ghost } = carried;
  carried = null;
  ghost.remove();
  const r = canvas.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
  const w = toWorld(view, { x: e.clientX - r.left, y: e.clientY - r.top });
  assignFeature(f, hitElement(scene, w, (2 * HIT_PX) / view.scale));
});

/** The mosaic panel (L1): thumbnail of the flat orbifold, group, state. Rebuilt only when the mosaic changes. */
let shownMosaic: AppMosaic | null = null;
let shownState = "";
function renderMosaicPanel(): void {
  renderGroupGrid();
  renderTemplate();
  const m = mosaic.current;
  const pending = analysisPending();
  if (m !== shownMosaic) {
    shownMosaic = m;
    const thumb = $("#mosaic-thumb");
    const canvas = m.group ? thumbnail(m, 236, 150) : null;
    if (canvas) thumb.replaceChildren(canvas);
    else thumb.textContent = m.group ? "" : "leer – noch keine Symmetriegruppe";
  }
  const origin = m.group?.origin;
  const content = m.content || m.strokes.length ? "mit Inhalt" : "Inhalt leer";
  const text = !m.group
    ? "Wähle eine Gruppe oder bestimme sie in der Analyse."
    : origin === "analyse"
      ? `${m.group.label} · aus der Analyse · ${content}`
      : origin === "generate"
        ? `${m.group.label} · aus der Generierung · ${content}`
        : origin === "file"
          ? `${m.group.label} · aus einer Datei · ${content}`
          : `${m.group.label} · gewählt · ${content}`;
  // While the analysis has no complete group, its state comes first (neutral, design doc 9);
  // the mosaic stays as it was and is shown faded.
  const state = pending ? `${pending}\nDas Mosaik bleibt ${m.group ? m.group.label : "leer"}.` : text;
  if (state === shownState) return;
  shownState = state;
  $("#mosaic-state").textContent = state;
  $("#mosaic-state").classList.toggle("pending", !!pending);
  $("#mosaic-thumb").classList.toggle("stale", !!pending);
}

/** In the analysis with a photo: what is still missing before the mosaic follows (null: nothing). */
function analysisPending(): string | null {
  if (mode !== "analyse" || !image) return null;
  const f = fitState();
  const names = labels(scene);
  const marked = markedElements(scene);
  if (scene.elements.length === 0) return "Noch keine Elemente eingezeichnet: Symmetrieelemente einzeichnen, dann mit dem Orbifold-Werkzeug (O) markieren.";
  if (!f.group) {
    return marked.length === 0
      ? "Mit dem Orbifold-Werkzeug (O) die Elemente markieren, die den Orbifold bestimmen – oder eine Gruppe in der Tabelle wählen."
      : `Noch ${f.candidates.length} Gruppen möglich: eine in der Tabelle wählen oder weitere Elemente markieren.`;
  }
  if (f.reason) return `${f.group} passt nicht zu den markierten Elementen: ${f.reason}.`;
  const r = f.result;
  if (!r) return `${f.group} gewählt: die Elemente, die den Orbifold bestimmen, mit dem Orbifold-Werkzeug (O) markieren.`;
  switch (r.status) {
    case "unassigned":
      return `Zuordnen: für ${r.elements.map((id) => names.get(id) ?? "?").join(", ")} das passende Element des Orbifolds (unten) auf das Element im Bild ziehen.`;
    case "underdetermined":
      return `Damit die Lage feststeht, fehlt noch eines davon: ${r.missing.map((x) => `${x.label} (${featureName(x)})`).join(", ")} – einzeichnen, markieren und zuordnen.`;
    case "failed":
      return "Die Einpassung ist fehlgeschlagen: Zuordnungen prüfen.";
    case "fitted":
      return null;
  }
}

function renderOrbifold(): void {
  const m = mosaic.current;
  const source = sourceFor(m);
  $<HTMLButtonElement>("#orb-undo").disabled = !mosaic.canUndo;
  if (!orb) {
    $("#orb-info").textContent = "3D-Ansicht wird geladen …";
    return;
  }
  const info = orb.update(source, torus, m.strokes);
  $("#orb-body-controls").hidden = info?.view === "torus";
  $("#orb-width-value").textContent = `${$<HTMLInputElement>("#orb-width").value} px`;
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
  renderMosaicPanel();
  // Empty analysis (8.1): only the two ways in; the sidebar has nothing to show yet.
  const empty = mode === "analyse" && !image;
  $("#empty-start").hidden = !empty;
  $("#side-analyse").hidden = mode !== "analyse" || empty;
  $("#photo-credit").classList.toggle("off", mode !== "analyse" || empty);
  if (mode !== "analyse") renderContradiction(null);
  if (mode === "orbifold") {
    renderOrbifold();
    return;
  }
  if (mode === "generate") {
    syncGeneration();
    gen.draw(ctx, view, size.width, size.height, size.dpr);
    gen.renderPanel(size.width, size.height);
    status.textContent = gen.STATUS;
    return;
  }
  let snapIndicator: Point | null = null;
  let ghost: { center: Point; order: RotationOrder } | null = null;
  let preview: Preview | null = null;

  if (drag?.type === "create") {
    preview = { kind: drag.kind, from: drag.from, to: drag.to };
    snapIndicator = altDown ? null : snap(scene, drag.to, 1e-9);
  } else if (drag?.type === "handle") {
    snapIndicator = altDown ? null : snap(scene, drag.last, 1e-9, drag.ref);
  } else if (pointer && !drag && tool !== "select" && !spaceDown) {
    const s = snapped(pointer);
    snapIndicator = s.snappedTo;
    if (tool === "rotation") ghost = { center: s.point, order };
  }

  const a = analysis();
  const construction = a.construction;
  let cover: CoverState | null = null;
  let hovered: number | null = null;
  const domain = currentDomain();
  if (construction && domain) {
    if (pointer) {
      hovered = copyContaining(construction, domain.polygon, toWorld(view, pointer));
      if (hovered < 0) hovered = null;
    }
    cover = {
      construction,
      domain: domain.polygon,
      orbifold: domain.orbifold,
      base: a.base,
      maxLength: lengthLimit,
      showCopies,
      showOrbit,
      hovered,
    };
  }

  const overlay = currentOverlay();
  const st = analysisState();
  const contradiction = st.kind === "contradiction" ? st : null;
  draw(ctx, {
    view,
    ...size,
    image,
    scene,
    selectedId,
    preview,
    ghost,
    snapIndicator,
    cover,
    derived: showDerived ? a.inventory : null,
    culprits: contradiction?.culprits ?? [],
    marked: new Set(scene.orbifold ?? []),
    marking: tool === "orbifold",
    tags: featureTags(),
    overlay: overlay ? { mode: imageMode, result: overlay } : null,
  });
  renderContradiction(image ? contradiction : null);
  renderCoverPanel(domain ? construction : null, hovered, domain);
  renderInventoryPanel(a.inventory);
  renderCheckPanel(!!(image && domain), overlay);
  renderStatus();
}

function renderStatus(): void {
  const hints: Record<Tool, string> = {
    select: "Element anklicken zum Auswählen · Griffe ziehen · Leerfläche ziehen verschiebt die Ansicht · Entf löscht",
    lattice: latticeHint(),
    rotation: `Klicken setzt ein Drehzentrum der Ordnung ${order} (Tasten 2/3/4/6 wechseln)`,
    mirror: "Entlang der Spiegelachse ziehen",
    glide: "Entlang der Gleitachse ziehen – die Länge ist der Gleitvektor (meist ½ Gittertranslation)",
    orbifold: "Elemente anklicken, um sie für den Orbifold zu markieren (noch einmal: Markierung aufheben) · Elemente des Orbifolds aus der Mosaik-Leiste auf sie ziehen",
  };
  let coords = "";
  if (pointer) {
    const w = toWorld(view, pointer);
    coords = ` · x ${w.x.toFixed(1)}, y ${w.y.toFixed(1)}`;
  }
  status.textContent =
    hints[tool] + " · Alt: ohne Einrasten · Scrollen verschiebt, Pinch/⌘+Scrollen zoomt · ⌘Z rückgängig" + coords;
}

function latticeHint(): string {
  const lat = findLattice(scene);
  if (!lat || lat.points.length >= 3) return "Vom Gitterursprung aus den ersten Gittervektor a₁ ziehen" + (lat ? " (ersetzt das Gitter)" : "");
  return "Jetzt den zweiten Gittervektor a₂ ziehen (vom Ursprung aus)";
}

function renderList(): void {
  const names = labels(scene);
  list.replaceChildren(
    ...scene.elements.map((el) => {
      const li = document.createElement("li");
      li.classList.toggle("selected", el.id === selectedId);
      li.style.borderLeft = `4px solid ${COLORS[el.kind]}`;
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = names.get(el.id) ?? "";
      const desc = document.createElement("span");
      desc.className = "desc";
      desc.textContent = describe(el) + ((scene.orbifold ?? []).includes(el.id) ? " · markiert" : "");
      const del = document.createElement("button");
      del.textContent = "×";
      del.title = "Löschen";
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteElement(el.id);
      });
      li.append(name, desc, del);
      li.addEventListener("click", () => {
        selectedId = el.id;
        renderList();
        requestRender();
      });
      return li;
    }),
  );
  $("#no-elements").hidden = scene.elements.length > 0;
}

let analysisTools: ToolList | null = null;
let orbifoldTools: ToolList | null = null;
let brushOn = false;

function renderToolbar(): void {
  analysisTools?.render();
  orbifoldTools?.render();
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
  const el = tool === "select" ? scene.elements.find((e) => e.id === selectedId) : undefined;
  if (el?.kind === "rotation" && el.order !== n) {
    checkpoint();
    el.order = n;
    changed();
  }
  renderToolbar();
  requestRender();
}

function deleteElement(id: number): void {
  checkpoint();
  removeElement(scene, id);
  if (selectedId === id) selectedId = null;
  changed();
}

function finishCreate(d: Extract<Drag, { type: "create" }>): void {
  if (dist(d.from, d.to) * view.scale < 4) return; // just a click
  checkpoint();
  if (d.kind === "lattice") {
    const lat = findLattice(scene);
    if (lat && lat.points.length === 2) {
      const o = lat.points[0];
      lat.points.push({ x: o.x + d.to.x - d.from.x, y: o.y + d.to.y - d.from.y });
      selectedId = lat.id;
    } else {
      if (lat) removeElement(scene, lat.id);
      selectedId = addElement(scene, { kind: "lattice", points: [d.from, d.to] }).id;
    }
  } else {
    selectedId = addElement(scene, { kind: d.kind, points: [d.from, d.to] }).id;
  }
  changed();
}

/**
 * Mirror and glide axes: turn the direction from → to onto a multiple of 15°
 * relative to a reference (a₁, else the first other axis, else the image x axis),
 * keeping the length along the axis. Hand-drawn axes are never exactly at 45° or
 * 60° to each other, and slightly-off mirrors generate a non-discrete group.
 */
function constrainAxis(from: Point, to: Point, excludeId?: number): Point {
  if (altDown) return to;
  const lat = findLattice(scene);
  const axis = scene.elements.find((e) => (e.kind === "mirror" || e.kind === "glide") && e.id !== excludeId);
  const refEl = lat ?? axis;
  const ref = refEl ? Math.atan2(refEl.points[1].y - refEl.points[0].y, refEl.points[1].x - refEl.points[0].x) : 0;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const step = Math.PI / 12;
  const angle = ref + Math.round((Math.atan2(dy, dx) - ref) / step) * step;
  const u = { x: Math.cos(angle), y: Math.sin(angle) };
  const along = dx * u.x + dy * u.y;
  return { x: from.x + along * u.x, y: from.y + along * u.y };
}

function moveHandle(ref: HandleRef, to: Point): void {
  const el = scene.elements.find((e) => e.id === ref.id);
  if (!el) return;
  if (el.kind === "lattice" && ref.index === 0) {
    // Moving the origin moves the whole lattice.
    const dx = to.x - el.points[0].x;
    const dy = to.y - el.points[0].y;
    el.points = el.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
  } else {
    el.points[ref.index] = to;
  }
}

function fitView(): void {
  if (mode === "orbifold") orb?.resetCamera();
  else if (mode === "generate") view = gen.fitView(size.width, size.height);
  else if (image) view = fitRect(image.naturalWidth, image.naturalHeight, size.width, size.height);
  requestRender();
}

/** Load a photo into the analysis. */
function loadImage(url: string, credit: string | null = null): void {
  const img = new Image();
  img.onload = () => {
    showMessage(null);
    // Example photos name their author and licence on the stage.
    $("#photo-credit").textContent = credit ?? "";
    $("#photo-credit").hidden = !credit;
    image = img;
    fitView();
    syncMosaicFromAnalysis(); // a new photo with the elements already drawn
  };
  img.onerror = () => {
    showMessage("Das Bild konnte nicht geladen werden. Ist es ein Foto (JPEG, PNG, WebP)? Ein anderes Bild öffnen: Datei → Foto öffnen … (⌘O).");
  };
  img.src = url;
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
  if (mode === "generate") {
    drag = { type: "pan", start: s, startView: view }; // pure output: dragging only navigates
    requestRender();
    return;
  }

  const w = toWorld(view, s);
  switch (tool) {
    case "select": {
      const ref = hitHandle(scene, w, HIT_PX / view.scale);
      const hitId = ref?.id ?? hitElement(scene, w, HIT_PX / view.scale);
      selectedId = hitId;
      if (ref) {
        checkpoint();
        drag = { type: "handle", ref, last: w };
      } else if (hitId === null) {
        drag = { type: "pan", start: s, startView: view };
      }
      renderList();
      break;
    }
    case "orbifold": {
      const hitId = hitElement(scene, w, HIT_PX / view.scale);
      if (hitId !== null) toggleMarked(hitId);
      else drag = { type: "pan", start: s, startView: view };
      break;
    }
    case "rotation": {
      checkpoint();
      selectedId = addElement(scene, { kind: "rotation", points: [snapped(s).point], order }).id;
      changed();
      break;
    }
    default: {
      const p = snapped(s).point;
      drag = { type: "create", kind: tool, from: p, to: p };
    }
  }
  requestRender();
});

canvas.addEventListener("pointermove", (e) => {
  const s = screenPos(e);
  pointer = s;
  if (drag?.type === "pan") {
    view = { ...drag.startView, ox: drag.startView.ox + s.x - drag.start.x, oy: drag.startView.oy + s.y - drag.start.y };
  } else if (mode === "generate") {
    return;
  } else if (drag?.type === "handle") {
    drag.last = snapped(s, drag.ref).point;
    const ref = drag.ref;
    const el = scene.elements.find((e) => e.id === ref.id);
    if (el && (el.kind === "mirror" || el.kind === "glide")) {
      drag.last = constrainAxis(el.points[1 - ref.index], drag.last, el.id);
    }
    moveHandle(drag.ref, drag.last);
  } else if (drag?.type === "create") {
    drag.to = drag.kind === "lattice" ? snapped(s).point : constrainAxis(drag.from, snapped(s).point);
  }
  requestRender();
});

canvas.addEventListener("pointerup", () => {
  if (drag?.type === "create") finishCreate(drag);
  if (drag?.type === "handle") changed();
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
      view = zoomAt(view, screenPos(e), Math.exp(-e.deltaY * unit * 0.01));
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
  if (e.key === "Alt") altDown = true;
  // Menu shortcuts.
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    if (mosaic.current.group) void saveMosaic();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "o") {
    e.preventDefault();
    openPhoto();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    // Analysis: its own history (drawn elements). Elsewhere: the mosaic's.
    if (mode === "analyse") undo();
    else if (e.shiftKey) mosaic.redo();
    else mosaic.undo();
    requestRender();
    return;
  }
  if (e.metaKey || e.ctrlKey) return;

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
  if (mode === "generate") {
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
  else if ((e.key === "Delete" || e.key === "Backspace") && selectedId !== null) deleteElement(selectedId);
  else if (e.key === "Escape") {
    drag = null;
    selectedId = null;
    setTool("select");
    renderList();
  } else if (e.key === "f" || e.key === "F") fitView();
  else if (e.key === "[" || e.key === "]") {
    const c = currentConstruction();
    if (c) setLengthLimit(lengthLimit + (e.key === "]" ? 1 : -1), c);
  }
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
  if (e.key === "Alt") altDown = false;
  if (!(e.target instanceof HTMLInputElement && !["checkbox", "range"].includes(e.target.type))) {
    if (mode === "analyse") analysisTools?.handleKey(e);
    else if (mode === "orbifold") orbifoldTools?.handleKey(e);
  }
  if (e.key === " ") {
    spaceDown = false;
    renderToolbar();
  }
  requestRender();
});

window.addEventListener("blur", () => {
  altDown = false;
  spaceDown = false;
});

// Image: file picker, drag & drop, example.
$<HTMLInputElement>("#file").addEventListener("change", (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (file) loadImage(URL.createObjectURL(file));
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
  if (isMosaicFile(file)) void openMosaic(file);
  else if (file.type.startsWith("image/")) {
    if (mode !== "analyse") setMode("analyse"); // photos go into the analysis (L6)
    loadImage(URL.createObjectURL(file));
  }
});
// --- menu bar (L5) ------------------------------------------------------------------

/** Open a saved mosaic (".tiling.png", or an older ".tiler.json") and show it on its body. */
async function openMosaic(file: File): Promise<void> {
  try {
    mosaic.apply(await openMosaicFile(file));
    showMessage(null);
    if (mode !== "orbifold") setMode("orbifold");
    orb?.resetCamera();
  } catch (err) {
    showMessage(`${err instanceof Error ? err.message : String(err)} Das bisherige Mosaik bleibt unverändert – eine andere Datei öffnen: Datei → Mosaik öffnen ….`);
  }
}

async function saveMosaic(): Promise<void> {
  try {
    await saveMosaicFile(mosaic.current);
    showMessage(null);
  } catch (err) {
    showMessage(`Speichern fehlgeschlagen: ${err instanceof Error ? err.message : String(err)} Erst eine Gruppe wählen oder in der Analyse bestimmen, dann noch einmal speichern.`);
  }
}

/** Saved mosaics are pictures too; their name tells them apart from photos. */
function isMosaicFile(file: File): boolean {
  return /\.tiling\.png$|\.tiler\.json$/i.test(file.name);
}

/** Photos are only loaded into the analysis (L6). */
function openPhoto(): void {
  if (mode !== "analyse") setMode("analyse");
  $<HTMLInputElement>("#file").click();
}

/** Example photos (free licences, see public/beispiele/NACHWEIS.md) and the drawn test pattern. */
const EXAMPLES = [
  { label: "Alhambra: Alicatado mit Stern", file: "beispiele/alhambra-alicatado.jpg", credit: "Foto: Patrick.charpiat, CC BY 3.0, Wikimedia Commons" },
  { label: "Alhambra: Dreiecksmuster", file: "beispiele/alhambra-p3.jpg", credit: "Foto: Dmharvey, CC BY-SA 3.0, Wikimedia Commons" },
  { label: "Alhambra: Flechtband an der Wand", file: "beispiele/alhambra-wand.jpg", credit: "Foto: michael clarke stuff, CC BY-SA 2.0, Wikimedia Commons (verkleinert)" },
  { label: "Testmuster (gezeichnet)", file: "beispiel.svg", credit: null },
];

function loadExample(example = EXAMPLES[0]): void {
  if (mode !== "analyse") setMode("analyse");
  loadImage(import.meta.env.BASE_URL + example.file, example.credit);
}

async function exportTiling(): Promise<void> {
  const out = await gen.exportView(view, size.width, size.height);
  if (!out) {
    showMessage("Export nicht möglich: Ist das Mosaik leer oder zu weit herausgezoomt? Eine Gruppe wählen oder »Einpassen« (F), dann noch einmal exportieren.");
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(out.blob);
  a.download = out.filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

const README = "https://github.com/linusmeienberg/tiler#readme";
const CREDITS = "https://github.com/linusmeienberg/tiler/blob/main/public/beispiele/NACHWEIS.md";

$("#start-photo").addEventListener("click", openPhoto);
$("#start-example").addEventListener("click", () => loadExample());
$("#message-close").addEventListener("click", () => showMessage(null));

createMenubar($("#menubar"), [
  {
    label: "Datei",
    items: [
      { label: "Foto öffnen …", shortcut: "⌘O", hint: "Ein Foto eines Musters in die Analyse laden", action: openPhoto },
      { label: "Mosaik öffnen …", hint: "Ein gespeichertes Mosaik öffnen (».tiling.png«)", action: () => $<HTMLInputElement>("#mosaic-file").click() },
      {
        label: "Mosaik speichern",
        shortcut: "⌘S",
        hint: "Als Bild »name.symbol.tiling.png« speichern: eine nahtlose Kachel mit der Malerei, die Symmetriegruppe steckt in der Datei",
        unavailable: () => (mosaic.current.group ? null : "Das Mosaik ist noch leer: erst eine Symmetriegruppe wählen oder bestimmen."),
        action: () => void saveMosaic(),
      },
      SEPARATOR,
      {
        label: "Exportieren …",
        hint: "Den sichtbaren Ausschnitt der Pflasterung als PNG speichern",
        unavailable: () =>
          mode !== "generate"
            ? "Exportiert wird die Pflasterung in der Ansicht »Generierung«."
            : !mosaic.current.group
              ? "Das Mosaik ist leer: erst eine Symmetriegruppe wählen oder bestimmen."
              : null,
        action: () => void exportTiling(),
      },
    ],
  },
  {
    label: "Beispiele",
    items: [
      ...EXAMPLES.map((e) => ({ label: e.label, hint: e.credit ? `In die Analyse laden – ${e.credit}` : "Ein gezeichnetes Testmuster mit der Symmetrie *442 in die Analyse laden", action: () => loadExample(e) })),
      SEPARATOR,
      { label: "Bildnachweise", hint: "Urheber und Lizenzen der Beispielfotos (öffnet GitHub)", action: () => window.open(CREDITS, "_blank", "noopener") },
    ],
  },
  {
    label: "Ansicht",
    items: [
      {
        label: "Einpassen",
        shortcut: "F",
        hint: "Bild bzw. Körper ganz in die Ansicht holen",
        action: () => {
          fitView();
          requestRender();
        },
      },
    ],
  },
  {
    label: "Hilfe",
    items: [{ label: "Anleitung (öffnet GitHub)", hint: "Anwendungsbeispiele und Hintergrund im README", action: () => window.open(README, "_blank", "noopener") }],
  },
]);
$<HTMLInputElement>("#length").addEventListener("input", (e) => {
  stopPlay();
  const c = currentConstruction();
  if (c) setLengthLimit(Number((e.target as HTMLInputElement).value), c);
});
$("#play").addEventListener("click", (e) => {
  e.preventDefault(); // the button sits inside a <label>
  togglePlay();
});
$<HTMLInputElement>("#show-copies").addEventListener("change", (e) => {
  showCopies = (e.target as HTMLInputElement).checked;
  requestRender();
});
$<HTMLInputElement>("#show-derived").addEventListener("change", (e) => {
  showDerived = (e.target as HTMLInputElement).checked;
  requestRender();
});
for (const btn of document.querySelectorAll<HTMLButtonElement>("#image-mode button")) {
  btn.addEventListener("click", () => setImageMode(btn.dataset.mode as ImageMode));
}
$("#clear").addEventListener("click", () => {
  if (scene.elements.length === 0) return;
  checkpoint();
  scene = emptyScene();
  selectedId = null;
  changed();
});

// Tool lists (L2, L7).
const NEEDS_PHOTO = () => (image ? null : "Erst ein Foto öffnen: Datei → Foto öffnen … (⌘O) oder Beispiele.");
analysisTools = createToolList(
  $("#tools-analyse"),
  [
    { id: "lattice", label: "Gitter", icon: ICONS.lattice, key: "T", hint: "vom Gitterursprung aus zwei Translationen ziehen", unavailable: NEEDS_PHOTO },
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
    {
      id: "orbifold",
      label: "Orbifold",
      icon: ICONS.orbifold,
      key: "O",
      hint: "eingezeichnete Elemente markieren, die den Orbifold bestimmen; die Tabelle zeigt, welche Gruppen dazu passen",
      unavailable: () => NEEDS_PHOTO() ?? (scene.elements.length ? null : "Erst Symmetrieelemente einzeichnen, dann die markieren, die den Orbifold bestimmen."),
    },
  ],
  () => (tool === "select" ? null : tool),
  (id) => setTool((id ?? "select") as Tool),
);
orbifoldTools = createToolList(
  $("#tools-orbifold"),
  [
    {
      id: "brush",
      label: "Pinsel",
      icon: ICONS.brush,
      key: "B",
      hint: "auf dem Körper malen; jeder Strich erscheint in allen Kopien (Shift hält den Pinsel kurz)",
      unavailable: () => (mosaic.current.group ? null : "Das Mosaik hat noch keine Symmetriegruppe."),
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
function loadMode(): Mode {
  try {
    const m = localStorage.getItem(MODE_KEY);
    return m === "generate" || m === "orbifold" ? m : "analyse";
  } catch {
    return "analyse";
  }
}

function setMode(m: Mode): void {
  if (size.width > 0) views[mode] = view;
  mode = m;
  try {
    localStorage.setItem(MODE_KEY, m);
  } catch {
    /* ignore */
  }
  drag = null;
  stopPlay();
  for (const btn of document.querySelectorAll<HTMLButtonElement>("#mode button")) {
    btn.classList.toggle("active", btn.dataset.mode === m);
  }
  $("#tools-area").hidden = m === "generate"; // the generation has no tools (pure output, L6)
  $("#tools-analyse").hidden = m !== "analyse";
  $("#tools-orbifold").hidden = m !== "orbifold";
  $("#side-generate").hidden = m !== "generate";
  $("#side-orbifold").hidden = m !== "orbifold";
  canvas.hidden = m === "orbifold";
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
  if (saved) view = saved;
  else if (size.width > 0) fitView();
  requestRender();
}
for (const btn of document.querySelectorAll<HTMLButtonElement>("#mode button[data-mode]")) {
  btn.addEventListener("click", () => setMode(btn.dataset.mode as Mode));
}
gen.setupPanel(requestRender, () => void exportTiling());
buildGroupGrid();
// Painting on the 3D body.
const brushFromPanel = () => {
  orb?.setBrush({
    color: $<HTMLInputElement>("#orb-color").value,
    width: Number($<HTMLInputElement>("#orb-width").value),
  });
  requestRender();
};
for (const id of ["#orb-color", "#orb-width"]) $(id).addEventListener("input", brushFromPanel);
$<HTMLInputElement>("#mosaic-file").addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = ""; // the same file can be opened again
  if (file) void openMosaic(file);
});
$("#orb-undo").addEventListener("click", () => {
  mosaic.undo();
});
$("#orb-clear").addEventListener("click", () => {
  mosaic.apply(withoutStrokes(mosaic.current));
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
renderList();
setImageMode("original");
setMode(mode);
