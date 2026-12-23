/**
 * Tiles in the view Parkettierung: drawn on the orbifold spread over the
 * plane, as closed outlines of segments and circular arcs whose corners snap
 * to the motif and the patch in any copy (snap.ts) – or to corners of tiles
 * already made. A tile may reach over several copies. Whether tiles fit
 * together is the user's business; the view Mosaik shows it.
 *
 * Bands are drawn the same way, as flat lines, open or closed (core/band):
 * only in the Mosaik are the lines that meet joined into strands of a width,
 * and their crossings decided.
 *
 * A tile need not lie in one copy of the orbifold, so tiles are not spread
 * over the plane by themselves. Instead, the tool Zusammensetzen puts tiles
 * (or band lines) and images of them under the symmetry group together into
 * a composite tile (band), placed as one in the Mosaik (compose.ts): of the
 * part selected, its images are offered.
 *
 * The tiles and the bands of the view form one set each (core/tile,
 * core/band), with one history for both, kept in the browser and saved as
 * ».tile.svg« and ».band.svg« files.
 */
import { allTiles, arcThrough, defaultLook, emptyTileSet, nextTileGroupId, nextTileId, parseTiles, tileContains, tileGroup, tilePath, tilesSvg, type Tile, type TileEdge, type TileGroup, type TileLook, type TileSet } from "../core/tile";
import type { Point } from "../geometry/isometry";
import { dist } from "../geometry/polygon";
import type { Patch } from "../groups/patch";
import type { View } from "../geometry/view";
import { History } from "../shared/history";
import { saveFile } from "../shared/savefile";
import { circleNear, cornerNear, cornersOnCircle, motifGeometry, type Circle, type MotifGeometry } from "./snap";
import type { Primitives } from "../analysis/primitives";
import { drawLines } from "./banddraw";
import { allLines, bandDistance, bandGroup, bandPath as bandPathOf, bandsSvg, emptyBandSet, nextBandGroupId, nextBandId, parseBands, type BandGroup, type BandLine, type BandSet } from "../core/band";
import { imagesOf, samePlace, type Box } from "./compose";
import { sizeOf } from "../groups/patch";

const STORAGE_KEY = "tiler.tiles";
const BANDS_KEY = "tiler.bands";

/** What the view makes: its tiles and its bands, with one history. */
export interface Work {
  tiles: TileSet;
  bands: BandSet;
}
const HIT_PX = 10;

export type TileTool = "select" | "tile" | "band" | "compose";

/** A tile begun: its corners so far, the edges between them, and a circle chosen for the next edge (where it was clicked). */
interface Chain {
  corners: Point[];
  edges: TileEdge[];
  via?: { circle: Circle; at: Point };
}

/** What a click of the tile tool would do. */
interface Aim {
  /** The corner it goes to (snapped or free), or null where it chooses a circle. */
  corner: Point | null;
  snapped: boolean;
  /** A circle through the last corner, for an arc to the next one. */
  circle: Circle | null;
  /** The chain after the click; `closed`: the tile is complete. */
  next: Chain | null;
  closed: boolean;
  refused: string | null;
}

/**
 * A composite tile or band being put together: the units chosen so far (a tile or band line, an image of one, or the parts
 * of a composite one), and the one selected among them – its images under the symmetry are offered.
 */
interface Composing {
  kind: "tile" | "band";
  chosen: (Tile | BandLine)[][];
  active: (Tile | BandLine)[] | null;
}

const LINES: [TileLook["line"], string][] = [
  ["solid", "━━"],
  ["dashed", "╍╍"],
  ["dotted", "┅┅"],
];

export class TileEditor {
  readonly history = new History<Work>({ tiles: restore() ?? emptyTileSet(), bands: restoreBands() ?? emptyBandSet() });
  tool: TileTool = "select";
  private selected: string[] = [];
  private chain: Chain | null = null;
  private patch: Patch | null = null;
  private geo: MotifGeometry | null = null;
  private pointer: Point | null = null;
  private scale = 1;
  private currentName = "kacheln";
  private listed: Work | null = null;
  private bandsName = "baender";
  private listedSelection: string[] = [];
  private circleCorners: { circle: Circle; corners: Point[] } | null = null;
  private composing: Composing | null = null;
  /** The part of the plane in view (pattern coordinates), as last drawn: where images of a unit are offered. */
  private box: Box | null = null;
  private imageCache: { composing: Composing; box: Box; images: (Tile | BandLine)[][] } | null = null;

