import { describe, expect, it } from "vitest";
import {
  applyMotion, emptyMosaic, mosaicBands, withAlternation, withCrossingTurned, identityMotion, isMotion, mirrored, mosaicBounds, mosaicSvg, movedTile, nextPlacementId, parseMosaic, placedTiles, snapPlacement, turned, validateMosaic, withLibrary,
  type MosaicDoc, type Motion, type Placement,
} from "../../src/core/mosaic";
import { tileContains, type Tile } from "../../src/core/tile";
import type { BandLine } from "../../src/core/band";

interface Fixture { title: string; mosaic: MosaicDoc; placement: Placement; radius: number; expected: { motion: Motion } }
const fixtures = Object.values(import.meta.glob<Fixture>("../fixtures/mosaic/*.json", { eager: true, import: "default" }));
const close = (m: Motion, n: Motion): void => (["a", "b", "c", "d", "e", "f"] as const).forEach((k) => expect(m[k]).toBeCloseTo(n[k], 12));

describe("mosaic fixtures", () => {
  it("are found", () => expect(fixtures.length).toBeGreaterThan(1));
  it.each(fixtures.map((f) => [f.title, f] as const))("%s", (_, f) => {
    expect(validateMosaic(f.mosaic)).toEqual([]);
    close(snapPlacement(f.mosaic, f.placement, [], f.radius).motion, f.expected.motion);
  });
});

const square = fixtures[0].mosaic.library[0];
const half: Tile = { id: "H", corners: [{ x: 0, y: 0 }, { x: 10, y: 0 }], edges: [{ kind: "segment" }, { kind: "arc", center: { x: 5, y: 0 }, clockwise: true }], look: square.look };

