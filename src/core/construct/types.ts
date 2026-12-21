/**
 * Data types of the construction engine: compass-and-straightedge
 * constructions as a list of steps, and where their free points lie.
 *
 * All types are plain JSON data. Coordinates are those of an SVG document:
 * x to the right, y down.
 */

/** Name of a step and of the element it makes. Letters, digits, `_` and `-`, starting with a letter or `_`. */
export type Id = string;

/**
 * Name of a group of elements. A step lists the groups it belongs to in `tags`; it may be in several.
 * Letters (of any language), digits, `_` and `-`, starting with a letter. Tags say nothing about how a group looks: see `Style`.
 */
export type Tag = string;

/** A location in the plane. */
export interface Vec {
  x: number;
  y: number;
}

/** A free point: the only step without inputs. Its location is not part of the construction, but of a `Placement`. */
export interface PointStep {
  id: Id;
  op: "point";
  tags?: Tag[];
}

/** The straightedge: the infinite line through two points, directed from the first to the second. */
export interface LineStep {
  id: Id;
  op: "line";
  tags?: Tag[];
  through: [Id, Id];
}

/** The compass: the circle around the point `center` through the point `through`. */
export interface CircleStep {
  id: Id;
  op: "circle";
  tags?: Tag[];
  center: Id;
  through: Id;
}

/**
 * An intersection point of two lines or circles.
 *
 * Two lines meet in one point; `pick` is then 0. Otherwise `pick` chooses one of two solutions
 * by its position relative to the inputs, so that a dragged construction does not jump between them:
 *
 * - line and circle: along the direction of the line, 0 comes first, 1 second;
 * - two circles: seen from the center of `of[0]` towards the center of `of[1]`, with u this direction
 *   and v the direction to the solution, 0 has u.x·v.y − u.y·v.x > 0, 1 has it < 0.
 *
 * Where the two touch, both picks give the same point.
 */
export interface IntersectStep {
  id: Id;
  op: "intersect";
  tags?: Tag[];
  of: [Id, Id];
  pick: 0 | 1;
}

/** One step of a construction. */
export type Step = PointStep | LineStep | CircleStep | IntersectStep;

/**
 * A construction in general: how each element follows from earlier ones, without coordinates.
 * A step may only use steps before it in the list.
 */
export interface Construction {
  format: "tiler-construction";
  version: 1;
  steps: Step[];
  /** What is cut out of the construction; absent: nothing. */
  shapes?: Shapes;
}

/** A segment: the part of the line `on` between two points on it. */
export interface SegmentEdge {
  id: Id;
  op: "segment";
  on: Id;
  from: Id;
  to: Id;
  tags?: Tag[];
}

/**
 * An arc: the part of the circle `on` between two points on it. The points divide the circle into two arcs; this is
 * the one passed when going from `from` to `to` in the direction from the x axis to the y axis (clockwise as seen, y pointing down).
 */
export interface ArcEdge {
  id: Id;
  op: "arc";
  on: Id;
  from: Id;
  to: Id;
  tags?: Tag[];
}

/** A piece of a line or circle, of which tiles are bounded. */
export type Edge = SegmentEdge | ArcEdge;

/**
 * A tile: the area inside a closed chain of edges. `boundary` lists them in order around the tile; each shares one end
 * (the same point, by its id) with the next, the last with the first, and no corner is passed twice. The direction of the single edges does not matter.
 */
export interface Tile {
  id: Id;
  boundary: Id[];
  tags?: Tag[];
}

/**
 * Edges and tiles: they are not steps of the construction (no step can use them), but cut shapes out of its lines and circles.
 * Their ids are unique together with those of the steps.
 */
export interface Shapes {
  edges: Edge[];
  tiles: Tile[];
}

/** The kind of an edge or tile. */
export type ShapeKind = "segment" | "arc" | "tile";

/** Where the free points lie: one location for every `point` step. */
export type Placement = Record<Id, Vec>;

/** How the elements of a group are drawn. */
export interface TagStyle {
  hidden: boolean;
  /** As `#rrggbb`; absent: the usual one. */
  color?: string;
  /** Lines and circles dashed. */
  dashed?: boolean;
}

/**
 * How the groups are drawn. Where an element is in several, it is hidden if any of them is hidden, dashed if
 * any is dashed, and has the colour of the last one (in the order of the keys) that sets a colour.
 */
export type Style = Record<Tag, TagStyle>;

/** How a tile is drawn. Colours as `#rrggbb`; `null`: none. */
export interface TileStyle {
  fill: string | null;
  /** The line along its edges. */
  stroke: string | null;
  line: "solid" | "dashed" | "dotted";
}

