/**
 * Mosaics: public functions.
 *
 * A mosaic puts tiles together: each placement is a tile of its library moved by a motion (a turn, a mirror and a
 * move). Placements snap together exactly – a corner onto a corner, and an edge along an edge. The rapport, two
 * translations, says how the mosaic repeats. Mosaics are saved as ».mosaic.svg« files: a drawing with the mosaic as JSON
 * in its metadata. All functions are pure: plain data in, plain data out, no hidden state and no exceptions.
 */
import type { Motion, MosaicDoc, MosaicParseResult, MosaicProblem, Placement, Rapport } from "./types";
import { parseTiles, tileBounds, tilePath, validateTiles } from "../tile/index";
import type { Frame, Tile, TileEdge, Vec } from "../tile/types";

export type * from "./types";

/** An empty mosaic. */
export function emptyMosaic(): MosaicDoc {
  return { format: "tiler-mosaic", version: 1, library: [], placements: [] };
}

// --- motions ---------------------------------------------------------------------------

/** The motion that leaves everything where it is. */
export function identityMotion(): Motion {
  return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
}

/** Where a motion takes a location. */
export function applyMotion(m: Motion, p: Vec): Vec {
  return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
}

/** First `m`, then `n`. */
export function thenMotion(m: Motion, n: Motion): Motion {
  return {
    a: n.a * m.a + n.c * m.b,
    b: n.b * m.a + n.d * m.b,
    c: n.a * m.c + n.c * m.d,
    d: n.b * m.c + n.d * m.d,
    e: n.a * m.e + n.c * m.f + n.e,
    f: n.b * m.e + n.d * m.f + n.f,
  };
}

/** The motion `m`, then a turn by `angle` (radians, from the x axis towards the y axis) about `about`. */
export function turned(m: Motion, angle: number, about: Vec): Motion {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return thenMotion(m, { a: cos, b: sin, c: -sin, d: cos, e: about.x - cos * about.x + sin * about.y, f: about.y - sin * about.x - cos * about.y });
}

/** The motion `m`, then a mirror in the vertical line through `about`. */
export function mirrored(m: Motion, about: Vec): Motion {
  return thenMotion(m, { a: -1, b: 0, c: 0, d: 1, e: 2 * about.x, f: 0 });
}

/** The motion `m`, then a move by `by`. */
export function moved(m: Motion, by: Vec): Motion {
  return { ...m, e: m.e + by.x, f: m.f + by.y };
}

/** Whether a motion keeps lengths (a turn, perhaps with a mirror, and a move), up to rounding. */
export function isMotion(m: Motion): boolean {
  const ok = [m.a, m.b, m.c, m.d, m.e, m.f].every(Number.isFinite);
  return ok && Math.abs(m.a * m.a + m.b * m.b - 1) < 1e-9 && Math.abs(m.c * m.c + m.d * m.d - 1) < 1e-9 && Math.abs(m.a * m.c + m.b * m.d) < 1e-9;
}

// --- placements ------------------------------------------------------------------------

/** A tile moved by a motion: its corners and the centers of its arcs move, and a mirror turns the arcs round. Its id is `id`. */
export function movedTile(tile: Tile, m: Motion, id = tile.id): Tile {
  const flips = m.a * m.d - m.b * m.c < 0;
  return {
    id,
    corners: tile.corners.map((p) => applyMotion(m, p)),
    edges: tile.edges.map((e): TileEdge => (e.kind === "arc" ? { kind: "arc", center: applyMotion(m, e.center), clockwise: e.clockwise !== flips } : e)),
    look: tile.look,
  };
}

/** The tiles of a mosaic where they are placed, each with the id of its placement (and the look of its library tile). */
export function placedTiles(doc: MosaicDoc): Tile[] {
  const lib = new Map(doc.library.map((t) => [t.id, t]));
  return doc.placements.flatMap((p) => {
    const t = lib.get(p.tile);
    return t ? [movedTile(t, p.motion, p.id)] : [];
  });
}

