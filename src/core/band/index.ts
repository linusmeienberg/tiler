/**
 * Bands: public functions.
 *
 * In the view Parkettierung a band is a flat line: band lines of segments and circular arcs with exactly given corners,
 * open or closed, saved as sets in ».band.svg« files (a drawing with the set as JSON in its metadata). In the view
 * Mosaik the placed lines whose ends meet exactly are joined into strands (`joinStrands`), their crossings are found,
 * and at each one strand lies over the other – as decided there, else by a fixed rule; drawn as bands of a width with
 * their edges (`bandDrawing`).
 * All functions are pure: plain data in, plain data out, no hidden state and no exceptions.
 */
import type { BandGroup, BandLine, BandLook, BandParseResult, BandProblem, BandSet, Crossing } from "./types";
import type { Frame, Vec } from "../tile/types";
import { problemsOf } from "../tile/geometry";
import { tileBounds } from "../tile/index";
import * as geometry from "./geometry";

export type * from "./types";

/** An empty set. */
export function emptyBandSet(): BandSet {
  return { format: "tiler-bands", version: 1, lines: [] };
}

/** The look of bands of width `width`: light inside, dark edges a tenth as wide. */
export function defaultBandLook(width: number): BandLook {
  return { width, fill: "#fef3c7", edge: "#1c1917", edgeWidth: width / 10 };
}

const ID = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const distance = (p: Vec, q: Vec): number => Math.hypot(p.x - q.x, p.y - q.y);

/**
 * Check a set: ids well-formed and unique (those of lines, composite bands and their lines together); a closed line with
 * as many edges as corners and at least two (three, if all are straight), an open one with one edge less and at least two
 * corners; no edge from a corner to itself; the corners of an arc at the same distance from its center; a composite band
 * with at least two lines, each a line so. An empty list: it is valid.
 */
export function validateBands(set: BandSet): BandProblem[] {
  const problems: BandProblem[] = [];
  const seen = new Set<string>();
  const check = (b: BandLine, i: number, group?: number): void => {
    const at = group === undefined ? { band: i } : { band: i, group };
    if (!ID.test(b.id)) problems.push({ code: "bad-id", ...at });
    if (seen.has(b.id)) problems.push({ code: "duplicate-id", ...at });
    seen.add(b.id);
    if (b.closed) {
      for (const code of problemsOf({ id: b.id, corners: b.corners, edges: b.edges, look: { fill: null, stroke: null, line: "solid" } })) problems.push({ code, ...at });
    } else if (b.edges.length !== b.corners.length - 1) problems.push({ code: "edge-count", ...at });
    else if (b.corners.length < 2) problems.push({ code: "too-few-corners", ...at });
    else {
      const size = Math.max(1e-12, ...b.corners.flatMap((p) => b.corners.map((q) => distance(p, q))));
      b.edges.forEach((e, k) => {
        const [p, q] = [b.corners[k], b.corners[k + 1]];
        if (distance(p, q) <= 1e-6 * size) problems.push({ code: "same-corners", ...at });
        if (e.kind === "arc" && Math.abs(distance(e.center, p) - distance(e.center, q)) > 1e-6 * size) problems.push({ code: "not-on-arc", ...at });
      });
    }
  };
  set.lines.forEach((b, i) => check(b, i));
  (set.groups ?? []).forEach((g, k) => {
    if (!ID.test(g.id)) problems.push({ code: "bad-id", band: -1, group: k });
    if (seen.has(g.id)) problems.push({ code: "duplicate-id", band: -1, group: k });
    seen.add(g.id);
    if (g.lines.length < 2) problems.push({ code: "too-few-parts", band: -1, group: k });
    g.lines.forEach((b, i) => check(b, i, k));
  });
  return problems.filter((p, i) => problems.findIndex((q) => q.code === p.code && q.band === p.band && q.group === p.group) === i);
}

/** All lines of a set as they lie: its lines, and those of its composite bands. */
export function allLines(set: BandSet): BandLine[] {
  return [...set.lines, ...(set.groups ?? []).flatMap((g) => g.lines)];
}

