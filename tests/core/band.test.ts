import { describe, expect, it } from "vitest";
import { alternated, bandBounds, bandDistance, bandLength, bandPath, bandPiece, bandsSvg, crossingsOf, emptyBandSet, joinStrands, nextBandId, parseBands, validateBands, type BandLine, type BandSet } from "../../src/core/band";

interface Fixture { title: string; lines: BandLine[]; expected: { strands: { closed: boolean; corners: number }[]; crossings: { at: { x: number; y: number } }[] } }
const fixtures = Object.values(import.meta.glob<Fixture>("../fixtures/bands/*.json", { eager: true, import: "default" }));
const set = (...lines: BandLine[]): BandSet => ({ ...emptyBandSet(), lines });

describe("band fixtures", () => {
  it("are found", () => expect(fixtures.length).toBeGreaterThan(1));
  it.each(fixtures.map((f) => [f.title, f] as const))("%s", (_, f) => {
    expect(validateBands(set(...f.lines))).toEqual([]);
    const strands = joinStrands(f.lines);
    expect(strands.map((s) => ({ closed: s.closed, corners: s.corners.length }))).toEqual(f.expected.strands);
    const crossings = crossingsOf(strands);
    expect(crossings.length).toBe(f.expected.crossings.length);
    f.expected.crossings.forEach((e, i) => {
      expect(crossings[i].at.x).toBeCloseTo(e.at.x, 9);
      expect(crossings[i].at.y).toBeCloseTo(e.at.y, 9);
    });
    expect(parseBands(JSON.parse(JSON.stringify(set(...f.lines))))).toEqual({ ok: true, set: set(...f.lines) });
  });
});

describe("band lines", () => {
  const open: BandLine = { id: "B1", corners: [{ x: 0, y: 0 }, { x: 10, y: 0 }], edges: [{ kind: "segment" }], closed: false };
  it("are checked", () => {
    expect(validateBands(set(open))).toEqual([]);
    expect(validateBands(set({ ...open, edges: [] }))).toEqual([{ code: "edge-count", band: 0 }]);
    expect(validateBands(set({ ...open, corners: [{ x: 0, y: 0 }, { x: 0, y: 0 }] }))).toEqual([{ code: "same-corners", band: 0 }]);
    expect(validateBands(set(open, open))).toEqual([{ code: "duplicate-id", band: 1 }]);
    expect(parseBands({ format: "x" })).toEqual({ ok: false, problems: [{ code: "not-a-band-set", band: -1 }] });
    expect(nextBandId(set(open))).toBe("B2");
  });
  it("lengths, distance, bounds, exact pieces", () => {
    const arc: BandLine = { id: "B1", corners: [{ x: 10, y: 0 }, { x: -10, y: 0 }], edges: [{ kind: "arc", center: { x: 0, y: 0 }, clockwise: true }], closed: false };
    expect(bandLength(arc)).toBeCloseTo(10 * Math.PI, 12);
    expect(bandPath(arc)).toBe("M10 0A10 10 0 0 1 -10 0");
    expect(bandPiece(arc, (10 * Math.PI) / 4, (30 * Math.PI) / 4)).toBe("M7.071067812 7.071067812A10 10 0 0 1 -7.071067812 7.071067812");
    expect(bandDistance(arc, { x: 0, y: 12 })).toBeCloseTo(2, 1);
    const b = bandBounds([arc], 2)!;
    expect([b.x, b.y, b.w, b.h].map((v) => +v.toFixed(6))).toEqual([-11, -1, 22, 12]);
  });
  it("joins pieces turned either way, and arcs turned round", () => {
    const arc: BandLine = { id: "B2", corners: [{ x: 0, y: 10 }, { x: 10, y: 0 }], edges: [{ kind: "arc", center: { x: 0, y: 0 }, clockwise: false }], closed: false };
    const [s] = joinStrands([open, arc]);
    // Grown at its end by the arc turned round: from (10, 0) back to (0, 10), clockwise now.
    expect(s.corners).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }]);
    expect(s.edges[1]).toEqual({ kind: "arc", center: { x: 0, y: 0 }, clockwise: true });
  });
  it("where four ends meet, strands go straight on and cross", () => {
    const l = (id: string, a: number[], b: number[]): BandLine => ({ id, corners: [{ x: a[0], y: a[1] }, { x: b[0], y: b[1] }], edges: [{ kind: "segment" }], closed: false });
    const s = joinStrands([l("A", [0, 0], [10, 10]), l("B", [20, 0], [10, 10]), l("A2", [10, 10], [20, 20]), l("B2", [10, 10], [0, 20])]);
    expect(s.map((x) => x.corners.map((p) => [p.x, p.y]))).toEqual([[[0, 0], [10, 10], [20, 20]], [[20, 0], [10, 10], [0, 20]]]);
    expect(crossingsOf(s).length).toBe(1);
  });
  it("the fixed rule, and alternation along strands", () => {
    const [ring, line] = joinStrands(fixtures.find((f) => f.title.startsWith("Pieces"))!.lines);
    const c = crossingsOf([ring, line]);
    // The smaller direction over: the line (about 18° and 0.32 rad) over the ring's sides (90°).
    expect(c.map((x) => x.places[x.over].band)).toEqual(["S2", "S2"]);
    expect(alternated([ring, line], c).map((k, i) => c[i].places[k].band).sort()).toEqual(["S1", "S2"]);
    expect(crossingsOf([ring, line], () => 0).map((x) => x.over)).toEqual([0, 0]);
  });
  it("as SVG: flat lines, metadata", () => {
    const svg = bandsSvg(set(open), "Linie");
    expect([...svg.matchAll(/<(title|metadata|style|g id="bands"|path id="B1" class="band-line")/g)].map((m) => m[1])).toEqual(["title", "metadata", "style", 'g id="bands"', 'path id="B1" class="band-line"']);
  });
});
