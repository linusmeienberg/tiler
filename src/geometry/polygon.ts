/**
 * Polygons in the plane: area, centroid, orientation, clipping, containment,
 * distances. No knowledge of patterns or groups.
 */
import type { Point } from "../isometry";

export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
export const scale = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y;
export const cross = (a: Point, b: Point): number => a.x * b.y - a.y * b.x;
export const norm = (a: Point): number => Math.hypot(a.x, a.y);
export const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
export const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Positive for counter-clockwise order (x to the right, y up). */
export function signedArea(polygon: readonly Point[]): number {
  let s = 0;
  for (let i = 0; i < polygon.length; i++) s += cross(polygon[i], polygon[(i + 1) % polygon.length]);
  return s / 2;
}

export function area(polygon: readonly Point[]): number {
  return Math.abs(signedArea(polygon));
}

/** Centroid of the polygon's area (its first vertex if degenerate). */
export function centroid(polygon: readonly Point[]): Point {
  const a = signedArea(polygon);
  if (Math.abs(a) < 1e-12) return polygon[0];
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i];
    const q = polygon[(i + 1) % polygon.length];
    const c = cross(p, q);
    cx += (p.x + q.x) * c;
    cy += (p.y + q.y) * c;
  }
  return { x: cx / (6 * a), y: cy / (6 * a) };
}

/** Largest distance of a vertex from `c`. */
export function reach(polygon: readonly Point[], c: Point): number {
  return Math.max(...polygon.map((v) => dist(v, c)));
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function boundingBox(points: readonly Point[]): Box {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

export function boxesMeet(a: Box, b: Box): boolean {
  return a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;
}

export function grow(b: Box, by: number): Box {
  return { x0: b.x0 - by, y0: b.y0 - by, x1: b.x1 + by, y1: b.y1 + by };
}

/** Keep the part of a convex polygon where (v − on)·normal ≤ 0. */
export function clipByHalfPlane(polygon: readonly Point[], on: Point, normal: Point): Point[] {
  const side = (v: Point) => (v.x - on.x) * normal.x + (v.y - on.y) * normal.y;
  const out: Point[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const cur = polygon[i];
    const next = polygon[(i + 1) % polygon.length];
    const sc = side(cur);
    const sn = side(next);
    if (sc <= 0) out.push(cur);
    if (sc <= 0 !== sn <= 0) {
      const t = sc / (sc - sn);
      out.push({ x: cur.x + t * (next.x - cur.x), y: cur.y + t * (next.y - cur.y) });
    }
  }
  return out;
}

/** The part of a polygon inside the box (Sutherland–Hodgman; exact for convex polygons). */
export function clipToBox(polygon: readonly Point[], b: Box): Point[] {
  let p = clipByHalfPlane(polygon, { x: b.x0, y: 0 }, { x: -1, y: 0 });
  p = clipByHalfPlane(p, { x: b.x1, y: 0 }, { x: 1, y: 0 });
  p = clipByHalfPlane(p, { x: 0, y: b.y0 }, { x: 0, y: -1 });
  return clipByHalfPlane(p, { x: 0, y: b.y1 }, { x: 0, y: 1 });
}

/** Inside or within `tol` of a convex polygon (either orientation); negative tol: strictly inside. */
export function insideConvex(q: Point, polygon: readonly Point[], tol: number): boolean {
  const s = signedArea(polygon) > 0 ? 1 : -1;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const len = dist(a, b);
    if (len < 1e-12) continue;
    if ((s * cross(sub(b, a), sub(q, a))) / len < -tol) return false;
  }
  return true;
}

export function segmentDistance(q: Point, a: Point, b: Point): number {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, dot(sub(q, a), ab) / l2));
  return dist(q, { x: a.x + t * ab.x, y: a.y + t * ab.y });
}

/** Interior angle at polygon[i] of a counter-clockwise polygon, in (0, 2π). */
export function interiorAngle(polygon: readonly Point[], i: number): number {
  const n = polygon.length;
  const prev = polygon[(i + n - 1) % n];
  const v = polygon[i];
  const next = polygon[(i + 1) % n];
  const a = Math.atan2(prev.y - v.y, prev.x - v.x);
  const b = Math.atan2(next.y - v.y, next.x - v.x);
  let angle = a - b;
  while (angle <= 0) angle += 2 * Math.PI;
  while (angle > 2 * Math.PI) angle -= 2 * Math.PI;
  return angle;
}
