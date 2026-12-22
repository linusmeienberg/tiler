/**
 * Bands: public functions.
 *
 * A band runs along segments and circular arcs with exactly given corners, open or closed, and is drawn with a width
 * and its edges. Where bands cross – also a band with itself – one lies over the other: as chosen there, and elsewhere
 * taking turns along each band, as in an interlace. Bands are made in the view Parkettierung and saved as sets, as
 * ».band.svg« files: a drawing with the set as JSON in its metadata.
 * All functions are pure: plain data in, plain data out, no hidden state and no exceptions.
 */
import type { Band, BandLook, BandParseResult, BandPlace, BandProblem, BandSet, Crossing } from "./types";
import type { Frame, Vec } from "../tile/types";
import { problemsOf } from "../tile/geometry";
import { tileBounds } from "../tile/index";
import * as geometry from "./geometry";

export type * from "./types";

/** An empty set. */
export function emptyBandSet(): BandSet {
  return { format: "tiler-bands", version: 1, bands: [], choices: [] };
}

/** The look of a new band of width `width`: light inside, dark edges a tenth as wide. */
export function defaultBandLook(width: number): BandLook {
  return { width, fill: "#fef3c7", edge: "#1c1917", edgeWidth: width / 10 };
}

const ID = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const COLOR = /^#[0-9a-f]{6}$/i;

/**
 * Check a set: ids well-formed and unique; a closed band with as many edges as corners and at least two (three, if all
 * are straight), an open one with one edge less and at least two corners; no edge from a corner to itself; the corners
 * of an arc at the same distance from its center; a width and edge width that are not negative, and colours as
 * `#rrggbb`. An empty list: it is valid.
 */
export function validateBands(set: BandSet): BandProblem[] {
  const problems: BandProblem[] = [];
  const seen = new Set<string>();
  set.bands.forEach((b, i) => {
    if (!ID.test(b.id)) problems.push({ code: "bad-id", band: i });
    if (seen.has(b.id)) problems.push({ code: "duplicate-id", band: i });
    seen.add(b.id);
    const { width, fill, edge, edgeWidth } = b.look;
    if (!(width > 0) || !(edgeWidth >= 0) || ![fill, edge].every((c) => c === null || COLOR.test(c))) problems.push({ code: "bad-look", band: i });
    if (b.closed) {
      for (const code of problemsOf({ id: b.id, corners: b.corners, edges: b.edges, look: { fill: null, stroke: null, line: "solid" } })) problems.push({ code, band: i });
    } else if (b.edges.length !== b.corners.length - 1) problems.push({ code: "edge-count", band: i });
    else if (b.corners.length < 2) problems.push({ code: "too-few-corners", band: i });
    else {
      const size = Math.max(1e-12, ...b.corners.flatMap((p) => b.corners.map((q) => distance(p, q))));
      b.edges.forEach((e, k) => {
        const [p, q] = [b.corners[k], b.corners[k + 1]];
        if (distance(p, q) <= 1e-6 * size) problems.push({ code: "same-corners", band: i });
        if (e.kind === "arc" && Math.abs(distance(e.center, p) - distance(e.center, q)) > 1e-6 * size) problems.push({ code: "not-on-arc", band: i });
      });
    }
  });
  const ids = new Set(set.bands.map((b) => b.id));
  if (set.choices.some((c) => !ids.has(c.over.band))) problems.push({ code: "bad-choice", band: -1 });
  return problems.filter((p, i) => problems.findIndex((q) => q.code === p.code && q.band === p.band) === i);
}

const distance = (p: Vec, q: Vec): number => Math.hypot(p.x - q.x, p.y - q.y);
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const vec = (p: unknown): Vec | null => (isObject(p) && isNum(p.x) && isNum(p.y) ? { x: p.x, y: p.y } : null);

function readBand(b: unknown): Band | null {
  if (!isObject(b) || typeof b.id !== "string" || !Array.isArray(b.corners) || !Array.isArray(b.edges) || typeof b.closed !== "boolean" || !isObject(b.look)) return null;
  const corners = b.corners.map(vec);
  const edges = b.edges.map((e) => {
    if (!isObject(e)) return null;
    if (e.kind === "segment") return { kind: "segment" as const };
    const center = vec(e.center);
    return e.kind === "arc" && center && typeof e.clockwise === "boolean" ? { kind: "arc" as const, center, clockwise: e.clockwise } : null;
  });
  const { width, fill, edge, edgeWidth } = b.look;
  const color = (c: unknown): c is string | null => c === null || typeof c === "string";
  if (corners.some((c) => !c) || edges.some((e) => !e) || !isNum(width) || !isNum(edgeWidth) || !color(fill) || !color(edge)) return null;
  return { id: b.id, corners: corners as Vec[], edges: edges as Band["edges"], closed: b.closed, look: { width, fill, edge, edgeWidth } };
}

