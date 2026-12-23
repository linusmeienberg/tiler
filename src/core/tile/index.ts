/**
 * Tiles: public functions.
 *
 * A tile is a closed outline of segments and circular arcs with exactly given corners, and its look. Tiles are made in the
 * view Parkettierung and saved as sets, as ».tile.svg« files: a drawing of the tiles with the set as JSON in its metadata.
 * All functions are pure: plain data in, plain data out, no hidden state and no exceptions.
 */
import type { Frame, Tile, TileEdge, TileGroup, TileLook, TileParseResult, TileProblem, TileSet, Vec } from "./types";
import * as geometry from "./geometry";

export type * from "./types";

/** An empty set. */
export function emptyTileSet(): TileSet {
  return { format: "tiler-tiles", version: 1, tiles: [] };
}

/** All tiles of a set as they lie: its tiles, and the parts of its composite tiles. */
export function allTiles(set: TileSet): Tile[] {
  return [...set.tiles, ...(set.groups ?? []).flatMap((g) => g.tiles)];
}

/** A composite tile of copies of `parts` (their looks kept), its parts named after it: `id-1`, `id-2`, …. */
export function tileGroup(id: string, parts: Tile[]): TileGroup {
  return { id, tiles: parts.map((t, i) => ({ ...t, id: `${id}-${i + 1}` })) };
}

/** The look of a new tile: a light fill and a dark outline. */
export function defaultLook(): TileLook {
  return { fill: "#fde9c3", stroke: "#1c1917", line: "solid" };
}

const ID = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const COLOR = /^#[0-9a-f]{6}$/i;

/**
 * Check a set: ids well-formed and unique (those of tiles, composite tiles and their parts together), as many edges as
 * corners, at least three corners (two, if an edge is an arc), no edge from a corner to itself, the corners of an arc at
 * the same distance from its center, and the look as `TileLook` says; a composite tile with at least two parts, each a
 * tile so. An empty list: it is valid. Whether tiles overlap or fit together is not checked.
 */
