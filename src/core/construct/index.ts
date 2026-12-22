/**
 * The construction engine: public functions.
 *
 * All functions are pure: plain data in, plain data out, no hidden state and no exceptions.
 * The fixtures in `tests/fixtures/construct` state what `evaluate` has to compute,
 * for implementations in any language; those in `tests/fixtures/construct-edits` do so for
 * `prune`, `detach`, `bind` and `apply`, those in `tests/fixtures/construct-tiles` for `evaluateTiles`.
 */
import type { Added, Applied, ArcEdge, Construction, Edge, EdgeValue, Edited, Frame, Id, Intersected, Kind, ParseResult, Placement, PointTarget, Problem, Procedure, SegmentEdge, Sketch, Step, Style, SvgOptions, Tag, TagStyle, Tile, TileStyle, TileValue, TileValues, Values, Vec } from "./types";
import * as editing from "./editing";
import * as evaluation from "./evaluate";
import * as graph from "./graph";
import * as procedures from "./procedure";
import * as rewiring from "./rewiring";
import * as styling from "./style";
import * as svg from "./svg";
import * as tiling from "./tiles";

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

/** How many layers of steps every element stands on: 0 for free points, otherwise one more than the highest of its inputs. */
export function orders(construction: Construction): Record<Id, number> {
  return graph.orders(construction);
}

/** The free points of a construction, in order: the points a `Placement` has to locate. */
export function freePoints(construction: Construction): Id[] {
  return graph.freePoints(construction);
}

/**
 * Check a construction: ids well-formed and unique, inputs defined earlier and of the right kind
 * (points for `line` and `circle`, lines or circles for `intersect`), and
 * tiles bounded by one closed chain of segments on lines and arcs on circles. An empty list: it is valid.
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
 * lines g, h, …, z, g1, …; circles k1, k2, …; tiles T1, ….
 */
export function nextId(construction: Construction, kind: Kind | "tile"): Id {
  return graph.nextId(construction, kind);
}

/**
 * What a point tool at `at` aims at: the nearest existing point within `radius`, otherwise the
 * nearest intersection of two lines or circles within it, otherwise the empty spot.
 * `values` are those of the construction.
 */
export function targetAt(construction: Construction, values: Values, at: Vec, radius: number): PointTarget {
  return editing.targetAt(construction, values, at, radius);
}

/** The line or circle passing nearest to `at`, within `radius`; those in `except` are left out. `null`: none. */
export function curveAt(construction: Construction, values: Values, at: Vec, radius: number, except: Id[] = []): Id | null {
  return editing.curveAt(construction, values, at, radius, except);
}

/** All elements passing within `radius` of `at`: points first, then lines and circles, each from the nearest to the farthest. */
export function elementsAt(construction: Construction, values: Values, at: Vec, radius: number): Id[] {
  return editing.elementsAt(construction, values, at, radius);
}

/**
 * The elements inside a frame: points in it, circles entirely in it, and lines (which are infinite) if both
 * points that define them are in it.
 */
export function elementsIn(values: Values, frame: Frame): Id[] {
  return editing.elementsIn(values, frame);
}

/** Add the point a target stands for: an existing point (or a step for the same intersection) stays as it is, otherwise a new `intersect` or `point` step follows. */
export function withPoint(sketch: Sketch, target: PointTarget): Added {
  return editing.withPoint(sketch, target);
}

/** Add the line through two points; if there is one already (in either direction), that is the result. `null` for a point with itself. */
export function withLine(sketch: Sketch, a: Id, b: Id): Added {
  return editing.withLine(sketch, a, b);
}

/** Add the circle around `center` through `through`; if it is there already, that is the result. `null` for a point with itself. */
export function withCircle(sketch: Sketch, center: Id, through: Id): Added {
  return editing.withCircle(sketch, center, through);
}

/**
 * Add all intersection points of two lines or circles that exist for the sketch's placement: none, one or two.
 * Where a point lies already, that point is taken instead of a new one.
 */
export function withIntersections(sketch: Sketch, a: Id, b: Id): Intersected {
  return editing.withIntersections(sketch, a, b);
}

/** Delete elements together with everything that depends on them, and the locations no longer needed. Unknown ids are ignored. */
export function prune(sketch: Sketch, ids: Id[]): Edited {
  return rewiring.prune(sketch, ids);
}

/**
 * Take elements out, but keep what is built on them; points that lose their definition become
 * free points where they are.
 *
 * - An intersection point turns into a free point of the same name.
 * - A line or circle is deleted, and the intersection points on it become free points. Tiles
 *   with an edge on it are deleted, too.
 *
 * Nothing moves, and the points keep their tags. Free points, tiles and unknown ids among the elements are passed over. Not possible if there
 * is nothing else among them, nor if a point to be freed does not exist for the present placement.
 */
