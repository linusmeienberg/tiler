import { describe, expect, it } from "vitest";
import { movedMarks, sketchMarks, strippedSvg } from "../../src/construct/overlay";
import type { Sketch } from "../../src/core/construct";

const sketch: Sketch = {
  construction: {
    format: "tiler-construction",
    version: 1,
    steps: [
      { id: "A", op: "point" },
      { id: "B", op: "point" },
      { id: "c", op: "circle", center: "A", through: "B", tags: ["rot"] },
      { id: "h", op: "line", through: ["A", "B"], tags: ["hilfe"] },
      { id: "X", op: "intersect", of: ["c", "h"], pick: 0 },
    ],
  },
  placement: { A: { x: 0, y: 0 }, B: { x: 10, y: 0 } },
  style: { rot: { hidden: false, color: "#ff0000", dashed: true }, hilfe: { hidden: true } },
  names: false,
};

describe("a construction drawn over a picture", () => {
  it("only what is shown, mapped into the picture, with its look", () => {
    const m = sketchMarks(sketch, { a: 2, b: 0, c: 0, d: 2, e: 5, f: 5 });
    expect(m.curves).toEqual([{ kind: "circle", center: { x: 5, y: 5 }, radius: 20, color: "#ff0000", dashed: true }]);
    expect(m.points.map((p) => [p.at.x, p.at.y, p.free, p.name])).toEqual([[5, 5, true, null], [25, 5, true, null], [-15, 5, false, null]]);
    const moved = movedMarks(m, { a: 0.5, b: 0, c: 0, d: 0.5, e: 0, f: 0 });
    expect(moved.curves[0]).toMatchObject({ center: { x: 2.5, y: 2.5 }, radius: 10 });
  });
  it("the picture underneath without the construction's own elements; nothing else changed", () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg"><rect/><circle class="point"/></svg>`;
    expect(strippedSvg(svg)).toBe(`<svg xmlns="http://www.w3.org/2000/svg"><rect/><circle class="point"/><style>.curve, .point, .name { display: none !important }</style></svg>`);
  });
});
