/**
 * The construction as a graph, as in euclid: every element a node, with arrows
 * to what it is built from. Free points are at the bottom, and every element is
 * one layer above the highest of its inputs; the colour says the layer.
 */
import { inputsOf, orders, type Construction, type Id, type Step, type Values } from "../core/construct";

const GAP_X = 46;
const GAP_Y = 58;
const RADIUS = 15;

/** Viridis without its lightest end (it has to be seen on white). */
const COLORS = ["#440154", "#472d7b", "#3b528b", "#2c728e", "#21918c", "#28ae80", "#5ec962", "#a0c52a"].map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));

export function orderColor(order: number, highest: number): string {
  const t = highest ? (order / highest) * (COLORS.length - 1) : 0;
  const i = Math.min(Math.floor(t), COLORS.length - 2);
  return `rgb(${COLORS[i].map((c, k) => Math.round(c + (t - i) * (COLORS[i + 1][k] - c))).join(" ")})`;
}

/** A place in a layer: an element, or where the way down to an element further below passes through. */
interface Slot {
  id: Id;
  layer: number;
  passing: boolean;
  x: number;
  /** What it leads to in the layer below. */
  down: Slot[];
  up: Slot[];
}

/**
 * Layered layout: all arrows to the same element share one way through the
 * layers between, so that they do not run across other elements.
 */
export function layout(construction: Construction): { nodes: Slot[]; layers: Slot[][] } {
  const order = orders(construction);
  const layers: Slot[][] = [];
  const ways = new Map<Id, Slot[]>(); // per element: its node, then its passing slots upwards
  const nodes: Slot[] = [];
  const put = (id: Id, layer: number, passing: boolean): Slot => {
    const slot: Slot = { id, layer, passing, x: 0, down: [], up: [] };
    (layers[layer] ??= []).push(slot);
    slot.x = layers[layer].length * GAP_X;
    return slot;
  };
  const link = (upper: Slot, lower: Slot): void => {
    if (upper.down.includes(lower)) return;
    upper.down.push(lower);
    lower.up.push(upper);
  };
  for (const step of construction.steps) {
    const node = put(step.id, order[step.id], false);
    nodes.push(node);
    ways.set(step.id, [node]);
    for (const input of inputsOf(step)) {
      const way = ways.get(input)!;
      while (way[0].layer + way.length < node.layer) {
        const slot = put(input, way[0].layer + way.length, true);
        link(slot, way[way.length - 1]);
        way.push(slot);
      }
      link(node, way[node.layer - 1 - way[0].layer]);
    }
  }
  // Move every slot towards the middle of its neighbours, by turns downwards and upwards; then keep the distances.
  const settle = (row: Slot[], wish: (s: Slot) => number): void => {
    const wishes = row.map((s) => ({ s, x: wish(s) })).sort((a, b) => a.x - b.x);
    const right = wishes.map((w) => w.x);
    const left = [...right];
    for (let i = 1; i < right.length; i++) right[i] = Math.max(right[i], right[i - 1] + GAP_X);
    for (let i = left.length - 2; i >= 0; i--) left[i] = Math.min(left[i], left[i + 1] - GAP_X);
    wishes.forEach((w, i) => {
      w.s.x = (left[i] + right[i]) / 2;
      row[i] = w.s;
    });
  };
  const middle = (s: Slot, next: Slot[]): number => (next.length ? next.reduce((sum, n) => sum + n.x, 0) / next.length : s.x);
  for (let round = 0; round < 12; round++) {
    for (const row of layers) settle(row, (s) => middle(s, s.down));
    for (const row of [...layers].reverse()) settle(row, (s) => middle(s, s.up));
  }
  for (const row of layers) settle(row, (s) => middle(s, [...s.down, ...s.up]));
  return { nodes, layers };
}

/** Draw the graph into `svg`; every node is a <g data-id>. */
export function drawGraph(svg: SVGSVGElement, construction: Construction, describe: (step: Step) => string): void {
  const { nodes, layers } = layout(construction);
  const all = layers.flat();
  if (!all.length) {
    svg.replaceChildren();
    return;
  }
  const margin = RADIUS + 5;
  const x0 = Math.min(...all.map((s) => s.x)) - margin;
  const w = Math.max(...all.map((s) => s.x)) + margin - x0;
  const h = (layers.length - 1) * GAP_Y + 2 * margin;
  const at = (s: Slot): { x: number; y: number } => ({ x: s.x - x0, y: h - margin - s.layer * GAP_Y });
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  // As wide as the sidebar at most; small graphs are not blown up.
  svg.style.maxWidth = `${w}px`;

  const edges = all.flatMap((upper) =>
    upper.down.map((lower) => {
      const [p, q] = [at(upper), at(lower)];
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      const end = lower.passing ? 0 : (RADIUS + 2) / d; // the arrow ends at the rim
      return `<line class="edge" x1="${p.x}" y1="${p.y}" x2="${q.x - end * (q.x - p.x)}" y2="${q.y - end * (q.y - p.y)}"${lower.passing ? "" : ' marker-end="url(#graph-arrow)"'}/>`;
    }),
  );
  const steps = new Map(construction.steps.map((s) => [s.id, s]));
  const dots = nodes.map((n) => {
    const p = at(n);
    const light = layers.length > 1 && n.layer / (layers.length - 1) > 0.7;
    return (
      `<g class="node${light ? " light" : ""}" data-id="${n.id}"><title>${n.id}: ${describe(steps.get(n.id)!)}</title>` +
      `<circle cx="${p.x}" cy="${p.y}" r="${RADIUS}" fill="${orderColor(n.layer, layers.length - 1)}"/><text x="${p.x}" y="${p.y}">${n.id}</text></g>`
    );
  });
  svg.innerHTML =
    `<defs><marker id="graph-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0.5L8 4L0 7.5z" fill="#78716c"/></marker></defs>` +
    edges.join("") +
    dots.join("");
}

/** The elements whose nodes have their center in a rectangle, in client coordinates. */
export function nodesIn(svg: SVGSVGElement, x0: number, y0: number, x1: number, y1: number): Id[] {
  return [...svg.querySelectorAll<SVGGElement>(".node")]
    .filter((g) => {
      const r = g.querySelector("circle")!.getBoundingClientRect();
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      return x >= Math.min(x0, x1) && x <= Math.max(x0, x1) && y >= Math.min(y0, y1) && y <= Math.max(y0, y1);
    })
    .map((g) => g.dataset.id!);
}

/** Mark elements in the graph (`state`: "selected", "doomed" or neither), and fade those that are hidden or do not exist for the present placement. */
export function updateGraph(svg: SVGSVGElement, values: Values, marked: ReadonlySet<Id>, hidden: ReadonlySet<Id>, state: (id: Id) => string): void {
  for (const g of svg.querySelectorAll<SVGGElement>(".node")) {
    g.classList.toggle("marked", marked.has(g.dataset.id!));
    for (const s of ["selected", "doomed"]) g.classList.toggle(s, state(g.dataset.id!) === s);
    g.classList.toggle("hidden", hidden.has(g.dataset.id!));
    g.classList.toggle("missing", !values[g.dataset.id!]);
  }
}
