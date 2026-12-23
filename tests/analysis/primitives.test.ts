import { describe, expect, it } from "vitest";
import { parsePath, parseTransform, primitivesOf, viewBoxMatrix, type SvgNode } from "../../src/analysis/primitives";

const el = (name: string, attributes: Record<string, string> = {}, ...children: SvgNode[]): SvgNode => ({ name, attributes, children });
const round = (x: unknown): unknown => JSON.parse(JSON.stringify(x, (_, v) => (typeof v === "number" ? Math.round(v * 1e9) / 1e9 + 0 : v)));

describe("path data", () => {
  it("corners at the ends of all pieces, edges only where straight", () => {
    const p = parsePath("M10 10 L20 10 h5 v5 C30 30 40 40 50 50 Q60 60 70 70 A5 5 0 0 1 80 70 z");
    expect(round(p.corners)).toEqual([{ x: 10, y: 10 }, { x: 20, y: 10 }, { x: 25, y: 10 }, { x: 25, y: 15 }, { x: 50, y: 50 }, { x: 70, y: 70 }, { x: 80, y: 70 }]);
    expect(round(p.edges)).toEqual([[{ x: 10, y: 10 }, { x: 20, y: 10 }], [{ x: 20, y: 10 }, { x: 25, y: 10 }], [{ x: 25, y: 10 }, { x: 25, y: 15 }], [{ x: 80, y: 70 }, { x: 10, y: 10 }]]);
  });
  it("relative commands, implicit lines after a move, numbers without separators, arc flags written together", () => {
    const p = parsePath("m1 1 2 0 0 2-2.5.5a1 1 0 011 1");
    expect(round(p.corners)).toEqual([{ x: 1, y: 1 }, { x: 3, y: 1 }, { x: 3, y: 3 }, { x: 0.5, y: 3.5 }, { x: 1.5, y: 4.5 }]);
    expect(p.edges.length).toBe(3);
  });
  it("several subpaths close each to their own start", () => {
    const p = parsePath("M0 0H1V1Z M5 5H6V6Z");
    expect(round(p.edges.at(-1))).toEqual([{ x: 6, y: 6 }, { x: 5, y: 5 }]);
    expect(p.corners.length).toBe(6);
  });
  it("gives up on nonsense", () => {
    expect(parsePath("10 10 L 5 5").corners).toEqual([]);
    expect(parsePath("M0 0 L5").corners).toEqual([]);
  });
});

describe("transforms and viewBoxes", () => {
  it("compose from the inside out", () => {
    const m = parseTransform("translate(10 20) scale(2) rotate(90)");
    // (1, 0) → rotate → (0, 1) → scale → (0, 2) → translate → (10, 22)
    expect(round({ x: m.a * 1 + m.e, y: m.b * 1 + m.f })).toEqual({ x: 10, y: 22 });
    const r = parseTransform("rotate(180, 5, 5)");
    expect(round({ x: r.e, y: r.f })).toEqual({ x: 10, y: 10 });
  });
  it("a viewBox is fitted into its viewport, centered", () => {
    expect(round(viewBoxMatrix("0 0 10 10", 200, 100))).toEqual({ a: 10, b: 0, c: 0, d: 10, e: 50, f: 0 });
    expect(round(viewBoxMatrix("0 0 10 10", 200, 100, "none"))).toEqual({ a: 20, b: 0, c: 0, d: 10, e: 0, f: 0 });
    expect(round(viewBoxMatrix("0 0 10 10", 200, 100, "xMinYMin slice"))).toEqual({ a: 20, b: 0, c: 0, d: 20, e: 0, f: 0 });
  });
});

describe("primitives of a document", () => {
  it("in the pixels of the picture, through groups, transforms and uses; hidden parts left out", () => {
    const doc = el(
      "svg",
      { width: "100", height: "50", viewBox: "0 0 200 100" },
      el("defs", {}, el("path", { id: "tri", d: "M0 0L10 0L0 10Z" })),
      el("g", { transform: "translate(20 20)" }, el("rect", { x: "0", y: "0", width: "40", height: "20" }), el("circle", { cx: "100", cy: "40", r: "5" })),
      el("use", { href: "#tri", x: "100", y: "0" }),
      el("rect", { x: "0", y: "0", width: "10", height: "10", rx: "2" }),
      el("line", { x1: "0", y1: "0", x2: "0", y2: "0", display: "none" }),
      el("text", { x: "1", y: "1" }),
    );
    const p = primitivesOf(doc, 100, 50);
    expect(round(p.corners)).toEqual([{ x: 10, y: 10 }, { x: 30, y: 10 }, { x: 30, y: 20 }, { x: 10, y: 20 }, { x: 60, y: 30 }, { x: 50, y: 0 }, { x: 55, y: 0 }, { x: 50, y: 5 }]);
    expect(p.edges.length).toBe(7);
  });
  it("the picture may be shown at another size than the document says", () => {
    const p = primitivesOf(el("svg", { width: "10", height: "10" }, el("line", { x1: "1", y1: "2", x2: "3", y2: "4" })), 100, 100);
    expect(round(p.edges)).toEqual([[{ x: 10, y: 20 }, { x: 30, y: 40 }]]);
  });
  it("lists shared corners and edges once", () => {
    const p = primitivesOf(el("svg", { width: "10", height: "10" }, el("polygon", { points: "0,0 5,0 5,5" }), el("line", { x1: "5", y1: "0", x2: "0", y2: "0" })), 10, 10);
    expect(p.corners.length).toBe(3);
    expect(p.edges.length).toBe(3);
  });
});

