/**
 * A construction shown over a picture in the other views (Symmetrie, Parkettierung): drawn by the app from its geometry,
 * with lines, points and names of a fixed size on the screen at every zoom – not scaled with the picture as its file draws
 * them. The picture underneath is the file without the construction's own elements (`strippedSvg`); the files themselves
 * stay as they are.
 */
import { appearance, evaluate, type Sketch } from "../core/construct";
import { apply, type Matrix } from "../analysis/primitives";

type Point = { x: number; y: number };

/** A line or circle of a construction, with its look. */
export type SketchCurve =
  | { kind: "line"; a: Point; b: Point; color: string; dashed: boolean }
  | { kind: "circle"; center: Point; radius: number; color: string; dashed: boolean };

/** A point of a construction: free (it can be dragged in the construction) or made, with its name if names are shown. */
export interface SketchPoint {
  at: Point;
  free: boolean;
  color: string;
  name: string | null;
}

/** What is shown of a construction, in the coordinates of the picture (or wherever `toPicture` maps). */
export interface SketchMarks {
  curves: SketchCurve[];
  points: SketchPoint[];
}

/** Sizes on the screen, in CSS pixels. */
export const MARK_PX = { line: 1, point: 2.5, font: 11, name: 5, dash: [6, 4] as const };

const CURVE = "#57534e";
const FREE = "#2563eb";
const MADE = "#1c1917";

/** The visible elements of a construction, mapped by `toPicture` (a similarity). */
export function sketchMarks(sketch: Sketch, toPicture: Matrix): SketchMarks {
  const values = evaluate(sketch.construction, sketch.placement);
  const looks = appearance(sketch);
  const k = Math.hypot(toPicture.a, toPicture.b);
  const map = (p: Point): Point => apply(toPicture, p);
  const names = sketch.names !== false;
  const curves: SketchCurve[] = [];
  const points: SketchPoint[] = [];
  for (const step of sketch.construction.steps) {
    const v = values[step.id];
    const look = looks[step.id];
    if (!v || look?.hidden) continue;
    const dashed = !!look?.dashed;
    if (v.kind === "line") curves.push({ kind: "line", a: map(v.a), b: map(v.b), color: look?.color ?? CURVE, dashed });
    else if (v.kind === "circle") curves.push({ kind: "circle", center: map(v.center), radius: v.radius * k, color: look?.color ?? CURVE, dashed });
    else {
      const free = step.op === "point";
      points.push({ at: map(v), free, color: look?.color ?? (free ? FREE : MADE), name: names ? step.id : null });
    }
  }
  return { curves, points };
}

/** The marks moved by `m` (a similarity), e.g. from the picture into the pattern. */
export function movedMarks(marks: SketchMarks, m: Matrix): SketchMarks {
  const k = Math.hypot(m.a, m.b);
  const map = (p: Point): Point => apply(m, p);
  return {
    curves: marks.curves.map((c) => (c.kind === "line" ? { ...c, a: map(c.a), b: map(c.b) } : { ...c, center: map(c.center), radius: c.radius * k })),
    points: marks.points.map((p) => ({ ...p, at: map(p.at) })),
  };
}

/** The SVG document without the elements its construction draws (lines, circles, points, names): what is shown under the marks. */
export function strippedSvg(text: string): string {
  const css = `<style>.curve, .point, .name { display: none !important }</style>`;
  const end = text.lastIndexOf("</svg>");
  return end < 0 ? text : text.slice(0, end) + css + text.slice(end);
}

/** The part of the line through a and b inside the frame; null: it misses it. */
function clipped(a: Point, b: Point, f: { x: number; y: number; w: number; h: number }): [Point, Point] | null {
  const d = { x: b.x - a.x, y: b.y - a.y };
  let from = -Infinity;
  let to = Infinity;
  for (const [p, q] of [
    [-d.x, a.x - f.x],
    [d.x, f.x + f.w - a.x],
    [-d.y, a.y - f.y],
    [d.y, f.y + f.h - a.y],
  ]) {
    if (p === 0) {
      if (q < 0) return null;
    } else if (p < 0) from = Math.max(from, q / p);
    else to = Math.min(to, q / p);
  }
  if (!(from < to) || !Number.isFinite(from) || !Number.isFinite(to)) return null;
  return [
    { x: a.x + from * d.x, y: a.y + from * d.y },
    { x: a.x + to * d.x, y: a.y + to * d.y },
  ];
}

