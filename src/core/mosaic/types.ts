/**
 * Data types of mosaics: tiles (core/tile) and bands (core/band) put together in the plane, each a copy of an item of the
 * mosaic's library moved by a motion, and the rapport – the smallest part that repeats, given by two translations.
 *
 * All types are plain JSON data. Coordinates are those of an SVG document: x to the right, y down.
 */
import type { Tile, Vec } from "../tile/types";
import type { BandLine, BandLook, CrossingChoice } from "../band/types";

/**
 * A motion of the plane, as SVG writes it (`matrix(a b c d e f)`): (x, y) goes to (a·x + c·y + e, b·x + d·y + f).
 * In a mosaic only turns, mirrors and moves: a·d − b·c is 1 or −1, and the linear part keeps lengths.
 */
export interface Motion {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

/** A tile or band of the library put into the mosaic. Its id is unique among the placements. */
export interface Placement {
  id: string;
  /** The id of the tile or band in the library. */
  item: string;
  motion: Motion;
}

/**
 * The rapport: the mosaic repeats when moved by any whole combination of `a` and `b` (two translations that are not
 * parallel). `origin` is a corner of its cell, the parallelogram origin + s·a + t·b with s, t in [0, 1).
 */
export interface Rapport {
  origin: Vec;
  a: Vec;
  b: Vec;
}

/**
 * A mosaic, as a file holds it: the tiles and band lines it is made of (each once; ids unique among both), where they are,
 * the look of its bands (absent: as `defaultBandLook` with a width fitting the mosaic), the decisions at crossings of
 * its bands, and its rapport if it has one. With a rapport, a decision holds for every copy of its crossing, and its
 * place is the one in the cell of the rapport.
 */
export interface MosaicDoc {
  format: "tiler-mosaic";
  version: 1;
  library: Tile[];
  bands: BandLine[];
  placements: Placement[];
  bandLook?: BandLook;
  choices: CrossingChoice[];
  rapport?: Rapport;
}

/** What is wrong with a mosaic: at which placement (−1: the document; −2: the rapport), or which library item. */
export interface MosaicProblem {
  code: "not-a-mosaic" | "bad-tile" | "bad-band" | "duplicate-item" | "bad-placement" | "duplicate-placement" | "unknown-item" | "not-a-motion" | "bad-rapport";
  placement: number;
  item?: string;
}

/** A mosaic read from JSON, or the problems that prevent it. */
export type MosaicParseResult = { ok: true; mosaic: MosaicDoc } | { ok: false; problems: MosaicProblem[] };
