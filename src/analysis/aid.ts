/**
 * Placement aid: while an element is being placed, its motion is applied to
 * the photo and shown only near the element, faded out by a Gaussian window.
 * Where the element is right, the moved photo matches the original:
 *
 * - "blend": the moved photo is laid over the original at half strength –
 *   right: one sharp picture; wrong: a double image;
 * - "difference": red where the two differ, as in the deviation view – right:
 *   no red; wrong: red edges.
 *
 * The window follows the element: round about a rotation center; along an
 * axis or a translation arrow, narrow across it and as long as the drawn
 * piece. Its width is a fixed size on screen, so it looks the same at every
 * zoom.
 */
import { glide, reflection, rotation, translation, type Isometry, type Point } from "../geometry/isometry";
import type { View } from "../geometry/view";
import type { SceneElement } from "./scene";

export type AidMode = "blend" | "difference" | "off";

/** What the aid needs of an element (also of one not yet in the scene). */
export type AidElement = Pick<SceneElement, "kind" | "points" | "order">;

/**
 * Width (σ) of the window across an axis or arrow, as a fraction of the shorter
 * side of the stage. Round a rotation center it is wider: an axis shows the
 * pattern all along its length, a center only around one point.
 */
const SIGMA = 0.09;
const SIGMA_CENTER = 0.18;
/** The window ends at this many σ. */
const REACH = 3;
/** Blend: strength of the moved photo at the middle of the window. */
const BLEND = 0.5;
/** Difference: a colour difference of 1/GAIN is fully red. */
const GAIN = 3;

/** The motion an element stands for; null while it is degenerate (both points on top of each other). */
export function motionOf(el: AidElement): Isometry | null {
  const [p, q] = el.points;
  if (el.kind === "rotation") return rotation(p, el.order ?? 2);
  if (!q || Math.hypot(q.x - p.x, q.y - p.y) < 1e-9) return null;
  if (el.kind === "mirror") return reflection(p, q);
  if (el.kind === "glide") return glide(p, q);
  return translation({ x: q.x - p.x, y: q.y - p.y });
}

/** The Gaussian window around an element (screen coordinates): weight 0…1 at a point, and the box where it is not 0. */
export interface AidWindow {
  weight(x: number, y: number): number;
  box: { x0: number; y0: number; x1: number; y1: number };
}

export function windowOf(el: AidElement, toScreen: (w: Point) => Point, sigma: number): AidWindow {
  const pts = el.points.map(toScreen);
  const cut = (REACH * sigma) ** 2;
  if (el.kind === "rotation" || pts.length < 2) {
    const c = pts[0];
    const r = REACH * sigma;
    return {
      weight: (x, y) => {
        const d2 = (x - c.x) ** 2 + (y - c.y) ** 2;
        return d2 > cut ? 0 : Math.exp(-d2 / (2 * sigma * sigma));
      },
      box: { x0: c.x - r, y0: c.y - r, x1: c.x + r, y1: c.y + r },
    };
  }
  const [p, q] = pts;
  const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  const u = { x: (q.x - p.x) / len, y: (q.y - p.y) / len };
  const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  // Across: σ. Along: as long as the drawn piece, at least σ.
  const along = Math.max(sigma, len / 2);
  const ra = REACH * along;
  const rn = REACH * sigma;
  const corners = [
    [ra, rn],
    [ra, -rn],
    [-ra, rn],
    [-ra, -rn],
  ].map(([a, n]) => ({ x: m.x + a * u.x - n * u.y, y: m.y + a * u.y + n * u.x }));
  return {
    weight: (x, y) => {
      const dx = x - m.x;
      const dy = y - m.y;
      const a = dx * u.x + dy * u.y;
      const n = -dx * u.y + dy * u.x;
      if (a * a > ra * ra || n * n > cut) return 0;
      return Math.exp(-(n * n) / (2 * sigma * sigma) - (a * a) / (2 * along * along));
    },
    box: {
      x0: Math.min(...corners.map((c) => c.x)),
      y0: Math.min(...corners.map((c) => c.y)),
      x1: Math.max(...corners.map((c) => c.x)),
      y1: Math.max(...corners.map((c) => c.y)),
    },
  };
}

/** Difference: computed on at most this many pixels, then scaled up (it is a smooth map). */
const DIFFERENCE_PIXELS = 250_000;

/** exp(−u²/2) as alpha stops, u from −REACH to REACH. */
function gaussianStops(g: CanvasGradient): CanvasGradient {
  const n = 24;
  for (let k = 0; k <= n; k++) {
    const u = (2 * k / n - 1) * REACH;
    g.addColorStop(k / n, `rgba(0,0,0,${Math.exp((-u * u) / 2).toFixed(4)})`);
  }
  return g;
}

/**
 * Draw the aid for `el` over the photo already on `ctx` (`width` × `height` CSS
 * pixels at `dpr`). `scratch` is reused between frames. Only the box of the
 * window is drawn.
 */
