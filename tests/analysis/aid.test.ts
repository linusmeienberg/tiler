import { describe, expect, it } from "vitest";
import { motionOf, windowOf } from "../../src/analysis/aid";
import { apply } from "../../src/geometry/isometry";

const id = (p: { x: number; y: number }) => p;

describe("placement aid", () => {
  it("applies the element's motion", () => {
    const r = motionOf({ kind: "rotation", points: [{ x: 10, y: 0 }], order: 4 })!;
    const q = apply(r, { x: 20, y: 0 });
    expect(q.x).toBeCloseTo(10, 9);
    expect(Math.abs(q.y)).toBeCloseTo(10, 9);
    const m = motionOf({ kind: "mirror", points: [{ x: 0, y: 0 }, { x: 0, y: 5 }] })!;
    const mq = apply(m, { x: 3, y: 2 });
    expect(mq.x).toBeCloseTo(-3, 9);
    expect(mq.y).toBeCloseTo(2, 9);
    const g = motionOf({ kind: "glide", points: [{ x: 0, y: 0 }, { x: 0, y: 5 }] })!;
    const gq = apply(g, { x: 3, y: 2 });
    expect(gq.x).toBeCloseTo(-3, 9);
    expect(gq.y).toBeCloseTo(7, 9);
    expect(apply(motionOf({ kind: "translation", points: [{ x: 1, y: 1 }, { x: 4, y: 5 }] })!, { x: 0, y: 0 })).toEqual({ x: 3, y: 4 });
    expect(motionOf({ kind: "mirror", points: [{ x: 1, y: 1 }, { x: 1, y: 1 }] })).toBeNull();
  });

  it("weighs 1 on the element, falling off as a Gaussian, 0 beyond its box", () => {
    const round = windowOf({ kind: "rotation", points: [{ x: 50, y: 50 }], order: 2 }, id, 10);
    expect(round.weight(50, 50)).toBeCloseTo(1, 9);
    expect(round.weight(60, 50)).toBeCloseTo(Math.exp(-0.5), 9);
    expect(round.weight(50, 90)).toBe(0);
    expect(round.box).toEqual({ x0: 20, y0: 20, x1: 80, y1: 80 });
    // An axis 100 long: narrow across (σ = 10), long along (σ = 50).
    const axis = windowOf({ kind: "mirror", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] }, id, 10);
    expect(axis.weight(50, 0)).toBeCloseTo(1, 9);
    expect(axis.weight(50, 10)).toBeCloseTo(Math.exp(-0.5), 9);
    expect(axis.weight(100, 0)).toBeCloseTo(Math.exp(-0.5), 9);
    expect(axis.weight(50, 35)).toBe(0);
    expect(axis.box.y0).toBeCloseTo(-30, 9);
    expect(axis.box.x1).toBeCloseTo(200, 9);
  });
});
