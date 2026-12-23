/**
 * The view Mosaik: tiles and bands from the Parkettierung (».tile.svg« and
 * ».band.svg« sets, the library) put together by drag and drop. Placed band
 * lines whose ends meet – also across the rapport – are joined into strands,
 * drawn as bands; a click on a crossing turns which one lies over, at every
 * copy of it (core/mosaic). A tile dragged near another snaps
 * exactly – corner onto corner, edge along edge (core/mosaic). The rapport, two
 * translations given by three corners, says how the mosaic repeats; it and the
 * whole mosaic are exported as SVG or PNG.
 *
 * The mosaic has its own history, is kept in the browser and saved as a
 * ».mosaic.svg« file.
 */
import { expose } from "../shared/inspect";
import type { Rapport } from "../core/mosaic";
import {
  bandLookOf, cellsRegion, emptyMosaic, identityMotion, mirrored, mosaicBands, mosaicBounds, mosaicSvg, moved, nextPlacementId, parseMosaic, placedBands, placedTiles, snapPlacement, thenMotion, turned, withAlternation, withCrossingTurned, withLibrary, withLibraryCleared, translationSnap, seamOf,
  type MosaicDoc, type Motion, type Placement,
} from "../core/mosaic";
import { bandBounds, bandDistance, bandPath, type BandGroup, type BandLine, type BandLook } from "../core/band";
import { drawLines, drawStrands } from "../generate/banddraw";
import { tileBounds, tilePath, type Tile, type TileGroup, type Vec } from "../core/tile";
import { History } from "../shared/history";
import { saveFile } from "../shared/savefile";
import { isBandFile, readBands, readTiles } from "../generate/tiles";
import type { View } from "../geometry/view";

const STORAGE_KEY = "tiler.mosaic";
const HIT_PX = 10;

export type MosaicTool = "select" | "rapport";

/** A drag on the stage (pattern coordinates). */
type Drag =
  /** Placements moved together: where it began, their motions then, and the one grabbed (it snaps). */
  | { type: "move"; start: Vec; ids: string[]; motions: Map<string, Motion>; grabbed: string; moved: boolean }
  /** A tile of the library carried in from the panel; its placement under the pointer. */
  | { type: "new"; placement: Placement; offset: Vec }
  /** The rapport fitted: its origin (the cell moved along) or the end of one of its translations dragged. */
  | { type: "rapport"; part: RapportPart; moved: boolean; snapped: Vec | null; guides: Guide[] };

/** A line a corner of the rapport snaps onto: infinite (through a loose end), or a straight edge of a tile. */
interface Guide {
  p: Vec;
  d: Vec;
  /** A segment from p to p + d, else the whole line. */
  segment: boolean;
}

/**
 * A handle of the rapport: its origin, the ends of its translations a and b, or a side of its cell – »s0« the side through
 * the origin along b, »s1« the one opposite; »t0« the side through the origin along a, »t1« the one opposite.
 */
type RapportPart = "origin" | "a" | "b" | "s0" | "s1" | "t0" | "t1";
const SIDES = ["s0", "s1", "t0", "t1"] as const;
type Side = (typeof SIDES)[number];

/** The coordinates of `p` in the cell: p = origin + s·a + t·b. */
function cellCoords(r: Rapport, p: Vec): [number, number] {
  const det = r.a.x * r.b.y - r.a.y * r.b.x;
  const [x, y] = [p.x - r.origin.x, p.y - r.origin.y];
  return [(x * r.b.y - y * r.b.x) / det, (r.a.x * y - r.a.y * x) / det];
}

/** The ends of a side of the cell. */
function sideOf(r: Rapport, side: Side): [Vec, Vec] {
  const at = (s: number, t: number): Vec => ({ x: r.origin.x + s * r.a.x + t * r.b.x, y: r.origin.y + s * r.a.y + t * r.b.y });
  return side === "s0" ? [at(0, 0), at(0, 1)] : side === "s1" ? [at(1, 0), at(1, 1)] : side === "t0" ? [at(0, 0), at(1, 0)] : [at(0, 1), at(1, 1)];
}

/** The foot of `p` on a guide (on a segment: within it). */
function guideFoot(g: Guide, p: Vec): Vec {
  let k = ((p.x - g.p.x) * g.d.x + (p.y - g.p.y) * g.d.y) / (g.d.x * g.d.x + g.d.y * g.d.y);
  if (g.segment) k = Math.max(0, Math.min(1, k));
  return { x: g.p.x + k * g.d.x, y: g.p.y + k * g.d.y };
}

function guideDistance(g: Guide, p: Vec): number {
  const f = guideFoot(g, p);
  return Math.hypot(f.x - p.x, f.y - p.y);
}

/** Where two guides cross (on segments: within them); null if parallel or outside. */
function crossing(g: Guide, h: Guide): Vec | null {
  const den = g.d.x * h.d.y - g.d.y * h.d.x;
  if (Math.abs(den) <= 1e-12 * Math.hypot(g.d.x, g.d.y) * Math.hypot(h.d.x, h.d.y)) return null;
  const [x, y] = [h.p.x - g.p.x, h.p.y - g.p.y];
  const k = (x * h.d.y - y * h.d.x) / den;
  const m = (x * g.d.y - y * g.d.x) / den;
  const eps = 1e-9;
  if ((g.segment && (k < -eps || k > 1 + eps)) || (h.segment && (m < -eps || m > 1 + eps))) return null;
  return { x: g.p.x + k * g.d.x, y: g.p.y + k * g.d.y };
}

function segmentDistance(p: Vec, a: Vec, b: Vec): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy);
}

