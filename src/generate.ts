/**
 * Generation mode: pure output (design doc L6). It shows the mosaic – its group
 * and the (painted) content of the fundamental domain – tiling the plane, and
 * exports the visible part. The only settings are those of the export.
 *
 * main.ts owns the canvas, view and the mosaic and hands it over with show().
 */
import type { OrbifoldDomain } from "./canonical";
import { drawOrbifold, haloStroke } from "./draw";
import type { Realization } from "./groups";
import { apply, type Point } from "./isometry";
import { buildTiling, toFractional, visibleCopies, type Tiling } from "./tiling";
import { toScreen, toWorld, type View } from "./view";

const STORAGE_KEY = "tiler.export";

interface ExportSettings {
  /** Output pixels per screen pixel. */
  resolution: number;
  /** Show the outline of the fundamental domain on screen (never exported). */
  showDomain: boolean;
}

const DEFAULTS: ExportSettings = { resolution: 2, showDomain: true };
let settings: ExportSettings = load();

/** What is shown: the mosaic's tiling and its content as a picture of `rect` (pattern coordinates). */
let shown: { tiling: Tiling; label: string; symbol: string; canvas: HTMLCanvasElement; rect: { x: number; y: number; w: number; h: number } } | null = null;

function load(): ExportSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<ExportSettings>) };
  } catch {
    /* ignore */
  }
  return { ...DEFAULTS };
}

function save(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}

/**
 * Show a mosaic: its group (realization, base) and its content including the
 * painting, as a picture of the region `rect`. null: the mosaic is empty.
 */
export function show(
  m: {
    realization: Realization;
    label: string;
    symbol: string;
    base: Point;
    /** The mosaic's orbifold (as in the mosaic panel); without it the canonical one is built. */
    orbifold: OrbifoldDomain | null;
    canvas: HTMLCanvasElement;
    rect: { x: number; y: number; w: number; h: number };
  } | null,
): void {
  if (!m) {
    shown = null;
    return;
  }
  // With the mosaic's own orbifold there is nothing to construct: its copies are the tiling.
  let tiling = buildTiling(m.realization, toFractional(m.realization, m.base), m.orbifold ? "voronoi" : "orbifold");
  if (tiling && m.orbifold) {
    // The same fundamental domain as the mosaic panel and the 3D view: its copies tile the plane.
    const domain = m.orbifold.polygon;
    const centroid = { x: domain.reduce((s, v) => s + v.x, 0) / domain.length, y: domain.reduce((s, v) => s + v.y, 0) / domain.length };
    const reach = Math.max(...domain.map((v) => Math.hypot(v.x - centroid.x, v.y - centroid.y)));
    tiling = { ...tiling, domain, orbifold: m.orbifold, orbifoldError: null, centroid, reach };
  }
  shown = tiling ? { tiling, label: m.label, symbol: m.symbol, canvas: m.canvas, rect: m.rect } : null;
}

export function hasContent(): boolean {
  return shown !== null;
}

// --- view --------------------------------------------------------------------------

/** About two lattice cells around D. */
export function fitView(width: number, height: number): View {
  const t = shown?.tiling;
  if (!t) return { scale: 1, ox: width / 2, oy: height / 2 };
  const { a1, a2 } = t.realization;
  const extent = 2.2 * (Math.hypot(a1.x, a1.y) + Math.hypot(a2.x, a2.y));
  const scale = Math.min(width, height) / extent;
  return { scale, ox: width / 2 - t.centroid.x * scale, oy: height / 2 - t.centroid.y * scale };
}

// --- drawing -----------------------------------------------------------------------

