/**
 * The symmetry elements the user has drawn onto the image, in image pixel
 * coordinates (x right, y down). Pure data + geometry helpers; no DOM.
 */
import type { Point } from "../geometry/isometry";

export type ElementKind = "rotation" | "mirror" | "glide" | "translation";
export type RotationOrder = 2 | 3 | 4 | 6;
export const ROTATION_ORDERS: RotationOrder[] = [2, 3, 4, 6];

export interface SceneElement {
  id: number;
  kind: ElementKind;
  /**
   * rotation: [center]
   * mirror:   [p, q]  – any two points on the axis
   * glide:    [p, q]  – on the axis; q − p is the glide vector
   * translation: [p, q] – q is equivalent to p by a translation alone (a "wonder"); q − p is its vector
   */
  points: Point[];
  order?: RotationOrder; // rotation only
  /**
   * Its place is given exactly (by the picture: a corner or edge of a vector graphic), not drawn by hand: the orbifold is
   * placed so that it fits exactly, and it is never moved – neither by the fit nor by dragging.
   */
  pinned?: boolean;
}

export interface Scene {
  elements: SceneElement[];
  nextId: number;
  /** Ids of the selected elements: they decide which groups fit and where the orbifold lies (fit.ts). */
  selected?: number[];
  /** The group chosen for them (Conway symbol), if the user picked one. */
  group?: string;
  /** Element id → feature id of the group's orbifold (drag and drop). */
  assign?: Record<number, string>;
  /** Which picture the elements were drawn on (a fingerprint): another picture starts without them. */
  picture?: string;
}

/**
 * The elements the orbifold is placed by. Once elements are assigned to the
 * chosen group's orbifold (drag and drop), group and assignments are fixed:
 * the assigned elements, whatever else is selected. Before that: the selected
 * elements.
 */
export function orbifoldElements(scene: Scene): SceneElement[] {
  const assigned = new Set(Object.keys(scene.assign ?? {}).map(Number));
  const fixed = scene.group ? scene.elements.filter((e) => assigned.has(e.id)) : [];
  return fixed.length ? fixed : selectedElements(scene);
}

/** Group and assignments are fixed (orbifoldElements): the selection no longer decides the orbifold. */
export function isFixed(scene: Scene): boolean {
  const assigned = new Set(Object.keys(scene.assign ?? {}).map(Number));
  return !!scene.group && scene.elements.some((e) => assigned.has(e.id));
}

/** The selected elements, in drawing order. */
export function selectedElements(scene: Scene): SceneElement[] {
  const selected = new Set(scene.selected ?? []);
  return scene.elements.filter((e) => selected.has(e.id));
}

