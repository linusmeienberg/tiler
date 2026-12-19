/**
 * The mosaic in the browser: saving it as a picture file and opening it again
 * (design doc O5), and keeping the current mosaic across reloads.
 *
 * File format: "<name>.<symbol>.tiling.png" – an ordinary PNG showing the
 * pattern (a seamless tile where the translations allow one), with the exact group
 * inside as text. Without that text (e.g. after an image editor dropped it),
 * group and tile are derived from the file name and the picture's size.
 * Older ".tiler.json" files still open.
 */
import { normalized, transformed, translations } from "../groups/patch";
import { groupOf } from "../groups/table";
import {
  baseName,
  fromFile,
  parsePictureFileName,
  pictureFileName,
  pictureMeta,
  PNG_KEY,
  readPictureMeta,
  rectangularPeriod,
  tableGroup,
  toFile,
  type MosaicGroup,
  type Rect,
} from "./mosaic";
import { contentFromPicture, tileOf, type AppMosaic, type Picture } from "./picture";
import { isPng, readText, withText } from "./pngtext";

const AUTOSAVE_KEY = "tiler.mosaic";

/** The name the mosaic was last opened or saved under (offered when saving again). */
let currentName = "mosaik";

export function encodePicture(p: Picture): string {
  return p.toDataURL("image/png");
}

function loadPicture(url: string): Promise<Picture> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d")!.drawImage(img, 0, 0);
      resolve(c);
    };
    img.onerror = () => reject(new Error("Das Bild in der Datei ist beschädigt."));
    img.src = url;
  });
}

export const decodePicture = loadPicture;

/** The mosaic as PNG bytes with its data inside; null while it has no group. */
async function mosaicPng(m: AppMosaic): Promise<Uint8Array | null> {
  const tile = tileOf(m);
  if (!tile || !m.group) return null;
  const blob = await new Promise<Blob | null>((resolve) => tile.canvas.toBlob(resolve, "image/png"));
  if (!blob) return null;
  const png = new Uint8Array(await blob.arrayBuffer());
  return withText(png, PNG_KEY, JSON.stringify(pictureMeta(m.group, tile.rect, tile.seamless)));
}

/** Save the mosaic as "<name>.<symbol>.tiling.png" – with a save dialog where the browser has one. */
export async function saveMosaicFile(m: AppMosaic): Promise<void> {
  const png = await mosaicPng(m);
  if (!png || !m.group) throw new Error("Das Mosaik ist leer.");
  const blob = new Blob([png as BlobPart], { type: "image/png" });
  const suggested = pictureFileName(currentName, m.group.patch.conway);
  const picker = (window as unknown as { showSaveFilePicker?: (o: object) => Promise<FileSystemFileHandle> }).showSaveFilePicker;
  if (picker) {
    try {
      const handle = await picker({ suggestedName: suggested, types: [{ description: "tiler-Mosaik (PNG)", accept: { "image/png": [".png"] } }] });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      currentName = baseName(handle.name);
      return;
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return; // the user cancelled
      // otherwise fall back to a plain download
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = suggested;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** Read a mosaic from a file the user picked; throws an Error with a message for the user. */
export async function openMosaicFile(file: File): Promise<AppMosaic> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let m: AppMosaic;
  if (isPng(bytes)) {
    m = await fromPng(bytes, file.name);
  } else {
    let data: unknown;
    try {
      data = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      throw new Error("Die Datei ist kein tiler-Mosaik (erwartet: ein PNG-Bild »name.symbol.tiling.png«).");
    }
    m = await fromFile(data, decodePicture);
  }
  currentName = baseName(file.name);
  return m.group ? { ...m, group: { ...m.group, origin: "file" } } : m;
}

async function fromPng(bytes: Uint8Array, fileName: string): Promise<AppMosaic> {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "image/png" }));
  let picture: Picture;
  try {
    picture = await loadPicture(url);
  } finally {
    URL.revokeObjectURL(url);
  }
  const text = readText(bytes).get(PNG_KEY);
  const { group, rect, seamless } = text ? readPictureMeta(text) : fromFileName(fileName, picture);
  const content = contentFromPicture(group, picture, rect, seamless);
  if (!content) throw new Error("Für die Symmetriegruppe in der Datei ließ sich kein Fundamentalbereich bauen.");
  return { group, content, strokes: [] };
}

/**
 * Without data inside: the group from the file name, the picture taken as one
 * rectangular period of its translations (the aspect ratio must fit).
 */
function fromFileName(fileName: string, picture: Picture): { group: MosaicGroup; rect: Rect; seamless: boolean } {
  const parsed = parsePictureFileName(fileName);
  if (!parsed) {
    throw new Error("Das Bild enthält keine tiler-Daten, und der Dateiname nennt keine Symmetriegruppe (erwartet: »name.symbol.tiling.png«, z. B. »fliesen.★442.tiling.png«).");
  }
  const aspect = picture.height / picture.width;
  let group = tableGroup(parsed.symbol);
  // Groups that may be stretched along their axes take the picture's aspect ratio.
  const standard = translations(group.patch);
  const first = rectangularPeriod(standard.t1, standard.t2);
  if (groupOf(parsed.symbol).family === "stretch" && first) {
    const k = (aspect * first.w) / first.h;
    group = { ...group, patch: normalized(transformed(group.patch, { a: 1, b: 0, c: 0, d: k, tx: 0, ty: 0 })) };
  }
  const { t1, t2 } = translations(group.patch);
  const period = rectangularPeriod(t1, t2);
  if (!period || Math.abs(period.h / period.w - aspect) > 0.03 * aspect) {
    throw new Error(`Das Bild enthält keine tiler-Daten, und sein Seitenverhältnis passt nicht zu einer Kachel der Gruppe ${parsed.symbol}.`);
  }
  return { group: { ...group, origin: "file" }, rect: { x: 0, y: 0, ...period }, seamless: true };
}

/** Keep the current mosaic in the browser (best effort: storage may be full or unavailable). */
export function autosave(m: AppMosaic): void {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(toFile(m, encodePicture)));
  } catch {
    /* quota or no storage: the next save will try again */
  }
}

export async function restore(): Promise<AppMosaic | null> {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    return raw ? await fromFile(JSON.parse(raw), decodePicture) : null;
  } catch {
    return null;
  }
}