/** `decorations`: background and D's outline (off for export). */
export function draw(ctx: CanvasRenderingContext2D, view: View, width: number, height: number, dpr: number, decorations = true): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (decorations) {
    ctx.fillStyle = "#e7e5e4";
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.clearRect(0, 0, width, height);
  }
  const message = (text: string) => {
    ctx.fillStyle = "#78716c";
    ctx.font = "15px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(text, width / 2, height / 2);
    ctx.textAlign = "start";
  };
  if (!shown) {
    if (decorations) message("Das Mosaik ist leer – wähle eine Symmetriegruppe oder bestimme sie in der Analyse.");
    return;
  }
  const { tiling: t, canvas: picture, rect } = shown;

  const tl = toWorld(view, { x: 0, y: 0 });
  const br = toWorld(view, { x: width, y: height });
  const copies = visibleCopies(t, { x0: tl.x, y0: tl.y, x1: br.x, y1: br.y });
  if (!copies) {
    message("Zu weit herausgezoomt – hineinzoomen oder »Einpassen«");
    return;
  }

  const world = () => ctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
  const domainPath = (grow = 0) => {
    ctx.beginPath();
    t.domain.forEach((v, k) => {
      const dx = v.x - t.centroid.x;
      const dy = v.y - t.centroid.y;
      const len = Math.hypot(dx, dy) || 1;
      const x = v.x + (dx / len) * grow;
      const y = v.y + (dy / len) * grow;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  };

  // Copies: D's content mapped by g, clipped to g(D) (grown by half a screen pixel against seams).
  const grow = 0.5 / view.scale;
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  for (const g of copies) {
    ctx.save();
    world();
    ctx.transform(g.a, g.c, g.b, g.d, g.tx, g.ty);
    domainPath(grow);
    ctx.clip();
    ctx.drawImage(picture, rect.x, rect.y, rect.w, rect.h);
    ctx.restore();
  }
  ctx.restore();
  if (!decorations || !settings.showDomain) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (t.orbifold) drawOrbifold(ctx, (w) => toScreen(view, w), t.orbifold);
  else
    haloStroke(
      ctx,
      () => {
        ctx.beginPath();
        t.domain.forEach((v, k) => {
          const s = toScreen(view, apply({ a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 }, v));
          if (k === 0) ctx.moveTo(s.x, s.y);
          else ctx.lineTo(s.x, s.y);
        });
        ctx.closePath();
      },
      "#111",
      2.5,
    );
}

// --- side panel: export settings only ------------------------------------------------

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

/** Wire the panel controls; `changed` re-renders, `exportNow` exports. */
export function setupPanel(changed: () => void, exportNow: () => void): void {
  const resolution = $<HTMLSelectElement>("#gen-resolution");
  resolution.value = String(settings.resolution);
  resolution.addEventListener("change", () => {
    settings.resolution = Number(resolution.value);
    save();
    changed();
  });
  const domain = $<HTMLInputElement>("#gen-show-domain");
  domain.checked = settings.showDomain;
  domain.addEventListener("change", () => {
    settings.showDomain = domain.checked;
    save();
    changed();
  });
  $("#gen-export").addEventListener("click", exportNow);
}

export function renderPanel(width: number, height: number): void {
  const k = settings.resolution;
  $("#gen-size-info").textContent = shown
    ? `Ausgabe: ${Math.round(width * k)} × ${Math.round(height * k)} px (PNG) – der sichtbare Ausschnitt`
    : "Das Mosaik ist leer: nichts zu exportieren.";
  $<HTMLButtonElement>("#gen-export").disabled = !shown;
}

export const STATUS = "Ziehen verschiebt die Ansicht · Scrollen verschiebt, ⌘+Scrollen zoomt · F passt ein · der sichtbare Ausschnitt wird exportiert";

// --- export --------------------------------------------------------------------------

export interface Export {
  blob: Blob;
  filename: string;
}

/** The visible part of the tiling as PNG, at the chosen resolution. */
export async function exportView(view: View, width: number, height: number): Promise<Export | null> {
  if (!shown) return null;
  const k = settings.resolution;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * k);
  canvas.height = Math.round(height * k);
  draw(canvas.getContext("2d")!, view, width, height, k, false);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  // Crystallographic name (p4m) in the file name, as the Conway symbol has * in it.
  const iuc = /\((\w+)\)/.exec(shown.label)?.[1] ?? shown.symbol.replace(/\*/g, "stern").replace(/[^\w-]/g, "");
  return blob ? { blob, filename: `tiler-${iuc}.png` } : null;
}