/** A composite band of copies of `lines`, named after it: `id-1`, `id-2`, …. */
export function bandGroup(id: string, lines: BandLine[]): BandGroup {
  return { id, lines: lines.map((l, i) => ({ ...l, id: `${id}-${i + 1}` })) };
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const vec = (p: unknown): Vec | null => (isObject(p) && isNum(p.x) && isNum(p.y) ? { x: p.x, y: p.y } : null);

function readLine(b: unknown): BandLine | null {
  if (!isObject(b) || typeof b.id !== "string" || !Array.isArray(b.corners) || !Array.isArray(b.edges) || typeof b.closed !== "boolean") return null;
  const corners = b.corners.map(vec);
  const edges = b.edges.map((e) => {
    if (!isObject(e)) return null;
    if (e.kind === "segment") return { kind: "segment" as const };
    const center = vec(e.center);
    return e.kind === "arc" && center && typeof e.clockwise === "boolean" ? { kind: "arc" as const, center, clockwise: e.clockwise } : null;
  });
  if (corners.some((c) => !c) || edges.some((e) => !e)) return null;
  return { id: b.id, corners: corners as Vec[], edges: edges as BandLine["edges"], closed: b.closed };
}

/** Read a set from parsed JSON (the metadata of a ».band.svg«) and check it. */
export function parseBands(data: unknown): BandParseResult {
  if (!isObject(data) || data.format !== "tiler-bands" || data.version !== 1 || !Array.isArray(data.lines)) return { ok: false, problems: [{ code: "not-a-band-set", band: -1 }] };
  if (data.groups !== undefined && !Array.isArray(data.groups)) return { ok: false, problems: [{ code: "not-a-band-set", band: -1 }] };
  const lines = data.lines.map(readLine);
  const groups = ((data.groups as unknown[] | undefined) ?? []).map((g): BandGroup | null => {
    if (!isObject(g) || typeof g.id !== "string" || !Array.isArray(g.lines)) return null;
    const ls = g.lines.map(readLine);
    return ls.every((l) => l) ? { id: g.id, lines: ls as BandLine[] } : null;
  });
  const bad = [...lines.flatMap((b, i): BandProblem[] => (b ? [] : [{ code: "bad-band", band: i }])), ...groups.flatMap((g, k): BandProblem[] => (g ? [] : [{ code: "bad-band", band: -1, group: k }]))];
  if (bad.length) return { ok: false, problems: bad };
  const set: BandSet = { format: "tiler-bands", version: 1, lines: lines as BandLine[], ...(groups.length ? { groups: groups as BandGroup[] } : {}) };
  const problems = validateBands(set);
  return problems.length ? { ok: false, problems } : { ok: true, set };
}

/** The next free id for a band line: B1, B2, …. */
export function nextBandId(set: BandSet): string {
  const used = new Set([...allLines(set), ...(set.groups ?? [])].map((b) => b.id));
  for (let n = 1; ; n++) if (!used.has(`B${n}`)) return `B${n}`;
}

/** The next free id for a composite band: BG1, BG2, …. */
export function nextBandGroupId(set: BandSet): string {
  const used = new Set([...allLines(set), ...(set.groups ?? [])].map((b) => b.id));
  for (let n = 1; ; n++) if (!used.has(`BG${n}`)) return `BG${n}`;
}

/** The length of a line. */
export function bandLength(line: BandLine): number {
  return geometry.lengthOf(line);
}

/** A line as the `d` of an SVG path, with true arcs (closed with `Z` if it is). */
export function bandPath(line: BandLine): string {
  return geometry.pathData(line);
}

/** The part of a line from `from` to `to` along it, exactly, as the `d` of an SVG path (a closed line goes on round its start). */
export function bandPiece(line: BandLine, from: number, to: number): string {
  return geometry.pieceData(line, from, to);
}

/** How far a line passes from a location. */
export function bandDistance(line: BandLine, at: Vec): number {
  return geometry.distanceTo(line, at);
}

/** The smallest frame around lines, widened by half of `width` on every side; `null` if there are none. */
export function bandBounds(lines: BandLine[], width = 0): Frame | null {
  const frames = lines
    .map((b) => tileBounds([{ id: b.id, corners: b.corners, edges: b.closed ? b.edges : [...b.edges, { kind: "segment" }], look: { fill: null, stroke: null, line: "solid" } }]))
    .filter((f): f is Frame => !!f);
  if (!frames.length) return null;
  const w = width / 2;
  const x = Math.min(...frames.map((f) => f.x)) - w;
  const y = Math.min(...frames.map((f) => f.y)) - w;
  return { x, y, w: Math.max(...frames.map((f) => f.x + f.w)) + w - x, h: Math.max(...frames.map((f) => f.y + f.h)) + w - y };
}

/**
 * Lines joined into strands where their ends meet exactly (up to rounding): each strand a line, open or closed where it
 * comes back to its start, with the ids `prefix`1, `prefix`2, …. Where more than two ends meet, they are joined two by two.
 */
export function joinStrands(lines: BandLine[], prefix = "S"): BandLine[] {
  const size = Math.max(1e-12, ...lines.flatMap((b) => b.corners.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y)))));
  return geometry.strandsOf(lines, 1e-9 * size, prefix);
}

/**
 * The crossings of strands (with each other and with themselves), each decided: `chosen` says which place lies over
 * where a decision was made (null: none); elsewhere the strand passing in the smaller direction (radians from 0 to π)
 * lies over – a rule that gives the same at every copy of a crossing moved by a translation.
 */
