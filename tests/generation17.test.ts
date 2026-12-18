/**
 * Analysis → mosaic → generation on all 17 patterns of the example sheet. The
 * mosaic is fully described by the orbifold patch and its group: where the
 * patch was found in the photo must not matter.
 */
import { describe, expect, it } from "vitest";
import fixture from "./fixtures/ornamentgruppen.json";
import { construct } from "../src/construction";
import { applyA, fitTemplate, fittedDomain, fittedGenerators, templateOf, templateTranslations } from "../src/fit";
import { apply, type Point } from "../src/isometry";
import { movedGroup, type MosaicGroup } from "../src/mosaic";
import type { SceneElement } from "../src/scene";
import { buildTiling, realizationFromConstruction, toFractional } from "../src/tiling";

interface Case {
  conway: string;
  elements: SceneElement[];
  assign: Record<string, string>;
}
const cases = Object.entries(fixture as unknown as Record<string, Case>);

/** As main.ts takes the analysis over: the group in photo coordinates and the centre of its orbifold. */
function analysed(c: Case, shift: Point = { x: 0, y: 0 }): { group: MosaicGroup; middle: Point } {
  const t = templateOf(c.conway)!;
  const elements = c.elements.map((e) => ({ ...e, points: e.points.map((p) => ({ x: p.x + shift.x, y: p.y + shift.y })) }));
  const r = fitTemplate(t, elements, Object.fromEntries(Object.entries(c.assign).map(([k, v]) => [Number(k), v])));
  if (r.status !== "fitted") throw new Error(`${c.conway}: ${r.status}`);
  const domain = fittedDomain(t, r.T);
  const P = domain.polygon;
  const middle = { x: P.reduce((s, p) => s + p.x, 0) / P.length, y: P.reduce((s, p) => s + p.y, 0) / P.length };
  const len = (v: Point) => Math.hypot(r.T.a * v.x + r.T.b * v.y, r.T.c * v.x + r.T.d * v.y);
  const construction = construct(fittedGenerators(t, r.T), middle, { radius: 6 * (len(templateTranslations(t).t1) + len(templateTranslations(t).t2)) });
  const realization = realizationFromConstruction(construction)!;
  const group: MosaicGroup = {
    label: c.conway,
    symbol: c.conway,
    realization,
    base: middle,
    reference: elements[0].points[0],
    origin: "analyse",
    domain,
  };
  return { group, middle };
}

const near = (p: Point, q: Point, eps = 1e-6) => Math.hypot(p.x - q.x, p.y - q.y) < eps;

describe("analysis → generation on the 17 patterns of the example sheet", () => {
  for (const [iuc, c] of cases) {
    it(`${iuc} (${c.conway}): the canonical orbifold can be built far from the photo's origin`, () => {
      const { group } = analysed(c);
      const r = group.realization;
      const tiling = buildTiling(r, toFractional(r, group.base), "orbifold");
      expect(tiling).not.toBeNull();
      expect(tiling!.orbifoldError).toBeNull();
    });

    it(`${iuc} (${c.conway}): moved to the origin, it is the same group and patch`, () => {
      const { group, middle } = analysed(c);
      const s = { x: -middle.x, y: -middle.y };
      const moved = movedGroup(group, s);
      const { a1, a2 } = moved.realization;
      const move = (p: Point) => ({ x: p.x + s.x, y: p.y + s.y });
      expect(near(moved.base, { x: 0, y: 0 })).toBe(true);
      moved.domain!.polygon.forEach((p, i) => expect(near(p, move(group.domain!.polygon[i]))).toBe(true));
      // Every coset acts on the moved points as the old one did, up to a lattice translation.
      const isLattice = (v: Point) => {
        const f = toFractional({ a1, a2 }, v);
        return Math.abs(f.x - Math.round(f.x)) < 1e-6 && Math.abs(f.y - Math.round(f.y)) < 1e-6;
      };
      group.realization.cosets.forEach((h, k) => {
        const h2 = moved.realization.cosets[k];
        for (const p of group.domain!.polygon) {
          const a = apply(h2, move(p));
          const b = move(apply(h, p));
          expect(isLattice({ x: a.x - b.x, y: a.y - b.y })).toBe(true);
        }
      });
      // The generation builds its tiling there without trouble.
      const tiling = buildTiling(moved.realization, toFractional(moved.realization, moved.base), "voronoi");
      expect(tiling).not.toBeNull();
    });

    it(`${iuc} (${c.conway}): found elsewhere in the photo, it is the same mosaic`, () => {
      const one = analysed(c);
      const two = analysed(c, { x: 1234.5, y: -678.9 });
      const g1 = movedGroup(one.group, { x: -one.middle.x, y: -one.middle.y });
      const g2 = movedGroup(two.group, { x: -two.middle.x, y: -two.middle.y });
      // The same patch (which corner comes first is a choice of representation).
      const P1 = g1.domain!.polygon;
      const P2 = g2.domain!.polygon;
      expect(P2.length).toBe(P1.length);
      const k = P2.findIndex((q) => near(q, P1[0], 1e-4));
      expect(k).toBeGreaterThanOrEqual(0);
      P1.forEach((p, i) => expect(near(p, P2[(i + k) % P2.length], 1e-4)).toBe(true));
      // The same group (its lattice basis and the order of its cosets are a choice of representation).
      const { a1, a2 } = g1.realization;
      const inLattice = (v: Point) => {
        const f = toFractional({ a1, a2 }, v);
        return Math.abs(f.x - Math.round(f.x)) < 1e-5 && Math.abs(f.y - Math.round(f.y)) < 1e-5;
      };
      const diff = (p: Point, q: Point) => ({ x: p.x - q.x, y: p.y - q.y });
      const cross = (p: Point, q: Point) => p.x * q.y - p.y * q.x;
      expect(inLattice(g2.realization.a1) && inLattice(g2.realization.a2)).toBe(true);
      expect(Math.abs(cross(g2.realization.a1, g2.realization.a2))).toBeCloseTo(Math.abs(cross(a1, a2)), 3);
      expect(g2.realization.cosets.length).toBe(g1.realization.cosets.length);
      for (const h of g1.realization.cosets) {
        const same = g2.realization.cosets.some(
          (h2) =>
            [h.a - h2.a, h.b - h2.b, h.c - h2.c, h.d - h2.d].every((x) => Math.abs(x) < 1e-6) &&
            inLattice(diff({ x: h.tx, y: h.ty }, { x: h2.tx, y: h2.ty })),
        );
        expect(same).toBe(true);
      }
      expect(near(g1.reference, g2.reference, 1e-4)).toBe(true);
    });
  }
});
