import { describe, expect, it } from "vitest";
import { allTiles, defaultLook, emptyTileSet, nextTileGroupId, nextTileId, parseTiles, tileGroup, tilesSvg, validateTiles, type Tile, type TileSet } from "../../src/core/tile";
import { allLines, bandGroup, bandsSvg, emptyBandSet, nextBandGroupId, parseBands, validateBands, type BandLine } from "../../src/core/band";
import { emptyMosaic, identityMotion, mosaicBands, mosaicSvg, parseMosaic, placedBands, placedTiles, validateMosaic, withLibrary } from "../../src/core/mosaic";

const seg = { kind: "segment" as const };
const tri = (id: string, dx: number): Tile => ({ id, corners: [{ x: dx, y: 0 }, { x: dx + 10, y: 0 }, { x: dx, y: 10 }], edges: [seg, seg, seg], look: defaultLook() });
const line = (id: string, y: number): BandLine => ({ id, corners: [{ x: 0, y }, { x: 20, y }], edges: [seg], closed: false });

describe("composite tiles", () => {
  const g = tileGroup("KG1", [tri("K1", 0), { ...tri("K1", 20), look: { ...defaultLook(), fill: "#000000" } }]);
  const set: TileSet = { ...emptyTileSet(), tiles: [tri("K1", 0)], groups: [g] };
  it("parts named after the group, looks kept; ids unique among all", () => {
    expect(g.tiles.map((t) => t.id)).toEqual(["KG1-1", "KG1-2"]);
    expect(g.tiles[1].look.fill).toBe("#000000");
    expect(validateTiles(set)).toEqual([]);
    expect(allTiles(set)).toHaveLength(3);
    expect(nextTileId(set)).toBe("K2");
    expect(nextTileGroupId(set)).toBe("KG2");
    expect(validateTiles({ ...set, groups: [g, { id: "KG2", tiles: [tri("KG1-1", 0), tri("X", 5)] }] })).toContainEqual({ code: "duplicate-id", tile: 0, group: 1 });
    expect(validateTiles({ ...set, groups: [{ id: "KG3", tiles: [tri("Y", 0)] }] })).toContainEqual({ code: "too-few-parts", tile: -1, group: 0 });
  });
  it("saved and read back; drawn as a group of paths with their looks", () => {
    const svg = tilesSvg(set, "t");
    expect(svg).toMatch(/<g id="KG1" class="tile-group"><\/g>|<g id="KG1" class="tile-group">\n<path id="KG1-1" class="tile"/);
    expect(svg).toContain("#KG1-2 { fill: #000000");
    const json = svg.match(/<metadata id="tiler-tiles">([^<]*)<\/metadata>/)![1].replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    expect(parseTiles(JSON.parse(json))).toEqual({ ok: true, set });
    expect(parseTiles({ ...set, groups: {} }).ok).toBe(false);
  });
});

describe("composite bands", () => {
  const g = bandGroup("BG1", [line("B1", 0), line("B1", 5)]);
  const set = { ...emptyBandSet(), lines: [line("B1", 10)], groups: [g] };
  it("checked, read and drawn like lines", () => {
    expect(validateBands(set)).toEqual([]);
    expect(allLines(set)).toHaveLength(3);
    expect(nextBandGroupId(set)).toBe("BG2");
    expect(parseBands(JSON.parse(JSON.stringify(set)))).toEqual({ ok: true, set });
    expect(bandsSvg(set)).toContain('<g id="BG1" class="band-group">');
    expect(validateBands({ ...set, groups: [{ id: "BG1", lines: [line("Z", 0)] }] })).toContainEqual({ code: "too-few-parts", band: -1, group: 0 });
  });
});

