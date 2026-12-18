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
import type { OrbifoldDomain } from "./canonical";
import type { Stroke } from "./cell";
import { DEFAULT_PARAMS, findGroup, GROUPS, realize, type LatticeParams, type Realization } from "./groups";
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
  /** A fixed orbifold (e.g. the one placed into the photo); otherwise the canonical one is built. */
  domain?: OrbifoldDomain;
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

/** A group from the table of the 17, with the given (default) lattice. */
export function tableGroup(conway: string, params: LatticeParams = DEFAULT_PARAMS): MosaicGroup {
  const group = findGroup(conway);
  const r = realize(group, params);
  const f = { x: 0.2137, y: 0.1312 }; // generic, in lattice coordinates
  return {
    label: `${group.conway} (${group.iuc})`,
    symbol: group.conway,
    realization: r,
    table: { group: group.conway, params: { ...params } },
    base: { x: f.x * r.a1.x + f.y * r.a2.x, y: f.x * r.a1.y + f.y * r.a2.y },
    reference: { x: 0, y: 0 },
    origin: "table",
  };
}

// --- operations ---------------------------------------------------------------------

/**
 * The same group moved by s (x ↦ x + s): elements conjugated, points moved.
 * Patch and tiling are unchanged up to this translation, so where a group was
 * found (e.g. its place in the photo) is not part of the state.
 */
export function movedGroup(g: MosaicGroup, s: Point): MosaicGroup {
  const { a1, a2 } = g.realization;
  const det = a1.x * a2.y - a1.y * a2.x;
  const cosets = g.realization.cosets.map((h) => {
    // x ↦ h(x − s) + s, its translation reduced into the unit cell again.
    const tx = h.tx + s.x - (h.a * s.x + h.b * s.y);
    const ty = h.ty + s.y - (h.c * s.x + h.d * s.y);
    const u = (tx * a2.y - ty * a2.x) / det;
    const v = (a1.x * ty - a1.y * tx) / det;
    const fu = u - Math.floor(u + 1e-7);
    const fv = v - Math.floor(v + 1e-7);
    return { ...h, tx: fu * a1.x + fv * a2.x, ty: fu * a1.y + fv * a2.y };
  });
  const move = (p: Point): Point => ({ x: p.x + s.x, y: p.y + s.y });
  const { table: _table, domain, ...rest } = g;
  return {
    ...rest,
    realization: realizationFromCosets(a1, a2, cosets),
    base: move(g.base),
    reference: move(g.reference),
    ...(domain
      ? { domain: { ...domain, polygon: domain.polygon.map(move), singular: domain.singular.map((z) => ({ ...z, point: move(z.point) })) } }
      : {}),
  };
}

/** Content moved by s, like movedGroup. */
export function movedContent<Img>(c: MosaicContent<Img>, s: Point): MosaicContent<Img> {
  return { ...c, rect: { ...c.rect, x: c.rect.x + s.x, y: c.rect.y + s.y } };
}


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
  group: GroupData | null;
  content: { image: string; rect: Rect } | null; // image as data URL
  strokes: Stroke[];
}

/** A group as stored in files. */
export interface GroupData {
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
  domain?: OrbifoldDomain;
}

export function groupToData(g: MosaicGroup): GroupData {
  return {
    label: g.label,
    symbol: g.symbol,
    a1: g.realization.a1,
    a2: g.realization.a2,
    cosets: g.realization.cosets,
    table: g.table,
    base: g.base,
    reference: g.reference,
    origin: g.origin,
    ...(g.domain ? { domain: g.domain } : {}),
  };
}

/** Throws an Error with a message for the user if the data is incomplete. */
export function groupFromData(data: unknown): MosaicGroup {
  const g = data as Partial<GroupData> | null;
  if (!g || !isPoint(g.a1) || !isPoint(g.a2) || !Array.isArray(g.cosets) || !g.cosets.every(isIsometry) || !isPoint(g.base) || !isPoint(g.reference)) {
    throw new Error("Die Symmetriegruppe in der Datei ist unvollständig.");
  }
  return {
    label: String(g.label ?? g.symbol ?? ""),
    symbol: String(g.symbol ?? ""),
    realization: realizationFromCosets(g.a1, g.a2, g.cosets),
    table: g.table,
    base: g.base,
    reference: g.reference,
    origin: (["table", "analyse", "generate", "file"] as const).find((o) => o === g.origin) ?? "file",
    ...(isDomain(g.domain) ? { domain: g.domain } : {}),
  };
}

