// Groups as constructions to use again (internal; the public functions are in index.ts).
import type { Applied, Construction, Id, Procedure, Sketch, Step, Tag } from "./types";
import { withCircle, withLine, withPoint } from "./editing";
import { inputsOf, kindOf } from "./graph";
import { partsOf, tilesOf, withTile, withTiles } from "./tiles";
import { withTags } from "./style";

export function procedureOf(construction: Construction, group: Tag): Procedure {
  const byId = new Map(construction.steps.map((s) => [s.id, s]));
  const copied = new Set(construction.steps.filter((s) => s.op !== "point" && s.tags?.includes(group)).map((s) => s.id));
  const tiles = tilesOf(construction).filter((t) => t.tags?.includes(group));
  const edges = tiles.flatMap((t) => t.boundary);
  // An edge needs its curve, and its ends on it: those that are intersections are made again.
  for (const e of edges) {
    copied.add(e.on);
    for (const end of [e.from, e.to]) {
      const step = byId.get(end)!;
      const defines = inputsOf(byId.get(e.on)!).includes(end);
      if (step.op === "intersect" && !defines) copied.add(end);
    }
  }
  // Only points can be inputs: lines and circles that intersections of the group lie on belong to it. Their own inputs are points.
  for (const id of [...copied]) {
    const step = byId.get(id)!;
    if (step.op === "intersect") for (const curve of step.of) copied.add(curve);
  }
  const steps = construction.steps.filter((s) => copied.has(s.id));
  const used = new Set([...steps.flatMap(inputsOf), ...edges.flatMap((e) => [e.from, e.to])]);
  return {
    group,
    inputs: construction.steps.filter((s) => used.has(s.id) && !copied.has(s.id)).map((s) => s.id),
    steps: steps.map((s) => s.id),
    tiles: tiles.map((t) => t.id),
    results: [...steps.filter((s) => !used.has(s.id) && !edges.some((e) => partsOf(e).includes(s.id))), ...tiles].map((s) => s.id),
  };
}

export function apply(sketch: Sketch, procedure: Procedure, points: Id[]): Applied {
  const refused: Applied = { sketch, ids: null };
  const byId = new Map(sketch.construction.steps.map((s) => [s.id, s]));
  const isPoint = (id: Id): boolean => byId.has(id) && kindOf(byId.get(id)!) === "point";
  if (points.length !== procedure.inputs.length || !points.every(isPoint)) return refused;

  const ids: Record<Id, Id> = Object.fromEntries(procedure.inputs.map((input, i) => [input, points[i]]));
  /** Lines for which one of the opposite direction was there already. */
  const reversed = new Set<Id>();
  let now = sketch;
  const others = (tags: Tag[] = []): Tag[] => tags.filter((t) => t !== procedure.group);
  const add = (step: Step): Id | null => {
    if (step.op === "point") return null;
    const [a, b] = inputsOf(step).map((i) => ids[i]);
    if (!a || !b || a === b) return null;
    const made = step.op === "line" ? withLine(now, a, b) : step.op === "circle" ? withCircle(now, a, b) : withPoint(now, { kind: "intersection", of: [a, b], pick: pickOf(step.of, step.pick), at: { x: 0, y: 0 } });
    if (made.sketch !== now) {
      // New: with the tags of the original, except for the group itself, which would grow with every use.
      const { steps } = made.sketch.construction;
      const last = withTags(steps[steps.length - 1], others(step.tags));
      now = { ...made.sketch, construction: { ...made.sketch.construction, steps: [...steps.slice(0, -1), last] } };
    } else if (step.op === "line") {
      const there = now.construction.steps.find((s) => s.id === made.id);
      if (there?.op === "line" && there.through[0] !== a) reversed.add(step.id);
    }
    return made.id;
  };
  /** On a line of the opposite direction, the two solutions change places. */
  const pickOf = (of: [Id, Id], pick: 0 | 1): 0 | 1 => {
    const turned = of.some((i) => reversed.has(i)) && of.some((i) => byId.get(i)?.op === "circle");
    return turned ? (pick === 0 ? 1 : 0) : pick;
  };
  for (const id of procedure.steps) {
    const step = byId.get(id);
    const made = step ? add(step) : null;
    if (!made) return refused;
    ids[id] = made;
  }
  for (const t of tilesOf(sketch.construction).filter((x) => procedure.tiles.includes(x.id))) {
    const made = withTile(now, t.boundary.map((e) => ({ ...e, on: ids[e.on], from: ids[e.from], to: ids[e.to] })));
    if (!made.id) return refused;
    if (made.sketch !== now) {
      const { construction } = made.sketch;
      now = { ...made.sketch, construction: withTiles(construction, tilesOf(construction).map((x) => (x.id === made.id ? withTags(x, others(t.tags)) : x))) };
      const look = sketch.tileStyles?.[t.id];
      if (look) now = { ...now, tileStyles: { ...now.tileStyles, [made.id]: look } };
    }
    ids[t.id] = made.id;
  }
  return { sketch: now, ids };
}
