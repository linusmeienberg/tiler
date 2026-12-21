import { describe, expect, it } from "vitest";
import {
  bind, clipLine, curveAt, detach, elementsAt, elementsIn, emptyConstruction, evaluate, frameAround, freePoints, nextId, orders, parseConstruction, placementFrom, prune, remove, targetAt, toSvg, validate,
  withCircle, withDependents, withIntersections, withLine, withPoint,
  type Construction, type Edited, type Id, type Placement, type PointTarget, type Sketch, type Step, type Values,
} from "../../src/core/construct";

interface Fixture { title: string; construction: Construction; placement: Placement; expected: Values }
const fixtures = Object.values(import.meta.glob<Fixture>("../fixtures/construct/*.json", { eager: true, import: "default" }));
const triangle = fixtures.find((f) => f.title === "Equilateral triangle")!;
const of = (...steps: Step[]): Construction => ({ ...emptyConstruction(), steps });

/** Equal structure, numbers to 1e-9. */
function expectClose(actual: unknown, expected: unknown): void {
  if (typeof expected === "number") expect(actual).toBeCloseTo(expected, 9);
  else if (expected && typeof expected === "object") {
    expect(Object.keys(actual as object).sort()).toEqual(Object.keys(expected).sort());
    for (const [k, v] of Object.entries(expected)) expectClose((actual as Record<string, unknown>)[k], v);
  } else expect(actual).toBe(expected);
}

describe("conformance fixtures", () => {
  it("are found", () => expect(fixtures.length).toBeGreaterThan(5));
  it.each(fixtures.map((f) => [f.title, f] as const))("%s", (_, f) => {
    expect(parseConstruction(f.construction)).toEqual({ ok: true, construction: f.construction });
    const values = evaluate(f.construction, f.placement);
    expect(Object.keys(values)).toEqual(f.construction.steps.map((s) => s.id));
    for (const [id, v] of Object.entries(f.expected)) expectClose(values[id], v);
  });
});

interface EditFixture {
  title: string;
  sketch: Sketch;
  edit: { op: "prune" | "detach"; ids: Id[] } | { op: "bind"; id: Id; target: PointTarget };
  expected: { done: false } | { done: true; sketch: Sketch };
}
const edits = Object.values(import.meta.glob<EditFixture>("../fixtures/construct-edits/*.json", { eager: true, import: "default" }));

describe("edit fixtures", () => {
  it.each(edits.map((f) => [f.title, f] as const))("%s", (_, { sketch, edit, expected }) => {
    const before = JSON.stringify(sketch);
    const result: Edited = edit.op === "bind" ? bind(sketch, edit.id, edit.target) : edit.op === "prune" ? prune(sketch, edit.ids) : detach(sketch, edit.ids);
    expect(result.done).toBe(expected.done);
    expectClose(result.sketch, expected.done ? expected.sketch : sketch);
    expect(validate(result.sketch.construction)).toEqual([]);
    expect(JSON.stringify(sketch)).toBe(before);
    // Taking elements out moves nothing that stays.
    if (edit.op !== "bind") {
      const [was, is] = [sketch, result.sketch].map((s) => evaluate(s.construction, s.placement));
      for (const [id, v] of Object.entries(is)) expectClose(v, was[id]);
    }
  });
  it("binding a detached point again restores the construction", () => {
    const { sketch } = detach({ construction: triangle.construction, placement: triangle.placement }, ["C"]);
    expect(bind(sketch, "C", { kind: "intersection", of: ["k1", "k2"], pick: 0, at: { x: 0, y: 0 } }).sketch).toEqual({ construction: triangle.construction, placement: triangle.placement });
  });
});

describe("evaluate", () => {
  it("keeps the picked solution while the circles turn around each other", () => {
    for (let deg = 0; deg < 360; deg += 15) {
      const t = (deg * Math.PI) / 180;
      const C = evaluate(triangle.construction, { A: { x: 0, y: 0 }, B: { x: 2 * Math.cos(t), y: 2 * Math.sin(t) } }).C;
      expectClose(C, { kind: "point", x: 2 * Math.cos(t + Math.PI / 3), y: 2 * Math.sin(t + Math.PI / 3) });
    }
  });
  it("gives null for a free point without a location", () => {
    expect(evaluate(of({ id: "A", op: "point" }), {})).toEqual({ A: null });
  });
});

