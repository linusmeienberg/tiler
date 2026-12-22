/**
 * Bands on a canvas (pattern coordinates already set as its transform): each
 * drawn along its center line with its edges, and at every crossing the band
 * over drawn again there – as core/band writes them to SVG.
 */
import { bandCrossings, bandPath, bandPiece, type Band, type BandSet } from "../core/band";

/** `selected`: ids to mark; `px`: one screen pixel in pattern units; `alpha`: for faint copies. */
export function drawBandSet(ctx: CanvasRenderingContext2D, set: BandSet, px: number, selected: readonly string[] = [], alpha = 1): void {
  const stroke = (b: Band, path: Path2D, inside = path): void => {
    if (b.look.edge) {
      ctx.strokeStyle = b.look.edge;
      ctx.lineWidth = b.look.width;
      ctx.stroke(path);
    }
    if (b.look.fill) {
      ctx.strokeStyle = b.look.fill;
      ctx.lineWidth = Math.max(0, b.look.width - 2 * b.look.edgeWidth);
      ctx.stroke(inside);
    }
  };
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = "butt";
  ctx.lineJoin = "round";
  for (const b of set.bands) {
    const path = new Path2D(bandPath(b));
    if (selected.includes(b.id)) {
      ctx.strokeStyle = "rgba(37, 99, 235, 0.45)";
      ctx.lineWidth = b.look.width + 8 * px;
      ctx.stroke(path);
    }
    stroke(b, path);
  }
  const byId = new Map(set.bands.map((b) => [b.id, b]));
  for (const c of bandCrossings(set)) {
    const place = c.places[c.over];
    const b = byId.get(place.band)!;
    const w = Math.max(...c.places.map((p) => byId.get(p.band)!.look.width));
    // A piece of it, not clipped: where it ends it lies on itself, so no seam shows.
    // The inside a little longer than the edges: it covers where the edges end across the band.
    stroke(b, new Path2D(bandPiece(b, place.at - 2 * w, place.at + 2 * w)), new Path2D(bandPiece(b, place.at - 2 * w - b.look.edgeWidth, place.at + 2 * w + b.look.edgeWidth)));
  }
  ctx.restore();
}
