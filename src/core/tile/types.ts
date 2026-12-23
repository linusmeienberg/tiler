/**
 * Data types of tiles: closed outlines of segments and circular arcs with exactly given corners, and their look.
 * Tiles are made in the view Parkettierung and put together in the view Mosaik.
 *
 * All types are plain JSON data. Coordinates are those of an SVG document: x to the right, y down.
 */

/** A location in the plane. */
export interface Vec {
  x: number;
  y: number;
}

/**
 * The edge from one corner of a tile to the next: straight, or along a circle around `center`, in the direction from the
 * x axis to the y axis (`clockwise` as seen, y pointing down) or against it. Both corners lie on that circle.
 */
export type TileEdge = { kind: "segment" } | { kind: "arc"; center: Vec; clockwise: boolean };

/** How a tile is drawn. Colours as `#rrggbb`; `null`: none. */
export interface TileLook {
  fill: string | null;
  /** The line along its outline. */
  stroke: string | null;
  line: "solid" | "dashed" | "dotted";
}

/**
 * A tile: the area inside its corners, joined in order by its edges – `edges[i]` runs from `corners[i]` to the next
 * corner, the last one back to the first. Its id is unique in its set.
 */
export interface Tile {
  id: string;
  corners: Vec[];
  edges: TileEdge[];
  look: TileLook;
}

/**
 * A composite tile: tiles that belong together and are placed as one – in the Parkettierung typically a tile and some of
 * its images under the symmetry there. Each part keeps its own outline and look; the ids of the parts are unique in the set
 * (`<group id>-1`, `-2`, …), as is the group's own.
 */
export interface TileGroup {
  id: string;
  tiles: Tile[];
}

/** A set of tiles, as a file holds it; with its composite tiles (absent: none). */
export interface TileSet {
  format: "tiler-tiles";
  version: 1;
  tiles: Tile[];
  groups?: TileGroup[];
}

/**
 * What is wrong with a tile (by its index), or with the set as a whole (index −1). In a composite tile: `group` is its
 * index, `tile` that of the part (−1: the group itself).
 */
export interface TileProblem {
  code: "not-a-tile-set" | "bad-tile" | "bad-id" | "duplicate-id" | "too-few-corners" | "edge-count" | "same-corners" | "not-on-arc" | "bad-look" | "too-few-parts";
  tile: number;
  group?: number;
}

/** A tile set read from JSON, or the problems that prevent it. */
export type TileParseResult = { ok: true; set: TileSet } | { ok: false; problems: TileProblem[] };

/** An axis-aligned rectangle. */
export interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}
