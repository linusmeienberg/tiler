/**
 * From the mosaic (mosaic.ts) to what the views need: the 3D view's
 * PatternSource, and pictures of the content (to store in the mosaic, or to
 * hand to the generation as a motif).
 */
import type { GroupLines } from "./bodies";
import { canonicalDomain, type OrbifoldDomain } from "./canonical";
import { cellSize, renderCell } from "./cell";
import { construct } from "./construction";
import { inventory } from "./inventory";
import type { Isometry, Point } from "./isometry";
import type { Mosaic, MosaicContent, MosaicGroup, Rect } from "./mosaic";
import type { PatternSource } from "./orbifold3d";

/** Pictures in the browser are canvases. */
export type Picture = HTMLCanvasElement;
export type AppMosaic = Mosaic<Picture>;

const WHITE = "#ffffff";
const MAX_PICTURE_SIDE = 2048;

/** What follows from a group alone (cached per group object). */
interface GroupData {
  group: MosaicGroup;
  elements: Isometry[];
  orbifold: OrbifoldDomain | null;
  domain: Point[];
  lines: GroupLines;
  t1: Point;
  t2: Point;
  symbol: string;
}
let groupCache: GroupData | null = null;

function groupData(g: MosaicGroup): GroupData | null {
  if (groupCache?.group === g) return groupCache;
  const { a1, a2 } = g.realization;
  const cell = Math.hypot(a1.x, a1.y) + Math.hypot(a2.x, a2.y);
  const c = construct(g.realization.generators, g.base, { radius: 6 * cell });
  const inv = inventory(c, g.base);
  if (!c.translations || !inv) return null;
  const r = canonicalDomain(c, inv, g.base, g.reference);
  const orbifold = "error" in r ? null : r.domain;
  const { t1, t2 } = c.translations;
  groupCache = {
    group: g,
    elements: c.elements.map((e) => e.g),
    orbifold,
    domain: orbifold?.polygon ?? c.domain,
    lines: { mirrors: inv.mirrors, glides: inv.glides, centers: inv.centers, t1, t2, reference: g.reference },
    t1,
    t2,
    symbol: inv.symbol,
  };
  return groupCache;
}

let sourceCache: { group: MosaicGroup; content: MosaicContent<Picture> | null; source: PatternSource } | null = null;

/** The 3D view's source for the mosaic; null while the mosaic has no group. */
export function sourceFor(m: AppMosaic): PatternSource | null {
  if (!m.group) return null;
  if (sourceCache?.group === m.group && sourceCache.content === m.content) return sourceCache.source;
  const d = groupData(m.group);
  if (!d) return null;
  const content = m.content;
  const paint = content ? (ctx: CanvasRenderingContext2D) => paintContent(ctx, content) : () => {};
  const source: PatternSource = {
    // Changes with group or content; the strokes are handled by the 3D view.
    key: `${keyOf(m.group)}:${keyOf(content)}`,
    label: m.group.label,
    symbol: d.symbol,
    t1: d.t1,
    t2: d.t2,
    orbifold: d.orbifold,
    lines: d.lines,
    base: m.group.base,
    groupKey: keyOf(m.group),
    copies: () => d.elements,
    render: (a, b, { origin, marks, strokes }) =>
      renderCell({
        a,
        b,
        origin,
        ...cellSize(a, b),
        domain: d.domain,
        copies: d.elements,
        paint,
        background: WHITE,
        marks: marks && d.orbifold ? { domain: d.orbifold, copies: d.elements, ...marks } : undefined,
        strokes: strokes?.length ? { list: strokes, copies: d.elements } : undefined,
      }),
  };
  sourceCache = { group: m.group, content, source };
  return source;
}

function paintContent(ctx: CanvasRenderingContext2D, c: MosaicContent<Picture>): void {
  ctx.drawImage(c.image, c.rect.x, c.rect.y, c.rect.w, c.rect.h);
}

