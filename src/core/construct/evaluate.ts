// Coordinates of all elements (internal; the public functions are in index.ts).
import type { CircleValue, Construction, IntersectStep, LineValue, Placement, PointValue, Value, Values, Vec } from "./types";

/** Relative tolerance below which lines are parallel, points equal, and circles touch. */
const EPS = 1e-12;

const sub = (p: Vec, q: Vec): Vec => ({ x: p.x - q.x, y: p.y - q.y });
const cross = (u: Vec, v: Vec): number => u.x * v.y - u.y * v.x;
const dot = (u: Vec, v: Vec): number => u.x * v.x + u.y * v.y;
const length = (u: Vec): number => Math.hypot(u.x, u.y);
/** The size of coordinates involved, for relative tolerances. */
const scaleOf = (...ps: Vec[]): number => Math.max(...ps.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y))), Number.MIN_VALUE);
const same = (p: Vec, q: Vec): boolean => length(sub(p, q)) <= EPS * scaleOf(p, q);
const at = (p: Vec, u: Vec, t: number): PointValue => ({ kind: "point", x: p.x + t * u.x, y: p.y + t * u.y });

export function evaluate(construction: Construction, placement: Placement): Values {
  const values: Values = {};
  const point = (id: string): PointValue | null => {
    const v = values[id];
    return v?.kind === "point" ? v : null;
  };
  for (const step of construction.steps) {
    let value: Value | null = null;
    if (step.op === "point") {
      const p = Object.hasOwn(placement, step.id) ? placement[step.id] : null;
      if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) value = { kind: "point", x: p.x, y: p.y };
    } else if (step.op === "line") {
      const a = point(step.through[0]);
      const b = point(step.through[1]);
      if (a && b && !same(a, b)) value = { kind: "line", a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } };
    } else if (step.op === "circle") {
      const c = point(step.center);
      const p = point(step.through);
      if (c && p && !same(c, p)) value = { kind: "circle", center: { x: c.x, y: c.y }, radius: length(sub(p, c)) };
    } else {
      value = intersect(step, values[step.of[0]] ?? null, values[step.of[1]] ?? null);
    }
    values[step.id] = value;
  }
  return values;
}

function intersect(step: IntersectStep, p: Value | null, q: Value | null): PointValue | null {
  if (!p || !q) return null;
  if (p.kind === "line" && q.kind === "line") return lineLine(p, q);
  if (p.kind === "line" && q.kind === "circle") return lineCircle(p, q, step.pick);
  if (p.kind === "circle" && q.kind === "line") return lineCircle(q, p, step.pick);
  if (p.kind === "circle" && q.kind === "circle") return circleCircle(p, q, step.pick);
  return null;
}

function lineLine(p: LineValue, q: LineValue): PointValue | null {
  const u = sub(p.b, p.a);
  const v = sub(q.b, q.a);
  const d = cross(u, v);
  if (Math.abs(d) <= EPS * length(u) * length(v)) return null;
  return at(p.a, u, cross(sub(q.a, p.a), v) / d);
}

/** Half the chord from squared radius minus squared distance: 0 where they touch, null where they miss. */
function halfChord(h2: number, r: number): number | null {
  if (h2 < -EPS * r * r) return null;
  return Math.sqrt(Math.max(0, h2));
}

function lineCircle(l: LineValue, c: CircleValue, pick: 0 | 1): PointValue | null {
  const along = sub(l.b, l.a);
  const n = length(along);
  const u = { x: along.x / n, y: along.y / n };
  const foot = dot(sub(c.center, l.a), u);
  const distance = cross(u, sub(c.center, l.a));
  const h = halfChord((c.radius - distance) * (c.radius + distance), c.radius);
  if (h === null) return null;
  return at(l.a, u, pick === 0 ? foot - h : foot + h);
}

function circleCircle(p: CircleValue, q: CircleValue, pick: 0 | 1): PointValue | null {
  const between = sub(q.center, p.center);
  const d = length(between);
  if (d <= EPS * Math.max(p.radius, q.radius)) return null;
  const u = { x: between.x / d, y: between.y / d };
  const x = (d * d + (p.radius - q.radius) * (p.radius + q.radius)) / (2 * d);
  const h = halfChord((p.radius - x) * (p.radius + x), p.radius);
  if (h === null) return null;
  const foot = at(p.center, u, x);
  // (−u.y, u.x) is the side with positive cross product.
  return at(foot, { x: -u.y, y: u.x }, pick === 0 ? h : -h);
}