/** Whether `at` lies in the cell of the rapport (`reach` beyond its border too); without a rapport everywhere. */
function inCell(r: Rapport | undefined, at: Vec, reach: number): boolean {
  if (!r) return true;
  const det = r.a.x * r.b.y - r.a.y * r.b.x;
  const [x, y] = [at.x - r.origin.x, at.y - r.origin.y];
  const s = (x * r.b.y - y * r.b.x) / det;
  const t = (r.a.x * y - r.a.y * x) / det;
  const [ds, dt] = [reach / Math.hypot(r.a.x, r.a.y), reach / Math.hypot(r.b.x, r.b.y)];
  return s >= -ds && s <= 1 + ds && t >= -dt && t <= 1 + dt;
}

/** Two translations that span no cell. */
const parallel = (a: Vec, b: Vec): boolean => Math.abs(a.x * b.y - a.y * b.x) <= 1e-9 * Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y);

export class MosaicEditor {
  readonly history = new History<MosaicDoc>(emptyMosaic());
  tool: MosaicTool = "select";
  /** Show the copies of the rapport around the mosaic. */
  showCopies = true;
  private selected: string[] = [];
  private drag: Drag | null = null;
  /** The placements while being dragged (not yet a step of the history). */
  private preview: MosaicDoc | null = null;
  private pointer: Vec | null = null;
  private alt = false;
  /** The bands of the mosaic as last drawn: computed again only when it changes. */
  private bandCache: { doc: MosaicDoc; copies: boolean; bands: ReturnType<typeof mosaicBands> } | null = null;
  private scale = 1;
  /** Corners of the rapport given so far. */
  private rapport: Vec[] = [];
  private currentName = "mosaik";
  private listed: MosaicDoc | null = null;

  constructor(
    private readonly panel: HTMLElement,
    /** Pattern coordinates of a screen point (client coordinates), or null outside the stage. */
    private readonly toWorld: (clientX: number, clientY: number) => Vec | null,
    private readonly changed: () => void,
  ) {
    this.history.subscribe((doc) => {
      this.selected = this.selected.filter((id) => doc.placements.some((p) => p.id === id));
      expose(STORAGE_KEY, () => doc);
      changed();
    });
  }

  get doc(): MosaicDoc {
    return this.preview ?? this.history.current;
  }

  get selectedCount(): number {
    return this.selected.length;
  }

  setTool(tool: MosaicTool): void {
    this.tool = tool;
    this.rapport = [];
    this.changed();
  }

  private radius(): number {
    return HIT_PX / this.scale;
  }

  /** The topmost placement at a location: a band (over the tiles) within its width, else a tile. */
  private placementAt(at: Vec): string | null {
    const bands = placedBands(this.history.current);
    const half = bandLookOf(this.history.current).width / 2;
    for (let i = bands.length - 1; i >= 0; i--) if (bandDistance(bands[i], at) <= half + this.radius() / 2) return bands[i].id;
    const tiles = placedTiles(this.history.current);
    for (let i = tiles.length - 1; i >= 0; i--) {
      const path = new Path2D(tilePath(tiles[i]));
      if (hitContext().isPointInPath(path, at.x, at.y)) return tiles[i].id;
    }
    return null;
  }

  /**
   * A point of the rapport near `at`: a corner of the mosaic; for the end of a translation from `base` also where the copy
   * puts a corner exactly onto another (translationSnap) – the nearer one. Else (or with Alt) `at` itself, free.
   */
  private rapportPoint(at: Vec, alt: boolean, base?: Vec): { at: Vec; snapped: boolean } {
    if (alt) return { at, snapped: false };
    const corner = this.cornerAt(at);
    const doc = this.history.current;
    const joined = base ? translationSnap([...placedTiles(doc), ...placedBands(doc)].flatMap((t) => t.corners), base, at, this.radius()) : null;
    const d = (p: Vec | null): number => (p ? Math.hypot(p.x - at.x, p.y - at.y) : Infinity);
    const best = d(joined) < d(corner) ? joined : corner;
    return best ? { at: best, snapped: true } : { at, snapped: false };
  }

  /** The handle of the rapport at `at`: its origin or the end of a translation. */
  private rapportHandleAt(at: Vec): RapportPart | null {
    const r = this.history.current.rapport;
    if (!r) return null;
    const o = r.origin;
    const handles = { origin: o, a: { x: o.x + r.a.x, y: o.y + r.a.y }, b: { x: o.x + r.b.x, y: o.y + r.b.y } };
    let best: RapportPart | null = null;
    let reach = this.radius();
    for (const [part, p] of Object.entries(handles) as ["origin" | "a" | "b", Vec][]) {
      const dist = Math.hypot(p.x - at.x, p.y - at.y);
      if (dist <= reach) [best, reach] = [part, dist];
    }
    if (best) return best;
    // a side, anywhere along it
    for (const side of SIDES) {
      const [p, q] = sideOf(r, side);
      const dist = segmentDistance(at, p, q);
      if (dist <= reach) [best, reach] = [side, dist];
    }
    return best;
  }

