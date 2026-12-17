/** Rendering of image, lattice, symmetry elements and the construction onto the canvas. */
import type { OrbifoldDomain } from "./canonical";
import type { Construction } from "./construction";
import type { Inventory } from "./inventory";
import type { Point } from "./isometry";
import type { OverlayResult } from "./overlay";
import { labels, latticeBasis, type RotationOrder, type Scene, type SceneElement } from "./scene";
import { toScreen, toWorld, type View } from "./view";

export const COLORS = {
  lattice: "#7c3aed",
  rotation: "#dc2626",
  mirror: "#2563eb",
  glide: "#059669",
  selected: "#f59e0b",
  hover: "#db2777",
  /** Elements that follow from the drawn ones (L8): one neutral colour, no handles, no freedom. */
  derived: "#57534e",
  /** Marks at the elements of a contradiction (design doc 9). */
  contradiction: "#dc2626",
};

export interface Preview {
  kind: "lattice" | "mirror" | "glide";
  from: Point;
  to: Point;
}

/** Colors of the rotation-center orbit classes (inventory rows and canvas rings). */
export const CLASS_COLORS = ["#0891b2", "#c026d3", "#65a30d", "#ea580c", "#4f46e5", "#0d9488"];

/** What to show of the construction (orbit, Dirichlet domain and its copies). */
export interface CoverState {
  construction: Construction;
  /** The fundamental domain shown: the Voronoi cell of p or the canonical (orbifold) one. */
  domain: Point[];
  orbifold: OrbifoldDomain | null;
  base: Point;
  /** Show copies g(D) and orbit points g(p) with word length ≤ maxLength. */
  maxLength: number;
  showCopies: boolean;
  showOrbit: boolean;
  hovered: number | null; // element index
}

export type ImageMode = "original" | "reconstruction" | "difference";

export interface DrawState {
  cover: CoverState | null;
  /** All symmetry elements of the group, or null to hide them. */
  derived: Inventory | null;
  /** Drawn elements involved in a contradiction (marked red). */
  culprits: number[];
  /** Elements marked with the orbifold tool, and whether that tool is active (others fade). */
  marked: Set<number>;
  marking: boolean;
  /** Element id → the orbifold feature assigned to it (shown as a tag). */
  tags: Map<number, string>;
  /** Replaces the plain image in the overlay check. */
  overlay: { mode: ImageMode; result: OverlayResult } | null;
  view: View;
  width: number; // CSS pixels
  height: number;
  dpr: number;
  image: HTMLImageElement | null;
  scene: Scene;
  selectedId: number | null;
  preview: Preview | null;
  ghost: { center: Point; order: RotationOrder } | null;
  snapIndicator: Point | null;
}

const KIND_ORDER = { lattice: 0, mirror: 1, glide: 2, rotation: 3 };

