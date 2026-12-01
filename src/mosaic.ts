/**
 * The mosaic: the program's working state (design doc, L1 and L6). It is fully
 * described by
 *
 * - the symmetry group (null while not yet determined), and
 * - the content of the fundamental domain: a picture placed in pattern
 *   coordinates (null: white) plus painted strokes.
 *
 * Mosaics are immutable; every change is an operation returning a new one, and
 * a History keeps the earlier ones for undo / redo. Pictures are shared between
 * states, not copied. This module has no DOM dependency; turning pictures into
 * data URLs and back is left to the caller (see mosaicio.ts).
 */
import type { Stroke } from "./cell";
import type { LatticeParams, Realization } from "./groups";
import { translation, type Isometry, type Point } from "./isometry";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MosaicGroup {
  label: string; // "*442 (p4m)"
  symbol: string; // "*442"
  realization: Realization;
  /** For groups from the table: the entry and its lattice. */
  table?: { group: string; params: LatticeParams };
  /** Selects which copy of the orbifold is shown (internal; no longer a user-facing start point). */
  base: Point;
  /** Decides the choices the group leaves open (see canonical.ts). */
  reference: Point;
  /** Where the group came from. */
  origin: "table" | "analyse" | "generate" | "file";
}

/** A picture in pattern coordinates: its pixels cover `rect`. */
export interface MosaicContent<Img = unknown> {
  image: Img;
  rect: Rect;
}

export interface Mosaic<Img = unknown> {
  group: MosaicGroup | null;
  content: MosaicContent<Img> | null;
  strokes: readonly Stroke[];
}

export const EMPTY_MOSAIC: Mosaic = { group: null, content: null, strokes: [] };

// --- operations ---------------------------------------------------------------------

/** A new group: the old content and painting no longer fit; optionally with new content. */
export function withGroup<Img>(group: MosaicGroup | null, content: MosaicContent<Img> | null = null): Mosaic<Img> {
  return { group, content, strokes: [] };
}

/** New content (e.g. extracted from the photo again) replaces content and painting. */
export function withContent<Img>(m: Mosaic<Img>, content: MosaicContent<Img> | null): Mosaic<Img> {
  return { ...m, content, strokes: [] };
}

export function withStrokes<Img>(m: Mosaic<Img>, added: readonly Stroke[]): Mosaic<Img> {
  return added.length ? { ...m, strokes: [...m.strokes, ...added] } : m;
}

export function withoutStrokes<Img>(m: Mosaic<Img>): Mosaic<Img> {
  return m.strokes.length ? { ...m, strokes: [] } : m;
}

// --- history ------------------------------------------------------------------------

/** Undo / redo over immutable states. */
export class History<T> {
  private past: T[] = [];
  private future: T[] = [];
  private listeners = new Set<(state: T) => void>();

  constructor(
    private state: T,
    private readonly limit = 200,
  ) {}

