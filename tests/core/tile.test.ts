import { describe, expect, it } from "vitest";
import { arcThrough, defaultLook, emptyTileSet, nextTileId, parseTiles, tileBounds, tileContains, tileOutline, tilePath, tilesSvg, validateTiles, type Tile, type TileSet, type Vec } from "../../src/core/tile";

interface Fixture { title: string; set: TileSet; expected: { problems: unknown[]; paths?: string[]; inside?: Vec[]; outside?: Vec[] } }
const fixtures = Object.values(import.meta.glob<Fixture>("../fixtures/tiles/*.json", { eager: true, import: "default" }));
const arch = fixtures.find((f) => f.title.startsWith("A gothic arch"))!;

describe("tile fixtures", () => {
  it("are found", () => expect(fixtures.length).toBeGreaterThan(1));
  it.each(fixtures.map((f) => [f.title, f] as const))("%s", (_, f) => {
    expect(validateTiles(f.set)).toEqual(f.expected.problems);
    if (f.expected.paths) expect(f.set.tiles.map(tilePath)).toEqual(f.expected.paths);
    for (const p of f.expected.inside ?? []) expect(tileContains(f.set.tiles[0], p)).toBe(true);
    for (const p of f.expected.outside ?? []) expect(tileContains(f.set.tiles[0], p)).toBe(false);
    expect(parseTiles(JSON.parse(JSON.stringify(f.set))).ok).toBe(f.expected.problems.length === 0);
  });
});

describe("tiles", () => {
  const [k1] = arch.set.tiles;
  it("read only what is a set", () => {
    expect(parseTiles({ format: "x" })).toEqual({ ok: false, problems: [{ code: "not-a-tile-set", tile: -1 }] });
    expect(parseTiles({ ...emptyTileSet(), tiles: [{ id: "K1" }] })).toEqual({ ok: false, problems: [{ code: "bad-tile", tile: 0 }] });
    expect(parseTiles(emptyTileSet())).toEqual({ ok: true, set: emptyTileSet() });
  });
  it("outline, bounds and the next id", () => {
    const poly = tileOutline(k1, Math.PI / 6);
    expect(poly.length).toBe(3 + 1 + 1); // each arc of 60° in two pieces
    const b = tileBounds([k1])!;
    expect(b.x).toBeCloseTo(0);
    expect(b.w).toBeCloseTo(2);
    expect(b.h).toBeCloseTo(Math.sqrt(3));
    expect(tileBounds([])).toBeNull();
    expect(nextTileId(arch.set)).toBe("K2");
  });
  it("a full circle: two corners, a segment and the arc around", () => {
    const disc: Tile = { id: "K1", corners: [{ x: -1, y: 0 }, { x: 1, y: 0 }], edges: [{ kind: "segment" }, { kind: "arc", center: { x: 0, y: 0 }, clockwise: true }], look: defaultLook() };
    expect(validateTiles({ ...emptyTileSet(), tiles: [disc] })).toEqual([]);
    expect(tileContains(disc, { x: 0, y: 0.5 })).toBe(true); // clockwise from (1, 0): through y > 0
    expect(tileContains(disc, { x: 0, y: -0.5 })).toBe(false);
  });
  it("takes the arc on the side asked for", () => {
    const c = { x: 0, y: 0 };
    expect(arcThrough(c, { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 })).toEqual({ kind: "arc", center: c, clockwise: true });
    expect(arcThrough(c, { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: -1 })).toEqual({ kind: "arc", center: c, clockwise: false });
  });
  it("as SVG: title, metadata, style per tile, the paths in a group", () => {
    const svg = tilesSvg(arch.set, "Bogen");
    const order = [...svg.matchAll(/<(title|metadata|style|g id="tiles"|path id="K1")/g)].map((m) => m[1]);
    expect(order).toEqual(["title", "metadata", "style", 'g id="tiles"', 'path id="K1"']);
    expect(svg).toContain("#K1 { fill: #fde9c3; stroke: #1c1917; stroke-dasharray: none }");
    const json = svg.match(/<metadata id="tiler-tiles">([^<]*)<\/metadata>/)![1].replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    expect(parseTiles(JSON.parse(json))).toEqual({ ok: true, set: arch.set });
  });
});
