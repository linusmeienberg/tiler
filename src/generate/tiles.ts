/**
 * Tiles in the view Parkettierung: drawn on the orbifold spread over the
 * plane, as closed outlines of segments and circular arcs whose corners snap
 * to the motif and the patch in any copy (snap.ts) – or to corners of tiles
 * already made. A tile may reach over several copies. Whether tiles fit
 * together is the user's business; the view Mosaik shows it.
 *
 * Bands are drawn the same way, open or closed, with a width; where they
 * cross, a click turns which one lies over (core/band).
 *
 * The tiles and the bands of the view form one set each (core/tile,
 * core/band), with one history for both, kept in the browser and saved as
 * ».tile.svg« and ».band.svg« files.
 */
import { arcThrough, defaultLook, emptyTileSet, nextTileId, parseTiles, tileContains, tilePath, tilesSvg, type Tile, type TileEdge, type TileLook, type TileSet } from "../core/tile";
import type { Point } from "../geometry/isometry";
import { dist } from "../geometry/polygon";
import type { Patch } from "../groups/patch";
import type { View } from "../geometry/view";
import { History } from "../shared/history";
import { saveFile } from "../shared/savefile";
import { circleNear, cornerNear, motifGeometry, type Circle, type MotifGeometry } from "./snap";
import type { Primitives } from "../analysis/primitives";
import { drawBandSet } from "./banddraw";
import { bandDistance, bandsSvg, defaultBandLook, emptyBandSet, nextBandId, parseBands, withCrossingTurned, type Band, type BandLook, type BandSet } from "../core/band";
import { sizeOf } from "../groups/patch";

const STORAGE_KEY = "tiler.tiles";
const BANDS_KEY = "tiler.bands";

/** What the view makes: its tiles and its bands, with one history. */
export interface Work {
  tiles: TileSet;
  bands: BandSet;
}
const HIT_PX = 10;

export type TileTool = "select" | "tile" | "band";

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

const LINES: [TileLook["line"], string][] = [
  ["solid", "━━"],
  ["dashed", "╍╍"],
  ["dotted", "┅┅"],
];

export class TileEditor {
  readonly history = new History<Work>({ tiles: restore() ?? emptyTileSet(), bands: restoreBands() ?? emptyBandSet() });
  /** The width of the next band (follows the size of the orbifold until one is changed). */
  private bandWidth: number | null = null;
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

