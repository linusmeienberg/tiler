import { describe, expect, it } from "vitest";
import {
  apply, appearance, arcNear, bind, circlesThrough, defaultTileStyle, detach, elementsOf, evaluate, evaluateShapes, frameAround, nextId, outline, parseConstruction, pathData, procedureOf, prune, removeTag, renameTag,
  shapesAt, shapesIn, shapesOf, tag, tagsOf, tileStylesFrom, tileStyleSheet, toSvg, validate, withArc, withDependents, withLine, withPoint, withSegment, withTile,
  type Construction, type Placement, type ShapeValues, type Sketch,
} from "../../src/core/construct";

interface Fixture { title: string; construction: Construction; placement: Placement; expected: ShapeValues }
const fixtures = Object.values(import.meta.glob<Fixture>("../fixtures/construct-shapes/*.json", { eager: true, import: "default" }));
const arch = fixtures.find((f) => f.title.startsWith("A gothic arch"))!;
/** The arch with one tile T1 = s1, b1, b3. */
const one: Construction = { ...arch.construction, shapes: { edges: arch.construction.shapes!.edges, tiles: [arch.construction.shapes!.tiles[0]] } };
const sketch: Sketch = { construction: one, placement: arch.placement, tileStyles: { T1: { fill: "#ff0000", stroke: null, line: "solid" } } };

function expectClose(actual: unknown, expected: unknown): void {
  if (typeof expected === "number") expect(actual).toBeCloseTo(expected, 9);
  else if (expected && typeof expected === "object") {
    expect(Object.keys(actual as object).sort()).toEqual(Object.keys(expected).sort());
    for (const [k, v] of Object.entries(expected)) expectClose((actual as Record<string, unknown>)[k], v);
  } else expect(actual).toBe(expected);
}
const shapeValues = (s: { construction: Construction; placement: Placement }): ShapeValues => evaluateShapes(s.construction, evaluate(s.construction, s.placement));

describe("conformance fixtures", () => {
  it.each(fixtures.map((f) => [f.title, f] as const))("%s", (_, f) => {
    expect(parseConstruction(f.construction)).toEqual({ ok: true, construction: f.construction });
    expectClose(shapeValues(f), f.expected);
  });
});

describe("checking", () => {
  const problems = (edges: unknown[], tiles: unknown[]): unknown => {
    const p = parseConstruction({ ...one, shapes: { edges: [...one.shapes!.edges, ...edges], tiles } });
    return p.ok ? [] : p.problems.map((x) => [x.code, x.input]);
  };
  it("finds edges and tiles that cannot be", () => {
    expect(problems([], [])).toEqual([]);
    expect(problems([{ id: "x", op: "segment", on: "k1", from: "A", to: "B" }], [])).toEqual([["bad-shape", "x"]]);
    expect(problems([{ id: "x", op: "arc", on: "k1", from: "B", to: "B" }], [])).toEqual([["bad-shape", "x"]]);
    expect(problems([{ id: "g", op: "segment", on: "g", from: "A", to: "B" }], [])).toEqual([["duplicate-id", "g"]]);
    expect(problems([{ id: "x" }], [])).toEqual([["bad-shape", undefined]]);
    for (const boundary of [["s1"], ["s1", "b1"], ["s1", "b1", "none"], ["s1", "s1"], ["s1", "b1", "b3", "b1"]]) expect(problems([], [{ id: "T1", boundary }])).toEqual([["bad-shape", "T1"]]);
  });
  it("leaves out an empty section", () => {
    const { shapes: _, ...plain } = one;
    expect(parseConstruction({ ...one, shapes: { edges: [], tiles: [] } })).toEqual({ ok: true, construction: plain });
  });
});

