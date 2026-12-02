/** UI wiring: tools, pointer/keyboard input, image loading, element list. */
import "./style.css";
import "./layout.css";
import { createMenubar, SEPARATOR } from "./menu";
import { createToolList, ICONS, type ToolList } from "./toollist";
import { construct, nearestOrbitIndex, type Construction } from "./construction";
import { CLASS_COLORS, COLORS, draw, type CoverState, type ImageMode, type Preview } from "./draw";
import { inventory, type Inventory } from "./inventory";
import type { Point } from "./isometry";
import { canonicalDomain, copyContaining, type CanonicalResult, type OrbifoldDomain } from "./canonical";
import { overlayCheck, type OverlayResult } from "./overlay";
import { realizationFromConstruction } from "./tiling";
import { DEFAULT_PARAMS, findGroup, GROUPS, realize } from "./groups";
import { contentRect, pictureOf, snapshot, sourceFor, thumbnail, type AppMosaic } from "./orbsource";
import { History, withGroup, withoutStrokes, withStrokes, type MosaicGroup } from "./mosaic";
import { autosave, openMosaicFile, restore, saveMosaicFile } from "./mosaicio";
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
type Tool = "select" | "lattice" | "rotation" | "mirror" | "glide" | "base";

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
let showOrbit = true;
let showDerived = true;
let playTimer: number | null = null;
let imageMode: ImageMode = "original";

/** Fundamental domain shown: Voronoi cell of p, or the canonical domain (the orbifold). */
type DomainMode = "voronoi" | "orbifold";
const DOMAIN_KEY = "tiler.domainMode";
let domainMode: DomainMode = (() => {
  try {
    return localStorage.getItem(DOMAIN_KEY) === "orbifold" ? "orbifold" : "voronoi";
  } catch {
    return "voronoi";
  }
})();

type Drag =
  | { type: "pan"; start: Point; startView: View }
  | { type: "handle"; ref: HandleRef; last: Point }
  | { type: "create"; kind: Preview["kind"]; from: Point; to: Point }
  | { type: "base" };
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
  saveScene();
  renderList();
  requestRender();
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
  /** True if p is not set and the construction uses a helper point instead. */
  auxiliary: boolean;
}
let cached: Analysis = { key: "", construction: null, inventory: null, auxiliary: false };

/**
 * Helper points (fractions of the image size) for checking the group before p is
 * set: generic, so they rarely lie on a symmetry element; the next one is tried if so.
 */
const HELPER_POINTS = [
  [0.5137, 0.4871],
  [0.4613, 0.5329],
  [0.5421, 0.5582],
];

/**
 * The group generated by the drawn elements, built around p – or, without p,
 * around a helper point, so that the compatibility checks and the inventory are
 * available as soon as elements are drawn. Recomputed only when elements, start
 * point or image change.
 */
function analysis(): Analysis {
  const generators = toGenerators(scene);
  // Keep elements whose copies can reach the image (or a default area without one).
  const w = image?.naturalWidth ?? 1000;
  const h = image?.naturalHeight ?? 1000;
  const key = JSON.stringify([scene.elements, scene.base ?? null, w, h]);
  if (key === cached.key) return cached;
  if (generators.length === 0) return (cached = { key, construction: null, inventory: null, auxiliary: false });

  const candidates = scene.base ? [scene.base] : HELPER_POINTS.map(([fx, fy]) => ({ x: fx * w, y: fy * h }));
  let construction: Construction | null = null;
  let base = candidates[0];
  for (base of candidates) {
    const reach = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - base.x, y - base.y)));
    construction = construct(generators, base, { radius: 1.2 * reach + 100 });
    if (!construction.onElement) break;
  }
  const auxiliary = !scene.base;
  if (!auxiliary && (followMax || lengthLimit > construction!.maxLength)) lengthLimit = construction!.maxLength;
  cached = { key, construction, inventory: inventory(construction!, base), auxiliary };
  return cached;
}

interface ShownDomain {
  polygon: Point[];
  orbifold: OrbifoldDomain | null;
  /** Why the orbifold could not be shown (then the Voronoi cell is). */
  error: string | null;
}
let canonicalCache: { key: string; result: CanonicalResult | null } = { key: "", result: null };