  /**
   * Where a corner of the rapport goes, dragged to `at`: the origin (the cell moved along) or the end of a or b. Unless
   * `alt`, it snaps: first onto a point (rapportPoint: a corner, or where the copy puts a corner onto another); else where
   * two guides cross, else onto the nearest guide – a guide is a line on which a side of the cell, moved by this corner,
   * passes through a loose end of a band, or a straight edge of a tile (the corner on it).
   */
  private cornerMoved(r: Rapport, part: "origin" | "a" | "b", at: Vec, alt: boolean): { at: Vec; snapped: boolean; guides: Guide[] } {
    if (alt) return { at, snapped: false, guides: [] };
    const point = this.rapportPoint(at, false, part === "origin" ? undefined : r.origin);
    if (point.snapped) return { ...point, guides: [] };
    const doc = this.history.current;
    const sub = (p: Vec, q: Vec): Vec => ({ x: p.x - q.x, y: p.y - q.y });
    const guides: Guide[] = [];
    for (const { at: e } of seamOf(doc)) {
      if (part === "origin") {
        // the cell moved: a side through e – the origin on a line along a or b through e, or e less the other one
        for (const [dir, other] of [[r.a, r.b], [r.b, r.a]] as const) {
          guides.push({ p: e, d: dir, segment: false }, { p: sub(e, other), d: dir, segment: false });
        }
      } else {
        const other = part === "a" ? r.b : r.a;
        // the side from the origin to this corner through e; the opposite one (shifted by the other translation) through e;
        // the side from this corner along the other translation through e
        guides.push({ p: r.origin, d: sub(e, r.origin), segment: false });
        guides.push({ p: r.origin, d: sub(sub(e, other), r.origin), segment: false });
        guides.push({ p: e, d: other, segment: false });
      }
    }
    for (const t of placedTiles(doc))
      t.edges.forEach((edge, i) => {
        if (edge.kind !== "segment") return;
        const [p, q] = [t.corners[i], t.corners[(i + 1) % t.corners.length]];
        guides.push({ p, d: sub(q, p), segment: true });
      });
    const reach = this.radius();
    const usable = guides.filter((g) => Math.hypot(g.d.x, g.d.y) > 1e-12 && guideDistance(g, at) <= reach);
    // where two guides cross, near
    let best: { at: Vec; d: number; guides: Guide[] } | null = null;
    for (let i = 0; i < usable.length; i++)
      for (let j = i + 1; j < usable.length; j++) {
        const x = crossing(usable[i], usable[j]);
        const dist = x ? Math.hypot(x.x - at.x, x.y - at.y) : Infinity;
        if (x && dist <= reach && (!best || dist < best.d)) best = { at: x, d: dist, guides: [usable[i], usable[j]] };
      }
    if (best) return { at: best.at, snapped: true, guides: best.guides };
    let one: { at: Vec; d: number; g: Guide } | null = null;
    for (const g of usable) {
      const p = guideFoot(g, at);
      const dist = Math.hypot(p.x - at.x, p.y - at.y);
      if (!one || dist < one.d) one = { at: p, d: dist, g };
    }
    return one ? { at: one.at, snapped: true, guides: [one.g] } : { at, snapped: false, guides: [] };
  }

  /**
   * The rapport with `side` moved parallel so that it passes through `at` – or, unless `alt`, through the corner of the
   * mosaic (a corner of a tile, an end of a band line) nearest to that line within reach; the sides next to it stay on their
   * lines. Null where the cell would fold up.
   */
  private sideMoved(r: Rapport, side: Side, at: Vec, alt: boolean): { r: Rapport; snapped: Vec | null } | null {
    const along = side[0] === "s" ? 0 : 1;
    const coord = (p: Vec): number => cellCoords(r, p)[along];
    // how far one unit of the coordinate is, across the side
    const det = Math.abs(r.a.x * r.b.y - r.a.y * r.b.x);
    const unit = det / Math.hypot(along === 0 ? r.b.x : r.a.x, along === 0 ? r.b.y : r.a.y);
    let target = coord(at);
    let snapped: Vec | null = null;
    if (!alt) {
      let reach = this.radius();
      const doc = this.history.current;
      for (const p of [...placedTiles(doc), ...placedBands(doc)].flatMap((t) => t.corners)) {
        const off = Math.abs(coord(p) - coord(at)) * unit;
        if (off <= reach) [snapped, reach, target] = [p, off, coord(p)];
      }
    }
    const [v, w] = along === 0 ? [r.a, r.b] : [r.b, r.a];
    // the side at 0 moves the origin and shortens v; the side at 1 only changes v's length
    const lambda = side[1] === "0" ? target : target - 1;
    const length = side[1] === "0" ? 1 - lambda : 1 + lambda;
    if (length < 0.02) return null;
    const origin = side[1] === "0" ? { x: r.origin.x + lambda * v.x, y: r.origin.y + lambda * v.y } : r.origin;
    const nv = { x: v.x * length, y: v.y * length };
    return { r: along === 0 ? { origin, a: nv, b: w } : { origin, a: w, b: nv }, snapped };
  }

  /** The corner of a placed tile nearest to `at` within reach. */
  private cornerAt(at: Vec): Vec | null {
    let best: Vec | null = null;
    let reach = this.radius();
    for (const t of [...placedTiles(this.history.current), ...placedBands(this.history.current)]) for (const p of t.corners) {
      const d = Math.hypot(p.x - at.x, p.y - at.y);
      if (d <= reach) [best, reach] = [p, d];
    }
    return best;
  }

  // --- input on the stage ----------------------------------------------------------------

  /** Pointer down on the stage; true if the mosaic takes it (otherwise the view is panned). */
  down(at: Vec, scale: number, shift: boolean, alt = false): boolean {
    this.scale = scale;
    if (this.tool === "rapport") {
      // On a handle of the rapport there is: fit it.
      const handle = this.rapport.length ? null : this.rapportHandleAt(at);
      if (handle) {
        this.drag = { type: "rapport", part: handle, moved: false, snapped: null, guides: [] };
        this.changed();
        return true;
      }
      const corner = this.rapportPoint(at, alt, this.rapport[0]).at;
      this.rapport = [...this.rapport, corner];
      if (this.rapport.length === 3) {
        const [o, a, b] = this.rapport;
        const r = { origin: o, a: { x: a.x - o.x, y: a.y - o.y }, b: { x: b.x - o.x, y: b.y - o.y } };
        this.rapport = [];
        // still the tool Rapport: its points are there to fit it
        if (!parallel(r.a, r.b)) this.history.apply({ ...this.history.current, rapport: r });
      }
      this.changed();
      return true;
    }
    // A crossing of the bands: the other one goes over, at every copy of it – clicked in the original, the cell of the
    // rapport (the copies around are pictures only).
    const now = this.history.current;
    const turnedDoc = inCell(now.rapport, at, this.radius()) ? withCrossingTurned(now, at, this.radius()) : now;
    if (turnedDoc !== now) {
      this.history.apply(turnedDoc);
      return true;
    }
    const id = this.placementAt(at);
    if (!id) {
      if (!shift) this.selected = [];
      this.changed();
      return false;
    }
    if (shift) this.selected = this.selected.includes(id) ? this.selected.filter((x) => x !== id) : [...this.selected, id];
    else if (!this.selected.includes(id)) this.selected = [id];
    const ids = this.selected.includes(id) ? this.selected : [id];
    const motions = new Map(this.history.current.placements.filter((p) => ids.includes(p.id)).map((p) => [p.id, p.motion]));
    this.drag = { type: "move", start: at, ids, motions, grabbed: id, moved: false };
    this.changed();
    return true;
  }

