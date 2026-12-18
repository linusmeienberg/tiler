/**
 * Placing a group's orbifold into the image (prototype, branch "einpassen").
 *
 * 1. Narrowing: the marked elements are compared with the groups by their
 *    identity only – kind and rotation order –, never by their position.
 * 2. Template: for the chosen group, the canonical orbifold of its standard
 *    realization. Its features – rotation centers at vertices, mirror edges,
 *    edges glued by glide reflections, the lattice – are what the user
 *    assigns the marked elements to (drag and drop; nothing is guessed, only
 *    a feature that is the single one of its identity is assigned directly).
 * 3. Fit: a transformation S (image → template) that keeps the group's
 *    required properties – a similarity for square and hexagonal lattices,
 *    plus independent stretching along the mirror axes for rectangular and
 *    centered ones, any affine map for oblique ones – minimizing the
 *    deviation of the assigned elements. If the assignments do not fix S,
 *    the features that would are reported.
 * 4. Correction: the marked elements are moved onto the fitted template.
 *
 * No DOM.
 */
import type { OrbifoldDomain } from "./canonical";
import type { Generator } from "./group";
import { DEFAULT_PARAMS, findGroup, realize, type LatticeKind, type Realization } from "./groups";
import { compose, type Isometry, type Point } from "./isometry";
import type { SceneElement } from "./scene";
import { buildTiling } from "./tiling";

export type FeatureKind = "center" | "mirror" | "glide" | "lattice";

export interface Feature {
  id: string;
  /** Short name shown at the feature: A, B … for centers, a, b … for edges, "Gitter". */
  label: string;
  kind: FeatureKind;
  /** center: rotation order and whether it is a mirror corner. */
  order?: number;
  corner?: boolean;
  /** center: its position; mirror/glide: two points of the line (the edge). */
  points: Point[];
}

export interface Template {
  conway: string;
  lattice: LatticeKind;
  realization: Realization;
  domain: OrbifoldDomain;
  /** Primitive translations of the template. */
  t1: Point;
  t2: Point;
  features: Feature[];
}

const cache = new Map<string, Template | null>();

/** The template of a group: its canonical orbifold and assignable features (cached). */
export function templateOf(conway: string): Template | null {
  if (cache.has(conway)) return cache.get(conway)!;
  const group = findGroup(conway);
  const realization = realize(group, DEFAULT_PARAMS);
  const tiling = buildTiling(realization, { x: 0.1234, y: 0.2345 }, "orbifold");
  let t: Template | null = null;
  if (tiling?.orbifold) {
    const d = tiling.orbifold;
    const features: Feature[] = [];
    let corner = 0;
    let edge = 0;
    const n = d.polygon.length;
    // Vertices that are rotation centers, in polygon order.
    for (const v of d.polygon) {
      const s = d.singular.find((z) => Math.hypot(z.point.x - v.x, z.point.y - v.y) < 1e-6);
      if (!s || s.order < 2) continue;
      features.push({ id: `v${corner}`, label: String.fromCharCode(65 + corner++), kind: "center", order: s.order, corner: s.corner, points: [v] });
    }
    d.edges.forEach((e, i) => {
      const a = d.polygon[i];
      const b = d.polygon[(i + 1) % n];
      if (e.kind === "mirror") features.push({ id: `e${i}`, label: String.fromCharCode(97 + edge++), kind: "mirror", points: [a, b] });
      else if (e.kind === "glued" && e.via === "glide") features.push({ id: `e${i}`, label: String.fromCharCode(97 + edge++), kind: "glide", points: [a, b] });
    });
    features.push({ id: "lattice", label: "Gitter", kind: "lattice", points: [] });
    t = { conway, lattice: group.lattice, realization, domain: d, t1: tiling.translations.t1, t2: tiling.translations.t2, features };
  }
  cache.set(conway, t);
  return t;
}

// --- 1. narrowing by identity -------------------------------------------------------

/** What a group offers, by identity: rotation orders, mirrors, glide reflections (not mirrors). */
export function identityOf(conway: string): { orders: Set<number>; mirrors: boolean; glides: boolean } {
  const t = templateOf(conway);
  const inv = t ? buildTiling(t.realization, { x: 0.1234, y: 0.2345 }, "orbifold")?.inventory : null;
  return {
    orders: new Set(inv?.classes.map((c) => c.order) ?? []),
    mirrors: (inv?.mirrors.length ?? 0) > 0,
    glides: (inv?.glides.length ?? 0) > 0,
  };
}

const identities = new Map<string, ReturnType<typeof identityOf>>();

