/**
 * Generation mode: the mosaic – its group and the (painted) content of the
 * fundamental domain – tiling the plane, and exports the visible part. It is
 * also a canvas to paint on: what an ant walking on the orbifold would see is
 * exactly this plane (the orbifold is flat), so a stroke anywhere here is a
 * stroke on the orbifold, shown in every copy at once and without distortion.
 *
 * main.ts owns the canvas, view and the mosaic and hands it over with show().
 */
import { drawOrbifold } from "../groups/marks";
import { drawStrokes, type Stroke } from "../mosaic/cell";
import { domainOf } from "../groups/domain";
import { centroid as centroidOf, norm } from "../geometry/polygon";
import { copies as copiesOf, translations, type Patch } from "../groups/patch";
import type { Point } from "../geometry/isometry";
import { toScreen, toWorld, type View } from "../geometry/view";

/** Above this many copies on screen, ask to zoom in. */
const MAX_COPIES = 6000;

const STORAGE_KEY = "tiler.export";

interface ExportSettings {
  /** Output pixels per screen pixel. */
  resolution: number;
  /** Show the outline of the fundamental domain on screen (never exported). */
  showDomain: boolean;
}

const DEFAULTS: ExportSettings = { resolution: 2, showDomain: true };
let settings: ExportSettings = load();

/** What is shown: the mosaic's patch and its content as a picture of `rect` (pattern coordinates). */
let shown: { patch: Patch; centroid: Point; orbifold: ReturnType<typeof domainOf>; label: string; canvas: HTMLCanvasElement; rect: { x: number; y: number; w: number; h: number } } | null = null;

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
 * Show a mosaic: its patch and its content including the painting, as a
 * picture of the region `rect`. null: the mosaic is empty.
 */
export function show(m: { patch: Patch; label: string; canvas: HTMLCanvasElement; rect: { x: number; y: number; w: number; h: number } } | null): void {
  shown = m && { ...m, centroid: centroidOf(m.patch.polygon), orbifold: domainOf(m.patch) };
}

export function hasContent(): boolean {
  return shown !== null;
}

// --- view --------------------------------------------------------------------------

/** About two periods of the pattern around the patch. */
export function fitView(width: number, height: number): View {
  if (!shown) return { scale: 1, ox: width / 2, oy: height / 2 };
  const { t1, t2 } = translations(shown.patch);
  const extent = 2.2 * (norm(t1) + norm(t2));
  const scale = Math.min(width, height) / extent;
  return { scale, ox: width / 2 - shown.centroid.x * scale, oy: height / 2 - shown.centroid.y * scale };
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
  const { patch, centroid, canvas: picture, rect } = shown;
  const domain = patch.polygon;

  const tl = toWorld(view, { x: 0, y: 0 });
  const br = toWorld(view, { x: width, y: height });
  const copies = copiesOf(patch, { x0: tl.x, y0: tl.y, x1: br.x, y1: br.y }, MAX_COPIES);
  if (!copies) {
    message("Zu weit herausgezoomt – hineinzoomen oder »Einpassen«");
    return;
  }

  const world = () => ctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
  const domainPath = (grow = 0) => {
    ctx.beginPath();
    domain.forEach((v, k) => {
      const dx = v.x - centroid.x;
      const dy = v.y - centroid.y;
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
  drawOrbifold(ctx, (w) => toScreen(view, w), shown.orbifold);
}

/** A stroke being painted (world coordinates), in every copy on screen – until it is part of the mosaic. */
export function drawStroke(ctx: CanvasRenderingContext2D, view: View, width: number, height: number, dpr: number, stroke: Stroke): void {
  if (!shown) return;
  const tl = toWorld(view, { x: 0, y: 0 });
  const br = toWorld(view, { x: width, y: height });
  const r = stroke.width + Math.max(...stroke.points.map((p) => Math.hypot(p.x - stroke.points[0].x, p.y - stroke.points[0].y)));
  const copies = copiesOf(shown.patch, { x0: tl.x - r, y0: tl.y - r, x1: br.x + r, y1: br.y + r }, MAX_COPIES);
  if (!copies) return;
  const k = dpr * view.scale;
  drawStrokes(ctx, [k, 0, 0, k, dpr * view.ox, dpr * view.oy], [stroke], copies);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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

export const STATUS = "Ziehen verschiebt die Ansicht · Pinsel (B, oder Shift halten) zum Malen · Scrollen verschiebt, ⌘+Scrollen zoomt · F passt ein · der sichtbare Ausschnitt wird exportiert";
export const STATUS_BRUSH = "Pinsel: Ziehen malt – auf dem Orbifold, in allen Kopien zugleich · Leertaste+Ziehen oder Scrollen verschiebt, ⌘+Scrollen zoomt · B oder Esc beendet den Pinsel · ⌘Z nimmt zurück";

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
  const iuc = /\((\w+)\)/.exec(shown.label)?.[1] ?? shown.patch.conway.replace(/\*/g, "stern").replace(/[^\w-]/g, "");
  return blob ? { blob, filename: `tiler-${iuc}.png` } : null;
}