  move(at: Vec | null, scale: number, alt = false): void {
    this.pointer = at;
    this.alt = alt;
    this.scale = scale;
    const d = this.drag;
    if (!d || !at) return;
    const doc = this.history.current;
    if (d.type === "rapport") {
      const r = doc.rapport!;
      d.moved = true;
      if (d.part === "origin" || d.part === "a" || d.part === "b") {
        const point = this.cornerMoved(r, d.part, at, alt);
        d.snapped = point.snapped ? point.at : null;
        d.guides = point.guides;
        const next =
          d.part === "origin" ? { ...r, origin: point.at } : { ...r, [d.part]: { x: point.at.x - r.origin.x, y: point.at.y - r.origin.y } };
        if (!parallel(next.a, next.b)) this.preview = { ...doc, rapport: next };
      } else {
        const next = this.sideMoved(r, d.part, at, alt);
        d.snapped = next?.snapped ?? null;
        if (next) this.preview = { ...doc, rapport: next.r };
      }
    } else if (d.type === "move") {
      d.moved ||= Math.hypot(at.x - d.start.x, at.y - d.start.y) * scale >= 3;
      if (!d.moved) return;
      const by = { x: at.x - d.start.x, y: at.y - d.start.y };
      const grabbed = doc.placements.find((p) => p.id === d.grabbed)!;
      const raw = moved(d.motions.get(d.grabbed)!, by);
      const snapped = snapPlacement(doc, { ...grabbed, motion: raw }, d.ids, this.radius()).motion;
      // What the snap changed (a move, perhaps a turn), the others take along: raw⁻¹ then snapped.
      const fix = thenMotion(invert(raw), snapped);
      this.preview = { ...doc, placements: doc.placements.map((p) => (d.ids.includes(p.id) ? { ...p, motion: thenMotion(moved(d.motions.get(p.id)!, by), fix) } : p)) };
    } else {
      // The middle of the tile under the pointer.
      const raw = { ...d.placement, motion: { ...d.placement.motion, e: at.x - d.offset.x, f: at.y - d.offset.y } };
      d.placement = raw;
      const snapped = snapPlacement(doc, raw, [], this.radius());
      this.preview = { ...doc, placements: [...doc.placements, snapped] };
    }
  }

  up(): void {
    const d = this.drag;
    this.drag = null;
    if (d && this.preview && (d.type === "new" || d.moved)) {
      const next = this.preview;
      this.preview = null;
      this.history.apply(next);
      if (d.type === "new") this.selected = [d.placement.id];
    }
    this.preview = null;
    this.changed();
  }

  /** Keys of the view; true if one was used. */
  key(e: KeyboardEvent): boolean {
    const turn = (angle: number): void => this.transformSelected((m, c) => turned(m, angle, c));
    if (e.key === "Escape") {
      if (this.rapport.length) this.rapport = [];
      else if (this.drag) {
        this.drag = null;
        this.preview = null;
      } else if (this.selected.length) this.selected = [];
      else if (this.tool !== "select") this.tool = "select";
      else return false;
    } else if (e.key === "r" || e.key === "R") turn(((e.shiftKey ? -1 : 1) * Math.PI) / 12);
    else if (e.key === "s" || e.key === "S") this.transformSelected((m, c) => mirrored(m, c));
    else if ((e.key === "Delete" || e.key === "Backspace") && this.selected.length) this.deleteSelected();
    else return false;
    this.changed();
    return true;
  }

  /** Turn or mirror the selected placements – tiles and band lines – together, about the middle of their bounds. */
  private transformSelected(change: (m: Motion, about: Vec) => Motion): void {
    if (!this.selected.length) return;
    const doc = this.history.current;
    // Tiles and band lines alike (the bounds of band lines without their width: it is the same all round).
    const b = mosaicBounds({ ...doc, bandLook: undefined, placements: doc.placements.filter((p) => this.selected.includes(p.id)) });
    if (!b) return;
    const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    this.history.apply({ ...doc, placements: doc.placements.map((p) => (this.selected.includes(p.id) ? { ...p, motion: change(p.motion, c) } : p)) });
  }

  deleteSelected(): void {
    const doc = this.history.current;
    this.history.apply({ ...doc, placements: doc.placements.filter((p) => !this.selected.includes(p.id)) });
  }

  /** Copies of the selected placements, a little beside them, selected. */
  duplicateSelected(): void {
    const doc = this.history.current;
    let next = doc;
    const ids: string[] = [];
    for (const p of doc.placements.filter((q) => this.selected.includes(q.id))) {
      const id = nextPlacementId(next);
      ids.push(id);
      next = { ...next, placements: [...next.placements, { id, item: p.item, motion: moved(p.motion, { x: 3 * this.radius(), y: 3 * this.radius() }) }] };
    }
    if (!ids.length) return;
    this.history.apply(next);
    this.selected = ids;
  }

  selectAll(): void {
    this.selected = this.history.current.placements.map((p) => p.id);
    this.changed();
  }

  clearRapport(): void {
    const { rapport: _, ...rest } = this.history.current;
    this.history.apply(rest);
  }

  undo(): void {
    this.history.undo();
  }

  redo(): void {
    this.history.redo();
  }