/** The fundamental domain to show and use, per the chosen mode (null while p is not set). */
function currentDomain(): ShownDomain | null {
  const a = analysis();
  const c = a.auxiliary ? null : a.construction;
  if (!c || !scene.base) return null;
  if (domainMode === "voronoi") return { polygon: c.domain, orbifold: null, error: null };
  const fallback = " Gezeigt wird der Voronoi-Bereich.";
  if (!a.inventory) return { polygon: c.domain, orbifold: null, error: "Der Orbifold braucht eine gültige Inventur." + fallback };
  // The shape must not depend on p: open choices are decided by the first drawn element.
  const reference = scene.elements[0]?.points[0] ?? scene.base;
  if (canonicalCache.key !== a.key) canonicalCache = { key: a.key, result: canonicalDomain(c, a.inventory, scene.base, reference) };
  const r = canonicalCache.result!;
  if ("error" in r) return { polygon: c.domain, orbifold: null, error: r.error + fallback };
  return { polygon: r.domain.polygon, orbifold: r.domain, error: null };
}

function setDomainMode(m: DomainMode): void {
  domainMode = m;
  try {
    localStorage.setItem(DOMAIN_KEY, m);
  } catch {
    /* ignore */
  }
  for (const btn of document.querySelectorAll<HTMLButtonElement>("#domain-mode button")) {
    btn.classList.toggle("active", btn.dataset.domain === m);
  }
  $("#domain-legend").hidden = m !== "orbifold";
  requestRender();
}

/** The construction around the user's p (null while p is not set). */
function currentConstruction(): Construction | null {
  const a = analysis();
  return a.auxiliary ? null : a.construction;
}

// --- overlay check -------------------------------------------------------------------

let overlayCache: { key: string; result: OverlayResult } | null = null;

/** Computed on demand (when a check view is chosen), not while dragging. */
function currentOverlay(): OverlayResult | null {
  if (imageMode === "original" && overlayCache === null) return null;
  const a = analysis();
  const c = a.auxiliary ? null : a.construction;
  if (!image || !c || c.copiesPerCell === null) return null;
  const key = a.key + image.src + domainMode;
  if (overlayCache?.key === key) return overlayCache.result;
  const editing = drag?.type === "handle" || drag?.type === "base";
  if (editing || imageMode === "original") return null;
  const domain = currentDomain();
  overlayCache = { key, result: overlayCheck(image, image.naturalWidth, image.naturalHeight, c, domain?.polygon ?? c.domain) };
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

  // In orbifold mode only "p on an element" matters (the shape no longer depends on p).
  const warnings = domain?.orbifold ? (c.onElement ? c.pointWarnings : []) : c.pointWarnings;
  renderWarnings("#cover-warnings", domain?.error ? [...warnings, domain.error] : warnings);
}

function renderGroupWarnings(warnings: string[]): void {
  renderWarnings("#group-warnings", warnings);
}

