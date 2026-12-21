/**
 * The construction view: a sketch of points, lines and circles on an SVG of its
 * own, with its tools (ConstructTool). It holds the
 * sketch with its history and the interaction; all geometry is in core/construct.
 *
 * What a tool would make is shown as it would be: the sketch is extended at the
 * pointer and drawn, the new elements in the draft colour.
 */
import {
  bind, clipLine, curveAt, detach, elementsAt, elementsIn, emptyConstruction, evaluate, frameAround, orders, prune, remove, targetAt, withCircle, withDependents, withIntersections, withLine, withPoint,
  type Id, type PointTarget, type Sketch, type Step, type Vec,
} from "../core/construct";
import { toScreen, toWorld, zoomAt, type View } from "../geometry/view";
import { History } from "../shared/history";
import { drawGraph, orderColor, updateGraph } from "./graphview";
import { autosaveSketch, forgetName, openSketch, restoreSketch, saveSketch } from "./files";

/** "select" is the default: pick elements, drag free points, draw a selection rectangle. */
export type ConstructTool = "select" | "point" | "line" | "circle" | "intersect" | "bind";
/** What can be done with the selected elements. */
export type ConstructAction = "prune" | "detach";

/** How near the pointer has to be to a point or an intersection, and how far a press becomes a drag (pixels). */
const HIT_PX = 10;
const DRAG_PX = 4;