/** The next free id for a placement: P1, P2, …. */
export function nextPlacementId(doc: MosaicDoc): string {
  const used = new Set(doc.placements.map((p) => p.id));
  for (let n = 1; ; n++) if (!used.has(`P${n}`)) return `P${n}`;
}

/**
 * Add tiles to the library, each as a tile of its own (also one that looks the same as one there). Where an id is taken,
 * the tile gets the next free one with a suffix (K1-2, …). `ids` says which id each added tile has now.
 */
export function withLibrary(doc: MosaicDoc, tiles: Tile[]): { mosaic: MosaicDoc; ids: string[] } {
  const used = new Set(doc.library.map((t) => t.id));
  const ids: string[] = [];
  const added = tiles.map((t) => {
    let id = t.id;
    for (let n = 2; used.has(id); n++) id = `${t.id}-${n}`;
    used.add(id);
    ids.push(id);
    return { ...t, id };
  });
  return { mosaic: { ...doc, library: [...doc.library, ...added] }, ids };
}

const distance = (p: Vec, q: Vec): number => Math.hypot(p.x - q.x, p.y - q.y);
const angleOf = (from: Vec, to: Vec): number => Math.atan2(to.y - from.y, to.x - from.x);

/** The directions in which edges leave each corner (towards the corner before and after it; along the tangent for an arc). */
function leaving(t: Tile): { at: Vec; directions: number[] }[] {
  const n = t.corners.length;
  const tangent = (e: TileEdge, at: Vec, other: Vec, forward: boolean): number => {
    if (e.kind === "segment") return angleOf(at, other);
    // Along the arc away from `at`: perpendicular to the radius, the way the arc runs (or against it).
    const r = angleOf(e.center, at);
    return r + ((e.clockwise === forward ? 1 : -1) * Math.PI) / 2;
  };
  return t.corners.map((at, i) => ({
    at,
    directions: [tangent(t.edges[i], at, t.corners[(i + 1) % n], true), tangent(t.edges[(i - 1 + n) % n], at, t.corners[(i - 1 + n) % n], false)],
  }));
}

/**
 * Snap a placement to the others (all placements of `doc` but those in `except`): the corner of its tile nearest to a
 * corner of another, within `radius`, goes exactly onto it; and if then one of its edges leaves that corner within
 * `turn` radians of an edge of the other, it is turned about the corner to lie exactly along it. The placement as it is if
 * nothing is near enough.
 */
export function snapPlacement(doc: MosaicDoc, placement: Placement, except: string[], radius: number, turn = (8 * Math.PI) / 180): Placement {
  const lib = new Map(doc.library.map((t) => [t.id, t]));
  const tile = lib.get(placement.tile);
  if (!tile) return placement;
  const others = placedTiles({ ...doc, placements: doc.placements.filter((p) => !except.includes(p.id) && p.id !== placement.id) });
  const mine = leaving(movedTile(tile, placement.motion));
  const theirs = others.flatMap(leaving);
  let best: { from: { at: Vec; directions: number[] }; to: { at: Vec; directions: number[] }; d: number } | null = null;
  for (const from of mine) for (const to of theirs) {
    const d = distance(from.at, to.at);
    if (d <= radius && (!best || d < best.d)) best = { from, to, d };
  }
  if (!best) return placement;
  const { from, to } = best;
  let motion = moved(placement.motion, { x: to.at.x - from.at.x, y: to.at.y - from.at.y });
  let smallest: number | null = null;
  for (const u of from.directions) for (const v of to.directions) {
    let diff = v - u;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    if (Math.abs(diff) <= turn && (smallest === null || Math.abs(diff) < Math.abs(smallest))) smallest = diff;
  }
  if (smallest !== null && smallest !== 0) motion = turned(motion, smallest, to.at);
  return { ...placement, motion };
}

/** The smallest frame around the placed tiles; `null` if there are none. */
export function mosaicBounds(doc: MosaicDoc): Frame | null {
  return tileBounds(placedTiles(doc));
}

