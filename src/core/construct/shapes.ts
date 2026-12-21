// Segments, arcs and tiles on a construction (internal; the public functions are in index.ts).
import type { Added, ArcEdge, Construction, Edge, EdgeValue, Frame, Id, Problem, Shapes, ShapeValue, ShapeValues, Sketch, Tile, Values, Vec } from "./types";
import { evaluate } from "./evaluate";
import { ID, kindOf, nextId } from "./graph";
import { withLine } from "./editing";
import { isTag } from "./style";

/** How far, relative to the size of the curve, a point may be off a line or circle to count as on it (rounding only). */
const ON = 1e-6;
const FULL = 2 * Math.PI;

const distance = (p: Vec, q: Vec): number => Math.hypot(p.x - q.x, p.y - q.y);
const angle = (c: Vec, p: Vec): number => Math.atan2(p.y - c.y, p.x - c.x);
/** An angle in [0, 2π). */
const positive = (a: number): number => ((a % FULL) + FULL) % FULL;

export const shapesOf = (construction: Construction): Shapes => construction.shapes ?? { edges: [], tiles: [] };

/** The construction with these edges and tiles; without the section if there are none. */
export function withShapes(construction: Construction, { edges, tiles }: Shapes): Construction {
  const { shapes: _, ...rest } = construction;
  return edges.length || tiles.length ? { ...rest, shapes: { edges, tiles } } : rest;
}

/** Without the edges and tiles in `gone`, and without those that have lost something they are made of. */
export function intactShapes(construction: Construction, gone: ReadonlySet<Id> = new Set()): Construction {
  if (!construction.shapes) return construction;
  const steps = new Set(construction.steps.map((s) => s.id));
  const edges = construction.shapes.edges.filter((e) => !gone.has(e.id) && [e.on, e.from, e.to].every((i) => steps.has(i)));
  const left = new Set(edges.map((e) => e.id));
  return withShapes(construction, { edges, tiles: construction.shapes.tiles.filter((t) => !gone.has(t.id) && t.boundary.every((i) => left.has(i))) });
}

/** The way around a closed chain of edges: for every edge, whether it is passed from its end to its beginning. null: not one closed chain. */
export function around(edges: Edge[]): boolean[] | null {
  if (edges.length < 2 || new Set(edges).size < edges.length) return null;
  for (const start of [edges[0].from, edges[0].to]) {
    let at = start;
    const passed = new Set<Id>();
    const reversed: boolean[] = [];
    for (const e of edges) {
      if ((e.from !== at && e.to !== at) || passed.has(at)) break;
      passed.add(at);
      reversed.push(e.from !== at);
      at = e.from === at ? e.to : e.from;
    }
    if (reversed.length === edges.length && at === start) return reversed;
  }
  return null;
}

export function shapeProblems(construction: Construction): Problem[] {
  const { edges, tiles } = shapesOf(construction);
  const kinds = new Map(construction.steps.map((s) => [s.id, kindOf(s)]));
  const used = new Set<Id>(kinds.keys());
  const byId = new Map(edges.map((e) => [e.id, e]));
  const problems: Problem[] = [];
  const check = (id: Id, tags: string[] | undefined, good: boolean): void => {
    if (!ID.test(id)) problems.push({ code: "bad-id", step: -1, input: id });
    if (used.has(id)) problems.push({ code: "duplicate-id", step: -1, input: id });
    if (tags?.some((t) => !isTag(t))) problems.push({ code: "bad-tag", step: -1, input: id });
    if (!good) problems.push({ code: "bad-shape", step: -1, input: id });
    used.add(id);
  };
  for (const e of edges) check(e.id, e.tags, kinds.get(e.on) === (e.op === "arc" ? "circle" : "line") && kinds.get(e.from) === "point" && kinds.get(e.to) === "point" && e.from !== e.to);
  for (const t of tiles) {
    const boundary = t.boundary.flatMap((i) => byId.get(i) ?? []);
    check(t.id, t.tags, boundary.length === t.boundary.length && around(boundary) !== null);
  }
  return problems;
}

