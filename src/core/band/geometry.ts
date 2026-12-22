// Bands as figures: lengths, places, crossings, pieces (internal; the public functions are in index.ts).
import type { TileEdge, Vec } from "../tile/types";
import { sweepOf } from "../tile/geometry";
import type { Band, BandPlace, BandSet, Crossing } from "./types";

const distance = (p: Vec, q: Vec): number => Math.hypot(p.x - q.x, p.y - q.y);
const n9 = (x: number): number => +x.toFixed(9);

/** The edges of a band, each with its ends and length, and where along the band it begins. */
export interface Piece {
  edge: TileEdge;
  a: Vec;
  b: Vec;
  length: number;
  from: number;
}

export function piecesOf(band: Band): Piece[] {
  const out: Piece[] = [];
  let from = 0;
  band.edges.forEach((edge, i) => {
    const a = band.corners[i];
    const b = band.corners[(i + 1) % band.corners.length];
    const length = edge.kind === "segment" ? distance(a, b) : distance(edge.center, a) * sweepOf(edge, a, b);
    out.push({ edge, a, b, length, from });
    from += length;
  });
  return out;
}

export const lengthOf = (band: Band): number => piecesOf(band).reduce((s, p) => s + p.length, 0);

/** The location `u` along a piece. */
function pointOn(p: Piece, u: number): Vec {
  if (p.edge.kind === "segment") {
    const t = p.length ? u / p.length : 0;
    return { x: p.a.x + t * (p.b.x - p.a.x), y: p.a.y + t * (p.b.y - p.a.y) };
  }
  const { center, clockwise } = p.edge;
  const r = distance(center, p.a);
  const t = Math.atan2(p.a.y - center.y, p.a.x - center.x) + ((clockwise ? 1 : -1) * u) / r;
  return { x: center.x + r * Math.cos(t), y: center.y + r * Math.sin(t) };
}

/** How far along a piece a location on it lies (null: not on the piece). */
function along(p: Piece, q: Vec, tol: number): number | null {
  if (p.edge.kind === "segment") {
    const d = { x: p.b.x - p.a.x, y: p.b.y - p.a.y };
    const t = ((q.x - p.a.x) * d.x + (q.y - p.a.y) * d.y) / (d.x * d.x + d.y * d.y);
    return t >= -1e-9 && t <= 1 + 1e-9 && distance(pointOn(p, t * p.length), q) <= tol ? Math.min(Math.max(t, 0), 1) * p.length : null;
  }
  const { center } = p.edge;
  const r = distance(center, p.a);
  if (Math.abs(distance(center, q) - r) > tol) return null;
  const u = r * sweepOf(p.edge, p.a, q);
  // sweepOf gives a full turn for q = a.
  const v = distance(q, p.a) <= tol ? 0 : u;
  return v <= p.length + tol ? Math.min(v, p.length) : null;
}

/** The points where the circles or lines of two pieces meet (candidates; whether on both pieces is checked after). */
function meetings(p: Piece, q: Piece): Vec[] {
  const line = (s: Piece): [Vec, Vec] => [s.a, s.b];
  const circle = (s: Piece): { c: Vec; r: number } => ({ c: (s.edge as { center: Vec }).center, r: distance((s.edge as { center: Vec }).center, s.a) });
  if (p.edge.kind === "segment" && q.edge.kind === "segment") {
    const [a, b] = line(p);
    const [c, d] = line(q);
    const r = { x: b.x - a.x, y: b.y - a.y };
    const s = { x: d.x - c.x, y: d.y - c.y };
    const den = r.x * s.y - r.y * s.x;
    if (Math.abs(den) < 1e-12 * Math.hypot(r.x, r.y) * Math.hypot(s.x, s.y)) return [];
    const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den;
    return [{ x: a.x + t * r.x, y: a.y + t * r.y }];
  }
  if (p.edge.kind === "segment" || q.edge.kind === "segment") {
    const [s, k] = p.edge.kind === "segment" ? [p, q] : [q, p];
    const [a, b] = line(s);
    const { c, r } = circle(k);
    const d = { x: b.x - a.x, y: b.y - a.y };
    const f = { x: a.x - c.x, y: a.y - c.y };
    const A = d.x * d.x + d.y * d.y;
    const B = 2 * (f.x * d.x + f.y * d.y);
    const disc = B * B - 4 * A * (f.x * f.x + f.y * f.y - r * r);
    if (disc < 0) return [];
    return [-1, 1].map((sign) => {
      const t = (-B + sign * Math.sqrt(disc)) / (2 * A);
      return { x: a.x + t * d.x, y: a.y + t * d.y };
    });
  }
  const P = circle(p);
  const Q = circle(q);
  const d = distance(P.c, Q.c);
  if (d < 1e-12 || d > P.r + Q.r || d < Math.abs(P.r - Q.r)) return [];
  const x = (d * d + P.r * P.r - Q.r * Q.r) / (2 * d);
  const h = Math.sqrt(Math.max(0, P.r * P.r - x * x));
  const u = { x: (Q.c.x - P.c.x) / d, y: (Q.c.y - P.c.y) / d };
  const m = { x: P.c.x + x * u.x, y: P.c.y + x * u.y };
  return [
    { x: m.x - h * u.y, y: m.y + h * u.x },
    { x: m.x + h * u.y, y: m.y - h * u.x },
  ];
}

