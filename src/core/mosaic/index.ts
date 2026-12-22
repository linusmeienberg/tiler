/**
 * Mosaics: public functions.
 *
 * A mosaic puts tiles and bands together: each placement is an item of its library moved by a motion (a turn, a mirror
 * and a move). Placements snap together exactly – a corner onto a corner, and an edge along an edge. Where placed bands
 * cross, one lies over the other, as in a band set (core/band). The rapport, two translations, says how the mosaic repeats. Mosaics are saved as ».mosaic.svg« files: a drawing with the mosaic as JSON
 * in its metadata. All functions are pure: plain data in, plain data out, no hidden state and no exceptions.
 */
import type { Motion, MosaicDoc, MosaicParseResult, MosaicProblem, Placement, Rapport } from "./types";
import { parseTiles, tileBounds, tilePath, validateTiles } from "../tile/index";
import type { Frame, Tile, TileEdge, Vec } from "../tile/types";
import { bandBounds, bandDrawing, parseBands, validateBands } from "../band/index";
import type { Band, BandSet } from "../band/types";

export type * from "./types";

/** An empty mosaic. */
export function emptyMosaic(): MosaicDoc {
  return { format: "tiler-mosaic", version: 1, library: [], bands: [], placements: [], choices: [] };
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

/** A band moved by a motion, as a tile is (see `movedTile`). Its id is `id`. */
export function movedBand(band: Band, m: Motion, id = band.id): Band {
  const t = movedTile({ id, corners: band.corners, edges: band.edges, look: { fill: null, stroke: null, line: "solid" } }, m, id);
  return { ...band, id, corners: t.corners, edges: t.edges };
}

/** The tiles of a mosaic where they are placed, each with the id of its placement (and the look of its library tile). */
export function placedTiles(doc: MosaicDoc): Tile[] {
  const lib = new Map(doc.library.map((t) => [t.id, t]));
  return doc.placements.flatMap((p) => {
    const t = lib.get(p.item);
    return t ? [movedTile(t, p.motion, p.id)] : [];
  });
}

/** The bands of a mosaic where they are placed, with the decisions at their crossings: a band set (ids those of the placements). */
export function placedBands(doc: MosaicDoc): BandSet {
  const lib = new Map(doc.bands.map((b) => [b.id, b]));
  const bands = doc.placements.flatMap((p) => {
    const b = lib.get(p.item);
    return b ? [movedBand(b, p.motion, p.id)] : [];
  });
  return { format: "tiler-bands", version: 1, bands, choices: doc.choices };
}

/** The next free id for a placement: P1, P2, …. */
export function nextPlacementId(doc: MosaicDoc): string {
  const used = new Set(doc.placements.map((p) => p.id));
  for (let n = 1; ; n++) if (!used.has(`P${n}`)) return `P${n}`;
}

/**
 * Add tiles and bands to the library, each as an item of its own (also one that looks the same as one there). Where an id
 * is taken (by a tile or a band), the item gets the next free one with a suffix (K1-2, …). `ids` says which id each added
 * item has now, tiles first.
 */
export function withLibrary(doc: MosaicDoc, items: { tiles?: Tile[]; bands?: Band[] }): { mosaic: MosaicDoc; ids: string[] } {
  const used = new Set([...doc.library, ...doc.bands].map((t) => t.id));
  const ids: string[] = [];
  const named = <T extends { id: string }>(t: T): T => {
    let id = t.id;
    for (let n = 2; used.has(id); n++) id = `${t.id}-${n}`;
    used.add(id);
    ids.push(id);
    return { ...t, id };
  };
  const tiles = (items.tiles ?? []).map(named);
  const bands = (items.bands ?? []).map(named);
  return { mosaic: { ...doc, library: [...doc.library, ...tiles], bands: [...doc.bands, ...bands] }, ids };
}

const distance = (p: Vec, q: Vec): number => Math.hypot(p.x - q.x, p.y - q.y);
const angleOf = (from: Vec, to: Vec): number => Math.atan2(to.y - from.y, to.x - from.x);

/** The directions in which edges leave each corner (towards the corner before and after it; along the tangent for an arc). */
function leaving(t: Tile, open = false): { at: Vec; directions: number[] }[] {
  const n = t.corners.length;
  const tangent = (e: TileEdge, at: Vec, other: Vec, forward: boolean): number => {
    if (e.kind === "segment") return angleOf(at, other);
    // Along the arc away from `at`: perpendicular to the radius, the way the arc runs (or against it).
    const r = angleOf(e.center, at);
    return r + ((e.clockwise === forward ? 1 : -1) * Math.PI) / 2;
  };
  return t.corners.map((at, i) => ({
    at,
    // An open band has no edge before its first corner, and none after its last.
    directions: [
      ...(open && i === n - 1 ? [] : [tangent(t.edges[i], at, t.corners[(i + 1) % n], true)]),
      ...(open && i === 0 ? [] : [tangent(t.edges[(i - 1 + n) % n], at, t.corners[(i - 1 + n) % n], false)]),
    ],
  }));
}

/** The corners of what is placed, with the directions of the edges there: tiles and bands. */
function corners(doc: MosaicDoc): { at: Vec; directions: number[] }[] {
  return [...placedTiles(doc).flatMap((t) => leaving(t)), ...placedBands(doc).bands.flatMap((b) => leaving({ ...b, look: { fill: null, stroke: null, line: "solid" } }, !b.closed))];
}

/**
 * Snap a placement to the others (all placements of `doc` but those in `except`): the corner of its tile nearest to a
 * corner of another, within `radius`, goes exactly onto it; and if then one of its edges leaves that corner within
 * `turn` radians of an edge of the other, it is turned about the corner to lie exactly along it. The placement as it is if
 * nothing is near enough.
 */
export function snapPlacement(doc: MosaicDoc, placement: Placement, except: string[], radius: number, turn = (8 * Math.PI) / 180): Placement {
  const own = { ...doc, placements: [{ ...placement, id: "_" }] };
  const mine = corners(own);
  if (!mine.length) return placement;
  const theirs = corners({ ...doc, placements: doc.placements.filter((p) => !except.includes(p.id) && p.id !== placement.id) });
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

/** The smallest frame around the placed tiles and bands; `null` if there are none. */
export function mosaicBounds(doc: MosaicDoc): Frame | null {
  const frames = [tileBounds(placedTiles(doc)), bandBounds(placedBands(doc).bands)].filter((f): f is Frame => !!f);
  if (!frames.length) return null;
  const x = Math.min(...frames.map((f) => f.x));
  const y = Math.min(...frames.map((f) => f.y));
  return { x, y, w: Math.max(...frames.map((f) => f.x + f.w)) - x, h: Math.max(...frames.map((f) => f.y + f.h)) - y };
}

// --- checking and reading ----------------------------------------------------------------

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const vec = (p: unknown): Vec | null => (isObject(p) && isNum(p.x) && isNum(p.y) ? { x: p.x, y: p.y } : null);

/**
 * Check a mosaic: its library valid tiles (core/tile) and bands (core/band), ids unique among both; placements with unique
 * ids, of items in the library, moved by motions that keep lengths; decisions at crossings of placed bands; a rapport of
 * two translations that are not parallel. An empty list: it is valid.
 */
export function validateMosaic(doc: MosaicDoc): MosaicProblem[] {
  const problems: MosaicProblem[] = [];
  for (const p of validateTiles({ format: "tiler-tiles", version: 1, tiles: doc.library })) {
    const item = doc.library[p.tile]?.id;
    problems.push({ code: p.code === "duplicate-id" ? "duplicate-item" : "bad-tile", placement: -1, ...(item ? { item } : {}) });
  }
  for (const p of validateBands({ format: "tiler-bands", version: 1, bands: doc.bands, choices: [] })) {
    const item = doc.bands[p.band]?.id;
    problems.push({ code: p.code === "duplicate-id" ? "duplicate-item" : "bad-band", placement: -1, ...(item ? { item } : {}) });
  }
  const tileIds = new Set(doc.library.map((t) => t.id));
  for (const b of doc.bands) if (tileIds.has(b.id)) problems.push({ code: "duplicate-item", placement: -1, item: b.id });
  const lib = new Set([...doc.library, ...doc.bands].map((t) => t.id));
  const seen = new Set<string>();
  doc.placements.forEach((p, i) => {
    if (seen.has(p.id)) problems.push({ code: "duplicate-placement", placement: i });
    seen.add(p.id);
    if (!lib.has(p.item)) problems.push({ code: "unknown-item", placement: i, item: p.item });
    if (!isMotion(p.motion)) problems.push({ code: "not-a-motion", placement: i });
  });
  const r = doc.rapport;
  if (r && Math.abs(r.a.x * r.b.y - r.a.y * r.b.x) <= 1e-9 * Math.max(1e-300, Math.hypot(r.a.x, r.a.y) * Math.hypot(r.b.x, r.b.y))) problems.push({ code: "bad-rapport", placement: -2 });
  return problems;
}

function readPlacement(p: unknown): Placement | null {
  if (!isObject(p) || typeof p.id !== "string" || typeof p.item !== "string" || !isObject(p.motion)) return null;
  const { a, b, c, d, e, f } = p.motion;
  return [a, b, c, d, e, f].every(isNum) ? { id: p.id, item: p.item, motion: { a, b, c, d, e, f } as Motion } : null;
}

/** Read a mosaic from parsed JSON (the metadata of a ».mosaic.svg«) and check it. */
export function parseMosaic(data: unknown): MosaicParseResult {
  if (!isObject(data) || data.format !== "tiler-mosaic" || data.version !== 1 || !Array.isArray(data.library) || !Array.isArray(data.bands) || !Array.isArray(data.placements) || !Array.isArray(data.choices)) {
    return { ok: false, problems: [{ code: "not-a-mosaic", placement: -1 }] };
  }
  const lib = parseTiles({ format: "tiler-tiles", version: 1, tiles: data.library });
  if (!lib.ok) return { ok: false, problems: [{ code: "bad-tile", placement: -1 }] };
  // The bands with the decisions, read as a band set (the decisions name placements, not bands of the library: checked below).
  const bands = parseBands({ format: "tiler-bands", version: 1, bands: data.bands, choices: [] });
  if (!bands.ok) return { ok: false, problems: [{ code: "bad-band", placement: -1 }] };
  const choiceOk = (c: unknown): boolean => isObject(c) && !!vec(c.at) && isObject(c.over) && typeof c.over.band === "string" && isNum(c.over.at);
  if (!data.choices.every(choiceOk)) return { ok: false, problems: [{ code: "bad-band", placement: -1 }] };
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
  const mosaic: MosaicDoc = {
    format: "tiler-mosaic",
    version: 1,
    library: lib.set.tiles,
    bands: bands.set.bands,
    placements: placements as Placement[],
    choices: (data.choices as MosaicDoc["choices"]).map((c) => ({ at: { x: c.at.x, y: c.at.y }, over: { band: c.over.band, at: c.over.at } })),
    ...(rapport ? { rapport } : {}),
  };
  const ids = new Set(mosaic.placements.map((p) => p.id));
  if (mosaic.choices.some((c) => !ids.has(c.over.band))) return { ok: false, problems: [{ code: "bad-band", placement: -1 }] };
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
 * - `<g id="mosaic">` with one `<use id="P1" href="#tile-K1" class="tile tile-K1" transform="matrix(…)">` per placed tile,
 *   and the placed bands over them as `bandDrawing` (core/band) draws them: each band's center line in `<defs>` by the id
 *   of its placement, the bands, and their crossings,
 * - with a rapport and `repeat` > 0: `<g id="rapport-copies">` with the copies of `#mosaic` around it.
 */
export function mosaicSvg(doc: MosaicDoc, options: MosaicSvgOptions = {}): string {
  const repeat = doc.rapport ? Math.max(0, Math.floor(options.repeat ?? 0)) : 0;
  const shifts: Vec[] = [];
  if (doc.rapport && repeat) {
    const { a, b } = doc.rapport;
    for (let i = -repeat; i <= repeat; i++) for (let j = -repeat; j <= repeat; j++) if (i || j) shifts.push({ x: i * a.x + j * b.x, y: i * a.y + j * b.y });
  }
  const here = mosaicBounds(doc) ?? { x: 0, y: 0, w: 1, h: 1 };
  const xs = [here.x, here.x + here.w, ...shifts.flatMap((s) => [here.x + s.x, here.x + here.w + s.x])];
  const ys = [here.y, here.y + here.h, ...shifts.flatMap((s) => [here.y + s.y, here.y + here.h + s.y])];
  const b = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  const bands = bandDrawing(placedBands(doc));
  const tileIds = new Set(doc.library.map((t) => t.id));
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
    escape([...rules, ...(bands.bands.length ? bands.rules : [])].join("\n")),
    `</style>`,
    `<defs>`,
    ...doc.library.map((t) => `<path id="tile-${escape(t.id)}" d="${tilePath(t)}"/>`),
    ...bands.defs,
    `</defs>`,
    `<g id="mosaic">`,
    ...doc.placements
      .filter((p) => tileIds.has(p.item))
      .map((p) => `<use id="${escape(p.id)}" href="#tile-${escape(p.item)}" xlink:href="#tile-${escape(p.item)}" class="tile tile-${escape(p.item)}" transform="${motion(p.motion)}"/>`),
    ...bands.bands,
    ...bands.crossings,
    `</g>`,
    ...(shifts.length ? [`<g id="rapport-copies">`, ...shifts.map((s) => `<use href="#mosaic" xlink:href="#mosaic" transform="translate(${n9(s.x)} ${n9(s.y)})"/>`), `</g>`] : []),
    `</svg>`,
    ``,
  ].join("\n");
}
