/**
 * The plane of the generation as SVG (orbifold/svg.ts): measured with
 * bench/svg.ts, 60 fps for panning, zooming and painting at any number of
 * copies, no seams with the clip grown by half a screen pixel, sharp at every
 * zoom. Panning and zooming change one transform; the stroke being painted is
 * a path in the tile and so shows in every copy at once.
 *
 * DOM only, no app state: main.ts hands over the orbifold, the view and the
 * stroke being painted.
 */
import type { View } from "../geometry/view";
import { copies, type Patch } from "../groups/patch";
import type { Isometry } from "../geometry/isometry";
import type { Stroke } from "../orbifold/cell";
import { buildPattern, el, grownPoints, pathOf, type PlaneContent } from "../orbifold/svg";
import { marksSvg, resizeMarks, type SketchMarks } from "../construct/overlay";

/** A construction as motif: shown from `href` (the picture without its own elements), and those as marks (pattern coordinates). */
export interface PlaneSketch {
  href: string;
  marks: SketchMarks;
}

export type { PlaneContent };

/** Overlap of neighbouring copies against antialiasing seams, in screen pixels. */
const OVERLAP_PX = 0.5;

export class Plane {
  readonly svg: SVGSVGElement;
  private defs: SVGDefsElement;
  private root: SVGGElement;
  private screen: SVGRectElement = el("rect");
  private clip: SVGPolygonElement | null = null;
  private live: SVGGElement | null = null;
  private patch: Patch | null = null;
  private picture: PlaneContent["picture"] = null;
  private strokes: readonly Stroke[] = [];
  private sketch: PlaneSketch | null = null;
  private marks: SVGGElement | null = null;
  /** The marks of a construction over the pattern, one <use> per copy on the screen (not in the pattern, which is rastered). */
  private over: SVGGElement = el("g", { class: "sketch-over" });
  private shownCopies = "";
  private box = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private url: string | null = null;
  private scale = 0;
  /** Bumped on every rebuild, so that a picture URL arriving late for an old orbifold is dropped. */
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

  /** Show a orbifold (null: nothing). Rebuilds only what changed. */
  show(c: PlaneContent | null, sketch: PlaneSketch | null = null): void {
    if (!c) {
      this.sketch = null;
      this.marks = null;
      this.over.replaceChildren();
      this.shownCopies = "";
      this.patch = null;
      this.defs.replaceChildren();
      this.root.replaceChildren();
      return;
    }
    if (c.patch === this.patch && c.picture === this.picture && c.strokes === this.strokes && sketch === this.sketch) return;
    this.sketch = sketch;
    this.patch = c.patch;
    this.picture = c.picture;
    this.strokes = c.strokes;
    const gen = ++this.generation;
    const built = buildPattern(c, "plane", this.scale ? OVERLAP_PX / this.scale : 0, null, true);
    this.clip = built.clip;
    this.live = built.live;
    this.defs.replaceChildren(...built.defs);
    this.screen.setAttribute("fill", built.fill);
    this.root.replaceChildren(this.screen, this.over);
    this.over.replaceChildren();
    this.shownCopies = "";
    // A raster as a blob URL (a data URL of a big canvas would block for a while); an SVG by its source.
    const image = built.image;
    const source = c.picture?.image.canvas;
    // A construction: lines, points and names drawn over the picture at a fixed size on the screen.
    this.marks = null;
    if (image && c.picture && sketch) {
      // Without names: in the copies they would stand turned and mirrored.
      this.marks = marksSvg({ ...sketch.marks, points: sketch.marks.points.map((q) => ({ ...q, name: null })) }, c.picture.rect);
      if (this.scale) resizeMarks(this.marks, this.scale);
      const clipped = el("g", { id: "plane-sketch", "clip-path": "url(#plane-clip)" });
      clipped.append(this.marks);
      this.defs.append(clipped);
      image.setAttribute("href", sketch.href);
      this.placeMarks();
    } else if (image && c.picture && !source) image.setAttribute("href", c.picture.image.url());
    else if (image && source) {
      source.toBlob((blob) => {
        if (!blob || gen !== this.generation) return;
        if (this.url) URL.revokeObjectURL(this.url);
        this.url = URL.createObjectURL(blob);
        image.setAttribute("href", this.url);
      });
    }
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
      if (this.clip && this.patch) this.clip.setAttribute("points", grownPoints(this.patch.polygon, OVERLAP_PX / this.scale));
      if (this.marks) resizeMarks(this.marks, this.scale);
    }
    this.box = { x0: x, y0: y, x1: x + width / view.scale, y1: y + height / view.scale };
    this.placeMarks();
  }

  /** One <use> of the marks for every copy of the patch on the screen; rebuilt only when those change. */
  private placeMarks(): void {
    if (!this.marks || !this.patch || !this.scale) return;
    const all = copies(this.patch, this.box, 3000) ?? [];
    const key = all.map((g) => `${g.a.toFixed(6)} ${g.b.toFixed(6)} ${g.tx.toFixed(4)} ${g.ty.toFixed(4)}`).join("|");
    if (key === this.shownCopies) return;
    this.shownCopies = key;
    const at = (g: Isometry) => `matrix(${g.a} ${g.c} ${g.b} ${g.d} ${g.tx} ${g.ty})`;
    this.over.replaceChildren(...all.map((g) => el("use", { href: "#plane-sketch", transform: at(g) })));
  }

  /** The stroke being painted (pattern coordinates), shown in every copy at once; null: none. */
  setLive(stroke: Stroke | null): void {
    if (!this.live) return;
    this.live.replaceChildren(...(stroke ? [pathOf(stroke)] : []));
  }
}
