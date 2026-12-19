/**
 * The plane of the generation as SVG: the patch's content and the painting
 * tile the plane through an SVG <pattern>. Measured (bench/svg.ts): 60 fps for
 * panning, zooming and painting at any number of copies, no seams with the
 * clip grown by half a screen pixel – and sharp at every zoom, as the content
 * is the mosaic's own picture and the strokes are paths.
 *
 *   tile    the patch: content <image> and the strokes (under every copy that
 *           reaches the patch), clipped to the patch;
 *   cell    the copies of the tile in one period cell t1, t2;
 *   pattern the cell repeated by the translations (with its 8 neighbours, as
 *           copies stick out of the cell);
 *   root    a rect filled with the pattern, in view coordinates.
 *
 * DOM only, no app state: main.ts hands over the mosaic, the view and the
 * stroke being painted.
 */
import { apply, type Isometry, type Point } from "../geometry/isometry";
import { centroid, reach } from "../geometry/polygon";
import type { View } from "../geometry/view";
import { copies as copiesOf, translations, type Patch } from "../groups/patch";
import type { Stroke } from "../mosaic/cell";

const NS = "http://www.w3.org/2000/svg";
/** Overlap of neighbouring copies against antialiasing seams, in screen pixels. */
const OVERLAP_PX = 0.5;

export interface PlaneContent {
  patch: Patch;
  /** The mosaic's picture of `rect` (pattern coordinates); null: white. */
  picture: { image: HTMLCanvasElement; rect: { x: number; y: number; w: number; h: number } } | null;
  strokes: readonly Stroke[];
}

const el = <K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] => {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};
const matrix = (g: Isometry) => `matrix(${g.a} ${g.c} ${g.b} ${g.d} ${g.tx} ${g.ty})`;

