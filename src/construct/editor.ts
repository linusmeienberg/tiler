/**
 * The construction view: a sketch of points, lines and circles on an SVG of its
 * own, with four tools (move, point, straightedge, compass). It holds the
 * sketch with its history and the interaction; all geometry is in core/construct.
 *
 * What a tool would make is shown as it would be: the sketch is extended at the
 * pointer and drawn, the new elements in the draft colour.
 */
import {
  clipLine, emptyConstruction, evaluate, frameAround, targetAt, withCircle, withLine, withPoint,
  type Id, type PointTarget, type Sketch, type Step, type Values, type Vec,
} from "../core/construct";
import { toScreen, toWorld, zoomAt, type View } from "../geometry/view";
import { History } from "../shared/history";
import { autosaveSketch, forgetName, openSketch, restoreSketch, saveSketch } from "./files";

export type ConstructTool = "move" | "point" | "line" | "circle";

/** How near the pointer has to be to a point or an intersection, and how far a press becomes a drag (pixels). */
const HIT_PX = 10;
const DRAG_PX = 4;

const EMPTY: Sketch = { construction: emptyConstruction(), placement: {} };

type Drag = { type: "pan"; start: Vec; view: View } | { type: "move"; id: Id; offset: Vec; sketch: Sketch };

/** A line or circle begun: the sketch with its first point `a`. `pressed`: where the pointer went down for it, until it is released. */
interface Draft {
  base: Sketch;
  a: Id;
  pressed: Vec | null;
}

export class ConstructEditor {
  private readonly svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  private readonly history = new History<Sketch>(restoreSketch() ?? EMPTY);
  private view: View | null = null;
  private size = { width: 0, height: 0 };
  private currentTool: ConstructTool = "move";
  private pointer: Vec | null = null;
  private drag: Drag | null = null;
  private draft: Draft | null = null;
  private spaceDown = false;
  private listed: Sketch | null = null;

