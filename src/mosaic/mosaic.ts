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
import { centroid } from "../geometry/polygon";
import { check, normalized, type Patch, type PatchEdge } from "../groups/patch";
import { GROUPS, groupOf } from "../groups/table";
import type { Point } from "../geometry/isometry";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The symmetry group, given by its orbifold patch alone: the patch determines
 * the group, its fundamental domain and how copies of it cover the plane
 * (groups/patch.ts). The patch is in normal form – centroid at the origin – so
 * where it was found (e.g. its place in a photo) is not part of the state.
 */
export interface MosaicGroup {
  patch: Patch;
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

/** "*442 (p4m)" */
export function labelOf(g: MosaicGroup): string {
  return `${g.patch.conway} (${groupOf(g.patch.conway).iuc})`;
}

/** A group from the table of the 17: its standard patch. */
export function tableGroup(conway: string): MosaicGroup {
  return { patch: normalized(groupOf(conway).patch), origin: "table" };
}

// --- operations ---------------------------------------------------------------------

/**
 * A mosaic from a patch placed somewhere (e.g. fitted into a photo) and the
 * content around it: both moved so that the patch is in normal form.
 */
export function placedMosaic<Img>(patch: Patch, origin: MosaicGroup["origin"], content: MosaicContent<Img> | null): Mosaic<Img> {
  const c = centroid(patch.polygon);
  return withGroup(
    { patch: normalized(patch), origin },
    content && { ...content, rect: { ...content.rect, x: content.rect.x - c.x, y: content.rect.y - c.y } },
  );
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
/** 2: the group as its orbifold patch (1 stored a lattice and coset representatives). */
export const FILE_VERSION = 2;

export interface MosaicFile {
  format: typeof FILE_FORMAT;
  version: number;
  group: GroupData | null;
  content: { image: string; rect: Rect } | null; // image as data URL
  strokes: Stroke[];
}

/** A group as stored in files. */
export interface GroupData {
  patch: Patch;
  origin?: MosaicGroup["origin"];
}

export function groupToData(g: MosaicGroup): GroupData {
  return { patch: g.patch, origin: g.origin };
}

/** Throws an Error with a message for the user if the data is incomplete or no orbifold. */
export function groupFromData(data: unknown): MosaicGroup {
  const g = data as Partial<GroupData> | null;
  const p = g?.patch as Partial<Patch> | undefined;
  if (
    !p ||
    typeof p.conway !== "string" ||
    !GROUPS.some((x) => x.conway === p.conway) ||
    !Array.isArray(p.polygon) ||
    !p.polygon.every(isPoint) ||
    !Array.isArray(p.edges) ||
    !p.edges.every(isEdge)
  ) {
    throw new Error("Die Symmetriegruppe in der Datei ist unvollständig.");
  }
  const patch: Patch = { conway: p.conway, polygon: p.polygon, edges: p.edges };
  const problems = check(patch);
  if (problems.length) throw new Error(`Die Symmetriegruppe in der Datei ist kein Orbifold: ${problems[0]}`);
  return { patch: normalized(patch), origin: (["table", "analyse", "generate", "file"] as const).find((o) => o === g!.origin) ?? "file" };
}

function checkVersion(version: unknown): void {
  if (typeof version !== "number") throw new Error("Die Datei ist kein tiler-Mosaik.");
  if (version > FILE_VERSION) throw new Error("Die Datei stammt aus einer neueren tiler-Version.");
  if (version < FILE_VERSION) throw new Error("Die Datei stammt aus einer älteren tiler-Version und lässt sich nicht mehr öffnen.");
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
  checkVersion(f.version);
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

const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isPoint = (p: unknown): p is Point => !!p && isNum((p as Point).x) && isNum((p as Point).y);
const isRect = (r: unknown): r is Rect =>
  !!r && isNum((r as Rect).x) && isNum((r as Rect).y) && isNum((r as Rect).w) && isNum((r as Rect).h);
const isEdge = (e: unknown): e is PatchEdge =>
  !!e &&
  ((e as PatchEdge).kind === "mirror" ||
    ((e as PatchEdge).kind === "glued" &&
      Number.isInteger((e as { partner: number }).partner) &&
      ["rotation", "translation", "glide"].includes((e as { via: string }).via)));

// --- picture files: <name>.<symbol>.tiling.png ------------------------------------------

/**
 * A mosaic saved as a picture (design doc O5): the PNG shows the pattern – a
 * seamless tile where the translations allow one – with the painting baked in.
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
  checkVersion(m.version);
  if (!isRect(m.rect)) throw new Error("Die tiler-Daten im Bild sind unvollständig.");
  return { group: groupFromData(m.group), rect: m.rect, seamless: m.seamless === true };
}

/**
 * The shortest horizontal and vertical translations, if the group has both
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
export function pictureFileName(name: string, symbol: string, ext: "png" | "svg" = "png"): string {
  const safeName = name.replace(/[\\/:*?"<>|]/g, "").trim() || "mosaik";
  return `${safeName}.${symbol.replace(/\*/g, "★")}.tiling.${ext}`;
}

/** Name and Conway symbol from "<name>.<symbol>.tiling.png" or ".svg" (null if it is not such a name). */
export function parsePictureFileName(file: string): { name: string; symbol: string } | null {
  const m = /^(.*)\.([^.]+)\.tiling\.(png|svg)$/i.exec(file);
  if (!m) return null;
  const symbol = m[2].replace(/★/g, "*");
  return GROUPS.some((g) => g.conway === symbol) ? { name: m[1], symbol } : null;
}

/** Without the data inside the file: the base name to offer when saving again. */
export function baseName(file: string): string {
  return parsePictureFileName(file)?.name ?? file.replace(/\.tiler\.json$|\.json$|\.png$|\.svg$/i, "");
}
