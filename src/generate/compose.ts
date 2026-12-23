/**
 * Composite tiles and bands in the Parkettierung: a tile or band line, and its images under the symmetry group of the
 * orbifold spread over the plane – of which the user picks those that belong to it. A tile need not lie in one copy of
 * the orbifold, so the tiles are not spread over the plane by themselves; a composite one carries the copies wanted.
 */
import type { TileEdge } from "../core/tile";
import { apply, inverse, isOrientationPreserving, type Isometry, type Point } from "../geometry/isometry";
import { copies, copyAt, sizeOf, type Patch } from "../groups/patch";

/** A tile or band line: corners joined by edges. */
export interface Shape {
  corners: Point[];
  edges: TileEdge[];
}

/** A shape moved by an isometry: its corners and the centers of its arcs; a mirror turns its arcs the other way round. */
export function movedBy<T extends Shape>(shape: T, g: Isometry): T {
  const keeps = isOrientationPreserving(g);
  return {
    ...shape,
    corners: shape.corners.map((p) => apply(g, p)),
    edges: shape.edges.map((e): TileEdge => (e.kind === "arc" ? { kind: "arc", center: apply(g, e.center), clockwise: keeps ? e.clockwise : !e.clockwise } : e)),
  };
}

/** The corners of a unit (shapes taken together). */
const cornersOf = (unit: readonly Shape[]): Point[] => unit.flatMap((s) => s.corners);

function middle(points: Point[]): Point {
  const n = Math.max(1, points.length);
  return { x: points.reduce((s, p) => s + p.x, 0) / n, y: points.reduce((s, p) => s + p.y, 0) / n };
}

/**
 * Whether two units lie in the same place: every corner of one within `tol` of a corner of the other, and as many (the
 * shapes may come in another order, and a shape may start at another corner).
 */
export function samePlace(a: readonly Shape[], b: readonly Shape[], tol: number): boolean {
  const p = cornersOf(a);
  const q = cornersOf(b);
  if (p.length !== q.length) return false;
  const near = (x: Point, ys: Point[]): boolean => ys.some((y) => Math.abs(x.x - y.x) <= tol && Math.abs(x.y - y.y) <= tol);
  return p.every((x) => near(x, q)) && q.every((y) => near(y, p));
}

/** A box: x0 ≤ x ≤ x1, y0 ≤ y ≤ y1. */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * The images of `unit` under the symmetry group of the patch that reach into `box`, each once, without the unit itself
 * (nor one in its place: where it is symmetric itself). At most `max` copies of the patch are looked at.
 */
export function imagesOf<T extends Shape>(unit: readonly T[], patch: Patch, box: Box, max = 600): T[][] {
  const all = cornersOf(unit);
  if (!all.length) return [];
  const size = sizeOf(patch);
  const tol = 1e-6 * size;
  // The unit moved back into the patch itself, by the copy its middle lies in: its images are then those by the copies.
  const home = copyAt(patch, middle(all));
  const back = inverse(home);
  const base = unit.map((s) => movedBy(s, back));
  const c = middle(cornersOf(base));
  const reach = Math.max(...cornersOf(base).map((p) => Math.hypot(p.x - c.x, p.y - c.y)));
  const grown = { x0: box.x0 - reach - size, y0: box.y0 - reach - size, x1: box.x1 + reach + size, y1: box.y1 + reach + size };
  const out: T[][] = [];
  for (const g of copies(patch, grown, max) ?? []) {
    const image = base.map((s) => movedBy(s, g));
    const pts = cornersOf(image);
    const lo = { x: Math.min(...pts.map((p) => p.x)), y: Math.min(...pts.map((p) => p.y)) };
    const hi = { x: Math.max(...pts.map((p) => p.x)), y: Math.max(...pts.map((p) => p.y)) };
    if (hi.x < box.x0 || lo.x > box.x1 || hi.y < box.y0 || lo.y > box.y1) continue;
    if (samePlace(image, unit, tol) || out.some((o) => samePlace(o, image, tol))) continue;
    out.push(image);
  }
  return out;
}