const shownWarnings = new Map<string, string>();
function renderWarnings(sel: string, warnings: string[]): void {
  const joined = warnings.join("\n");
  if (shownWarnings.get(sel) === joined) return;
  shownWarnings.set(sel, joined);
  $(sel).replaceChildren(
    ...warnings.map((w) => {
      const li = document.createElement("li");
      li.textContent = w;
      return li;
    }),
  );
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
  $("#inv-problems").replaceChildren(
    ...inv.problems.map((text) => {
      const li = document.createElement("li");
      li.textContent = text;
      return li;
    }),
  );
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
function tableGroup(conway: string): MosaicGroup {
  const group = findGroup(conway);
  const r = realize(group, DEFAULT_PARAMS);
  const f = { x: 0.2137, y: 0.1312 }; // generic, in lattice coordinates
  return {
    label: `${group.conway} (${group.iuc})`,
    symbol: group.conway,
    realization: r,
    table: { group: group.conway, params: { ...DEFAULT_PARAMS } },
    base: { x: f.x * r.a1.x + f.y * r.a2.x, y: f.x * r.a1.y + f.y * r.a2.y },
    reference: { x: 0, y: 0 },
    origin: "table",
  };
}

// --- transfers between the modes (become mosaic operations) ---------------------------------

/** Analysis → mosaic: the drawn group and the image cut out around its fundamental domain. */
function analysisToMosaic(): AppMosaic | null {
  const a = analysis();
  const c = a.auxiliary ? null : a.construction;
  const r = c && realizationFromConstruction(c);
  const img = image;
  if (!r || !img || !scene.base || !a.inventory) return null;
  const inv = a.inventory;
  const group: MosaicGroup = {
    label: `${inv.symbol}${inv.name ? ` (${inv.name})` : ""}`,
    symbol: inv.symbol,
    realization: r,
    base: scene.base,
    reference: scene.elements[0]?.points[0] ?? scene.base,
    origin: "analyse",
  };
  const rect = contentRect(group);
  return rect ? withGroup(group, pictureOf((ctx) => ctx.drawImage(img, 0, 0), rect)) : null;
}

/** Generation → mosaic: its group and the motif around the fundamental domain. */
function generationToMosaic(): AppMosaic | null {
  const g = gen.exportForOrbifold();
  if (!g) return null;
  const group: MosaicGroup = {
    label: g.label,
    symbol: g.label.split(" ")[0],
    realization: g.realization,
    table: g.table,
    base: g.base,
    reference: { x: 0, y: 0 },
    origin: "generate",
  };
  const rect = contentRect(group);
  const paint = g.paint;
  return withGroup(group, paint && rect ? pictureOf(paint, rect) : null);
}

/** Mosaic → generation: the group and the (painted) orbifold as motif. */
function mosaicToGeneration(): boolean {
  const m = mosaic.current;
  const shot = snapshot(m);
  if (!shot || !m.group) return false;
  gen.importFromOrbifold({ realization: m.group.realization, label: m.group.label, table: m.group.table, base: m.group.base, ...shot });
  return true;
}

function transfer(kind: "analyse-orbifold" | "orbifold-generate" | "generate-orbifold"): void {
  if (kind === "analyse-orbifold") {
    const m = analysisToMosaic();
    if (!m) return;
    mosaic.apply(m);
    setMode("orbifold");
  } else if (kind === "generate-orbifold") {
    const m = generationToMosaic();
    if (!m) return;
    mosaic.apply(m);
    setMode("orbifold");
  } else {
    if (!mosaicToGeneration()) return;
    setMode("generate");
    fitView();
  }
  orb?.resetCamera();
  requestRender();
}

function renderTransfers(): void {
  const a = analysis();
  const okAnalysis = !a.auxiliary && !!a.construction?.translations && !!a.inventory && !!image && !!scene.base;
  $<HTMLButtonElement>("#transfer-analyse-orbifold").disabled = !okAnalysis;
}

/** What the body is, how it is made, whether it is distorted, and how free its placement is. */
function bodyText(kind: string | null, symbol: string, hasDomain: boolean): string {
  const rigid = " Lage: starr – bei Drehzentren oder Spiegeln in mehreren Richtungen lässt die Gruppe keinen Spielraum.";
  if (!hasDomain) return "Für diese Gruppe ließ sich kein kanonischer Bereich bestimmen.";
  switch (kind) {
    case "flat":
      return "Spiegelvieleck: der Orbifold ist der ausgeschnittene Bereich selbst, sein ganzer Rand ist Spiegel, die Ecken sind Spiegelecken. Unverzerrt." + rigid;
    case "cylinder":
      return "Zylinder: die beiden Translationskanten sind zusammengeklebt, die beiden Ränder (blau) sind Spiegel. Unverzerrt. Lage: entlang der Spiegel frei – auf dem Zylinder aber unsichtbar, eine Verschiebung dreht ihn nur.";
    case "cone":
      return `Kegel: der Bereich ist um seine Kegelspitze zu einer Tüte gerollt, die beiden Schnittkanten treffen sich; der Rand (blau) ist Spiegel. Unverzerrt.` + rigid;
    case "pillow":
      return (
        (symbol === "22*"
          ? "Tasche: der Bereich ist entlang der Linie durch die beiden Kegelspitzen gefaltet, oben und unten verklebt, offen entlang des Spiegels (blau)."
          : "Kissen: der Bereich ist entlang der Linie zwischen den beiden Kegelspitzen gefaltet, die verklebten Kanten liegen aufeinander – ein doppelt belegtes Vieleck mit den Kegelspitzen als Ecken.") +
        " Flach (Aufblähen 0) ist es exakt; aufgebläht wird die Textur zur Mitte hin leicht gedehnt." +
        rigid
      );
    case "moebius":
      return "Möbiusband: der Streifen zwischen zwei benachbarten Spiegeln, eine halbe Periode lang; die Gleitspiegelung an der Mittellinie klebt die Enden verdreht aneinander. Beide Spiegel bilden zusammen den einen Rand (blau). Im Raum nur verzerrt baubar. Lage: entlang der Spiegel frei – der Regler verschiebt die Textur.";
    case "klein":
      return "Kleinsche Flasche (Achterform): von einer Gleitachse bis zur übernächsten, eine halbe Periode lang; die Längsseiten sind gerade verklebt, die Enden gespiegelt. Im Raum nur mit Selbstdurchdringung und Verzerrung darstellbar. Lage: entlang der Gleitachsen frei – der Regler verschiebt die Textur.";
    case "crosscap":
      return "Kreuzhaube (projektive Ebene): ein Rechteck mit vier 2-Zentren als Ecken, jeder Randpunkt mit dem gegenüberliegenden verklebt; die Ecken werden paarweise zu den zwei Kegelspitzen. Im Raum nur mit Selbstdurchdringung (die Linie unten) und starker Verzerrung darstellbar." + rigid;
    case "tetrahedron":
      return "Tetraeder: ein Dreieck aus drei gleichwertigen 2-Zentren, entlang seines Mittendreiecks gefaltet. Seine vier Ecken sind die vier Klassen von 2-Zentren, jede mit Winkelsumme 180°. Unverzerrt." + rigid;
    default: {
      const name = symbol === "*x" ? "Möbiusband" : symbol === "xx" ? "Kleinsche Flasche" : symbol === "22x" ? "Kreuzhaube" : "Körper";
      return `Für ${symbol || "diese Gruppe"} (${name}) folgt die Darstellung noch – bis dahin zeigt »Torus« das Gitter.`;
    }
  }
}

/** The mosaic panel (L1): thumbnail of the flat orbifold, group, state. Rebuilt only when the mosaic changes. */
let shownMosaic: AppMosaic | null = null;
function renderMosaicPanel(): void {
  const m = mosaic.current;
  if (m === shownMosaic) return;
  shownMosaic = m;
  const select = $<HTMLSelectElement>("#mosaic-group");
  select.value = m.group ? (m.group.table?.group ?? "taken") : "none";
  const thumb = $("#mosaic-thumb");
  const canvas = m.group ? thumbnail(m, 236, 150) : null;
  if (canvas) thumb.replaceChildren(canvas);
  else thumb.textContent = m.group ? "" : "leer – noch keine Symmetriegruppe";
  const origin = m.group?.origin;
  const content = m.content || m.strokes.length ? "mit Inhalt" : "Inhalt leer";
  $("#mosaic-state").textContent = !m.group
    ? "Wähle eine Gruppe oder bestimme sie in der Analyse."
    : origin === "analyse"
      ? `${m.group.label} · aus der Analyse · ${content}`
      : origin === "generate"
        ? `${m.group.label} · aus der Generierung · ${content}`
        : origin === "file"
          ? `${m.group.label} · aus einer Datei · ${content}`
          : `${m.group.label} · gewählt · ${content}`;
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
  for (const btn of document.querySelectorAll<HTMLButtonElement>("#orb-view button")) {
    btn.classList.toggle("active", btn.dataset.view === torus.view);
  }
  const torusShown = info?.view === "torus";
  $("#orb-torus-controls").hidden = !torusShown;
  $("#orb-body-controls").hidden = torusShown;
  $("#orb-shift-value").textContent = `${Math.round(torus.shift * 360)}°`;
  $("#orb-width-value").textContent = `${$<HTMLInputElement>("#orb-width").value} px`;
  const n = m.strokes.length;
  $("#orb-strokes").textContent = n ? `${n} Strich${n === 1 ? "" : "e"}` : "";
  $("#orb-inflate-value").textContent = `${Math.round(torus.inflate * 100)} %`;
  if (!source || !info) return;
  $("#orb-label").textContent = source.label;
  const f = (x: number) => `×${x.toFixed(2).replace(".", ",")}`;
  if (info.view === "torus") {
    const px = (x: number) => `${Math.round(x)} px`;
    $("#orb-info").textContent =
      (torus.view === "orbifold" ? "Der Orbifold von o ist der Torus selbst. " : "") +
      `Um den großen Kreis läuft ${torus.swap ? "t₂" : "t₁"} (${px(info.bigCircle)}), um die Röhre ${torus.swap ? "t₁" : "t₂"} (${px(info.tube)}). ` +
      `Verzerrung: Rund um das Loch ist die Textur außen ${f(info.stretch)} gedehnt, innen auf ${f(info.squeeze)} gestaucht, ` +
      `in der Mitte der Röhre maßstabsgetreu.` +
      (info.tubeFactor < 0.999
        ? ` Entlang der Röhre ist sie auf ${f(info.tubeFactor)} gestaucht – mit ihrer wahren Länge wäre die Röhre so dick, dass der Torus kein Loch mehr hätte.`
        : " Entlang der Röhre ist sie maßstabsgetreu.") +
      (Math.abs(info.angle - 90) > 0.5
        ? ` Außerdem ist sie geschert: t₁ und t₂ stehen im Muster im Winkel ${Math.round(info.angle)}° zueinander, auf dem Torus rechtwinklig.`
        : "");
  } else {
    $("#orb-inflate-row").hidden = info.kind !== "pillow";
    $("#orb-slide-row").hidden = !info.shiftable;
    $("#orb-slide-value").textContent = `${Math.round(torus.slide * 100)} %`;
    $("#orb-info").textContent =
      bodyText(info.kind, info.symbol, source.orbifold !== null) +
      (info.stretch ? ` Die Textur ist meist zwischen ${f(info.stretch[0])} und ${f(info.stretch[1])} gedehnt.` : "");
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
  renderTransfers();
  renderToolbar();
  renderMosaicPanel();
  if (mode === "orbifold") {
    renderOrbifold();
    return;
  }
  if (mode === "generate") {
    gen.draw(ctx, view, size.width, size.height, size.dpr);
    gen.renderPanel();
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
  } else if (pointer && !drag && tool !== "select" && tool !== "base" && !spaceDown) {
    const s = snapped(pointer);
    snapIndicator = s.snappedTo;
    if (tool === "rotation") ghost = { center: s.point, order };
  }

  const a = analysis();
  const construction = a.auxiliary ? null : a.construction;
  let cover: CoverState | null = null;
  let hovered: number | null = null;
  const domain = currentDomain();
  if (construction && scene.base && domain) {
    if (pointer) {
      const w = toWorld(view, pointer);
      // The Voronoi copy under the cursor is the one with the nearest orbit point; others need a polygon test.
      hovered = domain.orbifold ? copyContaining(construction, domain.polygon, w) : nearestOrbitIndex(construction.orbit, w);
      if (hovered < 0) hovered = null;
    }
    cover = {
      construction,
      domain: domain.polygon,
      orbifold: domain.orbifold,
      base: scene.base,
      maxLength: lengthLimit,
      showCopies,
      showOrbit,
      hovered,
    };
  }

  const overlay = currentOverlay();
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
    overlay: overlay ? { mode: imageMode, result: overlay } : null,
  });
  renderGroupWarnings(a.construction?.groupWarnings ?? []);
  renderCoverPanel(construction, hovered, domain);
  renderInventoryPanel(a.inventory);
  renderCheckPanel(!!(image && construction && construction.copiesPerCell !== null), overlay);
  renderStatus();
}

