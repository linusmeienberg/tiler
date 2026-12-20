/**
 * Generation mode: the mosaic – its group and the (painted) content of the
 * fundamental domain – tiling the plane, and exports the visible part as SVG
 * or PNG. It is also a canvas to paint on: what an ant walking on the
 * orbifold would see is exactly this plane (the orbifold is flat), so a stroke
 * anywhere here is a stroke on the orbifold, shown in every copy at once and
 * without distortion.
 *
 * The plane itself is SVG (plane.ts, mosaic/svg.ts); this module draws D's
 * outline and messages on the canvas above it, and exports. main.ts owns the
 * canvas, view and the mosaic and hands it over with show().
 */
import { drawOrbifold } from "../groups/marks";
import { domainOf } from "../groups/domain";
import { groupOf } from "../groups/table";
import { centroid as centroidOf, norm } from "../geometry/polygon";
import { translations, type Patch } from "../groups/patch";
import type { Point } from "../geometry/isometry";
import { toScreen, type View } from "../geometry/view";
import { planeDocument, type PlaneContent } from "../mosaic/svg";

const STORAGE_KEY = "tiler.export";

interface ExportSettings {
  /** Output pixels per screen pixel (PNG). */
  resolution: number;
  /** Show the outline of the fundamental domain on screen (never exported). */
  showDomain: boolean;
}

const DEFAULTS: ExportSettings = { resolution: 2, showDomain: true };
let settings: ExportSettings = load();

/** What is shown: the mosaic's patch. */
let shown: { patch: Patch; centroid: Point; orbifold: ReturnType<typeof domainOf> } | null = null;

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

/** Show a mosaic's patch; null: the mosaic is empty. */
export function show(patch: Patch | null): void {
  shown = patch && { patch, centroid: centroidOf(patch.polygon), orbifold: domainOf(patch) };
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

/** Over the SVG plane: D's outline (if shown) or, for an empty mosaic, a message. The canvas stays transparent. */
export function draw(ctx: CanvasRenderingContext2D, view: View, width: number, height: number, dpr: number): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (!shown) {
    ctx.fillStyle = "#78716c";
    ctx.font = "15px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Das Mosaik ist leer – wähle eine Symmetriegruppe oder bestimme sie in der Analyse.", width / 2, height / 2);
    ctx.textAlign = "start";
    return;
  }
  if (settings.showDomain) drawOrbifold(ctx, (w) => toScreen(view, w), shown.orbifold);
}

// --- side panel: export settings only ------------------------------------------------

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

/** Wire the panel controls; `changed` re-renders, `exportNow` exports. */
export function setupPanel(changed: () => void, exportNow: (format: "png" | "svg") => void): void {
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
  $("#gen-export").addEventListener("click", () => exportNow("png"));
  $("#gen-export-svg").addEventListener("click", () => exportNow("svg"));
}

export function renderPanel(width: number, height: number): void {
  const k = settings.resolution;
  $("#gen-size-info").textContent = shown
    ? `Der sichtbare Ausschnitt: PNG mit ${Math.round(width * k)} × ${Math.round(height * k)} px, SVG als Vektorgrafik (das Bild darin eingebettet)`
    : "Das Mosaik ist leer: nichts zu exportieren.";
  $<HTMLButtonElement>("#gen-export").disabled = !shown;
  $<HTMLButtonElement>("#gen-export-svg").disabled = !shown;
}

export const STATUS = "Ziehen verschiebt die Ansicht · Pinsel (B, oder Shift halten) zum Malen · Scrollen verschiebt, ⌘+Scrollen zoomt · F passt ein · der sichtbare Ausschnitt wird exportiert";
export const STATUS_BRUSH = "Pinsel: Ziehen malt – auf dem Orbifold, in allen Kopien zugleich · Leertaste+Ziehen oder Scrollen verschiebt, ⌘+Scrollen zoomt · B oder Esc beendet den Pinsel · ⌘Z nimmt zurück";

// --- export --------------------------------------------------------------------------

export interface Export {
  blob: Blob;
  filename: string;
}

/**
 * The visible part of the tiling as SVG (exact: the content embedded, the
 * painting as paths) or as PNG at the chosen resolution, rasterized from that
 * SVG – as fine as the mosaic's content.
 */
export async function exportView(c: PlaneContent, view: View, width: number, height: number, format: "png" | "svg"): Promise<Export | null> {
  const frame = { x: -view.ox / view.scale, y: -view.oy / view.scale, w: width / view.scale, h: height / view.scale };
  const href = c.picture ? c.picture.image.toDataURL("image/png") : null;
  // Crystallographic name (p4m) in the file name, as the Conway symbol has * in it.
  const name = `tiler-${groupOf(c.patch.conway).iuc}`;
  if (format === "svg") {
    const svg = planeDocument(c, frame, width, height, href, { title: `tiler: ${c.patch.conway} (${groupOf(c.patch.conway).iuc})` });
    return { blob: new Blob([svg], { type: "image/svg+xml" }), filename: `${name}.svg` };
  }
  const k = settings.resolution;
  const W = Math.round(width * k);
  const H = Math.round(height * k);
  const svg = planeDocument(c, frame, W, H, href);
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    canvas.getContext("2d")!.drawImage(img, 0, 0, W, H);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    return blob ? { blob, filename: `${name}.png` } : null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
