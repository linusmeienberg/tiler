/**
 * From the mosaic (mosaic.ts) to what the views need: the 3D view's
 * PatternSource, and pictures of the content (to store in the mosaic, or to
 * hand to the generation as a motif).
 */
import type { GroupLines, OrbifoldDomain } from "../groups/domain";
import { cellSize, renderCell } from "./cell";
import { domainOf } from "../groups/domain";
import { boundingBox, grow, norm } from "../geometry/polygon";
import { copies, elementsIn, sizeOf, translations, type Patch } from "../groups/patch";
import type { Isometry, Point } from "../geometry/isometry";
import { labelOf, rectangularPeriod, type Mosaic, type MosaicContent, type MosaicGroup, type Rect } from "./mosaic";
import type { Stroke } from "./cell";

/** Pictures in the browser are canvases. */
export type Picture = HTMLCanvasElement;
export type AppMosaic = Mosaic<Picture>;

/** A periodic pattern: renders the parallelogram origin + [0,1)·a + [0,1)·b (default: a cell around p). */
export interface PatternSource {
  key: string; // changes when the content changes
  label: string;
  symbol: string; // Conway symbol
  t1: Point;
  t2: Point;
  /** The orbifold patch as drawn, for the orbifold body (null if not available). */
  orbifold: OrbifoldDomain | null;
  /** Mirrors, glide axes, centers and the reference point – for *x, xx, 22x. */
  lines: GroupLines | null;
  /** p: the torus cell is centered on it. */
  base: Point;
  /** Changes exactly when the symmetry group changes (then the painting is cleared). */
  groupKey: string;
  /** Group elements near the pattern region (for replicating strokes). */
  copies(): Isometry[];
  render(a: Point, b: Point, options: RenderOptions): HTMLCanvasElement;
}

export interface RenderOptions {
  origin: Point;
  /** Orbifold edge roles and gluing marks (and, if `centers`, the center symbols). */
  marks?: MarkOptions | null;
  strokes?: Stroke[];
  /** Pixel size of the result (default: at most 1024 on the longer side). */
  size?: { width: number; height: number };
}

export interface MarkOptions {
  /** Just inside the edges (bodies made from D itself). */
  inset: boolean;
  /** Symbols for cone points and mirror corners (on bodies the coloured balls show them instead). */
  centers: boolean;
}

const WHITE = "#ffffff";
export const MAX_PICTURE_SIDE = 2048;

/** What follows from a group alone (cached per group object). */
interface GroupData {
  group: MosaicGroup;
  /** Copies g(patch) a few cells around the patch: enough for every cell, tile and texture drawn. */
  elements: Isometry[];
  orbifold: OrbifoldDomain;
  domain: Point[];
  lines: GroupLines;
  /** The group's translations, derived from the patch (torus, tile). */
  t1: Point;
  t2: Point;
  symbol: string;
}
let groupCache: GroupData | null = null;

function groupData(g: MosaicGroup): GroupData {
  if (groupCache?.group === g) return groupCache;
  const p = g.patch;
  const { t1, t2 } = translations(p);
  const cell = norm(t1) + norm(t2);
  const around = (k: number) => grow(boundingBox(p.polygon), k * cell);
  const lines = elementsIn(p, around(3));
  groupCache = {
    group: g,
    elements: copies(p, around(6), 100_000) ?? [],
    orbifold: domainOf(p),
    domain: p.polygon,
    // The patch is in normal form: its centre, the origin, decides where bodies are cut.
    lines: { mirrors: lines.mirrors, glides: lines.glides, centers: lines.centers, t1, t2, reference: { x: 0, y: 0 } },
    t1,
    t2,
    symbol: p.conway,
  };
  return groupCache;
}

let sourceCache: { group: MosaicGroup; content: MosaicContent<Picture> | null; source: PatternSource } | null = null;

