/**
 * Tiles in the view Parkettierung: drawn on the orbifold spread over the
 * plane, as closed outlines of segments and circular arcs whose corners snap
 * to the motif and the patch in any copy (snap.ts) – or to corners of tiles
 * already made. A tile may reach over several copies. Whether tiles fit
 * together is the user's business; the view Mosaik shows it.
 *
 * The tiles of the view form one set (core/tile), with its own history, kept
 * in the browser and saved as a ».tile.svg« file.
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

const STORAGE_KEY = "tiler.tiles";
const HIT_PX = 10;

export type TileTool = "select" | "tile";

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
  readonly history = new History<TileSet>(restore() ?? emptyTileSet());
  tool: TileTool = "select";
  private selected: string[] = [];
  private chain: Chain | null = null;
  private patch: Patch | null = null;
  private geo: MotifGeometry | null = null;
  private pointer: Point | null = null;
  private scale = 1;
  private currentName = "kacheln";
  private listed: TileSet | null = null;
  private listedSelection: string[] = [];

  constructor(
    private readonly panel: HTMLElement,
    private readonly changed: () => void,
  ) {
    this.history.subscribe((set) => {
      this.selected = this.selected.filter((id) => set.tiles.some((t) => t.id === id));
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(set));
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
    return this.history.current.tiles;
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
    return this.tiles.flatMap((t) => t.corners);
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
    const set = this.history.current;
    const tile: Tile = { id: nextTileId(set), corners: chain.corners, edges: chain.edges, look: defaultLook() };
    this.history.apply({ ...set, tiles: [...set.tiles, tile] });
    this.selected = [tile.id];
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
      const id = this.tileAt(at);
      this.selected = id ? (shift ? (this.selected.includes(id) ? this.selected.filter((x) => x !== id) : [...this.selected, id]) : [id]) : shift ? this.selected : [];
    } else {
      const a = this.aim(at, alt);
      if (a.refused || !a.next) return;
      if (a.closed) {
        this.chain = null;
        this.addTile(a.next);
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
    const set = this.history.current;
    if (!this.selected.length) return;
    this.history.apply({ ...set, tiles: set.tiles.filter((t) => !this.selected.includes(t.id)) });
  }

  selectAll(): void {
    this.selected = this.tiles.map((t) => t.id);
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
    if (this.tool === "tile" && this.pointer) {
      const aim = this.aim(this.pointer, alt);
      const chain = aim.next && !aim.closed ? aim.next : this.chain;
      const shown = aim.closed && aim.next ? aim.next : chain;
      if (shown && shown.corners.length) {
        // The edges so far (and the one the click would add), as a draft.
        const draft: Tile = { id: "draft", corners: shown.corners, edges: aim.closed ? shown.edges : [...shown.edges, { kind: "segment" }], look: defaultLook() };
        const open = new Path2D(tilePath(draft).replace(/Z$/, ""));
        if (aim.closed) {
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
        ? `${n === 1 ? this.selected[0] : `${n} Kacheln`} ausgewählt: Farben rechts unter »Kacheln« · Entf löscht · Shift-Klick ergänzt · Ziehen verschiebt die Ansicht`
        : "Klick in eine Kachel wählt sie aus · M zeichnet eine Kachel · Ziehen verschiebt die Ansicht · Scrollen verschiebt, ⌘+Scrollen zoomt";
    }
    const aim = this.pointer ? this.aim(this.pointer, alt) : null;
    const where = aim?.circle ? "Kreis: die nächste Kante wird ein Bogen darauf" : aim?.snapped ? "rastet ein" : alt ? "frei (Alt)" : "frei – keine Ecke des Motivs in der Nähe";
    if (!this.chain) return `Kachel: erste Ecke anklicken (${where}) · Alt: ohne Einrasten · Esc legt das Werkzeug weg`;
    const n = this.chain.corners.length;
    const via = this.chain.via ? " · Bogen: jetzt die nächste Ecke auf dem Kreis, die Seite des Klicks auf den Kreis gilt" : "";
    if (aim?.refused) return `Kachel mit ${n} Ecken · ${aim.refused}${via} · Esc bricht ab`;
    return `Kachel mit ${n} Ecken · nächste Ecke (${where}), ein Kreis durch die letzte Ecke für einen Bogen; zurück am Anfang ist sie fertig (Eingabetaste schliesst mit einer Strecke) · ⌫ nimmt die letzte Ecke zurück · Esc bricht ab${via}`;
  }

  // --- panel -------------------------------------------------------------------------

  /** The list of tiles with their looks (rebuilt only when tiles or selection change). */
  renderPanel(): void {
    const set = this.history.current;
    if (this.listed === set && this.listedSelection === this.selected) return;
    this.listed = set;
    this.listedSelection = this.selected;
    const restyle = (id: string, change: (l: TileLook) => TileLook): void => {
      const ids = this.selected.includes(id) ? this.selected : [id];
      const now = this.history.current;
      this.history.apply({ ...now, tiles: now.tiles.map((t) => (ids.includes(t.id) ? { ...t, look: change(t.look) } : t)) });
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
    this.panel.replaceChildren(
      Object.assign(document.createElement("h2"), { textContent: "Kacheln" }),
      ...(rows.length ? [list] : [Object.assign(document.createElement("p"), { className: "info", textContent: "Noch keine Kacheln: mit dem Werkzeug »Kachel« (M) reihum Ecken anklicken." })]),
    );
  }

  // --- files -------------------------------------------------------------------------

  /** Save the set as »name.tile.svg«. */
  async save(): Promise<void> {
    const set = this.history.current;
    if (!set.tiles.length) throw new Error("Noch keine Kacheln.");
    const saved = await saveFile(new Blob([tilesSvg(set, `Kacheln ${this.currentName}`)], { type: "image/svg+xml" }), `${this.currentName}.tile.svg`, {
      description: "tiler-Kacheln (SVG)",
      accept: { "image/svg+xml": [".svg"] },
    });
    if (saved) this.currentName = saved.replace(/(\.tile)?\.svg$/i, "");
  }

  /** Open a ».tile.svg«: its tiles replace the set (undoable). Throws an Error with a message for the user. */
  async open(file: File): Promise<void> {
    this.history.apply(readTiles(await file.text()));
    this.currentName = file.name.replace(/(\.tile)?\.svg$/i, "");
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

function restore(): TileSet | null {
  try {
    const parsed = parseTiles(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"));
    return parsed.ok ? parsed.set : null;
  } catch {
    return null;
  }
}