/** Draw the marks on a canvas: `toScreen` maps their coordinates to the screen (CSS pixels), the screen is width × height. */
export function drawMarks(ctx: CanvasRenderingContext2D, marks: SketchMarks, toScreen: (p: Point) => Point, scale: number, width: number, height: number): void {
  ctx.save();
  ctx.lineWidth = MARK_PX.line;
  const screen = { x: -10, y: -10, w: width + 20, h: height + 20 };
  for (const c of marks.curves) {
    ctx.strokeStyle = c.color;
    ctx.setLineDash(c.dashed ? [...MARK_PX.dash] : []);
    ctx.beginPath();
    if (c.kind === "line") {
      const ends = clipped(toScreen(c.a), toScreen(c.b), screen);
      if (!ends) continue;
      ctx.moveTo(ends[0].x, ends[0].y);
      ctx.lineTo(ends[1].x, ends[1].y);
    } else {
      const q = toScreen(c.center);
      ctx.arc(q.x, q.y, c.radius * scale, 0, 2 * Math.PI);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.font = `${MARK_PX.font}px Georgia, serif`;
  for (const p of marks.points) {
    const q = toScreen(p.at);
    if (q.x < -50 || q.y < -50 || q.x > width + 50 || q.y > height + 50) continue;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(q.x, q.y, MARK_PX.point, 0, 2 * Math.PI);
    ctx.fill();
    if (p.name) ctx.fillText(p.name, q.x + MARK_PX.name, q.y - MARK_PX.name);
  }
  ctx.restore();
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** The marks as SVG, inside `frame` (lines are cut to it); sized for the screen by `resizeMarks`. */
export function marksSvg(marks: SketchMarks, frame: { x: number; y: number; w: number; h: number }): SVGGElement {
  const el = <K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] => {
    const e = document.createElementNS(SVG_NS, name);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    return e;
  };
  const g = el("g", { class: "sketch-marks", fill: "none" });
  for (const c of marks.curves) {
    const look = { stroke: c.color, class: c.dashed ? "mark-curve mark-dashed" : "mark-curve" };
    if (c.kind === "line") {
      const ends = clipped(c.a, c.b, frame);
      if (ends) g.append(el("line", { ...look, x1: ends[0].x, y1: ends[0].y, x2: ends[1].x, y2: ends[1].y }));
    } else g.append(el("circle", { ...look, cx: c.center.x, cy: c.center.y, r: c.radius }));
  }
  for (const p of marks.points) {
    g.append(el("circle", { class: "mark-point", cx: p.at.x, cy: p.at.y, fill: p.color, "data-x": p.at.x, "data-y": p.at.y }));
    if (p.name) {
      const t = el("text", { class: "mark-name", fill: MADE, "font-family": "Georgia, serif", "data-x": p.at.x, "data-y": p.at.y });
      t.textContent = p.name;
      g.append(t);
    }
  }
  return g;
}

/** Give marks drawn by `marksSvg` their sizes for `scale` (screen pixels per unit of their coordinates). */
export function resizeMarks(g: SVGGElement, scale: number): void {
  const px = 1 / scale;
  for (const c of g.querySelectorAll<SVGElement>(".mark-curve")) {
    c.setAttribute("stroke-width", String(MARK_PX.line * px));
    if (c.classList.contains("mark-dashed")) c.setAttribute("stroke-dasharray", MARK_PX.dash.map((d) => d * px).join(" "));
  }
  for (const c of g.querySelectorAll<SVGElement>(".mark-point")) c.setAttribute("r", String(MARK_PX.point * px));
  for (const t of g.querySelectorAll<SVGElement>(".mark-name")) {
    t.setAttribute("font-size", String(MARK_PX.font * px));
    t.setAttribute("x", String(Number(t.dataset.x) + MARK_PX.name * px));
    t.setAttribute("y", String(Number(t.dataset.y) - MARK_PX.name * px));
  }
}
