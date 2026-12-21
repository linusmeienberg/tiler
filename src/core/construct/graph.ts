// The construction as a graph: checks, dependencies, names (internal; the public functions are in index.ts).
import type { Construction, Edge, Id, Kind, ParseResult, Placement, Problem, ShapeKind, Shapes, Step, Tile, Vec } from "./types";
import { intactShapes, shapeProblems, shapesOf, withShapes } from "./shapes";
import { isTag } from "./style";

export const ID = /^[A-Za-z_][A-Za-z0-9_-]*$/;

export function kindOf(step: Step): Kind {
  return step.op === "line" ? "line" : step.op === "circle" ? "circle" : "point";
}

export function inputsOf(step: Step): Id[] {
  switch (step.op) {
    case "point":
      return [];
    case "line":
      return [...step.through];
    case "circle":
      return [step.center, step.through];
    case "intersect":
      return [...step.of];
  }
}

export function orders(construction: Construction): Record<Id, number> {
  const out: Record<Id, number> = {};
  for (const step of construction.steps) out[step.id] = Math.max(-1, ...inputsOf(step).map((i) => out[i] ?? -1)) + 1;
  return out;
}

export function freePoints(construction: Construction): Id[] {
  return construction.steps.filter((s) => s.op === "point").map((s) => s.id);
}

export function validate(construction: Construction): Problem[] {
  const problems: Problem[] = [];
  const kinds = new Map<Id, Kind>();
  construction.steps.forEach((step, i) => {
    if (!ID.test(step.id)) problems.push({ code: "bad-id", step: i });
    if (step.tags?.some((t) => !isTag(t))) problems.push({ code: "bad-tag", step: i });
    if (kinds.has(step.id)) problems.push({ code: "duplicate-id", step: i });
    for (const input of inputsOf(step)) {
      const kind = kinds.get(input);
      if (!kind) problems.push({ code: "unknown-input", step: i, input });
      else if ((step.op === "intersect") === (kind === "point")) problems.push({ code: "wrong-kind", step: i, input });
    }
    kinds.set(step.id, kindOf(step));
  });
  return [...problems, ...shapeProblems(construction)];
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isPair = (x: unknown): x is [string, string] => Array.isArray(x) && x.length === 2 && x.every((v) => typeof v === "string");

/** A step, edge or tile with exactly the fields of its type, or null. */
function readTagged<T extends Step | Edge | Tile>(s: unknown, read: (s: unknown) => T | null): T | null {
  const step = read(s);
  const tags = (s as { tags?: unknown } | null)?.tags;
  if (!step || tags === undefined) return step;
  if (!Array.isArray(tags) || !tags.every((t) => typeof t === "string")) return null;
  return tags.length ? { ...step, tags: [...new Set<string>(tags)] } : step;
}

function readEdge(e: unknown): Edge | null {
  if (!isObject(e) || (e.op !== "segment" && e.op !== "arc")) return null;
  const { id, on, from, to } = e;
  return typeof id === "string" && typeof on === "string" && typeof from === "string" && typeof to === "string" ? { id, op: e.op, on, from, to } : null;
}

function readTile(t: unknown): Tile | null {
  if (!isObject(t) || typeof t.id !== "string" || !Array.isArray(t.boundary) || !t.boundary.every((i) => typeof i === "string")) return null;
  return { id: t.id, boundary: [...t.boundary] };
}

/** The section of edges and tiles (it may be missing), or null if anything in it is malformed. */
function readShapes(data: unknown): Shapes | null {
  if (data === undefined) return { edges: [], tiles: [] };
  if (!isObject(data) || !Array.isArray(data.edges) || !Array.isArray(data.tiles)) return null;
  const edges = data.edges.flatMap((e) => readTagged(e, readEdge) ?? []);
  const tiles = data.tiles.flatMap((t) => readTagged(t, readTile) ?? []);
  return edges.length === data.edges.length && tiles.length === data.tiles.length ? { edges, tiles } : null;
}

function readStep(s: unknown): Step | null {
  if (!isObject(s) || typeof s.id !== "string") return null;
  const id = s.id;
  if (s.op === "point") return { id, op: "point" };
  if (s.op === "line" && isPair(s.through)) return { id, op: "line", through: [...s.through] };
  if (s.op === "circle" && typeof s.center === "string" && typeof s.through === "string") return { id, op: "circle", center: s.center, through: s.through };
  if (s.op === "intersect" && isPair(s.of) && (s.pick === 0 || s.pick === 1)) return { id, op: "intersect", of: [...s.of], pick: s.pick };
  return null;
}

export function parse(data: unknown): ParseResult {
  if (!isObject(data) || data.format !== "tiler-construction" || data.version !== 1 || !Array.isArray(data.steps)) {
    return { ok: false, problems: [{ code: "not-a-construction", step: -1 }] };
  }
  const steps: Step[] = [];
  const bad: Problem[] = [];
  data.steps.forEach((s, i) => {
    const step = readTagged(s, readStep);
    if (step) steps.push(step);
    else bad.push({ code: "bad-step", step: i });
  });
  if (bad.length) return { ok: false, problems: bad };
  const shapes = readShapes(data.shapes);
  if (!shapes) return { ok: false, problems: [{ code: "bad-shape", step: -1 }] };
  const construction = withShapes({ format: "tiler-construction", version: 1, steps }, shapes);
  const problems = validate(construction);
  return problems.length ? { ok: false, problems } : { ok: true, construction };
}

export function withDependents(construction: Construction, ids: Id[]): Id[] {
  const hit = new Set(ids);
  const out: Id[] = [];
  for (const step of construction.steps) {
    if (hit.has(step.id) || inputsOf(step).some((i) => hit.has(i))) {
      hit.add(step.id);
      out.push(step.id);
    }
  }
  const { edges, tiles } = shapesOf(construction);
  for (const [id, inputs] of [...edges.map((e) => [e.id, [e.on, e.from, e.to]] as const), ...tiles.map((t) => [t.id, t.boundary] as const)]) {
    if (!hit.has(id) && !inputs.some((i) => hit.has(i))) continue;
    hit.add(id);
    out.push(id);
  }
  return out;
}

export function remove(construction: Construction, ids: Id[]): Construction {
  const gone = new Set(withDependents(construction, ids));
  return intactShapes({ ...construction, steps: construction.steps.filter((s) => !gone.has(s.id)) }, gone);
}

export function nextId(construction: Construction, kind: Kind | ShapeKind): Id {
  const { edges, tiles } = shapesOf(construction);
  const used = new Set([...construction.steps, ...edges, ...tiles].map((s) => s.id));
  const letters = { point: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", line: "ghijklmnopqrstuvwxyz", circle: "k", segment: "s", arc: "b", tile: "T" }[kind];
  for (let n = letters.length === 1 ? 1 : 0; ; n++) {
    for (const letter of letters) {
      const id = n === 0 ? letter : letter + n;
      if (!used.has(id)) return id;
    }
  }
}

export function placementFrom(construction: Construction, locations: Record<Id, Vec>): { placement: Placement; missing: Id[] } {
  const placement: Placement = {};
  const missing: Id[] = [];
  for (const id of freePoints(construction)) {
    const p = Object.hasOwn(locations, id) ? locations[id] : null;
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) placement[id] = { x: p.x, y: p.y };
    else missing.push(id);
  }
  return { placement, missing };
}