describe("the graph", () => {
  it("reports what is wrong", () => {
    const c = of({ id: "A", op: "point" }, { id: "A", op: "point" }, { id: "1x", op: "point" }, { id: "g", op: "line", through: ["A", "Z"] }, { id: "P", op: "intersect", of: ["A", "g"], pick: 0 });
    expect(validate(c)).toEqual([
      { code: "duplicate-id", step: 1 },
      { code: "bad-id", step: 2 },
      { code: "unknown-input", step: 3, input: "Z" },
      { code: "wrong-kind", step: 4, input: "A" },
    ]);
  });
  it("rejects other JSON", () => {
    expect(parseConstruction([])).toMatchObject({ ok: false, problems: [{ code: "not-a-construction" }] });
    expect(parseConstruction({ ...emptyConstruction(), steps: [{ id: "g", op: "line" }] })).toMatchObject({ ok: false, problems: [{ code: "bad-step", step: 0 }] });
  });
  it("removes an element with all that depends on it", () => {
    expect(withDependents(triangle.construction, ["C"])).toEqual(["C", "g"]);
    expect(remove(triangle.construction, ["k2"]).steps.map((s) => s.id)).toEqual(["A", "B", "k1"]);
  });
  it("counts the layers below an element", () => {
    expect(orders(triangle.construction)).toEqual({ A: 0, B: 0, k1: 1, k2: 1, C: 2, D: 2, g: 3 });
  });
  it("names new elements", () => {
    expect(nextId(emptyConstruction(), "point")).toBe("A");
    expect(nextId(triangle.construction, "point")).toBe("E");
    expect(nextId(triangle.construction, "line")).toBe("h");
    expect(nextId(triangle.construction, "circle")).toBe("k3");
    const all = of(...[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((id): Step => ({ id, op: "point" })));
    expect(nextId(all, "point")).toBe("A1");
  });
  it("takes only the free points from an SVG's locations", () => {
    expect(freePoints(triangle.construction)).toEqual(["A", "B"]);
    expect(placementFrom(triangle.construction, { A: { x: 1, y: 2 }, C: { x: 0, y: 0 } })).toEqual({ placement: { A: { x: 1, y: 2 } }, missing: ["B"] });
  });
});

describe("adding elements", () => {
  const { construction, placement } = triangle;
  const values = evaluate(construction, placement);
  const aim = (x: number, y: number) => targetAt(construction, values, { x, y }, 0.2);

  it("aims at points, then intersections, then the empty spot", () => {
    expect(aim(1.1, Math.sqrt(3))).toMatchObject({ kind: "existing", id: "C" });
    // g leaves k1 again on the other side of A; B is a point, although k1 passes through it too.
    const t = aim(-1.05, -Math.sqrt(3));
    expect(t).toMatchObject({ kind: "intersection", of: ["k1", "g"], pick: 0 });
    expectClose(t.at, { x: -1, y: -Math.sqrt(3) });
    expect(aim(2.05, 0)).toMatchObject({ kind: "existing", id: "B" });
    expect(aim(0.6, 0.3)).toEqual({ kind: "free", at: { x: 0.6, y: 0.3 } });
  });
  it("adds the point aimed at, where it was aimed at", () => {
    const sketch: Sketch = { construction, placement };
    expect(withPoint(sketch, aim(2, 0))).toEqual({ sketch, id: "B" });
    for (const at of [aim(-1, -Math.sqrt(3)), aim(0.6, 0.3)]) {
      const { sketch: next, id } = withPoint(sketch, at);
      expect(validate(next.construction)).toEqual([]);
      expectClose(evaluate(next.construction, next.placement)[id!], { kind: "point", ...at.at });
    }
    expect(sketch.construction).toBe(triangle.construction);
  });
  it("does not draw the same line or circle twice", () => {
    const sketch: Sketch = { construction, placement };
    expect(withLine(sketch, "C", "A")).toEqual({ sketch, id: "g" });
    expect(withLine(sketch, "A", "A").id).toBeNull();
    expect(withLine(sketch, "A", "B").id).toBe("h");
    expect(withCircle(sketch, "A", "B")).toEqual({ sketch, id: "k1" });
    expect(withCircle(sketch, "C", "A").id).toBe("k3");
  });
  it("finds the curve passing nearest", () => {
    expect(curveAt(construction, values, { x: 2.05, y: 0 }, 0.2)).toBe("k1");
    expect(curveAt(construction, values, { x: 0.5, y: 0.87 }, 0.2)).toBe("g");
    expect(curveAt(construction, values, { x: 0.5, y: 0.87 }, 0.2, ["g"])).toBeNull();
  });
  it("lists the elements at a place, points first", () => {
    expect(elementsAt(construction, values, { x: 0.05, y: 0 }, 0.2)).toEqual(["A", "g", "k2"]);
    expect(elementsAt(construction, values, { x: 9, y: 0 }, 0.2)).toEqual([]);
  });
  it("finds the elements inside a frame", () => {
    expect(elementsIn(values, { x: -0.5, y: -0.5, w: 2, h: 3 })).toEqual(["A", "C", "g"]);
    expect(elementsIn(values, { x: -2.1, y: -2.1, w: 4.2, h: 4.2 })).toEqual(["A", "B", "k1", "C", "D", "g"]);
  });
  it("adds all intersections of two curves, taking the points that are there", () => {
    const sketch: Sketch = { construction, placement };
    // In either order: the same two points.
    expect(withIntersections(sketch, "k1", "k2")).toEqual({ sketch, ids: ["C", "D"] });
    expect(withIntersections(sketch, "k2", "k1")).toEqual({ sketch, ids: ["D", "C"] });
    // g passes through C, and through k1 a second time.
    const { sketch: next, ids } = withIntersections(sketch, "g", "k1");
    expect(ids).toEqual(["E", "C"]);
    expectClose(evaluate(next.construction, next.placement).E, { kind: "point", x: -1, y: -Math.sqrt(3) });
  });
  it("adds one point where curves touch, none where they miss", () => {
    for (const [title, a, b, n] of [["Touching", "k1", "k2", 1], ["Touching", "g", "k1", 1], ["Elements that do not exist", "g", "h", 0], ["Elements that do not exist", "k1", "k2", 0]] as const) {
      const f = fixtures.find((x) => x.title === title)!;
      const bare = { construction: remove(f.construction, f.construction.steps.filter((s) => s.op === "intersect").map((s) => s.id)), placement: f.placement };
      expect(withIntersections(bare, a, b).ids.length).toBe(n);
    }
  });
  it("frames all points and circles", () => {
    expectClose(frameAround(values, 0), { x: -2, y: -2, w: 6, h: 4 });
    expect(frameAround({}, 0.1)).toBeNull();
  });
});

describe("SVG", () => {
  const frame = { x: -3, y: -3, w: 8, h: 6 };
  it("clips a line to the frame, in its direction", () => {
    expect(clipLine({ x: 1, y: 0 }, { x: 0, y: 0 }, frame)).toEqual([{ x: 5, y: 0 }, { x: -3, y: 0 }]);
    expect(clipLine({ x: 0, y: 9 }, { x: 1, y: 9 }, frame)).toBeNull();
  });
  it("carries the construction, and the free points' locations", () => {
    const svg = toSvg(triangle.construction, evaluate(triangle.construction, triangle.placement), { frame, title: "a < b" });
    const json = svg.match(/<metadata id="tiler-construction">(.*)<\/metadata>/)![1].replace(/&quot;/g, '"');
    expect(parseConstruction(JSON.parse(json))).toEqual({ ok: true, construction: triangle.construction });
    expect(svg).toContain('<circle id="B" data-op="point" cx="2" cy="0"');
    expect(svg).toContain("<title>a &lt; b</title>");
  });
});
