/**
 * Mosaics: public functions.
 *
 * A mosaic puts tiles and band lines together: each placement is an item of its library moved by a motion (a turn, a
 * mirror and a move). Placements snap together exactly – a corner onto a corner, and an edge along an edge. The rapport,
 * two translations, says how the mosaic repeats. The placed band lines whose ends meet – also across the rapport – are
 * joined into strands, drawn as bands; at each crossing one lies over the other, decided once for all its copies. Mosaics are saved as ».mosaic.svg« files: a drawing with the mosaic as JSON
 * in its metadata. All functions are pure: plain data in, plain data out, no hidden state and no exceptions.
 */
import type { Motion, MosaicDoc, MosaicParseResult, MosaicProblem, Placement, Rapport } from "./types";
import { parseTiles, tileBounds, tilePath, validateTiles } from "../tile/index";
import type { Frame, Tile, TileEdge, TileGroup, Vec } from "../tile/types";
import { alternated, bandBounds, bandDrawing, crossingsOf, defaultBandLook, joinStrands, parseBands, validateBands } from "../band/index";
import type { BandGroup, BandLine, BandLook, Crossing, CrossingChoice } from "../band/types";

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

/** A band line moved by a motion, as a tile is (see `movedTile`). Its id is `id`. */
export function movedBand(band: BandLine, m: Motion, id = band.id): BandLine {
  const t = movedTile({ id, corners: band.corners, edges: band.edges, look: { fill: null, stroke: null, line: "solid" } }, m, id);
  return { ...band, id, corners: t.corners, edges: t.edges };
}

/** The tiles of a mosaic where they are placed, each with the id of its placement (and the look of its library tile). */
export function placedTiles(doc: MosaicDoc): Tile[] {
  const lib = new Map<string, Tile[]>([...doc.library.map((t): [string, Tile[]] => [t.id, [t]]), ...(doc.tileGroups ?? []).map((g): [string, Tile[]] => [g.id, g.tiles])]);
  // The parts of a composite tile all have the id of its placement: they are picked, moved and turned together.
  return doc.placements.flatMap((p) => (lib.get(p.item) ?? []).map((t) => movedTile(t, p.motion, p.id)));
}

/** The band lines of a mosaic where they are placed, each with the id of its placement. */
export function placedBands(doc: MosaicDoc): BandLine[] {
  const lib = new Map<string, BandLine[]>([...doc.bands.map((b): [string, BandLine[]] => [b.id, [b]]), ...(doc.bandGroups ?? []).map((g): [string, BandLine[]] => [g.id, g.lines])]);
  return doc.placements.flatMap((p) => (lib.get(p.item) ?? []).map((b) => movedBand(b, p.motion, p.id)));
}

/** The look of the mosaic's bands: its own, or the default with a width of 3 % of the mosaic's larger side. */
export function bandLookOf(doc: MosaicDoc): BandLook {
  if (doc.bandLook) return doc.bandLook;
  const b = mosaicBounds(doc) ?? bandBounds([...doc.bands, ...(doc.bandGroups ?? []).flatMap((g) => g.lines)]) ?? { x: 0, y: 0, w: 100, h: 100 };
  return defaultBandLook(0.03 * Math.max(b.w, b.h));
}

/** Where a location lies in the cell of the rapport: its coordinates along `a` and `b`, from the origin. */
function cellCoordinates(r: Rapport, p: Vec): { s: number; t: number } {
  const det = r.a.x * r.b.y - r.a.y * r.b.x;
  const d = { x: p.x - r.origin.x, y: p.y - r.origin.y };
  return { s: (d.x * r.b.y - d.y * r.b.x) / det, t: (r.a.x * d.y - r.a.y * d.x) / det };
}

/** The copy of a location in the cell of the rapport (the location itself without a rapport). */
function inCell(doc: MosaicDoc, p: Vec): Vec {
  const r = doc.rapport;
  if (!r) return p;
  const { s, t } = cellCoordinates(r, p);
  const [i, j] = [Math.floor(s + 1e-9), Math.floor(t + 1e-9)];
  return { x: p.x - i * r.a.x - j * r.b.x, y: p.y - i * r.a.y - j * r.b.y };
}

