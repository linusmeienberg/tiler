/**
 * The construction view: a sketch of points, lines and circles on an SVG of its
 * own, with its tools (ConstructTool). It holds the
 * sketch with its history and the interaction; all geometry is in core/construct.
 *
 * What a tool would make is shown as it would be: the sketch is extended at the
 * pointer and drawn, the new elements in the draft colour.
 */
import {
  appearance, apply, arcNear, bind, circlesThrough, clipLine, curveAt, defaultStyle, defaultTileStyle, detach, elementsAt, elementsIn, elementsOf, emptyConstruction, evaluate, evaluateShapes, frameAround,
  orders, pathData, procedureOf, prune, remove, removeTag, renameTag, shapesAt, shapesIn, shapesOf, tag, tagsOf, targetAt, untag,
  withArc, withCircle, withDependents, withIntersections, withLine, withPoint, withSegment, withTile,
  type Edge, type Id, type PointTarget, type Procedure, type ShapeValues, type Sketch, type Step, type Tag, type Tile, type TileStyle, type Values, type Vec,
} from "../core/construct";
import { toScreen, toWorld, zoomAt, type View } from "../geometry/view";
import { History } from "../shared/history";
import { createGroups, HELPERS, hiddenIn } from "./groups";
import { drawGraph, nodesIn, orderColor, updateGraph } from "./graphview";
import { drawShapes } from "./shapes";
import { autosaveSketch, forgetName, openSketch, restoreSketch, saveSketch } from "./files";

/** "select" is the default: pick elements, drag free points, draw a selection rectangle. */
export type ConstructTool = "select" | "point" | "line" | "circle" | "intersect" | "bind" | "apply" | "segment" | "arc" | "tile";
/** What can be done with the selected elements. */
export type ConstructAction = "prune" | "detach" | "hide";

/** How near the pointer has to be to a point or an intersection, and how far a press becomes a drag (pixels). */
const HIT_PX = 10;
const DRAG_PX = 4;

const EMPTY: Sketch = { construction: emptyConstruction(), placement: {}, style: defaultStyle() };

/** `moved`: false while it is still a click. */
type Drag = (
  | { type: "pan"; view: View }
  /** Free points being moved together. */
  | { type: "move"; ids: Id[]; sketch: Sketch }
  /** A selection rectangle from `start` to the pointer. */
  | { type: "rect" }
) & { start: Vec; moved: boolean };

/** A line or circle begun: the sketch with its first point `a`. `pressed`: where the pointer went down for it, until it is released. */
interface Draft {
  base: Sketch;
  a: Id;
  pressed: Vec | null;
}

/** An arc begun: its ends (points of `base`); the last click chooses among the arcs between them. */
interface ArcDraft {
  base: Sketch;
  from: Id;
  to: Id | null;
}

/** A tile begun: the corners passed so far, and the edges between them (all in `base`). */
interface Chain {
  base: Sketch;
  corners: Id[];
  edges: Id[];
  /** A circle through the last corner: the next edge is an arc on it, the one that passes `at`, where it was clicked. */
  via?: { on: Id; at: Vec };
}

/** What the view shows: the sketch as it would be after a click now, what that click aims at, and the elements to mark. */
interface Shown {
  sketch: Sketch;
  target: PointTarget | null;
  marked: Id[];
  /** The intersection tool on its second curve: the points of the two. */
  met?: Id[];
  /** Existing elements shown as a draft: those that would change. */
  changing?: Id[];
  /** Several elements lie under the pointer: which of them a click takes. */
  turn?: string;
  /** The binding tool on a target that is not possible. */
  refused?: boolean;
}

export class ConstructEditor {
  /** The graph is open: the drawing has the colours of its layers. */
  showGraph = false;
  private readonly svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  private readonly history = new History<Sketch>(restoreSketch() ?? EMPTY);
  private view: View | null = null;
  private size = { width: 0, height: 0 };
  private currentTool: ConstructTool = "select";
  private pointer: Vec | null = null;
  private drag: Drag | null = null;
  private draft: Draft | null = null;
  /** The first of two curves to intersect. */
  private curve: Id | null = null;
  /** The free point to bind; `pressed` as in Draft. */
  private binding: { id: Id; pressed: Vec | null } | null = null;
  /** The group the tool "apply" copies (the first one there is, if this one is not), and the points given so far; `base` has them. */
  private chosen: Tag | null = null;
  private applying: { base: Sketch; points: Id[] } | null = null;
  private arc: ArcDraft | null = null;
  private chain: Chain | null = null;
  /** The elements the actions apply to. */
  private selected: Id[] = [];
  /** The last click of the selection tool: at the same place again, it takes the next element lying there, unless the selection (`after`) has changed since. */
  private lastPick: { at: Vec; hits: string; id: Id; additive: boolean; before: Id[]; after: Id[] } | null = null;
  /** Where a range in the list starts: the row clicked last, and what was selected beside it. As in lastPick, only while the selection is still `after`. */
  private anchor: { id: Id; base: Id[]; after: Id[] } | null = null;
  private readonly renderGroups: (sketch: Sketch, selected: Id[]) => void;
  /** The action pointed at: what it would take is marked. */
  private offered: ConstructAction | null = null;
  private spaceDown = false;
  /** The element pointed at in the graph or in the list. */
  private pointedAt: Id | null = null;
  /** The elements in the rectangle being drawn in the graph. */
  private framed: Id[] = [];
  private listed: Sketch["construction"] | null = null;
  private graphed: Sketch["construction"] | null = null;
  private shapesListed: Sketch | null = null;
  /** The selection last scrolled to in the lists. */
  private scrolledTo: Id[] = [];

  /** `after`: the element in the stage it is placed behind; `list`, `graph`, `groups` and `shapes`: where the steps are listed and drawn as a graph, where their groups are, and the edges and tiles; `changed`: something has to be redrawn. */
  constructor(
    after: HTMLElement,
    private readonly list: HTMLElement,
    private readonly graph: SVGSVGElement,
    groups: HTMLElement,
    private readonly shapes: HTMLElement,
    private readonly changed: () => void,
  ) {
    this.svg.classList.add("construction");
    this.visible = false;
    after.after(this.svg);
    this.history.subscribe((sketch) => {
      this.cancel(); // what was begun is based on the sketch before
      this.selected = this.selected.filter((id) => elementsOf(sketch.construction).some((s) => s.id === id));
      autosaveSketch(sketch);
      changed();
    });
    this.listen();
    this.listenBeside();
    this.renderGroups = createGroups(groups, {
      assign: (name, member) => this.assign(name, member),
      restyle: (name, change) => {
        const now = this.history.current;
        const style = now.style ?? defaultStyle();
        this.history.apply({ ...now, style: { ...style, [name]: change(style[name] ?? { hidden: false }) } });
      },
      select: (name, additive) => {
        const members = elementsOf(this.history.current.construction).filter((s) => s.tags?.includes(name)).map((s) => s.id);
        this.tool = "select";
        this.selected = [...new Set([...(additive ? this.selected : []), ...members])];
        this.changed();
      },
      rename: (name, to) => {
        const { sketch, done } = renameTag(this.history.current, name, to);
        if (done) this.history.apply(sketch);
        return done;
      },
      dissolve: (name) => this.history.apply(removeTag(this.history.current, name)),
    });
  }

