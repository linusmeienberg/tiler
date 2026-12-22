/**
 * Bands on a canvas (pattern coordinates already set as its transform), as
 * core/band writes them to SVG: each strand drawn along its center line with
 * its edges, and at every crossing the strand over drawn again there.
 */
import { bandPath, bandPiece, type BandLine, type BandLook, type Crossing } from "../core/band";

/** `alpha`: for faint copies. */
export function drawStrands(ctx: CanvasRenderingContext2D, strands: readonly BandLine[], crossings: readonly Crossing[], look: BandLook, alpha = 1): void {
  const stroke = (path: Path2D, inside = path): void => {
    if (look.edge) {
      ctx.strokeStyle = look.edge;
      ctx.lineWidth = look.width;
      ctx.stroke(path);
    }
    if (look.fill) {
      ctx.strokeStyle = look.fill;
      ctx.lineWidth = Math.max(0, look.width - 2 * look.edgeWidth);
      ctx.stroke(inside);
    }
  };
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = "butt";
  ctx.lineJoin = "round";
  for (const s of strands) stroke(new Path2D(bandPath(s)));
  const byId = new Map(strands.map((s) => [s.id, s]));
  const w = look.width;
  for (const c of crossings) {
    const place = c.places[c.over];
    const s = byId.get(place.band)!;
    // A piece of it, not clipped: where it ends it lies on itself, so no seam shows; inside a little longer than the edges.
    stroke(new Path2D(bandPiece(s, place.at - 2 * w, place.at + 2 * w)), new Path2D(bandPiece(s, place.at - 2 * w - look.edgeWidth, place.at + 2 * w + look.edgeWidth)));
  }
  ctx.restore();
}

/** Band lines flat, as in the Parkettierung: thin lines; `selected` ids marked. */
export function drawLines(ctx: CanvasRenderingContext2D, lines: readonly BandLine[], px: number, selected: readonly string[] = []): void {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const l of lines) {
    const path = new Path2D(bandPath(l));
    if (selected.includes(l.id)) {
      ctx.strokeStyle = "rgba(37, 99, 235, 0.45)";
      ctx.lineWidth = 8 * px;
      ctx.stroke(path);
    }
    ctx.strokeStyle = "#7c3aed";
    ctx.lineWidth = 2.5 * px;
    ctx.stroke(path);
  }
  ctx.restore();
}
