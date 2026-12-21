// Adding elements where the user points (internal; the public functions are in index.ts).
import type { Added, Construction, Frame, Id, Intersected, PointTarget, ShapeValues, Sketch, Step, Value, Values, Vec } from "./types";
import { evaluate, intersect } from "./evaluate";
import { nextId } from "./graph";
import { outline } from "./shapes";

const distance = (p: Vec, q: Vec): number => Math.hypot(p.x - q.x, p.y - q.y);

/** How far a line or circle passes from a location. */
function distanceToCurve(v: Value, at: Vec): number {
  if (v.kind === "circle") return Math.abs(distance(v.center, at) - v.radius);
  if (v.kind === "point") return distance(v, at);
  const d = { x: v.b.x - v.a.x, y: v.b.y - v.a.y };
  return Math.abs(d.x * (at.y - v.a.y) - d.y * (at.x - v.a.x)) / Math.hypot(d.x, d.y);
}

export function targetAt(construction: Construction, values: Values, at: Vec, radius: number): PointTarget {
  let best: PointTarget = { kind: "free", at: { x: at.x, y: at.y } };
  let reach = radius;
  // Clearly nearer only: among equals (several curves through one point) the earliest stays.
  const nearer = (p: Vec): boolean => {
    const d = distance(p, at);
    if (d > reach || (best.kind !== "free" && d > reach - 1e-6 * radius)) return false;
    reach = d;
    return true;
  };
  const curves: { id: Id; value: Value }[] = [];
  for (const { id } of construction.steps) {
    const value = values[id];
    if (!value) continue;
    if (value.kind !== "point") {
      if (distanceToCurve(value, at) <= radius) curves.push({ id, value });
    } else if (nearer(value)) best = { kind: "existing", id, at: { x: value.x, y: value.y } };
  }
  if (best.kind === "existing") return best;
  for (let j = 1; j < curves.length; j++) {
    for (let i = 0; i < j; i++) {
      const [p, q] = [curves[i], curves[j]];
      const lines = p.value.kind === "line" && q.value.kind === "line";
      for (const pick of lines ? ([0] as const) : ([0, 1] as const)) {
        const x = intersect(p.value, q.value, pick);
        if (x && nearer(x)) best = { kind: "intersection", of: [p.id, q.id], pick, at: { x: x.x, y: x.y } };
      }
    }
  }
  return best;
}

export function curveAt(construction: Construction, values: Values, at: Vec, radius: number, except: Id[]): Id | null {
  let best: Id | null = null;
  let reach = radius;
  for (const { id } of construction.steps) {
    const value = values[id];
    if (!value || value.kind === "point" || except.includes(id)) continue;
    const d = distanceToCurve(value, at);
    if (d <= reach) [best, reach] = [id, d];
  }
  return best;
}

export function elementsAt(construction: Construction, values: Values, at: Vec, radius: number): Id[] {
  const hits: { id: Id; curve: boolean; d: number }[] = [];
  for (const { id } of construction.steps) {
    const value = values[id];
    const d = value ? distanceToCurve(value, at) : Infinity;
    if (value && d <= radius) hits.push({ id, curve: value.kind !== "point", d });
  }
  return hits.sort((p, q) => Number(p.curve) - Number(q.curve) || p.d - q.d).map((h) => h.id);
}

export function elementsIn(values: Values, frame: Frame): Id[] {
  const inside = (p: Vec, r = 0): boolean => p.x - r >= frame.x && p.x + r <= frame.x + frame.w && p.y - r >= frame.y && p.y + r <= frame.y + frame.h;
  return Object.entries(values)
    .filter(([, v]) => v && (v.kind === "point" ? inside(v) : v.kind === "line" ? inside(v.a) && inside(v.b) : inside(v.center, v.radius)))
    .map(([id]) => id);
}

/** Relative distance below which an intersection is taken for a point that is there (coarser than EPS: at a tangent, rounding grows by its square root). */
const SAME = 1e-7;