  private assign(name: Tag, member: boolean): void {
    const now = this.history.current;
    const style = now.style ?? defaultStyle();
    this.history.apply({
      ...now,
      construction: (member ? tag : untag)(now.construction, this.selected, name),
      style: tagsOf(now).includes(name) ? style : { ...style, [name]: { hidden: false } },
    });
  }

  /** Whether the action "hide" would show the selected elements: all of them are hidden helpers. */
  get showsAgain(): boolean {
    const { construction, style } = this.history.current;
    const steps = elementsOf(construction).filter((s) => this.selected.includes(s.id));
    return steps.length > 0 && !!style?.[HELPERS]?.hidden && steps.every((s) => s.tags?.includes(HELPERS));
  }

  /** The selected elements become helpers, and helpers are hidden; or they are no longer helpers. */
  private hidden(): Sketch {
    const now = this.history.current;
    if (this.showsAgain) return { ...now, construction: untag(now.construction, this.selected, HELPERS) };
    const style = now.style ?? defaultStyle();
    return { ...now, construction: tag(now.construction, this.selected, HELPERS), style: { ...style, [HELPERS]: { ...style[HELPERS], hidden: true } } };
  }

  /** Show or hide the group of helpers. */
  toggleHelpers(): void {
    const now = this.history.current;
    const style = now.style ?? defaultStyle();
    this.history.apply({ ...now, style: { ...style, [HELPERS]: { ...style[HELPERS], hidden: !style[HELPERS]?.hidden } } });
  }

  /** The groups that can be applied: all that make something, without the helpers. */
  get procedures(): Procedure[] {
    const now = this.history.current;
    return tagsOf(now)
      .filter((t) => t !== HELPERS)
      .map((t) => procedureOf(now.construction, t))
      .filter((p) => p.steps.length || p.shapes.length);
  }

  /** The one the tool applies. */
  get procedure(): Procedure | null {
    const all = this.procedures;
    return all.find((p) => p.group === this.chosen) ?? all[0] ?? null;
  }

  choose(group: Tag): void {
    this.chosen = group;
    this.tool = "apply";
  }

  /**
   * The procedure applied as if s were its next input. Inputs still to come are free points, placed as the original
   * has them (moved, and turned and scaled as soon as two are given). `sketch` null: not possible with this point.
   */
  private previewed(procedure: Procedure, s: Vec): { target: PointTarget; base: Sketch; points: Id[]; sketch: Sketch | null; ids: Record<Id, Id> } {
    const { base, points: given } = this.applying ?? { base: this.history.current, points: [] };
    const target = this.target(base, s);
    const next = withPoint(base, target);
    const points = [...given, next.id!];
    const values = evaluate(next.sketch.construction, next.sketch.placement);
    const at = (id: Id): Vec => {
      const v = values[id];
      return v?.kind === "point" ? v : { x: 0, y: 0 };
    };
    const from = procedure.inputs.map(at);
    const to = points.map(at);
    // The similarity from the first two inputs to their points: as complex numbers, z ↦ to₀ + m (z − from₀).
    let m = { x: 1, y: 0 };
    if (points.length > 1) {
      const [p, q] = [{ x: from[1].x - from[0].x, y: from[1].y - from[0].y }, { x: to[1].x - to[0].x, y: to[1].y - to[0].y }];
      const d = p.x * p.x + p.y * p.y;
      if (d > 0 && (q.x || q.y)) m = { x: (q.x * p.x + q.y * p.y) / d, y: (q.y * p.x - q.x * p.y) / d };
    }
    let sketch = next.sketch;
    const all = [...points];
    for (const f of from.slice(points.length)) {
      const z = { x: f.x - from[0].x, y: f.y - from[0].y };
      const made = withPoint(sketch, { kind: "free", at: { x: to[0].x + m.x * z.x - m.y * z.y, y: to[0].y + m.x * z.y + m.y * z.x } });
      sketch = made.sketch;
      all.push(made.id!);
    }
    const applied = apply(sketch, procedure, all);
    return { target, base: next.sketch, points, sketch: applied.ids && applied.sketch, ids: applied.ids ?? {} };
  }

  /** A click of the tool "apply": the next input. The last one, or `now`, completes the copy. */
  private giveInput(s: Vec, now = false): void {
    const { procedure } = this;
    if (!procedure) return;
    const { base, points, sketch, ids } = this.previewed(procedure, s);
    if (!sketch) return;
    if (!now && points.length < procedure.inputs.length) {
      this.applying = { base, points };
      return;
    }
    this.applying = null; // also where all of it was there already, and the history does not change
    this.history.apply(sketch);
    this.reveal(procedure.results.map((id) => ids[id]));
    this.pointer = null; // the next preview comes with the next movement, not on top of the copy
  }

  /** The elements with coordinates, as far as they can be aimed at: not those hidden, unless they are selected (and so shown). */
  private reachable(sketch: Sketch): Values {
    const values = evaluate(sketch.construction, sketch.placement);
    for (const id of hiddenIn(sketch)) if (!this.selected.includes(id)) values[id] = null;
    return values;
  }

  /** The edges and tiles that can be aimed at, as in `reachable`. */
  private reachableShapes(sketch: Sketch): ShapeValues {
    const values = evaluateShapes(sketch.construction, evaluate(sketch.construction, sketch.placement));
    for (const id of hiddenIn(sketch)) if (id in values && !this.selected.includes(id)) values[id] = null;
    return values;
  }

  /** Change the look of a tile, and of the other selected ones if it is selected. */
  private restyleTile(tile: Id, change: (style: TileStyle) => TileStyle): void {
    const now = this.history.current;
    const tiles = shapesOf(now.construction).tiles.map((t) => t.id);
    const ids = this.selected.includes(tile) ? this.selected.filter((id) => tiles.includes(id)) : [tile];
    const styles = Object.fromEntries(ids.map((id) => [id, change(now.tileStyles?.[id] ?? defaultTileStyle())]));
    this.history.apply({ ...now, tileStyles: { ...now.tileStyles, ...styles } });
  }

  /** The segment between two points. A line it needs that was not there is a helper: only the segment was asked for. */
  private segment(sketch: Sketch, from: Id, to: Id): { sketch: Sketch; id: Id | null } {
    const made = withSegment(sketch, from, to);
    const { construction } = made.sketch;
    const lines = construction.steps.slice(sketch.construction.steps.length).map((s) => s.id);
    return lines.length ? { ...made, sketch: { ...made.sketch, construction: tag(construction, lines, HELPERS) } } : made;
  }

  /** The arc tool at s: the sketch with what a click would add. `sketch` null: not possible there. */
  private arcAt(s: Vec): { target: PointTarget | null; sketch: Sketch | null; next: ArcDraft | null } {
    const base = this.arc?.base ?? this.history.current;
    const drawn = (from: Id, to: Id, sketch: Sketch): Sketch | null => {
      const arc = arcNear(sketch, from, to, toWorld(this.view!, s));
      return arc && withArc(sketch, arc.on, arc.from, arc.to).sketch;
    };
    if (this.arc?.to) return { target: null, sketch: drawn(this.arc.from, this.arc.to, base), next: null };
    const target = this.target(base, s);
    if (target.kind === "free") return { target, sketch: null, next: this.arc };
    const { sketch, id } = withPoint(base, target);
    if (!this.arc) return { target, sketch, next: { base: sketch, from: id!, to: null } };
    return { target, sketch: drawn(this.arc.from, id!, sketch), next: { base: sketch, from: this.arc.from, to: id! } };
  }