export function crossingsOf(strands: BandLine[], chosen: (c: Omit<Crossing, "over">) => 0 | 1 | null = () => null): Crossing[] {
  return geometry.crossingsOf(strands).map((c) => {
    const k = chosen(c);
    return { ...c, over: k ?? (c.directions[0] <= c.directions[1] ? 0 : 1) };
  });
}

/** Which place lies over at each crossing if, along every strand, over and under take turns (as far as possible). */
export function alternated(strands: BandLine[], crossings: Omit<Crossing, "over">[]): (0 | 1)[] {
  return geometry.overOf(strands, crossings, () => null);
}

/** The parts of a drawing of bands: CSS rules, definitions, the bands, and the crossings over them. */
export interface BandDrawing {
  rules: string[];
  defs: string[];
  bands: string[];
  crossings: string[];
}

const escape = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n9 = (x: number): number => +x.toFixed(9);

/**
 * Strands drawn in SVG as bands of the look `look`, in parts; ids begin with `prefix`. A strand is drawn twice along its
 * center line – the whole width in the colour of the edges (class `band-edge`), then inside them (`band-fill`) – and at
 * each crossing the strand over is drawn again there: a piece of it, twice as long either way as the band is wide, its
 * inside an edge width longer (not clipped, so that no seam shows).
 */
export function bandDrawing(strands: BandLine[], crossings: Crossing[], look: BandLook, prefix = ""): BandDrawing {
  const id = (x: string): string => escape(prefix + x);
  const rules = [
    `.band-edge, .band-fill { fill: none; stroke-linejoin: round; stroke-linecap: butt }`,
    `.band-edge { stroke: ${look.edge ?? "none"}; stroke-width: ${n9(look.width)} }`,
    `.band-fill { stroke: ${look.fill ?? "none"}; stroke-width: ${n9(Math.max(0, look.width - 2 * look.edgeWidth))} }`,
  ];
  const byId = new Map(strands.map((s) => [s.id, s]));
  const defs = strands.map((s) => `<path id="${id(s.id)}" d="${geometry.pathData(s)}"/>`);
  const bands = strands.flatMap((s) => [`<use href="#${id(s.id)}" xlink:href="#${id(s.id)}" class="band-edge"/>`, `<use href="#${id(s.id)}" xlink:href="#${id(s.id)}" class="band-fill"/>`]);
  const w = look.width;
  const over = crossings.map((c, i) => {
    const place = c.places[c.over];
    const s = byId.get(place.band)!;
    const edge = geometry.pieceData(s, place.at - 2 * w, place.at + 2 * w);
    const inside = geometry.pieceData(s, place.at - 2 * w - look.edgeWidth, place.at + 2 * w + look.edgeWidth);
    return `<g id="${id(`crossing-${i + 1}`)}"><path class="band-edge" d="${edge}"/><path class="band-fill" d="${inside}"/></g>`;
  });
  return { rules, defs, bands, crossings: over };
}

/**
 * A set as a standalone SVG document: the lines flat, as they are made in the Parkettierung. Laid out as `<title>` (if
 * given), `<metadata id="tiler-bands">` with the set as JSON (what tiler reads back), `<style>`, and `<g id="bands">` with
 * one `<path id="B1" class="band-line">` per line, with true arcs, then one `<g id="BG1" class="band-group">` per composite
 * band with a path for each of its lines (`#BG1-1`, …).
 */
export function bandsSvg(set: BandSet, title?: string, margin = 0.05): string {
  const b = bandBounds(allLines(set)) ?? { x: 0, y: 0, w: 1, h: 1 };
  const m = margin * Math.max(b.w, b.h, 1e-9);
  const frame = { x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m };
  const scale = 600 / Math.max(frame.w, frame.h);
  const unit = Math.max(frame.w, frame.h) / 400;
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n9(frame.w * scale)}" height="${n9(frame.h * scale)}" viewBox="${n9(frame.x)} ${n9(frame.y)} ${n9(frame.w)} ${n9(frame.h)}">`,
    ...(title ? [`<title>${escape(title)}</title>`] : []),
    `<metadata id="tiler-bands">${escape(JSON.stringify(set))}</metadata>`,
    `<style>`,
    escape(`.band-line { fill: none; stroke: #7c3aed; stroke-width: ${n9(2 * unit)}; stroke-linejoin: round; stroke-linecap: round }`),
    `</style>`,
    `<g id="bands">`,
    ...set.lines.map((l) => `<path id="${escape(l.id)}" class="band-line" d="${geometry.pathData(l)}"/>`),
    ...(set.groups ?? []).flatMap((g) => [`<g id="${escape(g.id)}" class="band-group">`, ...g.lines.map((l) => `<path id="${escape(l.id)}" class="band-line" d="${geometry.pathData(l)}"/>`), `</g>`]),
    `</g>`,
    `</svg>`,
    ``,
  ].join("\n");
}
