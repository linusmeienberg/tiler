import { describe, expect, it } from "vitest";
import { GROUPS } from "../../src/groups/table";
import { intoPatch } from "../../src/orbifold/cell";
import { centroid, reach } from "../../src/geometry/polygon";
import { copies, translations } from "../../src/groups/patch";
import { apply } from "../../src/geometry/isometry";

describe("strokes painted on the plane go back into the patch", () => {
  it.each(GROUPS.map((g) => [g.conway, g] as const))("%s", (_, g) => {
    const patch = g.patch;
    const { t1, t2 } = translations(patch);
    const c0 = centroid(patch.polygon);
    const r = reach(patch.polygon, c0);
    // A long wavy stroke, far from the patch: 7 periods out, 3 periods long.
    const start = { x: c0.x + 7 * t1.x + 5 * t2.x, y: c0.y + 7 * t1.y + 5 * t2.y };
    const points = Array.from({ length: 120 }, (_, i) => {
      const s = i / 119;
      return { x: start.x + 3 * s * t1.x + 0.3 * Math.sin(9 * s) * t2.x, y: start.y + 3 * s * t1.y + 0.3 * Math.sin(9 * s) * t2.y };
    });
    const pieces = intoPatch(patch, { points, color: "#000", width: 2 });
    expect(pieces.length).toBeGreaterThan(1);
    // Every piece: near the patch, and a copy of its part of the stroke under a group element.
    const near = copies(patch, { x0: start.x - 30 * r, y0: start.y - 30 * r, x1: start.x + 30 * r, y1: start.y + 30 * r }, 100_000)!;
    let k = 0;
    for (const piece of pieces) {
      const c = piece.points.reduce((a, p) => ({ x: a.x + p.x / piece.points.length, y: a.y + p.y / piece.points.length }), { x: 0, y: 0 });
      expect(Math.hypot(c.x - c0.x, c.y - c0.y)).toBeLessThan(2 * r);
      const original = points.slice(k, k + piece.points.length);
      const g = near.find((h) => original.every((p, i) => Math.hypot(apply(h, piece.points[i]).x - p.x, apply(h, piece.points[i]).y - p.y) < 1e-6));
      expect(g).toBeDefined();
      k += piece.points.length - 1; // pieces overlap by one point
    }
    expect(k).toBe(points.length - 1);
  });
});