function pathOf(s: Stroke): SVGElement {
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

export class Plane {
  readonly svg: SVGSVGElement;
  private defs: SVGDefsElement;
  private root: SVGGElement;
  private screen: SVGRectElement = el("rect", { fill: "url(#plane-pattern)" });
  private clip: SVGPolygonElement | null = null;
  private live: SVGGElement | null = null;
  private patch: Patch | null = null;
  private picture: PlaneContent["picture"] = null;
  private strokes: readonly Stroke[] = [];
  private url: string | null = null;
  private scale = 0;
  /** Bumped on every rebuild, so that a picture URL arriving late for an old mosaic is dropped. */
  private generation = 0;

  constructor(host: HTMLElement, before: Element | null) {
    this.svg = el("svg", { class: "plane" });
    this.defs = el("defs");
    this.root = el("g");
    this.svg.append(this.defs, this.root);
    host.insertBefore(this.svg, before);
  }

  set visible(on: boolean) {
    this.svg.style.display = on ? "" : "none";
  }

  /** Show a mosaic (null: nothing). Rebuilds only what changed. */
  show(c: PlaneContent | null): void {
    if (!c) {
      this.patch = null;
      this.defs.replaceChildren();
      this.root.replaceChildren();
      return;
    }
    if (c.patch === this.patch && c.picture === this.picture && c.strokes === this.strokes) return;
    this.patch = c.patch;
    this.picture = c.picture;
    this.strokes = c.strokes;
    this.build();
  }

  /** The view: pattern coordinates → screen (CSS pixels), on a stage of width × height. */
  setView(view: View, width: number, height: number): void {
    this.root.setAttribute("transform", `matrix(${view.scale} 0 0 ${view.scale} ${view.ox} ${view.oy})`);
    // The filled rect covers just the screen (a huge one strains the renderer when zoomed in).
    const x = -view.ox / view.scale;
    const y = -view.oy / view.scale;
    this.screen.setAttribute("x", String(x - 1 / view.scale));
    this.screen.setAttribute("y", String(y - 1 / view.scale));
    this.screen.setAttribute("width", String((width + 2) / view.scale));
    this.screen.setAttribute("height", String((height + 2) / view.scale));
    if (view.scale !== this.scale) {
      this.scale = view.scale;
      this.growClip();
    }
  }

  /** The stroke being painted (pattern coordinates), shown in every copy at once; null: none. */
  setLive(stroke: Stroke | null): void {
    if (!this.live) return;
    this.live.replaceChildren(...(stroke ? [pathOf(stroke)] : []));
  }

  private growClip(): void {
    if (!this.clip || !this.patch || !this.scale) return;
    const D = this.patch.polygon;
    const c = centroid(D);
    const by = OVERLAP_PX / this.scale;
    this.clip.setAttribute(
      "points",
      D.map((v) => {
        const d = Math.hypot(v.x - c.x, v.y - c.y) || 1;
        return `${v.x + ((v.x - c.x) / d) * by},${v.y + ((v.y - c.y) / d) * by}`;
      }).join(" "),
    );
  }

  private build(): void {
    const patch = this.patch!;
    const gen = ++this.generation;
    this.defs.replaceChildren();
    this.root.replaceChildren();
    const D = patch.polygon;
    const c0 = centroid(D);
    const r = reach(D, c0);
    const { t1, t2 } = translations(patch);

    // Tile: content and strokes, clipped to the patch.
    const clipPath = el("clipPath", { id: "plane-D" });
    this.clip = el("polygon");
    clipPath.append(this.clip);
    this.growClip();
    const tile = el("g", { id: "plane-tile", "clip-path": "url(#plane-D)" });
    const rect = this.picture?.rect ?? { x: c0.x - 2 * r, y: c0.y - 2 * r, w: 4 * r, h: 4 * r };
    tile.append(el("rect", { x: rect.x, y: rect.y, width: rect.w, height: rect.h, fill: "#ffffff" }));
    if (this.picture) {
      const image = el("image", { x: rect.x, y: rect.y, width: rect.w, height: rect.h, preserveAspectRatio: "none" });
      tile.append(image);
      this.picture.image.toBlob((blob) => {
        if (!blob || gen !== this.generation) return;
        if (this.url) URL.revokeObjectURL(this.url);
        this.url = URL.createObjectURL(blob);
        image.setAttribute("href", this.url);
      });
    }
    // Strokes, and the live one, under every copy whose strokes can reach the patch.
    const paint = el("g", { id: "plane-paint" });
    paint.append(...this.strokes.map(pathOf));
    this.live = el("g");
    paint.append(this.live);
    let R = r; // how far a stroke may reach from c0, plus the patch
    for (const s of this.strokes) for (const p of s.points) R = Math.max(R, Math.hypot(p.x - c0.x, p.y - c0.y) + s.width);
    // The live stroke is brought into the patch only when finished: allow one period around.
    R = Math.max(R, r + Math.hypot(t1.x, t1.y) + Math.hypot(t2.x, t2.y));
    const near = copiesOf(patch, { x0: c0.x - R - r, y0: c0.y - R - r, x1: c0.x + R + r, y1: c0.y + R + r }, 20_000) ?? [];
    for (const g of near) {
      const q = apply(g, c0);
      if (Math.hypot(q.x - c0.x, q.y - c0.y) <= R + r) tile.append(el("use", { href: "#plane-paint", transform: matrix(g) }));
    }

    // Cell: the copies whose center lies in the period cell spanned by t1, t2 at c0.
    const det = t1.x * t2.y - t1.y * t2.x;
    const inCell = (p: Point) => {
      const u = (p.x * t2.y - p.y * t2.x) / det;
      const v = (t1.x * p.y - t1.y * p.x) / det;
      return u >= -1e-9 && u < 1 - 1e-9 && v >= -1e-9 && v < 1 - 1e-9;
    };
    const span = Math.hypot(t1.x, t1.y) + Math.hypot(t2.x, t2.y);
    const cell = el("g", { id: "plane-cell" });
    for (const g of copiesOf(patch, { x0: c0.x - 2 * span, y0: c0.y - 2 * span, x1: c0.x + 2 * span, y1: c0.y + 2 * span }, 20_000) ?? []) {
      const q = apply(g, c0);
      if (inCell({ x: q.x - c0.x, y: q.y - c0.y })) cell.append(el("use", { href: "#plane-tile", transform: matrix(g) }));
    }

    // Pattern: unit square ↦ the cell at c0; the cell with its neighbours fills it.
    const pattern = el("pattern", {
      id: "plane-pattern",
      patternUnits: "userSpaceOnUse",
      width: 1,
      height: 1,
      patternTransform: `matrix(${t1.x} ${t1.y} ${t2.x} ${t2.y} ${c0.x} ${c0.y})`,
    });
    const inner = el("g", { transform: `matrix(${t2.y / det} ${-t1.y / det} ${-t2.x / det} ${t1.x / det} 0 0) translate(${-c0.x} ${-c0.y})` });
    for (let n = -1; n <= 1; n++)
      for (let m = -1; m <= 1; m++) inner.append(el("use", { href: "#plane-cell", transform: `translate(${n * t1.x + m * t2.x} ${n * t1.y + m * t2.y})` }));
    pattern.append(inner);

    this.defs.append(clipPath, paint, tile, cell, pattern);
    this.root.append(this.screen);
  }
}