/** Read a set from parsed JSON (the metadata of a ».band.svg«) and check it. */
export function parseBands(data: unknown): BandParseResult {
  if (!isObject(data) || data.format !== "tiler-bands" || data.version !== 1 || !Array.isArray(data.bands) || !Array.isArray(data.choices)) {
    return { ok: false, problems: [{ code: "not-a-band-set", band: -1 }] };
  }
  const bands = data.bands.map(readBand);
  const bad = bands.flatMap((b, i): BandProblem[] => (b ? [] : [{ code: "bad-band", band: i }]));
  if (bad.length) return { ok: false, problems: bad };
  const choices = data.choices.map((c) => {
    const at = isObject(c) ? vec(c.at) : null;
    const over = isObject(c) && isObject(c.over) && typeof c.over.band === "string" && isNum(c.over.at) ? { band: c.over.band, at: c.over.at } : null;
    return at && over ? { at, over } : null;
  });
  if (choices.some((c) => !c)) return { ok: false, problems: [{ code: "bad-choice", band: -1 }] };
  const set: BandSet = { format: "tiler-bands", version: 1, bands: bands as Band[], choices: choices as BandSet["choices"] };
  const problems = validateBands(set);
  return problems.length ? { ok: false, problems } : { ok: true, set };
}

/** The next free id for a band: B1, B2, …. */
export function nextBandId(set: BandSet): string {
  const used = new Set(set.bands.map((b) => b.id));
  for (let n = 1; ; n++) if (!used.has(`B${n}`)) return `B${n}`;
}

/** The length of a band's center line. */
export function bandLength(band: Band): number {
  return geometry.lengthOf(band);
}

/** The center line of a band as the `d` of an SVG path, with true arcs (closed with `Z` if the band is). */
export function bandPath(band: Band): string {
  return geometry.pathData(band);
}

/** How far a band's center line passes from a location. */
export function bandDistance(band: Band, at: Vec): number {
  return geometry.distanceTo(band, at);
}

/** The smallest frame around bands, with their width; `null` if there are none. */
export function bandBounds(bands: Band[]): Frame | null {
  const frames = bands.map((b) => {
    const f = tileBounds([{ id: b.id, corners: b.corners, edges: b.closed ? b.edges : [...b.edges, { kind: "segment" }], look: { fill: null, stroke: null, line: "solid" } }]);
    const w = b.look.width / 2;
    return f && { x: f.x - w, y: f.y - w, w: f.w + 2 * w, h: f.h + 2 * w };
  }).filter((f): f is Frame => !!f);
  if (!frames.length) return null;
  const x = Math.min(...frames.map((f) => f.x));
  const y = Math.min(...frames.map((f) => f.y));
  return { x, y, w: Math.max(...frames.map((f) => f.x + f.w)) - x, h: Math.max(...frames.map((f) => f.y + f.h)) - y };
}

/** A crossing and which of its two places lies over. */
export interface ResolvedCrossing extends Crossing {
  over: 0 | 1;
}

/** Whether a choice was made at this crossing; which of its places it puts over. */
function choiceAt(set: BandSet, c: Crossing): 0 | 1 | null {
  const size = Math.max(1, Math.abs(c.at.x), Math.abs(c.at.y));
  const choice = set.choices.find((x) => distance(x.at, c.at) <= 1e-6 * size);
  if (!choice) return null;
  const k = c.places.findIndex((p) => p.band === choice.over.band && Math.abs(p.at - choice.over.at) <= 1e-6 * Math.max(1, p.at));
  return k < 0 ? null : (k as 0 | 1);
}

/** All crossings of the set, and which place lies over at each: as chosen, and else taking turns along each band. */
export function bandCrossings(set: BandSet): ResolvedCrossing[] {
  const crossings = geometry.crossingsOf(set);
  const over = geometry.overOf(set, crossings, (c) => choiceAt(set, c));
  return crossings.map((c, i) => ({ ...c, over: over[i] }));
}

/** The set with the other place over at the crossing nearest to `at` (within `radius`); as it was if there is none. */
export function withCrossingTurned(set: BandSet, at: Vec, radius: number): BandSet {
  const all = bandCrossings(set);
  let best: ResolvedCrossing | null = null;
  for (const c of all) if (distance(c.at, at) <= radius && (!best || distance(c.at, at) < distance(best.at, at))) best = c;
  if (!best) return set;
  const over: BandPlace = best.places[1 - best.over];
  const size = Math.max(1, Math.abs(best.at.x), Math.abs(best.at.y));
  const rest = set.choices.filter((x) => distance(x.at, best!.at) > 1e-6 * size);
  return { ...set, choices: [...rest, { at: best.at, over }] };
}

