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
import type { Patch } from "../groups/patch";
import type { Stroke } from "../orbifold/cell";
import { buildPattern, el, grownPoints, pathOf, type PlaneContent } from "../orbifold/svg";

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
    const gen = ++this.generation;
    const built = buildPattern(c, "plane", this.scale ? OVERLAP_PX / this.scale : 0, null, true);
    this.clip = built.clip;
    this.live = built.live;
    this.defs.replaceChildren(...built.defs);
    this.screen.setAttribute("fill", built.fill);
    this.root.replaceChildren(this.screen);
    // A raster as a blob URL (a data URL of a big canvas would block for a while); an SVG by its source.
    const image = built.image;
    const source = c.picture?.image.canvas;
    if (image && c.picture && !source) image.setAttribute("href", c.picture.image.url());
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
    }
  }

  /** The stroke being painted (pattern coordinates), shown in every copy at once; null: none. */
  setLive(stroke: Stroke | null): void {
    if (!this.live) return;
    this.live.replaceChildren(...(stroke ? [pathOf(stroke)] : []));
  }
}