function edgeValue(edge: Pick<Edge, "op" | "on" | "from" | "to">, values: Values): EdgeValue | null {
  const [on, a, b] = [values[edge.on], values[edge.from], values[edge.to]];
  if (!on || a?.kind !== "point" || b?.kind !== "point") return null;
  const [p, q]: Vec[] = [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
  if (edge.op === "segment") {
    if (on.kind !== "line") return null;
    const length = distance(on.a, on.b);
    const off = (v: Vec): number => Math.abs((on.b.x - on.a.x) * (v.y - on.a.y) - (on.b.y - on.a.y) * (v.x - on.a.x)) / length;
    const size = Math.max(length, distance(p, q), distance(on.a, p));
    return distance(p, q) > ON * size && Math.max(off(p), off(q)) <= ON * size ? { kind: "segment", a: p, b: q } : null;
  }
  if (on.kind !== "circle" || [p, q].some((v) => Math.abs(distance(v, on.center) - on.radius) > ON * on.radius) || distance(p, q) <= ON * on.radius) return null;
  const start = angle(on.center, p);
  return { kind: "arc", a: p, b: q, center: on.center, radius: on.radius, start, sweep: positive(angle(on.center, q) - start) };
}

export function evaluateShapes(construction: Construction, values: Values): ShapeValues {
  const { edges, tiles } = shapesOf(construction);
  const out: ShapeValues = {};
  const byId = new Map(edges.map((e) => [e.id, e]));
  for (const e of edges) out[e.id] = edgeValue(e, values);
  for (const t of tiles) {
    const reversed = around(t.boundary.flatMap((i) => byId.get(i) ?? []));
    const pieces = t.boundary.flatMap((i, k) => {
      const edge = out[i];
      return edge && edge.kind !== "tile" && reversed ? [{ edge, reversed: reversed[k] }] : [];
    });
    out[t.id] = pieces.length === t.boundary.length ? { kind: "tile", pieces } : null;
  }
  return out;
}

/** Points along an edge, from a to b: enough to stand for it. */
function along(v: EdgeValue): Vec[] {
  if (v.kind === "segment") return [v.a, v.b];
  const n = Math.max(2, Math.ceil(v.sweep / (Math.PI / 48) - 1e-6));
  const between = Array.from({ length: n - 1 }, (_, i) => {
    const t = v.start + (v.sweep * (i + 1)) / n;
    return { x: v.center.x + v.radius * Math.cos(t), y: v.center.y + v.radius * Math.sin(t) };
  });
  return [v.a, ...between, v.b];
}

export function outline(v: ShapeValue): Vec[] {
  if (v.kind !== "tile") return along(v);
  // Every corner once: the last point of an edge is the first of the next.
  return v.pieces.flatMap(({ edge, reversed }) => (reversed ? along(edge).reverse() : along(edge)).slice(0, -1));
}

function distanceToEdge(v: EdgeValue, at: Vec): number {
  if (v.kind === "segment") {
    const d = { x: v.b.x - v.a.x, y: v.b.y - v.a.y };
    const t = Math.max(0, Math.min(1, ((at.x - v.a.x) * d.x + (at.y - v.a.y) * d.y) / (d.x * d.x + d.y * d.y)));
    return distance(at, { x: v.a.x + t * d.x, y: v.a.y + t * d.y });
  }
  if (positive(angle(v.center, at) - v.start) <= v.sweep) return Math.abs(distance(at, v.center) - v.radius);
  return Math.min(distance(at, v.a), distance(at, v.b));
}

function contains(polygon: Vec[], at: Vec): boolean {
  let inside = false;
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length];
    if (p.y > at.y !== q.y > at.y && at.x < p.x + ((at.y - p.y) / (q.y - p.y)) * (q.x - p.x)) inside = !inside;
  });
  return inside;
}

export function shapesAt(shapes: ShapeValues, at: Vec, radius: number): { edges: Id[]; tiles: Id[] } {
  const near: { id: Id; d: number }[] = [];
  const tiles: Id[] = [];
  for (const [id, v] of Object.entries(shapes)) {
    if (!v) continue;
    if (v.kind === "tile") {
      if (contains(outline(v), at)) tiles.unshift(id); // later ones lie on top
    } else {
      const d = distanceToEdge(v, at);
      if (d <= radius) near.push({ id, d });
    }
  }
  return { edges: near.sort((p, q) => p.d - q.d).map((n) => n.id), tiles };
}

export function shapesIn(shapes: ShapeValues, f: Frame): Id[] {
  const inside = (p: Vec): boolean => p.x >= f.x && p.x <= f.x + f.w && p.y >= f.y && p.y <= f.y + f.h;
  return Object.entries(shapes).flatMap(([id, v]) => (v && outline(v).every(inside) ? [id] : []));
}