/** The part of a band's center line from `from` to `to` along it, exactly, as the `d` of an SVG path. */
export function bandPiece(band: Band, from: number, to: number): string {
  return geometry.pieceData(band, from, to);
}

const escape = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n9 = (x: number): number => +x.toFixed(9);

/** The parts of a drawing of bands: CSS rules, definitions, the bands, and the crossings over them (see `bandsSvg`). */
export interface BandDrawing {
  rules: string[];
  defs: string[];
  bands: string[];
  crossings: string[];
}

/**
 * The bands of a set drawn in SVG, in parts; ids and classes begin with `prefix` (so that several drawings can share a
 * document). A band is drawn twice along its center line – the whole width in the colour of its edges, then inside them
 * – and at each crossing the band over is drawn again there: a piece of it, twice as long either way as the bands are
 * wide (not clipped, so that no seam shows where the piece ends: there it lies on itself).
 */
export function bandDrawing(set: BandSet, prefix = ""): BandDrawing {
  const byId = new Map(set.bands.map((band) => [band.id, band]));
  const id = (x: string): string => escape(prefix + x);
  const rules = [
    `.edge, .fill { fill: none; stroke-linejoin: round; stroke-linecap: butt }`,
    ...set.bands.flatMap((band) => [
      `.edge.band-${id(band.id)} { stroke: ${band.look.edge ?? "none"}; stroke-width: ${n9(band.look.width)} }`,
      `.fill.band-${id(band.id)} { stroke: ${band.look.fill ?? "none"}; stroke-width: ${n9(Math.max(0, band.look.width - 2 * band.look.edgeWidth))} }`,
    ]),
  ];
  const defs = set.bands.map((band) => `<path id="${id(band.id)}" d="${geometry.pathData(band)}"/>`);
  const crossings: string[] = [];
  bandCrossings(set).forEach((c, i) => {
    const place = c.places[c.over];
    const band = byId.get(place.band)!;
    const w = Math.max(...c.places.map((p) => byId.get(p.band)!.look.width));
    const d = geometry.pieceData(band, place.at - 2 * w, place.at + 2 * w);
    // The inside a little longer than the edges: it covers where the edges end across the band.
    const inside = geometry.pieceData(band, place.at - 2 * w - band.look.edgeWidth, place.at + 2 * w + band.look.edgeWidth);
    crossings.push(`<g id="${id(`crossing-${i + 1}`)}"><path class="edge band-${id(band.id)}" d="${d}"/><path class="fill band-${id(band.id)}" d="${inside}"/></g>`);
  });
  const bands = set.bands.flatMap((band) => [
    `<use href="#${id(band.id)}" xlink:href="#${id(band.id)}" class="edge band-${id(band.id)}"/>`,
    `<use href="#${id(band.id)}" xlink:href="#${id(band.id)}" class="fill band-${id(band.id)}"/>`,
  ]);
  return { rules, defs, bands, crossings };
}

/**
 * A set as a standalone SVG document, laid out as
 *
 * - `<title>` (if given), `<metadata id="tiler-bands">` with the set as JSON (what tiler reads back),
 * - `<style>` with the look of each band: `.band-B1.edge` (its edges: the whole width) and `.band-B1.fill` (inside them),
 * - `<defs>` with each band's center line as `<path id="B1">`,
 * - `<g id="bands">` with each band drawn twice (`<use class="edge band-B1">`, then `<use class="fill band-B1">`),
 * - `<g id="crossings">` with, at each crossing (`<g id="crossing-1">`, …), the band that lies over drawn again there.
 */
export function bandsSvg(set: BandSet, title?: string, margin = 0.05): string {
  const b = bandBounds(set.bands) ?? { x: 0, y: 0, w: 1, h: 1 };
  const m = margin * Math.max(b.w, b.h, 1e-9);
  const frame = { x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m };
  const scale = 600 / Math.max(frame.w, frame.h);
  const drawing = bandDrawing(set);
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${n9(frame.w * scale)}" height="${n9(frame.h * scale)}" viewBox="${n9(frame.x)} ${n9(frame.y)} ${n9(frame.w)} ${n9(frame.h)}">`,
    ...(title ? [`<title>${escape(title)}</title>`] : []),
    `<metadata id="tiler-bands">${escape(JSON.stringify(set))}</metadata>`,
    `<style>`,
    escape(drawing.rules.join("\n")),
    `</style>`,
    `<defs>`,
    ...drawing.defs,
    `</defs>`,
    `<g id="bands">`,
    ...drawing.bands,
    `</g>`,
    `<g id="crossings">`,
    ...drawing.crossings,
    `</g>`,
    `</svg>`,
    ``,
  ].join("\n");
}