/** The mosaic as a JSON-able object; `encode` turns a picture into a data URL. */
export function toFile<Img>(m: Mosaic<Img>, encode: (img: Img) => string): MosaicFile {
  const g = m.group;
  return {
    format: FILE_FORMAT,
    version: FILE_VERSION,
    group: g && groupToData(g),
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
  const group = f.group ? groupFromData(f.group) : null;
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
const isDomain = (d: unknown): d is OrbifoldDomain =>
  !!d &&
  Array.isArray((d as OrbifoldDomain).polygon) &&
  (d as OrbifoldDomain).polygon.every(isPoint) &&
  Array.isArray((d as OrbifoldDomain).edges) &&
  (d as OrbifoldDomain).edges.length === (d as OrbifoldDomain).polygon.length &&
  Array.isArray((d as OrbifoldDomain).singular);
const isIsometry = (g: unknown): g is Isometry =>
  !!g && (["a", "b", "c", "d", "tx", "ty"] as const).every((k) => isNum((g as Isometry)[k]));

// --- picture files: <name>.<symbol>.tiling.png ------------------------------------------

/**
 * A mosaic saved as a picture (design doc O5): the PNG shows the pattern – a
 * seamless tile where the lattice allows one – with the painting baked in.
 * The exact group and where the picture lies in the pattern are kept as text
 * inside the PNG (key PNG_KEY). The file name repeats the group for people.
 */
export const PNG_KEY = "tiler-mosaic";

export interface PictureMeta {
  format: typeof FILE_FORMAT;
  version: number;
  group: GroupData;
  /** Where the picture lies in pattern coordinates. */
  rect: Rect;
  /** The picture is one period of the pattern: it tiles the plane side by side. */
  seamless: boolean;
}

export function pictureMeta(g: MosaicGroup, rect: Rect, seamless: boolean): PictureMeta {
  return { format: FILE_FORMAT, version: FILE_VERSION, group: groupToData(g), rect, seamless };
}

/** Throws an Error with a message for the user. */
export function readPictureMeta(text: string): { group: MosaicGroup; rect: Rect; seamless: boolean } {
  let m: Partial<PictureMeta>;
  try {
    m = JSON.parse(text) as Partial<PictureMeta>;
  } catch {
    throw new Error("Die tiler-Daten im Bild sind beschädigt.");
  }
  if (m.format !== FILE_FORMAT) throw new Error("Die Datei ist kein tiler-Mosaik.");
  if (typeof m.version !== "number" || m.version > FILE_VERSION) throw new Error("Die Datei stammt aus einer neueren tiler-Version.");
  if (!isRect(m.rect)) throw new Error("Die tiler-Daten im Bild sind unvollständig.");
  return { group: groupFromData(m.group), rect: m.rect, seamless: m.seamless === true };
}

/**
 * The shortest horizontal and vertical lattice vectors, if the lattice has both
 * (then an axis-parallel rectangle of that size is a period of the pattern).
 */
export function rectangularPeriod(a1: Point, a2: Point, maxCoefficient = 4): { w: number; h: number } | null {
  let w = Infinity;
  let h = Infinity;
  const scale = Math.max(Math.hypot(a1.x, a1.y), Math.hypot(a2.x, a2.y));
  const eps = 1e-6 * scale;
  for (let m = -maxCoefficient; m <= maxCoefficient; m++) {
    for (let n = -maxCoefficient; n <= maxCoefficient; n++) {
      if (m === 0 && n === 0) continue;
      const x = m * a1.x + n * a2.x;
      const y = m * a1.y + n * a2.y;
      if (Math.abs(y) < eps) w = Math.min(w, Math.abs(x));
      if (Math.abs(x) < eps) h = Math.min(h, Math.abs(y));
    }
  }
  return Number.isFinite(w) && Number.isFinite(h) ? { w, h } : null;
}

/** Conway symbols use *, which file systems dislike: written as ★ in file names. */
export function pictureFileName(name: string, symbol: string): string {
  const safeName = name.replace(/[\\/:*?"<>|]/g, "").trim() || "mosaik";
  return `${safeName}.${symbol.replace(/\*/g, "★")}.tiling.png`;
}

/** Name and Conway symbol from "<name>.<symbol>.tiling.png" (null if it is not such a name). */
export function parsePictureFileName(file: string): { name: string; symbol: string } | null {
  const m = /^(.*)\.([^.]+)\.tiling\.png$/i.exec(file);
  if (!m) return null;
  const symbol = m[2].replace(/★/g, "*");
  return GROUPS.some((g) => g.conway === symbol) ? { name: m[1], symbol } : null;
}

/** Without the data inside the file: the base name to offer when saving again. */
export function baseName(file: string): string {
  return parsePictureFileName(file)?.name ?? file.replace(/\.tiler\.json$|\.json$|\.png$/i, "");
}
