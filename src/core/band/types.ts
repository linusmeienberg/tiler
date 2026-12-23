/**
 * Data types of bands. In the view Parkettierung a band is a flat line – band lines of segments and circular arcs with
 * exactly given corners, open or closed. In the view Mosaik the placed lines whose ends meet exactly are joined into
 * strands, drawn as bands of a width with their edges; where strands cross, one lies over the other.
 *
 * All types are plain JSON data. Coordinates are those of an SVG document: x to the right, y down.
 */
import type { TileEdge, Vec } from "../tile/types";

/**
 * A line along its corners, joined in order by its edges (as in a tile: `edges[i]` runs from `corners[i]` to the next).
 * An open line has one edge less than corners; a `closed` one returns to its first corner. Its id is unique in its set.
 * Band lines and strands alike are such lines.
 */
export interface BandLine {
  id: string;
  corners: Vec[];
  edges: TileEdge[];
  closed: boolean;
}

/**
 * A composite band: band lines that belong together and are placed as one – in the Parkettierung typically a line and some
 * of its images under the symmetry there. The ids of its lines are unique in the set (`<group id>-1`, …), as is its own.
 */
export interface BandGroup {
  id: string;
  lines: BandLine[];
}

/** A set of band lines, as a file holds it; with its composite bands (absent: none). */
export interface BandSet {
  format: "tiler-bands";
  version: 1;
  lines: BandLine[];
  groups?: BandGroup[];
}

/** How bands are drawn: their width, the colour inside and of their two edges (`null`: none), and the width of each edge. */
export interface BandLook {
  width: number;
  fill: string | null;
  edge: string | null;
  edgeWidth: number;
}

/** A place along a strand: its id, and the length along it from its first corner. */
export interface BandPlace {
  band: string;
  at: number;
}

/**
 * Where two strands (or one strand twice) cross: the location, the two places there, the directions in which the
 * strands pass (radians, between 0 and π: the same either way along a strand), and which place lies over.
 */
export interface Crossing {
  at: Vec;
  places: [BandPlace, BandPlace];
  directions: [number, number];
  over: 0 | 1;
}

/**
 * A decision at a crossing: the strand passing in direction `over` (radians, between 0 and π) lies over there. It
 * names no strand, so that it holds for every copy of the crossing moved by the rapport.
 */
export interface CrossingChoice {
  at: Vec;
  over: number;
}

/**
 * What is wrong with a band line (by its index), or with the set as a whole (index −1). In a composite band: `group` is its
 * index, `band` that of the line (−1: the group itself).
 */
export interface BandProblem {
  code: "not-a-band-set" | "bad-band" | "bad-id" | "duplicate-id" | "too-few-corners" | "edge-count" | "same-corners" | "not-on-arc" | "too-few-parts";
  band: number;
  group?: number;
}

/** A band set read from JSON, or the problems that prevent it. */
export type BandParseResult = { ok: true; set: BandSet } | { ok: false; problems: BandProblem[] };
