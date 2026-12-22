/**
 * Data types of bands: lines of segments and circular arcs with exactly given corners, drawn as bands of a width, with
 * their edges; where bands cross, one lies over the other. Bands are made in the view Parkettierung, as an interlace
 * (Flechtband) or a single strand.
 *
 * All types are plain JSON data. Coordinates are those of an SVG document: x to the right, y down.
 */
import type { TileEdge, Vec } from "../tile/types";

/** How a band is drawn: its width, the colour inside and of its two edges (`null`: none), and the width of each edge. */
export interface BandLook {
  width: number;
  fill: string | null;
  edge: string | null;
  edgeWidth: number;
}

/**
 * A band along its corners, joined in order by its edges (as in a tile: `edges[i]` runs from `corners[i]` to the next).
 * An open band has one edge less than corners; a `closed` one returns to its first corner. Its id is unique in its set.
 */
export interface Band {
  id: string;
  corners: Vec[];
  edges: TileEdge[];
  closed: boolean;
  look: BandLook;
}

/** A place along a band: its id, and the length along it from its first corner. */
export interface BandPlace {
  band: string;
  at: number;
}

/** Where two bands (or one band twice) cross: the location, and the two places there along the bands. */
export interface Crossing {
  at: Vec;
  places: [BandPlace, BandPlace];
}

/** A decision at a crossing: which of the two places lies over the other. */
export interface CrossingChoice {
  at: Vec;
  over: BandPlace;
}

/**
 * A set of bands, as a file holds it, with the decisions made at crossings. Crossings without a decision follow the
 * rule of interlaces: along each band, over and under take turns.
 */
export interface BandSet {
  format: "tiler-bands";
  version: 1;
  bands: Band[];
  choices: CrossingChoice[];
}

/** What is wrong with a band (by its index), or with the set as a whole (index −1). */
export interface BandProblem {
  code: "not-a-band-set" | "bad-band" | "bad-id" | "duplicate-id" | "too-few-corners" | "edge-count" | "same-corners" | "not-on-arc" | "bad-look" | "bad-choice";
  band: number;
}

/** A band set read from JSON, or the problems that prevent it. */
export type BandParseResult = { ok: true; set: BandSet } | { ok: false; problems: BandProblem[] };