  constructor(
    private readonly panel: HTMLElement,
    private readonly changed: () => void,
  ) {
    this.history.subscribe((work) => {
      this.selected = this.selected.filter((id) => work.tiles.tiles.some((t) => t.id === id) || work.bands.bands.some((b) => b.id === id));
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
  }

  get tiles(): Tile[] {
    return this.history.current.tiles.tiles;
  }

  get bands(): Band[] {
    return this.history.current.bands.bands;
  }

  private widthOfBand(): number {
    return this.bandWidth ?? (this.patch ? sizeOf(this.patch) / 25 : 4);
  }

  get selectedCount(): number {
    return this.selected.length;
  }

  setTool(tool: TileTool): void {
    this.tool = tool;
    this.chain = null;
    this.changed();
  }

  // --- the tile tool -------------------------------------------------------------------

  private radius(): number {
    return HIT_PX / this.scale;
  }

  private cornersOfTiles(): Point[] {
    return [...this.tiles.flatMap((t) => t.corners), ...this.bands.flatMap((b) => b.corners)];
  }

  /** What a click at `at` would do; `free`: corners need not snap (Alt held). */
  private aim(at: Point, free: boolean): Aim {
    const chain = this.chain ?? { corners: [], edges: [] };
    const last = chain.corners[chain.corners.length - 1];
    const snappedTo = free || !this.geo || !this.patch ? null : cornerNear(this.geo, this.patch, at, this.radius(), this.cornersOfTiles());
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
    } else if (same(corner, last)) return { ...none, refused: "Das ist die letzte Ecke" };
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

  /** A band along the chain: closed if it came back to its first corner. */
  private addBand(chain: Chain, closed: boolean): void {
    const work = this.history.current;
    const band: Band = { id: nextBandId(work.bands), corners: chain.corners, edges: chain.edges, closed, look: defaultBandLook(this.widthOfBand()) };
    this.history.apply({ ...work, bands: { ...work.bands, bands: [...work.bands.bands, band] } });
    this.selected = [band.id];
  }

  /** What the tool makes of a chain come back to its start. */
  private finish(chain: Chain): void {
    if (this.tool === "band") this.addBand(chain, true);
    else this.addTile(chain);
  }

  /** The band whose center line passes nearest, within its width (and reach). */
  private bandAt(at: Point): string | null {
    let best: string | null = null;
    let reach = Infinity;
    for (const b of this.bands) {
      const d = bandDistance(b, at);
      if (d <= b.look.width / 2 + this.radius() && d < reach) [best, reach] = [b.id, d];
    }
    return best;
  }

  /** The topmost tile at a location. */
  private tileAt(at: Point): string | null {
    for (let i = this.tiles.length - 1; i >= 0; i--) if (tileContains(this.tiles[i], at)) return this.tiles[i].id;
    return null;
  }

  // --- input -------------------------------------------------------------------------

  /** A click (pointer down without dragging) at `at`, in pattern coordinates; `scale`: screen pixels per unit. */
  click(at: Point, scale: number, shift: boolean, alt: boolean): void {
    this.scale = scale;
    if (this.tool === "select") {
      // A crossing turns over; otherwise a band or a tile is picked.
      const bands = this.history.current.bands;
      const turned = withCrossingTurned(bands, at, this.radius());
      if (turned !== bands) {
        this.history.apply({ ...this.history.current, bands: turned });
        return;
      }
      const id = this.bandAt(at) ?? this.tileAt(at);
      this.selected = id ? (shift ? (this.selected.includes(id) ? this.selected.filter((x) => x !== id) : [...this.selected, id]) : [id]) : shift ? this.selected : [];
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
      // Close it with a segment back to the first corner.
      const closing = this.aim(this.chain.corners[0], true);
      if (closing.closed && closing.next) {
        this.chain = null;
        this.addTile(closing.next);
      }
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
      tiles: { ...work.tiles, tiles: work.tiles.tiles.filter((t) => !gone.has(t.id)) },
      bands: { ...work.bands, bands: work.bands.bands.filter((b) => !gone.has(b.id)), choices: work.bands.choices.filter((c) => !gone.has(c.over.band)) },
    });
  }

  selectAll(): void {
    this.selected = [...this.tiles.map((t) => t.id), ...this.bands.map((b) => b.id)];
    this.changed();
  }

  undo(): void {
    this.chain = null;
    this.history.undo();
  }

  redo(): void {
    this.chain = null;
    this.history.redo();
  }

  // --- drawing -----------------------------------------------------------------------

  /** Draw the tiles, the tile begun and what the pointer aims at onto the canvas over the plane. */
  draw(ctx: CanvasRenderingContext2D, view: View, dpr: number, alt: boolean): void {
    this.scale = view.scale;
    const px = 1 / view.scale; // one screen pixel in pattern units
    ctx.save();
    ctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    for (const t of this.tiles) {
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
    drawBandSet(ctx, this.history.current.bands, px, this.selected);
    if (this.tool !== "select" && this.pointer) {
      const aim = this.aim(this.pointer, alt);
      const chain = aim.next && !aim.closed ? aim.next : this.chain;
      const shown = aim.closed && aim.next ? aim.next : chain;
      if (shown && shown.corners.length) {
        // The edges so far (and the one the click would add), as a draft.
        const draft: Tile = { id: "draft", corners: shown.corners, edges: aim.closed ? shown.edges : [...shown.edges, { kind: "segment" }], look: defaultLook() };
        const open = new Path2D(tilePath(draft).replace(/Z$/, ""));
        if (this.tool === "band") {
          // The band as it would be, faint, under its center line.
          ctx.strokeStyle = "rgba(234, 88, 12, 0.25)";
          ctx.lineWidth = this.widthOfBand();
          ctx.stroke(aim.closed ? new Path2D(tilePath(draft)) : open);
        }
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

  /** The status line. */
  status(alt: boolean): string {
    if (this.tool === "select") {
      const n = this.selected.length;
      return n
        ? `${n === 1 ? this.selected[0] : `${n} ausgewählt`}: Aussehen rechts unter »Kacheln« und »Bänder« · Entf löscht · Shift-Klick ergänzt · Ziehen verschiebt die Ansicht`
        : "Klick wählt eine Kachel oder ein Band aus, ein Klick auf eine Kreuzung legt das andere Band nach oben · M zeichnet eine Kachel, N ein Band · Ziehen verschiebt die Ansicht";
    }
    const aim = this.pointer ? this.aim(this.pointer, alt) : null;
    const where = aim?.circle ? "Kreis: die nächste Kante wird ein Bogen darauf" : aim?.snapped ? "rastet ein" : alt ? "frei (Alt)" : "frei – keine Ecke des Motivs in der Nähe";
    const what = this.tool === "band" ? "Band" : "Kachel";
    if (!this.chain) return `${what}: erste Ecke anklicken (${where}) · Alt: ohne Einrasten · Esc legt das Werkzeug weg`;
    const n = this.chain.corners.length;
    const via = this.chain.via ? " · Bogen: jetzt die nächste Ecke auf dem Kreis, die Seite des Klicks auf den Kreis gilt" : "";
    if (aim?.refused) return `${what} mit ${n} Ecken · ${aim.refused}${via} · Esc bricht ab`;
    if (this.tool === "band") return `Band mit ${n} Ecken · nächste Ecke (${where}), ein Kreis durch die letzte Ecke für einen Bogen; zurück am Anfang ist es ein geschlossenes Band, die Eingabetaste beendet es offen · ⌫ nimmt die letzte Ecke zurück · Esc bricht ab${via}`;
    return `Kachel mit ${n} Ecken · nächste Ecke (${where}), ein Kreis durch die letzte Ecke für einen Bogen; zurück am Anfang ist sie fertig (Eingabetaste schliesst mit einer Strecke) · ⌫ nimmt die letzte Ecke zurück · Esc bricht ab${via}`;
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
      this.history.apply({ ...now, tiles: { ...now.tiles, tiles: now.tiles.tiles.map((t) => (ids.includes(t.id) ? { ...t, look: change(t.look) } : t)) } });
    };
    const restyleBand = (id: string, change: (l: BandLook) => BandLook): void => {
      const ids = this.selected.includes(id) ? this.selected : [id];
      const now = this.history.current;
      this.history.apply({ ...now, bands: { ...now.bands, bands: now.bands.bands.map((b) => (ids.includes(b.id) ? { ...b, look: change(b.look) } : b)) } });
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
    const rows = set.tiles.map((t) => {
      const li = document.createElement("li");
      li.dataset.id = t.id;
      li.classList.toggle("selected", this.selected.includes(t.id));
      const arcs = t.edges.filter((e) => e.kind === "arc").length;
      li.append(Object.assign(document.createElement("b"), { textContent: t.id }), ` ${t.corners.length} Ecken${arcs ? `, ${arcs} ${arcs === 1 ? "Bogen" : "Bögen"}` : ""}`);
      const line = Object.assign(document.createElement("select"), { title: "Linientyp des Umrisses" });
      for (const [value, text] of LINES) line.append(new Option(text, value, false, value === t.look.line));
      line.addEventListener("change", () => restyle(t.id, (l) => ({ ...l, line: line.value as TileLook["line"] })));
      const look = Object.assign(document.createElement("div"), { className: "tile-look" });
      look.append(
        colour(t.look.fill, usual.fill!, "Füllung", (fill) => restyle(t.id, (l) => ({ ...l, fill }))),
        colour(t.look.stroke, usual.stroke!, "Umriss", (stroke) => restyle(t.id, (l) => ({ ...l, stroke }))),
        line,
      );
      li.append(look);
      li.addEventListener("click", (e) => {
        if ((e.target as Element).closest("input, select, button")) return;
        this.selected = e.shiftKey ? (this.selected.includes(t.id) ? this.selected.filter((x) => x !== t.id) : [...this.selected, t.id]) : [t.id];
        this.changed();
      });
      return li;
    });
    const list = Object.assign(document.createElement("ol"), { className: "tile-list" });
    list.append(...rows);
    const number = (value: number, title: string, set: (v: number) => void): HTMLInputElement => {
      const input = Object.assign(document.createElement("input"), { type: "number", value: String(+value.toFixed(3)), min: "0", step: "any", title, className: "band-number" });
      input.addEventListener("change", () => {
        const v = Number(input.value);
        if (Number.isFinite(v) && v >= 0) set(v);
      });
      return input;
    };
    const bandRows = work.bands.bands.map((b) => {
      const li = document.createElement("li");
      li.dataset.id = b.id;
      li.classList.toggle("selected", this.selected.includes(b.id));
      li.append(Object.assign(document.createElement("b"), { textContent: b.id }), ` ${b.closed ? "geschlossen" : "offen"}, ${b.corners.length} Ecken`);
      const look = Object.assign(document.createElement("div"), { className: "tile-look" });
      look.append(
        colour(b.look.fill, "#fef3c7", "Band", (fill) => restyleBand(b.id, (l) => ({ ...l, fill }))),
        colour(b.look.edge, "#1c1917", "Ränder", (edge) => restyleBand(b.id, (l) => ({ ...l, edge }))),
        number(b.look.width, "Breite des Bandes", (width) => {
          if (width > 0) {
            this.bandWidth = width;
            restyleBand(b.id, (l) => ({ ...l, width }));
          }
        }),
        number(b.look.edgeWidth, "Breite jedes Randes", (edgeWidth) => restyleBand(b.id, (l) => ({ ...l, edgeWidth }))),
      );
      li.append(look);
      li.addEventListener("click", (e) => {
        if ((e.target as Element).closest("input, select, button")) return;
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
      Object.assign(document.createElement("h2"), { textContent: "Bänder" }),
      ...(bandRows.length ? [bandList] : [Object.assign(document.createElement("p"), { className: "info", textContent: "Noch keine Bänder: mit dem Werkzeug »Band« (N) reihum Ecken anklicken." })]),
    );
  }

  // --- files -------------------------------------------------------------------------

  /** Save the tiles as »name.tile.svg«. */
  async save(): Promise<void> {
    const set = this.history.current.tiles;
    if (!set.tiles.length) throw new Error("Noch keine Kacheln.");
    const saved = await saveFile(new Blob([tilesSvg(set, `Kacheln ${this.currentName}`)], { type: "image/svg+xml" }), `${this.currentName}.tile.svg`, {
      description: "tiler-Kacheln (SVG)",
      accept: { "image/svg+xml": [".svg"] },
    });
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
    if (!set.bands.length) throw new Error("Noch keine Bänder.");
    const saved = await saveFile(new Blob([bandsSvg(set, `Bänder ${this.bandsName}`)], { type: "image/svg+xml" }), `${this.bandsName}.band.svg`, {
      description: "tiler-Bänder (SVG)",
      accept: { "image/svg+xml": [".svg"] },
    });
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