describe("drawing shapes", () => {
  const { shapes: _, ...plain } = one;
  const start: Sketch = { construction: plain, placement: arch.placement };
  it("finds the line of a segment, or adds it", () => {
    const s = withSegment(start, "B", "A");
    expect(shapesOf(s.sketch.construction).edges).toEqual([{ id: "s1", op: "segment", on: "g", from: "B", to: "A" }]);
    expect(withSegment(s.sketch, "A", "B")).toEqual(s);
    const t = withSegment(s.sketch, "A", "C");
    expect(t.sketch.construction.steps.at(-1)).toEqual({ id: "h", op: "line", through: ["A", "C"] });
    expect(t.id).toBe("s2");
    expect(withSegment(start, "A", "A").id).toBeNull();
    // On a line that passes through a point without being defined by it.
    const mid = withPoint(withLine(start, "C", "D").sketch, { kind: "intersection", of: ["g", "h"], pick: 0, at: { x: 1, y: 0 } });
    expect(shapesOf(withSegment(mid.sketch, "A", mid.id!).sketch.construction).edges[0].on).toBe("g");
  });
  it("offers the arc nearest to a place", () => {
    expect(arcNear(start, "B", "C", { x: 1.8, y: 1 })).toEqual({ on: "k1", from: "B", to: "C" });
    expect(arcNear(start, "B", "C", { x: -2, y: 0 })).toEqual({ on: "k1", from: "C", to: "B" });
    expect(arcNear(start, "C", "D", { x: 3.9, y: 0 })).toEqual({ on: "k2", from: "D", to: "C" });
    expect(arcNear(start, "A", "B", { x: 0, y: 0 })).toBeNull();
    // On a given circle only.
    expect(arcNear(start, "C", "D", { x: 3.9, y: 0 }, "k1")).toEqual({ on: "k1", from: "D", to: "C" });
    expect(arcNear(start, "B", "C", { x: 0, y: 0 }, "k2")).toBeNull();
    expect(["A", "B", "C", "g"].map((id) => circlesThrough(start, id))).toEqual([["k2"], ["k1"], ["k1", "k2"], []]);
  });
  it("closes tiles", () => {
    let s = withArc(start, "k1", "B", "C").sketch;
    s = withArc(s, "k2", "C", "A").sketch;
    s = withSegment(s, "A", "B").sketch;
    expect(withTile(s, ["b1", "b2"]).id).toBeNull();
    const t = withTile(s, ["b1", "b2", "s1"]);
    expect(t.id).toBe("T1");
    expect(withTile(t.sketch, ["s1", "b2", "b1"])).toEqual(t);
    expect(validate(t.sketch.construction)).toEqual([]);
    expect(nextId(t.sketch.construction, "tile")).toBe("T2");
  });
});

describe("geometry", () => {
  const values = shapeValues(sketch);
  it("finds edges and tiles", () => {
    expect(shapesAt(values, { x: 1, y: 0.05 }, 0.1)).toEqual({ edges: ["s1"], tiles: ["T1"] });
    expect(shapesAt(values, { x: 1, y: 0.8 }, 0.1)).toEqual({ edges: [], tiles: ["T1"] });
    expect(shapesAt(values, { x: 0.1, y: 1.5 }, 0.1)).toEqual({ edges: [], tiles: [] }); // inside the frame, outside the arc
    expect(shapesAt(values, { x: -2, y: 0 }, 0.1)).toEqual({ edges: [], tiles: [] }); // on the circle, not on the arc
    expect(shapesIn(values, { x: -0.1, y: -0.1, w: 2.2, h: 2 })).toEqual(["s1", "b1", "b3", "T1"]);
    expect(shapesIn(values, { x: 0.5, y: -0.1, w: 2, h: 2 })).toEqual(["b1"]);
  });
  it("encloses arcs that reach beyond the points", () => {
    const f = fixtures.find((x) => x.title.startsWith("Two points"))!;
    const frame = frameAround({}, 0, shapeValues(f))!;
    expect([frame.x, frame.y, frame.w, frame.h].map((n) => Math.round(n * 100) / 100)).toEqual([-2, -2, 4, 4]);
  });
  it("writes paths with true arcs", () => {
    expect(pathData(arch.expected.s1!)).toBe("M0 0L2 0");
    expect(pathData(arch.expected.T1!)).toMatch(/^M0 0L2 0A2 2 0 0 1 1 1\.73\d+A2 2 0 0 1 0 0Z$/);
    expect(pathData(arch.expected.T2!)).toMatch(/A2 2 0 0 0 2 0L0 0A2 2 0 0 0 1 1\.73\d+Z$/);
    // Around the tile, no corner twice.
    const area = outline(arch.expected.T1!).reduce((sum, p, i, all) => sum + p.x * all[(i + 1) % all.length].y - all[(i + 1) % all.length].x * p.y, 0) / 2;
    expect(area).toBeCloseTo((4 * Math.PI) / 3 - Math.sqrt(3), 2);
  });
});