  /**
   * The tile tool at s (or at the point `corner`): a point goes on by a segment, an edge that is there by itself.
   * A circle through the last corner goes on by an arc on it, to the point that follows.
   * `sketch` null: not possible; `closed`: the tile is complete, and in `sketch`.
   */
  private chainAt(s: Vec, corner?: Id): { target: PointTarget | null; sketch: Sketch | null; next: Chain | null; closed: boolean } {
    const { base, corners, edges, via }: Chain = this.chain ?? { base: this.history.current, corners: [], edges: [] };
    const view = this.view!;
    const target: PointTarget = corner ? { kind: "existing", id: corner, at: s } : this.target(base, s);
    // A circle chosen already waits for a point; until then, another click on a circle chooses again.
    const over = corner || via || target.kind !== "free" ? null : shapesAt(this.reachableShapes(base), toWorld(view, s), HIT_PX / view.scale).edges[0];
    const refused = { target: over ? null : target, sketch: null, next: this.chain, closed: false };
    if (!corner && !over && target.kind === "free" && corners.length) {
      const at = toWorld(view, s);
      const through = circlesThrough(base, corners[corners.length - 1]);
      const others = base.construction.steps.map((x) => x.id).filter((id) => !through.includes(id));
      const on = curveAt(base.construction, this.reachable(base), at, HIT_PX / view.scale, others);
      if (on) return { target: null, sketch: base, next: { base, corners, edges, via: { on, at } }, closed: false };
      if (via) return refused;
    }
    let next: Chain;
    if (over) {
      const e = shapesOf(base.construction).edges.find((x) => x.id === over)!;
      let [way, passed] = [corners, edges];
      if (!way.length) next = { base, corners: [e.from, e.to], edges: [e.id] };
      else {
        // An edge at the beginning of the chain instead of its end: go around the other way.
        const meets = (id: Id): boolean => e.from === id || e.to === id;
        if (!meets(way[way.length - 1]) && meets(way[0])) [way, passed] = [[...way].reverse(), [...passed].reverse()];
        const last = way[way.length - 1];
        if (!meets(last) || passed.includes(e.id)) return refused;
        next = { base, corners: [...way, e.from === last ? e.to : e.from], edges: [...passed, e.id] };
      }
    } else {
      const p = withPoint(base, target);
      if (!corners.length) next = { base: p.sketch, corners: [p.id!], edges: [] };
      else {
        const last = corners[corners.length - 1];
        const arc = via && arcNear(p.sketch, last, p.id!, via.at, via.on);
        if (via && !arc) return refused;
        const made = arc ? withArc(p.sketch, arc.on, arc.from, arc.to) : this.segment(p.sketch, last, p.id!);
        if (!made.id || edges.includes(made.id)) return refused;
        next = { base: made.sketch, corners: [...corners, p.id!], edges: [...edges, made.id] };
      }
    }
    const end = next.corners[next.corners.length - 1];
    const before = next.corners.slice(0, -1);
    if (next.edges.length > 1 && end === before[0]) {
      const made = withTile(next.base, next.edges);
      return made.id ? { target: over ? null : target, sketch: made.sketch, next, closed: true } : refused;
    }
    return before.includes(end) ? refused : { target: over ? null : target, sketch: next.base, next, closed: false };
  }

  /** A click of the tile tool. */
  private extendChain(s: Vec, corner?: Id): void {
    const { sketch, next, closed } = this.chainAt(s, corner);
    if (!sketch) return;
    this.chain = closed ? null : next;
    if (closed) this.history.apply(sketch);
  }

  private clickArc(s: Vec): void {
    const { sketch, next } = this.arcAt(s);
    if (!sketch) return;
    this.arc = next;
    if (!next) this.history.apply(sketch);
  }

  /** Elements a tool came upon that are there but hidden: select them, which shows them. */
  private reveal(ids: Id[]): void {
    const hidden = hiddenIn(this.history.current);
    if (ids.some((id) => hidden.has(id))) this.selected = ids.filter((id) => hidden.has(id));
  }

  set visible(on: boolean) {
    this.svg.style.display = on ? "" : "none";
    this.cancel();
    this.spaceDown = false;
  }

  get tool(): ConstructTool {
    return this.currentTool;
  }

  set tool(t: ConstructTool) {
    this.cancel();
    this.currentTool = t;
    if (t === "apply") this.selected = []; // mostly the group just made: it would cover the preview
    this.changed();
  }

  selectAll(): void {
    this.tool = "select";
    const hidden = hiddenIn(this.history.current);
    this.selected = elementsOf(this.history.current.construction).map((s) => s.id).filter((id) => !hidden.has(id));
  }

  /** The result of an action on the selected elements. */
  private acted(action: ConstructAction): Sketch | null {
    if (!this.selected.length) return null;
    if (action === "hide") return this.hidden();
    const { sketch, done } = (action === "prune" ? prune : detach)(this.history.current, this.selected);
    return done ? sketch : null;
  }

  /** Why an action is not possible now; null: it is. */
  unavailable(action: ConstructAction): string | null {
    if (!this.selected.length) return "Erst Elemente auswählen: anklicken, ein Rechteck aufziehen, oder im Graphen oder in der Liste.";
    if (this.acted(action)) return null;
    return this.selected.every((id) => Object.hasOwn(this.history.current.placement, id))
      ? "Ausgewählt sind nur freie Punkte; sie hängen schon von nichts ab."
      : "Dabei würden Punkte frei, die in dieser Lage nicht existieren; sie hätten keinen Ort.";
  }

  act(action: ConstructAction): void {
    const next = this.acted(action);
    if (action === "hide" && !this.showsAgain) this.selected = []; // selected, they would still be seen
    this.offered = null;
    this.cancel();
    if (next) this.history.apply(next);
    this.changed();
  }

  /** Show what an action would do, while its button is pointed at. */
  offer(action: ConstructAction | null): void {
    this.offered = action;
    this.changed();
  }

  get isEmpty(): boolean {
    return this.history.current.construction.steps.length === 0;
  }

  undo(): void {
    // A line or circle begun is taken back first.
    if (this.draft || this.curve || this.binding || this.applying || this.arc || this.chain) this.cancel();
    else this.history.undo();
    this.changed();
  }

  redo(): void {
    this.cancel();
    this.history.redo();
  }

  /** An empty construction (undoable). */
  clear(): void {
    this.cancel();
    forgetName();
    if (!this.isEmpty) this.history.apply(EMPTY);
  }

  save(): Promise<void> {
    return saveSketch(this.history.current);
  }

  async open(file: File): Promise<void> {
    const sketch = await openSketch(file);
    this.cancel();
    this.history.apply(sketch);
    this.fit();
  }