const EMPTY: Sketch = { construction: emptyConstruction(), placement: {} };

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
  /** The elements the actions apply to. */
  private selected: Id[] = [];
  /** The last click of the selection tool: at the same place again, it takes the next element lying there, unless the selection (`after`) has changed since. */
  private lastPick: { at: Vec; hits: string; id: Id; additive: boolean; before: Id[]; after: Id[] } | null = null;
  /** The action pointed at: what it would take is marked. */
  private offered: ConstructAction | null = null;
  private spaceDown = false;
  /** The element pointed at in the graph or in the list. */
  private pointedAt: Id | null = null;
  private listed: Sketch["construction"] | null = null;
  private graphed: Sketch["construction"] | null = null;

  /** `after`: the element in the stage it is placed behind; `list` and `graph`: where the steps are listed and drawn as a graph; `changed`: something has to be redrawn. */
  constructor(
    after: HTMLElement,
    private readonly list: HTMLElement,
    private readonly graph: SVGSVGElement,
    private readonly changed: () => void,
  ) {
    this.svg.classList.add("construction");
    this.visible = false;
    after.after(this.svg);
    this.history.subscribe((sketch) => {
      this.selected = this.selected.filter((id) => sketch.construction.steps.some((s) => s.id === id));
      autosaveSketch(sketch);
      changed();
    });
    this.listen();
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
    this.changed();
  }

  selectAll(): void {
    this.tool = "select";
    this.selected = this.history.current.construction.steps.map((s) => s.id);
  }

  /** The result of an action on the selected elements. */
  private acted(action: ConstructAction): Sketch | null {
    if (!this.selected.length) return null;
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
    if (this.draft || this.curve || this.binding) this.cancel();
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
    const { construction, placement } = this.history.current;
    const f = frameAround(evaluate(construction, placement), 0.1);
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
      if (this.draft || this.drag || this.curve || this.binding) this.cancel();
      else if (this.currentTool === "select") this.selected = [];
      else this.tool = "select";
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      this.act(e.shiftKey ? "detach" : "prune");
    } else if (e.key === "f" || e.key === "F") this.fit();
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
  }

  /**
   * What a click of the selection tool at s picks: the first of the elements there, and at the same place again the
   * next. With Shift, those not selected before take turns (all of them if every one is). null: nothing is there.
   */
  private pickAt(s: Vec, additive: boolean): { id: Id; hits: string; before: Id[]; position: number; of: number } | null {
    const { construction, placement } = this.history.current;
    const ids = elementsAt(construction, evaluate(construction, placement), toWorld(this.view!, s), HIT_PX / this.view!.scale);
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
    const { construction, placement } = this.history.current;
    const [p, q] = [toWorld(this.view!, a), toWorld(this.view!, b)];
    return elementsIn(evaluate(construction, placement), { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), w: Math.abs(q.x - p.x), h: Math.abs(q.y - p.y) });
  }

  /** What the free point `id` would be bound to at s: anything that does not depend on it. */
  private bindTarget(id: Id, s: Vec): PointTarget {
    const { construction, placement } = this.history.current;
    return this.target({ construction: remove(construction, [id]), placement }, s);
  }

  private finishBinding(s: Vec): void {
    if (!this.binding) return;
    const { sketch, done } = bind(this.history.current, this.binding.id, this.bindTarget(this.binding.id, s));
    if (!done) return;
    this.binding = null;
    this.history.apply(sketch);
  }

  private curveUnder(s: Vec): Id | null {
    const { construction, placement } = this.history.current;
    return curveAt(construction, evaluate(construction, placement), toWorld(this.view!, s), HIT_PX / this.view!.scale, this.curve ? [this.curve] : []);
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
  }

  private target(sketch: Sketch, s: Vec): PointTarget {
    const view = this.view!;
    return targetAt(sketch.construction, evaluate(sketch.construction, sketch.placement), toWorld(view, s), HIT_PX / view.scale);
  }

  /** The draft finished at screen point s; null where its second point is the first. */
  private finished(draft: Draft, s: Vec): { sketch: Sketch; target: PointTarget } | null {
    const target = this.target(draft.base, s);
    const b = withPoint(draft.base, target);
    const made = (this.currentTool === "circle" ? withCircle : withLine)(b.sketch, draft.a, b.id!);
    return made.id ? { sketch: made.sketch, target } : null;
  }

  private finish(s: Vec): void {
    const made = this.draft && this.finished(this.draft, s);
    if (!made) return;
    this.draft = null;
    this.history.apply(made.sketch);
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
      } else if (this.currentTool === "point") this.history.apply(withPoint(sketch, this.target(sketch, s)).sketch);
      else if (this.currentTool === "intersect") this.pickCurve(s);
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
        const { construction, placement } = this.history.current;
        const moved = d.ids.map((id) => [id, { x: placement[id].x + (s.x - d.start.x) / scale, y: placement[id].y + (s.y - d.start.y) / scale }]);
        d.sketch = { construction, placement: { ...placement, ...Object.fromEntries(moved) } };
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
    for (const [host, selector] of [
      [this.graph, ".node"],
      [this.list, "li"],
    ] as const) {
      host.addEventListener("pointerover", (e) => {
        const el = (e.target as Element).closest<HTMLElement | SVGElement>(selector);
        this.pointedAt = el?.dataset.id ?? null;
        this.changed();
      });
      host.addEventListener("click", (e) => {
        const el = (e.target as Element).closest<HTMLElement | SVGElement>(selector);
        const id = el?.dataset.id;
        const additive = (e as MouseEvent).shiftKey || (e as MouseEvent).metaKey;
        if (id) this.selected = additive ? this.toggled(id, this.selected) : [id];
        else if (!additive) this.selected = [];
        this.tool = "select"; // where the actions are
      });
      host.addEventListener("pointerleave", () => {
        this.pointedAt = null;
        this.changed();
      });
    }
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

  // --- drawing ------------------------------------------------------------------------

  private shown(): Shown {
    const now = this.history.current;
    const first = this.curve ? [this.curve] : [];
    if (this.drag?.type === "move") return { sketch: this.drag.sketch, target: null, marked: this.drag.ids };
    if (this.drag?.type === "rect" && this.drag.moved && this.pointer) return { sketch: now, target: null, marked: this.inRect(this.drag.start, this.pointer) };
    if (!this.pointer || this.drag) return { sketch: this.draft?.base ?? now, target: null, marked: this.pointedAt ? [this.pointedAt] : first };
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
    const present = new Set(construction.steps.map((s) => s.id));
    const changing = new Set(shown.changing);
    // What the action pointed at would take or free.
    const after = this.offered ? this.acted(this.offered) : null;
    const left = new Map(after?.construction.steps.map((s) => [s.id, s.op]));
    const halo = (id: Id): string => (after && !left.has(id) ? "doomed" : this.selected.includes(id) ? "selected" : "");
    const order = this.showGraph ? orders(construction) : {};
    const highest = Math.max(0, ...Object.values(order));

    const halos: string[] = [];
    const curves: string[] = [];
    const points: string[] = [];
    sketch.construction.steps.forEach((step) => {
      const v = values[step.id];
      if (!v) return;
      const isDraft = !present.has(step.id) || changing.has(step.id);
      const draft = (isDraft ? " draft" : "") + (marked.has(step.id) ? " marked" : "");
      const color = (property: string): string => (this.showGraph && !isDraft ? ` style="${property}:${orderColor(order[step.id], highest)}"` : "");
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
    if (target && target.kind !== "free") {
      const p = toScreen(view, target.at);
      points.push(`<circle class="aim" cx="${p.x}" cy="${p.y}" r="9"/>`);
    }
    if (this.drag?.type === "rect" && this.drag.moved && this.pointer) {
      const [a, b] = [this.drag.start, this.pointer];
      points.push(`<rect class="frame" x="${Math.min(a.x, b.x)}" y="${Math.min(a.y, b.y)}" width="${Math.abs(b.x - a.x)}" height="${Math.abs(b.y - a.y)}"/>`);
    }
    this.svg.innerHTML = halos.join("") + curves.join("") + points.join("");
    const missing = sketch.construction === construction ? values : evaluate(construction, placement);
    if (this.listed !== construction) {
      this.listed = construction;
      this.renderList(construction.steps);
    }
    for (const row of this.list.children as Iterable<HTMLElement>) {
      const id = row.dataset.id!;
      row.classList.toggle("marked", marked.has(id));
      row.classList.toggle("selected", halo(id) === "selected");
      row.classList.toggle("doomed", halo(id) === "doomed");
      row.classList.toggle("missing", !missing[id]);
      row.title = missing[id] ? "" : "Existiert in dieser Lage nicht";
    }
    if (this.showGraph) {
      if (this.graphed !== construction) {
        this.graphed = construction;
        drawGraph(this.graph, construction, describe);
      }
      updateGraph(this.graph, missing, marked, halo);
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

  private statusText({ target, marked, met, refused, turn }: Shown): string {
    if (this.currentTool === "bind") return this.bindingText(target, refused);
    if (this.currentTool === "intersect") {
      if (!this.curve) return `Erste Gerade oder erster Kreis${marked.length ? `: ${marked[0]}` : ""} · Esc legt das Werkzeug weg`;
      const pair = met ? `: ${marked[0]} und ${marked[1]} ${met.length ? `schneiden sich in ${met.join(" und ")}` : "schneiden sich in dieser Lage nicht"}` : "";
      return `Zweite Gerade oder zweiter Kreis zu ${this.curve}${pair} · Esc bricht ab`;
    }
    if (this.currentTool === "select") {
      const step = this.drag || marked.length !== 1 ? null : this.history.current.construction.steps.find((s) => s.id === marked[0]);
      const here = step ? `${step.id}: ${describe(step)}${step.op === "point" ? ", ziehen verschiebt ihn" : ""}${turn ? ` (${turn})` : ""} · ` : "";
      const n = this.selected.length;
      if (n) return `${here}${n === 1 ? this.selected[0] : `${n} Elemente`} ausgewählt: Entf löscht ${n === 1 ? "es" : "sie"} mit allem, was davon abhängt · ⇧Entf löst nur ${n === 1 ? "dieses Element" : "diese Elemente"} heraus`;
      return `${here}Klick oder Rechteck wählt aus, Shift ergänzt · freie Punkte ziehen · Scrollen oder Leertaste+Ziehen verschiebt die Ansicht · F passt ein`;
    }
    const aim =
      target?.kind === "existing" ? `Punkt ${target.id}` : target?.kind === "intersection" ? `Schnittpunkt von ${target.of.join(" und ")}` : "freier Punkt";
    const step =
      this.currentTool === "point"
        ? "Klicken setzt einen Punkt"
        : this.currentTool === "line"
          ? this.draft
            ? "Zweiter Punkt der Geraden"
            : "Erster Punkt der Geraden"
          : this.draft
            ? "Punkt auf dem Kreis"
            : "Mittelpunkt des Kreises";
    return `${step}${target ? `: ${aim}` : ""} · Esc ${this.draft ? "bricht ab" : "legt das Werkzeug weg"}`;
  }
}

/** A step in words, without its name. */
function describe(step: Step): string {
  switch (step.op) {
    case "point":
      return "freier Punkt";
    case "line":
      return `Gerade durch ${step.through[0]} und ${step.through[1]}`;
    case "circle":
      return `Kreis um ${step.center} durch ${step.through}`;
    case "intersect":
      return `Schnitt von ${step.of[0]} und ${step.of[1]}`;
  }
}
