/**
 * Analysis → orbifold → generation on all 17 patterns of the example sheet. The
 * orbifold is the fitted orbifold patch in normal form: where the patch was
 * found in the photo does not matter.
 */
import { describe, expect, it } from "vitest";
import fixture from "../fixtures/ornamentgruppen.json";
import { fitTemplate, fittedPatch, templateOf } from "../../src/analysis/fit";
import { area, clipToBox, centroid } from "../../src/geometry/polygon";
import { check, copies } from "../../src/groups/patch";
import type { Point } from "../../src/geometry/isometry";
import { apply } from "../../src/geometry/isometry";
import { placedOrbifold } from "../../src/orbifold/orbifold";
import type { SceneElement } from "../../src/analysis/scene";

interface Case {
  conway: string;
  elements: SceneElement[];
  assign: Record<string, string>;
}
const cases = Object.entries(fixture as unknown as Record<string, Case>);

/** As main.ts takes the analysis over: the fitted patch (photo coordinates) and the orbifold made from it. */
function analysed(c: Case, shift: Point = { x: 0, y: 0 }) {
  const t = templateOf(c.conway)!;
  const elements = c.elements.map((e) => ({ ...e, points: e.points.map((p) => ({ x: p.x + shift.x, y: p.y + shift.y })) }));
  const r = fitTemplate(t, elements, Object.fromEntries(Object.entries(c.assign).map(([k, v]) => [Number(k), v])));
  if (r.status !== "fitted") throw new Error(`${c.conway}: ${r.status}`);
  const patch = fittedPatch(t, r.T);
  const content = { image: null, rect: { x: 100, y: 200, w: 50, h: 60 } };
  return { patch, orbifold: placedOrbifold(patch, "analyse", content) };
}

const near = (p: Point, q: Point, eps = 1e-6) => Math.hypot(p.x - q.x, p.y - q.y) < eps;

describe("analysis → generation on the 17 patterns of the example sheet", () => {
  for (const [iuc, c] of cases) {
    it(`${iuc} (${c.conway}): the orbifold is the fitted patch in normal form, content moved with it`, () => {
      const { patch, orbifold } = analysed(c);
      const p = orbifold.group!.patch;
      expect(p.conway).toBe(c.conway);
      expect(check(p)).toEqual([]);
      expect(near(centroid(p.polygon), { x: 0, y: 0 })).toBe(true);
      const m = centroid(patch.polygon);
      expect(orbifold.motif!.rect.x).toBeCloseTo(100 - m.x, 6);
      expect(orbifold.motif!.rect.y).toBeCloseTo(200 - m.y, 6);
      // Same vertices, only moved.
      for (const v of patch.polygon) expect(p.polygon.some((w) => near(w, { x: v.x - m.x, y: v.y - m.y }))).toBe(true);
    });

    it(`${iuc} (${c.conway}): the generation covers its view with copies of the patch, without gaps or overlaps`, () => {
      const p = analysed(c).orbifold.group!.patch;
      const box = { x0: -310.3, y0: -207.9, x1: 290.1, y1: 199.7 };
      const list = copies(p, box, 6000)!;
      const covered = list.reduce((s, h) => s + area(clipToBox(p.polygon.map((v) => apply(h, v)), box)), 0);
      expect(covered).toBeCloseTo((box.x1 - box.x0) * (box.y1 - box.y0), 2);
    });

    it(`${iuc} (${c.conway}): found elsewhere in the photo, it is the same orbifold`, () => {
      const one = analysed(c).orbifold.group!.patch;
      const two = analysed(c, { x: 1234.5, y: -678.9 }).orbifold.group!.patch;
      expect(two.edges).toEqual(one.edges);
      one.polygon.forEach((v, i) => expect(near(v, two.polygon[i], 1e-4)).toBe(true));
    });
  }
});
