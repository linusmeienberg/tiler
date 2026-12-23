/** Rendering of image, symmetry elements and the fitted orbifold onto the canvas. */
import type { OrbifoldDomain } from "../groups/domain";
import { drawMarks, type SketchMarks } from "../construct/overlay";
import { COLORS, drawOrbifold, glyph, haloStroke } from "../groups/marks";
import { drawAid, type AidElement, type AidMode } from "./aid";
import type { Point } from "../geometry/isometry";
import type { OverlayResult } from "./deviation";
import { labels, type RotationOrder, type Scene, type SceneElement } from "./scene";
import { toScreen, type View } from "../geometry/view";


export interface Preview {
  kind: "mirror" | "glide" | "translation";
  from: Point;
  to: Point;
}



export type ImageMode = "original" | "reconstruction" | "difference";

/** Snapping to the corners and edges of an SVG while an element is placed (image coordinates). */
export interface SnapShown {
  /** All corners there are to snap to (faint dots). */
  all?: Point[];
  /** The corners snapped to now (rings). */
  corners: Point[];
  /** The edge an axis is laid along. */
  edge: [Point, Point] | null;
  /** The element would be pinned. */
  pinned: boolean;
}

export interface DrawState {
  /** The orbifold placed into the image (fit.ts), or null. */
  orbifold: OrbifoldDomain | null;
  /** Drawn elements involved in a contradiction (marked red). */
  culprits: number[];
  /** The selected elements: they decide the orbifold (glow, large handles). */
  selected: Set<number>;
  /** What a click of the selection tool would pick (thin highlight), with a label at the pointer (screen coordinates). */
  hover: { id: number; text: string; at: Point } | null;
  /** The selection rectangle being drawn (screen coordinates), or null. */
  selectionRect: { a: Point; b: Point } | null;
  /** Element id → the orbifold feature assigned to it (shown as a tag). */
  tags: Map<number, string>;
  /** Replaces the plain image in the overlay check. */
  overlay: { mode: ImageMode; result: OverlayResult } | null;
  view: View;
  width: number; // CSS pixels
  height: number;
  dpr: number;
  image: HTMLImageElement | null;
  /** An SVG's own size, unrounded: the image is drawn so (not at its whole-pixel natural size); null: natural size. */
  imageSize: { w: number; h: number } | null;
  /** What is shown of the image: for a construction the image without its own elements (they are `marks`); null: the image. */
  picture: HTMLImageElement | null;
  /** The construction the image carries, drawn at a fixed size on the screen (image coordinates); null: none. */
  marks: SketchMarks | null;
  scene: Scene;
  preview: Preview | null;
  ghost: { center: Point; order: RotationOrder } | null;
  /** The element being placed and how its placement aid is shown (aid.ts), or null. */
  aid: { el: AidElement; mode: AidMode } | null;
  /** Snapping to the SVG, while a tool places an element; null: none. */
  snap: SnapShown | null;
  /** While a feature of the orbifold is dragged: the elements it cannot go to – they, and the picture, are greyed out. */
  dim?: Set<number> | null;
}

/** Reused between frames by the placement aid. */
let scratch: HTMLCanvasElement | null = null;

const KIND_ORDER = { mirror: 1, glide: 2, translation: 3, rotation: 4 };

