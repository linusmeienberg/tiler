import { describe, expect, it } from "vitest";
import {
  appearance, apply, namesSheet, namesShownIn, bind, clipLine, curveAt, defaultStyle, detach, elementsAt, elementsIn, emptyConstruction, evaluate, frameAround, freePoints, nextId, orders, parseConstruction, placementFrom, procedureOf, prune, remove, removeTag, renameTag, styleFrom, styleSheet, tag, tagsOf, targetAt, toSvg, untag, validate,
  withCircle, withDependents, withIntersections, withLine, withPoint,
  type Construction, type Edited, type Id, type Placement, type PointTarget, type Sketch, type Step, type Style, type Values,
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
  edit: { op: "prune" | "detach"; ids: Id[] } | { op: "bind"; id: Id; target: PointTarget } | { op: "apply"; group: string; points: Id[] };
  expected: { done: false } | { done: true; sketch: Sketch };
}
const edits = Object.values(import.meta.glob<EditFixture>("../fixtures/construct-edits/*.json", { eager: true, import: "default" }));

describe("edit fixtures", () => {
  it.each(edits.map((f) => [f.title, f] as const))("%s", (_, { sketch, edit, expected }) => {
    const before = JSON.stringify(sketch);
    const applied = edit.op === "apply" ? apply(sketch, procedureOf(sketch.construction, edit.group), edit.points) : null;
    const result: Edited = applied ? { sketch: applied.sketch, done: applied.ids !== null } : edit.op === "apply" ? { sketch, done: false } : edit.op === "bind" ? bind(sketch, edit.id, edit.target) : edit.op === "prune" ? prune(sketch, edit.ids) : detach(sketch, edit.ids);
    expect(result.done).toBe(expected.done);
    expectClose(result.sketch, expected.done ? expected.sketch : sketch);
    expect(validate(result.sketch.construction)).toEqual([]);
    expect(JSON.stringify(sketch)).toBe(before);
    // Taking elements out moves nothing that stays.
    if (edit.op === "prune" || edit.op === "detach") {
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
    expect(svg).toContain('<circle id="B" data-op="point" class="point" cx="2" cy="0"');
    expect(svg).toContain("<title>a &lt; b</title>");
  });
});

describe("groups", () => {
  const { construction, placement } = triangle;
  const helpers = tag(construction, ["k1", "k2", "C", "nothing"], "konstruktionshelfer");
  const style: Style = { konstruktionshelfer: { hidden: true }, "Höhen": { hidden: false, color: "#ff0000", dashed: true }, leer: { hidden: false } };

  it("tags and untags elements", () => {
    expect(helpers.steps.filter((s) => s.tags).map((s) => s.id)).toEqual(["k1", "k2", "C"]);
    expect(tag(helpers, ["k1"], "konstruktionshelfer")).toEqual(helpers);
    expect(untag(helpers, ["k1", "k2", "C"], "konstruktionshelfer")).toEqual(construction);
    expect(tag(construction, ["k1"], "not a name")).toEqual(construction);
  });
  it("reads tags with the construction", () => {
    expect(parseConstruction(JSON.parse(JSON.stringify(helpers)))).toEqual({ ok: true, construction: helpers });
    const point = { id: "A", op: "point" };
    expect(parseConstruction({ ...emptyConstruction(), steps: [{ ...point, tags: ["a b"] }] })).toEqual({ ok: false, problems: [{ code: "bad-tag", step: 0 }] });
    expect(parseConstruction({ ...emptyConstruction(), steps: [{ ...point, tags: "a" }] })).toEqual({ ok: false, problems: [{ code: "bad-step", step: 0 }] });
  });
  it("keeps tags and style while the graph is rebuilt", () => {
    const out = detach({ construction: helpers, placement, style }, ["C"]).sketch;
    expect(out.construction.steps.find((s) => s.id === "C")).toEqual({ id: "C", op: "point", tags: ["konstruktionshelfer"] });
    expect(out.style).toBe(style);
    const back = bind(out, "C", { kind: "intersection", of: ["k1", "k2"], pick: 0, at: { x: 0, y: 0 } }).sketch;
    expect(back).toEqual({ construction: helpers, placement, style });
  });
  it("combines the looks of several groups", () => {
    const both = tag(helpers, ["k1", "A"], "Höhen");
    const look = appearance({ construction: both, placement, style });
    expect([look.k1, look.k2, look.A, look.B]).toEqual([{ hidden: true, color: "#ff0000", dashed: true }, { hidden: true }, { hidden: false, color: "#ff0000", dashed: true }, { hidden: false }]);
    expect(appearance({ construction: helpers, placement }).k1.hidden).toBe(true); // the default
  });
  it("renames and dissolves groups", () => {
    const sketch = { construction: helpers, placement, style };
    expect(tagsOf(sketch)).toEqual(["konstruktionshelfer", "Höhen", "leer"]);
    const { sketch: renamed, done } = renameTag(sketch, "konstruktionshelfer", "Hilfe");
    expect(done).toBe(true);
    expect(tagsOf(renamed)).toEqual(["Hilfe", "Höhen", "leer"]);
    expect(renamed.construction.steps.find((s) => s.id === "k1")!.tags).toEqual(["Hilfe"]);
    for (const [from, to] of [["leer", "Höhen"], ["leer", "a b"], ["none", "x"]]) expect(renameTag(sketch, from, to)).toEqual({ sketch, done: false });
    expect(removeTag(sketch, "konstruktionshelfer")).toEqual({ construction, placement, style: { "Höhen": style["Höhen"], leer: { hidden: false } } });
  });
  it("carries the style as CSS", () => {
    expect(styleFrom(styleSheet(style, 0.5))).toEqual(style);
    expect(styleFrom("")).toEqual(defaultStyle());
    expect(styleFrom(".tag-konstruktionshelfer{opacity:1}")).toEqual({ konstruktionshelfer: { hidden: false } });
    // As other programs may write it.
    expect(styleFrom("/* x */ .other{fill:red}\n.curve.tag-a , .point.tag-b{STROKE:rgb(255, 0, 16);stroke-dasharray:none;display:none !important}")).toEqual({
      ...defaultStyle(), a: { hidden: true, color: "#ff0010" }, b: { hidden: true, color: "#ff0010" },
    });
    // Nothing but colours gets into the CSS.
    expect(styleSheet({ a: { hidden: false, color: "red}</style>" } }, 1)).toBe(".tag-a { opacity: 1 }");
  });
  it("keeps instruction and look apart in the SVG", () => {
    const svg = toSvg(helpers, evaluate(helpers, placement), { frame: { x: -5, y: -5, w: 10, h: 10 }, style });
    expect(svg).toContain('class="curve tag-konstruktionshelfer"');
    expect(svg).toContain(".tag-konstruktionshelfer { display: none }");
    expect(svg.match(/<metadata.*<\/metadata>/)![0]).not.toMatch(/hidden|ff0000/);
  });
  it("takes an intersection defined already, in either order", () => {
    const sketch = { construction, placement };
    const step = construction.steps.find((s) => s.op === "intersect")!;
    if (step.op !== "intersect") throw new Error();
    const flipped = step.pick === 0 ? 1 : 0;
    const at = { x: 0, y: 0 };
    expect(withPoint(sketch, { kind: "intersection", of: step.of, pick: step.pick, at }).id).toBe(step.id);
    expect(withPoint(sketch, { kind: "intersection", of: [step.of[1], step.of[0]], pick: flipped, at }).id).toBe(step.id);
    expect(withPoint(sketch, { kind: "intersection", of: step.of, pick: flipped, at }).id).not.toBe(step.id);
  });
});

describe("procedures", () => {
  const { construction, placement } = triangle;
  it("finds inputs, steps and results of a group", () => {
    expect(procedureOf(tag(construction, ["C"], "x"), "x")).toEqual({ group: "x", inputs: ["A", "B"], steps: ["k1", "k2", "C"], tiles: [], results: ["C"] });
    // Free points in the group are inputs as well.
    expect(procedureOf(tag(construction, ["A", "B", "k1"], "x"), "x")).toEqual({ group: "x", inputs: ["A", "B"], steps: ["k1"], tiles: [], results: ["k1"] });
    expect(procedureOf(tag(construction, ["A"], "x"), "x").steps).toEqual([]);
  });
  it("can be applied to its own results, and be part of another", () => {
    const x = tag(construction, ["C"], "x");
    const once = apply({ construction: x, placement }, procedureOf(x, "x"), ["C", "B"]);
    const made = once.ids!.C;
    const values = evaluate(once.sketch.construction, placement);
    const [b, c, d] = ["B", "C", made].map((id) => values[id] as { x: number; y: number });
    for (const [p, q] of [[b, c], [c, d], [d, b]]) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeCloseTo(2, 9);
    const twice = tag(once.sketch.construction, ["C", made], "y");
    expect(procedureOf(twice, "y").inputs).toEqual(["A", "B"]);
    expect(procedureOf(once.sketch.construction, "x")).toEqual(procedureOf(x, "x")); // it does not grow
  });
});

describe("names of points", () => {
  it("are hidden by a rule of their own, and read back", () => {
    expect(namesSheet(true)).toBe("");
    expect(namesShownIn(namesSheet(false))).toBe(false);
    expect(namesShownIn(".name.tag-x { display: none }\n.name { fill: red }")).toBe(true);
    const svg = toSvg(triangle.construction, evaluate(triangle.construction, triangle.placement), { frame: { x: -4, y: -4, w: 8, h: 8 }, names: false });
    expect(svg).toContain(".name { display: none }");
    expect(namesShownIn(svg.match(/<style>([\s\S]*)<\/style>/)![1])).toBe(false);
  });
});