/** Whether two locations are the same up to the rapport (and rounding). */
function sameInCell(doc: MosaicDoc, p: Vec, q: Vec, tol: number): boolean {
  const r = doc.rapport;
  if (!r) return distance(p, q) <= tol;
  const d = cellCoordinates({ ...r, origin: { x: 0, y: 0 } }, { x: p.x - q.x, y: p.y - q.y });
  const [i, j] = [Math.round(d.s), Math.round(d.t)];
  return distance({ x: p.x - i * r.a.x - j * r.b.x, y: p.y - i * r.a.y - j * r.b.y }, q) <= tol;
}

/** The corners of the cells of a rapport `repeat` steps around its own, together: a parallelogram. */
export function cellsRegion(r: Rapport, repeat: number): Vec[] {
  const at = (s: number, t: number): Vec => ({ x: r.origin.x + s * r.a.x + t * r.b.x, y: r.origin.y + s * r.a.y + t * r.b.y });
  return [at(-repeat, -repeat), at(repeat + 1, -repeat), at(repeat + 1, repeat + 1), at(-repeat, repeat + 1)];
}

/** The bands of a mosaic: its strands and their crossings, each decided. */
export interface MosaicBands {
  strands: BandLine[];
  crossings: Crossing[];
}

/**
 * The bands of a mosaic: the placed band lines – with a rapport also their copies `repeat` steps around in each direction
 * – joined into strands where their ends meet exactly, and the crossings of the strands. At each crossing the decision
 * whose place is the same up to the rapport says which strand lies over (the one passing in its direction); elsewhere
 * the rule of `crossingsOf` (core/band).
 */
export function mosaicBands(doc: MosaicDoc, repeat = 0): MosaicBands {
  const placed = placedBands(doc);
  const lines: BandLine[] = [];
  const k = doc.rapport ? Math.max(0, Math.floor(repeat)) : 0;
  for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) {
    const by = doc.rapport ? { x: i * doc.rapport.a.x + j * doc.rapport.b.x, y: i * doc.rapport.a.y + j * doc.rapport.b.y } : { x: 0, y: 0 };
    for (const l of placed) lines.push(movedBand(l, { ...identityMotion(), e: by.x, f: by.y }, `${l.id}_${i}_${j}`));
  }
  const strands = joinStrands(lines);
  const size = Math.max(1, ...lines.flatMap((l) => l.corners.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y)))));
  const crossings = crossingsOf(strands, (c) => {
    const choice = doc.choices.find((x) => sameInCell(doc, c.at, x.at, 1e-6 * size));
    if (!choice) return null;
    const k = c.directions.findIndex((d) => Math.abs(Math.sin(d - choice.over)) < 1e-6);
    return k < 0 ? null : (k as 0 | 1);
  });
  return { strands, crossings };
}

/**
 * The mosaic with the other strand over at the crossing nearest to `at` (within `radius`), at it and every copy of it;
 * as it was if there is none there.
 */
export function withCrossingTurned(doc: MosaicDoc, at: Vec, radius: number): MosaicDoc {
  const { crossings } = mosaicBands(doc, 1);
  let best: Crossing | null = null;
  for (const c of crossings) if (distance(c.at, at) <= radius && (!best || distance(c.at, at) < distance(best.at, at))) best = c;
  if (!best) return doc;
  const size = Math.max(1, Math.abs(best.at.x), Math.abs(best.at.y));
  const choice: CrossingChoice = { at: inCell(doc, best.at), over: best.directions[1 - best.over] };
  return { ...doc, choices: [...doc.choices.filter((x) => !sameInCell(doc, x.at, best!.at, 1e-6 * size)), choice] };
}