// --- checking and reading ----------------------------------------------------------------

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const vec = (p: unknown): Vec | null => (isObject(p) && isNum(p.x) && isNum(p.y) ? { x: p.x, y: p.y } : null);

/**
 * Check a mosaic: its library a valid tile set (core/tile) with unique ids; placements with unique ids, of tiles in the
 * library, moved by motions that keep lengths; a rapport of two translations that are not parallel. An empty list: it is valid.
 */
export function validateMosaic(doc: MosaicDoc): MosaicProblem[] {
  const problems: MosaicProblem[] = [];
  for (const p of validateTiles({ format: "tiler-tiles", version: 1, tiles: doc.library })) {
    const tile = doc.library[p.tile]?.id;
    problems.push({ code: p.code === "duplicate-id" ? "duplicate-tile" : "bad-tile", placement: -1, ...(tile ? { tile } : {}) });
  }
  const lib = new Set(doc.library.map((t) => t.id));
  const seen = new Set<string>();
  doc.placements.forEach((p, i) => {
    if (seen.has(p.id)) problems.push({ code: "duplicate-placement", placement: i });
    seen.add(p.id);
    if (!lib.has(p.tile)) problems.push({ code: "unknown-tile", placement: i, tile: p.tile });
    if (!isMotion(p.motion)) problems.push({ code: "not-a-motion", placement: i });
  });
  const r = doc.rapport;
  if (r && Math.abs(r.a.x * r.b.y - r.a.y * r.b.x) <= 1e-9 * Math.max(1e-300, Math.hypot(r.a.x, r.a.y) * Math.hypot(r.b.x, r.b.y))) problems.push({ code: "bad-rapport", placement: -2 });
  return problems;
}

function readPlacement(p: unknown): Placement | null {
  if (!isObject(p) || typeof p.id !== "string" || typeof p.tile !== "string" || !isObject(p.motion)) return null;
  const { a, b, c, d, e, f } = p.motion;
  return [a, b, c, d, e, f].every(isNum) ? { id: p.id, tile: p.tile, motion: { a, b, c, d, e, f } as Motion } : null;
}

/** Read a mosaic from parsed JSON (the metadata of a ».mosaic.svg«) and check it. */
export function parseMosaic(data: unknown): MosaicParseResult {
  if (!isObject(data) || data.format !== "tiler-mosaic" || data.version !== 1 || !Array.isArray(data.library) || !Array.isArray(data.placements)) {
    return { ok: false, problems: [{ code: "not-a-mosaic", placement: -1 }] };
  }
  const lib = parseTiles({ format: "tiler-tiles", version: 1, tiles: data.library });
  if (!lib.ok) return { ok: false, problems: [{ code: "bad-tile", placement: -1 }] };
  const placements = data.placements.map(readPlacement);
  const bad = placements.flatMap((p, i): MosaicProblem[] => (p ? [] : [{ code: "bad-placement", placement: i }]));
  if (bad.length) return { ok: false, problems: bad };
  let rapport: Rapport | undefined;
  if (data.rapport !== undefined) {
    const r = data.rapport;
    const [origin, a, b] = isObject(r) ? [vec(r.origin), vec(r.a), vec(r.b)] : [null, null, null];
    if (!origin || !a || !b) return { ok: false, problems: [{ code: "bad-rapport", placement: -2 }] };
    rapport = { origin, a, b };
  }
  const mosaic: MosaicDoc = { format: "tiler-mosaic", version: 1, library: lib.set.tiles, placements: placements as Placement[], ...(rapport ? { rapport } : {}) };
  const problems = validateMosaic(mosaic);
  return problems.length ? { ok: false, problems } : { ok: true, mosaic };
}

// --- as SVG ------------------------------------------------------------------------------

const escape = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n9 = (x: number): number => +x.toFixed(9);

/** How a mosaic is drawn as SVG. */
export interface MosaicSvgOptions {
  /** Title of the document. */
  title?: string;
  /** With a rapport: also its copies `repeat` steps around in each direction (0: the mosaic alone). */
  repeat?: number;
  /** The part of the plane shown; absent: around everything drawn, with a small margin. */
  frame?: Frame;
}

