// Taking elements out of a construction and connecting free points to it (internal; the public functions are in index.ts).
import type { Construction, Edge, Edited, Id, PointTarget, Sketch, Step } from "./types";
import { evaluate } from "./evaluate";
import { inputsOf, kindOf, remove, validate, withDependents } from "./graph";
import { intactShapes, shapesOf, withShapes } from "./shapes";

/** The sketch with this construction, and with the locations of its free points and the looks of its tiles only. */
function sketchOf(sketch: Sketch, construction: Construction): Sketch {
  const placement: Sketch["placement"] = {};
  for (const s of construction.steps) if (s.op === "point" && Object.hasOwn(sketch.placement, s.id)) placement[s.id] = sketch.placement[s.id];
  const out: Sketch = { ...sketch, construction, placement };
  if (sketch.tileStyles) {
    const tiles = new Set(shapesOf(construction).tiles.map((t) => t.id));
    out.tileStyles = Object.fromEntries(Object.entries(sketch.tileStyles).filter(([id]) => tiles.has(id)));
  }
  return out;
}

/** The tags of a step, for another step in its place. */
const tagged = (step: Step): Pick<Step, "tags"> => (step.tags ? { tags: step.tags } : {});

export function prune(sketch: Sketch, ids: Id[]): Edited {
  if (!withDependents(sketch.construction, ids).length) return { sketch, done: false };
  return { sketch: sketchOf(sketch, remove(sketch.construction, ids)), done: true };
}

export function detach(sketch: Sketch, ids: Id[]): Edited {
  const { construction, placement } = sketch;
  const taken = construction.steps.filter((s) => s.op !== "point" && ids.includes(s.id)).map((s) => s.id);
  if (!taken.length) return { sketch, done: false };
  const freed = construction.steps.filter((s) => s.op === "intersect" && [s.id, ...s.of].some((i) => taken.includes(i))).map((s) => s.id);
  const values = evaluate(construction, placement);
  const located = { ...placement };
  for (const f of freed) {
    const v = values[f];
    if (v?.kind !== "point") return { sketch, done: false };
    located[f] = { x: v.x, y: v.y };
  }
  const steps = construction.steps.filter((s) => !taken.includes(s.id) || freed.includes(s.id)).map((s): Step => (freed.includes(s.id) ? { id: s.id, op: "point", ...tagged(s) } : s));
  return { sketch: sketchOf({ ...sketch, placement: located }, intactShapes({ ...construction, steps })), done: true };
}

/** The steps in an order where inputs come first, otherwise as they were. */
function inOrder(steps: Step[]): Step[] {
  const out: Step[] = [];
  const there = new Set<Id>();
  let waiting = steps;
  while (waiting.length) {
    const later: Step[] = [];
    for (const s of waiting) {
      if (inputsOf(s).every((i) => there.has(i))) {
        out.push(s);
        there.add(s.id);
      } else later.push(s);
    }
    if (later.length === waiting.length) return steps; // a circle; excluded by the caller
    waiting = later;
  }
  return out;
}

/**
 * Put `by` in the place of the point `id`, and one element in the place of
 * several that have become the same. null: a step would use one input twice, or a tile would no longer be bounded.
 */
function substitute(construction: Construction, id: Id, by: Id): Construction | null {
  const { steps } = construction;
  const kinds = new Map(steps.map((s) => [s.id, kindOf(s)]));
  /** What stands for a dropped element; `reversed`: a line of the opposite direction. */
  const instead = new Map<Id, { id: Id; reversed: boolean }>([[id, { id: by, reversed: false }]]);
  const now = (i: Id): Id => instead.get(i)?.id ?? i;
  const known = new Map<string, { id: Id; first: Id }>();
  const out: Step[] = [];
  for (const old of inOrder(steps.filter((s) => s.id !== id).map((s) => renamed(s, (i) => (i === id ? by : i))))) {
    let step = renamed(old, now);
    const [a, b] = inputsOf(step);
    if (step.op !== "point" && a === b) return null;
    if (step.op === "intersect") {
      // The two solutions on a line change places with its direction.
      const turned = step.of.some((_, k) => instead.get(inputsOf(old)[k])?.reversed) && step.of.some((i) => kinds.get(i) === "circle");
      if (turned) step = { ...step, pick: step.pick === 0 ? 1 : 0 };
    }
    let key = "";
    if (step.op === "line") key = `line ${[a, b].sort().join(" ")}`;
    else if (step.op === "circle") key = `circle ${a} ${b}`;
    else if (step.op === "intersect") {
      // With two circles, the solutions change places with the order of the inputs.
      const swapped = a > b && kinds.get(a) === "circle" && kinds.get(b) === "circle";
      key = `intersect ${[a, b].sort().join(" ")} ${swapped ? 1 - step.pick : step.pick}`;
    }
    const same = known.get(key);
    if (key && same) instead.set(step.id, { id: same.id, reversed: step.op === "line" && same.first !== a });
    else {
      known.set(key, { id: step.id, first: a });
      out.push(step);
    }
  }
  // The same for edges and tiles.
  const edges: Edge[] = [];
  for (const old of shapesOf(construction).edges) {
    const e: Edge = { ...old, on: now(old.on), from: now(old.from), to: now(old.to) };
    const same = edges.find((o) => o.op === e.op && ((o.on === e.on && o.from === e.from && o.to === e.to) || (e.op === "segment" && [o.from, o.to].includes(e.from) && [o.from, o.to].includes(e.to))));
    if (same) instead.set(e.id, { id: same.id, reversed: false });
    else edges.push(e);
  }
  const tiles = shapesOf(construction).tiles.map((t) => ({ ...t, boundary: t.boundary.map(now) }));
  const all = (t: { boundary: Id[] }): string => [...t.boundary].sort().join(" ");
  const once = tiles.filter((t, i) => tiles.findIndex((o) => all(o) === all(t)) === i);
  const made = withShapes({ ...construction, steps: out }, { edges, tiles: once });
  return validate(made).length ? null : made;
}

function renamed(step: Step, name: (id: Id) => Id): Step {
  switch (step.op) {
    case "point":
      return step;
    case "line":
      return { ...step, through: [name(step.through[0]), name(step.through[1])] };
    case "circle":
      return { ...step, center: name(step.center), through: name(step.through) };
    case "intersect":
      return { ...step, of: [name(step.of[0]), name(step.of[1])] };
  }
}

export function bind(sketch: Sketch, id: Id, target: PointTarget): Edited {
  const refused = { sketch, done: false };
  const all = sketch.construction.steps;
  if (target.kind === "free" || !all.some((s) => s.id === id && s.op === "point")) return refused;
  const inputs = target.kind === "existing" ? [target.id] : target.of;
  const above = withDependents(sketch.construction, [id]);
  if (inputs.some((i) => above.includes(i) || !all.some((s) => s.id === i))) return refused;
  if (target.kind === "existing") {
    const construction = substitute(sketch.construction, id, target.id);
    return construction ? { sketch: sketchOf(sketch, construction), done: true } : refused;
  }
  const step: Step = { id, op: "intersect", of: [...target.of], pick: target.pick, ...tagged(all.find((s) => s.id === id)!) };
  return { sketch: sketchOf(sketch, { ...sketch.construction, steps: inOrder(all.map((s) => (s.id === id ? step : s))) }), done: true };
}
