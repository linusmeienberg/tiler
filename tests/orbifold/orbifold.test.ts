import { describe, expect, it } from "vitest";
import { check } from "../../src/groups/patch";
import { GROUPS } from "../../src/groups/table";
import {
  EMPTY_ORBIFOLD,
  fromFile,
  toFile,
  withMotif,
  withGroup,
  withoutStrokes,
  withStrokes,
  tableGroup,
  baseName,
  orbifoldFileName,
  type Orbifold,
} from "../../src/orbifold/orbifold";
import { History } from "../../src/shared/history";

const group = tableGroup;

const stroke = (x: number) => ({ points: [{ x, y: 0 }, { x: x + 5, y: 3 }], color: "#b91c1c", width: 6 });

describe("orbifold operations", () => {
  it("a new group clears content and painting; new content clears the painting", () => {
    const m1: Orbifold<string> = withGroup(group("442"), { image: "photo", rect: { x: 0, y: 0, w: 10, h: 10 } });
    const m2 = withStrokes(m1, [stroke(1)]);
    expect(m2.strokes).toHaveLength(1);
    expect(withMotif(m2, null).strokes).toHaveLength(0);
    const m3 = withGroup<string>(group("632"));
    expect(m3.motif).toBeNull();
    expect(m3.strokes).toHaveLength(0);
    expect(withoutStrokes(m2).strokes).toHaveLength(0);
    expect(withoutStrokes(m3)).toBe(m3); // nothing to clear: same state, no history entry
  });
});

describe("history", () => {
  it("undoes and redoes; a new step drops the redo branch", () => {
    const h = new History<Orbifold>(EMPTY_ORBIFOLD);
    const seen: Orbifold[] = [];
    h.subscribe((m) => seen.push(m));
    const a = withGroup(group("442"));
    const b = withStrokes(a, [stroke(1)]);
    h.apply(a);
    h.apply(b);
    expect(h.current).toBe(b);
    expect(h.undo()).toBe(true);
    expect(h.current).toBe(a);
    expect(h.undo()).toBe(true);
    expect(h.current).toBe(EMPTY_ORBIFOLD);
    expect(h.undo()).toBe(false);
    expect(h.redo()).toBe(true);
    expect(h.current).toBe(a);
    const c = withStrokes(a, [stroke(9)]);
    h.apply(c);
    expect(h.canRedo).toBe(false);
    expect(seen).toEqual([a, b, a, EMPTY_ORBIFOLD, a, c]);
  });

  it("ignores applying the same state", () => {
    const h = new History<Orbifold>(EMPTY_ORBIFOLD);
    h.apply(EMPTY_ORBIFOLD);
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
    const m: Orbifold<string> = withStrokes(withGroup(group(conway), { image: "PIXELS", rect: { x: -5, y: 2, w: 40, h: 30 } }), [stroke(1), stroke(2)]);
    const json = JSON.parse(JSON.stringify(toFile(m, (img) => `data:image/png;base64,${img}`)));
    const back = await fromFile<string>(json, async (url) => url.split(",")[1]);
    expect(back.motif).toEqual(m.motif);
    expect(back.strokes).toEqual(m.strokes);
    expect(back.group!.origin).toBe("table"); // kept (an explicitly opened file is marked by the caller)
    // The same patch: the group and its fundamental domain.
    expect(back.group!.patch).toEqual(m.group!.patch);
    expect(check(back.group!.patch)).toEqual([]);
  });

  it("an empty orbifold survives too", async () => {
    const back = await fromFile(JSON.parse(JSON.stringify(toFile(EMPTY_ORBIFOLD, () => ""))), async () => null);
    expect(back).toEqual({ group: null, motif: null, strokes: [] });
  });

  it("rejects other files with a message for the user", async () => {
    await expect(fromFile({ hello: 1 }, async () => null)).rejects.toThrow("kein tiler-Orbifold");
    await expect(fromFile({ format: "tiler-orbifold", version: 99 }, async () => null)).rejects.toThrow("neueren");
    await expect(fromFile({ format: "tiler-orbifold", version: 0, group: null }, async () => null)).rejects.toThrow("älteren");
    // A patch that is no orbifold of its group.
    const bad = JSON.parse(JSON.stringify(toFile(withGroup(group("442")), () => "")));
    bad.group.patch.conway = "632";
    await expect(fromFile(bad, async () => null)).rejects.toThrow("kein Orbifold");
    await expect(
      fromFile({ format: "tiler-orbifold", version: 1, group: { patch: { conway: "442" } }, motif: null, strokes: [] }, async () => null),
    ).rejects.toThrow("unvollständig");
  });
});

describe("file names", () => {
  it.each(GROUPS.map((g) => [g.conway, g.iuc] as const))("%s: name and the crystallographic symbol %s", (conway, iuc) => {
    const file = orbifoldFileName("Meine Fliesen", conway);
    expect(file).toBe(`Meine Fliesen.${iuc}.orbifold.svg`);
    expect(baseName(file)).toBe("Meine Fliesen");
    // files of before, with Conway's symbol
    expect(baseName(`Meine Fliesen.${conway.replace(/\*/g, "★")}.orbifold.svg`)).toBe("Meine Fliesen");
  });
  it("other names keep what they say", () => {
    expect(baseName("zeichnung.svg")).toBe("zeichnung");
    expect(baseName("x.orbifold.svg")).toBe("x");
    expect(orbifoldFileName(" / ", "442")).toBe("orbifold.p4.orbifold.svg");
  });
});