/**
 * The region whose content the mosaic stores for a group: D and a whole lattice
 * cell around p (so that any copy of D and any domain around p finds content).
 */
export function contentRect(g: MosaicGroup): Rect | null {
  const d = groupData(g);
  if (!d) return null;
  const reach = Math.hypot(d.t1.x, d.t1.y) + Math.hypot(d.t2.x, d.t2.y);
  const pts = [...d.domain, { x: g.base.x - reach, y: g.base.y - reach }, { x: g.base.x + reach, y: g.base.y + reach }];
  const xs = pts.map((v) => v.x);
  const ys = pts.map((v) => v.y);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

/** Draw `paint` (pattern coordinates) into a picture of `rect`: content for the mosaic. */
export function pictureOf(paint: (ctx: CanvasRenderingContext2D) => void, rect: Rect): MosaicContent<Picture> {
  const k = Math.min(1, MAX_PICTURE_SIDE / Math.max(rect.w, rect.h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(rect.w * k));
  canvas.height = Math.max(1, Math.round(rect.h * k));
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(k, 0, 0, k, -rect.x * k, -rect.y * k);
  paint(ctx);
  return { image: canvas, rect };
}

/**
 * The mosaic's content including the painting, rebuilt from copies of D, as a
 * picture of its content region: for the generation as a motif.
 */
export function snapshot(m: AppMosaic): { canvas: HTMLCanvasElement; rect: Rect } | null {
  const source = sourceFor(m);
  const rect = m.group && contentRect(m.group);
  if (!source || !rect) return null;
  const canvas = source.render({ x: rect.w, y: 0 }, { x: 0, y: rect.h }, { origin: { x: rect.x, y: rect.y }, strokes: [...m.strokes] });
  return { canvas, rect };
}

// Object identities as short keys (for caches elsewhere).
const ids = new WeakMap<object, number>();
let nextId = 1;
function keyOf(o: object | null): string {
  if (!o) return "-";
  let id = ids.get(o);
  if (id === undefined) {
    id = nextId++;
    ids.set(o, id);
  }
  return String(id);
}

/**
 * The flat orbifold for the mosaic panel (L1, 6.4): the content of the
 * fundamental domain with its painting and marks, cut to its shape. Fits
 * `width` × `height` CSS pixels; null while the mosaic has no group.
 */
export function thumbnail(m: AppMosaic, width: number, height: number): HTMLCanvasElement | null {
  const source = sourceFor(m);
  const d = m.group && groupData(m.group);
  const D = d?.orbifold?.polygon;
  if (!source || !D) return null;
  const xs = D.map((v) => v.x);
  const ys = D.map((v) => v.y);
  const pad = 0.04 * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const rect = { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad };
  const raw = source.render({ x: rect.w, y: 0 }, { x: 0, y: rect.h }, {
    origin: { x: rect.x, y: rect.y },
    marks: { inset: true, centers: true },
    strokes: [...m.strokes],
  });
  const k = Math.min(width / rect.w, height / rect.h);
  const dpr = window.devicePixelRatio || 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(rect.w * k * dpr);
  canvas.height = Math.round(rect.h * k * dpr);
  canvas.style.width = `${Math.round(rect.w * k)}px`;
  canvas.style.height = `${Math.round(rect.h * k)}px`;
  const ctx = canvas.getContext("2d")!;
  const s = k * dpr;
  const path = () => {
    ctx.beginPath();
    D.forEach((v, i) => (i === 0 ? ctx.moveTo((v.x - rect.x) * s, (v.y - rect.y) * s) : ctx.lineTo((v.x - rect.x) * s, (v.y - rect.y) * s)));
    ctx.closePath();
  };
  ctx.save();
  path();
  ctx.clip();
  ctx.drawImage(raw, 0, 0, canvas.width, canvas.height);
  ctx.restore();
  path();
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 1;
  ctx.stroke();
  return canvas;
}
