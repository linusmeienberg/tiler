import { describe, expect, it } from "vitest";
import {
  apply, appearance, arcNear, bind, circlesThrough, defaultTileStyle, detach, edgeNear, elementsOf, evaluate, evaluateEdge, evaluateTiles, frameAround, nextId, outline, parseConstruction, pathData, procedureOf, prune,
  removeTag, renameTag, segmentBetween, tag, tagsOf, tilesAt, tilesIn, tilesOf, tileStylesFrom, tileStyleSheet, toSvg, validate, withDependents, withLine, withPoint, withTile,
  type Construction, type Edge, type Placement, type Sketch, type TileValues,
} from "../../src/core/construct";

interface Fixture { title: string; construction: Construction; placement: Placement; expected: TileValues }
const fixtures = Object.values(import.meta.glob<Fixture>("../fixtures/construct-tiles/*.json", { eager: true, import: "default" }));
const arch = fixtures.find((f) => f.title.startsWith("A gothic arch"))!;
/** The arch with one tile T1: segment AB, arcs BC and CA. */
const one: Construction = { ...arch.construction, tiles: [arch.construction.tiles![0]] };
const [ab, bc, ca] = one.tiles![0].boundary;
const sketch: Sketch = { construction: one, placement: arch.placement, tileStyles: { T1: { fill: "#ff0000", stroke: null, line: "solid" } } };

function expectClose(actual: unknown, expected: unknown): void {
  if (typeof expected === "number") expect(actual).toBeCloseTo(expected, 9);
  else if (expected && typeof expected === "object") {
    expect(Object.keys(actual as object).sort()).toEqual(Object.keys(expected).sort());
    for (const [k, v] of Object.entries(expected)) expectClose((actual as Record<string, unknown>)[k], v);
  } else expect(actual).toBe(expected);
}
const tileValues = (s: { construction: Construction; placement: Placement }): TileValues => evaluateTiles(s.construction, evaluate(s.construction, s.placement));

describe("conformance fixtures", () => {
  it.each(fixtures.map((f) => [f.title, f] as const))("%s", (_, f) => {
    expect(parseConstruction(f.construction)).toEqual({ ok: true, construction: f.construction });
    expectClose(tileValues(f), f.expected);
  });
});

describe("checking", () => {
  const problems = (...tiles: unknown[]): unknown => {
    const p = parseConstruction({ ...one, tiles });
    return p.ok ? [] : p.problems.map((x) => [x.code, x.input]);
  };
  it("finds tiles that cannot be", () => {
    expect(problems()).toEqual([]);
    expect(problems({ id: "g", boundary: [ab, bc, ca] })).toEqual([["duplicate-id", "g"]]);
    expect(problems({ id: "T1", boundary: ["ab"] })).toEqual([["bad-tile", undefined]]);
    const on = (e: Edge, curve: string): Edge => ({ ...e, on: curve });
    for (const boundary of [[], [ab], [ab, bc], [ab, ab], [ab, bc, ca, bc], [on(ab, "k1"), bc, ca], [ab, on(bc, "g"), ca], [ab, on(bc, "none"), ca], [ab, bc, { ...ca, to: "C" }]]) {
      expect(problems({ id: "T1", boundary })).toEqual([["bad-tile", "T1"]]);
    }
  });
  it("leaves out an empty section", () => {
    const { tiles: _, ...plain } = one;
    expect(parseConstruction({ ...one, tiles: [] })).toEqual({ ok: true, construction: plain });
  });
});

