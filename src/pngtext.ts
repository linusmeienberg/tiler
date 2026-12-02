/**
 * Text in PNG files: tiler keeps the exact mosaic data in an iTXt chunk (UTF-8),
 * so the file stays an ordinary picture that any program can show. No DOM.
 */

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && SIGNATURE.every((b, i) => bytes[i] === b);
}

interface Chunk {
  type: string;
  start: number; // offset of the length field
  data: Uint8Array;
}

function chunks(png: Uint8Array): Chunk[] {
  if (!isPng(png)) throw new Error("Die Datei ist kein PNG-Bild.");
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const out: Chunk[] = [];
  let p = 8;
  while (p + 12 <= png.length) {
    const len = view.getUint32(p);
    const type = String.fromCharCode(...png.subarray(p + 4, p + 8));
    if (p + 12 + len > png.length) throw new Error("Das PNG-Bild ist beschädigt.");
    out.push({ type, start: p, data: png.subarray(p + 8, p + 8 + len) });
    p += 12 + len;
    if (type === "IEND") break;
  }
  return out;
}

const utf8 = new TextEncoder();
const fromUtf8 = new TextDecoder();

/** A copy of `png` with an uncompressed iTXt chunk `keyword` = `text`, inserted before IEND. */
export function withText(png: Uint8Array, keyword: string, text: string): Uint8Array {
  const end = chunks(png).find((c) => c.type === "IEND");
  if (!end) throw new Error("Das PNG-Bild ist beschädigt.");
  // keyword \0, compression flag 0, method 0, language "" \0, translated keyword "" \0, text
  const body = new Uint8Array([...utf8.encode(keyword), 0, 0, 0, 0, 0, ...utf8.encode(text)]);
  const chunk = new Uint8Array(12 + body.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, body.length);
  chunk.set(utf8.encode("iTXt"), 4);
  chunk.set(body, 8);
  view.setUint32(8 + body.length, crc32(chunk.subarray(4, 8 + body.length)));
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, end.start), 0);
  out.set(chunk, end.start);
  out.set(png.subarray(end.start), end.start + chunk.length);
  return out;
}

/** The uncompressed tEXt / iTXt entries of a PNG. */
export function readText(png: Uint8Array): Map<string, string> {
  const out = new Map<string, string>();
  for (const c of chunks(png)) {
    if (c.type !== "tEXt" && c.type !== "iTXt") continue;
    const nul = c.data.indexOf(0);
    if (nul < 0) continue;
    const keyword = fromUtf8.decode(c.data.subarray(0, nul));
    if (c.type === "tEXt") {
      out.set(keyword, String.fromCharCode(...c.data.subarray(nul + 1)));
      continue;
    }
    if (c.data[nul + 1] !== 0) continue; // compressed: not written by tiler
    const language = c.data.indexOf(0, nul + 3);
    const translated = language < 0 ? -1 : c.data.indexOf(0, language + 1);
    if (translated < 0) continue;
    out.set(keyword, fromUtf8.decode(c.data.subarray(translated + 1)));
  }
  return out;
}