  constructor(
    private readonly panel: HTMLElement,
    private readonly changed: () => void,
  ) {
    this.history.subscribe((work) => {
      this.selected = this.selected.filter((id) => work.tiles.tiles.some((t) => t.id === id) || work.bands.lines.some((b) => b.id === id));
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(work.tiles));
        localStorage.setItem(BANDS_KEY, JSON.stringify(work.bands));
      } catch {
        /* storage full or unavailable */
      }
      changed();
    });
  }

  /** The orbifold spread over the plane: its patch, and the geometry of its motif (pattern coordinates; null: a raster or none). */
  setOrbifold(patch: Patch | null, motif: Primitives | null): void {
    this.patch = patch;
    this.geo = patch ? motifGeometry(patch, motif) : null;
    this.chain = null;
    this.composing = null;
    this.listed = null; // the buttons »Zusammensetzen« need a patch
  }

  get tiles(): Tile[] {
    return this.history.current.tiles.tiles;
  }

  get bands(): BandLine[] {
    return this.history.current.bands.lines;
  }

  get tileGroups(): TileGroup[] {
    return this.history.current.tiles.groups ?? [];
  }

  get bandGroups(): BandGroup[] {
    return this.history.current.bands.groups ?? [];
  }

  /** Whether there are tiles to save (also composite ones). */
  get hasTiles(): boolean {
    return this.tiles.length + this.tileGroups.length > 0;
  }

  /** Whether there are band lines to save (also composite bands). */
  get hasBands(): boolean {
    return this.bands.length + this.bandGroups.length > 0;
  }

  get selectedCount(): number {
    return this.selected.length;
  }

  setTool(tool: TileTool): void {
    this.tool = tool;
    this.chain = null;
    this.composing = null;
    this.changed();
  }

  // --- the tile tool -------------------------------------------------------------------

  private radius(): number {
    return HIT_PX / this.scale;
  }

  private cornersOfTiles(): Point[] {
    return [...allTiles(this.history.current.tiles).flatMap((t) => t.corners), ...allLines(this.history.current.bands).flatMap((b) => b.corners)];
  }

  /** The corners on the circle chosen for an arc: only they can be the next corner (cached per circle). */
  private onCircle(circle: Circle): Point[] {
    if (this.circleCorners?.circle !== circle) {
      const corners = this.geo && this.patch ? cornersOnCircle(this.geo, this.patch, circle, this.cornersOfTiles()) : [];
      this.circleCorners = { circle, corners };
    }
    return this.circleCorners.corners;
  }

  /** What a click at `at` would do; `free`: corners need not snap (Alt held). */
  private aim(at: Point, free: boolean): Aim {
    const chain = this.chain ?? { corners: [], edges: [] };
    const last = chain.corners[chain.corners.length - 1];
    // On an arc only the corners on its circle can come next.
    if (chain.via) {
      let best: Point | null = null;
      let reach = this.radius();
      // The first corner too, where it lies on the circle: the arc can close the tile.
      const { circle } = chain.via;
      const first = chain.corners[0];
      const closing = first && Math.abs(dist(circle.center, first) - circle.radius) <= 1e-6 * circle.radius ? [first] : [];
      for (const q of [...this.onCircle(circle), ...closing]) {
        const d = dist(q, at);
        if (d <= reach) [best, reach] = [q, d];
      }
      if (!best) return { corner: at, snapped: false, circle: null, next: null, closed: false, refused: "auf dem gewählten Kreis geht nur einer der markierten Punkte (orange)" };
      at = best;
    }
    const snappedTo = chain.via ? at : free || !this.geo || !this.patch ? null : cornerNear(this.geo, this.patch, at, this.radius(), this.cornersOfTiles());
    const corner = snappedTo ?? at;
    const none = { corner, snapped: !!snappedTo, circle: null, next: null, closed: false };
    // A circle through the last corner, clicked where no corner is: the next edge is an arc on it.
    if (last && !snappedTo && !chain.via && this.geo && this.patch) {
      const circle = circleNear(this.geo, this.patch, at, this.radius(), last);
      if (circle) return { ...none, corner: null, circle, next: { ...chain, via: { circle, at } }, refused: null };
    }
    if (!last) return { ...none, next: { corners: [corner], edges: [] }, refused: null };
    const tol = 1e-9 * Math.max(1, Math.abs(corner.x), Math.abs(corner.y));
    const same = (p: Point, q: Point): boolean => dist(p, q) <= tol;
    let edge: TileEdge = { kind: "segment" };
    if (chain.via) {
      const { circle } = chain.via;
      if (Math.abs(dist(circle.center, corner) - circle.radius) > 1e-6 * circle.radius) return { ...none, refused: "Die nächste Ecke muss auf dem gewählten Kreis liegen" };
      if (same(corner, last) && chain.corners.length > 1) return { ...none, refused: "Ein Bogen braucht zwei verschiedene Ecken" };
      edge = arcThrough(circle.center, last, corner, chain.via.at);
    } else if (same(corner, last)) return { ...none, refused: "hier liegt schon die zuletzt gesetzte Ecke – die nächste woanders anklicken" };
    const first = chain.corners[0];
    if (same(corner, first) && (chain.corners.length > 2 || (chain.corners.length === 2 && (edge.kind === "arc" || chain.edges[0]?.kind === "arc")))) {
      return { ...none, next: { corners: chain.corners, edges: [...chain.edges, edge] }, closed: true, refused: null };
    }
    if (chain.corners.slice(1).some((p) => same(p, corner)) || (same(corner, first) && chain.corners.length > 1)) return { ...none, refused: "Keine Ecke kommt zweimal vor" };
    return { ...none, next: { corners: [...chain.corners, corner], edges: [...chain.edges, edge] }, refused: null };
  }

  private addTile(chain: Chain): void {
    const work = this.history.current;
    const tile: Tile = { id: nextTileId(work.tiles), corners: chain.corners, edges: chain.edges, look: defaultLook() };
    this.history.apply({ ...work, tiles: { ...work.tiles, tiles: [...work.tiles.tiles, tile] } });
    this.selected = [tile.id];
  }

  /** A band line along the chain: closed if it came back to its first corner. */
  private addBand(chain: Chain, closed: boolean): void {
    const work = this.history.current;
    const band: BandLine = { id: nextBandId(work.bands), corners: chain.corners, edges: chain.edges, closed };
    this.history.apply({ ...work, bands: { ...work.bands, lines: [...work.bands.lines, band] } });
    this.selected = [band.id];
  }

  /** What the tool makes of a chain come back to its start. */
  private finish(chain: Chain): void {
    if (this.tool === "band") this.addBand(chain, true);
    else this.addTile(chain);
  }

  /** The band line (or composite band) passing nearest, within reach: its id and its lines. */
  private bandUnitAt(at: Point): { id: string; unit: BandLine[] } | null {
    let best: { id: string; unit: BandLine[] } | null = null;
    let reach = this.radius();
    const units = [...this.bands.map((b) => ({ id: b.id, unit: [b] })), ...this.bandGroups.map((g) => ({ id: g.id, unit: g.lines }))];
    for (const u of units)
      for (const b of u.unit) {
        const d = bandDistance(b, at);
        if (d <= reach) [best, reach] = [u, d];
      }
    return best;
  }

  /** The topmost tile (or composite tile) at a location: its id and its parts. Composite ones lie over the others. */
  private tileUnitAt(at: Point): { id: string; unit: Tile[] } | null {
    const groups = this.tileGroups;
    for (let i = groups.length - 1; i >= 0; i--) if (groups[i].tiles.some((t) => tileContains(t, at))) return { id: groups[i].id, unit: groups[i].tiles };
    for (let i = this.tiles.length - 1; i >= 0; i--) if (tileContains(this.tiles[i], at)) return { id: this.tiles[i].id, unit: [this.tiles[i]] };
    return null;
  }

  private bandAt(at: Point): string | null {
    return this.bandUnitAt(at)?.id ?? null;
  }

  private tileAt(at: Point): string | null {
    return this.tileUnitAt(at)?.id ?? null;
  }

  // --- composite tiles and bands ------------------------------------------------------

  /** Whether a click at `at` is on a unit: within a part of a tile, or near a band line. */
  private hits(unit: readonly (Tile | BandLine)[], at: Point): boolean {
    return unit.some((s) => ("closed" in s ? bandDistance(s, at) <= this.radius() : tileContains(s, at)));
  }

  /** The images on offer: of the part selected, in view, without those chosen (cached while nothing changes). */
  private images(): (Tile | BandLine)[][] {
    const c = this.composing;
    if (!c || !this.patch || !this.box) return [];
    const box = this.box;
    const k = this.imageCache;
    if (k && k.composing === c && k.box.x0 === box.x0 && k.box.y0 === box.y0 && k.box.x1 === box.x1 && k.box.y1 === box.y1) return k.images;
    const tol = 1e-6 * sizeOf(this.patch);
    const images: (Tile | BandLine)[][] = [];
    for (const im of c.active ? imagesOf(c.active, this.patch, box) : []) {
      if (c.chosen.some((u) => samePlace(u, im, tol)) || images.some((u) => samePlace(u, im, tol))) continue;
      images.push(im);
    }
    this.imageCache = { composing: c, box, images };
    return images;
  }

  /** Of units under `at`, the one whose middle is nearest (images of a tile may overlap). */
  private nearestHit<T extends Tile | BandLine>(units: T[][], at: Point): T[] | null {
    let best: T[] | null = null;
    let d0 = Infinity;
    for (const u of units) {
      if (!this.hits(u, at)) continue;
      const pts = u.flatMap((s) => s.corners);
      const m = { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
      const d = dist(m, at);
      if (d < d0) [best, d0] = [u, d];
    }
    return best;
  }

  /** A tile or band line made (or a composite one) at `at`, of the kind given, or of either (band lines first: thin). */
  private unitAt(at: Point, kind?: "tile" | "band"): { kind: "tile" | "band"; unit: (Tile | BandLine)[] } | null {
    const band = kind !== "tile" ? this.bandUnitAt(at) : null;
    if (band) return { kind: "band", unit: band.unit };
    const tile = kind !== "band" ? this.tileUnitAt(at) : null;
    return tile ? { kind: "tile", unit: tile.unit } : null;
  }

  /**
   * A click of the tool Zusammensetzen: on a part chosen, it is selected (its images are offered); on an image offered, it
   * goes in; on a tile (band line) made, it goes in and is selected – the first one decides whether a tile or a band is
   * put together.
   */
  private composeClick(at: Point): void {
    const c = this.composing;
    if (!c) {
      const first = this.unitAt(at);
      if (first) this.composing = { kind: first.kind, chosen: [first.unit], active: first.unit };
      return;
    }
    const tol = this.patch ? 1e-6 * sizeOf(this.patch) : 1e-9;
    const chosen = this.nearestHit(c.chosen, at);
    if (chosen) {
      this.composing = { ...c, active: chosen };
      return;
    }
    const image = this.nearestHit(this.images(), at);
    if (image) {
      this.composing = { ...c, chosen: [...c.chosen, image] };
      return;
    }
    const other = this.unitAt(at, c.kind);
    if (other && !c.chosen.some((u) => samePlace(u, other.unit, tol))) this.composing = { ...c, chosen: [...c.chosen, other.unit], active: other.unit };
  }

  /** Take the part selected out again; the last one left is selected then. */
  private dropActive(): void {
    const c = this.composing;
    if (!c) return;
    const chosen = c.active ? c.chosen.filter((u) => u !== c.active) : c.chosen.slice(0, -1);
    this.composing = chosen.length ? { ...c, chosen, active: chosen[chosen.length - 1] } : null;
  }

  /** Begin a composite from the tile or band line (or composite) `id`, as from the list: the tool Zusammensetzen taken up. */
  composeFrom(id: string): void {
    const tile = this.tiles.find((t) => t.id === id);
    const tg = this.tileGroups.find((g) => g.id === id);
    const band = this.bands.find((b) => b.id === id);
    const bg = this.bandGroups.find((g) => g.id === id);
    const unit: (Tile | BandLine)[] | undefined = tile ? [tile] : tg?.tiles ?? (band ? [band] : bg?.lines);
    if (!unit || !this.patch) return;
    this.tool = "compose";
    this.chain = null;
    this.composing = { kind: tile || tg ? "tile" : "band", chosen: [unit], active: unit };
    this.changed();
  }

  /** The composite tile (band) of the parts chosen; at least two. */
  private finishComposing(): void {
    const c = this.composing;
    if (!c) return;
    const parts = c.chosen.flat();
    if (parts.length < 2) return;
    const work = this.history.current;
    if (c.kind === "tile") {
      const g = tileGroup(nextTileGroupId(work.tiles), parts as Tile[]);
      this.history.apply({ ...work, tiles: { ...work.tiles, groups: [...(work.tiles.groups ?? []), g] } });
      this.selected = [g.id];
    } else {
      const g = bandGroup(nextBandGroupId(work.bands), parts as BandLine[]);
      this.history.apply({ ...work, bands: { ...work.bands, groups: [...(work.bands.groups ?? []), g] } });
      this.selected = [g.id];
    }
    this.composing = null;
  }

  // --- input -------------------------------------------------------------------------

  /** A click (pointer down without dragging) at `at`, in pattern coordinates; `scale`: screen pixels per unit. */
  click(at: Point, scale: number, shift: boolean, alt: boolean): void {
    this.scale = scale;
    if (this.tool === "select") {
      const id = this.bandAt(at) ?? this.tileAt(at);
      this.selected = id ? (shift ? (this.selected.includes(id) ? this.selected.filter((x) => x !== id) : [...this.selected, id]) : [id]) : shift ? this.selected : [];
    } else if (this.tool === "compose") {
      if (this.patch) this.composeClick(at);
    } else {
      const a = this.aim(at, alt);
      if (a.refused || !a.next) return;
      if (a.closed) {
        this.chain = null;
        this.finish(a.next);
      } else this.chain = a.next;
    }
    this.changed();
  }

  move(at: Point | null, scale: number): void {
    this.pointer = at;
    this.scale = scale;
  }

  /** Keys of the view; true if one was used. */
  key(e: KeyboardEvent): boolean {
    if (this.composing) {
      if (e.key === "Escape") this.composing = null;
      else if (e.key === "Enter") this.finishComposing();
      else if (e.key === "Backspace" || e.key === "Delete") this.dropActive();
      else return false;
      this.changed();
      return true;
    }
    if (e.key === "Escape") {
      if (this.chain) this.chain = null;
      else if (this.selected.length) this.selected = [];
      else if (this.tool !== "select") this.tool = "select";
      else return false;
    } else if (e.key === "Enter" && this.tool === "band" && this.chain && this.chain.corners.length > 1) {
      // A band ends where it is: open.
      const { corners, edges } = this.chain;
      this.chain = null;
      this.addBand({ corners, edges }, false);
    } else if (e.key === "Enter" && this.chain && this.chain.corners.length > 1) {
      // Close it back to the first corner: on the circle chosen, if it lies on it; else with a segment (the circle let go).
      const before = this.chain;
      let closing = this.aim(before.corners[0], true);
      if (!(closing.closed && closing.next) && before.via) {
        this.chain = { corners: before.corners, edges: before.edges };
        closing = this.aim(before.corners[0], true);
      }
      if (closing.closed && closing.next) {
        this.chain = null;
        this.addTile(closing.next);
      } else this.chain = before;
    } else if (e.key === "Backspace" && this.chain) {
      const { corners, edges, via } = this.chain;
      this.chain = via ? { corners, edges } : corners.length > 1 ? { corners: corners.slice(0, -1), edges: edges.slice(0, -1) } : null;
    } else if ((e.key === "Delete" || e.key === "Backspace") && this.selected.length) this.deleteSelected();
    else return false;
    this.changed();
    return true;
  }

  deleteSelected(): void {
    const work = this.history.current;
    if (!this.selected.length) return;
    const gone = new Set(this.selected);
    this.history.apply({
      tiles: { ...work.tiles, tiles: work.tiles.tiles.filter((t) => !gone.has(t.id)), groups: (work.tiles.groups ?? []).filter((g) => !gone.has(g.id)) },
      bands: { ...work.bands, lines: work.bands.lines.filter((b) => !gone.has(b.id)), groups: (work.bands.groups ?? []).filter((g) => !gone.has(g.id)) },
    });
  }

  selectAll(): void {
    this.selected = [...this.tiles, ...this.tileGroups, ...this.bands, ...this.bandGroups].map((t) => t.id);
    this.changed();
  }

  undo(): void {
    this.chain = null;
    this.composing = null;
    this.history.undo();
  }

  redo(): void {
    this.chain = null;
    this.composing = null;
    this.history.redo();
  }

  // --- drawing -----------------------------------------------------------------------

  /** Draw the tiles, the tile begun and what the pointer aims at onto the canvas over the plane. */
  draw(ctx: CanvasRenderingContext2D, view: View, dpr: number, alt: boolean): void {
    this.scale = view.scale;
    const px = 1 / view.scale; // one screen pixel in pattern units
    const [w, h] = [ctx.canvas.width / dpr, ctx.canvas.height / dpr];
    const box = { x0: -view.ox * px, y0: -view.oy * px, x1: (w - view.ox) * px, y1: (h - view.oy) * px };
    if (!this.box || Object.entries(box).some(([k, v]) => Math.abs(v - this.box![k as keyof Box]) > 1e-9 * Math.max(1, Math.abs(v)))) this.box = box;
    ctx.save();
    ctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    // Composite tiles: their parts as tiles, picked as one (by the group's id).
    const shown = [...this.tiles, ...this.tileGroups.flatMap((g) => g.tiles.map((t) => ({ ...t, id: g.id })))];
    for (const t of shown) {
      const path = new Path2D(tilePath(t));
      if (t.look.fill) {
        ctx.fillStyle = t.look.fill;
        ctx.fill(path);
      }
      if (t.look.stroke) {
        ctx.strokeStyle = t.look.stroke;
        ctx.lineWidth = 2 * px;
        ctx.setLineDash(t.look.line === "dashed" ? [6 * px, 4 * px] : t.look.line === "dotted" ? [0, 4 * px] : []);
        ctx.stroke(path);
      }
      ctx.setLineDash([]);
      if (this.selected.includes(t.id)) {
        ctx.strokeStyle = "rgba(37, 99, 235, 0.45)";
        ctx.lineWidth = 7 * px;
        ctx.stroke(path);
      }
    }
    drawLines(ctx, [...this.bands, ...this.bandGroups.flatMap((g) => g.lines.map((l) => ({ ...l, id: g.id })))], px, this.selected);
    if (this.composing) this.drawComposing(ctx, px);
    else if (this.tool === "compose") this.drawComposeAim(ctx, px);
    else if (this.tool !== "select" && this.pointer) {
      const aim = this.aim(this.pointer, alt);
      const chain = aim.next && !aim.closed ? aim.next : this.chain;
      const shown = aim.closed && aim.next ? aim.next : chain;
      if (shown && shown.corners.length) {
        // The edges so far (and the one the click would add), as a draft.
        const draft: Tile = { id: "draft", corners: shown.corners, edges: aim.closed ? shown.edges : [...shown.edges, { kind: "segment" }], look: defaultLook() };
        const open = new Path2D(tilePath(draft).replace(/Z$/, ""));
        if (aim.closed && this.tool === "tile") {
          ctx.fillStyle = "rgba(234, 88, 12, 0.18)";
          ctx.fill(new Path2D(tilePath(draft)));
        }
        ctx.strokeStyle = aim.refused ? "#dc2626" : "#ea580c";
        ctx.lineWidth = 2.5 * px;
        // Without the closing edge back to the first corner while open.
        if (aim.closed) ctx.stroke(new Path2D(tilePath(draft)));
        else ctx.stroke(open);
        ctx.fillStyle = "#ea580c";
        for (const p of shown.corners) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 3.5 * px, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
      const circle = aim.circle ?? this.chain?.via?.circle;
      if (circle) {
        ctx.strokeStyle = "rgba(234, 88, 12, 0.55)";
        ctx.lineWidth = 4 * px;
        ctx.beginPath();
        ctx.arc(circle.center.x, circle.center.y, circle.radius, 0, 2 * Math.PI);
        ctx.stroke();
        // The points an arc on it can go to; near the pointer they stand out.
        for (const q of this.onCircle(circle)) {
          const near = Math.hypot(q.x - this.pointer.x, q.y - this.pointer.y) <= 4 * this.radius();
          ctx.fillStyle = near ? "#ea580c" : "rgba(234, 88, 12, 0.6)";
          ctx.beginPath();
          ctx.arc(q.x, q.y, (near ? 4.5 : 3) * px, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
      if (aim.corner && aim.snapped) {
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 2.5 * px;
        ctx.beginPath();
        ctx.arc(aim.corner.x, aim.corner.y, 8 * px, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** The tool Zusammensetzen, nothing begun: the tile or band line under the pointer, which a click would begin with. */
  private drawComposeAim(ctx: CanvasRenderingContext2D, px: number): void {
    const u = this.pointer ? this.unitAt(this.pointer) : null;
    if (!u) return;
    ctx.strokeStyle = "rgba(37, 99, 235, 0.8)";
    ctx.lineWidth = 3 * px;
    for (const s of u.unit) ctx.stroke(new Path2D("closed" in s ? bandPathOf(s) : tilePath(s)));
  }

  /** Composing: the images on offer dashed (the one under the pointer stronger), the parts chosen marked, the one selected most. */
  private drawComposing(ctx: CanvasRenderingContext2D, px: number): void {
    const c = this.composing!;
    const images = this.images();
    const under = this.pointer ? this.nearestHit(c.chosen, this.pointer) ?? this.nearestHit(images, this.pointer) : null;
    const outline = (s: Tile | BandLine): Path2D => new Path2D("closed" in s ? bandPathOf(s) : tilePath(s));
    for (const u of images) {
      const hot = u === under;
      for (const s of u) {
        const path = outline(s);
        if (hot && !("closed" in s)) {
          ctx.fillStyle = "rgba(234, 88, 12, 0.28)";
          ctx.fill(path);
        }
        ctx.strokeStyle = hot ? "#ea580c" : "rgba(234, 88, 12, 0.75)";
        ctx.lineWidth = (hot ? 2.5 : 1.5) * px;
        ctx.setLineDash([5 * px, 4 * px]);
        ctx.stroke(path);
      }
    }
    ctx.setLineDash([]);
    for (const u of c.chosen) {
      const selected = u === c.active;
      for (const s of u) {
        const path = outline(s);
        if (!("closed" in s)) {
          ctx.fillStyle = selected ? "rgba(37, 99, 235, 0.32)" : "rgba(37, 99, 235, 0.14)";
          ctx.fill(path);
        }
        ctx.strokeStyle = selected ? "#1d4ed8" : u === under ? "rgba(37, 99, 235, 0.95)" : "rgba(37, 99, 235, 0.6)";
        ctx.lineWidth = (selected ? 4.5 : 3) * px;
        ctx.stroke(path);
      }
    }
  }

  /** The status line. */
  status(alt: boolean): string {
    if (this.tool === "select") {
      const n = this.selected.length;
      return n
        ? `${n === 1 ? this.selected[0] : `${n} ausgewählt`}: Aussehen rechts unter »Kacheln« und »Bänder« · Entf löscht · Shift-Klick ergänzt · Ziehen verschiebt die Ansicht`
        : "Klick wählt eine Kachel oder eine Bandlinie aus · M zeichnet eine Kachel, N eine Bandlinie · Ziehen verschiebt die Ansicht";
    }
    if (this.composing) {
      const c = this.composing;
      const n = c.chosen.flat().length;
      const what = c.kind === "tile" ? "Zusammengesetzte Kachel" : "Zusammengesetztes Band";
      const one = c.kind === "tile" ? "Kachel" : "Bandlinie";
      const parts = n === 1 ? "1 Teil" : `${n} Teile`;
      const images = this.images().length;
      return `${what}: ${parts} · Kopien des ausgewählten Teils gestrichelt${images ? "" : " (hier keine in Sicht)"} – Klick nimmt eine dazu · Klick auf einen Teil wählt ihn aus und zeigt seine Kopien · Klick auf eine andere ${one} nimmt sie dazu · ⌫ nimmt den ausgewählten Teil heraus · Eingabetaste: ${n >= 2 ? "fertig" : "fertig ab zwei Teilen"} · Esc bricht ab`;
    }
    if (this.tool === "compose") {
      return this.hasTiles || this.hasBands
        ? "Zusammensetzen: eine Kachel oder Bandlinie anklicken – ihre Kopien unter der Symmetrie erscheinen, dazu andere Kacheln (Bandlinien) und deren Kopien; daraus wird eine zusammengesetzte Kachel (ein Band)"
        : "Zusammensetzen: erst Kacheln (M) oder Bandlinien (N) zeichnen";
    }
    const aim = this.pointer ? this.aim(this.pointer, alt) : null;
    const where = aim?.circle ? "Kreis: die nächste Kante wird ein Bogen darauf" : aim?.snapped ? "rastet ein" : alt ? "frei (Alt)" : "frei – keine Ecke des Motivs in der Nähe";
    const what = this.tool === "band" ? "Band" : "Kachel";
    if (!this.chain) {
      const made = this.tool === "band" ? this.hasBands : this.hasTiles;
      const compose = made ? " · zusammensetzen aus Gezeichnetem und seinen Kopien: Werkzeug Zusammensetzen (G)" : "";
      return `${what}: erste Ecke anklicken (${where})${compose} · Alt: ohne Einrasten · Esc legt das Werkzeug weg`;
    }
    const n = this.chain.corners.length;
    const corners = n === 1 ? "1 Ecke" : `${n} Ecken`;
    const via = this.chain.via ? " · Bogen: jetzt die nächste Ecke auf dem Kreis, die Seite des Klicks auf den Kreis gilt" : "";
    if (aim?.refused) return `${what} mit ${corners} · ${aim.refused}${via} · Esc bricht ab`;
    if (this.tool === "band") return `Bandlinie mit ${corners} · nächste Ecke (${where}), ein Kreis durch die letzte Ecke für einen Bogen; die Eingabetaste beendet sie, zurück am Anfang ist sie geschlossen · ⌫ nimmt die letzte Ecke zurück · Esc bricht ab · Breite und Flechtung erst im Mosaik${via}`;
    return `Kachel mit ${corners} · nächste Ecke (${where}), ein Kreis durch die letzte Ecke für einen Bogen; zurück am Anfang ist sie fertig (Eingabetaste schliesst mit einer Strecke) · ⌫ nimmt die letzte Ecke zurück · Esc bricht ab${via}`;
  }

  // --- panel -------------------------------------------------------------------------

  /** The list of tiles with their looks (rebuilt only when tiles or selection change). */
  renderPanel(): void {
    const work = this.history.current;
    if (this.listed === work && this.listedSelection === this.selected) return;
    this.listed = work;
    this.listedSelection = this.selected;
    const set = work.tiles;
    const restyle = (id: string, change: (l: TileLook) => TileLook): void => {
      const ids = this.selected.includes(id) ? this.selected : [id];
      const now = this.history.current;
      // A composite tile: all its parts.
      const groups = (now.tiles.groups ?? []).map((g) => (ids.includes(g.id) ? { ...g, tiles: g.tiles.map((t) => ({ ...t, look: change(t.look) })) } : g));
      this.history.apply({ ...now, tiles: { ...now.tiles, tiles: now.tiles.tiles.map((t) => (ids.includes(t.id) ? { ...t, look: change(t.look) } : t)), groups } });
    };

    const usual = defaultLook();
    const colour = (value: string | null, fallback: string, title: string, set: (c: string | null) => void): HTMLElement => {
      const box = Object.assign(document.createElement("span"), { className: "tile-colour" });
      const input = Object.assign(document.createElement("input"), { type: "color", value: value ?? fallback, title });
      input.addEventListener("change", () => set(input.value));
      const off = Object.assign(document.createElement("button"), { textContent: "∅", title: value ? `${title}: keine` : `${title}: wieder an` });
      off.setAttribute("aria-pressed", String(!value));
      off.addEventListener("click", () => set(value ? null : input.value));
      box.classList.toggle("off", !value);
      box.append(input, off);
      return box;
    };
    // A composite tile is listed as one, with the look of its first part (a change goes to all of them).
    const items: { id: string; t: Tile; text: string }[] = [
      ...set.tiles.map((t) => {
        const arcs = t.edges.filter((e) => e.kind === "arc").length;
        return { id: t.id, t, text: ` ${t.corners.length} Ecken${arcs ? `, ${arcs} ${arcs === 1 ? "Bogen" : "Bögen"}` : ""}` };
      }),
      ...(set.groups ?? []).map((g) => ({ id: g.id, t: { ...g.tiles[0], id: g.id }, text: ` zusammengesetzt aus ${g.tiles.length} Kacheln` })),
    ];
    const rows = items.map(({ t, text }) => {
      const li = document.createElement("li");
      li.dataset.id = t.id;
      li.classList.toggle("selected", this.selected.includes(t.id));
      li.append(Object.assign(document.createElement("b"), { textContent: t.id }), text);
      const line = Object.assign(document.createElement("select"), { title: "Linientyp des Umrisses" });
      for (const [value, text] of LINES) line.append(new Option(text, value, false, value === t.look.line));
      line.addEventListener("change", () => restyle(t.id, (l) => ({ ...l, line: line.value as TileLook["line"] })));
      const look = Object.assign(document.createElement("div"), { className: "tile-look" });
      look.append(
        colour(t.look.fill, usual.fill!, "Füllung", (fill) => restyle(t.id, (l) => ({ ...l, fill }))),
        colour(t.look.stroke, usual.stroke!, "Umriss", (stroke) => restyle(t.id, (l) => ({ ...l, stroke }))),
        line,
      );
      li.append(look, this.composeButton(t.id, "Kachel"));
      li.addEventListener("click", (e) => {
        if ((e.target as Element).closest("input, select, button")) return;
        this.selected = e.shiftKey ? (this.selected.includes(t.id) ? this.selected.filter((x) => x !== t.id) : [...this.selected, t.id]) : [t.id];
        this.changed();
      });
      return li;
    });
    const list = Object.assign(document.createElement("ol"), { className: "tile-list" });
    list.append(...rows);
    const bandItems = [
      ...work.bands.lines.map((b) => {
        const arcs = b.edges.filter((e) => e.kind === "arc").length;
        return { b, text: ` ${b.closed ? "geschlossen" : "offen"}, ${b.corners.length} Ecken${arcs ? `, ${arcs} ${arcs === 1 ? "Bogen" : "Bögen"}` : ""}` };
      }),
      ...(work.bands.groups ?? []).map((g) => ({ b: { ...g.lines[0], id: g.id }, text: ` zusammengesetzt aus ${g.lines.length} Linien` })),
    ];
    const bandRows = bandItems.map(({ b, text }) => {
      const li = document.createElement("li");
      li.dataset.id = b.id;
      li.classList.toggle("selected", this.selected.includes(b.id));
      li.append(Object.assign(document.createElement("b"), { textContent: b.id }), text, this.composeButton(b.id, "Bandlinie"));
      li.addEventListener("click", (e) => {
        this.selected = e.shiftKey ? (this.selected.includes(b.id) ? this.selected.filter((x) => x !== b.id) : [...this.selected, b.id]) : [b.id];
        this.changed();
      });
      return li;
    });
    const bandList = Object.assign(document.createElement("ol"), { className: "tile-list" });
    bandList.append(...bandRows);
    this.panel.replaceChildren(
      Object.assign(document.createElement("h2"), { textContent: "Kacheln" }),
      ...(rows.length ? [list] : [Object.assign(document.createElement("p"), { className: "info", textContent: "Noch keine Kacheln: mit dem Werkzeug »Kachel« (M) reihum Ecken anklicken." })]),
      Object.assign(document.createElement("h2"), { textContent: "Bandlinien" }),
      ...(bandRows.length ? [bandList] : [Object.assign(document.createElement("p"), { className: "info", textContent: "Noch keine Bandlinien: mit dem Werkzeug »Band« (N) reihum Ecken anklicken. Breite und Flechtung bekommen die Bänder im Mosaik." })]),
    );
  }

  /** A button in the list: compose from this item and its images. */
  private composeButton(id: string, what: string): HTMLButtonElement {
    const b = Object.assign(document.createElement("button"), {
      className: "compose",
      textContent: "Zusammensetzen …",
      title: this.patch ? `Aus ${id} und ihren Bildern unter der Symmetrie eine zusammengesetzte ${what} machen: Bilder anklicken, Eingabetaste (sie heisst dann KG…, ein Band BG…)` : "Noch kein Orbifold: ohne Symmetrie keine Bilder",
      disabled: !this.patch,
    });
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      this.composeFrom(id);
    });
    return b;
  }

  // --- files -------------------------------------------------------------------------

  /** Save the tiles as »name.tile.svg«. */
  async save(): Promise<void> {
    const set = this.history.current.tiles;
    if (!this.hasTiles) throw new Error("Noch keine Kacheln.");
    const saved = await saveFile(new Blob([tilesSvg(set, `Kacheln ${this.currentName}`)], { type: "image/svg+xml" }), { name: this.currentName, ending: ".tile.svg", description: "tiler-Kacheln (SVG)" });
    if (saved) this.currentName = saved.replace(/(\.tile)?\.svg$/i, "");
  }

  /** Open a ».tile.svg«: its tiles replace the set (undoable). Throws an Error with a message for the user. */
  async open(file: File): Promise<void> {
    this.history.apply({ ...this.history.current, tiles: readTiles(await file.text()) });
    this.currentName = file.name.replace(/(\.tile)?\.svg$/i, "");
  }

  /** Save the bands as »name.band.svg«. */
  async saveBands(): Promise<void> {
    const set = this.history.current.bands;
    if (!this.hasBands) throw new Error("Noch keine Bandlinien.");
    const saved = await saveFile(new Blob([bandsSvg(set, `Bänder ${this.bandsName}`)], { type: "image/svg+xml" }), { name: this.bandsName, ending: ".band.svg", description: "tiler-Bänder (SVG)" });
    if (saved) this.bandsName = saved.replace(/(\.band)?\.svg$/i, "");
  }

  /** Open a ».band.svg«: its bands replace those here (undoable). */
  async openBands(file: File): Promise<void> {
    this.history.apply({ ...this.history.current, bands: readBands(await file.text()) });
    this.bandsName = file.name.replace(/(\.band)?\.svg$/i, "");
  }
}

/** The set in a ».tile.svg« document; throws an Error with a message for the user. */
export function readTiles(text: string): TileSet {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const json = doc.getElementById("tiler-tiles")?.textContent;
  if (!json) throw new Error("Die Datei enthält keine Kacheln (erwartet: ein mit tiler gespeichertes »name.tile.svg«).");
  let data: unknown = null;
  try {
    data = JSON.parse(json);
  } catch {
    /* reported below */
  }
  const parsed = parseTiles(data);
  if (!parsed.ok) throw new Error("Die Kacheln in der Datei sind beschädigt.");
  return parsed.set;
}

export const isTileFile = (name: string): boolean => /\.tile\.svg$/i.test(name);
export const isBandFile = (name: string): boolean => /\.band\.svg$/i.test(name);

/** The set in a ».band.svg« document; throws an Error with a message for the user. */
export function readBands(text: string): BandSet {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const json = doc.getElementById("tiler-bands")?.textContent;
  if (!json) throw new Error("Die Datei enthält keine Bänder (erwartet: ein mit tiler gespeichertes »name.band.svg«).");
  let data: unknown = null;
  try {
    data = JSON.parse(json);
  } catch {
    /* reported below */
  }
  const parsed = parseBands(data);
  if (!parsed.ok) throw new Error("Die Bänder in der Datei sind beschädigt.");
  return parsed.set;
}

function restoreBands(): BandSet | null {
  try {
    const parsed = parseBands(JSON.parse(localStorage.getItem(BANDS_KEY) ?? "null"));
    return parsed.ok ? parsed.set : null;
  } catch {
    return null;
  }
}

function restore(): TileSet | null {
  try {
    const parsed = parseTiles(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"));
    return parsed.ok ? parsed.set : null;
  } catch {
    return null;
  }
}