/** All crossings of the bands of a set: with each other and with themselves; not at the corners where a band's edges meet. */
export function crossingsOf(set: BandSet): Crossing[] {
  const size = Math.max(1e-12, ...set.bands.flatMap((b) => b.corners.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y)))));
  const tol = 1e-7 * size;
  const all = set.bands.map((band) => ({ band, pieces: piecesOf(band) }));
  const out: Crossing[] = [];
  const isCorner = (band: Band, q: Vec): boolean => band.corners.some((c) => distance(c, q) <= tol);
  for (let i = 0; i < all.length; i++) {
    for (let j = i; j < all.length; j++) {
      const [A, B] = [all[i], all[j]];
      A.pieces.forEach((p, pi) => {
        B.pieces.forEach((q, qi) => {
          if (i === j && qi < pi) return;
          for (const x of meetings(p, q)) {
            const u = along(p, x, tol);
            const v = along(q, x, tol);
            if (u === null || v === null) continue;
            // Where a band's edges meet at its own corner, or a band passes through its corner twice, it does not cross itself.
            if (i === j && (qi === pi || isCorner(A.band, x))) continue;
            const places: [BandPlace, BandPlace] = [
              { band: A.band.id, at: p.from + u },
              { band: B.band.id, at: q.from + v },
            ];
            if (!out.some((c) => distance(c.at, x) <= tol && sameSet(c.places, places, tol))) out.push({ at: x, places });
          }
        });
      });
    }
  }
  return out;
}

function sameSet(p: BandPlace[], q: BandPlace[], tol: number): boolean {
  return p.every((a) => q.some((b) => a.band === b.band && Math.abs(a.at - b.at) <= tol));
}

/**
 * Which place lies over at each crossing (0 or 1): where `chosen` says, and elsewhere so that along every band over and
 * under take turns, as far as that is possible (it is not on a closed band with an odd number of crossings on it).
 */
export function overOf(set: BandSet, crossings: Crossing[], chosen: (c: Crossing) => 0 | 1 | null): (0 | 1)[] {
  // Each crossing has two passes; a pass is over (true) or under. The two passes of a crossing differ, and so do
  // passes one after the other along a band.
  const passes = crossings.flatMap((c, i) => c.places.map((place, k) => ({ crossing: i, k, place })));
  const next = new Map<number, number[]>();
  const link = (a: number, b: number): void => {
    next.set(a, [...(next.get(a) ?? []), b]);
    next.set(b, [...(next.get(b) ?? []), a]);
  };
  for (let i = 0; i < passes.length; i += 2) link(i, i + 1);
  for (const band of set.bands) {
    const order = passes.map((p, i) => ({ p, i })).filter(({ p }) => p.place.band === band.id).sort((x, y) => x.p.place.at - y.p.place.at);
    for (let k = 1; k < order.length; k++) link(order[k - 1].i, order[k].i);
    if (band.closed && order.length > 2) link(order[order.length - 1].i, order[0].i);
  }
  const over: (boolean | undefined)[] = new Array(passes.length);
  const spread = (start: number): void => {
    const queue = [start];
    while (queue.length) {
      const a = queue.shift()!;
      for (const b of next.get(a) ?? []) {
        if (over[b] !== undefined) continue;
        over[b] = !over[a];
        queue.push(b);
      }
    }
  };
  // The choices first, then what is left.
  crossings.forEach((c, i) => {
    const k = chosen(c);
    if (k === null) return;
    over[2 * i + k] = true;
    over[2 * i + 1 - k] = false;
  });
  crossings.forEach((c, i) => {
    if (chosen(c) !== null) spread(2 * i);
  });
  for (let i = 0; i < passes.length; i += 2) {
    if (over[i] !== undefined) continue;
    over[i] = true;
    spread(i);
  }
  return crossings.map((_, i) => (over[2 * i] ? 0 : 1));
}