export function drawAid(
  ctx: CanvasRenderingContext2D,
  scratch: HTMLCanvasElement,
  o: { image: CanvasImageSource; view: View; width: number; height: number; dpr: number; el: AidElement; mode: AidMode },
): void {
  const { image, view, width, height, dpr, el, mode } = o;
  const g = motionOf(el);
  if (!g || mode === "off") return;
  const sigma = (el.kind === "rotation" ? SIGMA_CENTER : SIGMA) * Math.min(width, height);
  const toScreen = (w: Point) => ({ x: view.ox + view.scale * w.x, y: view.oy + view.scale * w.y });
  const win = windowOf(el, toScreen, sigma);
  // The window's box in CSS pixels, on the stage.
  const bx0 = Math.max(0, Math.floor(win.box.x0));
  const by0 = Math.max(0, Math.floor(win.box.y0));
  const bx1 = Math.min(width, Math.ceil(win.box.x1));
  const by1 = Math.min(height, Math.ceil(win.box.y1));
  if (bx1 <= bx0 || by1 <= by0) return;
  // Scratch pixels per CSS pixel: full resolution for the blend (sharpness is what it shows), less for the difference.
  const area = (bx1 - bx0) * (by1 - by0);
  const f = mode === "blend" ? dpr : Math.min(dpr, Math.sqrt(DIFFERENCE_PIXELS / area));
  const W = Math.max(1, Math.round((bx1 - bx0) * f));
  const H = Math.max(1, Math.round((by1 - by0) * f));
  if (scratch.width < W || scratch.height < H) {
    scratch.width = Math.max(scratch.width, W);
    scratch.height = Math.max(scratch.height, H);
  }
  const s = scratch.getContext("2d", { willReadFrequently: mode === "difference" })!;
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.globalCompositeOperation = "source-over";
  s.clearRect(0, 0, scratch.width, scratch.height);
  s.imageSmoothingQuality = "high";

  // Scratch coordinates: CSS pixel (x, y) ↦ f·(x − bx0, y − by0).
  const k = f * view.scale;
  const ox = f * (view.ox - bx0);
  const oy = f * (view.oy - by0);
  // The photo moved by g, on screen (screen ∘ g).
  const drawMoved = () => {
    s.setTransform(k * g.a, k * g.c, k * g.b, k * g.d, k * g.tx + ox, k * g.ty + oy);
    s.drawImage(image, 0, 0);
  };

  if (mode === "blend") {
    drawMoved();
    // Multiply by the window: separable, so one gradient per direction.
    s.setTransform(f, 0, 0, f, -f * bx0, -f * by0);
    s.globalCompositeOperation = "destination-in";
    const pts = el.points.map(toScreen);
    const fill = (grad: CanvasGradient) => {
      s.fillStyle = grad;
      s.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
    };
    if (el.kind === "rotation" || pts.length < 2) {
      const c = pts[0];
      const r = s.createRadialGradient(c.x, c.y, 0, c.x, c.y, REACH * sigma);
      const n = 24;
      for (let i = 0; i <= n; i++) {
        const u = (i / n) * REACH;
        r.addColorStop(i / n, `rgba(0,0,0,${Math.exp((-u * u) / 2).toFixed(4)})`);
      }
      fill(r);
    } else {
      const [p, q] = pts;
      const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const u = { x: (q.x - p.x) / len, y: (q.y - p.y) / len };
      const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
      const along = Math.max(sigma, len / 2);
      const rn = REACH * sigma;
      const ra = REACH * along;
      fill(gaussianStops(s.createLinearGradient(m.x + rn * u.y, m.y - rn * u.x, m.x - rn * u.y, m.y + rn * u.x)));
      fill(gaussianStops(s.createLinearGradient(m.x - ra * u.x, m.y - ra * u.y, m.x + ra * u.x, m.y + ra * u.y)));
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = BLEND;
    ctx.drawImage(scratch, 0, 0, W, H, bx0 * dpr, by0 * dpr, W, H);
    ctx.restore();
    return;
  }

  // Difference: red ∝ |moved − original| · window, per pixel.
  drawMoved();
  const moved = s.getImageData(0, 0, W, H);
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.clearRect(0, 0, W, H);
  s.setTransform(k, 0, 0, k, ox, oy);
  s.drawImage(image, 0, 0);
  const a = moved.data;
  const b = s.getImageData(0, 0, W, H).data;
  for (let y = 0; y < H; y++) {
    const cy = by0 + (y + 0.5) / f;
    for (let x = 0; x < W; x++) {
      const i = 4 * (y * W + x);
      const w = win.weight(bx0 + (x + 0.5) / f, cy);
      if (w < 0.003 || a[i + 3] < 200 || b[i + 3] < 200) {
        a[i + 3] = 0;
        continue;
      }
      const d = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / (3 * 255);
      a[i] = 220;
      a[i + 1] = 38;
      a[i + 2] = 38;
      a[i + 3] = Math.round(255 * Math.min(1, GAIN * d) * w);
    }
  }
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.putImageData(moved, 0, 0);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(scratch, 0, 0, W, H, bx0 * dpr, by0 * dpr, (bx1 - bx0) * dpr, (by1 - by0) * dpr);
  ctx.restore();
}