describe("composite tiles and bands in the mosaic", () => {
  const kg = tileGroup("KG1", [tri("K1", 0), tri("K1", 20)]);
  const bg = bandGroup("BG1", [line("B1", 0), line("B1", 5)]);
  const { mosaic: lib, ids } = withLibrary(emptyMosaic(), { tiles: [tri("KG1", 50)], tileGroups: [kg], bandGroups: [bg] });
  it("in the library under a free id, parts renamed after it", () => {
    expect(ids).toEqual(["KG1", "KG1-2", "BG1"]);
    expect(lib.tileGroups![0].tiles.map((t) => t.id)).toEqual(["KG1-2-1", "KG1-2-2"]);
    expect(validateMosaic(lib)).toEqual([]);
  });
  it("placed as one: all parts moved, with the id of the placement", () => {
    const doc = { ...lib, placements: [{ id: "P1", item: "KG1-2", motion: { ...identityMotion(), e: 100 } }, { id: "P2", item: "BG1", motion: identityMotion() }] };
    const tiles = placedTiles(doc);
    expect(tiles).toHaveLength(2);
    expect(tiles.every((t) => t.id === "P1")).toBe(true);
    expect(tiles[1].corners[0]).toEqual({ x: 120, y: 0 });
    expect(placedBands(doc)).toHaveLength(2);
    expect(mosaicBands(doc).strands).toHaveLength(2);
    const svg = mosaicSvg(doc);
    expect(svg).toContain('<g id="tile-KG1-2"><path class="tile tile-KG1-2-1"');
    expect(svg).toMatch(/<use id="P1" href="#tile-KG1-2" xlink:href="#tile-KG1-2" transform=/);
    const json = svg.match(/<metadata id="tiler-mosaic">([^<]*)<\/metadata>/)![1].replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    expect(parseMosaic(JSON.parse(json))).toEqual({ ok: true, mosaic: doc });
    expect(validateMosaic({ ...doc, placements: [{ id: "P1", item: "nix", motion: identityMotion() }] })).toContainEqual({ code: "unknown-item", placement: 0, item: "nix" });
  });
});

describe("clearing the library", async () => {
  const { withLibraryCleared } = await import("../../src/core/mosaic");
  it("keeps what is placed, also a composite one", () => {
    const kg = tileGroup("KG1", [tri("K1", 0), tri("K1", 20)]);
    const { mosaic } = withLibrary(emptyMosaic(), { tiles: [tri("K1", 0), tri("K2", 0)], bands: [line("B1", 0)], tileGroups: [kg] });
    const doc = { ...mosaic, placements: [{ id: "P1", item: "KG1", motion: identityMotion() }] };
    const cleared = withLibraryCleared(doc);
    expect(cleared.library).toEqual([]);
    expect(cleared.bands).toEqual([]);
    expect(cleared.tileGroups!.map((g) => g.id)).toEqual(["KG1"]);
    expect(validateMosaic(cleared)).toEqual([]);
    // nothing placed: all of it gone
    const empty = withLibraryCleared(mosaic);
    expect([empty.library, empty.bands, empty.tileGroups]).toEqual([[], [], undefined]);
  });
});

describe("the rapport fitted where its copy joins the mosaic", async () => {
  const { translationSnap } = await import("../../src/core/mosaic");
  const corners = [{ x: 0, y: 0 }, { x: 40, y: 40 }, { x: 40, y: 0 }];
  it("moves a corner exactly onto another", () => {
    expect(translationSnap(corners, { x: 7, y: 3 }, { x: 46, y: 5 }, 3)).toEqual({ x: 47, y: 3 });
    expect(translationSnap(corners, { x: 7, y: 3 }, { x: 46.5, y: 42 }, 3)).toEqual({ x: 47, y: 43 });
  });
  it("is free, where none lies within reach", () => {
    expect(translationSnap(corners, { x: 7, y: 3 }, { x: 30, y: 20 }, 3)).toBeNull();
  });
});

describe("the seam of the rapport", async () => {
  const { seamOf } = await import("../../src/core/mosaic");
  const seg = { kind: "segment" as const };
  const diag = (id: string, a: { x: number; y: number }, b: { x: number; y: number }) => ({ id, corners: [a, b], edges: [seg], closed: false });
  const doc = {
    ...emptyMosaic(),
    bands: [diag("B1", { x: 0, y: 0 }, { x: 40, y: 40 }), diag("B2", { x: 40, y: 0 }, { x: 0, y: 40 })],
    placements: [{ id: "P1", item: "B1", motion: identityMotion() }, { id: "P2", item: "B2", motion: identityMotion() }],
  };
  it("loose ends go on where a copy's end lies on them", () => {
    const fits = seamOf({ ...doc, rapport: { origin: { x: 0, y: 0 }, a: { x: 40, y: 0 }, b: { x: 0, y: 40 } } });
    expect(fits.map((e) => e.joined)).toEqual([true, true, true, true]);
    const wide = seamOf({ ...doc, rapport: { origin: { x: 0, y: 0 }, a: { x: 50, y: 0 }, b: { x: 0, y: 50 } } });
    expect(wide.map((e) => e.joined)).toEqual([false, false, false, false]);
    expect(seamOf(doc).every((e) => !e.joined)).toBe(true);
  });
});
