/**
 * What the tile tool of the view Parkettierung snaps to: the geometry of the
 * orbifold's motif (corners, crossings of its lines, circles) and its patch,
 * in every copy of the patch near the pointer, and the corners of tiles
 * already made. Corners are found exactly: they are the motif's own numbers,
 * moved by the motions of the group.
 *
 * Pure functions, no DOM.
 */
import { apply, type Point } from "../geometry/isometry";
import { boundingBox, dist, grow, segmentDistance } from "../geometry/polygon";
import { copies, sizeOf, type Patch } from "../groups/patch";
import type { Primitives } from "../analysis/primitives";

export interface Circle {
  center: Point;
  radius: number;
}

/** The motif's geometry in the patch (pattern coordinates): corners there, and the segments and circles they lie on. */
export interface MotifGeometry {
  corners: Point[];
  segments: [Point, Point][];
  circles: Circle[];
}

/** Whether q lies in the polygon or within `tol` of its border. */
function inPolygon(q: Point, polygon: readonly Point[], tol: number): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [a, b] = [polygon[i], polygon[j]];
    if (segmentDistance(q, a, b) <= tol) return true;
    if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function segmentCrossing([a, b]: [Point, Point], [c, d]: [Point, Point]): Point | null {
  const r = { x: b.x - a.x, y: b.y - a.y };
  const s = { x: d.x - c.x, y: d.y - c.y };
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-12 * Math.hypot(r.x, r.y) * Math.hypot(s.x, s.y)) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den;
  const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
  const e = 1e-9;
  return t >= -e && t <= 1 + e && u >= -e && u <= 1 + e ? { x: a.x + t * r.x, y: a.y + t * r.y } : null;
}

function segmentCircle([a, b]: [Point, Point], c: Circle): Point[] {
  const d = { x: b.x - a.x, y: b.y - a.y };
  const f = { x: a.x - c.center.x, y: a.y - c.center.y };
  const A = d.x * d.x + d.y * d.y;
  const B = 2 * (f.x * d.x + f.y * d.y);
  const C = f.x * f.x + f.y * f.y - c.radius * c.radius;
  const disc = B * B - 4 * A * C;
  if (disc < 0) return [];
  const root = Math.sqrt(disc);
  return [(-B - root) / (2 * A), (-B + root) / (2 * A)].filter((t) => t >= -1e-9 && t <= 1 + 1e-9).map((t) => ({ x: a.x + t * d.x, y: a.y + t * d.y }));
}

function circleCircle(p: Circle, q: Circle): Point[] {
  const d = dist(p.center, q.center);
  if (d < 1e-12 || d > p.radius + q.radius || d < Math.abs(p.radius - q.radius)) return [];
  const x = (d * d + p.radius * p.radius - q.radius * q.radius) / (2 * d);
  const h = Math.sqrt(Math.max(0, p.radius * p.radius - x * x));
  const u = { x: (q.center.x - p.center.x) / d, y: (q.center.y - p.center.y) / d };
  const m = { x: p.center.x + x * u.x, y: p.center.y + x * u.y };
  return [
    { x: m.x - h * u.y, y: m.y + h * u.x },
    { x: m.x + h * u.y, y: m.y - h * u.x },
  ];
}

/**
 * The geometry to snap to in the patch: its own corners and edges, and of the motif (`prims`, in pattern coordinates; null
 * for a raster motif) the corners in the patch, the crossings of its segments, lines and circles there, its segments, and its circles.
 */
