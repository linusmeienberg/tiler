import { describe, expect, it } from "vitest";
import { bandBounds, bandCrossings, bandDistance, bandLength, bandPath, bandPiece, bandsSvg, defaultBandLook, emptyBandSet, nextBandId, parseBands, validateBands, withCrossingTurned, type Band, type BandSet, type Crossing } from "../../src/core/band";

interface Fixture { title: string; set: BandSet; expected: { problems: unknown[]; crossings: (Crossing & { over: 0 | 1 })[] } }
const fixtures = Object.values(import.meta.glob<Fixture>("../fixtures/bands/*.json", { eager: true, import: "default" }));
const rings = fixtures.find((f) => f.title.startsWith("Two square rings"))!;

const near = (actual: unknown, expected: unknown): void => {
  if (typeof expected === "number") expect(actual).toBeCloseTo(expected, 9);
  else if (expected && typeof expected === "object") for (const [k, v] of Object.entries(expected)) near((actual as Record<string, unknown>)[k], v);
  else expect(actual).toBe(expected);
};

describe("band fixtures", () => {
  it("are found", () => expect(fixtures.length).toBeGreaterThan(1));
  it.each(fixtures.map((f) => [f.title, f] as const))("%s", (_, f) => {
    expect(validateBands(f.set)).toEqual(f.expected.problems);
    const c = bandCrossings(f.set);
    expect(c.length).toBe(f.expected.crossings.length);
    near(c, f.expected.crossings);
    expect(parseBands(JSON.parse(JSON.stringify(f.set)))).toEqual({ ok: true, set: f.set });
  });
});

describe("bands", () => {
  const look = defaultBandLook(2);
  it("are checked", () => {
    const open: Band = { id: "B1", corners: [{ x: 0, y: 0 }, { x: 10, y: 0 }], edges: [{ kind: "segment" }], closed: false, look };
    const set = (...bands: Band[]): BandSet => ({ ...emptyBandSet(), bands });
    expect(validateBands(set(open))).toEqual([]);
    expect(validateBands(set({ ...open, edges: [] }))).toEqual([{ code: "edge-count", band: 0 }]);
    expect(validateBands(set({ ...open, corners: [{ x: 0, y: 0 }, { x: 0, y: 0 }] }))).toEqual([{ code: "same-corners", band: 0 }]);
    expect(validateBands(set({ ...open, look: { ...look, width: 0 } }))).toEqual([{ code: "bad-look", band: 0 }]);
    expect(validateBands(set(open, open))).toEqual([{ code: "duplicate-id", band: 1 }]);
    expect(parseBands({ format: "x" })).toEqual({ ok: false, problems: [{ code: "not-a-band-set", band: -1 }] });
    expect(nextBandId(set(open))).toBe("B2");
  });
  it("lengths, distance, bounds, exact pieces", () => {
    const arc: Band = { id: "B1", corners: [{ x: 10, y: 0 }, { x: -10, y: 0 }], edges: [{ kind: "arc", center: { x: 0, y: 0 }, clockwise: true }], closed: false, look };
    expect(bandLength(arc)).toBeCloseTo(10 * Math.PI, 12);
    expect(bandPath(arc)).toBe("M10 0A10 10 0 0 1 -10 0");
    // The middle quarter: from 45° to 135°, a true arc.
    expect(bandPiece(arc, (10 * Math.PI) / 4, (30 * Math.PI) / 4)).toBe("M7.071067812 7.071067812A10 10 0 0 1 -7.071067812 7.071067812");
    expect(bandDistance(arc, { x: 0, y: 12 })).toBeCloseTo(2, 1);
    const b = bandBounds([arc])!;
    expect([b.x, b.y, b.w, b.h].map((v) => +v.toFixed(6))).toEqual([-11, -1, 22, 12]);
  });
  it("turning a crossing turns the others along the bands", () => {
    const [c1] = bandCrossings(rings.set);
    const turned = withCrossingTurned(rings.set, c1.at, 1);
    expect(turned.choices).toEqual([{ at: c1.at, over: c1.places[1 - c1.over] }]);
    expect(bandCrossings(turned).map((c) => c.over)).toEqual([1, 0]);
    expect(withCrossingTurned(rings.set, { x: 100, y: 100 }, 1)).toBe(rings.set);
  });
  it("as SVG: metadata, style per band, center lines in defs, bands twice, the crossings over them", () => {
    const svg = bandsSvg(rings.set, "Ringe");
    const order = [...svg.matchAll(/<(title|metadata|style|defs|path id="B1"|g id="bands"|g id="crossings"|g id="crossing-1")/g)].map((m) => m[1]);
    expect(order).toEqual(["title", "metadata", "style", "defs", 'path id="B1"', 'g id="bands"', 'g id="crossings"', 'g id="crossing-1"']);
    expect(svg).toContain(".fill.band-B1 { stroke: #fef3c7; stroke-width: 1.6 }");
    expect(svg.match(/<g id="crossing-/g)!.length).toBe(2);
  });
});