export function draw(ctx: CanvasRenderingContext2D, st: DrawState): void {
  const { view, width, height, dpr } = st;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#e7e5e4";
  ctx.fillRect(0, 0, width, height);

  if (st.image) {
    ctx.save();
    ctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
    ctx.imageSmoothingQuality = "high";
    const overlay = st.overlay?.mode === "original" ? null : st.overlay;
    if (overlay) {
      // Faded original underneath, so uncovered parts stay recognizable.
      ctx.globalAlpha = overlay.mode === "difference" ? 0.35 : 0.25;
      ctx.drawImage(st.image, 0, 0);
      ctx.globalAlpha = 1;
      const layer = overlay.mode === "reconstruction" ? overlay.result.reconstruction : overlay.result.difference;
      ctx.drawImage(layer, 0, 0, layer.width / overlay.result.scale, layer.height / overlay.result.scale);
    } else {
      ctx.drawImage(st.image, 0, 0);
    }
    ctx.restore();
  }

  if (st.cover) drawCover(ctx, st, st.cover);
  if (st.derived) drawDerived(ctx, st, st.derived);

  const names = labels(st.scene);
  for (const el of st.scene.elements) if (st.culprits.includes(el.id)) markContradiction(ctx, st, el);
  const sorted = [...st.scene.elements].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
  for (const el of sorted) {
    const selected = el.id === st.selectedId;
    const marked = st.marked.has(el.id);
    ctx.globalAlpha = st.marking && !marked ? 0.4 : 1;
    if (marked) markedGlow(ctx, st, el);
    drawElement(ctx, st, el, selected ? COLORS.selected : COLORS[el.kind], names.get(el.id) ?? "", selected);
  }
  ctx.globalAlpha = 1;
  for (const el of st.scene.elements) {
    const tag = st.tags.get(el.id);
    if (tag) featureTag(ctx, toScreen(view, el.points[0]), tag);
  }

  ctx.globalAlpha = 0.6;
  if (st.preview) {
    const { kind, from, to } = st.preview;
    const points = kind === "lattice" ? latticePreviewPoints(st.scene, from, to) : [from, to];
    drawElement(ctx, st, { id: -1, kind, points }, COLORS[kind], "", false);
  }
  if (st.ghost) glyph(ctx, toScreen(view, st.ghost.center), st.ghost.order, COLORS.rotation);
  ctx.globalAlpha = 1;

  if (st.snapIndicator) {
    const s = toScreen(view, st.snapIndicator);
    ctx.beginPath();
    ctx.arc(s.x, s.y, 7, 0, 2 * Math.PI);
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

}

// Viridis-like sequential ramp: word length 0 (dark) → max (light).
const RAMP = ["#440154", "#3b528b", "#21918c", "#5ec962", "#fde725"];

export function lengthColor(length: number, maxLength: number): string {
  const t = maxLength > 0 ? Math.min(length / maxLength, 1) : 0;
  const x = t * (RAMP.length - 1);
  const i = Math.min(Math.floor(x), RAMP.length - 2);
  const mix = (a: string, b: string, f: number) => {
    const ca = [1, 3, 5].map((k) => parseInt(a.slice(k, k + 2), 16));
    const cb = [1, 3, 5].map((k) => parseInt(b.slice(k, k + 2), 16));
    return `rgb(${ca.map((v, j) => Math.round(v + (cb[j] - v) * f)).join(",")})`;
  };
  return mix(RAMP[i], RAMP[i + 1], x - i);
}

function drawCover(ctx: CanvasRenderingContext2D, st: DrawState, cover: CoverState): void {
  const { construction: c, maxLength } = cover;
  const { view, width, height } = st;
  const domain = cover.domain;
  const domainReach = Math.max(...domain.map((v) => Math.hypot(v.x - cover.base.x, v.y - cover.base.y))) * view.scale;
  const visible = (s: Point) =>
    s.x > -domainReach && s.x < width + domainReach && s.y > -domainReach && s.y < height + domainReach;
  const polygon = (i: number) => {
    const g = c.elements[i].g;
    ctx.beginPath();
    domain.forEach((v, k) => {
      const w = g.a * v.x + g.b * v.y + g.tx;
      const z = g.c * v.x + g.d * v.y + g.ty;
      const s = toScreen(view, { x: w, y: z });
      if (k === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.closePath();
  };

  if (cover.showCopies) {
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    c.elements.forEach((e, i) => {
      if (e.length > maxLength || !visible(toScreen(view, c.orbit[i]))) return;
      polygon(i);
      ctx.globalAlpha = 0.38;
      ctx.fillStyle = lengthColor(e.length, c.maxLength);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.stroke();
    });
    ctx.restore();
  }

  // The copy under the cursor, and the domain itself.
  if (cover.hovered !== null && cover.hovered > 0 && c.elements[cover.hovered].length <= maxLength) {
    haloStroke(ctx, () => polygon(cover.hovered!), COLORS.hover, 2.5);
  }
  if (cover.orbifold) drawOrbifold(ctx, (w) => toScreen(view, w), cover.orbifold);
  else haloStroke(ctx, () => polygon(0), "#111", 2.5);

  if (cover.showOrbit) {
    ctx.save();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "white";
    ctx.fillStyle = "#111";
    c.elements.forEach((e, i) => {
      if (i === 0 || e.length > maxLength) return;
      const s = toScreen(view, c.orbit[i]);
      if (!visible(s)) return;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
    });
    ctx.restore();
  }
}

/** While drawing a₂, show the whole lattice-to-be. */
function latticePreviewPoints(scene: Scene, from: Point, to: Point): Point[] {
  const lat = scene.elements.find((e) => e.kind === "lattice");
  if (lat && lat.points.length === 2) {
    const o = lat.points[0];
    return [o, lat.points[1], { x: o.x + to.x - from.x, y: o.y + to.y - from.y }];
  }
  return [from, to];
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
    case "lattice":
      drawLattice(ctx, st, el, color);
      if (s[1]) {
        arrow(ctx, s[0], s[1], color, 2.5);
        label(ctx, "t₁", s[1], color);
      }
      if (s[2]) {
        arrow(ctx, s[0], s[2], color, 2.5);
        label(ctx, "t₂", s[2], color);
      }
      break;
    case "mirror":
      haloStroke(ctx, () => infiniteLine(ctx, s[0], s[1], st), color, 2.5);
      label(ctx, name, s[1], color);
      break;
    case "glide":
      haloStroke(ctx, () => infiniteLine(ctx, s[0], s[1], st), color, 2, [10, 6]);
      arrow(ctx, s[0], s[1], color, 2.5);
      label(ctx, name, s[1], color);
      break;
    case "rotation":
      glyph(ctx, s[0], el.order ?? 2, color);
      label(ctx, name, s[0], color);
      break;
  }
  if (el.kind !== "rotation") for (const p of s) handle(ctx, p, color, selected);
}

function drawLattice(ctx: CanvasRenderingContext2D, st: DrawState, el: SceneElement, color: string): void {
  const basis = latticeBasis({ elements: [el], nextId: 0 });
  if (!basis) return;
  const { origin, a1, a2 } = basis;
  const det = a1.x * a2.y - a1.y * a2.x;
  const coords = (w: Point) => {
    const r = { x: w.x - origin.x, y: w.y - origin.y };
    return { u: (r.x * a2.y - r.y * a2.x) / det, v: (a1.x * r.y - a1.y * r.x) / det };
  };
  const corners = [
    { x: 0, y: 0 },
    { x: st.width, y: 0 },
    { x: 0, y: st.height },
    { x: st.width, y: st.height },
  ].map((c) => coords(toWorld(st.view, c)));
  const umin = Math.floor(Math.min(...corners.map((c) => c.u)));
  const umax = Math.ceil(Math.max(...corners.map((c) => c.u)));
  const vmin = Math.floor(Math.min(...corners.map((c) => c.v)));
  const vmax = Math.ceil(Math.max(...corners.map((c) => c.v)));
  if (umax - umin + vmax - vmin > 400) return; // too dense to be useful

  const at = (u: number, v: number) =>
    toScreen(st.view, { x: origin.x + u * a1.x + v * a2.x, y: origin.y + u * a1.y + v * a2.y });
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha *= 0.4;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let u = umin; u <= umax; u++) {
    const a = at(u, vmin);
    const b = at(u, vmax);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  for (let v = vmin; v <= vmax; v++) {
    const a = at(umin, v);
    const b = at(umax, v);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();
  ctx.restore();
}

/** All mirrors, glide axes and rotation centers of the generated group (thin, under the drawn ones). */
function drawDerived(ctx: CanvasRenderingContext2D, st: DrawState, inv: Inventory): void {
  const { view } = st;
  const line = (a: Point, u: Point) => {
    const s = toScreen(view, a);
    infiniteLine(ctx, s, { x: s.x + u.x, y: s.y + u.y }, st);
  };
  ctx.save();
  ctx.globalAlpha = 0.85;
  for (const g of inv.glides) haloStroke(ctx, () => line(g.a, g.u), COLORS.derived, 1.2, [6, 5]);
  for (const m of inv.mirrors) haloStroke(ctx, () => line(m.a, m.u), COLORS.derived, 1.4);
  ctx.restore();

  const pad = 20;
  for (const z of inv.centers) {
    const s = toScreen(view, z.point);
    if (s.x < -pad || s.y < -pad || s.x > st.width + pad || s.y > st.height + pad) continue;
    const color = CLASS_COLORS[z.classIndex % CLASS_COLORS.length];
    ctx.beginPath();
    ctx.arc(s.x, s.y, 12, 0, 2 * Math.PI);
    ctx.lineWidth = 5;
    ctx.strokeStyle = "white";
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = color;
    ctx.stroke();
    // The ring's colour is the orbit class (as in the inventory); the glyph is derived.
    glyph(ctx, s, z.order as RotationOrder, COLORS.derived, 0.7);
  }
}

/** A soft amber band under an element marked for the orbifold. */
function markedGlow(ctx: CanvasRenderingContext2D, st: DrawState, el: SceneElement): void {
  const s = el.points.map((p) => toScreen(st.view, p));
  ctx.save();
  ctx.strokeStyle = "#f59e0b";
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (el.kind === "rotation") ctx.arc(s[0].x, s[0].y, 14, 0, 2 * Math.PI);
  else if (el.kind === "lattice")
    for (const q of s.slice(1)) {
      ctx.moveTo(s[0].x, s[0].y);
      ctx.lineTo(q.x, q.y);
    }
  else infiniteLine(ctx, s[0], s[1], st);
  ctx.stroke();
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
  else if (el.kind === "lattice") for (const q of s.slice(1)) {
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

export function haloStroke(
  ctx: CanvasRenderingContext2D,
  path: () => void,
  color: string,
  width: number,
  dash: number[] = [],
  halo = 3,
): void {
  ctx.save();
  ctx.setLineDash(dash);
  ctx.lineCap = "round";
  ctx.beginPath();
  path();
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = width + halo;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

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

/** Standard crystallographic symbols: lens (2), triangle (3), square (4), hexagon (6). */
function glyph(ctx: CanvasRenderingContext2D, c: Point, order: RotationOrder, color: string, size = 1): void {
  ctx.beginPath();
  if (order === 2) {
    ctx.ellipse(c.x, c.y, 5 * size, 9 * size, 0, 0, 2 * Math.PI);
  } else {
    const radius = { 3: 10, 4: 9, 6: 9 }[order] * size;
    const offset = order === 4 ? Math.PI / 4 : -Math.PI / 2;
    for (let k = 0; k < order; k++) {
      const angle = offset + (2 * Math.PI * k) / order;
      const x = c.x + radius * Math.cos(angle);
      const y = c.y + radius * Math.sin(angle);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = "white";
  ctx.lineWidth = 2;
  ctx.stroke();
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

// --- canonical (orbifold) domain -----------------------------------------------------

export const GLUE_COLORS = { rotation: "#111", translation: COLORS.lattice, glide: COLORS.glide };

/**
 * The orbifold drawn into the pattern: mirror edges thick blue; glued edges
 * colored by how they are glued, with matching tick marks (1, 2, 3 … ticks per
 * pair) and an arrow showing which way round they are glued; cone points and
 * mirror corners in the color of their class.
 */
export function drawOrbifold(
  ctx: CanvasRenderingContext2D,
  toScreenFn: (w: Point) => Point,
  d: OrbifoldDomain,
  /** Size of all marks (1 = screen pixels; larger for textures). */
  scale = 1,
  /** Draw everything just inside the polygon (for 3D bodies whose edges are the body's edges). */
  inset = false,
  /** Draw the symbols of cone points and mirror corners. */
  centers = true,
): void {
  const raw = d.polygon.map(toScreenFn);
  const n = raw.length;
  const k = scale;
  const cx = raw.reduce((s, p) => s + p.x, 0) / n;
  const cy = raw.reduce((s, p) => s + p.y, 0) / n;
  const pts = raw;
  const stroke = (path: () => void, color: string, width: number, dash: number[] = []) =>
    haloStroke(ctx, path, color, width * k, dash.map((x) => x * k), 3 * k);
  d.edges.forEach((e, i) => {
    let a = pts[i];
    let b = pts[(i + 1) % n];
    if (inset) {
      // Move the edge inwards by its half width, so it is fully on the body.
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      let nx = -(b.y - a.y) / l;
      let ny = (b.x - a.x) / l;
      if (nx * (cx - (a.x + b.x) / 2) + ny * (cy - (a.y + b.y) / 2) < 0) [nx, ny] = [-nx, -ny];
      const off = (e.kind === "mirror" ? 3.5 : 2.5) * k;
      a = { x: a.x + nx * off, y: a.y + ny * off };
      b = { x: b.x + nx * off, y: b.y + ny * off };
    }
    const segment = () => {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    };
    if (e.kind === "mirror") {
      stroke(segment, COLORS.mirror, 4);
      return;
    }
    if (e.kind === "open") {
      stroke(segment, "#dc2626", 2, [4, 4]);
      return;
    }
    const color = GLUE_COLORS[e.via ?? "rotation"];
    stroke(segment, color, 2, e.via === "glide" ? [7, 4] : []);
    // Marks at the midpoint: an arrow along the gluing direction, then the ticks.
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 24 * k) return;
    const dir = e.forward ? { x: (b.x - a.x) / len, y: (b.y - a.y) / len } : { x: (a.x - b.x) / len, y: (a.y - b.y) / len };
    const perp = { x: -dir.y, y: dir.x };
    let m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (inset) {
      // Arrow and ticks fully inside as well.
      const toC = Math.sign(perp.x * (cx - m.x) + perp.y * (cy - m.y)) || 1;
      m = { x: m.x + perp.x * toC * 6 * k, y: m.y + perp.y * toC * 6 * k };
    }
    const ticks = Math.min((e.pair ?? 0) + 1, 4);
    stroke(
      () => {
        const tip = { x: m.x + dir.x * 6 * k, y: m.y + dir.y * 6 * k };
        ctx.moveTo(tip.x - (dir.x * 7 - perp.x * 6) * k, tip.y - (dir.y * 7 - perp.y * 6) * k);
        ctx.lineTo(tip.x, tip.y);
        ctx.lineTo(tip.x - (dir.x * 7 + perp.x * 6) * k, tip.y - (dir.y * 7 + perp.y * 6) * k);
        for (let t = 0; t < ticks; t++) {
          const c = { x: m.x - dir.x * (6 + 5 * t) * k, y: m.y - dir.y * (6 + 5 * t) * k };
          ctx.moveTo(c.x + perp.x * 6 * k, c.y + perp.y * 6 * k);
          ctx.lineTo(c.x - perp.x * 6 * k, c.y - perp.y * 6 * k);
        }
      },
      color,
      2,
    );
  });
  for (const v of centers ? d.singular : []) {
    let s = toScreenFn(v.point);
    if (inset) {
      // Into the corner, so that the whole symbol lies on the body.
      const l = Math.hypot(cx - s.x, cy - s.y) || 1;
      const t = Math.min(16 * k, 0.4 * l);
      s = { x: s.x + ((cx - s.x) / l) * t, y: s.y + ((cy - s.y) / l) * t };
    }
    const color = CLASS_COLORS[v.classIndex % CLASS_COLORS.length];
    ctx.beginPath();
    ctx.arc(s.x, s.y, 11 * k, 0, 2 * Math.PI);
    ctx.fillStyle = "white";
    ctx.fill();
    ctx.lineWidth = 3 * k;
    ctx.strokeStyle = color;
    ctx.stroke();
    glyph(ctx, s, v.order as RotationOrder, color, 0.65 * k);
  }
}