/**
 * The mosaic with a decision at every crossing (in the cell of the rapport, if it has one) such that along every strand
 * over and under take turns, as far as that is possible – a proposal to change by hand. Decisions made before are replaced.
 */
export function withAlternation(doc: MosaicDoc): MosaicDoc {
  const { strands, crossings } = mosaicBands(doc, doc.rapport ? 2 : 0);
  const over = alternated(strands, crossings);
  const size = Math.max(1, ...crossings.map((c) => Math.max(Math.abs(c.at.x), Math.abs(c.at.y))));
  const choices: CrossingChoice[] = [];
  // Of each crossing up to the rapport, the copy nearest the middle decides (it is least cut off at the border).
  const middle = doc.rapport ? { x: doc.rapport.origin.x + (doc.rapport.a.x + doc.rapport.b.x) / 2, y: doc.rapport.origin.y + (doc.rapport.a.y + doc.rapport.b.y) / 2 } : { x: 0, y: 0 };
  const order = crossings.map((c, i) => ({ c, i })).sort((p, q) => distance(p.c.at, middle) - distance(q.c.at, middle));
  for (const { c, i } of order) {
    if (choices.some((x) => sameInCell(doc, x.at, c.at, 1e-6 * size))) continue;
    choices.push({ at: inCell(doc, c.at), over: c.directions[over[i]] });
  }
  return { ...doc, choices };
}

/** The next free id for a placement: P1, P2, …. */
export function nextPlacementId(doc: MosaicDoc): string {
  const used = new Set(doc.placements.map((p) => p.id));
  for (let n = 1; ; n++) if (!used.has(`P${n}`)) return `P${n}`;
}

/** The ids taken in a mosaic's library: of its tiles, bands, composite ones and their parts. */
function libraryIds(doc: MosaicDoc): Set<string> {
  const groups = [...(doc.tileGroups ?? []), ...(doc.bandGroups ?? [])];
  return new Set([...doc.library, ...doc.bands, ...groups, ...(doc.tileGroups ?? []).flatMap((g) => g.tiles), ...(doc.bandGroups ?? []).flatMap((g) => g.lines)].map((t) => t.id));
}

/**
 * Add tiles, bands and composite ones to the library, each as an item of its own (also one that looks the same as one
 * there). Where an id is taken, the item gets the next free one with a suffix (K1-2, …); the parts of a composite one are
 * named after it anew (KG1-2-1, …). `ids` says which id each added item has now: tiles, bands, composite tiles, composite
 * bands.
 */
export function withLibrary(doc: MosaicDoc, items: { tiles?: Tile[]; bands?: BandLine[]; tileGroups?: TileGroup[]; bandGroups?: BandGroup[] }): { mosaic: MosaicDoc; ids: string[] } {
  const used = libraryIds(doc);
  const ids: string[] = [];
  const free = (base: string, parts = 0): string => {
    let id = base;
    const taken = (x: string): boolean => used.has(x) || Array.from({ length: parts }, (_, i) => `${x}-${i + 1}`).some((q) => used.has(q));
    for (let n = 2; taken(id); n++) id = `${base}-${n}`;
    used.add(id);
    ids.push(id);
    return id;
  };
  const named = <T extends { id: string }>(t: T): T => ({ ...t, id: free(t.id) });
  const tiles = (items.tiles ?? []).map(named);
  const bands = (items.bands ?? []).map(named);
  const partsNamed = <T extends { id: string }>(id: string, parts: T[]): T[] => parts.map((t, i) => {
    used.add(`${id}-${i + 1}`);
    return { ...t, id: `${id}-${i + 1}` };
  });
  const tileGroups = (items.tileGroups ?? []).map((g) => {
    const id = free(g.id, g.tiles.length);
    return { id, tiles: partsNamed(id, g.tiles) };
  });
  const bandGroups = (items.bandGroups ?? []).map((g) => {
    const id = free(g.id, g.lines.length);
    return { id, lines: partsNamed(id, g.lines) };
  });
  return {
    mosaic: {
      ...doc,
      library: [...doc.library, ...tiles],
      bands: [...doc.bands, ...bands],
      ...(doc.tileGroups?.length || tileGroups.length ? { tileGroups: [...(doc.tileGroups ?? []), ...tileGroups] } : {}),
      ...(doc.bandGroups?.length || bandGroups.length ? { bandGroups: [...(doc.bandGroups ?? []), ...bandGroups] } : {}),
    },
    ids,
  };
}