/** A construction as a drawing: the steps, the locations of the free points, the look of the groups (absent: `defaultStyle`) and of single tiles (absent: `defaultTileStyle`). */
export interface Sketch {
  construction: Construction;
  placement: Placement;
  style?: Style;
  tileStyles?: Record<Id, TileStyle>;
}

/**
 * What a point tool aims at: a point that is there already, an intersection
 * without a point so far, or an empty spot (a new free point).
 */
export type PointTarget =
  | { kind: "existing"; id: Id; at: Vec }
  | { kind: "intersection"; of: [Id, Id]; pick: 0 | 1; at: Vec }
  | { kind: "free"; at: Vec };

/** A sketch after adding an element, and the id of that element; `null`: nothing could be added. */
export interface Added {
  sketch: Sketch;
  id: Id | null;
}

/** A sketch after a change to its graph. `done` is false where the change is not possible; the sketch is then the old one. */
export interface Edited {
  sketch: Sketch;
  done: boolean;
}

/**
 * A group read as a construction to use again: from points as inputs it makes further elements.
 * The perpendicular bisector, for example, makes a line from two points.
 */
export interface Procedure {
  group: Tag;
  /** The points it starts from, in construction order: those its steps use but do not make. */
  inputs: Id[];
  /** The steps a copy consists of, in construction order. */
  steps: Id[];
  /** The edges and tiles a copy consists of. */
  shapes: Id[];
  /** Those among `steps` and `shapes` that no other of them uses: what the construction is for. */
  results: Id[];
}

/** A sketch after applying a procedure, and which element stands for each input and step of the original; `null`: not possible. */
export interface Applied {
  sketch: Sketch;
  ids: Record<Id, Id> | null;
}

/** A sketch after intersecting two curves, and the ids of all their intersection points. */
export interface Intersected {
  sketch: Sketch;
  ids: Id[];
}

/** A point with its coordinates. */
export interface PointValue {
  kind: "point";
  x: number;
  y: number;
}

/** A line through `a` and `b`, directed from `a` to `b`. */
export interface LineValue {
  kind: "line";
  a: Vec;
  b: Vec;
}

/** A circle by center and radius. */
export interface CircleValue {
  kind: "circle";
  center: Vec;
  radius: number;
}

/** An element with coordinates. */
export type Value = PointValue | LineValue | CircleValue;

/** The kind of an element: what a step makes. */
export type Kind = Value["kind"];

/**
 * All elements with coordinates. `null`: the element does not exist for this placement
 * (circles that do not meet, parallel lines, a line through two equal points, or an input that does not exist).
 */
export type Values = Record<Id, Value | null>;

/** A segment with coordinates. */
export interface SegmentValue {
  kind: "segment";
  a: Vec;
  b: Vec;
}

/** An arc with coordinates: from `a` at the angle `start` (radians, from the x axis towards the y axis) on by `sweep` > 0 to `b`. */
export interface ArcValue {
  kind: "arc";
  a: Vec;
  b: Vec;
  center: Vec;
  radius: number;
  start: number;
  sweep: number;
}

/** An edge with coordinates. */
export type EdgeValue = SegmentValue | ArcValue;

/** A tile with coordinates: its edges in order; those `reversed` are passed from `b` to `a`. */
export interface TileValue {
  kind: "tile";
  pieces: { edge: EdgeValue; reversed: boolean }[];
}

/** An edge or a tile with coordinates. */
export type ShapeValue = EdgeValue | TileValue;

/** All edges and tiles with coordinates. `null`: it does not exist for this placement (a point is missing or is not on the curve, or two points are the same). */
export type ShapeValues = Record<Id, ShapeValue | null>;

/** What is wrong with a construction, at which step, and (where it applies) with which input. */
export interface Problem {
  code:
    | "not-a-construction"
    | "bad-step"
    | "bad-id"
    | "bad-tag"
    | "duplicate-id"
    | "unknown-input"
    | "wrong-kind"
    | "bad-shape";
  /** Index of the step in the list; −1: the document as a whole, or the edge or tile `input`. */
  step: number;
  input?: Id;
}

/** A construction read from JSON, or the problems that prevent it. */
export type ParseResult = { ok: true; construction: Construction } | { ok: false; problems: Problem[] };

/** An axis-aligned rectangle. */
export interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** How `toSvg` draws a construction. */
export interface SvgOptions {
  /** The part of the plane shown; lines end at its border. */
  frame: Frame;
  /** The look of the groups; absent: `defaultStyle`. */
  style?: Style;
  /** The look of single tiles; absent: `defaultTileStyle`. */
  tileStyles?: Record<Id, TileStyle>;
  /** Title of the document. */
  title?: string;
}
