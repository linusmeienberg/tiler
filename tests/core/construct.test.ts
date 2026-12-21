import { describe, expect, it } from "vitest";
import {
  clipLine, emptyConstruction, evaluate, freePoints, nextId, parseConstruction, placementFrom, remove, toSvg, validate, withDependents,
  type Construction, type Placement, type Step, type Values,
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