describe("drawing tiles", () => {
  const { tiles: _, ...plain } = one;
  const start: Sketch = { construction: plain, placement: arch.placement };
  it("finds the line of a segment, or adds it", () => {
    expect(segmentBetween(start, "B", "A")).toEqual({ sketch: start, edge: { op: "segment", on: "g", from: "B", to: "A" } });
    const t = segmentBetween(start, "A", "C");
    expect(t.sketch.construction.steps.at(-1)).toEqual({ id: "h", op: "line", through: ["A", "C"] });
    expect(t.edge!.on).toBe("h");
    expect(segmentBetween(start, "A", "A").edge).toBeNull();
    // On a line that passes through a point without being defined by it.
    const mid = withPoint(withLine(start, "C", "D").sketch, { kind: "intersection", of: ["g", "h"], pick: 0, at: { x: 1, y: 0 } });
    expect(segmentBetween(mid.sketch, "A", mid.id!).edge!.on).toBe("g");
  });
  it("offers the arc nearer to a place", () => {
    expect(arcNear(start, "k1", "B", "C", { x: 1.8, y: 1 })).toEqual({ op: "arc", on: "k1", from: "B", to: "C" });
    expect(arcNear(start, "k1", "B", "C", { x: -2, y: 0 })).toEqual({ op: "arc", on: "k1", from: "C", to: "B" });
    expect(arcNear(start, "k2", "B", "C", { x: 0, y: 0 })).toBeNull();
    expect(["A", "B", "C", "g"].map((id) => circlesThrough(start, id))).toEqual([["k2"], ["k1"], ["k1", "k2"], []]);
  });
  it("closes tiles", () => {
    expect(withTile(start, [ab, bc]).id).toBeNull();
    const t = withTile(start, [ab, bc, ca]);
    expect(t).toEqual({ id: "T1", sketch: { ...start, construction: one } });
    expect(withTile(t.sketch, [ca, bc, { op: "segment", on: "g", from: "B", to: "A" }])).toEqual(t);
    expect(nextId(t.sketch.construction, "tile")).toBe("T2");
  });
});

describe("geometry", () => {
  const values = tileValues(sketch);
  it("finds edges and tiles", () => {
    expect(tilesAt(values, { x: 1, y: 0.8 })).toEqual(["T1"]);
    expect(tilesAt(values, { x: 0.1, y: 1.5 })).toEqual([]); // inside the frame, outside the arc
    expect(edgeNear(one, values, { x: 1, y: 0.05 }, 0.1)).toEqual(ab);
    expect(edgeNear(one, values, { x: 1, y: 0.8 }, 0.1)).toBeNull();
    expect(edgeNear(one, values, { x: -2, y: 0 }, 0.1)).toBeNull(); // on the circle, not on the arc
    expect(tilesIn(values, { x: -0.1, y: -0.1, w: 2.2, h: 2 })).toEqual(["T1"]);
    expect(tilesIn(values, { x: 0.5, y: -0.1, w: 2, h: 2 })).toEqual([]);
  });
  it("encloses arcs that reach beyond the points", () => {
    const f = fixtures.find((x) => x.title.startsWith("Two points"))!;
    const frame = frameAround({}, 0, tileValues(f))!;
    expect([frame.x, frame.y, frame.w, frame.h].map((n) => Math.round(n * 100) / 100)).toEqual([-2, -2, 4, 4]);
  });
  it("writes paths with true arcs", () => {
    expect(pathData(evaluateEdge(ab, evaluate(one, arch.placement))!)).toBe("M0 0L2 0");
    expect(pathData(arch.expected.T1!)).toMatch(/^M0 0L2 0A2 2 0 0 1 1 1\.73\d+A2 2 0 0 1 0 0Z$/);
    expect(pathData(arch.expected.T2!)).toMatch(/A2 2 0 0 0 2 0L0 0A2 2 0 0 0 1 1\.73\d+Z$/);
    // Around the tile, no corner twice.
    const area = outline(arch.expected.T1!).reduce((sum, p, i, all) => sum + p.x * all[(i + 1) % all.length].y - all[(i + 1) % all.length].x * p.y, 0) / 2;
    expect(area).toBeCloseTo((4 * Math.PI) / 3 - Math.sqrt(3), 2);
  });
});