export function validateTiles(set: TileSet): TileProblem[] {
  const problems: TileProblem[] = [];
  const seen = new Set<string>();
  const check = (t: Tile, i: number, group?: number): void => {
    const at = group === undefined ? { tile: i } : { tile: i, group };
    if (!ID.test(t.id)) problems.push({ code: "bad-id", ...at });
    if (seen.has(t.id)) problems.push({ code: "duplicate-id", ...at });
    seen.add(t.id);
    const { fill, stroke, line } = t.look;
    if (![fill, stroke].every((c) => c === null || COLOR.test(c)) || !["solid", "dashed", "dotted"].includes(line)) problems.push({ code: "bad-look", ...at });
    for (const code of geometry.problemsOf(t)) problems.push({ code, ...at });
  };
  set.tiles.forEach((t, i) => check(t, i));
  (set.groups ?? []).forEach((g, k) => {
    if (!ID.test(g.id)) problems.push({ code: "bad-id", tile: -1, group: k });
    if (seen.has(g.id)) problems.push({ code: "duplicate-id", tile: -1, group: k });
    seen.add(g.id);
    if (g.tiles.length < 2) problems.push({ code: "too-few-parts", tile: -1, group: k });
    g.tiles.forEach((t, i) => check(t, i, k));
  });
  return problems;
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const vec = (p: unknown): Vec | null => (isObject(p) && isNum(p.x) && isNum(p.y) ? { x: p.x, y: p.y } : null);

function readEdge(e: unknown): TileEdge | null {
  if (!isObject(e)) return null;
  if (e.kind === "segment") return { kind: "segment" };
  const center = vec(e.center);
  return e.kind === "arc" && center && typeof e.clockwise === "boolean" ? { kind: "arc", center, clockwise: e.clockwise } : null;
}

function readTile(t: unknown): Tile | null {
  if (!isObject(t) || typeof t.id !== "string" || !Array.isArray(t.corners) || !Array.isArray(t.edges) || !isObject(t.look)) return null;
  const corners = t.corners.map(vec);
  const edges = t.edges.map(readEdge);
  const { fill, stroke, line } = t.look;
  const color = (c: unknown): c is string | null => c === null || typeof c === "string";
  if (corners.some((c) => !c) || edges.some((e) => !e) || !color(fill) || !color(stroke) || typeof line !== "string") return null;
  return { id: t.id, corners: corners as Vec[], edges: edges as TileEdge[], look: { fill, stroke, line: line as TileLook["line"] } };
}

function readGroup(g: unknown): TileGroup | null {
  if (!isObject(g) || typeof g.id !== "string" || !Array.isArray(g.tiles)) return null;
  const tiles = g.tiles.map(readTile);
  return tiles.every((t) => t) ? { id: g.id, tiles: tiles as Tile[] } : null;
}

/** Read a set from parsed JSON (the metadata of a ».tile.svg«) and check it. */
export function parseTiles(data: unknown): TileParseResult {
  if (!isObject(data) || data.format !== "tiler-tiles" || data.version !== 1 || !Array.isArray(data.tiles)) return { ok: false, problems: [{ code: "not-a-tile-set", tile: -1 }] };
  if (data.groups !== undefined && !Array.isArray(data.groups)) return { ok: false, problems: [{ code: "not-a-tile-set", tile: -1 }] };
  const tiles = data.tiles.map(readTile);
  const groups = ((data.groups as unknown[] | undefined) ?? []).map(readGroup);
  const bad = [...tiles.flatMap((t, i): TileProblem[] => (t ? [] : [{ code: "bad-tile", tile: i }])), ...groups.flatMap((g, k): TileProblem[] => (g ? [] : [{ code: "bad-tile", tile: -1, group: k }]))];
  if (bad.length) return { ok: false, problems: bad };
  const set: TileSet = { format: "tiler-tiles", version: 1, tiles: tiles as Tile[], ...(groups.length ? { groups: groups as TileGroup[] } : {}) };
  const problems = validateTiles(set);
  return problems.length ? { ok: false, problems } : { ok: true, set };
}

/** The next free id for a tile: K1, K2, …. */
export function nextTileId(set: TileSet): string {
  const used = new Set([...allTiles(set), ...(set.groups ?? [])].map((t) => t.id));
  for (let n = 1; ; n++) if (!used.has(`K${n}`)) return `K${n}`;
}

/** The next free id for a composite tile: KG1, KG2, …. */
export function nextTileGroupId(set: TileSet): string {
  const used = new Set([...allTiles(set), ...(set.groups ?? [])].map((t) => t.id));
  for (let n = 1; ; n++) if (!used.has(`KG${n}`)) return `KG${n}`;
}

/** A tile's outline as the `d` of an SVG path, with true arcs; closed. */
export function tilePath(tile: Tile): string {
  return geometry.pathData(tile);
}

/** A tile's outline as a polygon: its corners, and arcs divided into pieces of at most `step` radians. */
export function tileOutline(tile: Tile, step = Math.PI / 36): Vec[] {
  return geometry.outline(tile, step);
}

/** Whether a location lies inside a tile. */
export function tileContains(tile: Tile, at: Vec): boolean {
  return geometry.contains(tile, at);
}

/** The smallest frame around tiles; `null` if there are none. */
export function tileBounds(tiles: Tile[]): Frame | null {
  return geometry.bounds(tiles);
}

/** Of the two arcs around `center` from `a` to `b` (both on the circle), the one that passes nearer to `near`. */
export function arcThrough(center: Vec, a: Vec, b: Vec, near: Vec): TileEdge {
  return geometry.arcThrough(center, a, b, near);
}

const escape = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * A set as a standalone SVG document, laid out as
 *
 * - `<title>` (if given), `<metadata id="tiler-tiles">` with the set as JSON (what tiler reads back),
 * - `<style>` with the look of each tile as a rule for its id (`#K1 { fill: …; stroke: … }`),
 * - `<g id="tiles">` with one `<path id="K1" class="tile">` per tile, in the order of the set, then one
 *   `<g id="KG1" class="tile-group">` per composite tile with a path for each of its parts (`#KG1-1`, …).
 *
 * The drawing shows the tiles where they are, with a margin of `margin` times its larger side; lengths of lines and
 * dashes in proportion to it.
 */
export function tilesSvg(set: TileSet, title?: string, margin = 0.05): string {
  const b = geometry.bounds(allTiles(set)) ?? { x: 0, y: 0, w: 1, h: 1 };
  const m = margin * Math.max(b.w, b.h, 1e-9);
  const frame = { x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m };
  const unit = Math.max(frame.w, frame.h) / 400;
  const n = (x: number): number => +x.toFixed(9);
  const color = (c: string | null): string => c ?? "none";
  const dash = { solid: "none", dashed: `${n(6 * unit)} ${n(4 * unit)}`, dotted: `0 ${n(4 * unit)}` };
  const rules = [
    `.tile { stroke-width: ${n(2 * unit)}; stroke-linejoin: round; stroke-linecap: round }`,
    ...allTiles(set).map((t) => `#${t.id} { fill: ${color(t.look.fill)}; stroke: ${color(t.look.stroke)}; stroke-dasharray: ${dash[t.look.line]} }`),
  ];
  const scale = 600 / Math.max(frame.w, frame.h);
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(frame.w * scale)}" height="${n(frame.h * scale)}" viewBox="${n(frame.x)} ${n(frame.y)} ${n(frame.w)} ${n(frame.h)}">`,
    ...(title ? [`<title>${escape(title)}</title>`] : []),
    `<metadata id="tiler-tiles">${escape(JSON.stringify(set))}</metadata>`,
    `<style>`,
    escape(rules.join("\n")),
    `</style>`,
    `<g id="tiles">`,
    ...set.tiles.map((t) => `<path id="${escape(t.id)}" class="tile" d="${geometry.pathData(t)}"/>`),
    ...(set.groups ?? []).flatMap((g) => [`<g id="${escape(g.id)}" class="tile-group">`, ...g.tiles.map((t) => `<path id="${escape(t.id)}" class="tile" d="${geometry.pathData(t)}"/>`), `</g>`]),
    `</g>`,
    `</svg>`,
    ``,
  ].join("\n");
}
