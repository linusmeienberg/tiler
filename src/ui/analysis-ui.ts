/**
 * Parts of the analysis that need no app state: the chosen group's orbifold
 * drawn into the picture with its features as letter chips (A, B … corners;
 * a, b … edges), and finding the chip under the pointer.
 */
import type { Feature, Template } from "../analysis/fit";
import type { Point } from "../geometry/isometry";
import { COLORS, drawOrbifold } from "../groups/marks";

/** Where a feature's chip sits on the screen (CSS pixels of the stage). */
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

/**
 * Draw the template in the picture: its patch faint, its marks, and its features as letter chips (A, B … corners; a, b …
 * edges; at their arrows for glides and translations). `S`: template coordinates → screen (CSS pixels). `holder`: feature
 * id → name of the element it is assigned to. `carried`: a feature being dragged – its chip at `at` instead. The chips'
 * places on the screen, for picking them up.
 */
export function drawTemplateIn(
  ctx: CanvasRenderingContext2D,
  t: Template,
  S: (p: Point) => Point,
  holder: Map<string, string>,
  carried: { f: Feature; at: Point } | null,
): TemplateHit[] {
  const P = t.domain.polygon;
  ctx.save();
  ctx.fillStyle = "rgba(250, 250, 249, 0.55)";
  ctx.beginPath();
  P.forEach((v, i) => (i ? ctx.lineTo(S(v).x, S(v).y) : ctx.moveTo(S(v).x, S(v).y)));
  ctx.closePath();
  ctx.fill();
  drawOrbifold(ctx, S, t.domain);
  const centroid = S({ x: P.reduce((a, v) => a + v.x, 0) / P.length, y: P.reduce((a, v) => a + v.y, 0) / P.length });
  const hits: TemplateHit[] = [];
  const chip = (f: Feature, at: Point, held: string | undefined, lifted = false) => {
    const text = held ? `${f.label} → ${held}` : f.label;
    ctx.font = "bold 13px system-ui, sans-serif";
    const w = ctx.measureText(text).width + 14;
    ctx.fillStyle = lifted ? "#f59e0b" : held ? "#15803d" : "#292524";
    ctx.beginPath();
    ctx.roundRect(at.x - w / 2, at.y - 10, w, 20, 10);
    ctx.fill();
    ctx.fillStyle = "white";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, at.x, at.y + 0.5);
    if (!lifted) hits.push({ f, x: at.x, y: at.y });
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
    ctx.moveTo(a.x - 4000 * u.x, a.y - 4000 * u.y);
    ctx.lineTo(a.x + 4000 * u.x, a.y + 4000 * u.y);
    ctx.stroke();
    ctx.restore();
  }
  const outside = (p: Point) => {
    const d = Math.hypot(p.x - centroid.x, p.y - centroid.y) || 1;
    return { x: p.x + ((p.x - centroid.x) / d) * 16, y: p.y + ((p.y - centroid.y) / d) * 16 };
  };
  const edgeMiddle = (k: number) => S({ x: (P[k].x + P[(k + 1) % P.length].x) / 2, y: (P[k].y + P[(k + 1) % P.length].y) / 2 });
  for (const f of t.features.filter((f) => f.kind === "glide" || f.kind === "translation")) arrow(ctx, S(f.points[0]), S(f.points[1]), f.kind === "glide" ? COLORS.glide : COLORS.translation);
  for (const f of t.features) {
    if (carried?.f.id === f.id) continue;
    if (f.kind === "center") chip(f, outside(S(f.points[0])), holder.get(f.id));
    else if (f.kind === "mirror") for (const k of f.edges ?? []) chip(f, outside(edgeMiddle(k)), holder.get(f.id));
    else {
      const [a, b] = f.points.map(S);
      chip(f, { x: a.x + 0.68 * (b.x - a.x), y: a.y + 0.68 * (b.y - a.y) }, holder.get(f.id));
    }
  }
  if (carried) chip(carried.f, carried.at, undefined, true);
  ctx.restore();
  return hits;
}
