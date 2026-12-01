/**
 * The mosaic in the browser: pictures as PNG data URLs, saving to and opening
 * from a file, and keeping the current mosaic across reloads.
 */
import { fromFile, toFile } from "./mosaic";
import type { AppMosaic, Picture } from "./orbsource";

const AUTOSAVE_KEY = "tiler.mosaic";

export function encodePicture(p: Picture): string {
  return p.toDataURL("image/png");
}

export function decodePicture(url: string): Promise<Picture> {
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

export function mosaicJson(m: AppMosaic): string {
  return JSON.stringify(toFile(m, encodePicture));
}

/** Offer the mosaic as a file download. */
export function saveMosaicFile(m: AppMosaic): void {
  const blob = new Blob([mosaicJson(m)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  const name = (m.group?.symbol ?? "leer").replace(/\*/g, "stern").replace(/[^\w-]/g, "");
  a.download = `mosaik-${name}.tiler.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** Read a mosaic from a file the user picked; throws an Error with a message for the user. */
export async function openMosaicFile(file: File): Promise<AppMosaic> {
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error("Die Datei ist kein tiler-Mosaik.");
  }
  const m = await fromFile(data, decodePicture);
  return m.group ? { ...m, group: { ...m.group, origin: "file" } } : m;
}

/** Keep the current mosaic in the browser (best effort: storage may be full or unavailable). */
export function autosave(m: AppMosaic): void {
  try {
    localStorage.setItem(AUTOSAVE_KEY, mosaicJson(m));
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
