/**
 * Draws tiler's own example sheet of the 17 wallpaper groups
 * (public/beispiele/ornamentgruppen.svg) and the test fixture that goes with it
 * (tests/fixtures/ornamentgruppen.json).
 *
 * Each pattern is the group's standard patch (src/groups/table.ts, the
 * template the orbifold fit uses) under a similarity M: an asymmetric motif in
 * the patch, copied across its edges over the square. Because M is known, the fixture holds exactly where
 * a user would draw the orbifold's features – with a little clicking noise.
 *
 *   npm run beispiele
 */
import { writeFileSync } from "node:fs";
import { applyA, templateOf, type Affine } from "../src/analysis/fit";
import { centroid as polygonCentroid } from "../src/geometry/polygon";
import { copies as copiesOf, translations } from "../src/groups/patch";
import { GROUPS } from "../src/groups/table";
import type { Isometry, Point } from "../src/geometry/isometry";
import type { SceneElement } from "../src/analysis/scene";

const ORDER = ["p1", "p2", "pm", "pg", "cm", "pmm", "pmg", "pgg", "cmm", "p4", "p4m", "p4g", "p3", "p3m1", "p31m", "p6", "p6m"];
const COLS = 5;
const SIDE = 120; // pattern square
const GAP = 30;
const LABEL = 26;

/** Background, motif, accent. */
const PALETTES: [string, string, string][] = [
  ["#f6efe2", "#1f4e79", "#d1495b"],
  ["#fdf6e3", "#2a9d8f", "#e76f51"],
  ["#eef3f8", "#6a4c93", "#f4a261"],
  ["#fbf1e6", "#264653", "#e9c46a"],
  ["#f3f7ee", "#bc4749", "#386641"],
  ["#f7f3ec", "#3d5a80", "#ee6c4d"],
  ["#f2efe9", "#7b2d26", "#3c91e6"],
  ["#fff8ec", "#d62828", "#f7b801"],
  ["#eef6f3", "#14532d", "#c026d3"],
  ["#f8f4fb", "#1d3557", "#e63946"],
  ["#fdf8ef", "#0077b6", "#c1121f"],
  ["#f4f1de", "#3d405b", "#e07a5f"],
  ["#fef9f2", "#ca6702", "#005f73"],
  ["#f1f5f9", "#5b21b6", "#f59e0b"],
  ["#fbf5ee", "#9a031e", "#0f4c5c"],
  ["#eff7f6", "#2b9348", "#ff7b00"],
  ["#f9f5ef", "#283618", "#bc6c25"],
];

/** A hook with a dot beside it: no symmetry of its own (unit size, about the origin). */
const HOOK =
  "M -0.62 0.32 C -0.95 -0.42 -0.12 -0.98 0.46 -0.62 C 0.98 -0.26 0.72 0.46 0.2 0.42 C 0.56 0.1 0.4 -0.3 0.04 -0.26 C -0.3 -0.2 -0.36 0.22 -0.62 0.32 Z";

const n = (x: number) => +x.toFixed(3);
const matrix = (g: Isometry | Affine) => `matrix(${[g.a, g.c, g.b, g.d, g.tx, g.ty].map(n).join(" ")})`;

/** Smallest distance from p to the polygon's edges. */
function inradius(P: Point[], p: Point): number {
  let r = Infinity;
  P.forEach((a, i) => {
    const b = P[(i + 1) % P.length];
    const ab = { x: b.x - a.x, y: b.y - a.y };
    const l2 = ab.x * ab.x + ab.y * ab.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / l2));
    r = Math.min(r, Math.hypot(p.x - a.x - t * ab.x, p.y - a.y - t * ab.y));
  });
  return r;
}

function area(P: Point[]): number {
  return Math.abs(P.reduce((s, a, i) => s + a.x * P[(i + 1) % P.length].y - P[(i + 1) % P.length].x * a.y, 0)) / 2;
}

/** Deterministic clicking noise of up to ±0.3 units. */
let seed = 17;
const noise = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return (seed / 2147483648 - 0.5) * 0.6;
};

const rows = Math.ceil(ORDER.length / COLS);
const width = COLS * SIDE + (COLS + 1) * GAP;
const height = rows * (SIDE + LABEL) + (rows + 1) * GAP - 10;
const svg: string[] = [
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
  `<!-- tiler: die 17 Ornamentgruppen (scripts/ornamentgruppen.ts), CC BY-NC 4.0 -->`,
  `<rect width="${width}" height="${height}" fill="#ffffff"/>`,
  `<defs>`,
];
const body: string[] = [];
const fixture: Record<string, unknown> = {};

