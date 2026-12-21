// Tiles on a construction, and the segments and arcs that bound them (internal; the public functions are in index.ts).
import type { Added, ArcEdge, Construction, Edge, EdgeValue, Frame, Id, Problem, SegmentEdge, Sketch, Tile, TileValue, TileValues, Values, Vec } from "./types";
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

export const tilesOf = (construction: Construction): Tile[] => construction.tiles ?? [];

/** The construction with these tiles; without the section if there are none. */
export function withTiles(construction: Construction, tiles: Tile[]): Construction {
  const { tiles: _, ...rest } = construction;
  return tiles.length ? { ...rest, tiles } : rest;
}

/** What an edge is made of. */
export const partsOf = (e: Edge): Id[] => [e.on, e.from, e.to];

/** Whether two edges are the same piece; segments have no direction. */
export function sameEdge(p: Edge, q: Edge): boolean {
  if (p.op !== q.op) return false;
  return (p.on === q.on && p.from === q.from && p.to === q.to) || (p.op === "segment" && [p.from, p.to].includes(q.from) && [p.from, p.to].includes(q.to));
}

export const sameTile = (p: Tile["boundary"], q: Tile["boundary"]): boolean => p.length === q.length && p.every((e) => q.some((o) => sameEdge(e, o)));

/** Without the tiles in `gone`, and without those that have lost something they are made of. */
export function intactTiles(construction: Construction, gone: ReadonlySet<Id> = new Set()): Construction {
  const steps = new Set(construction.steps.map((s) => s.id));
  return withTiles(construction, tilesOf(construction).filter((t) => !gone.has(t.id) && t.boundary.every((e) => partsOf(e).every((i) => steps.has(i)))));
}

/** The way around a closed chain of edges: for every edge, whether it is passed from its end to its beginning. null: not one closed chain. */
export function around(edges: Edge[]): boolean[] | null {
  if (edges.length < 2 || edges.some((e, i) => edges.findIndex((o) => sameEdge(e, o)) < i)) return null;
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

export function tileProblems(construction: Construction): Problem[] {
  const kinds = new Map(construction.steps.map((s) => [s.id, kindOf(s)]));
  const used = new Set<Id>(kinds.keys());
  const problems: Problem[] = [];
  const good = (e: Edge): boolean => kinds.get(e.on) === (e.op === "arc" ? "circle" : "line") && kinds.get(e.from) === "point" && kinds.get(e.to) === "point" && e.from !== e.to;
  for (const { id, tags, boundary } of tilesOf(construction)) {
    if (!ID.test(id)) problems.push({ code: "bad-id", step: -1, input: id });
    if (used.has(id)) problems.push({ code: "duplicate-id", step: -1, input: id });
    if (tags?.some((t) => !isTag(t))) problems.push({ code: "bad-tag", step: -1, input: id });
    if (!boundary.every(good) || !around(boundary)) problems.push({ code: "bad-tile", step: -1, input: id });
    used.add(id);
  }
  return problems;
}

export function evaluateEdge(edge: Edge, values: Values): EdgeValue | null {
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

export function evaluateTiles(construction: Construction, values: Values): TileValues {
  const out: TileValues = {};
  for (const { id, boundary } of tilesOf(construction)) {
    const reversed = around(boundary);
    const pieces = boundary.flatMap((e, k) => {
      const edge = evaluateEdge(e, values);
      return edge && reversed ? [{ edge, reversed: reversed[k] }] : [];
    });
    out[id] = pieces.length === boundary.length ? { kind: "tile", pieces } : null;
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

export function outline(v: EdgeValue | TileValue): Vec[] {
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

export function tilesAt(tiles: TileValues, at: Vec): Id[] {
  // Later ones lie on top.
  return Object.entries(tiles).flatMap(([id, v]) => (v && contains(outline(v), at) ? [id] : [])).reverse();
}

export function edgeNear(construction: Construction, tiles: TileValues, at: Vec, radius: number): Edge | null {
  let best: Edge | null = null;
  let reach = radius;
  for (const { id, boundary } of tilesOf(construction)) {
    tiles[id]?.pieces.forEach(({ edge }, k) => {
      const d = distanceToEdge(edge, at);
      if (d <= reach) [best, reach] = [boundary[k], d];
    });
  }
  return best;
}

export function tilesIn(tiles: TileValues, f: Frame): Id[] {
  const inside = (p: Vec): boolean => p.x >= f.x && p.x <= f.x + f.w && p.y >= f.y && p.y <= f.y + f.h;
  return Object.entries(tiles).flatMap(([id, v]) => (v && outline(v).every(inside) ? [id] : []));
}

export function pathData(v: EdgeValue | TileValue): string {
  const to = (edge: EdgeValue, reversed: boolean): string => {
    const end = reversed ? edge.a : edge.b;
    return edge.kind === "segment" ? `L${end.x} ${end.y}` : `A${edge.radius} ${edge.radius} 0 ${edge.sweep > Math.PI ? 1 : 0} ${reversed ? 0 : 1} ${end.x} ${end.y}`;
  };
  if (v.kind !== "tile") return `M${v.a.x} ${v.a.y}${to(v, false)}`;
  const first = v.pieces[0];
  const start = first.reversed ? first.edge.b : first.edge.a;
  return `M${start.x} ${start.y}${v.pieces.map((p) => to(p.edge, p.reversed)).join("")}Z`;
}

export function segmentBetween(sketch: Sketch, from: Id, to: Id): { sketch: Sketch; edge: SegmentEdge | null } {
  if (from === to) return { sketch, edge: null };
  const { construction, placement } = sketch;
  const through = construction.steps.find((s) => s.op === "line" && s.through.includes(from) && s.through.includes(to));
  const edge = (on: Id): SegmentEdge => ({ op: "segment", on, from, to });
  if (through) return { sketch, edge: edge(through.id) };
  const values = evaluate(construction, placement);
  const on = construction.steps.find((s) => s.op === "line" && evaluateEdge(edge(s.id), values));
  if (on) return { sketch, edge: edge(on.id) };
  const line = withLine(sketch, from, to);
  return { sketch: line.sketch, edge: edge(line.id!) };
}

export function circlesThrough(sketch: Sketch, point: Id): Id[] {
  const values = evaluate(sketch.construction, sketch.placement);
  const p = values[point];
  if (p?.kind !== "point") return [];
  return Object.entries(values).flatMap(([id, v]) => (v?.kind === "circle" && Math.abs(distance(p, v.center) - v.radius) <= ON * v.radius ? [id] : []));
}

export function arcNear(sketch: Sketch, circle: Id, from: Id, to: Id, at: Vec): ArcEdge | null {
  const values = evaluate(sketch.construction, sketch.placement);
  const arcs = [{ op: "arc" as const, on: circle, from, to }, { op: "arc" as const, on: circle, from: to, to: from }];
  const [p, q] = arcs.map((arc) => {
    const v = evaluateEdge(arc, values);
    return v ? distanceToEdge(v, at) : Infinity;
  });
  return p === Infinity ? null : arcs[q < p ? 1 : 0];
}

export function withTile(sketch: Sketch, boundary: Edge[]): Added {
  const { construction } = sketch;
  const tiles = tilesOf(construction);
  const same = tiles.find((t) => sameTile(t.boundary, boundary));
  if (same) return { sketch, id: same.id };
  const id = nextId(construction, "tile");
  const made = withTiles(construction, [...tiles, { id, boundary: boundary.map((e) => ({ ...e })) }]);
  return tileProblems(made).some((p) => p.input === id) ? { sketch, id: null } : { sketch: { ...sketch, construction: made }, id };
}