/** Elements with at least one of their points in the rectangle spanned by a and b. */
export function elementsInRect(scene: Scene, a: Point, b: Point): number[] {
  const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
  const [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
  return scene.elements.filter((e) => e.points.some((p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1)).map((e) => e.id);
}

export interface HandleRef {
  id: number;
  index: number;
}

export function emptyScene(): Scene {
  return { elements: [], nextId: 1 };
}

export function addElement(scene: Scene, element: Omit<SceneElement, "id">): SceneElement {
  const el = { ...element, id: scene.nextId++ };
  scene.elements.push(el);
  return el;
}

export function removeElement(scene: Scene, id: number): void {
  scene.elements = scene.elements.filter((e) => e.id !== id);
  if (scene.selected) scene.selected = scene.selected.filter((x) => x !== id);
  if (scene.assign) delete scene.assign[id];
}

// --- names -------------------------------------------------------

const SUBSCRIPTS = "₀₁₂₃₄₅₆₇₈₉";
const subscript = (n: number) => String(n).replace(/\d/g, (d) => SUBSCRIPTS[Number(d)]);
const PREFIX: Record<ElementKind, string> = { rotation: "r", mirror: "m", glide: "g", translation: "v" };

/** Display names: r₁, r₂, …, m₁, …, g₁, …, v₁, … */
export function labels(scene: Scene): Map<number, string> {
  const counters: Record<string, number> = {};
  const out = new Map<number, string>();
  for (const el of scene.elements) {
    counters[el.kind] = (counters[el.kind] ?? 0) + 1;
    out.set(el.id, PREFIX[el.kind] + subscript(counters[el.kind]));
  }
  return out;
}

/** Only the kinds of elements there are (scenes from older versions may hold a lattice). */
export function withoutUnknown(scene: Scene): Scene {
  const known = new Set<string>(Object.keys(PREFIX));
  const elements = scene.elements.filter((e) => known.has(e.kind));
  const ids = new Set(elements.map((e) => e.id));
  return {
    ...scene,
    elements,
    ...(scene.selected ? { selected: scene.selected.filter((id) => ids.has(id)) } : {}),
    ...(scene.assign ? { assign: Object.fromEntries(Object.entries(scene.assign).filter(([id]) => ids.has(Number(id)))) } : {}),
  };
}

export function describe(el: SceneElement): string {
  return kindName(el) + (el.pinned ? " (verankert)" : "");
}

function kindName(el: SceneElement): string {
  switch (el.kind) {
    case "rotation":
      return `Drehzentrum, Ordnung ${el.order}`;
    case "mirror":
      return "Spiegelachse";
    case "glide":
      return "Gleitachse";
    case "translation":
      return "Verschiebung";
  }
}

// --- hit testing ---------------------------------------------------

/** Nearest element point (handle) within `radius`. */
export function hitHandle(scene: Scene, p: Point, radius: number): HandleRef | null {
  let best: HandleRef | null = null;
  let bestDist = radius;
  for (const el of scene.elements) {
    el.points.forEach((pt, index) => {
      const d = dist(pt, p);
      if (d <= bestDist) {
        best = { id: el.id, index };
        bestDist = d;
      }
    });
  }
  return best;
}

/** Which kinds win when elements lie on top of each other: points before arrows before axes. */
const PICK_ORDER: Record<ElementKind, number> = { rotation: 0, translation: 1, glide: 2, mirror: 3 };

/**
 * All elements within `radius` of p – by a point of theirs, or by their axis or
 * arrow – in the order a click picks them: rotation centers, translations,
 * glide axes, mirrors; within a kind the nearest first.
 */
export function hitsAt(scene: Scene, p: Point, radius: number): number[] {
  const hits: { id: number; rank: number; d: number }[] = [];
  for (const el of scene.elements) {
    let d = Math.min(...el.points.map((q) => dist(q, p)));
    if (el.kind === "mirror" || el.kind === "glide") d = Math.min(d, distanceToLine(p, el.points[0], el.points[1]));
    if (el.kind === "translation") d = Math.min(d, distanceToSegment(p, el.points[0], el.points[1]));
    if (d <= radius) hits.push({ id: el.id, rank: PICK_ORDER[el.kind], d });
  }
  return hits.sort((a, b) => a.rank - b.rank || a.d - b.d || a.id - b.id).map((h) => h.id);
}

/** All handles within `radius` of p, nearest first; pinned elements have none (they cannot be dragged). */
export function handlesAt(scene: Scene, p: Point, radius: number): HandleRef[] {
  const out: { ref: HandleRef; d: number }[] = [];
  for (const el of scene.elements) if (!el.pinned) el.points.forEach((q, index) => {
    const d = dist(q, p);
    if (d <= radius) out.push({ ref: { id: el.id, index }, d });
  });
  return out.sort((a, b) => a.d - b.d).map((h) => h.ref);
}

/** Element under p: a handle, or else a mirror/glide axis or a translation arrow passing within `radius`. */
export function hitElement(scene: Scene, p: Point, radius: number): number | null {
  const handle = hitHandle(scene, p, radius);
  if (handle) return handle.id;
  let best: number | null = null;
  let bestDist = radius;
  for (const el of scene.elements) {
    if (el.kind !== "mirror" && el.kind !== "glide" && el.kind !== "translation") continue;
    const d = el.kind === "translation" ? distanceToSegment(p, el.points[0], el.points[1]) : distanceToLine(p, el.points[0], el.points[1]);
    if (d <= bestDist) {
      best = el.id;
      bestDist = d;
    }
  }
  return best;
}

// --- small vector helpers -----------------------------------------------------------

export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
export const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;
export const norm = (a: Point) => Math.hypot(a.x, a.y);
export const dist = (a: Point, b: Point) => norm(sub(a, b));

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const ab = sub(b, a);
  const l2 = ab.x * ab.x + ab.y * ab.y;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / l2)) : 0;
  return dist(p, { x: a.x + t * ab.x, y: a.y + t * ab.y });
}

function distanceToLine(p: Point, a: Point, b: Point): number {
  const d = sub(b, a);
  const len = norm(d);
  if (len < 1e-12) return dist(p, a);
  return Math.abs(cross(d, sub(p, a))) / len;
}
