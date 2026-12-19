/**
 * The patch alone spreads over the plane: flooding across its edges covers a
 * region without gaps or overlaps; the symmetry elements and translations
 * derived from it are motions among those copies.
 */
import { describe, expect, it } from "vitest";
import { area, centroid, clipToBox, insideConvex, type Box } from "../../src/geometry/polygon";
import { apply, inverse, kind, rotationCenter, rotationOrder, type Isometry, type Point } from "../../src/geometry/isometry";
import {
  check,
  copies,
  copiesPerCell,
  copyAt,
  elementsIn,
  normalized,
  sameLine,
  startingAt,
  transformed,
  translations,
  vertexCycles,
  type Patch,
} from "../../src/groups/patch";
import { GROUPS } from "../../src/groups/table";

const BOX: Box = { x0: -230, y0: -170, x1: 260, y1: 210 };
const near = (p: Point, q: Point, eps = 1e-6) => Math.hypot(p.x - q.x, p.y - q.y) < eps;
const mid = (p: Point, q: Point) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });

/** The axis of an orientation-reversing motion: through the midpoints of x and h(x). */
function axisOf(h: Isometry): { a: Point; u: Point } {
  const m1 = mid({ x: 0, y: 0 }, apply(h, { x: 0, y: 0 }));
  const m2 = mid({ x: 97.1, y: 13.3 }, apply(h, { x: 97.1, y: 13.3 }));
  const m3 = mid({ x: -11.9, y: 83.7 }, apply(h, { x: -11.9, y: 83.7 }));
  const [p, q] = Math.hypot(m2.x - m1.x, m2.y - m1.y) > Math.hypot(m3.x - m1.x, m3.y - m1.y) ? [m1, m2] : [m1, m3];
  const l = Math.hypot(q.x - p.x, q.y - p.y);
  return { a: p, u: { x: (q.x - p.x) / l, y: (q.y - p.y) / l } };
}

describe("spreading a patch over the plane", () => {
  for (const g of GROUPS) {
    const p = g.patch;
    describe(`${g.conway} (${g.iuc})`, () => {
      it("covers a region without gaps or overlaps", () => {
        const list = copies(p, BOX)!;
        const polys = list.map((h) => p.polygon.map((v) => apply(h, v)));
        const covered = polys.reduce((s, poly) => s + area(clipToBox(poly, BOX)), 0);
        expect(covered).toBeCloseTo((BOX.x1 - BOX.x0) * (BOX.y1 - BOX.y0), 3);
        // Generic sample points lie in exactly one copy.
        for (let i = 0; i < 40; i++) {
          const q = { x: BOX.x0 + ((i * 0.6180339887) % 1) * (BOX.x1 - BOX.x0), y: BOX.y0 + ((i * 0.7548776662 + 0.1) % 1) * (BOX.y1 - BOX.y0) };
          expect(polys.filter((poly) => insideConvex(q, poly, -1e-9)).length).toBe(1);
        }
      });

      it("finds centers, mirrors and glide axes that are motions of the group", () => {
        const box: Box = { x0: -123.4, y0: -101.7, x1: 141.3, y1: 108.9 };
        const mine = elementsIn(p, box);
        // The group's motions that move the patch by at most a few box sizes.
        const group = copies(p, { x0: -700, y0: -700, x1: 700, y1: 700 })!;
        expect(mine.centers.length + mine.mirrors.length + mine.glides.length > 0).toBe(g.conway !== "o");
        for (const z of mine.centers) {
          const found = group.some((h) => kind(h) === "rotation" && near(rotationCenter(h), z.point, 1e-6) && rotationOrder(h) === z.order);
          expect(found, `center ${z.order} at ${z.point.x}, ${z.point.y}`).toBe(true);
        }
        for (const [lines, k] of [
          [mine.mirrors, "reflection"],
          [mine.glides, "glide"],
        ] as const) {
          for (const l of lines) expect(group.some((h) => kind(h) === k && sameLine(axisOf(h), l, 1e-6))).toBe(true);
        }
        // A glide axis is no mirror.
        for (const l of mine.glides) expect(mine.mirrors.some((m) => sameLine(m, l, 1e-6))).toBe(false);
      });

      it("finds the copy containing a far point", () => {
        const q = { x: 1234.5, y: -987.6 };
        const h = copyAt(p, q);
        expect(insideConvex(apply(inverse(h), q), p.polygon, 1e-6)).toBe(true);
      });

      it("stays a patch of its group under a reflection and when renumbered", () => {
        const mirrored = transformed(p, { a: -1, b: 0, c: 0, d: 1, tx: 17, ty: -3 });
        expect(check(mirrored)).toEqual([]);
        expect(copiesPerCell(mirrored)).toBeCloseTo(copiesPerCell(p), 6);
        for (let s = 0; s < p.polygon.length; s++) expect(check(startingAt(p, s))).toEqual([]);
      });

      it("has one normal form: wherever it lies and whichever vertex comes first", () => {
        const n0 = normalized(p);
        expect(check(n0)).toEqual([]);
        expect(near(centroid(n0.polygon), { x: 0, y: 0 })).toBe(true);
        const moved = transformed(p, { a: 1, b: 0, c: 0, d: 1, tx: 345.6, ty: -78.9 });
        const same = (a: Patch, b: Patch) => {
          expect(b.polygon.length).toBe(a.polygon.length);
          a.polygon.forEach((v, i) => expect(near(v, b.polygon[i], 1e-6)).toBe(true));
          expect(b.edges).toEqual(a.edges);
        };
        same(n0, normalized(moved));
        for (let s = 0; s < p.polygon.length; s++) same(n0, normalized(startingAt(moved, s)));
        same(n0, normalized(n0));
        // It starts with a vertex of highest order.
        const orders = vertexCycles(n0).flatMap((z) => z.vertices.map((v) => [v, Math.round(z.order)] as const));
        const top = Math.max(...orders.map(([, o]) => o));
        expect(orders.find(([v]) => v === 0)![1]).toBe(top);
      });

      it("derives two shortest independent translations", () => {
        const { t1, t2 } = translations(p);
        const len = (v: Point) => Math.hypot(v.x, v.y);
        expect(Math.abs(t1.x * t2.y - t1.y * t2.x)).toBeGreaterThan(1e-6);
        const shifts = copies(p, { x0: -700, y0: -700, x1: 700, y1: 700 })!
          .filter((h) => kind(h) === "translation")
          .map((h) => ({ x: h.tx, y: h.ty }));
        for (const t of [t1, t2]) expect(shifts.some((v) => near(v, t, 1e-6))).toBe(true);
        const shortest = Math.min(...shifts.map(len));
        expect(len(t1)).toBeCloseTo(shortest, 6);
        // t2: the shortest not parallel to t1.
        const others = shifts.filter((v) => Math.abs(v.x * t1.y - v.y * t1.x) > 1e-6 * len(t1));
        expect(len(t2)).toBeCloseTo(Math.min(...others.map(len)), 6);
      });
    });
  }

  it("reads the orders of a triangle's corners off its angles (*632)", () => {
    const p = GROUPS.find((g) => g.conway === "*632")!.patch;
    const orders = vertexCycles(p).map((z) => [Math.round(z.order), z.corner]);
    expect(orders.map(([o]) => o).sort()).toEqual([2, 3, 6]);
    expect(orders.every(([, corner]) => corner)).toBe(true);
  });
});
