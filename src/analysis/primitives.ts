/**
 * The corners and straight edges of a vector graphic, in the pixels of the
 * picture it is shown as: what symmetry elements can be pinned to exactly.
 *
 * - Corners: the ends of the pieces of paths, lines, polylines, polygons and
 *   rectangles (without rounded corners), and the centers of circles and ellipses.
 * - Edges: the straight pieces among them.
 *
 * Transforms, viewBoxes (with preserveAspectRatio) and <use> are followed;
 * what is not drawn (<defs>, <clipPath>, <mask>, <marker>, <pattern>, <symbol>
 * outside a <use>, display="none") is left out. Text, images and the control
 * points of curves are no corners.
 *
 * Pure functions on a plain tree of elements (svgTree turns a parsed document
 * into one), no DOM.
 */
import type { Point } from "../geometry/isometry";
import { appearance, evaluate, type Sketch } from "../core/construct";

/** An element of an SVG document: its name (without namespace), attributes and child elements; a <style> keeps its text as the attribute "#text". */
export interface SvgNode {
  name: string;
  attributes: Record<string, string>;
  children: SvgNode[];
}

export interface Primitives {
  corners: Point[];
  edges: [Point, Point][];
  /** Infinite lines, each through two points (from a construction: its lines go on beyond the picture). */
  lines?: [Point, Point][];
  /** Circles (also those of ellipses with equal radii), where the picture shows them as circles. */
  circles?: { center: Point; radius: number }[];
}

/** x' = a·x + c·y + e, y' = b·x + d·y + f (as in SVG). */
export interface Matrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

const IDENTITY: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

/** First m, then n. */
function then(m: Matrix, n: Matrix): Matrix {
  return {
    a: n.a * m.a + n.c * m.b,
    b: n.b * m.a + n.d * m.b,
    c: n.a * m.c + n.c * m.d,
    d: n.b * m.c + n.d * m.d,
    e: n.a * m.e + n.c * m.f + n.e,
    f: n.b * m.e + n.d * m.f + n.f,
  };
}

/** A matrix applied to a point. */
export const apply = (m: Matrix, p: Point): Point => ({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f });

const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g;
const numbers = (s: string): number[] => (s.match(NUMBER) ?? []).map(Number);

/** The transform attribute as one matrix (the first function is the outermost); identity if it cannot be read. */
export function parseTransform(s: string | undefined): Matrix {
  if (!s) return IDENTITY;
  let out = IDENTITY;
  for (const [, name, args] of s.matchAll(/([a-zA-Z]+)\s*\(([^)]*)\)/g)) {
    const v = numbers(args);
    let m: Matrix | null = null;
    const rad = ((v[0] ?? 0) * Math.PI) / 180;
    if (name === "matrix" && v.length === 6) m = { a: v[0], b: v[1], c: v[2], d: v[3], e: v[4], f: v[5] };
    else if (name === "translate") m = { ...IDENTITY, e: v[0] ?? 0, f: v[1] ?? 0 };
    else if (name === "scale") m = { ...IDENTITY, a: v[0] ?? 1, d: v[1] ?? v[0] ?? 1 };
    else if (name === "rotate") {
      const [cx, cy] = [v[1] ?? 0, v[2] ?? 0];
      const r = { a: Math.cos(rad), b: Math.sin(rad), c: -Math.sin(rad), d: Math.cos(rad), e: 0, f: 0 };
      m = then(then({ ...IDENTITY, e: -cx, f: -cy }, r), { ...IDENTITY, e: cx, f: cy });
    } else if (name === "skewX") m = { ...IDENTITY, c: Math.tan(rad) };
    else if (name === "skewY") m = { ...IDENTITY, b: Math.tan(rad) };
    if (!m) return IDENTITY;
    // Each function applies inside the ones before it.
    out = then(m, out);
  }
  return out;
}