ORDER.forEach((iuc, k) => {
  const group = GROUPS.find((g) => g.iuc === iuc)!;
  const t = templateOf(group.conway)!;
  const col = k % COLS;
  const row = Math.floor(k / COLS);
  const x0 = GAP + col * (SIDE + GAP);
  const y0 = GAP + row * (SIDE + LABEL + GAP) + LABEL;
  // M: template → sheet, the orbifold's centroid in the middle of the square.
  const P = t.patch.polygon;
  const c = polygonCentroid(P);
  // Cells grow with the number of copies per cell (1 … 12), so that motifs stay readable.
  const { t1, t2 } = translations(t.patch);
  const cellArea = Math.abs(t1.x * t2.y - t1.y * t2.x);
  const copiesPerCell = Math.round(cellArea / area(P));
  const SCALE = Math.sqrt((1600 * copiesPerCell ** 0.4) / cellArea);
  const M: Affine = { a: SCALE, b: 0, c: 0, d: SCALE, tx: x0 + SIDE / 2 - SCALE * c.x, ty: y0 + SIDE / 2 - SCALE * c.y };

  // The motif, placed in the orbifold (template coordinates), turned so that it lines up with nothing.
  const r = Math.max(1.05 * inradius(P, c), 0.5 * Math.sqrt(area(P)));
  const [bg, main, accent] = PALETTES[k];
  // Hook and dot as separate symbols: all hooks are drawn first, then all dots, so that
  // where copies overlap the picture keeps the symmetry (one colour always on top).
  const place = `translate(${n(c.x)} ${n(c.y)}) rotate(${17 + 23 * k}) scale(${n(r)})`;
  svg.push(
    `<path id="h-${iuc}" transform="${place}" d="${HOOK}" fill="${main}"/>`,
    `<circle id="d-${iuc}" transform="${place}" cx="0.6" cy="0.62" r="0.2" fill="${accent}"/>`,
  );
  svg.push(`<clipPath id="c-${iuc}"><rect x="${x0}" y="${y0}" width="${SIDE}" height="${SIDE}" rx="4"/></clipPath>`);

  // Every copy that meets the square (template coordinates).
  const inv = (q: Point) => ({ x: (q.x - M.tx) / SCALE, y: (q.y - M.ty) / SCALE });
  const lo = inv({ x: x0, y: y0 });
  const hi = inv({ x: x0 + SIDE, y: y0 + SIDE });
  const copies = copiesOf(t.patch, { x0: lo.x, y0: lo.y, x1: hi.x, y1: hi.y })!;
  body.push(
    `<text x="${x0 + SIDE / 2}" y="${y0 - 9}" text-anchor="middle" font-family="Georgia, serif" font-size="15" fill="#292524">` +
      `<tspan font-style="italic">${iuc}</tspan><tspan font-size="12" fill="#78716c">  ${group.conway}</tspan></text>`,
    `<g clip-path="url(#c-${iuc})"><rect x="${x0}" y="${y0}" width="${SIDE}" height="${SIDE}" fill="${bg}"/>`,
    `<g transform="${matrix(M)}">`,
    ...copies.map((g) => `<use href="#h-${iuc}" transform="${matrix(g)}"/>`),
    ...copies.map((g) => `<use href="#d-${iuc}" transform="${matrix(g)}"/>`),
    `</g></g>`,
    `<rect x="${x0}" y="${y0}" width="${SIDE}" height="${SIDE}" rx="4" fill="none" stroke="#d6d3d1"/>`,
  );

  // What a user draws: each feature of the orbifold, as an element of the scene.
  const elements: SceneElement[] = [];
  const assign: Record<number, string> = {};
  const jitter = (p: Point) => ({ x: n(p.x + noise()), y: n(p.y + noise()) });
  t.features.forEach((f, i) => {
    const id = i + 1;
    const points = f.points.map((p) => jitter(applyA(M, p)));
    elements.push(f.kind === "center" ? { id, kind: "rotation", order: f.order as 2, points } : { id, kind: f.kind as "glide", points });
    assign[id] = f.id;
  });
  fixture[iuc] = {
    conway: group.conway,
    region: [x0, y0, x0 + SIDE, y0 + SIDE],
    elements,
    assign,
    orbifold: P.map((p) => {
      const q = applyA(M, p);
      return { x: n(q.x), y: n(q.y) };
    }),
  };
});

svg.push(`</defs>`, ...body, `</svg>`);
writeFileSync("public/beispiele/ornamentgruppen.svg", svg.join("\n") + "\n");
writeFileSync("tests/fixtures/ornamentgruppen.json", JSON.stringify(fixture, null, 1) + "\n");
console.log(`public/beispiele/ornamentgruppen.svg, tests/fixtures/ornamentgruppen.json: ${ORDER.length} Muster`);