describe("snapping", async () => {
  const { cornerAt, edgeAlong } = await import("../../src/analysis/primitives");
  const prims = { corners: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }], edges: [[{ x: 0, y: 0 }, { x: 100, y: 100 }]] as [{ x: number; y: number }, { x: number; y: number }][] };
  it("takes the nearest corner within reach", () => {
    expect(cornerAt(prims, { x: 3, y: 4 }, 6)).toEqual({ x: 0, y: 0 });
    expect(cornerAt(prims, { x: 3, y: 4 }, 4)).toBeNull();
  });
  it("lays an axis exactly along an edge it was drawn along", () => {
    const r = edgeAlong(prims, { x: 10, y: 12 }, { x: 60, y: 58 }, 3)!;
    expect(round(r.points)).toEqual([{ x: 11, y: 11 }, { x: 59, y: 59 }]);
    expect(edgeAlong(prims, { x: 10, y: 20 }, { x: 60, y: 58 }, 3)).toBeNull(); // one end too far off
    expect(edgeAlong(prims, { x: 300, y: 300 }, { x: 400, y: 400 }, 3)).toBeNull(); // on its line, far from the edge
  });
});

describe("circles and hidden classes", () => {
  it("circles where they stay circles; what the CSS hides is left out", () => {
    const doc = el(
      "svg",
      { width: "100", height: "100" },
      el("style", { "#text": ".tag-helper, .other { display: none }\n.x { fill: red }" }),
      el("g", { transform: "translate(10 0) scale(2)" }, el("circle", { cx: "5", cy: "5", r: "3" })),
      el("g", { transform: "scale(2 1)" }, el("circle", { cx: "5", cy: "5", r: "3" })),
      el("line", { class: "curve tag-helper", x1: "0", y1: "0", x2: "50", y2: "50" }),
      el("line", { class: "curve x", x1: "0", y1: "10", x2: "50", y2: "10" }),
    );
    const p = primitivesOf(doc, 100, 100);
    expect(round(p.circles)).toEqual([{ center: { x: 20, y: 10 }, radius: 6 }]);
    expect(round(p.edges)).toEqual([[{ x: 0, y: 10 }, { x: 50, y: 10 }]]);
  });
});

describe("a construction inside a document", async () => {
  const { sketchMatrix } = await import("../../src/analysis/primitives");
  const meta = el("metadata", { id: "tiler-construction" });
  it("its own coordinates to the picture's pixels: at the root, or wrapped as a part cut out", () => {
    const own = el("svg", { width: "100", height: "100", viewBox: "-50 -50 100 100" }, meta);
    expect(round(sketchMatrix(own, 200, 200))).toEqual({ a: 2, b: 0, c: 0, d: 2, e: 100, f: 100 });
    // The part from (25, 25), 50 × 50 of the original (drawn 100 × 100), shown 50 × 50.
    const part = el("svg", { width: "50", height: "50", viewBox: "25 25 50 50" }, el("svg", { width: "100", height: "100", viewBox: "-50 -50 100 100" }, meta));
    expect(round(sketchMatrix(part, 50, 50))).toEqual({ a: 1, b: 0, c: 0, d: 1, e: 25, f: 25 });
    expect(sketchMatrix(el("svg", {}), 10, 10)).toBeNull();
  });
});

describe("the size of an SVG as it says itself", async () => {
  const { svgSize } = await import("../../src/analysis/primitives");
  it("width and height unrounded, or the viewBox; none in %", () => {
    expect(svgSize(el("svg", { width: "424.64", height: "447.85" }))).toEqual({ w: 424.64, h: 447.85 });
    expect(svgSize(el("svg", { width: "12px", height: "8" }))).toEqual({ w: 12, h: 8 });
    expect(svgSize(el("svg", { viewBox: "-1 -2 30.5 40.25" }))).toEqual({ w: 30.5, h: 40.25 });
    expect(svgSize(el("svg", { width: "100%", height: "100%" }))).toBeNull();
  });
});