  /** All of the construction in view. */
  fit(): void {
    const { width, height } = this.size;
    const { construction } = this.history.current;
    const f = frameAround(this.reachable(this.history.current), 0.1, this.reachableShapes(this.history.current));
    if (!f || f.w === 0 || f.h === 0 || construction.steps.length < 2) {
      const only = f ? { x: f.x + f.w / 2, y: f.y + f.h / 2 } : { x: 0, y: 0 };
      this.view = { scale: 1, ox: width / 2 - only.x, oy: height / 2 - only.y };
    } else {
      const scale = Math.min(width / f.w, height / f.h, 50);
      this.view = { scale, ox: width / 2 - (f.x + f.w / 2) * scale, oy: height / 2 - (f.y + f.h / 2) * scale };
    }
    this.changed();
  }

  handleKey(e: KeyboardEvent): void {
    const zoom = (factor: number): void => {
      if (this.view) this.view = zoomAt(this.view, { x: this.size.width / 2, y: this.size.height / 2 }, factor);
    };
    if (e.type === "keyup") {
      if (e.key === " ") this.spaceDown = false;
    } else if (e.key === " ") {
      e.preventDefault();
      this.spaceDown = true;
    } else if (e.key === "Escape") {
      if (this.draft || this.drag || this.curve || this.binding || this.applying || this.arc || this.chain) this.cancel();
      else if (this.currentTool === "select") this.selected = [];
      else this.tool = "select";
    } else if (e.key === "Enter" && this.currentTool === "apply") {
      if (this.pointer) this.giveInput(this.pointer, true);
    } else if (e.key === "Enter" && this.currentTool === "tile") {
      // Close it with a segment.
      if (this.chain) this.extendChain(this.pointer ?? { x: 0, y: 0 }, this.chain.corners[0]);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      this.act(e.shiftKey ? "detach" : "prune");
    } else if (e.key === "H" && e.shiftKey) this.toggleHelpers();
    else if (e.key === "h" || e.key === "H") this.act("hide");
    else if (e.key === "f" || e.key === "F") this.fit();
    else if (e.key === "+" || e.key === "=") zoom(1.25);
    else if (e.key === "-") zoom(0.8);
    this.changed();
  }

  // --- pointer ----------------------------------------------------------------------

  private cancel(): void {
    this.draft = null;
    this.drag = null;
    this.curve = null;
    this.binding = null;
    this.applying = null;
    this.arc = null;
    this.chain = null;
  }

  /**
   * What a click of the selection tool at s picks: the first of the elements there, and at the same place again the
   * next. With Shift, those not selected before take turns (all of them if every one is). null: nothing is there.
   */
  private pickAt(s: Vec, additive: boolean): { id: Id; hits: string; before: Id[]; position: number; of: number } | null {
    const now = this.history.current;
    const [at, radius] = [toWorld(this.view!, s), HIT_PX / this.view!.scale];
    const values = this.reachable(now);
    const elements = elementsAt(now.construction, values, at, radius);
    const shapes = shapesAt(this.reachableShapes(now), at, radius);
    // An edge lies on its line: it comes first. Tiles are below everything.
    const point = (id: Id): boolean => values[id]?.kind === "point";
    const ids = [...elements.filter(point), ...shapes.edges, ...elements.filter((id) => !point(id)), ...shapes.tiles];
    if (!ids.length) return null;
    const l = this.lastPick;
    const hits = [...ids].sort().join(" ");
    const again = l && l.after === this.selected && Math.hypot(l.at.x - s.x, l.at.y - s.y) < 5 && l.additive === additive && l.hits === hits;
    const before = additive ? (again ? l.before : this.selected) : [];
    const fresh = ids.filter((id) => !before.includes(id));
    const pool = fresh.length ? fresh : ids;
    const k = again ? (pool.indexOf(l.id) + 1) % pool.length : 0;
    return { id: pool[k], hits, before, position: k + 1, of: pool.length };
  }

  private toggled(id: Id, before: Id[]): Id[] {
    return before.includes(id) ? before.filter((x) => x !== id) : [...before, id];
  }

  /** A click on elements selects one (Shift: adds or removes it), a click on nothing clears the selection. */
  private pick(s: Vec, additive: boolean): void {
    const p = this.pickAt(s, additive);
    if (p) {
      this.selected = additive ? this.toggled(p.id, p.before) : [p.id];
      this.lastPick = { at: s, hits: p.hits, id: p.id, additive, before: p.before, after: this.selected };
    } else if (!additive) this.selected = [];
  }