  /** `after`: the element in the stage it is placed behind; `list`: where the steps are listed; `changed`: something has to be redrawn. */
  constructor(
    after: HTMLElement,
    private readonly list: HTMLElement,
    private readonly changed: () => void,
  ) {
    this.svg.classList.add("construction");
    this.visible = false;
    after.after(this.svg);
    this.history.subscribe((sketch) => {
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

  get isEmpty(): boolean {
    return this.history.current.construction.steps.length === 0;
  }

  undo(): void {
    // A line or circle begun is taken back first.
    if (this.draft) this.cancel();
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
      if (this.draft || this.drag) this.cancel();
      else this.tool = "move";
    } else if (e.key === "f" || e.key === "F") this.fit();
    else if (e.key === "+" || e.key === "=") zoom(1.25);
    else if (e.key === "-") zoom(0.8);
    this.changed();
  }

  // --- pointer ----------------------------------------------------------------------

  private cancel(): void {
    this.draft = null;
    this.drag = null;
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

  /** The free point under the pointer, which the move tool drags. */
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
      const pan = (): void => void (this.drag = { type: "pan", start: s, view: this.view! });
      const sketch = this.history.current;
      if (e.button !== 0 || this.spaceDown) pan();
      else if (this.currentTool === "move") {
        const free = this.freeAt(s);
        const w = toWorld(this.view, s);
        if (free) this.drag = { type: "move", id: free.id, offset: { x: free.at.x - w.x, y: free.at.y - w.y }, sketch };
        else pan();
      } else if (this.currentTool === "point") this.history.apply(withPoint(sketch, this.target(sketch, s)).sketch);
      else if (this.draft) this.finish(s);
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
      if (d?.type === "pan") this.view = { ...d.view, ox: d.view.ox + s.x - d.start.x, oy: d.view.oy + s.y - d.start.y };
      else if (d) {
        const w = toWorld(this.view!, s);
        const { construction, placement } = this.history.current;
        d.sketch = { construction, placement: { ...placement, [d.id]: { x: w.x + d.offset.x, y: w.y + d.offset.y } } };
      }
      this.changed();
    });
    this.svg.addEventListener("pointerup", (e) => {
      const s = at(e);
      const d = this.drag;
      this.drag = null;
      if (d?.type === "move") this.history.apply(d.sketch);
      else if (!d && this.draft?.pressed) {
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

  // --- drawing ------------------------------------------------------------------------

  /** The sketch as it would be after a click now, and what that click aims at. */
  private shown(): { sketch: Sketch; target: PointTarget | null } {
    const now = this.history.current;
    if (this.drag?.type === "move") return { sketch: this.drag.sketch, target: null };
    if (!this.pointer || this.drag) return { sketch: this.draft?.base ?? now, target: null };
    if (this.draft) return this.finished(this.draft, this.pointer) ?? { sketch: this.draft.base, target: null };
    const target = this.target(now, this.pointer);
    if (this.currentTool === "move") return { sketch: now, target: target.kind === "existing" ? target : null };
    return { sketch: withPoint(now, target).sketch, target };
  }

  /** Draw at this size; returns the text for the status line. */
  render(width: number, height: number): string {
    const first = this.size.width === 0 && width > 0;
    this.size = { width, height };
    if (first || !this.view) this.fit();
    const view = this.view!;
    const { sketch, target } = this.shown();
    const { construction, placement } = this.history.current;
    const values = evaluate(sketch.construction, sketch.placement);
    const before = construction.steps.length; // steps are only ever appended

    const curves: string[] = [];
    const points: string[] = [];
    sketch.construction.steps.forEach((step, i) => {
      const v = values[step.id];
      if (!v) return;
      const draft = i >= before ? " draft" : "";
      if (v.kind === "line") {
        const ends = clipLine(toScreen(view, v.a), toScreen(view, v.b), { x: -5, y: -5, w: width + 10, h: height + 10 });
        if (ends) curves.push(`<line class="curve${draft}" x1="${ends[0].x}" y1="${ends[0].y}" x2="${ends[1].x}" y2="${ends[1].y}"/>`);
      } else if (v.kind === "circle") {
        const c = toScreen(view, v.center);
        curves.push(`<circle class="curve${draft}" cx="${c.x}" cy="${c.y}" r="${v.radius * view.scale}"/>`);
      } else {
        const p = toScreen(view, v);
        points.push(`<circle class="point${step.op === "point" ? " free" : ""}${draft}" cx="${p.x}" cy="${p.y}" r="4"/>`);
        // Ids are letters, digits, _ and - (checked by the core).
        points.push(`<text class="name${draft}" x="${p.x + 8}" y="${p.y - 8}">${step.id}</text>`);
      }
    });
    if (target && target.kind !== "free") {
      const p = toScreen(view, target.at);
      points.push(`<circle class="aim" cx="${p.x}" cy="${p.y}" r="9"/>`);
    }
    this.svg.innerHTML = curves.join("") + points.join("");
    const grabs = target?.kind === "existing" && Object.hasOwn(placement, target.id);
    this.svg.style.cursor = this.drag || this.spaceDown ? "grabbing" : this.currentTool !== "move" ? "crosshair" : grabs ? "move" : "grab";
    if (this.drag?.type === "move" || this.listed !== this.history.current) this.renderList(construction.steps, values);
    return this.statusText(target);
  }

  private renderList(steps: Step[], values: Values): void {
    this.listed = this.drag ? null : this.history.current;
    this.list.replaceChildren(
      ...steps.map((step) => {
        const row = document.createElement("li");
        row.append(Object.assign(document.createElement("b"), { textContent: step.id }), " " + describe(step));
        if (!values[step.id]) {
          row.className = "missing";
          row.title = "Existiert in dieser Lage nicht";
        }
        return row;
      }),
    );
  }

  private statusText(target: PointTarget | null): string {
    if (this.currentTool === "move") {
      const step = target?.kind === "existing" ? this.history.current.construction.steps.find((s) => s.id === target.id) : null;
      if (step) return step.op === "point" ? `${step.id}: ziehen verschiebt den Punkt und alles, was von ihm abhängt` : `${step.id}: ${describe(step)} – folgt aus der Konstruktion und lässt sich nicht verschieben`;
      return "Freie Punkte (blau) ziehen · ins Leere ziehen oder Scrollen verschiebt die Ansicht · ⌘+Scrollen zoomt · F passt ein";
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
