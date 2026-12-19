/**
 * The table of the 17 groups agrees with itself: the patch is a valid orbifold
 * of its group, and the symmetry elements, traits and symbol stated alongside
 * it are those the patch implies.
 */
import { describe, expect, it } from "vitest";
import { apply, equals, glide, kind } from "../../src/geometry/isometry";
import { check, copiesPerCell, elementsIn, gluing, parseConway, vertexCycles } from "../../src/groups/patch";
import { GROUPS } from "../../src/groups/table";

/** Order of the point group: patches per cell of the translations. */
const COPIES_PER_CELL: Record<string, number> = {
  o: 1, "2222": 2, "**": 2, xx: 2, "*x": 2, "*2222": 4, "22*": 4, "22x": 4, "2*22": 4,
  "442": 4, "*442": 8, "4*2": 8, "333": 3, "*333": 6, "3*3": 6, "632": 6, "*632": 12,
};

const near = (p: { x: number; y: number }, q: { x: number; y: number }, eps = 1e-6) => Math.hypot(p.x - q.x, p.y - q.y) < eps;

describe("the table of the 17 groups", () => {
  it("holds each of the 17 groups once", () => {
    expect(GROUPS.map((g) => g.conway).sort()).toEqual(Object.keys(COPIES_PER_CELL).sort());
  });

  for (const g of GROUPS) {
    describe(`${g.conway} (${g.iuc})`, () => {
      const p = g.patch;

      it("its patch is an orbifold of the group (Poincaré, Conway symbol)", () => {
        expect(p.conway).toBe(g.conway);
        expect(check(p)).toEqual([]);
      });

      it("has as many patches per cell of its translations as the point group's order", () => {
        expect(copiesPerCell(p)).toBeCloseTo(COPIES_PER_CELL[g.conway], 6);
      });

      it("states the rotation centers the vertex angles give", () => {
        const fromPatch = vertexCycles(p)
          .filter((z) => Math.round(z.order) >= 2)
          .flatMap((z) => z.vertices.map((v) => ({ vertex: v, order: Math.round(z.order), corner: z.corner })))
          .sort((a, b) => a.vertex - b.vertex);
        const stated = [...g.elements.centers].sort((a, b) => a.vertex - b.vertex);
        expect(stated).toEqual(fromPatch);
      });

      it("states its mirror edges", () => {
        const fromPatch = p.edges.flatMap((e, i) => (e.kind === "mirror" ? [i] : []));
        expect(g.elements.mirrors.map((m) => m.edge).sort((a, b) => a - b)).toEqual(fromPatch);
      });

      it("states one glide per pair of edges glued by a glide, with its axis and glide vector", () => {
        const pairs = p.edges.flatMap((e, i) => (e.kind === "glued" && e.via === "glide" && e.partner > i ? [[i, e.partner]] : []));
        expect(g.elements.glides.map((x) => x.edges)).toEqual(pairs);
        for (const { edges, axis } of g.elements.glides) {
          const h = gluing(p, edges[0]);
          expect(kind(h, 1e-9)).toBe("glide");
          // The stated glide (or its inverse, the gluing across the partner edge) is the gluing.
          expect(equals(h, glide(axis[0], axis[1]), 1e-6) || equals(gluing(p, edges[1]), glide(axis[0], axis[1]), 1e-6)).toBe(true);
        }
      });

      it("states one translation per pair of edges glued by a translation, from one edge onto the other", () => {
        const pairs = p.edges.flatMap((e, i) => (e.kind === "glued" && e.via === "translation" && e.partner > i ? [[i, e.partner]] : []));
        expect(g.elements.translations.map((x) => x.edges)).toEqual(pairs);
        for (const { edges, from, to } of g.elements.translations) {
          const there = [apply(gluing(p, edges[0]), from), apply(gluing(p, edges[1]), from)];
          expect(there.some((q) => near(q, to))).toBe(true);
        }
      });

      it("states the traits the patch and its symbol give", () => {
        const sym = parseConway(g.conway);
        const orders = g.elements.centers.map((c) => c.order);
        expect(g.traits.maxOrder).toBe(orders.length ? Math.max(...orders) : 1);
        expect(g.traits.mirrors).toBe(g.elements.mirrors.length > 0);
        const box = { x0: -300, y0: -300, x1: 300, y1: 300 };
        expect(g.traits.reflections).toBe(g.traits.mirrors || elementsIn(p, box).glides.length > 0);
        expect([...g.traits.corners].sort()).toEqual([...sym.corners].sort());
      });
    });
  }
});