  /** The elements in the rectangle from a to b on the screen. */
  private inRect(a: Vec, b: Vec): Id[] {
    const [p, q] = [toWorld(this.view!, a), toWorld(this.view!, b)];
    const frame = { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), w: Math.abs(q.x - p.x), h: Math.abs(q.y - p.y) };
    return [...elementsIn(this.reachable(this.history.current), frame), ...shapesIn(this.reachableShapes(this.history.current), frame)];
  }

  /** What the free point `id` would be bound to at s: anything that does not depend on it. */
  private bindTarget(id: Id, s: Vec): PointTarget {
    const now = this.history.current;
    return this.target({ ...now, construction: remove(now.construction, [id]) }, s);
  }

  private finishBinding(s: Vec): void {
    if (!this.binding) return;
    const { sketch, done } = bind(this.history.current, this.binding.id, this.bindTarget(this.binding.id, s));
    if (!done) return;
    this.binding = null;
    this.history.apply(sketch);
  }

  private curveUnder(s: Vec): Id | null {
    return curveAt(this.history.current.construction, this.reachable(this.history.current), toWorld(this.view!, s), HIT_PX / this.view!.scale, this.curve ? [this.curve] : []);
  }

  /** A click of the intersection tool: the first curve, then the second. Two that do not meet are left as they are. */
  private pickCurve(s: Vec): void {
    const id = this.curveUnder(s);
    if (!id) return;
    if (!this.curve) {
      this.curve = id;
      return;
    }
    const { sketch, ids } = withIntersections(this.history.current, this.curve, id);
    if (!ids.length) return;
    this.curve = null;
    this.history.apply(sketch);
    this.reveal(ids);
  }

  private target(sketch: Sketch, s: Vec): PointTarget {
    const view = this.view!;
    return targetAt(sketch.construction, this.reachable(sketch), toWorld(view, s), HIT_PX / view.scale);
  }

  /** The draft finished at screen point s; null where its second point is the first. */
  private finished(draft: Draft, s: Vec): { sketch: Sketch; target: PointTarget; id: Id } | null {
    const target = this.target(draft.base, s);
    const b = withPoint(draft.base, target);
    const { currentTool: tool } = this;
    const made = tool === "segment" ? this.segment(b.sketch, draft.a, b.id!) : (tool === "circle" ? withCircle : withLine)(b.sketch, draft.a, b.id!);
    return made.id ? { sketch: made.sketch, target, id: made.id } : null;
  }

  private finish(s: Vec): void {
    const made = this.draft && this.finished(this.draft, s);
    if (!made) return;
    this.draft = null;
    this.history.apply(made.sketch);
    this.reveal([made.id]);
  }

  /** The free point under the pointer, which can be dragged. */
  private freeAt(s: Vec): { id: Id; at: Vec } | null {
    const t = this.target(this.history.current, s);
    return t.kind === "existing" && Object.hasOwn(this.history.current.placement, t.id) ? t : null;
  }

  private listen(): void {
    const at = (e: MouseEvent): Vec => {
      const r = this.svg.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    this.svg.addEventListener("pointerdown", (e) => {
      if (!this.view || this.drag) return;
      const s = at(e);
      this.pointer = s;
      this.svg.setPointerCapture(e.pointerId);
      const pan = (): void => void (this.drag = { type: "pan", start: s, moved: false, view: this.view! });
      const sketch = this.history.current;
      if (e.button !== 0 || this.spaceDown) pan();
      else if (this.currentTool === "select") {
        const free = this.freeAt(s)?.id;
        // A selected point takes the other selected ones along; any other moves alone, and the selection stays.
        const ids = free && this.selected.includes(free) ? this.selected.filter((id) => Object.hasOwn(sketch.placement, id)) : free ? [free] : [];
        this.drag = free ? { type: "move", start: s, moved: false, ids, sketch } : { type: "rect", start: s, moved: false };
      } else if (this.currentTool === "point") {
        const made = withPoint(sketch, this.target(sketch, s));
        this.history.apply(made.sketch);
        this.reveal([made.id!]);
      } else if (this.currentTool === "intersect") this.pickCurve(s);
      else if (this.currentTool === "apply") this.giveInput(s);
      else if (this.currentTool === "arc") this.clickArc(s);
      else if (this.currentTool === "tile") this.extendChain(s);
      else if (this.currentTool === "bind") {
        const free = this.binding ? null : this.freeAt(s);
        if (this.binding) this.finishBinding(s);
        else if (free) this.binding = { id: free.id, pressed: s };
      } else if (this.draft) this.finish(s);
      else {
        const first = withPoint(sketch, this.target(sketch, s));
        this.draft = { base: first.sketch, a: first.id!, pressed: s };
      }
      this.changed();
    });
    this.svg.addEventListener("pointermove", (e) => {
      const s = at(e);
      this.pointer = s;
      const d = this.drag;
      if (d) d.moved ||= Math.hypot(s.x - d.start.x, s.y - d.start.y) >= DRAG_PX;
      if (d && !d.moved) return;
      if (d?.type === "pan") this.view = { ...d.view, ox: d.view.ox + s.x - d.start.x, oy: d.view.oy + s.y - d.start.y };
      else if (d?.type === "move") {
        const { scale } = this.view!;
        const { placement } = this.history.current;
        const moved = d.ids.map((id) => [id, { x: placement[id].x + (s.x - d.start.x) / scale, y: placement[id].y + (s.y - d.start.y) / scale }]);
        d.sketch = { ...this.history.current, placement: { ...placement, ...Object.fromEntries(moved) } };
      }
      this.changed();
    });
    this.svg.addEventListener("pointerup", (e) => {
      const s = at(e);
      const d = this.drag;
      this.drag = null;
      if (d && !d.moved) {
        if (d.type !== "pan") this.pick(s, e.shiftKey);
      } else if (d?.type === "rect") {
        this.selected = [...new Set([...(e.shiftKey ? this.selected : []), ...this.inRect(d.start, s)])];
      } else if (d?.type === "move") this.history.apply(d.sketch);
      else if (!d && this.binding?.pressed) {
        const { pressed } = this.binding;
        this.binding.pressed = null;
        if (Math.hypot(s.x - pressed.x, s.y - pressed.y) >= DRAG_PX) this.finishBinding(s);
      } else if (!d && this.draft?.pressed) {
        // Drawn in one go, from the first point to the second; after a mere click the next one finishes it.
        const { pressed } = this.draft;
        this.draft.pressed = null;
        if (Math.hypot(s.x - pressed.x, s.y - pressed.y) >= DRAG_PX) this.finish(s);
      }
      this.changed();
    });
    this.svg.addEventListener("pointercancel", () => {
      this.cancel();
      this.changed();
    });
    this.svg.addEventListener("pointerleave", () => {
      if (this.drag) return;
      this.pointer = null;
      this.changed();
    });
    this.svg.addEventListener("contextmenu", (e) => e.preventDefault());
    this.svg.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        if (!this.view || this.drag) return;
        const unit = e.deltaMode === 1 ? 16 : 1;
        if (e.ctrlKey || e.metaKey) this.view = zoomAt(this.view, at(e), Math.exp(-e.deltaY * unit * 0.01));
        else this.view = { ...this.view, ox: this.view.ox - e.deltaX * unit, oy: this.view.oy - e.deltaY * unit };
        this.changed();
      },
      { passive: false },
    );
    window.addEventListener("blur", () => (this.spaceDown = false));
  }

  /** Selecting in the graph and in the list of steps. */
  private listenBeside(): void {
    const idAt = (e: Event, selector: string): Id | null => (e.target as Element).closest<HTMLElement | SVGElement>(selector)?.dataset.id ?? null;
    const select = (ids: Id[]): void => {
      this.tool = "select"; // where the actions are
      this.selected = ids;
      this.changed();
    };
    for (const [host, selector] of [
      [this.graph, ".node"],
      [this.list, "li"],
      [this.shapes, "li"],
    ] as const) {
      host.addEventListener("pointerover", (e) => {
        this.pointedAt = idAt(e, selector);
        this.changed();
      });
      host.addEventListener("pointerleave", () => {
        this.pointedAt = null;
        this.changed();
      });
    }

    // The list, as lists are: Shift takes all rows up to the one clicked, Cmd or Ctrl a single one.
    this.list.addEventListener("click", (e) => {
      const id = idAt(e, "li");
      if (!id) return;
      const rows = this.history.current.construction.steps.map((s) => s.id);
      const at = rows.indexOf(id);
      if (e.shiftKey && this.selected.length) {
        // From the row clicked last; if the selection was made elsewhere, from the nearest selected one.
        const near = [...this.selected].sort((p, q) => Math.abs(rows.indexOf(p) - at) - Math.abs(rows.indexOf(q) - at))[0];
        const from = this.anchor?.after === this.selected ? this.anchor : { id: near, base: this.selected };
        const start = rows.indexOf(from.id);
        select([...new Set([...from.base, ...rows.slice(Math.min(start, at), Math.max(start, at) + 1)])]);
        this.anchor = { ...from, after: this.selected };
      } else {
        const single = e.metaKey || e.ctrlKey;
        select(single ? this.toggled(id, this.selected) : [id]);
        this.anchor = this.selected.includes(id) ? { id, base: single ? this.selected : [], after: this.selected } : null;
      }
    });

    this.shapes.addEventListener("click", (e) => {
      const id = (e.target as Element).closest("input, select, button") ? null : idAt(e, "li");
      if (id) select(e.shiftKey || e.metaKey || e.ctrlKey ? this.toggled(id, this.selected) : [id]);
    });

    // The graph: a click on a node, or a rectangle around several; it may begin beside the graph.
    const area = this.graph.parentElement!;
    const frame = document.createElement("div");
    frame.className = "graph-frame";
    let press: { x: number; y: number; id: Id | null; moved: boolean } | null = null;
    area.addEventListener("pointerdown", (e) => {
      const r = area.getBoundingClientRect();
      const onScrollbar = e.clientX - r.left > area.clientWidth || e.clientY - r.top > area.clientHeight;
      if (e.button !== 0 || onScrollbar || e.pointerType === "touch") return;
      press = { x: e.clientX, y: e.clientY, id: idAt(e, ".node"), moved: false };
      area.setPointerCapture(e.pointerId);
    });
    area.addEventListener("pointermove", (e) => {
      if (!press) return;
      press.moved ||= Math.hypot(e.clientX - press.x, e.clientY - press.y) >= DRAG_PX;
      if (!press.moved) return;
      // Drawn inside the visible part of the sidebar only.
      const r = area.getBoundingClientRect();
      const [x, y] = [Math.max(r.left, Math.min(r.right, e.clientX)), Math.max(r.top, Math.min(r.bottom, e.clientY))];
      Object.assign(frame.style, { left: `${Math.min(press.x, x)}px`, top: `${Math.min(press.y, y)}px`, width: `${Math.abs(x - press.x)}px`, height: `${Math.abs(y - press.y)}px` });
      if (!frame.isConnected) document.body.append(frame);
      this.framed = nodesIn(this.graph, press.x, press.y, e.clientX, e.clientY);
      this.changed();
    });
    const release = (): void => {
      press = null;
      this.framed = [];
      frame.remove();
    };
    area.addEventListener("pointerup", (e) => {
      if (!press) return;
      const { x, y, id, moved } = press;
      release();
      const additive = e.shiftKey || e.metaKey || e.ctrlKey;
      if (moved) select([...new Set([...(additive ? this.selected : []), ...nodesIn(this.graph, x, y, e.clientX, e.clientY)])]);
      else if (id) select(additive ? this.toggled(id, this.selected) : [id]);
      else if (!additive) select([]);
    });
    area.addEventListener("pointercancel", release);
    // By touch, dragging scrolls; a tap selects.
    area.addEventListener("click", (e) => {
      const id = idAt(e, ".node");
      if ((e as PointerEvent).pointerType === "touch") select(id ? [id] : []);
    });
  }

  // --- drawing ------------------------------------------------------------------------

  private shown(): Shown {
    const now = this.history.current;
    const first = this.curve ? [this.curve] : [];
    if (this.drag?.type === "move") return { sketch: this.drag.sketch, target: null, marked: this.drag.ids };
    if (this.drag?.type === "rect" && this.drag.moved && this.pointer) return { sketch: now, target: null, marked: this.inRect(this.drag.start, this.pointer) };
    if (!this.pointer || this.drag) return { sketch: this.draft?.base ?? this.applying?.base ?? this.arc?.base ?? this.chain?.base ?? now, target: null, marked: this.framed.length ? this.framed : this.pointedAt ? [this.pointedAt] : this.chain ? [...this.chain.edges, ...(this.chain.via ? [this.chain.via.on] : [])] : first };
    if (this.currentTool === "intersect") {
      const curve = this.curveUnder(this.pointer);
      if (!curve || !this.curve) return { sketch: now, target: null, marked: curve ? [curve] : first };
      const { sketch, ids } = withIntersections(now, this.curve, curve);
      return { sketch, target: null, marked: [this.curve, curve, ...ids], met: ids };
    }
    if (this.currentTool === "bind") {
      const free = this.binding ? null : this.freeAt(this.pointer);
      if (!this.binding) return { sketch: now, target: null, marked: free ? [free.id] : [] };
      const { id } = this.binding;
      const target = this.bindTarget(id, this.pointer);
      const { sketch, done } = bind(now, id, target);
      const marked = [id, ...(target.kind === "existing" ? [target.id] : target.kind === "intersection" ? target.of : [])];
      return done ? { sketch, target, marked, changing: withDependents(now.construction, [id]) } : { sketch: now, target, marked, refused: target.kind !== "free" };
    }
    if (this.currentTool === "apply") {
      const { procedure } = this;
      if (!procedure) return { sketch: now, target: null, marked: [] };
      const { target, base, points, sketch } = this.previewed(procedure, this.pointer);
      // Marked: the input asked for, in the original.
      return { sketch: sketch ?? base, target, marked: [procedure.inputs[points.length - 1]], refused: !sketch };
    }
    if (this.currentTool === "arc") {
      const { target, sketch } = this.arcAt(this.pointer);
      return { sketch: sketch ?? this.arc?.base ?? now, target, marked: target?.kind === "intersection" ? target.of : [], refused: !sketch };
    }
    if (this.currentTool === "tile") {
      const { target, sketch, next } = this.chainAt(this.pointer);
      return { sketch: sketch ?? this.chain?.base ?? now, target, marked: [...(next?.edges ?? []), ...(next?.via ? [next.via.on] : [])], refused: !sketch };
    }
    if (this.draft) return { ...(this.finished(this.draft, this.pointer) ?? { sketch: this.draft.base, target: null }), marked: [] };
    const target = this.target(now, this.pointer);
    if (this.currentTool === "select") {
      const next = this.pickAt(this.pointer, false);
      return { sketch: now, target: target.kind === "existing" ? target : null, marked: next ? [next.id] : [], turn: next && next.of > 1 ? `${next.position} von ${next.of} hier, Klick wechselt` : "" };
    }
    return { sketch: withPoint(now, target).sketch, target, marked: target.kind === "intersection" ? target.of : [] };
  }

  /** Draw at this size; returns the text for the status line. */
  render(width: number, height: number): string {
    const first = this.size.width === 0 && width > 0;
    this.size = { width, height };
    if (first || !this.view) this.fit();
    const view = this.view!;
    const shown = this.shown();
    const { sketch, target } = shown;
    const marked = new Set(shown.marked);
    const { construction, placement } = this.history.current;
    const values = evaluate(sketch.construction, sketch.placement);
    const present = new Set(elementsOf(construction).map((s) => s.id));
    const changing = new Set(shown.changing);
    // What the action pointed at would take or free.
    const after = this.offered ? this.acted(this.offered) : null;
    const left = new Map(after?.construction.steps.map((s): [Id, string] => [s.id, s.op]));
    if (after) for (const s of elementsOf(after.construction)) if (!left.has(s.id)) left.set(s.id, "shape");
    const looks = appearance(sketch);
    const hidden = hiddenIn(sketch);
    const halo = (id: Id): string => (after && !left.has(id) ? "doomed" : this.selected.includes(id) ? "selected" : "");
    const order = this.showGraph ? orders(construction) : {};
    const highest = Math.max(0, ...Object.values(order));

    const halos: string[] = [];
    const curves: string[] = [];
    const points: string[] = [];
    sketch.construction.steps.forEach((step) => {
      const v = values[step.id];
      if (!v) return;
      const look = looks[step.id];
      // Hidden elements are seen, faintly, while they are selected or pointed at.
      if (look.hidden && !halo(step.id) && !marked.has(step.id)) return;
      const isDraft = !present.has(step.id) || changing.has(step.id);
      const draft = (isDraft ? " draft" : "") + (marked.has(step.id) ? " marked" : "") + (look.hidden ? " hidden" : "");
      // The colour of its group, or else that of its layer in the graph.
      const own = isDraft ? null : (look.color ?? (this.showGraph ? orderColor(order[step.id], highest) : null));
      const color = (property: string): string => {
        const css = [...(own ? [`${property}:${own}`] : []), ...(look.dashed && property === "stroke" ? ["stroke-dasharray:6 4"] : [])];
        return css.length ? ` style="${css.join(";")}"` : "";
      };
      if (v.kind === "line") {
        const ends = clipLine(toScreen(view, v.a), toScreen(view, v.b), { x: -5, y: -5, w: width + 10, h: height + 10 });
        const place = ends && `x1="${ends[0].x}" y1="${ends[0].y}" x2="${ends[1].x}" y2="${ends[1].y}"`;
        if (place && halo(step.id)) halos.push(`<line class="halo ${halo(step.id)}" ${place}/>`);
        if (place) curves.push(`<line class="curve${draft}"${color("stroke")} ${place}/>`);
      } else if (v.kind === "circle") {
        const c = toScreen(view, v.center);
        const place = `cx="${c.x}" cy="${c.y}" r="${v.radius * view.scale}"`;
        if (halo(step.id)) halos.push(`<circle class="halo ${halo(step.id)}" ${place}/>`);
        curves.push(`<circle class="curve${draft}"${color("stroke")} ${place}/>`);
      } else {
        const p = toScreen(view, v);
        const freed = after && step.op !== "point" && left.get(step.id) === "point";
        const ring = freed ? "freed" : halo(step.id);
        if (ring) points.push(`<circle class="halo ${ring}" cx="${p.x}" cy="${p.y}" r="8"/>`);
        points.push(`<circle class="point${step.op === "point" ? " free" : ""}${draft}"${color("fill")} cx="${p.x}" cy="${p.y}" r="4"/>`);
        // Ids are letters, digits, _ and - (checked by the core).
        points.push(`<text class="name${draft}" x="${p.x + 8}" y="${p.y - 8}">${step.id}</text>`);
      }
    });
    const areas: string[] = [];
    const cuts: string[] = [];
    const shapes = evaluateShapes(sketch.construction, values);
    const { edges, tiles } = shapesOf(sketch.construction);
    // The document's paths, on the screen: lines and dashes keep their width.
    const at = `transform="matrix(${view.scale} 0 0 ${view.scale} ${view.ox} ${view.oy})"`;
    const seen = (id: Id): boolean => !looks[id].hidden || !!halo(id) || marked.has(id);
    const state = (id: Id): string => (present.has(id) ? "" : " draft") + (marked.has(id) ? " marked" : "") + (looks[id].hidden ? " hidden" : "");
    for (const { id } of tiles) {
      const v = shapes[id];
      if (!v || !seen(id)) continue;
      const d = pathData(v);
      const s = sketch.tileStyles?.[id] ?? defaultTileStyle();
      const dash = { solid: "none", dashed: "8 5", dotted: "0 5" }[s.line];
      areas.push(`<path class="tile${state(id)}" ${at} d="${d}" style="fill:${s.fill ?? "none"};stroke:${s.stroke ?? "none"};stroke-dasharray:${dash}"/>`);
      if (halo(id)) areas.push(`<path class="halo ${halo(id)}" ${at} d="${d}"/>`);
    }
    // The edges of a tile are drawn with it.
    const within = new Set(tiles.filter((t) => shapes[t.id] && seen(t.id)).flatMap((t) => t.boundary));
    for (const { id } of edges) {
      const v = shapes[id];
      if (!v || !seen(id)) continue;
      const d = pathData(v);
      if (halo(id)) halos.push(`<path class="halo ${halo(id)}" ${at} d="${d}"/>`);
      if (within.has(id) && !halo(id) && !marked.has(id)) continue;
      const css = [...(looks[id].color && present.has(id) ? [`stroke:${looks[id].color}`] : []), ...(looks[id].dashed ? ["stroke-dasharray:8 5"] : [])];
      cuts.push(`<path class="edge${state(id)}" ${at} d="${d}" style="${css.join(";")}"/>`);
    }
    if (target && target.kind !== "free") {
      const p = toScreen(view, target.at);
      points.push(`<circle class="aim" cx="${p.x}" cy="${p.y}" r="9"/>`);
    }
    if (this.drag?.type === "rect" && this.drag.moved && this.pointer) {
      const [a, b] = [this.drag.start, this.pointer];
      points.push(`<rect class="frame" x="${Math.min(a.x, b.x)}" y="${Math.min(a.y, b.y)}" width="${Math.abs(b.x - a.x)}" height="${Math.abs(b.y - a.y)}"/>`);
    }
    this.svg.innerHTML = areas.join("") + halos.join("") + curves.join("") + cuts.join("") + points.join("");
    const missing = sketch.construction === construction ? values : evaluate(construction, placement);
    if (this.listed !== construction) {
      this.listed = construction;
      this.renderList(construction.steps);
    }
    const now = this.history.current;
    if (this.shapesListed?.construction !== construction || this.shapesListed.tileStyles !== now.tileStyles) {
      this.shapesListed = now;
      drawShapes(this.shapes, now, describe, (id, change) => this.restyleTile(id, change));
    }
    const exist = { ...missing, ...(sketch.construction === construction ? shapes : evaluateShapes(construction, missing)) };
    for (const row of [...this.list.children, ...this.shapes.querySelectorAll("li")] as HTMLElement[]) {
      const id = row.dataset.id!;
      row.classList.toggle("marked", marked.has(id));
      row.classList.toggle("selected", halo(id) === "selected");
      row.classList.toggle("doomed", halo(id) === "doomed");
      row.classList.toggle("missing", !exist[id]);
      row.classList.toggle("hidden", hidden.has(id));
      row.title = !exist[id] ? "Existiert in dieser Lage nicht" : hidden.has(id) ? "Ausgeblendet" : "";
    }
    this.renderGroups(this.history.current, this.selected);
    if (this.scrolledTo !== this.selected) {
      this.scrolledTo = this.selected;
      // A single element: its row comes into view, a tile's with its look.
      if (this.selected.length === 1) this.list.parentElement!.querySelector(`li[data-id="${this.selected[0]}"]`)?.scrollIntoView({ block: "nearest" });
    }
    if (this.showGraph) {
      if (this.graphed !== construction) {
        this.graphed = construction;
        drawGraph(this.graph, construction, describe);
      }
      updateGraph(this.graph, missing, marked, hidden, halo);
    }
    const grabs = target?.kind === "existing" && Object.hasOwn(placement, target.id);
    this.svg.style.cursor = (this.drag?.moved && this.drag.type !== "rect") || this.spaceDown ? "grabbing" : this.currentTool !== "select" ? "crosshair" : grabs ? "move" : "default";
    return this.statusText(shown);
  }

  private renderList(steps: Step[]): void {
    this.list.replaceChildren(
      ...steps.map((step) => {
        const row = document.createElement("li");
        row.dataset.id = step.id;
        row.append(Object.assign(document.createElement("b"), { textContent: step.id }), " " + describe(step));
        for (const t of step.tags ?? []) row.append(" ", Object.assign(document.createElement("small"), { textContent: t }));
        return row;
      }),
    );
  }

  private bindingText(target: PointTarget | null, refused = false): string {
    if (!this.binding) return "Freien Punkt wählen, der von der übrigen Konstruktion abhängen soll · Esc legt das Werkzeug weg";
    const { id } = this.binding;
    if (refused && target?.kind === "existing") return `${id} kann nicht zu ${target.id} werden: eine Gerade, ein Kreis oder ein Schnitt hätte dann zweimal denselben Eingang`;
    if (target?.kind === "existing") return `${id} durch ${target.id} ersetzen, überall wo ${id} vorkommt`;
    if (target?.kind === "intersection") return `${id} wird zum Schnittpunkt von ${target.of.join(" und ")}`;
    return `Wovon soll ${id} abhängen? Einen Punkt oder einen Schnitt anklicken, der nicht selbst auf ${id} aufbaut · Esc bricht ab`;
  }

  private arcText(target: PointTarget | null, refused = false): string {
    const end = `Esc ${this.arc ? "bricht ab" : "legt das Werkzeug weg"}`;
    if (this.arc?.to) return `Welcher Bogen von ${this.arc.from} nach ${this.arc.to}? Auf den gewünschten zeigen und klicken · ${end}`;
    const which = this.arc ? `Zweites Ende des Bogens (von ${this.arc.from})` : "Erstes Ende des Bogens: ein Punkt auf einem Kreis";
    if (!refused || !target) return `${which}${target?.kind === "existing" ? `: ${target.id}` : target?.kind === "intersection" ? `: Schnittpunkt von ${target.of.join(" und ")}` : ""} · ${end}`;
    return target.kind === "free" ? `${which} · ein Punkt oder ein Schnitt · ${end}` : `Kein Kreis geht durch ${this.arc?.from} und diesen Punkt · ${end}`;
  }

  private tileText(refused = false): string {
    if (!this.chain) return "Kachel: erste Ecke oder erste Kante anklicken · Esc legt das Werkzeug weg";
    const way = `Kachel ${this.chain.corners.join(" – ")}`;
    const { via, corners } = this.chain;
    if (via) return `${way} · Bogen auf ${via.on} ab ${corners[corners.length - 1]}: ${refused ? "der nächste Punkt muss auf diesem Kreis liegen" : "jetzt die nächste Ecke auf dem Kreis; ein Klick auf die andere Seite nimmt den anderen Bogen"} · Esc bricht ab`;
    if (refused) return `${way} · hier geht es nicht weiter: die Kante muss am Ende anschliessen, und keine Ecke kommt zweimal vor`;
    return `${way} · weiter mit einer Ecke (Strecke), einem Kreis durch die letzte Ecke (Bogen) oder einer vorhandenen Kante; zurück am Anfang ist sie fertig (Eingabetaste) · Esc bricht ab`;
  }

  private applyingText(target: PointTarget | null, refused = false): string {
    const { procedure } = this;
    if (!procedure) return "Noch keine Gruppe zum Anwenden: Elemente auswählen und rechts bei »Neue Gruppe …« benennen · Esc legt das Werkzeug weg";
    const k = this.applying?.points.length ?? 0;
    const n = procedure.inputs.length;
    const which = `${procedure.group}: Punkt für ${procedure.inputs[k]}${n > 1 ? ` (${k + 1} von ${n})` : ""}`;
    if (refused) return `${which} · Mit diesem Punkt geht es nicht: ein Schritt hätte dann zweimal denselben Eingang`;
    const aim = target?.kind === "existing" ? ` = ${target.id}` : target?.kind === "intersection" ? ` = Schnittpunkt von ${target.of.join(" und ")}` : target ? " = neuer freier Punkt" : "";
    return `${which}${aim}${k + 1 < n ? " · Eingabetaste setzt die Kopie so ab, wie sie erscheint" : ""} · Esc ${this.applying ? "bricht ab" : "legt das Werkzeug weg"}`;
  }

  private statusText({ target, marked, met, refused, turn }: Shown): string {
    if (this.currentTool === "bind") return this.bindingText(target, refused);
    if (this.currentTool === "apply") return this.applyingText(target, refused);
    if (this.currentTool === "arc") return this.arcText(target, refused);
    if (this.currentTool === "tile") return this.tileText(refused);
    if (this.currentTool === "intersect") {
      if (!this.curve) return `Erste Gerade oder erster Kreis${marked.length ? `: ${marked[0]}` : ""} · Esc legt das Werkzeug weg`;
      const pair = met ? `: ${marked[0]} und ${marked[1]} ${met.length ? `schneiden sich in ${met.join(" und ")}` : "schneiden sich in dieser Lage nicht"}` : "";
      return `Zweite Gerade oder zweiter Kreis zu ${this.curve}${pair} · Esc bricht ab`;
    }
    if (this.currentTool === "select") {
      const step = this.drag || marked.length !== 1 ? null : everything(this.history.current).find((s) => s.id === marked[0]);
      const here = step ? `${step.id}: ${describe(step)}${"op" in step && step.op === "point" ? ", ziehen verschiebt ihn" : ""}${turn ? ` (${turn})` : ""} · ` : "";
      const n = this.selected.length;
      if (n) return `${here}${n === 1 ? this.selected[0] : `${n} Elemente`} ausgewählt: Entf löscht ${n === 1 ? "es" : "sie"} mit allem, was davon abhängt · ⇧Entf löst nur ${n === 1 ? "dieses Element" : "diese Elemente"} heraus · H blendet ${n === 1 ? "es" : "sie"} ${this.showsAgain ? "wieder ein" : "aus"}`;
      return `${here}Klick oder Rechteck wählt aus, Shift ergänzt · freie Punkte ziehen · Scrollen oder Leertaste+Ziehen verschiebt die Ansicht · F passt ein`;
    }
    const aim =
      target?.kind === "existing" ? `Punkt ${target.id}` : target?.kind === "intersection" ? `Schnittpunkt von ${target.of.join(" und ")}` : "freier Punkt";
    const step =
      this.currentTool === "point"
        ? "Klicken setzt einen Punkt"
        : this.currentTool === "line" || this.currentTool === "segment"
          ? `${this.draft ? "Zweiter" : "Erster"} Punkt der ${this.currentTool === "line" ? "Geraden" : "Strecke"}`
          : this.draft
            ? "Punkt auf dem Kreis"
            : "Mittelpunkt des Kreises";
    return `${step}${target ? `: ${aim}` : ""} · Esc ${this.draft ? "bricht ab" : "legt das Werkzeug weg"}`;
  }
}

function everything({ construction }: Sketch): (Step | Edge | Tile)[] {
  const { edges, tiles } = shapesOf(construction);
  return [...construction.steps, ...edges, ...tiles];
}

/** A step, edge or tile in words, without its name. */
function describe(step: Step | Edge | Tile): string {
  if (!("op" in step)) return `Kachel aus ${step.boundary.join(", ")}`;
  switch (step.op) {
    case "point":
      return "freier Punkt";
    case "line":
      return `Gerade durch ${step.through[0]} und ${step.through[1]}`;
    case "circle":
      return `Kreis um ${step.center} durch ${step.through}`;
    case "segment":
      return `Strecke von ${step.from} nach ${step.to} auf ${step.on}`;
    case "arc":
      return `Bogen von ${step.from} nach ${step.to} auf ${step.on}`;
    case "intersect":
      return `Schnitt von ${step.of[0]} und ${step.of[1]}`;
  }
}
