/**
 * The construction engine: public functions.
 *
 * All functions are pure: plain data in, plain data out, no hidden state and no exceptions.
 * An implementation in another language is correct if it passes the fixtures in
 * `tests/fixtures/construct`.
 */
import type { Construction, Frame, Id, Kind, ParseResult, Placement, Problem, Step, SvgOptions, Values, Vec } from "./types";
import * as evaluation from "./evaluate";
import * as graph from "./graph";
import * as svg from "./svg";

export type * from "./types";

/** An empty construction. */
export function emptyConstruction(): Construction {
  return { format: "tiler-construction", version: 1, steps: [] };
}

/**
 * Compute all elements of a construction for a placement of its free points.
 *
 * Every step gets a value; `null` where the element does not exist for this placement.
 * A free point without a location in `placement` is `null`, too.
 */
export function evaluate(construction: Construction, placement: Placement): Values {
  return evaluation.evaluate(construction, placement);
}

/** The kind of element a step makes: `point` and `intersect` make points. */
export function kindOf(step: Step): Kind {
  return graph.kindOf(step);
}

/** The ids of the steps a step is built from, in the order of its definition. */
export function inputsOf(step: Step): Id[] {
  return graph.inputsOf(step);
}

/** The free points of a construction, in order: the points a `Placement` has to locate. */
export function freePoints(construction: Construction): Id[] {
  return graph.freePoints(construction);
}

/**
 * Check a construction: ids well-formed and unique, inputs defined earlier and of the right kind
 * (points for `line` and `circle`, lines or circles for `intersect`). An empty list: it is valid.
 */
export function validate(construction: Construction): Problem[] {
  return graph.validate(construction);
}

/** Read a construction from parsed JSON and check it. */
export function parseConstruction(data: unknown): ParseResult {
  return graph.parse(data);
}

/**
 * The given elements and everything that depends on them, directly or indirectly, in construction order.
 * Unknown ids are ignored.
 */
export function withDependents(construction: Construction, ids: Id[]): Id[] {
  return graph.withDependents(construction, ids);
}

/** Remove elements together with everything that depends on them. */
export function remove(construction: Construction, ids: Id[]): Construction {
  return graph.remove(construction, ids);
}

/**
 * The next free name for a new element: points A, B, …, Z, A1, B1, …;
 * lines g, h, …, z, g1, …; circles k1, k2, ….
 */
export function nextId(construction: Construction, kind: Kind): Id {
  return graph.nextId(construction, kind);
}

/**
 * The construction as a standalone SVG document that any graphics program can show.
 *
 * - `<metadata id="tiler-construction">` holds the construction as JSON.
 * - Every existing element carries its id and `data-op`; free points are `<circle data-op="point">`
 *   with their location in `cx` and `cy`. Those locations are the `Placement`; all other
 *   coordinates are for display only.
 * - Lines are infinite; they are drawn up to the border of the frame.
 */
export function toSvg(construction: Construction, values: Values, options: SvgOptions): string {
  return svg.toSvg(construction, values, options);
}

/**
 * The placement from locations read out of an SVG document (id → `cx`, `cy` of the free points).
 * `missing` lists the free points without a location; other ids are ignored.
 */
export function placementFrom(construction: Construction, locations: Record<Id, Vec>): { placement: Placement; missing: Id[] } {
  return graph.placementFrom(construction, locations);
}

/** The part of a line inside a frame, from its entry to its exit along the direction a → b; `null` if it misses the frame. */
export function clipLine(a: Vec, b: Vec, frame: Frame): [Vec, Vec] | null {
  return svg.clipLine(a, b, frame);
}