/** null if the group has elements of the same identity as every marked one, otherwise why not. */
export function incompatibility(conway: string, marked: readonly SceneElement[]): string | null {
  if (!identities.has(conway)) identities.set(conway, identityOf(conway));
  const g = identities.get(conway)!;
  for (const el of marked) {
    if (el.kind === "rotation" && !g.orders.has(el.order ?? 2)) return `hat kein ${el.order ?? 2}-Zentrum`;
    if (el.kind === "mirror" && !g.mirrors) return "hat keine Spiegelachsen";
    if (el.kind === "glide" && !g.glides) return "hat keine Gleitachsen";
  }
  return null;
}

// --- 2. assignment ----------------------------------------------------------------------

/** Can the marked element stand for the feature (same kind; same order for centers)? */
export function matches(el: SceneElement, f: Feature): boolean {
  switch (f.kind) {
    case "center":
      return el.kind === "rotation" && (el.order ?? 2) === f.order;
    case "mirror":
      return el.kind === "mirror";
    case "glide":
      return el.kind === "glide";
    case "lattice":
      return el.kind === "lattice" && el.points.length >= 3;
  }
}

/**
 * Assignments that need no choice: an element whose identity occurs exactly
 * once among the marked elements and exactly once among the features.
 */
export function uniqueAssignments(t: Template, marked: readonly SceneElement[], assigned: Record<number, string>): Record<number, string> {
  const out = { ...assigned };
  const taken = new Set(Object.values(out));
  for (const el of marked) {
    if (out[el.id]) continue;
    const sameElements = marked.filter((m) => t.features.some((f) => matches(el, f) && matches(m, f)));
    const candidates = t.features.filter((f) => matches(el, f));
    if (sameElements.length === 1 && candidates.length === 1 && !taken.has(candidates[0].id)) {
      out[el.id] = candidates[0].id;
      taken.add(candidates[0].id);
    }
  }
  return out;
}

// --- 3. fit --------------------------------------------------------------------------

type Family = "similarity" | "stretch" | "affine";

function familyOf(lattice: LatticeKind): Family {
  return lattice === "oblique" ? "affine" : lattice === "rect" || lattice === "centered" ? "stretch" : "similarity";
}

/**
 * Directions (template coordinates) in which shifting the whole template does
 * not change the group: these need not be fixed by the assignments. o: any
 * shift; **, xx, *x: along their axes (horizontal in the template).
 */
function shiftInvariant(conway: string): Point[] {
  if (conway === "o") return [{ x: 1, y: 0 }, { x: 0, y: 1 }];
  if (conway === "**" || conway === "xx" || conway === "*x") return [{ x: 1, y: 0 }];
  return [];
}

function centroid(points: Point[]): Point {
  return { x: points.reduce((s, p) => s + p.x, 0) / points.length, y: points.reduce((s, p) => s + p.y, 0) / points.length };
}

/** Number of free parameters of the transformation. */
function freedom(f: Family): number {
  return f === "similarity" ? 4 : f === "stretch" ? 5 : 6;
}

/** One assigned element, as data for the fit: image side and template side. */
interface Pair {
  feature: Feature;
  el: SceneElement;
}

/** An affine map as an Isometry-shaped record (a b; c d | tx ty). */
type Affine = Isometry;

/** Inverse of an affine map (isometry.ts' inverse assumes an orthogonal linear part). */
function inverse(m: Affine): Affine {
  const det = m.a * m.d - m.b * m.c;
  const a = m.d / det;
  const b = -m.b / det;
  const c = -m.c / det;
  const d = m.a / det;
  return { a, b, c, d, tx: -(a * m.tx + b * m.ty), ty: -(c * m.tx + d * m.ty) };
}

const applyA = (m: Affine, p: Point): Point => ({ x: m.a * p.x + m.b * p.y + m.tx, y: m.c * p.x + m.d * p.y + m.ty });
const linear = (m: Affine, v: Point): Point => ({ x: m.a * v.x + m.b * v.y, y: m.c * v.x + m.d * v.y });

/** Linear rows (coefficients over the unknowns u, right-hand side) for one pair, given how S acts. */
type RowsFn = (p: Point) => { x: number[]; y: number[] };

function latticeVectors(el: SceneElement): Point[] {
  const [o, p, q] = el.points;
  return [
    { x: p.x - o.x, y: p.y - o.y },
    { x: q.x - o.x, y: q.y - o.y },
  ];
}

/**
 * Least squares for S(x) = L(x) + b with L linear in the unknowns: `pointRows(p)`
 * gives the coefficients of S(p).x and S(p).y; `vectorRows(v)` those of L(v).
 */