function renderStatus(): void {
  const hints: Record<Tool, string> = {
    select: "Element anklicken zum Auswählen · Griffe ziehen · Leerfläche ziehen verschiebt die Ansicht · Entf löscht",
    lattice: latticeHint(),
    rotation: `Klicken setzt ein Drehzentrum der Ordnung ${order} (Tasten 2/3/4/6 wechseln)`,
    mirror: "Entlang der Spiegelachse ziehen",
    glide: "Entlang der Gleitachse ziehen – die Länge ist der Gleitvektor (meist ½ Gittertranslation)",
    base: "Klicken oder ziehen setzt den Startpunkt p – abseits von Spiegeln und Drehzentren · [ ] ändern die Wortlänge",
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
      desc.textContent = describe(el);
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
  canvas.style.cursor = mode === "generate" ? "move" : tool === "select" ? "default" : "crosshair";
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

/** `svg`: the file is an SVG – its source is kept, so the generation export can stay vector. */
function loadImage(url: string, svg: boolean): void {
  const img = new Image();
  const text = svg ? fetch(url).then((r) => r.text()).catch(() => null) : Promise.resolve(null);
  img.onload = async () => {
    const svgText = await text;
    if (mode === "generate") {
      gen.setMotifImage(img, svgText);
      requestRender();
      return;
    }
    image = img;
    fitView();
  };
  img.onerror = () => {
    status.textContent = "Das Bild konnte nicht geladen werden.";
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
    if (!gen.pointerDown(view, s)) drag = { type: "pan", start: s, startView: view };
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
    case "base": {
      checkpoint();
      scene.base = w;
      drag = { type: "base" };
      changed();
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
    if (!gen.isDragging()) return;
    gen.pointerMove(view, s);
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
  } else if (drag?.type === "base") {
    scene.base = toWorld(view, s);
  }
  requestRender();
});

canvas.addEventListener("pointerup", () => {
  gen.pointerUp();
  if (drag?.type === "create") finishCreate(drag);
  if (drag?.type === "handle" || drag?.type === "base") changed();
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
    if (mosaic.current.group) saveMosaicFile(mosaic.current);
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
  if (file) loadImage(URL.createObjectURL(file), isSvg(file));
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
  if (file?.type.startsWith("image/")) loadImage(URL.createObjectURL(file), isSvg(file));
});
function isSvg(file: File): boolean {
  return file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg");
}
// --- menu bar (L5) ------------------------------------------------------------------

/** Photos are only loaded into the analysis (L6). */
function openPhoto(): void {
  if (mode !== "analyse") setMode("analyse");
  $<HTMLInputElement>("#file").click();
}

function loadExample(kind: "photo" | "motif"): void {
  const target: Mode = kind === "photo" ? "analyse" : "generate";
  if (mode !== target) setMode(target);
  loadImage(import.meta.env.BASE_URL + (kind === "photo" ? "beispiel.svg" : "motiv.svg"), true);
}

async function exportTiling(): Promise<void> {
  const out = await gen.exportView(view, size.width, size.height);
  if (!out) {
    status.textContent = "Export nicht möglich (zu weit herausgezoomt?)";
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(out.blob);
  a.download = out.filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

const README = "https://github.com/linusmeienberg/tiler#readme";

createMenubar($("#menubar"), [
  {
    label: "Datei",
    items: [
      { label: "Foto öffnen …", shortcut: "⌘O", hint: "Ein Foto eines Musters in die Analyse laden", action: openPhoto },
      { label: "Mosaik öffnen …", hint: "Ein gespeichertes Mosaik öffnen", action: () => $<HTMLInputElement>("#mosaic-file").click() },
      {
        label: "Mosaik speichern",
        shortcut: "⌘S",
        hint: "Symmetriegruppe, Inhalt und Malerei als Datei speichern",
        unavailable: () => (mosaic.current.group ? null : "Das Mosaik ist noch leer: erst eine Symmetriegruppe wählen oder bestimmen."),
        action: () => saveMosaicFile(mosaic.current),
      },
      SEPARATOR,
      {
        label: "Exportieren …",
        hint: "Den sichtbaren Ausschnitt der Pflasterung speichern (SVG bei SVG-Motiv, sonst PNG)",
        unavailable: () =>
          mode !== "generate"
            ? "Exportiert wird die Pflasterung in der Ansicht »Generierung«."
            : !gen.hasMotif()
              ? "Die Generierung hat noch kein Motiv."
              : null,
        action: () => void exportTiling(),
      },
    ],
  },
  {
    label: "Beispiele",
    items: [
      { label: "Fliesenmuster zum Analysieren", hint: "Ein Testmuster mit der Symmetrie *442 in die Analyse laden", action: () => loadExample("photo") },
      { label: "Motiv für die Generierung", hint: "Ein unsymmetrisches Motiv in die Generierung laden", action: () => loadExample("motif") },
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
$("#transfer-analyse-orbifold").addEventListener("click", () => transfer("analyse-orbifold"));
$("#transfer-orbifold-generate").addEventListener("click", () => transfer("orbifold-generate"));
$("#transfer-generate-orbifold").addEventListener("click", () => transfer("generate-orbifold"));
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
$<HTMLInputElement>("#show-orbit").addEventListener("change", (e) => {
  showOrbit = (e.target as HTMLInputElement).checked;
  requestRender();
});
for (const btn of document.querySelectorAll<HTMLButtonElement>("#domain-mode button")) {
  btn.addEventListener("click", () => setDomainMode(btn.dataset.domain as DomainMode));
}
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
    { id: "base", label: "Startpunkt", icon: ICONS.point, key: "P", hint: "einen Punkt p setzen (entfällt bald)", unavailable: NEEDS_PHOTO },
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
  $("#side-analyse").hidden = m !== "analyse";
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
  canvas.style.cursor = m === "generate" ? "move" : tool === "select" ? "default" : "crosshair";
  const saved = views[m];
  if (saved) view = saved;
  else if (size.width > 0) fitView();
  requestRender();
}
for (const btn of document.querySelectorAll<HTMLButtonElement>("#mode button[data-mode]")) {
  btn.addEventListener("click", () => setMode(btn.dataset.mode as Mode));
}
gen.setupPanel(requestRender);
{
  // Group choice in the orbifold mode: a fresh, white orbifold.
  const select = $<HTMLSelectElement>("#mosaic-group");
  const none = Object.assign(document.createElement("option"), { value: "none", textContent: "– keine Gruppe –", disabled: true });
  const taken = Object.assign(document.createElement("option"), { value: "taken", textContent: "übernommen (siehe unten)", disabled: true });
  select.replaceChildren(
    none,
    taken,
    ...GROUPS.map((g) => {
      const o = document.createElement("option");
      o.value = g.conway;
      o.textContent = `${g.conway}  (${g.iuc})`;
      return o;
    }),
  );
  select.addEventListener("change", () => {
    mosaic.apply(withGroup(tableGroup(select.value)));
    orb?.resetCamera();
    requestRender();
  });
}
$<HTMLInputElement>("#orb-shift").addEventListener("input", (e) => {
  torus.shift = Number((e.target as HTMLInputElement).value);
  requestRender();
});
for (const btn of document.querySelectorAll<HTMLButtonElement>("#orb-view button")) {
  btn.addEventListener("click", () => {
    torus.view = btn.dataset.view as "torus" | "orbifold";
    requestRender();
  });
}
// Painting on the 3D body.
const brushFromPanel = () => {
  orb?.setBrush({
    color: $<HTMLInputElement>("#orb-color").value,
    width: Number($<HTMLInputElement>("#orb-width").value),
  });
  requestRender();
};
for (const id of ["#orb-color", "#orb-width"]) $(id).addEventListener("input", brushFromPanel);
$<HTMLInputElement>("#mosaic-file").addEventListener("change", async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = ""; // the same file can be opened again
  if (!file) return;
  const error = $("#mosaic-error");
  // The mosaic is shown (and a problem reported) in the orbifold view.
  if (mode !== "orbifold") setMode("orbifold");
  try {
    mosaic.apply(await openMosaicFile(file));
    error.hidden = true;
    orb?.resetCamera();
  } catch (err) {
    error.textContent = `${err instanceof Error ? err.message : String(err)} Das bisherige Mosaik bleibt unverändert.`;
    error.hidden = false;
  }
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
$<HTMLInputElement>("#orb-swap").addEventListener("change", (e) => {
  torus.swap = (e.target as HTMLInputElement).checked;
  requestRender();
});

renderToolbar();
renderList();
setImageMode("original");
setDomainMode(domainMode);
setMode(mode);