/**
 * The end of a translation from `base`, near `at`, that moves a corner exactly onto another: base + (q − p) for corners p
 * and q of the mosaic. So the rapport is fitted where its copies join the mosaic, also where the motif has no corner at
 * the cell's own corners. Null if none lies within `reach`.
 */
export function translationSnap(corners: Vec[], base: Vec, at: Vec, reach: number): Vec | null {
  if (!(reach > 0)) return null;
  const key = (x: number, y: number): string => `${Math.floor(x / reach)},${Math.floor(y / reach)}`;
  const grid = new Map<string, Vec[]>();
  for (const q of corners) {
    const k = key(q.x, q.y);
    const cell = grid.get(k);
    if (cell) cell.push(q);
    else grid.set(k, [q]);
  }
  const d = { x: at.x - base.x, y: at.y - base.y };
  let best: Vec | null = null;
  let bestDistance = reach;
  for (const p of corners) {
    const target = { x: p.x + d.x, y: p.y + d.y };
    const [i, j] = [Math.floor(target.x / reach), Math.floor(target.y / reach)];
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      for (const q of grid.get(`${i + di},${j + dj}`) ?? []) {
        if (distance(p, q) < 1e-9 * (1 + reach)) continue;
        const off = distance(q, target);
        if (off <= bestDistance) [best, bestDistance] = [{ x: base.x + q.x - p.x, y: base.y + q.y - p.y }, off];
      }
    }
  }
  return best;
}

/** A loose end of the placed band lines, and whether a copy of the rapport continues it there. */
export interface SeamEnd {
  at: Vec;
  joined: boolean;
}

/**
 * The seam of the rapport: the loose ends of the placed band lines – ends of open lines no other placed end meets – each
 * with whether the end of a copy (moved by a, b or both, forwards or back) lies exactly on it, so that the band goes on
 * there. Without a rapport none is joined.
 */
export function seamOf(doc: MosaicDoc): SeamEnd[] {
  const ends = placedBands(doc).filter((b) => !b.closed && b.corners.length >= 2).flatMap((b) => [b.corners[0], b.corners[b.corners.length - 1]]);
  const size = Math.max(1, ...ends.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y))));
  const tol = 1e-6 * size;
  const loose = ends.filter((p, i) => !ends.some((q, j) => j !== i && distance(p, q) <= tol));
  const r = doc.rapport;
  const shifts: Vec[] = [];
  if (r) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (i || j) shifts.push({ x: i * r.a.x + j * r.b.x, y: i * r.a.y + j * r.b.y });
  return loose.map((p) => ({ at: p, joined: shifts.some((d) => loose.some((q) => distance({ x: q.x + d.x, y: q.y + d.y }, p) <= tol)) }));
}

/**
 * The library without the items no placement uses: tiles, bands and composite ones. Those placed stay, so that the
 * mosaic stays as it is.
 */
export function withLibraryCleared(doc: MosaicDoc): MosaicDoc {
  const used = new Set(doc.placements.map((p) => p.item));
  const keep = <T extends { id: string }>(items: T[] | undefined): T[] => (items ?? []).filter((t) => used.has(t.id));
  const tileGroups = keep(doc.tileGroups);
  const bandGroups = keep(doc.bandGroups);
  const { tileGroups: _t, bandGroups: _b, ...rest } = doc;
  return { ...rest, library: keep(doc.library), bands: keep(doc.bands), ...(tileGroups.length ? { tileGroups } : {}), ...(bandGroups.length ? { bandGroups } : {}) };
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
  return [...placedTiles(doc).flatMap((t) => leaving(t)), ...placedBands(doc).flatMap((b) => leaving({ ...b, look: { fill: null, stroke: null, line: "solid" } }, !b.closed))];
}