/** The location at `at` along a band. */
export function placeOn(band: Band, at: number): Vec {
  const pieces = piecesOf(band);
  for (const p of pieces) if (at <= p.from + p.length || p === pieces[pieces.length - 1]) return pointOn(p, Math.min(Math.max(at - p.from, 0), p.length));
  return band.corners[0];
}

/** The center line as the `d` of an SVG path, with true arcs. */
export function pathData(band: Band): string {
  return pieceData(band, 0, lengthOf(band));
}

/** The part of the center line from `from` to `to` along the band, exactly (a closed band goes on round its start). */
export function pieceData(band: Band, from: number, to: number): string {
  const pieces = piecesOf(band);
  const total = pieces.reduce((s, p) => s + p.length, 0);
  if (band.closed && (from < 0 || to > total)) {
    // Split where the band closes.
    if (from < 0) return pieceData(band, from + total, total) + pieceData(band, 0, to);
    return pieceData(band, from, total) + pieceData(band, 0, to - total);
  }
  const [s0, s1] = [Math.max(0, from), Math.min(total, to)];
  let d = "";
  for (const p of pieces) {
    const [u0, u1] = [Math.max(s0, p.from) - p.from, Math.min(s1, p.from + p.length) - p.from];
    if (u1 <= u0) continue;
    const [a, b] = [pointOn(p, u0), pointOn(p, u1)];
    if (!d) d = `M${n9(a.x)} ${n9(a.y)}`;
    if (p.edge.kind === "segment") d += `L${n9(b.x)} ${n9(b.y)}`;
    else {
      const r = distance(p.edge.center, p.a);
      const sweep = (u1 - u0) / r;
      if (sweep > 2 * Math.PI - 1e-9) {
        const m = pointOn(p, u0 + (u1 - u0) / 2);
        d += `A${n9(r)} ${n9(r)} 0 0 ${p.edge.clockwise ? 1 : 0} ${n9(m.x)} ${n9(m.y)}`;
      }
      d += `A${n9(r)} ${n9(r)} 0 ${sweep > Math.PI ? 1 : 0} ${p.edge.clockwise ? 1 : 0} ${n9(b.x)} ${n9(b.y)}`;
    }
  }
  return d + (band.closed && from <= 0 && to >= total ? "Z" : "");
}

/** How far the center line passes from a location. */
export function distanceTo(band: Band, q: Vec): number {
  let best = Infinity;
  for (const p of piecesOf(band)) {
    const steps = p.edge.kind === "segment" ? 1 : Math.max(8, Math.ceil(p.length / (distance((p.edge as { center: Vec }).center, p.a) * 0.05)));
    let prev = pointOn(p, 0);
    for (let k = 1; k <= steps; k++) {
      const cur = pointOn(p, (p.length * k) / steps);
      const d = { x: cur.x - prev.x, y: cur.y - prev.y };
      const len = d.x * d.x + d.y * d.y;
      const t = len ? Math.max(0, Math.min(1, ((q.x - prev.x) * d.x + (q.y - prev.y) * d.y) / len)) : 0;
      best = Math.min(best, distance(q, { x: prev.x + t * d.x, y: prev.y + t * d.y }));
      prev = cur;
    }
  }
  return best;
}