  /** Begin carrying a tile or band of the library in from the panel; it follows the pointer until released over the stage. */
  /** Carry an item of the library (by its id; `b`: its bounds where it was made) into the mosaic. */
  private carry(id: string, b: { x: number; y: number; w: number; h: number }, e: PointerEvent): void {
    const offset = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const placement: Placement = { id: nextPlacementId(this.history.current), item: id, motion: identityMotion() };
    this.drag = { type: "new", placement, offset };
    const move = (ev: PointerEvent): void => {
      const at = this.toWorld(ev.clientX, ev.clientY);
      if (at) this.move(at, this.scale);
      else this.preview = null;
      this.changed();
    };
    const up = (ev: PointerEvent): void => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (this.toWorld(ev.clientX, ev.clientY)) this.up();
      else {
        this.drag = null;
        this.preview = null;
        this.changed();
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    move(e);
  }

  // --- drawing -----------------------------------------------------------------------

  draw(ctx: CanvasRenderingContext2D, view: View, width: number, height: number, dpr: number): void {
    this.scale = view.scale;
    const px = 1 / view.scale;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#fafaf9";
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const doc = this.doc;
    const tiles = placedTiles(doc);
    const paint = (t: Tile, alpha: number): void => {
      const path = new Path2D(tilePath(t));
      ctx.globalAlpha = alpha;
      if (t.look.fill) {
        ctx.fillStyle = t.look.fill;
        ctx.fill(path);
      }
      if (t.look.stroke) {
        ctx.strokeStyle = t.look.stroke;
        ctx.lineWidth = 1.5 * px;
        ctx.setLineDash(t.look.line === "dashed" ? [6 * px, 4 * px] : t.look.line === "dotted" ? [0, 4 * px] : []);
        ctx.stroke(path);
        ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1;
    };
    // The copies of the rapport are pictures only, faint around the original: the same paths moved – nothing in them is
    // computed again, nor edited.
    const copies = !!doc.rapport && this.showCopies;
    const shifts: Vec[] = [];
    if (copies) {
      // as many as cover what is shown (at most 40 cells each way): the corners of the view in steps of a and b
      const { origin: o, a, b } = doc.rapport!;
      const det = a.x * b.y - a.y * b.x;
      const [x0, y0] = [-view.ox / view.scale, -view.oy / view.scale];
      const [x1, y1] = [x0 + width / view.scale, y0 + height / view.scale];
      const steps = [
        [x0, y0],
        [x1, y0],
        [x0, y1],
        [x1, y1],
      ].map(([x, y]) => [((x - o.x) * b.y - (y - o.y) * b.x) / det, ((y - o.y) * a.x - (x - o.x) * a.y) / det]);
      const span = (k: number) => {
        const v = steps.map((s) => s[k]);
        return [Math.max(-40, Math.floor(Math.min(...v)) - 1), Math.min(40, Math.ceil(Math.max(...v)) + 1)];
      };
      const [[i0, i1], [j0, j1]] = [span(0), span(1)];
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (i || j) shifts.push({ x: i * a.x + j * b.x, y: i * a.y + j * b.y });
    }
    // The bands: with copies, the strands of the cell of the rapport – found with the cells next to it, so that they are
    // joined across its border – cut to the cell; that cell drawn, and moved, as each copy.
    const cache = this.bandCache;
    const bands = cache && cache.doc === doc && cache.copies === copies ? cache.bands : mosaicBands(doc, copies ? 1 : 0);
    this.bandCache = { doc, copies, bands };
    const look = bandLookOf(doc);
    if (copies) {
      const cell = new Path2D();
      cellsRegion(doc.rapport!, 0).forEach((p, i) => (i ? cell.lineTo(p.x, p.y) : cell.moveTo(p.x, p.y)));
      cell.closePath();
      // the copies drawn as they are, then made faint by a veil of the background over all but the cell – so that where
      // things lie over each other (a band over another at a crossing) nothing gets darker
      for (const by of shifts) {
        ctx.save();
        ctx.translate(by.x, by.y);
        for (const t of tiles) paint(t, 1);
        ctx.restore();
      }
      for (const by of shifts) {
        ctx.save();
        ctx.translate(by.x, by.y);
        ctx.clip(cell);
        drawStrands(ctx, bands.strands, bands.crossings, look);
        ctx.restore();
      }
      // all that is shown, but the cell
      const veil = new Path2D();
      veil.rect(-view.ox / view.scale, -view.oy / view.scale, width / view.scale, height / view.scale);
      veil.addPath(cell);
      ctx.fillStyle = "rgba(250, 250, 249, 0.55)";
      ctx.fill(veil, "evenodd");
      for (const t of tiles) paint(t, 1);
      ctx.save();
      ctx.clip(cell);
      drawStrands(ctx, bands.strands, bands.crossings, look);
      ctx.restore();
    } else {
      for (const t of tiles) paint(t, 1);
      drawStrands(ctx, bands.strands, bands.crossings, look);
    }
    const carried = this.drag?.type === "new" ? [this.drag.placement.id] : [];
    drawLines(ctx, placedBands(doc).filter((b) => this.selected.includes(b.id) || carried.includes(b.id)), px, [...this.selected, ...carried]);
    for (const t of tiles) {
      if (!this.selected.includes(t.id) && !(this.drag?.type === "new" && t.id === this.drag.placement.id)) continue;
      ctx.strokeStyle = "rgba(37, 99, 235, 0.5)";
      ctx.lineWidth = 6 * px;
      ctx.stroke(new Path2D(tilePath(t)));
    }
    // The rapport: its cell and its two translations.
    const r = doc.rapport;
    if (r) {
      const { origin: o, a, b } = r;
      ctx.strokeStyle = "#7c3aed";
      ctx.lineWidth = 1.5 * px;
      ctx.setLineDash([6 * px, 4 * px]);
      ctx.beginPath();
      ctx.moveTo(o.x, o.y);
      ctx.lineTo(o.x + a.x, o.y + a.y);
      ctx.lineTo(o.x + a.x + b.x, o.y + a.y + b.y);
      ctx.lineTo(o.x + b.x, o.y + b.y);
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const ring = (p: Vec, color: string): void => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5 * px;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7 * px, 0, 2 * Math.PI);
      ctx.stroke();
    };
    if (this.tool === "rapport") {
      for (const p of this.rapport) ring(p, "#7c3aed");
      // the handles of a rapport made: drag them to fit it
      if (r && !this.rapport.length) {
        const dot = (p: Vec): void => {
          ctx.fillStyle = "#7c3aed";
          ctx.beginPath();
          ctx.arc(p.x, p.y, 5 * px, 0, 2 * Math.PI);
          ctx.fill();
        };
        dot(r.origin);
        dot({ x: r.origin.x + r.a.x, y: r.origin.y + r.a.y });
        dot({ x: r.origin.x + r.b.x, y: r.origin.y + r.b.y });
      }
      const handle = this.drag?.type === "rapport" ? this.drag.part : null;
      const hover = !handle && !this.rapport.length && this.pointer ? this.rapportHandleAt(this.pointer) : null;
      // a side dragged or under the pointer: stronger
      const side = (SIDES as readonly string[]).includes(handle ?? hover ?? "") ? ((handle ?? hover) as Side) : null;
      if (r && side) {
        const [p, q] = sideOf(r, side);
        ctx.strokeStyle = "#7c3aed";
        ctx.lineWidth = 3.5 * px;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
      if (this.drag?.type === "rapport" && handle) {
        // what it snaps onto: the point, and the guides through it
        ctx.strokeStyle = "rgba(245, 158, 11, 0.9)";
        ctx.lineWidth = 1.5 * px;
        ctx.setLineDash([5 * px, 4 * px]);
        for (const g of this.drag.guides) {
          const k = g.segment ? 1 : 1e4 / Math.max(1e-9, Math.hypot(g.d.x, g.d.y)) * px;
          const from = g.segment ? g.p : { x: g.p.x - k * g.d.x, y: g.p.y - k * g.d.y };
          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(g.p.x + k * g.d.x, g.p.y + k * g.d.y);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        if (this.drag.snapped) ring(this.drag.snapped, "#f59e0b");
      } else if (!side) {
        const base = handle === "a" || handle === "b" ? r?.origin : handle ? undefined : this.rapport[0];
        const near = this.pointer && this.rapportPoint(this.pointer, this.alt, base);
        if (near?.snapped && (handle || !hover || this.rapport.length)) ring(near.at, "#f59e0b");
      }
      // the seam: loose ends of the bands, green where a copy goes on, red where not
      if (r) for (const end of seamOf(doc)) {
        ctx.fillStyle = end.joined ? "#16a34a" : "#dc2626";
        ctx.beginPath();
        if (end.joined) ctx.arc(end.at.x, end.at.y, 4 * px, 0, 2 * Math.PI);
        else ctx.rect(end.at.x - 4 * px, end.at.y - 4 * px, 8 * px, 8 * px);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  status(): string {
    if (this.tool === "rapport") {
      const seam = this.history.current.rapport ? seamOf(this.doc) : [];
      const open = seam.filter((e) => !e.joined).length;
      const seamText = seam.length ? ` · Naht: ${open ? `${open} von ${seam.length} losen Enden ohne Fortsetzung (rot)` : `alle ${seam.length} losen Enden setzen sich fort (grün)`}` : "";
      if (this.drag?.type === "rapport") {
        const side = (SIDES as readonly string[]).includes(this.drag.part);
        return `Rapport einpassen: ${side ? "die Seite verschiebt sich parallel und rastet ein, wo sie durch eine Ecke oder ein Bandende geht (orange)" : "rastet ein an Ecken, wo die Kopie eine Ecke genau auf eine des Mosaiks legt, wo eine Seite durch ein loses Bandende läuft und auf Kachelkanten (orange)"} · die Kopien folgen · Alt: frei${seamText}`;
      }
      const step = ["den Ursprung", "das Ende der ersten Verschiebung", "das Ende der zweiten Verschiebung"][this.rapport.length];
      const fit = this.history.current.rapport && !this.rapport.length ? `Ecken und Seiten des Rapports ziehen passt ihn ein${seamText} · oder neu: ` : "";
      return `Rapport: ${fit}${step} anklicken – irgendwo; rastet ein an Ecken${this.rapport.length ? " und wo die Kopie eine Ecke genau auf eine des Mosaiks legt" : ""} (orange), Alt: frei · der Rapport wiederholt das Mosaik um die zwei Verschiebungen · Esc bricht ab`;
    }
    const n = this.selected.length;
    const doc = this.history.current;
    if (!doc.library.length && !doc.bands.length && !doc.tileGroups?.length && !doc.bandGroups?.length) return "Mosaik: erst Kacheln oder Bänder laden (Datei → Kacheln und Bänder laden …, oder hierher ziehen), dann aus der Bibliothek rechts ins Bild ziehen";
    if (n) return `${n === 1 ? this.selected[0] : `${n} Kacheln`} ausgewählt: ziehen verschiebt, nahe an einer anderen Kachel rastet sie ein · R dreht um 15° (Shift: zurück), S spiegelt · ⌘D verdoppelt · Entf löscht`;
    return "Kacheln aus der Bibliothek rechts ins Bild ziehen; nahe an einer anderen rasten sie ein, Ecke auf Ecke und Kante an Kante · Klick wählt aus · leere Fläche ziehen verschiebt die Ansicht";
  }

  /** The frame to fit the view to. */
  bounds(): { x: number; y: number; w: number; h: number } | null {
    const doc = this.history.current;
    return mosaicBounds(doc) ?? tileBounds([...doc.library, ...(doc.tileGroups ?? []).flatMap((g) => g.tiles)]) ?? bandBounds([...doc.bands, ...(doc.bandGroups ?? []).flatMap((g) => g.lines)]);
  }

  // --- panel -------------------------------------------------------------------------

  /** The library (tiles to drag in) and the rapport; rebuilt when the mosaic changes. */
  renderPanel(): void {
    const doc = this.history.current;
    if (this.listed === doc) return;
    this.listed = doc;
    // Each item a button with a small picture; a composite one shows all its parts.
    const button = (id: string, b: { x: number; y: number; w: number; h: number }, paths: string, title: string): HTMLButtonElement => {
      const m = 0.08 * Math.max(b.w, b.h, 1e-9);
      const item = Object.assign(document.createElement("button"), { className: "library-tile", title });
      item.innerHTML = `<svg viewBox="${b.x - m} ${b.y - m} ${b.w + 2 * m} ${b.h + 2 * m}" width="56" height="56">${paths}</svg><span>${id}</span>`;
      item.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.carry(id, b, e);
      });
      return item;
    };
    const tileTile = (ts: Tile[], b: { w: number; h: number }): string => ts.map((t) => `<path d="${tilePath(t)}" fill="${t.look.fill ?? "none"}" stroke="${t.look.stroke ?? "none"}" stroke-width="${(1.5 * Math.max(b.w, b.h)) / 56}"/>`).join("");
    const bandTile = (ls: BandLine[], b: { w: number; h: number }): string => ls.map((l) => `<path d="${bandPath(l)}" fill="none" stroke="#7c3aed" stroke-width="${(2.5 * Math.max(b.w, b.h, 1e-9)) / 56}" stroke-linecap="round"/>`).join("");
    const items = [
      ...doc.library.map((t) => {
        const b = tileBounds([t])!;
        return button(t.id, b, tileTile([t], b), `${t.id}: ins Bild ziehen`);
      }),
      ...(doc.tileGroups ?? []).map((g) => {
        const b = tileBounds(g.tiles)!;
        return button(g.id, b, tileTile(g.tiles, b), `${g.id}, zusammengesetzt aus ${g.tiles.length} Kacheln: ins Bild ziehen`);
      }),
    ];
    const bandItems = [
      ...doc.bands.map((l) => {
        const b = bandBounds([l])!;
        return button(l.id, b, bandTile([l], b), `${l.id}: ins Bild ziehen`);
      }),
      ...(doc.bandGroups ?? []).map((g) => {
        const b = bandBounds(g.lines)!;
        return button(g.id, b, bandTile(g.lines, b), `${g.id}, zusammengesetzt aus ${g.lines.length} Linien: ins Bild ziehen`);
      }),
    ];
    items.push(...bandItems);
    const library = Object.assign(document.createElement("div"), { className: "library" });
    library.append(...items);
    const r = doc.rapport;
    const len = (v: Vec): string => Math.hypot(v.x, v.y).toFixed(1);
    this.panel.replaceChildren(
      Object.assign(document.createElement("h2"), { textContent: "Bibliothek" }),
      items.length ? library : Object.assign(document.createElement("p"), { className: "info", textContent: "Noch nichts: Datei → »Kacheln und Bänder der Parkettierung übernehmen«, oder gespeicherte laden (».tile.svg«, ».band.svg«)." }),
      ...this.bandPanel(doc),
      Object.assign(document.createElement("h2"), { textContent: "Rapport" }),
      Object.assign(document.createElement("p"), {
        className: "info",
        textContent: r ? `Verschiebungen ${len(r.a)} und ${len(r.b)} lang; mit dem Werkzeug Rapport (T) an seinen Punkten ziehen oder neu festlegen.` : "Noch keiner: mit dem Werkzeug Rapport (T) drei Punkte anklicken – Ursprung und die Enden zweier Verschiebungen.",
      }),
    );
  }

  /** The look of the bands and the interlace, where the mosaic has band lines. */
  private bandPanel(doc: MosaicDoc): HTMLElement[] {
    if (!doc.bands.length && !doc.bandGroups?.length) return [];
    const look = bandLookOf(doc);
    const set = (change: (l: BandLook) => BandLook): void => this.history.apply({ ...this.history.current, bandLook: change(bandLookOf(this.history.current)) });
    const colour = (value: string | null, fallback: string, title: string, put: (c: string | null) => void): HTMLElement => {
      const box = Object.assign(document.createElement("span"), { className: "tile-colour" });
      const input = Object.assign(document.createElement("input"), { type: "color", value: value ?? fallback, title });
      input.addEventListener("change", () => put(input.value));
      const off = Object.assign(document.createElement("button"), { textContent: "∅", title: value ? `${title}: keine` : `${title}: wieder an` });
      off.setAttribute("aria-pressed", String(!value));
      off.addEventListener("click", () => put(value ? null : input.value));
      box.classList.toggle("off", !value);
      box.append(input, off);
      return box;
    };
    const number = (value: number, title: string, put: (v: number) => void): HTMLLabelElement => {
      const input = Object.assign(document.createElement("input"), { type: "number", value: String(+value.toFixed(3)), min: "0", step: "any", className: "band-number" });
      input.addEventListener("change", () => {
        const v = Number(input.value);
        if (Number.isFinite(v) && v >= 0) put(v);
      });
      const label = Object.assign(document.createElement("label"), { className: "row", title });
      label.append(title + " ", input);
      return label;
    };
    const row = Object.assign(document.createElement("div"), { className: "tile-look" });
    row.append(colour(look.fill, "#fef3c7", "Band", (fill) => set((l) => ({ ...l, fill }))), colour(look.edge, "#1c1917", "Ränder", (edge) => set((l) => ({ ...l, edge }))));
    const alternate = Object.assign(document.createElement("button"), { textContent: "Abwechselnd flechten", title: "An jeder Kreuzung des Rapports so entscheiden, dass oben und unten entlang jedes Bandes abwechseln – ein Vorschlag, den Klicks auf Kreuzungen ändern" });
    alternate.addEventListener("click", () => this.history.apply(withAlternation(this.history.current)));
    return [
      Object.assign(document.createElement("h2"), { textContent: "Bänder" }),
      row,
      number(look.width, "Breite", (width) => width > 0 && set((l) => ({ ...l, width }))),
      number(look.edgeWidth, "Rand", (edgeWidth) => set((l) => ({ ...l, edgeWidth }))),
      Object.assign(document.createElement("p"), { className: "info", textContent: `Wo Bänder sich kreuzen, liegt eines oben. ${doc.choices.length === 0 ? "Noch überall nach der Grundregel" : doc.choices.length === 1 ? "An 1 Kreuzung von Hand gewählt" : `An ${doc.choices.length} Kreuzungen von Hand gewählt`}; ein Klick auf eine Kreuzung legt das andere Band oben, an allen ihren Kopien.` }),
      alternate,
    ];
  }

  // --- files -------------------------------------------------------------------------

  /** Add the tiles of a ».tile.svg«, or the bands of a ».band.svg«, to the library. */
  /** How many items the library has, and how many of them lie in the mosaic. */
  get libraryCount(): { all: number; placed: number } {
    const doc = this.history.current;
    const items = [...doc.library, ...doc.bands, ...(doc.tileGroups ?? []), ...(doc.bandGroups ?? [])];
    const used = new Set(doc.placements.map((p) => p.item));
    return { all: items.length, placed: items.filter((t) => used.has(t.id)).length };
  }

  /** Empty the library, but for the items placed in the mosaic; undoable. */
  clearLibrary(): void {
    this.history.apply(withLibraryCleared(this.history.current));
  }

  /** Add tiles and bands (as the Parkettierung has them now) to the library; undoable. */
  takeIn(items: { tiles: Tile[]; bands: BandLine[]; tileGroups: TileGroup[]; bandGroups: BandGroup[] }): void {
    this.history.apply(withLibrary(this.history.current, items).mosaic);
  }

  async loadTiles(file: File): Promise<void> {
    const text = await file.text();
    const items = isBandFile(file.name) || /id=["']tiler-bands["']/.test(text) ? (({ lines, groups }) => ({ bands: lines, bandGroups: groups }))(readBands(text)) : (({ tiles, groups }) => ({ tiles, tileGroups: groups }))(readTiles(text));
    this.history.apply(withLibrary(this.history.current, items).mosaic);
  }

  async save(): Promise<void> {
    const doc = this.history.current;
    if (!doc.placements.length) throw new Error("Das Mosaik ist leer.");
    const saved = await saveFile(new Blob([mosaicSvg(doc, { title: `Mosaik ${this.currentName}` })], { type: "image/svg+xml" }), { name: this.currentName, ending: ".mosaic.svg", description: "tiler-Mosaik (SVG)" });
    if (saved) this.currentName = saved.replace(/(\.mosaic)?\.svg$/i, "");
  }

  async open(file: File): Promise<void> {
    this.history.apply(readMosaic(await file.text()));
    this.currentName = file.name.replace(/(\.mosaic)?\.svg$/i, "");
  }

  /**
   * Export as SVG or PNG: the rapport (`rapport`: the mosaic with its copies around, cut to the bounds of the cell – for a
   * rectangular rapport a seamless tile), or the mosaic as it is (with the copies, where they are shown).
   */
  async export(what: "rapport" | "mosaic", format: "svg" | "png"): Promise<void> {
    const doc = this.history.current;
    if (!doc.placements.length) throw new Error("Das Mosaik ist leer.");
    if (what === "rapport" && !doc.rapport) throw new Error("Noch kein Rapport festgelegt.");
    let svg: string;
    if (what === "rapport") {
      const { origin: o, a, b } = doc.rapport!;
      const xs = [o.x, o.x + a.x, o.x + b.x, o.x + a.x + b.x];
      const ys = [o.y, o.y + a.y, o.y + b.y, o.y + a.y + b.y];
      const frame = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      svg = mosaicSvg(doc, { title: `Rapport ${this.currentName}`, repeat: 3, frame });
    } else svg = mosaicSvg(doc, { title: `Mosaik ${this.currentName}`, repeat: doc.rapport && this.showCopies ? 2 : 0 });
    const name = `${this.currentName}.${what === "rapport" ? "rapport" : "mosaik"}`;
    const description = `${what === "rapport" ? "Rapport" : "Mosaik"} als ${format.toUpperCase()}`;
    if (format === "svg") {
      await saveFile(new Blob([svg], { type: "image/svg+xml" }), { name, ending: ".svg", description });
      return;
    }
    const png = await rasterize(svg, 2048);
    await saveFile(png, { name, ending: ".png", description });
  }
}

/** The inverse of a motion that keeps lengths. */
function invert(m: Motion): Motion {
  const det = m.a * m.d - m.b * m.c;
  const [a, b, c, d] = [m.d / det, -m.b / det, -m.c / det, m.a / det];
  return { a, b, c, d, e: -(a * m.e + c * m.f), f: -(b * m.e + d * m.f) };
}

let hitCanvas: CanvasRenderingContext2D | null = null;
/** A context for point-in-path tests (no transform). */
function hitContext(): CanvasRenderingContext2D {
  return (hitCanvas ??= document.createElement("canvas").getContext("2d")!);
}

/** An SVG document as a PNG, its larger side `max` pixels. */
function rasterize(svg: string, max: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = max / Math.max(img.naturalWidth, img.naturalHeight);
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("Das Bild ließ sich nicht erzeugen."))), "image/png");
    };
    img.onerror = () => reject(new Error("Das Bild ließ sich nicht erzeugen."));
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  });
}

/** The mosaic in a ».mosaic.svg« document; throws an Error with a message for the user. */
export function readMosaic(text: string): MosaicDoc {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const json = doc.getElementById("tiler-mosaic")?.textContent;
  if (!json) throw new Error("Die Datei enthält kein Mosaik (erwartet: ein mit tiler gespeichertes »name.mosaic.svg«).");
  let data: unknown = null;
  try {
    data = JSON.parse(json);
  } catch {
    /* reported below */
  }
  const parsed = parseMosaic(data);
  if (!parsed.ok) throw new Error("Das Mosaik in der Datei ist beschädigt.");
  return parsed.mosaic;
}

export const isMosaicFile = (name: string): boolean => /\.mosaic\.svg$/i.test(name);