export function detach(sketch: Sketch, ids: Id[]): Edited {
  return rewiring.detach(sketch, ids);
}

/**
 * Make a free point depend on the rest of the construction: the reverse of `detach`, and the way
 * to put a construction with free points as its inputs to use.
 *
 * - Bound to an intersection, it becomes that intersection point and keeps its name.
 * - Bound to an existing point, it is replaced by that point everywhere. Elements that become the
 *   same this way (a line through the same points, for example) are merged into the earlier one,
 *   which keeps its own tags.
 *
 * Steps are reordered where needed. Not possible if the target depends on the point itself, if it is
 * an empty spot, if a line, circle, intersection or edge would be left with the same input twice, or if a tile would lose its area.
 */
export function bind(sketch: Sketch, id: Id, target: PointTarget): Edited {
  return rewiring.bind(sketch, id, target);
}

/**
 * A group as a construction to use again.
 *
 * - Its inputs are the points its elements are built from without being made in the group. Free points
 *   are always inputs, whether they are in the group or not.
 * - Lines and circles cannot be inputs: where an intersection point of the group lies on one that is
 *   outside, this line or circle is taken as a step, too.
 *
 * - A tile takes the lines and circles along that its edges lie on, and the intersection points at its corners.
 *
 * `steps` is empty if there is nothing in the group but free points.
 */
export function procedureOf(construction: Construction, group: Tag): Procedure {
  return procedures.procedureOf(construction, group);
}

/**
 * Apply a procedure: add a copy of its steps that starts from other points, one for each input in their order.
 *
 * Elements that are there already (the same line, circle or intersection) are taken instead of new ones.
 * Tiles are copied with their look. The copy has the tags of the original, except for that of the group itself; it is independent of the original afterwards.
 * Not possible if the number of points is wrong, or if a step would use the same input twice.
 */
export function apply(sketch: Sketch, procedure: Procedure, points: Id[]): Applied {
  return procedures.apply(sketch, procedure, points);
}

/** The tiles of a construction; empty if it has none. */
export function tilesOf(construction: Construction): Tile[] {
  return tiling.tilesOf(construction);
}

/** Compute all tiles; `values` are those of the construction (see `evaluate`). */
export function evaluateTiles(construction: Construction, values: Values): TileValues {
  return tiling.evaluateTiles(construction, values);
}

/** Compute a single edge; `null`: an end is missing or is not on the curve, or both are the same. */
export function evaluateEdge(edge: Edge, values: Values): EdgeValue | null {
  return tiling.evaluateEdge(edge, values);
}

/** The segment between two points, on a line through both, which is added to the construction if there is none. `edge` is `null` for a point with itself. */
export function segmentBetween(sketch: Sketch, from: Id, to: Id): { sketch: Sketch; edge: SegmentEdge | null } {
  return tiling.segmentBetween(sketch, from, to);
}

/** The circles that pass through a point, whether they are defined by it or not. */
export function circlesThrough(sketch: Sketch, point: Id): Id[] {
  return tiling.circlesThrough(sketch, point);
}

/** Of the two arcs of a circle between two points, the one nearer to `at`. `null`: the points are not both on the circle, or are the same. */
export function arcNear(sketch: Sketch, circle: Id, from: Id, to: Id, at: Vec): ArcEdge | null {
  return tiling.arcNear(sketch, circle, from, to, at);
}

/** Add the tile bounded by these edges, in order; if it is there already, that is the result. `null` if they are not one closed chain. */
export function withTile(sketch: Sketch, boundary: Edge[]): Added {
  return tiling.withTile(sketch, boundary);
}

/** The tiles a place lies in, the topmost first. */
export function tilesAt(tiles: TileValues, at: Vec): Id[] {
  return tiling.tilesAt(tiles, at);
}

/** Of the edges of all tiles, the one passing nearest to `at`, within `radius`; `null`: none. */
export function edgeNear(construction: Construction, tiles: TileValues, at: Vec, radius: number): Edge | null {
  return tiling.edgeNear(construction, tiles, at, radius);
}

/** The tiles that lie entirely inside a frame. */
export function tilesIn(tiles: TileValues, frame: Frame): Id[] {
  return tiling.tilesIn(tiles, frame);
}

/** A tile as a polygon, or an edge as a polyline: arcs are divided into short pieces. */
export function outline(value: EdgeValue | TileValue): Vec[] {
  return tiling.outline(value);
}

/** An edge or tile as the `d` of an SVG `<path>`, with true arcs. */
export function pathData(value: EdgeValue | TileValue): string {
  return tiling.pathData(value);
}

/** The look of a tile that has none of its own. */
export function defaultTileStyle(): TileStyle {
  return styling.defaultTileStyle();
}