export function draw(ctx: CanvasRenderingContext2D, st: DrawState): void {
  const { view, width, height, dpr } = st;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#e7e5e4";
  ctx.fillRect(0, 0, width, height);

  const drawAt = (img: HTMLImageElement): void => (st.imageSize ? ctx.drawImage(img, 0, 0, st.imageSize.w, st.imageSize.h) : ctx.drawImage(img, 0, 0));
  if (st.image) {
    ctx.save();
    ctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
    ctx.imageSmoothingQuality = "high";
    const overlay = st.overlay?.mode === "original" ? null : st.overlay;
    if (overlay) {
      // Faded original underneath, so uncovered parts stay recognizable.
      ctx.globalAlpha = overlay.mode === "difference" ? 0.35 : 0.25;
      drawAt(st.picture ?? st.image);
      ctx.globalAlpha = 1;
      const layer = overlay.mode === "reconstruction" ? overlay.result.reconstruction : overlay.result.difference;
      ctx.drawImage(layer, 0, 0, layer.width / overlay.result.scale, layer.height / overlay.result.scale);
    } else {
      drawAt(st.picture ?? st.image);
    }
    ctx.restore();
  }
  if (st.image && st.marks) drawMarks(ctx, st.marks, (p) => toScreen(view, p), view.scale, width, height);

  if (st.image && st.aid) {
    scratch ??= document.createElement("canvas");
    drawAid(ctx, scratch, { image: st.image, view, width, height, dpr, ...st.aid });
  }

  if (st.orbifold) drawOrbifold(ctx, (w) => toScreen(st.view, w), st.orbifold);
  // Only the candidates stand out: a veil over the picture, the others faint.
  if (st.dim) {
    ctx.fillStyle = "rgba(231, 229, 228, 0.72)";
    ctx.fillRect(0, 0, width, height);
  }

  const names = labels(st.scene);
  for (const el of st.scene.elements) if (st.culprits.includes(el.id)) markContradiction(ctx, st, el);
  const sorted = [...st.scene.elements].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
  for (const el of sorted) {
    const selected = st.selected.has(el.id);
    ctx.globalAlpha = st.dim?.has(el.id) ? 0.18 : 1;
    if (selected) selectionGlow(ctx, st, el);
    drawElement(ctx, st, el, COLORS[el.kind], names.get(el.id) ?? "", selected);
  }
  ctx.globalAlpha = 1;
  const hovered = st.hover && st.scene.elements.find((e) => e.id === st.hover!.id);
  if (hovered) selectionGlow(ctx, st, hovered, { color: COLORS.hover, alpha: 0.7, width: 3 });
  for (const el of st.scene.elements) {
    const tag = st.tags.get(el.id);
    if (tag) featureTag(ctx, toScreen(view, el.points[0]), tag);
  }

  if (st.snap) drawSnap(ctx, st, st.snap);
  ctx.globalAlpha = 0.6;
  if (st.preview) {
    const { kind, from, to } = st.preview;
    drawElement(ctx, st, { id: -1, kind, points: [from, to] }, COLORS[kind], "", false);
  }
  if (st.ghost) glyph(ctx, toScreen(view, st.ghost.center), st.ghost.order, COLORS.rotation);
  ctx.globalAlpha = 1;

  if (st.selectionRect) {
    const { a, b } = st.selectionRect;
    ctx.save();
    ctx.fillStyle = "rgba(245, 158, 11, 0.12)";
    ctx.strokeStyle = COLORS.selected;
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 3]);
    ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    ctx.strokeRect(Math.min(a.x, b.x) + 0.5, Math.min(a.y, b.y) + 0.5, Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    ctx.restore();
  }

  if (st.hover) pointerLabel(ctx, st.hover.at, st.hover.text);


}

function drawElement(
  ctx: CanvasRenderingContext2D,
  st: DrawState,
  el: SceneElement,
  color: string,
  name: string,
  selected: boolean,
): void {
  const s = el.points.map((p) => toScreen(st.view, p));
  switch (el.kind) {
    case "mirror":
      haloStroke(ctx, () => infiniteLine(ctx, s[0], s[1], st), color, 2.5);
      label(ctx, name, s[1], color);
      break;
    case "glide":
      haloStroke(ctx, () => infiniteLine(ctx, s[0], s[1], st), color, 2, [10, 6]);
      arrow(ctx, s[0], s[1], color, 2.5);
      label(ctx, name, s[1], color);
      break;
    case "translation":
      // A "wonder": an arrow from a point to an equivalent one.
      arrow(ctx, s[0], s[1], color, 2.5);
      label(ctx, name, s[1], color);
      break;
    case "rotation":
      glyph(ctx, s[0], el.order ?? 2, color);
      label(ctx, name, s[0], color);
      break;
  }
  // A pinned element has no handles (it cannot be dragged): a small dark square marks where it is fixed.
  if (el.pinned) for (const p of s) pin(ctx, p);
  else if (el.kind !== "rotation") for (const p of s) handle(ctx, p, color, selected);
}

