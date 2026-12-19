/**
 * Parts of the analysis panel that need no app state: the chosen group's
 * orbifold drawn with its features as letter chips (A, B … corners; a, b …
 * edges), and finding the chip under the pointer.
 */
import type { Feature, Template } from "../analysis/fit";
import type { Point } from "../geometry/isometry";
import { COLORS, drawOrbifold } from "../groups/marks";

const TEMPLATE_W = 236;
const TEMPLATE_H = 160;

/** Where a feature's chip sits on the template canvas (CSS pixels). */
export interface TemplateHit {
  f: Feature;
  x: number;
  y: number;
}

/** The nearest chip within 16 px of (x, y), or null. */
export function templateHitAt(hits: readonly TemplateHit[], x: number, y: number): TemplateHit | null {
  let best: TemplateHit | null = null;
  for (const h of hits) if (Math.hypot(h.x - x, h.y - y) < 16 && (!best || Math.hypot(h.x - x, h.y - y) < Math.hypot(best.x - x, best.y - y))) best = h;
  return best;
}

/** An arrow from a to b (CSS pixels), with a halo so that it reads over the marks. */
function arrow(ctx: CanvasRenderingContext2D, a: Point, b: Point, color: string): void {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  const head = Math.min(9, l / 3);
  const tip = { x: b.x - u.x * head, y: b.y - u.y * head };
  ctx.save();
  ctx.lineCap = "round";
  for (const [style, width] of [["rgba(255,255,255,0.9)", 5], [color, 2]] as const) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(tip.x - u.y * head * 0.55, tip.y + u.x * head * 0.55);
  ctx.lineTo(tip.x + u.y * head * 0.55, tip.y - u.x * head * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Draw the template; `holder`: feature id → name of the element it is assigned to. */
export function drawTemplate(canvas: HTMLCanvasElement, t: Template, holder: Map<string, string>): TemplateHit[] {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = TEMPLATE_W * dpr;
  canvas.height = TEMPLATE_H * dpr;
  canvas.style.width = `${TEMPLATE_W}px`;
  canvas.style.height = `${TEMPLATE_H}px`;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, TEMPLATE_W, TEMPLATE_H);
  const P = t.domain.polygon;
  const xs = P.map((v) => v.x);
  const ys = P.map((v) => v.y);
  const pad = 30;
  const k = Math.min((TEMPLATE_W - 2 * pad) / (Math.max(...xs) - Math.min(...xs)), (TEMPLATE_H - 2 * pad) / (Math.max(...ys) - Math.min(...ys)));
  const ox = (TEMPLATE_W - k * (Math.max(...xs) + Math.min(...xs))) / 2;
  const oy = (TEMPLATE_H - k * (Math.max(...ys) + Math.min(...ys))) / 2;
  const S = (p: Point) => ({ x: ox + k * p.x, y: oy + k * p.y });
  ctx.fillStyle = "#fafaf9";
  ctx.beginPath();
  P.forEach((v, i) => (i ? ctx.lineTo(S(v).x, S(v).y) : ctx.moveTo(S(v).x, S(v).y)));
  ctx.closePath();
  ctx.fill();
  drawOrbifold(ctx, S, t.domain);
  const c = S({ x: xs.reduce((a, b) => a + b, 0) / xs.length, y: ys.reduce((a, b) => a + b, 0) / ys.length });
  const hits: TemplateHit[] = [];
  const chip = (f: Feature, at: Point, held: string | undefined) => {
    const text = held ? `${f.label} → ${held}` : f.label;
    ctx.font = "bold 12px system-ui, sans-serif";
    const w = ctx.measureText(text).width + 12;
    // Keep the whole chip on the canvas.
    at = { x: Math.min(Math.max(at.x, w / 2 + 2), TEMPLATE_W - w / 2 - 2), y: Math.min(Math.max(at.y, 11), TEMPLATE_H - 11) };
    ctx.fillStyle = held ? "#15803d" : "#292524";
    ctx.beginPath();
    ctx.roundRect(at.x - w / 2, at.y - 9, w, 18, 9);
    ctx.fill();
    ctx.fillStyle = "white";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, at.x, at.y + 0.5);
    hits.push({ f, x: at.x, y: at.y });
  };
  // Glide axes inside the orbifold (they need not be edges, e.g. 22x), dashed.
  for (const f of t.features.filter((x) => x.kind === "glide")) {
    const [a, b] = f.points.map(S);
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
    ctx.save();
    ctx.beginPath();
    P.forEach((v, i) => (i ? ctx.lineTo(S(v).x, S(v).y) : ctx.moveTo(S(v).x, S(v).y)));
    ctx.closePath();
    ctx.clip();
    ctx.strokeStyle = COLORS.glide;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(a.x - 400 * u.x, a.y - 400 * u.y);
    ctx.lineTo(a.x + 400 * u.x, a.y + 400 * u.y);
    ctx.stroke();
    ctx.restore();
  }
  const outside = (p: Point) => {
    const d = Math.hypot(p.x - c.x, p.y - c.y) || 1;
    return { x: p.x + ((p.x - c.x) / d) * 14, y: p.y + ((p.y - c.y) / d) * 14 };
  };
  const edgeMiddle = (k: number) => S({ x: (P[k].x + P[(k + 1) % P.length].x) / 2, y: (P[k].y + P[(k + 1) % P.length].y) / 2 });
  // Glides and translations are assigned by their vector, as they are drawn in the image:
  // an arrow (on the glide axis; across the patch between the glued edges), the letter at the arrow.
  const arrows = t.features.filter((f) => f.kind === "glide" || f.kind === "translation");
  for (const f of arrows) arrow(ctx, S(f.points[0]), S(f.points[1]), f.kind === "glide" ? COLORS.glide : COLORS.translation);
  for (const f of t.features) {
    // Centers just outside their vertex; mirrors at their edge; glides and translations at their arrow.
    if (f.kind === "center") chip(f, outside(S(f.points[0])), holder.get(f.id));
    else if (f.kind === "mirror") for (const k of f.edges ?? []) chip(f, outside(edgeMiddle(k)), holder.get(f.id));
    else {
      // Towards the head, so that arrows crossing in the middle (o) keep their letters apart.
      const [a, b] = f.points.map(S);
      chip(f, { x: a.x + 0.68 * (b.x - a.x), y: a.y + 0.68 * (b.y - a.y) }, holder.get(f.id));
    }
  }
  return hits;
}
