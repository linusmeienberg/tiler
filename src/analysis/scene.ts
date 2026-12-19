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

// --- snapping and hit testing ---------------------------------------------------

/** Nearest snap target within `radius`: every point of every element except `exclude`. */
export function snap(scene: Scene, p: Point, radius: number, exclude?: HandleRef): Point | null {
  let best: Point | null = null;
  let bestDist = radius;
  const consider = (c: Point) => {
    const d = dist(c, p);
    if (d <= bestDist) {
      best = c;
      bestDist = d;
    }
  };

  for (const el of scene.elements) {
    el.points.forEach((pt, index) => {
      if (exclude && exclude.id === el.id && exclude.index === index) return;
      consider(pt);
    });
  }
  return best;
}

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
