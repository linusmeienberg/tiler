/**
 * The orbifold: what the views Symmetrie, Orbifold and Parkettierung hand on to
 * each other (as ".orbifold.svg" files, see files.ts). It is fully described by
 *
 * - the symmetry group, given by its patch (null while not yet determined),
 * - the motif: a picture placed in pattern coordinates (null: white), and
 * - the painting: strokes on it.
 *
 * Orbifolds are immutable; every change is an operation returning a new one, and
 * a History keeps the earlier ones for undo / redo. Pictures are shared between
 * states, not copied. This module has no DOM dependency; turning pictures into
 * data URLs and back is left to the caller (see files.ts).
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
export interface OrbifoldGroup {
  patch: Patch;
  /** Where the group came from. */
  origin: "table" | "analyse" | "generate" | "file";
}

/** A picture in pattern coordinates: its pixels cover `rect`. */
export interface Motif<Img = unknown> {
  image: Img;
  rect: Rect;
}

export interface Orbifold<Img = unknown> {
  group: OrbifoldGroup | null;
  motif: Motif<Img> | null;
  strokes: readonly Stroke[];
}

export const EMPTY_ORBIFOLD: Orbifold = { group: null, motif: null, strokes: [] };

/** "*442 (p4m)" */
export function labelOf(g: OrbifoldGroup): string {
  return `${g.patch.conway} (${groupOf(g.patch.conway).iuc})`;
}

/** A group from the table of the 17: its standard patch. */
export function tableGroup(conway: string): OrbifoldGroup {
  return { patch: normalized(groupOf(conway).patch), origin: "table" };
}

// --- operations ---------------------------------------------------------------------

/**
 * A orbifold from a patch placed somewhere (e.g. fitted into a photo) and the
 * content around it: both moved so that the patch is in normal form.
 */
export function placedOrbifold<Img>(patch: Patch, origin: OrbifoldGroup["origin"], content: Motif<Img> | null): Orbifold<Img> {
  const c = centroid(patch.polygon);
  return withGroup(
    { patch: normalized(patch), origin },
    content && { ...content, rect: { ...content.rect, x: content.rect.x - c.x, y: content.rect.y - c.y } },
  );
}

/** A new group: the old content and painting no longer fit; optionally with new content. */
export function withGroup<Img>(group: OrbifoldGroup | null, content: Motif<Img> | null = null): Orbifold<Img> {
  return { group, motif: content, strokes: [] };
}

/** New content (e.g. extracted from the photo again) replaces content and painting. */
export function withMotif<Img>(m: Orbifold<Img>, content: Motif<Img> | null): Orbifold<Img> {
  return { ...m, motif: content, strokes: [] };
}

export function withStrokes<Img>(m: Orbifold<Img>, added: readonly Stroke[]): Orbifold<Img> {
  return added.length ? { ...m, strokes: [...m.strokes, ...added] } : m;
}

export function withoutStrokes<Img>(m: Orbifold<Img>): Orbifold<Img> {
  return m.strokes.length ? { ...m, strokes: [] } : m;
}

// --- file format --------------------------------------------------------------------

export const FILE_FORMAT = "tiler-orbifold";
export const FILE_VERSION = 1;

export interface OrbifoldFile {
  format: typeof FILE_FORMAT;
  version: number;
  group: GroupData | null;
  motif: { image: string; rect: Rect } | null; // image as data URL
  strokes: Stroke[];
}

/** A group as stored in files. */
export interface GroupData {
  patch: Patch;
  origin?: OrbifoldGroup["origin"];
}

export function groupToData(g: OrbifoldGroup): GroupData {
  return { patch: g.patch, origin: g.origin };
}

/** Throws an Error with a message for the user if the data is incomplete or no orbifold. */
export function groupFromData(data: unknown): OrbifoldGroup {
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
  if (typeof version !== "number") throw new Error("Die Datei ist kein tiler-Orbifold.");
  if (version > FILE_VERSION) throw new Error("Die Datei stammt aus einer neueren tiler-Version.");
  if (version < FILE_VERSION) throw new Error("Die Datei stammt aus einer älteren tiler-Version und lässt sich nicht mehr öffnen.");
}

/** The orbifold as a JSON-able object; `encode` turns a picture into a data URL. */
export function toFile<Img>(m: Orbifold<Img>, encode: (img: Img) => string): OrbifoldFile {
  const g = m.group;
  return {
    format: FILE_FORMAT,
    version: FILE_VERSION,
    group: g && groupToData(g),
    motif: m.motif && { image: encode(m.motif.image), rect: m.motif.rect },
    strokes: m.strokes.map((s) => ({ points: s.points, color: s.color, width: s.width })),
  };
}

/**
 * Read a orbifold file (already parsed from JSON). Throws an Error with a message
 * for the user if it is not a valid tiler orbifold. `decode` turns a data URL into
 * a picture.
 */
export async function fromFile<Img>(data: unknown, decode: (url: string) => Promise<Img>): Promise<Orbifold<Img>> {
  const f = data as Partial<OrbifoldFile> | null;
  if (!f || typeof f !== "object" || f.format !== FILE_FORMAT) throw new Error("Die Datei ist kein tiler-Orbifold.");
  checkVersion(f.version);
  const group = f.group ? groupFromData(f.group) : null;
  let content: Motif<Img> | null = null;
  if (f.motif) {
    if (typeof f.motif.image !== "string" || !isRect(f.motif.rect)) throw new Error("Der Inhalt in der Datei ist unvollständig.");
    content = { image: await decode(f.motif.image), rect: f.motif.rect };
  }
  const strokes = Array.isArray(f.strokes)
    ? f.strokes
        .filter((s) => s && Array.isArray(s.points) && s.points.every(isPoint) && typeof s.color === "string" && typeof s.width === "number")
        .map((s) => ({ points: s.points, color: s.color, width: s.width }))
    : [];
  return { group, motif: content, strokes };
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

// --- file names: <name>.<symbol>.orbifold.svg ----------------------------------------

/**
 * The file name of an orbifold: its name and its group's crystallographic symbol (p4m – Conway's *442 has a *, which file
 * systems dislike).
 */
export function orbifoldFileName(name: string, symbol: string): string {
  const safeName = name.replace(/[\\/:*?"<>|]/g, "").trim() || "orbifold";
  return `${safeName}.${groupOf(symbol).iuc}.orbifold.svg`;
}

/** The name to offer when saving again: without the symbol (crystallographic, or Conway's with ★ for *) and the ending. */
export function baseName(file: string): string {
  const m = /^(.*)\.([^.]+)\.orbifold\.svg$/i.exec(file);
  if (m && GROUPS.some((g) => g.iuc === m[2] || g.conway === m[2].replace(/★/g, "*"))) return m[1];
  return file.replace(/(\.orbifold)?\.svg$/i, "");
}