export function motifGeometry(patch: Patch, prims: Primitives | null): MotifGeometry {
  const D = patch.polygon;
  const tol = 1e-6 * sizeOf(patch);
  const box = grow(boundingBox(D), tol);
  const edges = D.map((p, i): [Point, Point] => [p, D[(i + 1) % D.length]]);
  // Lines without end: their part across the patch's box.
  const span = Math.hypot(box.x1 - box.x0, box.y1 - box.y0);
  const lines = (prims?.lines ?? []).map(([a, b]): [Point, Point] => {
    const l = dist(a, b);
    const u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
    const t = (box.x0 + box.x1) / 2 - a.x;
    const s = u.x * t + u.y * ((box.y0 + box.y1) / 2 - a.y);
    const c = { x: a.x + s * u.x, y: a.y + s * u.y };
    return [{ x: c.x - span * u.x, y: c.y - span * u.y }, { x: c.x + span * u.x, y: c.y + span * u.y }];
  });
  const near = (s: [Point, Point]): boolean => {
    const b = boundingBox(s);
    return b.x1 >= box.x0 && b.x0 <= box.x1 && b.y1 >= box.y0 && b.y0 <= box.y1;
  };
  const segments = [...(prims?.edges ?? []), ...lines].filter(near);
  const circles = (prims?.circles ?? []).filter((c) => c.center.x + c.radius >= box.x0 && c.center.x - c.radius <= box.x1 && c.center.y + c.radius >= box.y0 && c.center.y - c.radius <= box.y1);
  const found: Point[] = [...D, ...(prims?.corners ?? [])];
  const all = [...edges, ...segments];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const x = segmentCrossing(all[i], all[j]);
      if (x) found.push(x);
    }
    for (const c of circles) found.push(...segmentCircle(all[i], c));
  }
  for (let i = 0; i < circles.length; i++) for (let j = i + 1; j < circles.length; j++) found.push(...circleCircle(circles[i], circles[j]));
  const corners: Point[] = [];
  for (const q of found) if (inPolygon(q, D, tol) && !corners.some((o) => dist(o, q) <= tol)) corners.push(q);
  return { corners, segments: [...edges, ...segments], circles };
}

/** The motions of the copies of the patch whose box comes within `radius` of `at`. */
function copiesNear(patch: Patch, at: Point, radius: number): ReturnType<typeof copies> {
  return copies(patch, { x0: at.x - radius, y0: at.y - radius, x1: at.x + radius, y1: at.y + radius }, 500);
}

/** The corner nearest to `at` within `radius`: of the motif in a copy near it, or one of `extra` (corners of tiles). null: none. */
export function cornerNear(geo: MotifGeometry, patch: Patch, at: Point, radius: number, extra: readonly Point[] = []): Point | null {
  let best: Point | null = null;
  let reach = radius;
  const take = (q: Point): void => {
    const d = dist(q, at);
    if (d <= reach) [best, reach] = [q, d];
  };
  extra.forEach(take);
  for (const g of copiesNear(patch, at, radius) ?? []) for (const q of geo.corners) take(apply(g, q));
  return best;
}

/**
 * The circle of the motif, in a copy, that passes within `radius` of `at` and through `through` (a corner of the tile
 * begun); null: none. Its center is that of the circle in this copy.
 */
export function circleNear(geo: MotifGeometry, patch: Patch, at: Point, radius: number, through: Point): Circle | null {
  if (!geo.circles.length) return null;
  const biggest = Math.max(...geo.circles.map((c) => c.radius));
  let best: Circle | null = null;
  let reach = radius;
  for (const g of copiesNear(patch, at, biggest + sizeOf(patch)) ?? []) {
    for (const c of geo.circles) {
      const center = apply(g, c.center);
      const d = Math.abs(dist(center, at) - c.radius);
      if (d > reach || Math.abs(dist(center, through) - c.radius) > 1e-6 * c.radius) continue;
      [best, reach] = [{ center, radius: c.radius }, d];
    }
  }
  return best;
}

/**
 * The corners on a circle (in pattern coordinates): of the motif in every copy the circle reaches, and of `extra` (corners
 * of tiles and band lines) – the only ones an arc on it can go to.
 */
export function cornersOnCircle(geo: MotifGeometry, patch: Patch, circle: Circle, extra: readonly Point[] = []): Point[] {
  const tol = 1e-6 * circle.radius;
  const on = (q: Point): boolean => Math.abs(dist(q, circle.center) - circle.radius) <= tol;
  const out: Point[] = extra.filter(on);
  const near = (q: Point): boolean => out.some((o) => dist(o, q) <= tol);
  for (const g of copiesNear(patch, circle.center, circle.radius + sizeOf(patch)) ?? []) {
    for (const c of geo.corners) {
      const q = apply(g, c);
      if (on(q) && !near(q)) out.push(q);
    }
  }
  return out;
}
