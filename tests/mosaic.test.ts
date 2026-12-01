import { describe, expect, it } from "vitest";
import { construct } from "../src/construction";
import { findGroup, GROUPS, realize } from "../src/groups";
import { inventory } from "../src/inventory";
import {
  EMPTY_MOSAIC,
  fromFile,
  History,
  toFile,
  withContent,
  withGroup,
  withoutStrokes,
  withStrokes,
  type Mosaic,
  type MosaicGroup,
} from "../src/mosaic";

const params = { size: 100, ratio: 1.3, angleDeg: 74 };

function group(conway: string): MosaicGroup {
  const g = findGroup(conway);
  return {
    label: `${g.conway} (${g.iuc})`,
    symbol: g.conway,
    realization: realize(g, params),
    table: { group: g.conway, params },
    base: { x: 21.37, y: 13.12 },
    reference: { x: 0, y: 0 },
    origin: "table",
  };
}

const stroke = (x: number) => ({ points: [{ x, y: 0 }, { x: x + 5, y: 3 }], color: "#b91c1c", width: 6 });

describe("mosaic operations", () => {
  it("a new group clears content and painting; new content clears the painting", () => {
    const m1: Mosaic<string> = withGroup(group("442"), { image: "photo", rect: { x: 0, y: 0, w: 10, h: 10 } });
    const m2 = withStrokes(m1, [stroke(1)]);
    expect(m2.strokes).toHaveLength(1);
    expect(withContent(m2, null).strokes).toHaveLength(0);
    const m3 = withGroup<string>(group("632"));
    expect(m3.content).toBeNull();
    expect(m3.strokes).toHaveLength(0);
    expect(withoutStrokes(m2).strokes).toHaveLength(0);
    expect(withoutStrokes(m3)).toBe(m3); // nothing to clear: same state, no history entry
  });
});

describe("history", () => {
  it("undoes and redoes; a new step drops the redo branch", () => {
    const h = new History<Mosaic>(EMPTY_MOSAIC);
    const seen: Mosaic[] = [];
    h.subscribe((m) => seen.push(m));
    const a = withGroup(group("442"));
    const b = withStrokes(a, [stroke(1)]);
    h.apply(a);
    h.apply(b);
    expect(h.current).toBe(b);
    expect(h.undo()).toBe(true);
    expect(h.current).toBe(a);
    expect(h.undo()).toBe(true);
    expect(h.current).toBe(EMPTY_MOSAIC);
    expect(h.undo()).toBe(false);
    expect(h.redo()).toBe(true);
    expect(h.current).toBe(a);
    const c = withStrokes(a, [stroke(9)]);
    h.apply(c);
    expect(h.canRedo).toBe(false);
    expect(seen).toEqual([a, b, a, EMPTY_MOSAIC, a, c]);
  });

  it("ignores applying the same state", () => {
    const h = new History<Mosaic>(EMPTY_MOSAIC);
    h.apply(EMPTY_MOSAIC);
    expect(h.canUndo).toBe(false);
  });

  it("keeps at most `limit` steps", () => {
    const h = new History<number>(0, 3);
    for (let i = 1; i <= 10; i++) h.apply(i);
    let n = 0;
    while (h.undo()) n++;
    expect(n).toBe(3);
    expect(h.current).toBe(7);
  });
});

describe("file format", () => {
  it.each(GROUPS.map((g) => [g.conway] as const))("%s survives saving and loading (same group, content, strokes)", async (conway) => {
    const m: Mosaic<string> = withStrokes(withGroup(group(conway), { image: "PIXELS", rect: { x: -5, y: 2, w: 40, h: 30 } }), [stroke(1), stroke(2)]);
    const json = JSON.parse(JSON.stringify(toFile(m, (img) => `data:image/png;base64,${img}`)));
    const back = await fromFile<string>(json, async (url) => url.split(",")[1]);
    expect(back.content).toEqual(m.content);
    expect(back.strokes).toEqual(m.strokes);
    expect(back.group!.symbol).toBe(conway);
    expect(back.group!.origin).toBe("table"); // kept (an explicitly opened file is marked by the caller)
    // The group generated from the saved cosets is the same group.
    const p = back.group!.base;
    const c = construct(back.group!.realization.generators, p, { radius: 800 });
    expect(inventory(c, p)!.symbol).toBe(conway);
  });

  it("an empty mosaic survives too", async () => {
    const back = await fromFile(JSON.parse(JSON.stringify(toFile(EMPTY_MOSAIC, () => ""))), async () => null);
    expect(back).toEqual({ group: null, content: null, strokes: [] });
  });

  it("rejects other files with a message for the user", async () => {
    await expect(fromFile({ hello: 1 }, async () => null)).rejects.toThrow("kein tiler-Mosaik");
    await expect(fromFile({ format: "tiler-mosaic", version: 99 }, async () => null)).rejects.toThrow("neueren");
    await expect(
      fromFile({ format: "tiler-mosaic", version: 1, group: { a1: { x: 1, y: 0 } }, content: null, strokes: [] }, async () => null),
    ).rejects.toThrow("unvollständig");
  });
});