  get current(): T {
    return this.state;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  /** Make `next` the current state (no-op if it is the same object). */
  apply(next: T): void {
    if (next === this.state) return;
    this.past.push(this.state);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
    this.set(next);
  }

  /** Start over from `state` without history (e.g. the mosaic restored at startup). */
  reset(state: T): void {
    this.past = [];
    this.future = [];
    this.set(state);
  }

  undo(): boolean {
    const prev = this.past.pop();
    if (prev === undefined) return false;
    this.future.push(this.state);
    this.set(prev);
    return true;
  }

  redo(): boolean {
    const next = this.future.pop();
    if (next === undefined) return false;
    this.past.push(this.state);
    this.set(next);
    return true;
  }

  subscribe(fn: (state: T) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private set(next: T): void {
    this.state = next;
    for (const fn of this.listeners) fn(next);
  }
}

// --- file format --------------------------------------------------------------------

export const FILE_FORMAT = "tiler-mosaic";
export const FILE_VERSION = 1;

export interface MosaicFile {
  format: typeof FILE_FORMAT;
  version: number;
  group: {
    label: string;
    symbol: string;
    a1: Point;
    a2: Point;
    /** One element per coset of the lattice, identity first. */
    cosets: Isometry[];
    table?: { group: string; params: LatticeParams };
    base: Point;
    reference: Point;
    origin?: MosaicGroup["origin"];
  } | null;
  content: { image: string; rect: Rect } | null; // image as data URL
  strokes: Stroke[];
}

/** The mosaic as a JSON-able object; `encode` turns a picture into a data URL. */
export function toFile<Img>(m: Mosaic<Img>, encode: (img: Img) => string): MosaicFile {
  const g = m.group;
  return {
    format: FILE_FORMAT,
    version: FILE_VERSION,
    group: g && {
      label: g.label,
      symbol: g.symbol,
      a1: g.realization.a1,
      a2: g.realization.a2,
      cosets: g.realization.cosets,
      table: g.table,
      base: g.base,
      reference: g.reference,
      origin: g.origin,
    },
    content: m.content && { image: encode(m.content.image), rect: m.content.rect },
    strokes: m.strokes.map((s) => ({ points: s.points, color: s.color, width: s.width })),
  };
}

/**
 * Read a mosaic file (already parsed from JSON). Throws an Error with a message
 * for the user if it is not a valid tiler mosaic. `decode` turns a data URL into
 * a picture.
 */
export async function fromFile<Img>(data: unknown, decode: (url: string) => Promise<Img>): Promise<Mosaic<Img>> {
  const f = data as Partial<MosaicFile> | null;
  if (!f || typeof f !== "object" || f.format !== FILE_FORMAT) throw new Error("Die Datei ist kein tiler-Mosaik.");
  if (typeof f.version !== "number" || f.version > FILE_VERSION) {
    throw new Error("Die Datei stammt aus einer neueren tiler-Version.");
  }
  let group: MosaicGroup | null = null;
  if (f.group) {
    const g = f.group;
    if (!isPoint(g.a1) || !isPoint(g.a2) || !Array.isArray(g.cosets) || !g.cosets.every(isIsometry) || !isPoint(g.base) || !isPoint(g.reference)) {
      throw new Error("Die Symmetriegruppe in der Datei ist unvollständig.");
    }
    group = {
      label: String(g.label ?? g.symbol ?? ""),
      symbol: String(g.symbol ?? ""),
      realization: realizationFromCosets(g.a1, g.a2, g.cosets),
      table: g.table,
      base: g.base,
      reference: g.reference,
      origin: (["table", "analyse", "generate", "file"] as const).find((o) => o === g.origin) ?? "file",
    };
  }
  let content: MosaicContent<Img> | null = null;
  if (f.content) {
    if (typeof f.content.image !== "string" || !isRect(f.content.rect)) throw new Error("Der Inhalt in der Datei ist unvollständig.");
    content = { image: await decode(f.content.image), rect: f.content.rect };
  }
  const strokes = Array.isArray(f.strokes)
    ? f.strokes
        .filter((s) => s && Array.isArray(s.points) && s.points.every(isPoint) && typeof s.color === "string" && typeof s.width === "number")
        .map((s) => ({ points: s.points, color: s.color, width: s.width }))
    : [];
  return { group, content, strokes };
}

/** Lattice + cosets → realization with generators (translations and the non-identity cosets). */
export function realizationFromCosets(a1: Point, a2: Point, cosets: Isometry[]): Realization {
  return {
    a1,
    a2,
    cosets,
    generators: [
      { name: "t₁", g: translation(a1) },
      { name: "t₂", g: translation(a2) },
      ...cosets.slice(1).map((g, i) => ({ name: `g${i + 1}`, g })),
    ],
  };
}

const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isPoint = (p: unknown): p is Point => !!p && isNum((p as Point).x) && isNum((p as Point).y);
const isRect = (r: unknown): r is Rect =>
  !!r && isNum((r as Rect).x) && isNum((r as Rect).y) && isNum((r as Rect).w) && isNum((r as Rect).h);
const isIsometry = (g: unknown): g is Isometry =>
  !!g && (["a", "b", "c", "d", "tx", "ty"] as const).every((k) => isNum((g as Isometry)[k]));