describe("rebuilding", () => {
  it("takes edges and tiles along", () => {
    expect(withDependents(one, ["k2"])).toEqual(["k2", "C", "D", "b1", "b3", "T1"]);
    const a = prune(sketch, ["b1"]).sketch;
    expect(shapesOf(a.construction)).toEqual({ edges: one.shapes!.edges.filter((e) => e.id !== "b1"), tiles: [] });
    expect(a.tileStyles).toEqual({});
    expect(a.construction.steps).toEqual(one.steps);
    const b = detach(sketch, ["k1"]).sketch;
    expect(elementsOf(b.construction).map((e) => e.id)).toEqual(["A", "B", "k2", "C", "D", "g", "s1", "b3"]);
    expect(validate(b.construction)).toEqual([]);
    expect(detach(sketch, ["T1", "s1"]).done).toBe(false);
  });
  it("binds the points of tiles", () => {
    const free = { ...sketch, construction: { ...one, steps: [...one.steps, { id: "P", op: "point" as const }] }, placement: { ...arch.placement, P: { x: 1, y: -1 } } };
    let s = withSegment(withSegment(free, "A", "P").sketch, "P", "B").sketch;
    s = withTile(s, ["s1", "s2", "s3"]).sketch;
    const { sketch: bound, done } = bind(s, "P", { kind: "existing", id: "C", at: { x: 0, y: 0 } });
    expect(done).toBe(true);
    expect(validate(bound.construction)).toEqual([]);
    expect(shapesOf(bound.construction).edges.slice(3).map((e) => [e.from, e.to])).toEqual([["A", "C"], ["C", "B"]]);
    // The tile would collapse.
    expect(bind(s, "P", { kind: "existing", id: "A", at: { x: 0, y: 0 } }).done).toBe(false);
  });
  it("copies tiles with a group", () => {
    const c = tag(one, ["T1"], "bogen");
    const p = procedureOf(c, "bogen");
    expect(p).toEqual({ group: "bogen", inputs: ["A", "B"], steps: ["k1", "k2", "C", "g"], shapes: ["s1", "b1", "b3", "T1"], results: ["T1"] });
    const { sketch: out, ids } = apply({ ...sketch, construction: c }, p, ["B", "C"]);
    expect(validate(out.construction)).toEqual([]);
    expect(out.tileStyles![ids!.T1]).toEqual(sketch.tileStyles!.T1);
    expect(shapesOf(out.construction).tiles.map((t) => t.tags)).toEqual([["bogen"], undefined]);
    const area = (v: ShapeValues[string]): number => outline(v!).reduce((sum, q, i, all) => sum + q.x * all[(i + 1) % all.length].y - all[(i + 1) % all.length].x * q.y, 0) / 2;
    const values = shapeValues(out);
    expect(area(values[ids!.T1])).toBeCloseTo(area(values.T1), 9);
    expect(apply({ ...sketch, construction: c }, p, ["A", "B"]).sketch.construction).toEqual(c);
  });
});

describe("look", () => {
  it("puts edges and tiles into groups", () => {
    const c = tag(one, ["b1", "T1", "A"], "x");
    expect(elementsOf(c).filter((e) => e.tags).map((e) => e.id)).toEqual(["A", "b1", "T1"]);
    const s = { ...sketch, construction: c, style: { x: { hidden: true } } };
    expect(appearance(s).T1).toEqual({ hidden: true });
    expect(elementsOf(renameTag(s, "x", "y").sketch.construction).filter((e) => e.tags?.includes("y")).length).toBe(3);
    expect(removeTag(s, "x").construction).toEqual(one);
    expect(tagsOf({ ...s, style: {} })).toEqual(["x"]);
  });
  it("carries the looks of tiles as CSS", () => {
    const styles = { T1: { fill: null, stroke: "#00ff00", line: "dotted" as const }, T2: { fill: "#123456", stroke: null, line: "dashed" as const } };
    expect(tileStylesFrom(arch.construction, tileStyleSheet(styles, 0.3))).toEqual(styles);
    expect(tileStylesFrom(one, "#T1{fill:rgb(1,2,3)} #T9, #A {fill:#fff}")).toEqual({ T1: { ...defaultTileStyle(), fill: "#010203" } });
  });
  it("draws a tile with its edges, and other edges by themselves", () => {
    const frame = { x: -4, y: -4, w: 8, h: 8 };
    const values = evaluate(one, arch.placement);
    const svg = toSvg(one, values, { frame, tileStyles: sketch.tileStyles! });
    expect(svg.match(/<path id="(\w+)" data-op="(\w+)"/g)).toEqual(['<path id="T1" data-op="tile"']);
    expect(svg).toContain("#T1 { fill: #ff0000; stroke: none; stroke-dasharray: none }");
    expect(svg.match(/<metadata.*<\/metadata>/)![0]).not.toContain("ff0000");
    const hidden = toSvg(tag(one, ["T1"], "konstruktionshelfer"), values, { frame });
    expect(hidden.match(/<path id="\w+"/g)).toEqual(['<path id="T1"', '<path id="s1"', '<path id="b1"', '<path id="b3"']);
  });
});
