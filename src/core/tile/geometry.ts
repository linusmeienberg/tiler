// Tiles as figures (internal; the public functions are in index.ts).
import type { Frame, Tile, TileEdge, Vec } from "./types";

const distance = (p: Vec, q: Vec): number => Math.hypot(p.x - q.x, p.y - q.y);
/** Relative tolerance for corners on their arcs and corners that are the same. */
const ON = 1e-6;

export const next = (tile: Tile, i: number): Vec => tile.corners[(i + 1) % tile.corners.length];

/** The size of a tile, for tolerances. */
function sizeOf(tile: Tile): number {
  return Math.max(1e-12, ...tile.corners.flatMap((p) => tile.corners.map((q) => distance(p, q))));
}

/** The angle swept along an arc edge from `a` to `b`: positive, at most a full turn. */
export function sweepOf(edge: Extract<TileEdge, { kind: "arc" }>, a: Vec, b: Vec): number {
  const s = Math.atan2(a.y - edge.center.y, a.x - edge.center.x);
  const e = Math.atan2(b.y - edge.center.y, b.x - edge.center.x);
  let d = edge.clockwise ? e - s : s - e;
  while (d <= 0) d += 2 * Math.PI;
  while (d > 2 * Math.PI) d -= 2 * Math.PI;
  return d;
}

/** Problems of one tile, as codes. */
export function problemsOf(tile: Tile): ("too-few-corners" | "edge-count" | "same-corners" | "not-on-arc")[] {
  const n = tile.corners.length;
  if (tile.edges.length !== n) return ["edge-count"];
  const arcs = tile.edges.filter((e) => e.kind === "arc").length;
  if (n < 2 || (n === 2 && arcs === 0)) return ["too-few-corners"];
  const tol = ON * sizeOf(tile);
  const out: ("same-corners" | "not-on-arc")[] = [];
  tile.corners.forEach((p, i) => {
    if (distance(p, next(tile, i)) <= tol) out.push("same-corners");
    const e = tile.edges[i];
    if (e.kind === "arc" && Math.abs(distance(e.center, p) - distance(e.center, next(tile, i))) > tol) out.push("not-on-arc");
  });
  return [...new Set(out)];
}

const n6 = (x: number): number => +x.toFixed(9);

/** The outline as the `d` of an SVG path, with true arcs. */
export function pathData(tile: Tile): string {
  const [first] = tile.corners;
  let d = `M${n6(first.x)} ${n6(first.y)}`;
  tile.edges.forEach((e, i) => {
    const a = tile.corners[i];
    const b = next(tile, i);
    if (e.kind === "segment") d += `L${n6(b.x)} ${n6(b.y)}`;
    else {
      const r = distance(e.center, a);
      const sweep = sweepOf(e, a, b);
      // A full turn cannot be one SVG arc: two halves.
      if (sweep > 2 * Math.PI - 1e-9) {
        const m = { x: 2 * e.center.x - a.x, y: 2 * e.center.y - a.y };
        d += `A${n6(r)} ${n6(r)} 0 0 ${e.clockwise ? 1 : 0} ${n6(m.x)} ${n6(m.y)}`;
      }
      d += `A${n6(r)} ${n6(r)} 0 ${sweep > Math.PI ? 1 : 0} ${e.clockwise ? 1 : 0} ${n6(b.x)} ${n6(b.y)}`;
    }
  });
  return d + "Z";
}

/** The outline as a polygon: arcs divided into pieces of at most `step` radians. */
export function outline(tile: Tile, step = Math.PI / 36): Vec[] {
  const out: Vec[] = [];
  tile.edges.forEach((e, i) => {
    const a = tile.corners[i];
    out.push(a);
    if (e.kind !== "arc") return;
    const b = next(tile, i);
    const r = distance(e.center, a);
    const start = Math.atan2(a.y - e.center.y, a.x - e.center.x);
    const sweep = sweepOf(e, a, b);
    const k = Math.ceil(sweep / step - 1e-9);
    for (let j = 1; j < k; j++) {
      const t = start + (e.clockwise ? 1 : -1) * (sweep * j) / k;
      out.push({ x: e.center.x + r * Math.cos(t), y: e.center.y + r * Math.sin(t) });
    }
  });
  return out;
}

/** Whether a location lies inside the tile (even–odd, on its outline as a polygon). */
export function contains(tile: Tile, p: Vec): boolean {
  const poly = outline(tile, Math.PI / 180);
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i], poly[j]];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** The smallest frame around tiles; null if there are none. */
export function bounds(tiles: Tile[]): Frame | null {
  const ps = tiles.flatMap((t) => outline(t, Math.PI / 180));
  if (!ps.length) return null;
  const xs = ps.map((p) => p.x);
  const ys = ps.map((p) => p.y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** Of the two arcs around `center` from `a` to `b`, the one that passes nearer to `near`. */
export function arcThrough(center: Vec, a: Vec, b: Vec, near: Vec): Extract<TileEdge, { kind: "arc" }> {
  const r = distance(center, a);
  const along = (clockwise: boolean): number => {
    const e = { kind: "arc" as const, center, clockwise };
    const sweep = sweepOf(e, a, b);
    const start = Math.atan2(a.y - center.y, a.x - center.x);
    let best = Infinity;
    for (let j = 0; j <= 48; j++) {
      const t = start + (clockwise ? 1 : -1) * (sweep * j) / 48;
      best = Math.min(best, distance({ x: center.x + r * Math.cos(t), y: center.y + r * Math.sin(t) }, near));
    }
    return best;
  };
  return { kind: "arc", center, clockwise: along(true) <= along(false) };
}