/** The 3D view's source for the mosaic; null while the mosaic has no group. */
export function sourceFor(m: AppMosaic): PatternSource | null {
  if (!m.group) return null;
  if (sourceCache?.group === m.group && sourceCache.content === m.content) return sourceCache.source;
  const d = groupData(m.group);
  const content = m.content;
  const paint = content ? (ctx: CanvasRenderingContext2D) => paintContent(ctx, content) : () => {};
  const source: PatternSource = {
    // Changes with group or content; the strokes are handled by the 3D view.
    key: `${keyOf(m.group)}:${keyOf(content)}`,
    label: labelOf(m.group),
    symbol: d.symbol,
    t1: d.t1,
    t2: d.t2,
    orbifold: d.orbifold,
    lines: d.lines,
    base: { x: 0, y: 0 },
    groupKey: keyOf(m.group),
    copies: () => d.elements,
    render: (a, b, { origin, marks, strokes, size }) =>
      renderCell({
        a,
        b,
        origin,
        ...(size ?? cellSize(a, b)),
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
 * The region whose content the mosaic stores for a patch: the patch and a small
 * margin (copies are clipped to the patch, grown a little against seams).
 */
export function contentRectOf(p: Patch): Rect {
  const b = grow(boundingBox(p.polygon), 0.02 * sizeOf(p) + 2);
  return { x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 };
}

export function contentRect(g: MosaicGroup): Rect {
  return contentRectOf(g.patch);
}

/** Draw `paint` (pattern coordinates) into a picture of `rect` at `density` pixels per unit: content for the mosaic. */
export function pictureOf(paint: (ctx: CanvasRenderingContext2D) => void, rect: Rect, density = 1): MosaicContent<Picture> {
  const k = Math.min(density, MAX_PICTURE_SIDE / Math.max(rect.w, rect.h));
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
/** The mosaic's orbifold, the one the panel, the 3D view and the generation all show. */
export function orbifoldOf(m: AppMosaic): OrbifoldDomain | null {
  return m.group ? groupData(m.group).orbifold : null;
}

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

/**
 * The mosaic as a picture for saving (design doc O5): one rectangular period
 * of the pattern where it has one (a seamless tile), otherwise the
 * content region. Painting baked in, no marks. Resolution: that of the
 * content, at least 2 pixels per unit, at most MAX_PICTURE_SIDE.
 */
export function tileOf(m: AppMosaic): { canvas: HTMLCanvasElement; rect: Rect; seamless: boolean } | null {
  const source = sourceFor(m);
  const g = m.group;
  const region = g && contentRect(g);
  if (!source || !g || !region) return null;
  const { t1, t2 } = groupData(g);
  const period = rectangularPeriod(t1, t2);
  // A tile starts at the origin (the patch's centre): then the file name alone says where it lies (fallback when the data is lost).
  const rect = period ? { x: 0, y: 0, w: period.w, h: period.h } : region;
  const density = m.content ? m.content.image.width / m.content.rect.w : 0;
  const k = Math.min(Math.max(density, 4), MAX_PICTURE_SIDE / Math.max(rect.w, rect.h));
  const size = { width: Math.max(1, Math.round(rect.w * k)), height: Math.max(1, Math.round(rect.h * k)) };
  const canvas = source.render({ x: rect.w, y: 0 }, { x: 0, y: rect.h }, { origin: { x: rect.x, y: rect.y }, strokes: [...m.strokes], size });
  return { canvas, rect, seamless: period !== null };
}

/** Content for a group from a saved picture of `rect` (repeated side by side if it is a seamless tile). */
export function contentFromPicture(g: MosaicGroup, picture: Picture, rect: Rect, seamless: boolean): MosaicContent<Picture> | null {
  const region = contentRect(g);
  if (!region) return null;
  return pictureOf((ctx) => {
    if (!seamless) {
      ctx.drawImage(picture, rect.x, rect.y, rect.w, rect.h);
      return;
    }
    const overlapX = rect.w / picture.width;
    const overlapY = rect.h / picture.height;
    const i0 = Math.floor((region.x - rect.x) / rect.w);
    const i1 = Math.ceil((region.x + region.w - rect.x) / rect.w);
    const j0 = Math.floor((region.y - rect.y) / rect.h);
    const j1 = Math.ceil((region.y + region.h - rect.y) / rect.h);
    for (let i = i0; i < i1; i++) {
      // One picture pixel of overlap against hairline seams between the tiles.
      for (let j = j0; j < j1; j++) ctx.drawImage(picture, rect.x + i * rect.w, rect.y + j * rect.h, rect.w + overlapX, rect.h + overlapY);
    }
  }, region, picture.width / rect.w);
}