function solve(pairs: Pair[], t: Template, pointRows: RowsFn, vectorRows: RowsFn, k: number): { u: number[]; residual: number } | null {
  const A: number[][] = [];
  const rhs: number[] = [];
  for (const { feature: f, el } of pairs) {
    if (f.kind === "center") {
      const r = pointRows(el.points[0]);
      A.push(r.x, r.y);
      rhs.push(f.points[0].x, f.points[0].y);
    } else if (f.kind === "mirror" || f.kind === "glide") {
      const [a, b] = f.points;
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      const n = { x: -(b.y - a.y) / l, y: (b.x - a.x) / l };
      for (const q of el.points.slice(0, 2)) {
        const r = pointRows(q);
        A.push(r.x.map((c, i) => n.x * c + n.y * r.y[i]));
        rhs.push(n.x * a.x + n.y * a.y);
      }
    } else {
      const [v1, v2] = latticeVectors(el);
      for (const [v, w] of [
        [v1, t.t1],
        [v2, t.t2],
      ] as const) {
        const r = vectorRows(v);
        A.push(r.x, r.y);
        rhs.push(w.x, w.y);
      }
    }
  }
  // Shifts that do not change the group: put the template's middle where the drawn elements are.
  const drawn = centroid(pairs.flatMap((p) => p.el.points));
  const middle = centroid(t.domain.polygon);
  for (const d of shiftInvariant(t.conway)) {
    const r = pointRows(drawn);
    A.push(r.x.map((c, i) => d.x * c + d.y * r.y[i]));
    rhs.push(d.x * middle.x + d.y * middle.y);
  }
  // Normal equations.
  const N = Array.from({ length: k }, () => new Array(k).fill(0));
  const y = new Array(k).fill(0);
  A.forEach((row, r) => {
    for (let i = 0; i < k; i++) {
      y[i] += row[i] * rhs[r];
      for (let j = 0; j < k; j++) N[i][j] += row[i] * row[j];
    }
  });
  const u = gauss(N, y);
  if (!u) return null;
  let residual = 0;
  A.forEach((row, r) => {
    const e = row.reduce((s, c, i) => s + c * u[i], 0) - rhs[r];
    residual += e * e;
  });
  return { u, residual };
}

function gauss(M: number[][], y: number[]): number[] | null {
  const n = y.length;
  const A = M.map((row, i) => [...row, y[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k];
    }
  }
  return A.map((row, i) => row[n] / row[i]);
}

/** S = D·R(θ)·F (+ b), F = identity or a flip; D = s·I (similarity) or diag(sx, sy). */
function rotationFit(pairs: Pair[], t: Template, theta: number, flip: boolean, stretch: boolean): { S: Affine; residual: number } | null {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const f = flip ? -1 : 1;
  // y = R F x
  const rot = (p: Point): Point => ({ x: c * p.x - s * f * p.y, y: s * p.x + c * f * p.y });
  const pointRows: RowsFn = (p) => {
    const q = rot(p);
    return stretch ? { x: [q.x, 0, 1, 0], y: [0, q.y, 0, 1] } : { x: [q.x, 1, 0], y: [q.y, 0, 1] };
  };
  const vectorRows: RowsFn = (v) => {
    const q = rot(v);
    return stretch ? { x: [q.x, 0, 0, 0], y: [0, q.y, 0, 0] } : { x: [q.x, 0, 0], y: [q.y, 0, 0] };
  };
  const r = solve(pairs, t, pointRows, vectorRows, stretch ? 4 : 3);
  if (!r) return null;
  const [sx, sy, bx, by] = stretch ? r.u : [r.u[0], r.u[0], r.u[1], r.u[2]];
  if (sx <= 0 || sy <= 0) return null;
  return { S: { a: sx * c, b: -sx * s * f, c: sy * s, d: sy * c * f, tx: bx, ty: by }, residual: r.residual };
}

function affineFit(pairs: Pair[], t: Template): { S: Affine; residual: number } | null {
  const r = solve(
    pairs,
    t,
    (p) => ({ x: [p.x, p.y, 0, 0, 1, 0], y: [0, 0, p.x, p.y, 0, 1] }),
    (v) => ({ x: [v.x, v.y, 0, 0, 0, 0], y: [0, 0, v.x, v.y, 0, 0] }),
    6,
  );
  if (!r) return null;
  const [a, b, c, d, tx, ty] = r.u;
  return { S: { a, b, c, d, tx, ty }, residual: r.residual };
}

/**
 * Which of the transformation's degrees of freedom the assigned features fix:
 * the rank of the residuals' Jacobian at the identity, with the template's
 * own features as data.
 */