/** The looks of tiles as CSS, one rule per tile by its id, as `toSvg` writes them. `unit` as in `styleSheet`. */
export function tileStyleSheet(styles: Record<Id, TileStyle>, unit: number): string {
  return styling.tileStyleSheet(styles, unit);
}

/**
 * The looks of tiles from the CSS of an SVG document: the reverse of `tileStyleSheet`. It reads `fill`, `stroke` and
 * `stroke-dasharray` of rules for the ids of tiles; everything else is ignored.
 */
export function tileStylesFrom(construction: Construction, css: string): Record<Id, TileStyle> {
  return styling.tileStylesFrom(construction, css);
}

/** All that has an id and may have tags: steps, then tiles. */
export function elementsOf(construction: Construction): { id: Id; tags?: Tag[] }[] {
  return styling.elementsOf(construction);
}

/** The smallest frame around all points and circles, and `tiles`, widened on every side by `margin` times its larger side; `null` if there are none. */
export function frameAround(values: Values, margin: number, tiles: TileValues = {}): Frame | null {
  return editing.frameAround(values, margin, tiles);
}

/**
 * The construction as a standalone SVG document that any graphics program can show.
 *
 * - `<metadata id="tiler-construction">` holds the construction as JSON.
 * - Every existing element carries its id and `data-op`; free points are `<circle data-op="point">`
 *   with their location in `cx` and `cy`. Those locations are the `Placement`; all other
 *   coordinates are for display only.
 * - Lines are infinite; they are drawn up to the border of the frame.
 * - The tags of an element are classes (`tag-` and the name), and `<style>` holds the look of these groups as CSS.
 *   Hidden elements are part of the document, with `display: none`.
 * - Tiles are `<path data-op="tile">` below the lines. The look of a tile is a CSS rule for its id.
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

/** Whether a string can be the name of a group. */
export function isTag(name: string): boolean {
  return styling.isTag(name);
}

/** The style to begin with: one group `konstruktionshelfer`, for auxiliary lines, which is hidden. */
export function defaultStyle(): Style {
  return styling.defaultStyle();
}

/** All groups of a sketch: those with a style (they may be empty), then others that elements belong to. */
export function tagsOf(sketch: Sketch): Tag[] {
  return styling.tagsOf(sketch);
}

/** Add elements to a group. Unknown ids are ignored; nothing changes if the name is not possible (see `isTag`). */
export function tag(construction: Construction, ids: Id[], name: Tag): Construction {
  return styling.tag(construction, ids, name);
}

/** Take elements out of a group. */
export function untag(construction: Construction, ids: Id[], name: Tag): Construction {
  return styling.untag(construction, ids, name);
}

/** Rename a group, with its style. Not possible if there is no such group, or if the new name is taken or not a name. */
export function renameTag(sketch: Sketch, from: Tag, to: Tag): Edited {
  return styling.renameTag(sketch, from, to);
}

/** Dissolve a group: its elements stay, without the tag; its style goes. */
export function removeTag(sketch: Sketch, name: Tag): Sketch {
  return styling.removeTag(sketch, name);
}

/** How every element is drawn, as the groups it belongs to have it (see `Style` for an element in several). */
export function appearance(sketch: Sketch): Record<Id, TagStyle> {
  return styling.appearance(sketch);
}

/**
 * A style as CSS, as `toSvg` writes it: the classes are `tag-` and the name of the group, together with
 * `curve`, `point` or `name`. Dashes are 6 and 4 times `unit` long.
 */
export function styleSheet(style: Style, unit: number): string {
  return styling.styleSheet(style, unit);
}

/** The names of the points hidden, as CSS (`.name { display: none }`, as `toSvg` writes it); empty where they are `shown`. */
export function namesSheet(shown: boolean): string {
  return styling.namesSheet(shown);
}

/** Whether the CSS of an SVG document leaves the names of the points shown: the reverse of `namesSheet`. */
export function namesShownIn(css: string): boolean {
  return styling.namesShownIn(css);
}

/**
 * The style from the CSS of an SVG document: the reverse of `styleSheet`. Of the rules for groups it reads
 * `display`, `stroke`, `fill` (colours as `#rgb`, `#rrggbb` or `rgb(…)`) and `stroke-dasharray`; everything else is ignored.
 * Groups of `defaultStyle` without a rule get their default.
 */
export function styleFrom(css: string): Style {
  return styling.styleFrom(css);
}

/** The part of a line inside a frame, from its entry to its exit along the direction a → b; `null` if it misses the frame. */
export function clipLine(a: Vec, b: Vec, frame: Frame): [Vec, Vec] | null {
  return svg.clipLine(a, b, frame);
}
