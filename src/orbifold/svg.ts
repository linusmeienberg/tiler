/**
 * A orbifold as SVG: the patch's content and the painting tile the plane
 * through an SVG <pattern> – for the plane of the generation (generate/plane.ts),
 * the SVG export and orbifolds saved as SVG. Measured (bench/svg.ts): 60 fps for
 * panning, zooming and painting at any number of copies, no seams with the
 * clip grown by half a screen pixel – and sharp at every zoom, as the content
 * is the orbifold's own picture and the strokes are paths.
 *
 *   tile    the patch: content <image> and the strokes (under every copy that
 *           reaches the patch), clipped to the patch;
 *   cell    the copies of the tile in one period cell t1, t2;
 *   pattern the cell repeated by the translations (with its 8 neighbours, as
 *           copies stick out of the cell);
 *   root    a rect filled with the pattern, in view coordinates.
 *
 * DOM only, no app state.
 */
import { apply, type Isometry, type Point } from "../geometry/isometry";
import { centroid, reach } from "../geometry/polygon";
import { copies as copiesOf, translations, type Patch } from "../groups/patch";
import type { Stroke } from "./cell";
import type { Picture } from "./picture";

const NS = "http://www.w3.org/2000/svg";

export interface PlaneContent {
  patch: Patch;
  /** The orbifold's picture of `rect` (pattern coordinates; a raster or an SVG); null: white. */
  picture: { image: Picture; rect: { x: number; y: number; w: number; h: number } } | null;
  strokes: readonly Stroke[];
}

export const el = <K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] => {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};
const matrix = (g: Isometry) => `matrix(${g.a} ${g.c} ${g.b} ${g.d} ${g.tx} ${g.ty})`;