/** The mark of a pinned point. */
function pin(ctx: CanvasRenderingContext2D, p: Point): void {
  ctx.save();
  ctx.fillStyle = "#1c1917";
  ctx.strokeStyle = "white";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.rect(p.x - 3.5, p.y - 3.5, 7, 7);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** The corners of the SVG as faint dots, those snapped to as rings, and the edge an axis lies along. */
function drawSnap(ctx: CanvasRenderingContext2D, st: DrawState, snap: SnapShown): void {
  const s = (p: Point): Point => toScreen(st.view, p);
  ctx.save();
  if (snap.all && snap.all.length <= 20000) {
    ctx.fillStyle = "rgba(28, 25, 23, 0.35)";
    for (const p of snap.all) {
      const q = s(p);
      if (q.x < -2 || q.y < -2 || q.x > st.width + 2 || q.y > st.height + 2) continue;
      ctx.fillRect(q.x - 1.5, q.y - 1.5, 3, 3);
    }
  }
  if (snap.edge) {
    const [a, b] = snap.edge.map(s);
    ctx.strokeStyle = "rgba(245, 158, 11, 0.6)";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 2.5;
  for (const p of snap.corners) {
    const q = s(p);
    ctx.beginPath();
    ctx.arc(q.x, q.y, 8, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

/** A soft amber band under a selected element. */
function selectionGlow(ctx: CanvasRenderingContext2D, st: DrawState, el: SceneElement, style = { color: "#f59e0b", alpha: 0.45, width: 9 }): void {
  const s = el.points.map((p) => toScreen(st.view, p));
  ctx.save();
  ctx.strokeStyle = style.color;
  ctx.globalAlpha = style.alpha;
  ctx.lineWidth = style.width;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (el.kind === "rotation") ctx.arc(s[0].x, s[0].y, 14, 0, 2 * Math.PI);
  else if (el.kind === "translation")
    for (const q of s.slice(1)) {
      ctx.moveTo(s[0].x, s[0].y);
      ctx.lineTo(q.x, q.y);
    }
  else infiniteLine(ctx, s[0], s[1], st);
  ctx.stroke();
  ctx.restore();
}

/** A small light label below-right of the pointer. */
function pointerLabel(ctx: CanvasRenderingContext2D, at: Point, text: string): void {
  ctx.save();
  ctx.font = "12px system-ui, sans-serif";
  const w = ctx.measureText(text).width + 10;
  const x = at.x + 14;
  const y = at.y + 16;
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.strokeStyle = COLORS.hover;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 18, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#1c1917";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + 5, y + 9.5);
  ctx.restore();
}

/** The label of the orbifold feature assigned to an element, in a dark pill below-left of it. */
function featureTag(ctx: CanvasRenderingContext2D, at: Point, text: string): void {
  ctx.save();
  ctx.font = "bold 12px system-ui, sans-serif";
  const w = ctx.measureText(text).width + 10;
  const x = at.x - 14 - w / 2;
  const y = at.y + 16;
  ctx.fillStyle = "#15803d";
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 9, w, 18, 9);
  ctx.fill();
  ctx.fillStyle = "white";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}

/** A wide translucent red band under a drawn element, plus an exclamation mark at its label. */
function markContradiction(ctx: CanvasRenderingContext2D, st: DrawState, el: SceneElement): void {
  const s = el.points.map((p) => toScreen(st.view, p));
  ctx.save();
  ctx.strokeStyle = COLORS.contradiction;
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 12;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (el.kind === "rotation") ctx.arc(s[0].x, s[0].y, 16, 0, 2 * Math.PI);
  else if (el.kind === "translation") for (const q of s.slice(1)) {
    ctx.moveTo(s[0].x, s[0].y);
    ctx.lineTo(q.x, q.y);
  }
  else infiniteLine(ctx, s[0], s[1], st);
  ctx.stroke();
  ctx.globalAlpha = 1;
  const at = el.kind === "rotation" ? { x: s[0].x - 16, y: s[0].y + 16 } : { x: s[s.length - 1].x + 14, y: s[s.length - 1].y + 14 };
  ctx.beginPath();
  ctx.arc(at.x, at.y, 8, 0, 2 * Math.PI);
  ctx.fillStyle = COLORS.contradiction;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "white";
  ctx.stroke();
  ctx.fillStyle = "white";
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("!", at.x, at.y + 0.5);
  ctx.restore();
}

// --- primitives (all in screen coordinates) -------------------------------------------


function infiniteLine(ctx: CanvasRenderingContext2D, a: Point, b: Point, st: DrawState): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return;
  const reach = 2 * (st.width + st.height);
  ctx.moveTo(a.x - (dx / len) * reach, a.y - (dy / len) * reach);
  ctx.lineTo(a.x + (dx / len) * reach, a.y + (dy / len) * reach);
}

function arrow(ctx: CanvasRenderingContext2D, a: Point, b: Point, color: string, width: number): void {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const head = 11;
  const wing = (sign: number) => ({
    x: b.x - head * Math.cos(angle + sign * 0.45),
    y: b.y - head * Math.sin(angle + sign * 0.45),
  });
  haloStroke(
    ctx,
    () => {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      const l = wing(1);
      const r = wing(-1);
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(r.x, r.y);
    },
    color,
    width,
  );
}


function handle(ctx: CanvasRenderingContext2D, p: Point, color: string, selected: boolean): void {
  ctx.beginPath();
  ctx.arc(p.x, p.y, selected ? 5.5 : 4, 0, 2 * Math.PI);
  ctx.fillStyle = "white";
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function label(ctx: CanvasRenderingContext2D, text: string, p: Point, color: string): void {
  if (!text) return;
  ctx.font = "600 13px system-ui, sans-serif";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "white";
  ctx.strokeText(text, p.x + 10, p.y - 10);
  ctx.fillStyle = color;
  ctx.fillText(text, p.x + 10, p.y - 10);
}