export function withIntersections(sketch: Sketch, a: Id, b: Id): Intersected {
  const values = evaluate(sketch.construction, sketch.placement);
  const [p, q] = [values[a], values[b]];
  if (a === b || !p || !q || p.kind === "point" || q.kind === "point") return { sketch, ids: [] };
  const points = Object.entries(values).flatMap(([id, v]) => (v?.kind === "point" ? [{ id, x: v.x, y: v.y }] : []));
  const ids: Id[] = [];
  for (const pick of p.kind === "line" && q.kind === "line" ? ([0] as const) : ([0, 1] as const)) {
    const x = intersect(p, q, pick);
    if (!x) continue;
    const size = Math.max(...[p, q].map((v) => (v.kind === "circle" ? v.radius : distance(v.a, v.b))));
    let id = points.find((o) => distance(o, x) <= SAME * size)?.id;
    if (!id) {
      const made = withPoint(sketch, { kind: "intersection", of: [a, b], pick, at: x });
      sketch = made.sketch;
      id = made.id!;
      points.push({ id, x: x.x, y: x.y });
    }
    if (!ids.includes(id)) ids.push(id);
  }
  return { sketch, ids };
}

const add = (sketch: Sketch, step: Step): Added => ({
  sketch: { ...sketch, construction: { ...sketch.construction, steps: [...sketch.construction.steps, step] } },
  id: step.id,
});

/** Whether a step is this intersection, with its inputs in either order (two circles: the solutions change places then). */
function isIntersection(construction: Construction, s: Step, { of, pick }: { of: [Id, Id]; pick: 0 | 1 }): boolean {
  if (s.op !== "intersect") return false;
  if (s.of[0] === of[0] && s.of[1] === of[1]) return s.pick === pick;
  if (s.of[0] !== of[1] || s.of[1] !== of[0]) return false;
  const circles = construction.steps.filter((c) => c.op === "circle" && of.includes(c.id)).length === 2;
  return (s.pick === pick) !== circles;
}

export function withPoint(sketch: Sketch, target: PointTarget): Added {
  if (target.kind === "existing") return { sketch, id: target.id };
  const id = nextId(sketch.construction, "point");
  const same = target.kind === "intersection" && sketch.construction.steps.find((s) => isIntersection(sketch.construction, s, target));
  if (same) return { sketch, id: same.id };
  if (target.kind === "intersection") return add(sketch, { id, op: "intersect", of: [...target.of], pick: target.pick });
  return add({ ...sketch, placement: { ...sketch.placement, [id]: { x: target.at.x, y: target.at.y } } }, { id, op: "point" });
}

export function withLine(sketch: Sketch, a: Id, b: Id): Added {
  if (a === b) return { sketch, id: null };
  const same = sketch.construction.steps.find((s) => s.op === "line" && s.through.includes(a) && s.through.includes(b));
  if (same) return { sketch, id: same.id };
  return add(sketch, { id: nextId(sketch.construction, "line"), op: "line", through: [a, b] });
}

export function withCircle(sketch: Sketch, center: Id, through: Id): Added {
  if (center === through) return { sketch, id: null };
  const same = sketch.construction.steps.find((s) => s.op === "circle" && s.center === center && s.through === through);
  if (same) return { sketch, id: same.id };
  return add(sketch, { id: nextId(sketch.construction, "circle"), op: "circle", center, through });
}

export function frameAround(values: Values, margin: number, shapes: ShapeValues): Frame | null {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const include = (x: number, y: number, r: number): void => {
    x0 = Math.min(x0, x - r);
    y0 = Math.min(y0, y - r);
    x1 = Math.max(x1, x + r);
    y1 = Math.max(y1, y + r);
  };
  for (const v of Object.values(values)) {
    if (v?.kind === "point") include(v.x, v.y, 0);
    else if (v?.kind === "circle") include(v.center.x, v.center.y, v.radius);
  }
  for (const v of Object.values(shapes)) if (v) for (const p of outline(v)) include(p.x, p.y, 0);
  if (x0 > x1) return null;
  const m = margin * (Math.max(x1 - x0, y1 - y0) || 1);
  return { x: x0 - m, y: y0 - m, w: x1 - x0 + 2 * m, h: y1 - y0 + 2 * m };
}
