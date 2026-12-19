import { describe, expect, it } from "vitest";
import { translations } from "../../src/groups/patch";
import { GROUPS } from "../../src/groups/table";
import {
  baseName,
  parsePictureFileName,
  pictureFileName,
  pictureMeta,
  readPictureMeta,
  rectangularPeriod,
  tableGroup,
} from "../../src/mosaic/mosaic";
import { isPng, readText, withText } from "../../src/mosaic/pngtext";

// Smallest valid PNG: 1×1 grey pixel.
const TINY = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNoAAAAggCBd81ytgAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);

describe("text in PNG files", () => {
  it("writes an iTXt chunk before IEND and reads it back (UTF-8)", () => {
    const text = JSON.stringify({ symbol: "*442", name: "Fliesen ★ äöü" });
    const out = withText(TINY, "tiler-mosaic", text);
    expect(isPng(out)).toBe(true);
    expect(out.length).toBeGreaterThan(TINY.length);
    expect(readText(out).get("tiler-mosaic")).toBe(text);
    // IEND stays last
    expect(String.fromCharCode(...out.subarray(out.length - 8, out.length - 4))).toBe("IEND");
  });

  it("finds nothing in a plain PNG and rejects non-PNGs", () => {
    expect(readText(TINY).size).toBe(0);
    expect(() => readText(new Uint8Array([1, 2, 3]))).toThrow();
  });
});

describe("file names <name>.<symbol>.tiling.png", () => {
  it("round-trips every group, with * written as ★", () => {
    for (const g of GROUPS) {
      const file = pictureFileName("Meine Fliesen", g.conway);
      expect(file).not.toContain("*");
      expect(parsePictureFileName(file)).toEqual({ name: "Meine Fliesen", symbol: g.conway });
      expect(baseName(file)).toBe("Meine Fliesen");
    }
  });

  it("rejects names without a known group", () => {
    expect(parsePictureFileName("foto.png")).toBeNull();
    expect(parsePictureFileName("a.p4m.tiling.png")).toBeNull();
  });
});

describe("rectangular period", () => {
  it("exists for all table groups with the default lattice except the oblique ones", () => {
    for (const g of GROUPS) {
      const { t1, t2 } = translations(tableGroup(g.conway).patch);
      const p = rectangularPeriod(t1, t2);
      if (g.family === "affine") expect(p).toBeNull();
      else expect(p).not.toBeNull();
    }
  });

  it("is √3 tall for the hexagonal lattice", () => {
    const p = rectangularPeriod({ x: 1, y: 0 }, { x: 0.5, y: Math.sqrt(3) / 2 })!;
    expect(p.w).toBeCloseTo(1);
    expect(p.h).toBeCloseTo(Math.sqrt(3));
  });
});

describe("picture metadata", () => {
  it("round-trips the group, rect and seamless flag", () => {
    const g = tableGroup("*632");
    const meta = readPictureMeta(JSON.stringify(pictureMeta(g, { x: 1, y: 2, w: 3, h: 4 }, true)));
    expect(meta.rect).toEqual({ x: 1, y: 2, w: 3, h: 4 });
    expect(meta.seamless).toBe(true);
    expect(meta.group.patch).toEqual(g.patch);
  });

  it("reports broken data", () => {
    expect(() => readPictureMeta("{")).toThrow(/beschädigt/);
    expect(() => readPictureMeta(JSON.stringify({ format: "x" }))).toThrow(/kein tiler-Mosaik/);
  });
});