/**
 * A mosaic as a standalone SVG document, laid out as
 *
 * - `<title>` (if given), `<metadata id="tiler-mosaic">` with the mosaic as JSON (what tiler reads back),
 * - `<style>` with the look of each library tile as a rule for its class (`.tile-K1 { fill: …; stroke: … }`),
 * - `<defs>` with each library tile once, as `<path id="tile-K1">` where it was made,
 * - `<g id="mosaic">` with one `<use id="P1" href="#tile-K1" class="tile tile-K1" transform="matrix(…)">` per placement,
 * - with a rapport and `repeat` > 0: `<g id="rapport-copies">` with the copies of `#mosaic` around it.
 */
export function mosaicSvg(doc: MosaicDoc, options: MosaicSvgOptions = {}): string {
  const repeat = doc.rapport ? Math.max(0, Math.floor(options.repeat ?? 0)) : 0;
  const shifts: Vec[] = [];
  if (doc.rapport && repeat) {
    const { a, b } = doc.rapport;
    for (let i = -repeat; i <= repeat; i++) for (let j = -repeat; j <= repeat; j++) if (i || j) shifts.push({ x: i * a.x + j * b.x, y: i * a.y + j * b.y });
  }
  const placed = placedTiles(doc);
  const all = [...placed, ...shifts.flatMap((s) => placed.map((t) => movedTile(t, { a: 1, b: 0, c: 0, d: 1, e: s.x, f: s.y })))];
  const b = tileBounds(all) ?? { x: 0, y: 0, w: 1, h: 1 };
  const m = 0.03 * Math.max(b.w, b.h, 1e-9);
  const frame = options.frame ?? { x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m };
  const unit = Math.max(frame.w, frame.h) / 600;
  const color = (c: string | null): string => c ?? "none";
  const dash = { solid: "none", dashed: `${n9(6 * unit)} ${n9(4 * unit)}`, dotted: `0 ${n9(4 * unit)}` };
  const rules = [
    `.tile { stroke-width: ${n9(1.5 * unit)}; stroke-linejoin: round; stroke-linecap: round }`,
    ...doc.library.map((t) => `.tile-${t.id} { fill: ${color(t.look.fill)}; stroke: ${color(t.look.stroke)}; stroke-dasharray: ${dash[t.look.line]} }`),
  ];
  const motion = (q: Motion): string => `matrix(${n9(q.a)} ${n9(q.b)} ${n9(q.c)} ${n9(q.d)} ${n9(q.e)} ${n9(q.f)})`;
  const scale = 800 / Math.max(frame.w, frame.h);
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${n9(frame.w * scale)}" height="${n9(frame.h * scale)}" viewBox="${n9(frame.x)} ${n9(frame.y)} ${n9(frame.w)} ${n9(frame.h)}">`,
    ...(options.title ? [`<title>${escape(options.title)}</title>`] : []),
    `<metadata id="tiler-mosaic">${escape(JSON.stringify(doc))}</metadata>`,
    `<style>`,
    escape(rules.join("\n")),
    `</style>`,
    `<defs>`,
    ...doc.library.map((t) => `<path id="tile-${escape(t.id)}" d="${tilePath(t)}"/>`),
    `</defs>`,
    `<g id="mosaic">`,
    ...doc.placements.map((p) => `<use id="${escape(p.id)}" href="#tile-${escape(p.tile)}" xlink:href="#tile-${escape(p.tile)}" class="tile tile-${escape(p.tile)}" transform="${motion(p.motion)}"/>`),
    `</g>`,
    ...(shifts.length ? [`<g id="rapport-copies">`, ...shifts.map((s) => `<use href="#mosaic" xlink:href="#mosaic" transform="translate(${n9(s.x)} ${n9(s.y)})"/>`), `</g>`] : []),
    `</svg>`,
    ``,
  ].join("\n");
}
