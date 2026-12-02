/**
 * Which of the 17 groups the drawn elements still allow (design doc, Phase 2).
 *
 * The drawn elements generate a group H; the pattern's group G contains H, so
 * drawn elements only ever exclude, never confirm: G may have more symmetry
 * than drawn so far. The rules below are necessary conditions only, so a
 * group is never wrongly excluded:
 *
 * 1. Every rotation order in H divides G's highest order.
 * 2. A mirror in H needs mirrors in G; a glide reflection needs reflections.
 * 3. An n-center of H on a mirror of H is a mirror corner of G whose order is a
 *    multiple of n.
 *
 * Deciding between the remaining groups is up to the user (no automation).
 * No DOM.
 */
import { apply, kind, rotationCenter, rotationOrder, type Isometry, type Point } from "./isometry";

export interface GroupTraits {
  conway: string;
  /** Highest rotation order (1: none). */
  maxOrder: 1 | 2 | 3 | 4 | 6;
  mirrors: boolean;
  /** Mirrors or glide reflections. */
  reflections: boolean;
  /** Orders of the mirror corners (*abc → a, b, c). */
  corners: number[];
}

/** The 17 groups, laid out as in the table: highest rotation order, then reflections. */
export const TRAITS: GroupTraits[] = [
  { conway: "o", maxOrder: 1, mirrors: false, reflections: false, corners: [] },
  { conway: "xx", maxOrder: 1, mirrors: false, reflections: true, corners: [] },
  { conway: "**", maxOrder: 1, mirrors: true, reflections: true, corners: [] },
  { conway: "*x", maxOrder: 1, mirrors: true, reflections: true, corners: [] },
  { conway: "2222", maxOrder: 2, mirrors: false, reflections: false, corners: [] },
  { conway: "22x", maxOrder: 2, mirrors: false, reflections: true, corners: [] },
  { conway: "*2222", maxOrder: 2, mirrors: true, reflections: true, corners: [2, 2, 2, 2] },
  { conway: "22*", maxOrder: 2, mirrors: true, reflections: true, corners: [] },
  { conway: "2*22", maxOrder: 2, mirrors: true, reflections: true, corners: [2, 2] },
  { conway: "333", maxOrder: 3, mirrors: false, reflections: false, corners: [] },
  { conway: "*333", maxOrder: 3, mirrors: true, reflections: true, corners: [3, 3, 3] },
  { conway: "3*3", maxOrder: 3, mirrors: true, reflections: true, corners: [3] },
  { conway: "442", maxOrder: 4, mirrors: false, reflections: false, corners: [] },
  { conway: "*442", maxOrder: 4, mirrors: true, reflections: true, corners: [4, 4, 2] },
  { conway: "4*2", maxOrder: 4, mirrors: true, reflections: true, corners: [2] },
  { conway: "632", maxOrder: 6, mirrors: false, reflections: false, corners: [] },
  { conway: "*632", maxOrder: 6, mirrors: true, reflections: true, corners: [6, 3, 2] },
];

/** What the drawn group H shows, as far as it matters for the rules. */
export interface DrawnTraits {
  /** Rotation orders present (2, 3, 4, 6; anything else makes the elements incompatible). */
  orders: Set<number>;
  mirrors: boolean;
  reflections: boolean;
  /** Orders of rotation centers that lie on a mirror. */
  onMirror: Set<number>;
  /** Some rotation has an order no wallpaper group has. */
  incompatible: boolean;
}

/** Traits of a (finite piece of a) group, given by its elements. */
export function drawnTraits(elements: readonly Isometry[], tol = 1e-6): DrawnTraits {
  const t: DrawnTraits = { orders: new Set(), mirrors: false, reflections: false, onMirror: new Set(), incompatible: false };
  const centers: { p: Point; n: number }[] = [];
  const mirrors: Isometry[] = [];
  for (const g of elements) {
    const k = kind(g);
    if (k === "rotation") {
      const n = rotationOrder(g);
      if (![2, 3, 4, 6].includes(n)) {
        t.incompatible = true;
        continue;
      }
      t.orders.add(n);
      centers.push({ p: rotationCenter(g), n });
    } else if (k === "reflection") {
      t.mirrors = t.reflections = true;
      mirrors.push(g);
    } else if (k === "glide") {
      t.reflections = true;
    }
  }
  // Highest order per center first, so that each center is tested once.
  const seen: { p: Point; n: number }[] = [];
  for (const c of centers.sort((a, b) => b.n - a.n)) {
    const scale = Math.max(1, Math.hypot(c.p.x, c.p.y));
    if (seen.some((s) => Math.hypot(s.p.x - c.p.x, s.p.y - c.p.y) < tol * scale)) continue;
    seen.push(c);
    if (mirrors.some((m) => { const q = apply(m, c.p); return Math.hypot(q.x - c.p.x, q.y - c.p.y) < tol * scale; })) {
      t.onMirror.add(c.n);
    }
  }
  return t;
}

/** null if the drawn elements allow the group, otherwise why not (German, for a tooltip). */
export function exclusion(g: GroupTraits, h: DrawnTraits): string | null {
  if (h.incompatible) return "Die eingezeichneten Elemente passen zu keiner Ornamentgruppe.";
  for (const n of [...h.orders].sort((a, b) => b - a)) {
    if (g.maxOrder % n !== 0) {
      return g.maxOrder === 1 ? `hat keine Drehungen, eingezeichnet ist ein ${n}-Zentrum` : `hat keine Drehung der Ordnung ${n}`;
    }
  }
  if (h.mirrors && !g.mirrors) return "hat keine Spiegelachsen";
  if (h.reflections && !g.reflections) return "hat keine Spiegelungen oder Gleitspiegelungen";
  for (const n of [...h.onMirror].sort((a, b) => b - a)) {
    if (!g.corners.some((k) => k % n === 0)) return `hat kein ${n}-Zentrum auf einer Spiegelachse`;
  }
  return null;
}