function rank(t: Template, features: Feature[]): number {
  const fam = familyOf(t.lattice);
  const k = freedom(fam);
  // Residuals of a transformation (parameters near 0 = identity) applied to the features themselves.
  const transform = (q: number[]): Affine => {
    if (fam === "affine") return { a: 1 + q[0], b: q[1], c: q[2], d: 1 + q[3], tx: q[4], ty: q[5] };
    const c = Math.cos(q[0]);
    const s = Math.sin(q[0]);
    const sx = Math.exp(q[1]);
    const sy = fam === "stretch" ? Math.exp(q[2]) : sx;
    const [tx, ty] = fam === "stretch" ? [q[3], q[4]] : [q[2], q[3]];
    return { a: sx * c, b: -sx * s, c: sy * s, d: sy * c, tx, ty };
  };
  const residuals = (q: number[]): number[] => {
    const S = transform(q);
    const out: number[] = [];
    for (const f of features) {
      if (f.kind === "center") {
        const p = applyA(S, f.points[0]);
        out.push(p.x - f.points[0].x, p.y - f.points[0].y);
      } else if (f.kind === "mirror" || f.kind === "glide") {
        const [a, b] = f.points;
        const l = Math.hypot(b.x - a.x, b.y - a.y);
        const n = { x: -(b.y - a.y) / l, y: (b.x - a.x) / l };
        for (const q2 of [a, b]) {
          const p = applyA(S, q2);
          out.push(n.x * (p.x - a.x) + n.y * (p.y - a.y));
        }
      } else {
        for (const v of [t.t1, t.t2]) {
          const w = linear(S, v);
          out.push(w.x - v.x, w.y - v.y);
        }
      }
    }
    const middle = centroid(t.domain.polygon);
    const m = applyA(S, middle);
    for (const d of shiftInvariant(t.conway)) out.push(d.x * (m.x - middle.x) + d.y * (m.y - middle.y));
    return out;
  };
  const scale = Math.hypot(t.t1.x, t.t1.y);
  const h = 1e-6;
  const cols: number[][] = [];
  for (let i = 0; i < k; i++) {
    const q = new Array(k).fill(0);
    // Translations in units of the template size, so all columns are comparable.
    q[i] = fam === "affine" ? (i >= 4 ? h * scale : h) : i >= k - 2 ? h * scale : h;
    const plus = residuals(q);
    q[i] = -q[i];
    const minus = residuals(q);
    cols.push(plus.map((x, j) => (x - minus[j]) / (2 * h)));
  }
  // Rank by Gram–Schmidt.
  const basis: number[][] = [];
  for (const c of cols) {
    let v = [...c];
    for (const b of basis) {
      const d = v.reduce((s, x, j) => s + x * b[j], 0);
      v = v.map((x, j) => x - d * b[j]);
    }
    const len = Math.hypot(...v);
    if (len > 1e-6 * scale) basis.push(v.map((x) => x / len));
  }
  return basis.length;
}

export type FitResult =
  | { status: "unassigned"; elements: number[] }
  | { status: "underdetermined"; missing: Feature[] }
  | { status: "failed" }
  | { status: "fitted"; T: Affine; S: Affine; deviation: number }
  /** The best placement would move `element` by `deviation` – too far: the assignments do not fit together. */
  | { status: "contradiction"; element: number; deviation: number; size: number };

/**
 * How far (relative to the orbifold's size) a marked element may lie from its
 * place in the fitted orbifold and still be corrected; beyond, the marked
 * elements cannot be corners/edges of one orbifold (e.g. a 3- and a 2-center
 * of different triangles) and this is reported instead of "corrected".
 */
export const MAX_DEVIATION = 0.1;

/**
 * Fit the template to the marked elements by their assignments (element id →
 * feature id). Every marked element must be assigned, and the assignments
 * must fix the transformation; otherwise says what is missing.
 */