export function pathData(v: ShapeValue): string {
  const to = (edge: EdgeValue, reversed: boolean): string => {
    const end = reversed ? edge.a : edge.b;
    return edge.kind === "segment" ? `L${end.x} ${end.y}` : `A${edge.radius} ${edge.radius} 0 ${edge.sweep > Math.PI ? 1 : 0} ${reversed ? 0 : 1} ${end.x} ${end.y}`;
  };
  if (v.kind !== "tile") return `M${v.a.x} ${v.a.y}${to(v, false)}`;
  const first = v.pieces[0];
  const start = first.reversed ? first.edge.b : first.edge.a;
  return `M${start.x} ${start.y}${v.pieces.map((p) => to(p.edge, p.reversed)).join("")}Z`;
}

const addEdge = (sketch: Sketch, edge: Edge): Added => {
  const { edges, tiles } = shapesOf(sketch.construction);
  return { sketch: { ...sketch, construction: withShapes(sketch.construction, { edges: [...edges, edge], tiles }) }, id: edge.id };
};

export function withSegmentOn(sketch: Sketch, on: Id, from: Id, to: Id): Added {
  if (from === to) return { sketch, id: null };
  const same = shapesOf(sketch.construction).edges.find((e) => e.op === "segment" && [e.from, e.to].includes(from) && [e.from, e.to].includes(to));
  return same ? { sketch, id: same.id } : addEdge(sketch, { id: nextId(sketch.construction, "segment"), op: "segment", on, from, to });
}

export function withSegment(sketch: Sketch, from: Id, to: Id): Added {
  if (from === to) return { sketch, id: null };
  const { construction, placement } = sketch;
  const through = construction.steps.find((s) => s.op === "line" && s.through.includes(from) && s.through.includes(to));
  if (through) return withSegmentOn(sketch, through.id, from, to);
  const values = evaluate(construction, placement);
  const on = construction.steps.find((s) => s.op === "line" && edgeValue({ op: "segment", on: s.id, from, to }, values));
  if (on) return withSegmentOn(sketch, on.id, from, to);
  const line = withLine(sketch, from, to);
  return withSegmentOn(line.sketch, line.id!, from, to);
}

export function circlesThrough(sketch: Sketch, point: Id): Id[] {
  const values = evaluate(sketch.construction, sketch.placement);
  const p = values[point];
  if (p?.kind !== "point") return [];
  return Object.entries(values).flatMap(([id, v]) => (v?.kind === "circle" && Math.abs(distance(p, v.center) - v.radius) <= ON * v.radius ? [id] : []));
}

export function arcNear(sketch: Sketch, from: Id, to: Id, at: Vec, circle?: Id): Pick<ArcEdge, "on" | "from" | "to"> | null {
  const values = evaluate(sketch.construction, sketch.placement);
  let best: Pick<ArcEdge, "on" | "from" | "to"> | null = null;
  let reach = Infinity;
  for (const { id: on, op } of sketch.construction.steps) {
    if (op !== "circle" || (circle !== undefined && on !== circle)) continue;
    for (const arc of [{ on, from, to }, { on, from: to, to: from }]) {
      const v = edgeValue({ op: "arc", ...arc }, values);
      const d = v ? distanceToEdge(v, at) : Infinity;
      if (d < reach) [best, reach] = [arc, d];
    }
  }
  return best;
}

export function withArc(sketch: Sketch, on: Id, from: Id, to: Id): Added {
  if (from === to) return { sketch, id: null };
  const same = shapesOf(sketch.construction).edges.find((e) => e.op === "arc" && e.on === on && e.from === from && e.to === to);
  return same ? { sketch, id: same.id } : addEdge(sketch, { id: nextId(sketch.construction, "arc"), op: "arc", on, from, to });
}

export function withTile(sketch: Sketch, boundary: Id[]): Added {
  const { edges, tiles } = shapesOf(sketch.construction);
  const chain = boundary.flatMap((i) => edges.find((e) => e.id === i) ?? []);
  if (chain.length !== boundary.length || !around(chain)) return { sketch, id: null };
  const same = tiles.find((t) => t.boundary.length === boundary.length && boundary.every((i) => t.boundary.includes(i)));
  if (same) return { sketch, id: same.id };
  const tile: Tile = { id: nextId(sketch.construction, "tile"), boundary: [...boundary] };
  return { sketch: { ...sketch, construction: withShapes(sketch.construction, { edges, tiles: [...tiles, tile] }) }, id: tile.id };
}