/**
 * Snap a placement to the others (all placements of `doc` but those in `except`, and with a rapport their copies around):
 * every corner of its tile (band) within `radius` of a corner of another is paired with it, the nearest first, each corner
 * once. With two pairs or more, the placement is turned and moved as a whole so that they meet as well as they can (the
 * turn and move of least squares; within `turn` radians), the nearest pair exactly; pairs that do not fit with the others
 * are dropped, the worst first. With one pair, it goes exactly onto it, and if then one of its edges leaves that corner
 * within `turn` radians of an edge of the other, it is turned about the corner to lie exactly along it. So a band with
 * several loose ends joins all of them that come near together. The placement as it is if nothing is near enough.
 */
export function snapPlacement(doc: MosaicDoc, placement: Placement, except: string[], radius: number, turn = (8 * Math.PI) / 180): Placement {
  const own = { ...doc, placements: [{ ...placement, id: "_" }] };
  const mine = corners(own);
  if (!mine.length) return placement;
  const others = { ...doc, placements: doc.placements.filter((p) => !except.includes(p.id) && p.id !== placement.id) };
  const theirs = corners(others);
  if (doc.rapport) {
    const { a, b } = doc.rapport;
    const base = [...theirs];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      if (!i && !j) continue;
      const by = { x: i * a.x + j * b.x, y: i * a.y + j * b.y };
      for (const c of base) theirs.push({ at: { x: c.at.x + by.x, y: c.at.y + by.y }, directions: c.directions });
    }
  }
  // The pairs within reach, the nearest first, each corner once.
  const near: { from: (typeof mine)[number]; to: (typeof theirs)[number]; d: number }[] = [];
  for (const from of mine) for (const to of theirs) {
    const d = distance(from.at, to.at);
    if (d <= radius) near.push({ from, to, d });
  }
  near.sort((x, y) => x.d - y.d);
  const usedMine = new Set<Vec>();
  const usedTheirs: Vec[] = [];
  const tiny = 1e-9 * (1 + radius);
  let pairs = near.filter((p) => {
    // corners of mine or theirs at one place count once (a band's end on a tile's corner)
    if ([...usedMine].some((m) => distance(m, p.from.at) <= tiny) || usedTheirs.some((t) => distance(t, p.to.at) <= tiny)) return false;
    usedMine.add(p.from.at);
    usedTheirs.push(p.to.at);
    return true;
  });
  if (!pairs.length) return placement;
  // Two pairs or more: the turn of least squares; the pair that fits worst dropped until the rest fits.
  while (pairs.length >= 2) {
    const n = pairs.length;
    const pc = { x: pairs.reduce((s, p) => s + p.from.at.x, 0) / n, y: pairs.reduce((s, p) => s + p.from.at.y, 0) / n };
    const qc = { x: pairs.reduce((s, p) => s + p.to.at.x, 0) / n, y: pairs.reduce((s, p) => s + p.to.at.y, 0) / n };
    let [dot, cross] = [0, 0];
    for (const { from, to } of pairs) {
      const [px, py, qx, qy] = [from.at.x - pc.x, from.at.y - pc.y, to.at.x - qc.x, to.at.y - qc.y];
      dot += px * qx + py * qy;
      cross += px * qy - py * qx;
    }
    const angle = Math.abs(cross) <= 1e-12 * Math.abs(dot) ? 0 : Math.atan2(cross, dot);
    const [c, sn] = [Math.cos(angle), Math.sin(angle)];
    const image = (p: Vec): Vec => ({ x: qc.x + c * (p.x - pc.x) - sn * (p.y - pc.y), y: qc.y + sn * (p.x - pc.x) + c * (p.y - pc.y) });
    const misses = pairs.map((p) => distance(image(p.from.at), p.to.at));
    const worst = misses.indexOf(Math.max(...misses));
    if (Math.abs(angle) <= turn && misses[worst] <= 0.15 * radius) {
      // the nearest pair exactly
      const [{ from, to }] = pairs;
      const motion = angle ? turned(placement.motion, angle, from.at) : placement.motion;
      return { ...placement, motion: moved(motion, { x: to.at.x - from.at.x, y: to.at.y - from.at.y }) };
    }
    pairs = pairs.filter((_, k) => k !== worst);
  }
  const [{ from, to }] = pairs;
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
  const frames = [tileBounds(placedTiles(doc)), bandBounds(placedBands(doc), doc.bandLook?.width ?? 0)].filter((f): f is Frame => !!f);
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
  const tileGroups = doc.tileGroups ?? [];
  const bandGroups = doc.bandGroups ?? [];
  for (const p of validateTiles({ format: "tiler-tiles", version: 1, tiles: doc.library, groups: tileGroups })) {
    const item = p.group === undefined ? doc.library[p.tile]?.id : tileGroups[p.group]?.id;
    problems.push({ code: p.code === "duplicate-id" ? "duplicate-item" : "bad-tile", placement: -1, ...(item ? { item } : {}) });
  }
  for (const p of validateBands({ format: "tiler-bands", version: 1, lines: doc.bands, groups: bandGroups })) {
    const item = p.group === undefined ? doc.bands[p.band]?.id : bandGroups[p.group]?.id;
    problems.push({ code: p.code === "duplicate-id" ? "duplicate-item" : "bad-band", placement: -1, ...(item ? { item } : {}) });
  }
  // ids unique across tiles and bands too
  const tileIds = new Set([...doc.library, ...tileGroups, ...tileGroups.flatMap((g) => g.tiles)].map((t) => t.id));
  for (const b of [...doc.bands, ...bandGroups, ...bandGroups.flatMap((g) => g.lines)]) if (tileIds.has(b.id)) problems.push({ code: "duplicate-item", placement: -1, item: b.id });
  const lib = new Set([...doc.library, ...doc.bands, ...tileGroups, ...bandGroups].map((t) => t.id));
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
  // Composite tiles and bands checked with the others (their ids unique among them), as the sets of files are.
  const lib = parseTiles({ format: "tiler-tiles", version: 1, tiles: data.library, groups: data.tileGroups ?? [] });
  if (!lib.ok) return { ok: false, problems: [{ code: "bad-tile", placement: -1 }] };
  const bands = parseBands({ format: "tiler-bands", version: 1, lines: data.bands, groups: data.bandGroups ?? [] });
  if (!bands.ok) return { ok: false, problems: [{ code: "bad-band", placement: -1 }] };
  if (!data.choices.every((c) => isObject(c) && !!vec(c.at) && isNum(c.over))) return { ok: false, problems: [{ code: "bad-band", placement: -1 }] };
  let bandLook: BandLook | undefined;
  if (data.bandLook !== undefined) {
    const l = data.bandLook;
    const color = (c: unknown): c is string | null => c === null || (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c));
    if (!isObject(l) || !isNum(l.width) || !(l.width > 0) || !isNum(l.edgeWidth) || !(l.edgeWidth >= 0) || !color(l.fill) || !color(l.edge)) return { ok: false, problems: [{ code: "bad-band", placement: -1 }] };
    bandLook = { width: l.width, fill: l.fill, edge: l.edge, edgeWidth: l.edgeWidth };
  }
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
    bands: bands.set.lines,
    ...(lib.set.groups?.length ? { tileGroups: lib.set.groups } : {}),
    ...(bands.set.groups?.length ? { bandGroups: bands.set.groups } : {}),
    placements: placements as Placement[],
    ...(bandLook ? { bandLook } : {}),
    choices: (data.choices as CrossingChoice[]).map((c) => ({ at: { x: c.at.x, y: c.at.y }, over: c.over })),
    ...(rapport ? { rapport } : {}),
  };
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
 * - `<defs>` with each library tile once, as `<path id="tile-K1">` where it was made, and each composite tile as
 *   `<g id="tile-KG1">` with a `<path class="tile tile-KG1-1">` for each part,
 * - `<g id="mosaic">` with one `<use id="P1" href="#tile-K1" class="tile tile-K1" transform="matrix(…)">` per placed tile
 *   (`<use id="P2" href="#tile-KG1" transform="…">` for a composite one),
 * - with a rapport and `repeat` > 0: `<g id="rapport-copies">` with the copies of `#mosaic` around it,
 * - `<g id="bands">` over all that: the strands of `mosaicBands` (with the copies, if any) as `bandDrawing` (core/band)
 *   draws them – their center lines in `<defs>` (S1, S2, …), the bands, and `<g id="band-crossings">` with the crossings.
 *   With copies, the strands are found one step further round and cut to the cells shown (`<clipPath id="band-region">`),
 *   so that they are joined at the border as inside.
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
  const { strands, crossings } = mosaicBands(doc, repeat ? repeat + 1 : 0);
  const bands = bandDrawing(strands, crossings, bandLookOf(doc));
  const region = doc.rapport && repeat ? cellsRegion(doc.rapport, repeat) : null;
  const tileIds = new Set(doc.library.map((t) => t.id));
  const groupIds = new Set((doc.tileGroups ?? []).map((g) => g.id));
  const m = 0.03 * Math.max(b.w, b.h, 1e-9);
  const frame = options.frame ?? { x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m };
  const unit = Math.max(frame.w, frame.h) / 600;
  const color = (c: string | null): string => c ?? "none";
  const dash = { solid: "none", dashed: `${n9(6 * unit)} ${n9(4 * unit)}`, dotted: `0 ${n9(4 * unit)}` };
  const rules = [
    `.tile { stroke-width: ${n9(1.5 * unit)}; stroke-linejoin: round; stroke-linecap: round }`,
    ...[...doc.library, ...(doc.tileGroups ?? []).flatMap((g) => g.tiles)].map((t) => `.tile-${t.id} { fill: ${color(t.look.fill)}; stroke: ${color(t.look.stroke)}; stroke-dasharray: ${dash[t.look.line]} }`),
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
    ...(doc.tileGroups ?? []).map((g) => `<g id="tile-${escape(g.id)}">${g.tiles.map((t) => `<path class="tile tile-${escape(t.id)}" d="${tilePath(t)}"/>`).join("")}</g>`),
    ...bands.defs,
    ...(region ? [`<clipPath id="band-region"><polygon points="${region.map((p) => `${n9(p.x)},${n9(p.y)}`).join(" ")}"/></clipPath>`] : []),
    `</defs>`,
    `<g id="mosaic">`,
    ...doc.placements
      .filter((p) => tileIds.has(p.item) || groupIds.has(p.item))
      .map((p) =>
        groupIds.has(p.item)
          ? `<use id="${escape(p.id)}" href="#tile-${escape(p.item)}" xlink:href="#tile-${escape(p.item)}" transform="${motion(p.motion)}"/>`
          : `<use id="${escape(p.id)}" href="#tile-${escape(p.item)}" xlink:href="#tile-${escape(p.item)}" class="tile tile-${escape(p.item)}" transform="${motion(p.motion)}"/>`,
      ),
    `</g>`,
    ...(shifts.length ? [`<g id="rapport-copies">`, ...shifts.map((s) => `<use href="#mosaic" xlink:href="#mosaic" transform="translate(${n9(s.x)} ${n9(s.y)})"/>`), `</g>`] : []),
    ...(strands.length ? [region ? `<g id="bands" clip-path="url(#band-region)">` : `<g id="bands">`, ...bands.bands, `<g id="band-crossings">`, ...bands.crossings, `</g>`, `</g>`] : []),
    `</svg>`,
    ``,
  ].join("\n");
}