export function fitTemplate(t: Template, marked: readonly SceneElement[], assigned: Record<number, string>): FitResult {
  const unassigned = marked.filter((el) => !assigned[el.id]).map((el) => el.id);
  if (unassigned.length) return { status: "unassigned", elements: unassigned };
  const pairs: Pair[] = marked.map((el) => ({ el, feature: t.features.find((f) => f.id === assigned[el.id])! })).filter((p) => p.feature);
  const fam = familyOf(t.lattice);
  const k = freedom(fam);
  const used = pairs.map((p) => p.feature);
  if (rank(t, used) < k) {
    const missing = t.features.filter((f) => !used.includes(f) && rank(t, [...used, f]) > rank(t, used));
    return { status: "underdetermined", missing };
  }
  let best: { S: Affine; residual: number } | null = null;
  if (fam === "affine") best = affineFit(pairs, t);
  else {
    const stretch = fam === "stretch";
    for (const flip of [false, true]) {
      // Coarse search over the angle, then refine around the best.
      let local: { theta: number; fit: { S: Affine; residual: number } } | null = null;
      for (let i = 0; i < 360; i++) {
        const theta = (i * Math.PI) / 180;
        const r = rotationFit(pairs, t, theta, flip, stretch);
        if (r && (!local || r.residual < local.fit.residual)) local = { theta, fit: r };
      }
      if (!local) continue;
      let lo = local.theta - Math.PI / 180;
      let hi = local.theta + Math.PI / 180;
      for (let it = 0; it < 60; it++) {
        const m1 = lo + (hi - lo) / 3;
        const m2 = hi - (hi - lo) / 3;
        const r1 = rotationFit(pairs, t, m1, flip, stretch)?.residual ?? Infinity;
        const r2 = rotationFit(pairs, t, m2, flip, stretch)?.residual ?? Infinity;
        if (r1 < r2) hi = m2;
        else lo = m1;
      }
      const r = rotationFit(pairs, t, (lo + hi) / 2, flip, stretch) ?? local.fit;
      if (!best || r.residual < best.residual) best = r;
    }
  }
  if (!best) return { status: "failed" };
  const T = inverse(best.S);
  // Deviation in image pixels: how far the elements move.
  let deviation = 0;
  let worst = pairs[0].el.id;
  for (const { el, feature } of pairs) {
    const moved = corrected(t, T, el, feature);
    el.points.forEach((p, i) => {
      const d = moved[i] ? Math.hypot(moved[i].x - p.x, moved[i].y - p.y) : 0;
      if (d > deviation) [deviation, worst] = [d, el.id];
    });
  }
  const polygon = t.domain.polygon.map((p) => applyA(T, p));
  const size = Math.max(...polygon.flatMap((p) => polygon.map((q) => Math.hypot(p.x - q.x, p.y - q.y))));
  if (deviation > MAX_DEVIATION * size) return { status: "contradiction", element: worst, deviation, size };
  return { status: "fitted", T, S: best.S, deviation };
}

// --- 4. correction -------------------------------------------------------------------

/** The element's points moved onto the fitted template (T: template → image). */
export function corrected(t: Template, T: Affine, el: SceneElement, f: Feature): Point[] {
  if (f.kind === "center") return [applyA(T, f.points[0]), ...el.points.slice(1)];
  if (f.kind === "mirror" || f.kind === "glide") {
    const a = applyA(T, f.points[0]);
    const b = applyA(T, f.points[1]);
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    const u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
    return el.points.map((p) => {
      const s = (p.x - a.x) * u.x + (p.y - a.y) * u.y;
      return { x: a.x + s * u.x, y: a.y + s * u.y };
    });
  }
  // Lattice: translations have no place of their own – the drawn origin stays, the vectors are corrected.
  const origin = el.points[0];
  const w1 = linear(T, t.t1);
  const w2 = linear(T, t.t2);
  return [origin, { x: origin.x + w1.x, y: origin.y + w1.y }, { x: origin.x + w2.x, y: origin.y + w2.y }];
}

/** The template's generators carried into the image: T g T⁻¹. */
export function fittedGenerators(t: Template, T: Affine): Generator[] {
  const Ti = inverse(T);
  return t.realization.generators.map((g) => ({ name: g.name, g: compose(T, compose(g.g, Ti)) }));
}

/**
 * The template's orbifold carried into the image. A reflecting T reverses the
 * polygon's direction; it is turned back (canonical domains run counter-
 * clockwise), the edges renumbered and their arrows reversed with it.
 */
export function fittedDomain(t: Template, T: Affine): OrbifoldDomain {
  const polygon = t.domain.polygon.map((p) => applyA(T, p));
  const singular = t.domain.singular.map((s) => ({ ...s, point: applyA(T, s.point) }));
  if (T.a * T.d - T.b * T.c > 0) return { polygon, edges: t.domain.edges, singular };
  const n = polygon.length;
  // New vertex j is old vertex (n − j) mod n; new edge j is old edge n − 1 − j, traversed backwards.
  const edge = (i: number) => n - 1 - i;
  return {
    polygon: polygon.map((_, j) => polygon[(n - j) % n]),
    edges: t.domain.edges.map((_, j) => {
      const e = t.domain.edges[edge(j)];
      return {
        ...e,
        ...(e.partner !== undefined ? { partner: edge(e.partner) } : {}),
        ...(e.forward !== undefined ? { forward: !e.forward } : {}),
      };
    }),
    singular,
  };
}

export { applyA };
