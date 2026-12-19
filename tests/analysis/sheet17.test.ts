/**
 * The analysis played through on all 17 patterns of the example sheet
 * (public/beispiele/ornamentgruppen.svg, drawn by scripts/ornamentgruppen.ts).
 * The fixture holds, per pattern, the elements a user would mark – corners,
 * mirrors, glides with their glide vector and translations of the orbifold,
 * where the sheet has them, with up to ±0.3 units of clicking noise – and how
 * they are assigned to the orbifold.
 */
import { describe, expect, it } from "vitest";
import fixture from "../fixtures/ornamentgruppen.json";
import { applyA, fitTemplate, fittedPatch, templateOf } from "../../src/analysis/fit";
import { check } from "../../src/groups/patch";
import { groupOf } from "../../src/groups/table";
import type { Point } from "../../src/geometry/isometry";
import type { SceneElement } from "../../src/analysis/scene";

interface Case {
  conway: string;
  elements: SceneElement[];
  assign: Record<string, string>;
  orbifold: Point[];
}

describe("the 17 patterns of the example sheet", () => {
  for (const [iuc, c] of Object.entries(fixture as unknown as Record<string, Case>)) {
    it(`${iuc} (${c.conway}): placed where the picture has its symmetry, and taken over as ${c.conway}`, () => {
      expect(groupOf(c.conway).iuc).toBe(iuc);
      const t = templateOf(c.conway)!;
      const r = fitTemplate(t, c.elements, Object.fromEntries(Object.entries(c.assign).map(([k, v]) => [Number(k), v])));
      expect(r.status).toBe("fitted");
      if (r.status !== "fitted") return;
      // Only the clicking noise is corrected.
      expect(r.deviation).toBeLessThan(0.6);
      // The orbifold lies where it was measured (up to translations that do not change o, **, xx, *x).
      if (!["o", "**", "xx", "*x"].includes(c.conway)) {
        t.domain.polygon.forEach((p, i) => {
          const q = applyA(r.T, p);
          expect(Math.hypot(q.x - c.orbifold[i].x, q.y - c.orbifold[i].y)).toBeLessThan(0.6);
        });
      }
      // Taken over: the fitted patch is an orbifold of its group.
      expect(check(fittedPatch(t, r.T))).toEqual([]);
    });
  }
});