/** The corners and straight edges of path data, in its own coordinates. */
export function parsePath(d: string): Primitives {
  const corners: Point[] = [];
  const edges: [Point, Point][] = [];
  const tokens = d.match(/[a-zA-Z]|[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) ?? [];
  let i = 0;
  let cmd = "";
  let at: Point = { x: 0, y: 0 };
  let start: Point = at;
  const isNumber = (t: string | undefined): boolean => t !== undefined && !/^[a-zA-Z]$/.test(t);
  /** The next number; arc flags may be written without separators ("011"). */
  const num = (): number => Number(tokens[i++]);
  const flag = (): number => {
    const t = tokens[i];
    if (t.length > 1 && (t[0] === "0" || t[0] === "1") && !t.includes(".")) {
      tokens[i] = t.slice(1);
      return Number(t[0]);
    }
    i++;
    return Number(t);
  };
  const to = (p: Point, straight: boolean): void => {
    if (straight && (p.x !== at.x || p.y !== at.y)) edges.push([at, p]);
    corners.push(p);
    at = p;
  };
  while (i < tokens.length) {
    if (!isNumber(tokens[i])) cmd = tokens[i++];
    else if (!cmd) return { corners, edges }; // numbers before any command: malformed
    const rel = cmd === cmd.toLowerCase();
    const P = (x: number, y: number): Point => (rel ? { x: at.x + x, y: at.y + y } : { x, y });
    const C = cmd.toUpperCase();
    try {
      if (C === "Z") {
        to(start, true);
        corners.pop(); // the start is a corner already
        if (!isNumber(tokens[i])) continue;
        cmd = "";
        continue;
      }
      if (!isNumber(tokens[i])) continue; // a command without numbers: the next one follows
      if (C === "M") {
        at = start = P(num(), num());
        corners.push(at);
        cmd = rel ? "l" : "L"; // further pairs are lines
      } else if (C === "L") to(P(num(), num()), true);
      else if (C === "H") to({ x: rel ? at.x + num() : num(), y: at.y }, true);
      else if (C === "V") to({ x: at.x, y: rel ? at.y + num() : num() }, true);
      else if (C === "C") {
        i += 4;
        to(P(num(), num()), false);
      } else if (C === "S" || C === "Q") {
        i += 2;
        to(P(num(), num()), false);
      } else if (C === "T") to(P(num(), num()), false);
      else if (C === "A") {
        i += 3;
        flag();
        flag();
        to(P(num(), num()), false);
      } else return { corners, edges };
    } catch {
      return { corners, edges };
    }
    if ([at.x, at.y].some((v) => !Number.isFinite(v))) return { corners: [], edges: [] };
  }
  return { corners, edges };
}

/** The mapping of a viewBox onto a viewport of width × height (preserveAspectRatio as in SVG). */
export function viewBoxMatrix(viewBox: string | undefined, width: number, height: number, preserve = "xMidYMid meet"): Matrix {
  const v = numbers(viewBox ?? "");
  if (v.length !== 4 || v[2] <= 0 || v[3] <= 0) return IDENTITY;
  const [x, y, w, h] = v;
  let sx = width / w;
  let sy = height / h;
  const [align, mode] = preserve.trim().split(/\s+/);
  if (align !== "none") {
    const s = mode === "slice" ? Math.max(sx, sy) : Math.min(sx, sy);
    sx = sy = s;
  }
  const extra = (axis: "x" | "y"): number => {
    const room = axis === "x" ? width - w * sx : height - h * sy;
    const where = align === "none" ? "Min" : axis === "x" ? align.slice(1, 4) : align.slice(5, 8);
    return where === "Mid" ? room / 2 : where === "Max" ? room : 0;
  };
  return { a: sx, b: 0, c: 0, d: sy, e: -x * sx + extra("x"), f: -y * sy + extra("y") };
}

/** A length attribute in user units (px; percentages of `of`); null if absent or not a plain length. */
function length(s: string | undefined, of: number): number | null {
  if (s === undefined) return null;
  const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*(px|%)?\s*$/.exec(s);
  if (!m) return null;
  return m[2] === "%" ? (Number(m[1]) / 100) * of : Number(m[1]);
}

const HIDDEN = new Set(["defs", "clipPath", "mask", "marker", "pattern", "symbol", "metadata", "title", "desc", "style", "script", "linearGradient", "radialGradient", "filter", "text", "image", "foreignObject"]);

/**
 * The corners and straight edges of an SVG document shown as a picture of width × height pixels (its root drawn into that box,
 * as a browser draws an SVG image), in those pixels. Corners and edges that come out the same are listed once.
 */
export function primitivesOf(root: SvgNode, width: number, height: number): Primitives {
  const byId = new Map<string, SvgNode>();
  const index = (n: SvgNode): void => {
    if (n.attributes.id) byId.set(n.attributes.id, n);
    n.children.forEach(index);
  };
  index(root);
  const corners: Point[] = [];
  const edges: [Point, Point][] = [];
  const circles: { center: Point; radius: number }[] = [];
  // Classes the document's CSS hides (".tag-x { display: none }"): what has them is not drawn.
  const hidden = new Set<string>();
  const gather = (n: SvgNode): void => {
    if (n.name === "style") {
      const css = n.children.length ? "" : (n.attributes["#text"] ?? "");
      for (const [, selector, body] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        if (!/display\s*:\s*none/i.test(body)) continue;
        for (const one of selector.split(",")) {
          const m = /^\s*\.([A-Za-z_\p{L}][\p{L}\p{N}_-]*)\s*$/u.exec(one);
          if (m) hidden.add(m[1]);
        }
      }
    }
    n.children.forEach(gather);
  };
  gather(root);
  const add = (m: Matrix, p: Primitives): void => {
    corners.push(...p.corners.map((q) => apply(m, q)));
    edges.push(...p.edges.map(([q, r]): [Point, Point] => [apply(m, q), apply(m, r)]));
  };
  /** A viewport of width × height at (x, y) with the element's viewBox. */
  const viewport = (n: SvgNode, x: number, y: number, w: number, h: number): Matrix =>
    then(viewBoxMatrix(n.attributes.viewBox, w, h, n.attributes.preserveAspectRatio), { ...IDENTITY, e: x, f: y });
  const walk = (n: SvgNode, outer: Matrix, size: { w: number; h: number }, depth: number, used = false): void => {
    if (depth > 50 || n.attributes.display === "none" || (HIDDEN.has(n.name) && !(used && n.name === "symbol"))) return;
    if ((n.attributes.class ?? "").split(/\s+/).some((c) => hidden.has(c))) return;
    const a = n.attributes;
    const m = then(parseTransform(a.transform), outer);
    const num = (k: string, of = 0): number => length(a[k], of) ?? 0;
    switch (n.name) {
      case "svg":
      case "symbol": {
        const w = length(a.width, size.w) ?? size.w;
        const h = length(a.height, size.h) ?? size.h;
        const inner = then(viewport(n, num("x", size.w), num("y", size.h), w, h), m);
        const v = numbers(a.viewBox ?? "");
        n.children.forEach((c) => walk(c, inner, v.length === 4 ? { w: v[2], h: v[3] } : { w, h }, depth + 1));
        return;
      }
      case "use": {
        const target = byId.get((a.href ?? a["xlink:href"] ?? "").replace(/^#/, ""));
        if (!target) return;
        const placed = then({ ...IDENTITY, e: num("x", size.w), f: num("y", size.h) }, m);
        if (target.name === "symbol" || target.name === "svg") {
          const w = length(a.width, size.w) ?? length(target.attributes.width, size.w) ?? size.w;
          const h = length(a.height, size.h) ?? length(target.attributes.height, size.h) ?? size.h;
          walk({ ...target, name: "symbol", attributes: { ...target.attributes, width: String(w), height: String(h), x: "0", y: "0" } }, placed, size, depth + 1, true);
        } else walk(target, placed, size, depth + 1, true);
        return;
      }
      case "path":
        add(m, parsePath(a.d ?? ""));
        return;
      case "line": {
        const [p, q] = [{ x: num("x1", size.w), y: num("y1", size.h) }, { x: num("x2", size.w), y: num("y2", size.h) }];
        add(m, { corners: [p, q], edges: p.x === q.x && p.y === q.y ? [] : [[p, q]] });
        return;
      }
      case "polyline":
      case "polygon": {
        const v = numbers(a.points ?? "");
        const ps = Array.from({ length: Math.floor(v.length / 2) }, (_, k) => ({ x: v[2 * k], y: v[2 * k + 1] }));
        const closed = n.name === "polygon" && ps.length > 2;
        const pairs = ps.slice(0, closed ? ps.length : -1).map((p, k): [Point, Point] => [p, ps[(k + 1) % ps.length]]);
        add(m, { corners: ps, edges: pairs.filter(([p, q]) => p.x !== q.x || p.y !== q.y) });
        return;
      }
      case "rect": {
        const [x, y, w, h] = [num("x", size.w), num("y", size.h), num("width", size.w), num("height", size.h)];
        if (w <= 0 || h <= 0 || num("rx", size.w) > 0 || num("ry", size.h) > 0) return;
        const ps = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
        add(m, { corners: ps, edges: ps.map((p, k): [Point, Point] => [p, ps[(k + 1) % 4]]) });
        return;
      }
      case "circle":
      case "ellipse": {
        const c = { x: num("cx", size.w), y: num("cy", size.h) };
        add(m, { corners: [c], edges: [] });
        const r = n.name === "circle" ? num("r", Math.hypot(size.w, size.h) / Math.SQRT2) : num("rx", size.w) === num("ry", size.h) ? num("rx", size.w) : 0;
        // Only where it stays a circle: the transform turns, mirrors, moves and scales evenly.
        // (Up to the rounding of sizes written into a document: a part of an SVG cut out is scaled by its rounded size.)
        const [sx, sy] = [Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)];
        const even = Math.abs(sx - sy) < 1e-4 * sx && Math.abs(m.a * m.c + m.b * m.d) < 1e-4 * sx * sy;
        if (r > 0 && even) circles.push({ center: apply(m, c), radius: (r * (sx + sy)) / 2 });
        return;
      }
      default:
        n.children.forEach((c) => walk(c, m, size, depth + 1));
    }
  };
  const v = numbers(root.attributes.viewBox ?? "");
  const [w, h] = [length(root.attributes.width, width) ?? width, length(root.attributes.height, height) ?? height];
  root.children.forEach((c) => walk(c, rootMatrix(root, width, height), v.length === 4 ? { w: v[2], h: v[3] } : { w, h }, 1));
  return { ...unique({ corners, edges }, Math.max(width, height)), circles };
}

/**
 * The size of an SVG document as it says itself (its root's width and height in pixels, or else its viewBox), unrounded.
 * A browser gives the picture whole pixels (naturalWidth); taking those would stretch it a little, differently across and
 * down, and turn its circles into ellipses. null: the document gives no size of its own (or one in % or other units).
 */
export function svgSize(root: SvgNode): { w: number; h: number } | null {
  const v = numbers(root.attributes.viewBox ?? "");
  const w = length(root.attributes.width, NaN) ?? (v.length === 4 ? v[2] : null);
  const h = length(root.attributes.height, NaN) ?? (v.length === 4 ? v[3] : null);
  return w && h && Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 ? { w, h } : null;
}

/** From the coordinates of the document's root to the pixels of the picture it is shown as (width × height). */
export function rootMatrix(root: SvgNode, width: number, height: number): Matrix {
  const w = length(root.attributes.width, width) ?? width;
  const h = length(root.attributes.height, height) ?? height;
  // The root's own box, stretched onto the picture (a browser draws an SVG image so).
  const fit = { ...IDENTITY, a: width / w, d: height / h };
  const top = then(viewBoxMatrix(root.attributes.viewBox, w, h, root.attributes.preserveAspectRatio), fit);
  return then(parseTransform(root.attributes.transform), top);
}

/**
 * From the coordinates of the construction an SVG document carries (in `<metadata id="tiler-construction">`) to the pixels of
 * the picture it is shown as (width × height): its root's, or – where it is wrapped, as a part of it cut out is – that of
 * the inner <svg> holding it. null: the document carries no construction.
 */
export function sketchMatrix(root: SvgNode, width: number, height: number): Matrix | null {
  const holds = (n: SvgNode): boolean => n.children.some((c) => c.name === "metadata" && c.attributes.id === "tiler-construction");
  const outer = rootMatrix(root, width, height);
  if (holds(root)) return outer;
  const inner = root.children.find((c) => c.name === "svg" && holds(c));
  if (!inner) return null;
  const v = numbers(root.attributes.viewBox ?? "");
  const size = v.length === 4 ? { w: v[2], h: v[3] } : { w: length(root.attributes.width, width) ?? width, h: length(root.attributes.height, height) ?? height };
  const a = inner.attributes;
  const [x, y] = [length(a.x, size.w) ?? 0, length(a.y, size.h) ?? 0];
  const [w, h] = [length(a.width, size.w) ?? size.w, length(a.height, size.h) ?? size.h];
  return then(then(viewBoxMatrix(a.viewBox, w, h, a.preserveAspectRatio), { ...IDENTITY, e: x, f: y }), outer);
}

/**
 * The corners and lines of a construction, exactly as it computes them, in the pixels of a picture (`toImage`: from the
 * construction's coordinates): its points (intersections too, drawn or not), the centers of its circles and its lines without end.
 * Only what is visible in its style.
 */
export function constructionPrimitives(sketch: Sketch, toImage: Matrix): Primitives {
  const values = evaluate(sketch.construction, sketch.placement);
  const looks = appearance(sketch);
  const seen = (id: string): boolean => !looks[id]?.hidden;
  const corners: Point[] = [];
  const lines: [Point, Point][] = [];
  const circles: { center: Point; radius: number }[] = [];
  for (const { id } of sketch.construction.steps) {
    const v = values[id];
    if (!v || !seen(id)) continue;
    if (v.kind === "point") corners.push({ x: v.x, y: v.y });
    else if (v.kind === "circle") {
      corners.push(v.center);
      circles.push({ center: v.center, radius: v.radius });
    }
    else if (v.kind === "line") lines.push([v.a, v.b]);
  }
  const map = (p: Point): Point => apply(toImage, p);
  const size = Math.max(1, ...corners.map((p) => Math.max(Math.abs(map(p).x), Math.abs(map(p).y))));
  const out = unique({ corners: corners.map(map), edges: [] }, size);
  const k = Math.hypot(toImage.a, toImage.b);
  return { ...out, lines: lines.map(([p, q]): [Point, Point] => [map(p), map(q)]), circles: circles.map((c) => ({ center: map(c.center), radius: c.radius * k })) };
}

/** Corners and edges listed once (equal up to rounding; edges in either direction). */
function unique(p: Primitives, size: number): Primitives {
  const tol = 1e-9 * size;
  const same = (p: Point, q: Point): boolean => Math.abs(p.x - q.x) <= tol && Math.abs(p.y - q.y) <= tol;
  const corners: Point[] = [];
  const seen = new Map<string, Point[]>();
  const key = (q: Point): string => `${Math.round(q.x / (1e-6 * size))},${Math.round(q.y / (1e-6 * size))}`;
  for (const q of p.corners) {
    if (![q.x, q.y].every(Number.isFinite)) continue;
    const near = seen.get(key(q)) ?? [];
    if (near.some((o) => same(o, q))) continue;
    near.push(q);
    seen.set(key(q), near);
    corners.push(q);
  }
  const edges: [Point, Point][] = [];
  const known = new Map<string, [Point, Point][]>();
  for (const [q, r] of p.edges) {
    if (![q.x, q.y, r.x, r.y].every(Number.isFinite)) continue;
    const k = [key(q), key(r)].sort().join(" ");
    const near = known.get(k) ?? [];
    if (near.some(([s, t]) => (same(s, q) && same(t, r)) || (same(s, r) && same(t, q)))) continue;
    near.push([q, r]);
    known.set(k, near);
    edges.push([q, r]);
  }
  return { corners, edges };
}

/** A parsed SVG document (DOMParser) as a plain tree; null if it is no SVG. */
export function svgTree(doc: { documentElement: unknown }): SvgNode | null {
  type El = { localName: string; attributes: ArrayLike<{ name: string; value: string }>; children: ArrayLike<El> };
  type Text = El & { textContent: string | null };
  const convert = (e: El): SvgNode => ({
    name: e.localName,
    // The text of a <style>, for the classes it hides.
    attributes: { ...Object.fromEntries(Array.from(e.attributes, (x) => [x.name === "xlink:href" ? "xlink:href" : x.name, x.value])), ...(e.localName === "style" ? { "#text": (e as Text).textContent ?? "" } : {}) },
    children: Array.from(e.children, convert),
  });
  const root = doc.documentElement as El | null;
  return root && root.localName === "svg" ? convert(root) : null;
}

const distance = (p: Point, q: Point): number => Math.hypot(p.x - q.x, p.y - q.y);

/** The corner nearest to p within `radius`, or null. */
export function cornerAt(prims: Primitives, p: Point, radius: number): Point | null {
  let best: Point | null = null;
  let reach = radius;
  for (const q of prims.corners) {
    const d = distance(p, q);
    if (d <= reach) [best, reach] = [q, d];
  }
  return best;
}

/** The foot of p on the line through a and b. */
function foot(a: Point, b: Point, p: Point): Point {
  const d = { x: b.x - a.x, y: b.y - a.y };
  const t = ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / (d.x * d.x + d.y * d.y);
  return { x: a.x + t * d.x, y: a.y + t * d.y };
}

/**
 * An axis drawn from `from` to `to` along a straight edge: the edge whose line passes within `radius` of both (and that is near
 * the drawing at all), the nearest first; null if there is none. Its result is the line exactly, through the feet of both points.
 */
export function edgeAlong(prims: Primitives, from: Point, to: Point, radius: number): { edge: [Point, Point]; points: [Point, Point] } | null {
  let best: { edge: [Point, Point]; points: [Point, Point] } | null = null;
  let reach = Infinity;
  const endless = new Set(prims.lines ?? []);
  for (const edge of [...prims.edges, ...(prims.lines ?? [])]) {
    const [a, b] = edge;
    const [p, q] = [foot(a, b, from), foot(a, b, to)];
    const d = Math.max(distance(p, from), distance(q, to));
    if (d > radius || d >= reach) continue;
    if (endless.has(edge)) {
      // A line has no ends to be near.
      [best, reach] = [{ edge: [p, q], points: [p, q] }, d];
      continue;
    }
    // Near the edge itself, not only its line: one of the drawn ends lies beside it (or the edge lies between them).
    const along = (r: Point): number => ((r.x - a.x) * (b.x - a.x) + (r.y - a.y) * (b.y - a.y)) / distance(a, b) ** 2;
    const [s, t] = [along(p), along(q)].sort((x, y) => x - y);
    const slack = radius / distance(a, b);
    if (t < -slack || s > 1 + slack) continue;
    [best, reach] = [{ edge, points: [p, q] }, d];
  }
  return best;
}
