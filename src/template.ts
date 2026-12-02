/**
 * Template elements for a chosen group (design doc, Phase 2): a few symmetry
 * elements that generate exactly that group, placed around a point of the
 * image, for the user to drag onto the photo.
 *
 * They are picked from the group's own elements – rotation centers of the
 * highest order first, then mirrors, then glide axes, near the middle – and
 * kept only if they enlarge the group generated so far, until it is the whole
 * group. A lattice is added only if the others do not produce it. No DOM.
 */
import { construct, type Construction } from "./construction";
import { DEFAULT_PARAMS, findGroup, realize } from "./groups";
import { apply, kind, rotationCenter, rotationOrder, type Isometry, type Point } from "./isometry";
import { toGenerators, type RotationOrder, type SceneElement } from "./scene";

export type TemplateElement = Omit<SceneElement, "id">;

/** Elements generating `conway` with lattice size `size`, the middle of a lattice cell at `at`. */
export function templateFor(conway: string, at: Point, size: number): TemplateElement[] {
  const group = findGroup(conway);
  const r = realize(group, { ...DEFAULT_PARAMS, size });
  const { a1, a2 } = r;
  const mid = { x: (a1.x + a2.x) / 2, y: (a1.y + a2.y) / 2 };
  const base = { x: 0.2137 * a1.x + 0.1312 * a2.x, y: 0.2137 * a1.y + 0.1312 * a2.y };
  const radius = 3 * (Math.hypot(a1.x, a1.y) + Math.hypot(a2.x, a2.y));
  const full = construct(r.generators, base, { radius });
  const target = sizeOf(full);

  const candidates = [...candidatesOf(full.elements.map((e) => e.g), mid, size)];
  if (full.translations) {
    const { t1, t2 } = full.translations;
    const o = { x: mid.x - (t1.x + t2.x) / 2, y: mid.y - (t1.y + t2.y) / 2 };
    candidates.push({ kind: "lattice", points: [o, add(o, t1), add(o, t2)] });
  }

  // Greedy by gain: each step takes the candidate that enlarges the generated group most
  // (ties: the earlier, i.e. preferred, one).
  const chosen: TemplateElement[] = [];
  let count = 0;
  let pool = candidates;
  while (count < target * (1 - 1e-6) && pool.length) {
    let best = -1;
    let bestCount = count;
    pool.forEach((c, i) => {
      const n = generatedCount([...chosen, c], base, radius);
      if (n > bestCount * (1 + 1e-6)) {
        best = i;
        bestCount = n;
      }
    });
    if (best < 0) break;
    chosen.push(pool[best]);
    count = bestCount;
    pool = pool.filter((_, i) => i !== best);
  }
  const shift = { x: at.x - mid.x, y: at.y - mid.y };
  return chosen.map((e) => ({ ...e, points: e.points.map((p) => add(p, shift)) }));
}

function generatedCount(elements: TemplateElement[], base: Point, radius: number): number {
  const scene = { elements: elements.map((e, i) => ({ ...e, id: i + 1 })), nextId: elements.length + 1 };
  return sizeOf(construct(toGenerators(scene), base, { radius }));
}

/**
 * How large a group is, comparable between a group and its subgroups: for
 * wallpaper groups the copies of the fundamental domain per unit area (exact,
 * unlike counting elements within a radius), above any group without a lattice,
 * which counts its elements (at most 1).
 */
function sizeOf(c: Construction): number {
  if (c.translations && c.copiesPerCell !== null) {
    const { t1, t2 } = c.translations;
    return 1 + (1e6 * c.copiesPerCell) / Math.abs(t1.x * t2.y - t1.y * t2.x);
  }
  return c.elements.length / (c.elements.length + 1);
}

/** Distinct rotation centers, mirrors and glide axes of the group, best first. */
function candidatesOf(elements: Isometry[], mid: Point, size: number): TemplateElement[] {
  const tol = 1e-6 * size;
  const rotations: { p: Point; n: number }[] = [];
  const axes: { p: Point; d: Point; v: Point; mirror: boolean }[] = [];
  for (const g of elements) {
    const k = kind(g);
    if (k === "rotation") {
      const n = rotationOrder(g);
      const p = rotationCenter(g);
      const same = rotations.find((r) => dist(r.p, p) < tol);
      if (same) same.n = Math.max(same.n, n);
      else rotations.push({ p, n });
    } else if (k === "reflection" || k === "glide") {
      // The midpoint of x and g(x) lies on the axis; the axis is g's eigenline for +1.
      const q = apply(g, mid);
      const p0 = { x: (mid.x + q.x) / 2, y: (mid.y + q.y) / 2 };
      const e = Math.hypot(1 + g.a, g.c) > Math.hypot(g.b, 1 + g.d) ? { x: 1 + g.a, y: g.c } : { x: g.b, y: 1 + g.d };
      const len = Math.hypot(e.x, e.y);
      const d = { x: e.x / len, y: e.y / len };
      // The point of the axis nearest to the middle.
      const s = (mid.x - p0.x) * d.x + (mid.y - p0.y) * d.y;
      const p = { x: p0.x + s * d.x, y: p0.y + s * d.y };
      const gp = apply(g, p);
      const v = { x: gp.x - p.x, y: gp.y - p.y };
      const mirror = k === "reflection";
      const same = axes.find((a) => Math.abs(a.d.x * d.y - a.d.y * d.x) < 1e-9 && Math.abs((p.x - a.p.x) * d.y - (p.y - a.p.y) * d.x) < tol);
      if (!same) axes.push({ p, d, v, mirror });
      else if (mirror && !same.mirror) Object.assign(same, { v, mirror });
      else if (!same.mirror && Math.hypot(v.x, v.y) < Math.hypot(same.v.x, same.v.y) - tol) same.v = v;
    }
  }
  const near = (p: Point) => dist(p, mid);
  const out: TemplateElement[] = [];
  // A few of each kind, nearest to the middle, keep the search small.
  for (const r of rotations.sort((a, b) => b.n - a.n || near(a.p) - near(b.p)).slice(0, 4)) {
    out.push({ kind: "rotation", points: [r.p], order: r.n as RotationOrder });
  }
  const half = size / 2;
  const sorted = axes.sort((x, y) => Number(y.mirror) - Number(x.mirror) || near(x.p) - near(y.p));
  for (const a of [...sorted.filter((x) => x.mirror).slice(0, 4), ...sorted.filter((x) => !x.mirror).slice(0, 3)]) {
    if (a.mirror) {
      out.push({ kind: "mirror", points: [add(a.p, scale(a.d, -half)), add(a.p, scale(a.d, half))] });
    } else {
      out.push({ kind: "glide", points: [add(a.p, scale(a.v, -0.5)), add(a.p, scale(a.v, 0.5))] });
    }
  }
  return out;
}

const add = (p: Point, q: Point): Point => ({ x: p.x + q.x, y: p.y + q.y });
const scale = (p: Point, k: number): Point => ({ x: p.x * k, y: p.y * k });
const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