describe("mosaics", () => {
  it("motions: turned, mirrored, checked", () => {
    const m = turned(identityMotion(), Math.PI / 2, { x: 1, y: 1 });
    const p = applyMotion(m, { x: 2, y: 1 });
    expect(p.x).toBeCloseTo(1);
    expect(p.y).toBeCloseTo(2);
    expect(applyMotion(mirrored(identityMotion(), { x: 3, y: 0 }), { x: 1, y: 5 })).toEqual({ x: 5, y: 5 });
    expect(isMotion({ a: 2, b: 0, c: 0, d: 1, e: 0, f: 0 })).toBe(false);
  });
  it("a mirror turns the arcs round: the half disc stays a half disc", () => {
    expect(tileContains(half, { x: 5, y: 2 })).toBe(true);
    const back = movedTile(half, mirrored(identityMotion(), { x: 0, y: 0 }));
    expect(tileContains(back, { x: -5, y: 2 })).toBe(true);
    expect(tileContains(back, { x: -5, y: -2 })).toBe(false);
  });
  it("snaps arcs too: the tangent of an arc lines up with an edge", () => {
    const doc: MosaicDoc = { ...emptyMosaic(), library: [square, half], placements: [{ id: "P1", item: "Q", motion: identityMotion() }] };
    // The half disc's corner (0, 0) near the square's corner (0, 0), turned a little: its arc leaves that corner downwards,
    // as the square's edge to (0, 10) does – it is turned back exactly.
    const near: Placement = { id: "P2", item: "H", motion: turned({ ...identityMotion(), e: 0.3, f: 0.2 }, 0.05, { x: 0.3, y: 0.2 }) };
    close(snapPlacement(doc, near, [], 1).motion, identityMotion());
    // Where no edge goes the same way, it is only moved.
    const below: Placement = { id: "P2", item: "H", motion: turned({ ...identityMotion(), e: 10.3, f: 10.2 }, 0.05, { x: 10.3, y: 10.2 }) };
    const s = snapPlacement(doc, below, [], 1);
    expect([s.motion.e, s.motion.f]).toEqual([10, 10]);
    expect(s.motion.b).toBeCloseTo(Math.sin(0.05), 12);
  });
  it("a band with several loose ends: all of them that come near join, turned and moved as one", () => {
    const bar: BandLine = { id: "B", corners: [{ x: 0, y: 0 }, { x: 10, y: 0 }], edges: [{ kind: "segment" }], closed: false };
    const down: BandLine = { id: "C", corners: [{ x: 0, y: 0 }, { x: 0, y: 10 }], edges: [{ kind: "segment" }], closed: false };
    const doc: MosaicDoc = { ...emptyMosaic(), bands: [bar, down], placements: [{ id: "P1", item: "B", motion: identityMotion() }, { id: "P2", item: "B", motion: { ...identityMotion(), f: 10 } }] };
    // the line down, a little turned and beside: both its ends near the right ends of the bars
    const near: Placement = { id: "P3", item: "C", motion: turned({ ...identityMotion(), e: 10.3, f: 0.2 }, 0.04, { x: 10.3, y: 0.2 }) };
    const s = snapPlacement(doc, near, [], 1);
    close(s.motion, { ...identityMotion(), e: 10 });
    // one end only near (the bars too far apart): only that one, and it keeps its turn where no edge lies along
    const apart: MosaicDoc = { ...doc, placements: [doc.placements[0], { id: "P2", item: "B", motion: { ...identityMotion(), f: 13 } }] };
    const one = snapPlacement(apart, near, [], 1);
    expect([one.motion.e, one.motion.f]).toEqual([10, 0]);
    // an end that would only fit with the others turned too far is left out
    const crooked: MosaicDoc = { ...doc, placements: [doc.placements[0], { id: "P2", item: "B", motion: { ...identityMotion(), e: 0.9, f: 10 } }] };
    const two = snapPlacement(crooked, near, [], 1);
    expect([two.motion.e, two.motion.f]).toEqual([10, 0]);
  });
  it("loose ends join copies of the rapport too", () => {
    const bar: BandLine = { id: "B", corners: [{ x: 0, y: 0 }, { x: 10, y: 0 }], edges: [{ kind: "segment" }], closed: false };
    const down: BandLine = { id: "C", corners: [{ x: 0, y: 0 }, { x: 0, y: 10 }], edges: [{ kind: "segment" }], closed: false };
    // one bar; its copy 10 down is the other end's partner
    const doc: MosaicDoc = { ...emptyMosaic(), bands: [bar, down], placements: [{ id: "P1", item: "B", motion: identityMotion() }], rapport: { origin: { x: 0, y: 0 }, a: { x: 30, y: 0 }, b: { x: 0, y: 10 } } };
    const near: Placement = { id: "P3", item: "C", motion: turned({ ...identityMotion(), e: 10.3, f: 0.2 }, 0.04, { x: 10.3, y: 0.2 }) };
    close(snapPlacement(doc, near, [], 1).motion, { ...identityMotion(), e: 10 });
  });
  it("adds tiles to the library under free ids, and numbers placements", () => {
    const { mosaic, ids } = withLibrary(withLibrary(emptyMosaic(), { tiles: [square] }).mosaic, { tiles: [square, half], bands: [{ id: "Q", corners: [{ x: 0, y: 0 }, { x: 5, y: 0 }], edges: [{ kind: "segment" }], closed: false }] });
    expect(ids).toEqual(["Q-2", "H", "Q-3"]);
    expect(mosaic.library.map((t) => t.id)).toEqual(["Q", "Q-2", "H"]);
    expect(mosaic.bands.map((t) => t.id)).toEqual(["Q-3"]);
    expect(nextPlacementId(fixtures[0].mosaic)).toBe("P2");
  });
  it("reads only mosaics, and checks them", () => {
    expect(parseMosaic({ format: "x" })).toEqual({ ok: false, problems: [{ code: "not-a-mosaic", placement: -1 }] });
    expect(parseMosaic(JSON.parse(JSON.stringify(fixtures[0].mosaic)))).toEqual({ ok: true, mosaic: fixtures[0].mosaic });
    const bad = { ...fixtures[0].mosaic, placements: [{ id: "P1", item: "X", motion: { a: 2, b: 0, c: 0, d: 1, e: 0, f: 0 } }], rapport: { origin: { x: 0, y: 0 }, a: { x: 1, y: 0 }, b: { x: 2, y: 0 } } };
    expect(validateMosaic(bad).map((p) => p.code)).toEqual(["unknown-item", "not-a-motion", "bad-rapport"]);
  });
  it("as SVG: tiles once in defs, placements as uses, copies of the rapport around", () => {
    const doc: MosaicDoc = { ...fixtures[0].mosaic, placements: [...fixtures[0].mosaic.placements, { id: "P2", item: "Q", motion: { ...identityMotion(), e: 10 } }], rapport: { origin: { x: 0, y: 0 }, a: { x: 20, y: 0 }, b: { x: 0, y: 10 } } };
    const svg = mosaicSvg(doc, { title: "Zwei", repeat: 1 });
    const order = [...svg.matchAll(/<(title|metadata|style|defs|path id="tile-Q"|g id="mosaic"|use id="P2"|g id="rapport-copies")/g)].map((m) => m[1]);
    expect(order).toEqual(["title", "metadata", "style", "defs", 'path id="tile-Q"', 'g id="mosaic"', 'use id="P2"', 'g id="rapport-copies"']);
    expect(svg.match(/ href="#mosaic"/g)!.length).toBe(8);
    expect(svg).toContain('viewBox="-21.8 -11.8 63.6 33.6"');
    expect(mosaicBounds(doc)).toEqual({ x: 0, y: 0, w: 20, h: 10 });
    expect(placedTiles(doc).map((t) => t.id)).toEqual(["P1", "P2"]);
  });
  it("band lines are placed and snapped; joined into strands across the rapport; a crossing decided once for all its copies", () => {
    const bar: BandLine = { id: "B", corners: [{ x: 0, y: 5 }, { x: 10, y: 5 }], edges: [{ kind: "segment" }], closed: false };
    const down: BandLine = { id: "D", corners: [{ x: 5, y: 0 }, { x: 5, y: 10 }], edges: [{ kind: "segment" }], closed: false };
    const doc: MosaicDoc = { ...emptyMosaic(), library: [square], bands: [bar, down], placements: [{ id: "P1", item: "Q", motion: identityMotion() }, { id: "P2", item: "B", motion: identityMotion() }] };
    // A line's end snaps onto a corner of the square.
    const s = snapPlacement(doc, { id: "P3", item: "B", motion: { ...identityMotion(), e: 10.3, f: -5.2 } }, [], 1);
    expect([s.motion.e, s.motion.f]).toEqual([10, -5]);
    // With a rapport of 10 × 10, the bar and the line down are endless lines crossing once per cell.
    const grid: MosaicDoc = { ...doc, placements: [...doc.placements, { id: "P3", item: "D", motion: identityMotion() }], rapport: { origin: { x: 0, y: 0 }, a: { x: 10, y: 0 }, b: { x: 0, y: 10 } } };
    const { strands, crossings } = mosaicBands(grid, 1);
    expect(strands.length).toBe(6); // three rows and three columns, each joined over three cells
    expect(crossings.length).toBe(9);
    // The default: the bar (direction 0) over; turned once, it is under at every copy.
    expect(crossings.every((c) => c.directions[c.over] === 0)).toBe(true);
    const turned = withCrossingTurned(grid, { x: 15, y: 5 }, 1);
    expect(turned.choices).toEqual([{ at: { x: 5, y: 5 }, over: Math.PI / 2 }]);
    expect(mosaicBands(turned, 1).crossings.every((c) => Math.abs(c.directions[c.over] - Math.PI / 2) < 1e-12)).toBe(true);
    expect(withCrossingTurned(grid, { x: 100, y: 100 }, 1)).toBe(grid);
    // A proposal: one decision per crossing of the cell.
    expect(withAlternation(grid).choices.length).toBe(1);
    const svg = mosaicSvg(turned, { repeat: 1 });
    expect(svg).toMatch(/<clipPath id="band-region">[\s\S]*<g id="rapport-copies">[\s\S]*<g id="bands" clip-path="url\(#band-region\)">[\s\S]*<g id="band-crossings">\s*<g id="crossing-1">/);
    expect(parseMosaic(JSON.parse(JSON.stringify(turned)))).toEqual({ ok: true, mosaic: turned });
  });
});