describe("rebuilding", () => {
  it("takes tiles along", () => {
    expect(withDependents(one, ["k2"])).toEqual(["k2", "C", "D", "T1"]);
    const a = prune(sketch, ["T1"]).sketch;
    expect(a).toEqual({ construction: { format: one.format, version: 1, steps: one.steps }, placement: arch.placement, tileStyles: {} });
    const b = detach(sketch, ["k1"]).sketch;
    expect(elementsOf(b.construction).map((e) => e.id)).toEqual(["A", "B", "k2", "C", "D", "g"]);
    expect(detach(sketch, ["C"]).sketch.construction.tiles).toEqual(one.tiles); // the corner is a free point now, at the same place
    expect(detach(sketch, ["T1"]).done).toBe(false);
  });
  it("binds the corners of tiles", () => {
    const free = { ...sketch, construction: { ...one, steps: [...one.steps, { id: "P", op: "point" as const }] }, placement: { ...arch.placement, P: { x: 1, y: -1 } } };
    const ap = segmentBetween(free, "A", "P");
    const pb = segmentBetween(ap.sketch, "P", "B");
    const s = withTile(pb.sketch, [ab, ap.edge!, pb.edge!]).sketch;
    const { sketch: bound, done } = bind(s, "P", { kind: "existing", id: "C", at: { x: 0, y: 0 } });
    expect(done).toBe(true);
    expect(validate(bound.construction)).toEqual([]);
    expect(tilesOf(bound.construction)[1].boundary.map((e) => [e.from, e.to])).toEqual([["A", "B"], ["A", "C"], ["C", "B"]]);
    // The tile would collapse.
    expect(bind(s, "P", { kind: "existing", id: "A", at: { x: 0, y: 0 } }).done).toBe(false);
  });
  it("copies tiles with a group", () => {
    const c = tag(one, ["T1"], "bogen");
    const p = procedureOf(c, "bogen");
    expect(p).toEqual({ group: "bogen", inputs: ["A", "B"], steps: ["k1", "k2", "C", "g"], tiles: ["T1"], results: ["T1"] });
    const { sketch: out, ids } = apply({ ...sketch, construction: c }, p, ["B", "C"]);
    expect(validate(out.construction)).toEqual([]);
    expect(out.tileStyles![ids!.T1]).toEqual(sketch.tileStyles!.T1);
    expect(tilesOf(out.construction).map((t) => t.tags)).toEqual([["bogen"], undefined]);
    const area = (v: TileValues[string]): number => outline(v!).reduce((sum, q, i, all) => sum + q.x * all[(i + 1) % all.length].y - all[(i + 1) % all.length].x * q.y, 0) / 2;
    const values = tileValues(out);
    expect(area(values[ids!.T1])).toBeCloseTo(area(values.T1), 9);
    expect(apply({ ...sketch, construction: c }, p, ["A", "B"]).sketch.construction).toEqual(c);
  });
});

describe("look", () => {
  it("puts tiles into groups", () => {
    const c = tag(one, ["T1", "A"], "x");
    expect(elementsOf(c).filter((e) => e.tags).map((e) => e.id)).toEqual(["A", "T1"]);
    const s = { ...sketch, construction: c, style: { x: { hidden: true } } };
    expect(appearance(s).T1).toEqual({ hidden: true });
    expect(elementsOf(renameTag(s, "x", "y").sketch.construction).filter((e) => e.tags?.includes("y")).length).toBe(2);
    expect(removeTag(s, "x").construction).toEqual(one);
    expect(tagsOf({ ...s, style: {} })).toEqual(["x"]);
  });
  it("carries the looks of tiles as CSS", () => {
    const styles = { T1: { fill: null, stroke: "#00ff00", line: "dotted" as const }, T2: { fill: "#123456", stroke: null, line: "dashed" as const } };
    expect(tileStylesFrom(arch.construction, tileStyleSheet(styles, 0.3))).toEqual(styles);
    expect(tileStylesFrom(one, "#T1{fill:rgb(1,2,3)} #T9, #A {fill:#fff}")).toEqual({ T1: { ...defaultTileStyle(), fill: "#010203" } });
  });
  it("draws tiles below the lines", () => {
    const svg = toSvg(one, evaluate(one, arch.placement), { frame: { x: -4, y: -4, w: 8, h: 8 }, tileStyles: sketch.tileStyles! });
    expect(svg.indexOf('<path id="T1" data-op="tile" class="tile" d="M0 0L2 0A')).toBeGreaterThan(0);
    expect(svg.indexOf("<path")).toBeLessThan(svg.indexOf('<circle id="k1"'));
    expect(svg).toContain("#T1 { fill: #ff0000; stroke: none; stroke-dasharray: none }");
    expect(svg.match(/<metadata.*<\/metadata>/)![0]).not.toContain("ff0000");
  });
});
