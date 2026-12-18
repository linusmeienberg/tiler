/**
 * The patch alone spreads over the plane: flooding across its edges covers a
 * region without gaps or overlaps, and gives the same copies and symmetry
 * elements as the earlier lattice-based construction (those comparisons go
 * with the old code).
 */
import { describe, expect, it } from "vitest";
import { construct } from "../../src/construction";
import { DEFAULT_PARAMS, findGroup, realize } from "../../src/groups";
import { buildTiling } from "../../src/tiling";
import { area, boundingBox, boxesMeet, centroid, clipToBox, insideConvex, type Box } from "../../src/geometry/polygon";
import { inventory } from "../../src/inventory";
import { apply, inverse, type Point } from "../../src/isometry";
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

/** The lattice-based construction the table was generated from: realization, orbifold, translations. */
function lattice(conway: string) {
  const realization = realize(findGroup(conway), DEFAULT_PARAMS);
  const tiling = buildTiling(realization, { x: 0.1234, y: 0.2345 }, "orbifold")!;
  return { realization, domain: tiling.orbifold!, t1: tiling.translations.t1, t2: tiling.translations.t2 };
}

const BOX: Box = { x0: -230, y0: -170, x1: 260, y1: 210 };
const near = (p: Point, q: Point, eps = 1e-6) => Math.hypot(p.x - q.x, p.y - q.y) < eps;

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

      it("gives the copies of the lattice-based construction", () => {
        const t = lattice(g.conway);
        const c = centroid(t.domain.polygon); // the table's patch is the template's, moved by −c
        const cell = Math.hypot(t.t1.x, t.t1.y) + Math.hypot(t.t2.x, t.t2.y);
        const old = construct(t.realization.generators, c, { radius: 8 * cell });
        const shifted = (q: Point) => ({ x: q.x - c.x, y: q.y - c.y });
        const oldCentres = old.elements
          .map((e) => t.domain.polygon.map((v) => shifted(apply(e.g, v))))
          .filter((poly) => boxesMeet(boundingBox(poly), BOX))
          .map(centroid);
        const newCentres = copies(p, BOX)!.map((h) => centroid(p.polygon.map((v) => apply(h, v))));
        expect(newCentres.length).toBe(oldCentres.length);
        for (const q of oldCentres) expect(newCentres.some((r) => near(q, r, 1e-6))).toBe(true);
      });

      it("finds the centers, mirrors and glide axes of the lattice-based inventory", () => {
        const t = lattice(g.conway);
        const c = centroid(t.domain.polygon);
        const cell = Math.hypot(t.t1.x, t.t1.y) + Math.hypot(t.t2.x, t.t2.y);
        const old = construct(t.realization.generators, c, { radius: 10 * cell });
        const inv = inventory(old, c)!;
        const box: Box = { x0: -123.4, y0: -101.7, x1: 141.3, y1: 108.9 }; // generic: no element on its border
        const inBox = (q: Point) => q.x >= box.x0 && q.x <= box.x1 && q.y >= box.y0 && q.y <= box.y1;
        const mine = elementsIn(p, box);
        const oldCenters = inv.centers.map((z) => ({ ...z, point: { x: z.point.x - c.x, y: z.point.y - c.y } })).filter((z) => inBox(z.point));
        expect(mine.centers.length).toBe(oldCenters.length);
        for (const z of oldCenters) expect(mine.centers.some((w) => near(w.point, z.point, 1e-6) && w.order === z.order)).toBe(true);
        const lineIn = (l: { a: Point; u: Point }) => {
          // Does the line meet the box? (sign change over its corners)
          const s = [
            [box.x0, box.y0],
            [box.x1, box.y0],
            [box.x1, box.y1],
            [box.x0, box.y1],
          ].map(([x, y]) => l.u.x * (y - l.a.y) - l.u.y * (x - l.a.x));
          return Math.min(...s) <= 0 && Math.max(...s) >= 0;
        };
        const shift = (l: { a: Point; u: Point }) => ({ a: { x: l.a.x - c.x, y: l.a.y - c.y }, u: l.u });
        for (const [mineLines, oldLines] of [
          [mine.mirrors, inv.mirrors],
          [mine.glides, inv.glides],
        ] as const) {
          const expected = oldLines.map(shift).filter(lineIn);
          expect(mineLines.length).toBe(expected.length);
          for (const l of expected) expect(mineLines.some((m) => sameLine(m, l, 1e-6))).toBe(true);
        }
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
        const t = lattice(g.conway);
        const len = (v: Point) => Math.hypot(v.x, v.y);
        expect(len(t1)).toBeCloseTo(len(t.t1), 6);
        expect(len(t2)).toBeCloseTo(len(t.t2), 6);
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