export function pathOf(s: Stroke): SVGElement {
  if (s.points.length === 1) return el("circle", { cx: s.points[0].x, cy: s.points[0].y, r: s.width / 2, fill: s.color });
  return el("path", {
    d: "M" + s.points.map((p) => `${+p.x.toFixed(3)} ${+p.y.toFixed(3)}`).join("L"),
    fill: "none",
    stroke: s.color,
    "stroke-width": s.width,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
}

/** The pattern's definitions, with ids starting with `prefix`; `fill` is the paint for a rect covering the plane. */
export interface Built {
  defs: SVGElement[];
  fill: string;
  image: SVGImageElement | null;
  clip: SVGPolygonElement;
  live: SVGGElement;
}

/** The patch's polygon grown by `by` (pattern units) away from its centre, as SVG points. */
export function grownPoints(D: readonly Point[], by: number): string {
  const c = centroid(D);
  return D.map((v) => {
    const d = Math.hypot(v.x - c.x, v.y - c.y) || 1;
    return `${v.x + ((v.x - c.x) / d) * by},${v.y + ((v.y - c.y) / d) * by}`;
  }).join(" ");
}

/** The orbifold's patch with its motif and painting, clipped to it: the definitions (clip, painting) and the group showing it. */
export interface BuiltTile {
  defs: SVGElement[];
  tile: SVGGElement;
  image: SVGImageElement | null;
  clip: SVGPolygonElement;
  live: SVGGElement;
}

/**
 * The patch as a group `${prefix}-motif`: a white ground, the motif (`${prefix}-image`) and the painting (`${prefix}-painting`,
 * under every copy whose strokes reach into the patch), clipped to the patch grown by `overlap` (`${prefix}-clip`).
 * `live`: room for a stroke being painted (on screen), not only for the stored ones.
 */
export function buildTile(c: PlaneContent, prefix: string, overlap: number, href: string | null, live: boolean): BuiltTile {
  const { patch, picture, strokes } = c;
  const D = patch.polygon;
  const c0 = centroid(D);
  const r = reach(D, c0);
  const { t1, t2 } = translations(patch);
  const id = (name: string) => `${prefix}-${name}`;

  // Motif and strokes, clipped to the patch (grown against seams).
  const clipPath = el("clipPath", { id: id("clip") });
  const clip = el("polygon", { points: grownPoints(D, overlap) });
  clipPath.append(clip);
  const tile = el("g", { id: id("motif"), "clip-path": `url(#${id("clip")})` });
  const rect = picture?.rect ?? { x: c0.x - 2 * r, y: c0.y - 2 * r, w: 4 * r, h: 4 * r };
  tile.append(el("rect", { x: rect.x, y: rect.y, width: rect.w, height: rect.h, fill: "#ffffff" }));
  let image: SVGImageElement | null = null;
  if (picture) {
    image = el("image", { id: id("image"), x: rect.x, y: rect.y, width: rect.w, height: rect.h, preserveAspectRatio: "none" });
    if (href) image.setAttribute("href", href);
    tile.append(image);
  }
  // Strokes, and the live one, under every copy whose strokes can reach the patch.
  const paint = el("g", { id: id("painting") });
  paint.append(...strokes.map(pathOf));
  const liveGroup = el("g");
  paint.append(liveGroup);
  let R = r; // how far a stroke may reach from c0
  for (const s of strokes) for (const p of s.points) R = Math.max(R, Math.hypot(p.x - c0.x, p.y - c0.y) + s.width);
  // The live stroke is brought into the patch only when finished: allow one period around.
  if (live) R = Math.max(R, r + Math.hypot(t1.x, t1.y) + Math.hypot(t2.x, t2.y));
  if (strokes.length || live) {
    const near = copiesOf(patch, { x0: c0.x - R - r, y0: c0.y - R - r, x1: c0.x + R + r, y1: c0.y + R + r }, 20_000) ?? [];
    for (const g of near) {
      const q = apply(g, c0);
      if (Math.hypot(q.x - c0.x, q.y - c0.y) <= R + r) tile.append(el("use", { href: `#${id("painting")}`, transform: matrix(g) }));
    }
  }

  return { defs: [clipPath, paint], tile, image, clip, live: liveGroup };
}

/** `live`: room for a stroke being painted (on screen), not only for the stored ones. */
export function buildPattern(c: PlaneContent, prefix: string, overlap: number, href: string | null, live: boolean): Built {
  const { patch } = c;
  const c0 = centroid(patch.polygon);
  const { t1, t2 } = translations(patch);
  const id = (name: string) => `${prefix}-${name}`;
  const { defs, tile, image, clip, live: liveGroup } = buildTile(c, prefix, overlap, href, live);

  // Cell: the copies whose center lies in the period cell spanned by t1, t2 at c0.
  const det = t1.x * t2.y - t1.y * t2.x;
  const inCell = (p: Point) => {
    const u = (p.x * t2.y - p.y * t2.x) / det;
    const v = (t1.x * p.y - t1.y * p.x) / det;
    return u >= -1e-9 && u < 1 - 1e-9 && v >= -1e-9 && v < 1 - 1e-9;
  };
  const span = Math.hypot(t1.x, t1.y) + Math.hypot(t2.x, t2.y);
  const cell = el("g", { id: id("cell") });
  for (const g of copiesOf(patch, { x0: c0.x - 2 * span, y0: c0.y - 2 * span, x1: c0.x + 2 * span, y1: c0.y + 2 * span }, 20_000) ?? []) {
    const q = apply(g, c0);
    if (inCell({ x: q.x - c0.x, y: q.y - c0.y })) cell.append(el("use", { href: `#${id("motif")}`, transform: matrix(g) }));
  }

  // Pattern: unit square ↦ the cell at c0; the cell with its neighbours fills it.
  const pattern = el("pattern", {
    id: id("pattern"),
    patternUnits: "userSpaceOnUse",
    width: 1,
    height: 1,
    patternTransform: `matrix(${t1.x} ${t1.y} ${t2.x} ${t2.y} ${c0.x} ${c0.y})`,
  });
  const inner = el("g", { transform: `matrix(${t2.y / det} ${-t1.y / det} ${-t2.x / det} ${t1.x / det} 0 0) translate(${-c0.x} ${-c0.y})` });
  for (let n = -1; n <= 1; n++)
    for (let m = -1; m <= 1; m++) inner.append(el("use", { href: `#${id("cell")}`, transform: `translate(${n * t1.x + m * t2.x} ${n * t1.y + m * t2.y})` }));
  pattern.append(inner);
  return { defs: [...defs, tile, cell, pattern], fill: `url(#${id("pattern")})`, image, clip, live: liveGroup };
}

/**
 * A standalone SVG document of the plane: the region `frame` (pattern
 * coordinates) at `width` × `height` (pixels), the content embedded as
 * `href` (a data URL). `metadata`: text for a <metadata> element.
 */
export function planeDocument(c: PlaneContent, frame: { x: number; y: number; w: number; h: number }, width: number, height: number, href: string | null, o: { title?: string; metadata?: string } = {}): string {
  const svg = el("svg", { xmlns: NS, width: +width.toFixed(2), height: +height.toFixed(2), viewBox: `${frame.x} ${frame.y} ${frame.w} ${frame.h}` });
  if (o.title) {
    const t = el("title");
    t.textContent = o.title;
    svg.append(t);
  }
  if (o.metadata !== undefined) {
    const m = el("metadata", { id: "tiler-orbifold" });
    m.textContent = o.metadata;
    svg.append(m);
  }
  // Overlap: half an output pixel.
  const built = buildPattern(c, "t", (0.5 * frame.w) / width, href, false);
  const defs = el("defs");
  defs.append(...built.defs);
  svg.append(defs, el("rect", { x: frame.x, y: frame.y, width: frame.w, height: frame.h, fill: built.fill }));
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(svg);
}

