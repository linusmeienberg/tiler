import fs from "node:fs";
import type { Page, TestInfo } from "@playwright/test";
import { clickAt, expect, key, menu, menuItems, saved, start, stored, test, toPage, scale, type Pt } from "./helpers";

type Motion = { a: number; b: number; c: number; d: number; e: number; f: number };
type Placement = { id: string; item: string; motion: Motion };
const doc = async (page: Page) => (await stored(page, "tiler.mosaic")) ?? { placements: [] };
const placements = async (page: Page): Promise<Placement[]> => (await doc(page)).placements;

/** A tile set (a square K1, 40 wide) and a band set (the diagonals B1, B2 of that square) as files, made by the core. */
async function files(page: Page, info: TestInfo): Promise<{ tiles: string; bands: string }> {
  const { tiles, bands } = await page.evaluate(async () => {
    const [tile, band] = ["/src/core/tile/index.ts", "/src/core/band/index.ts"];
    const { tilesSvg } = await import(/* @vite-ignore */ tile);
    const { bandsSvg } = await import(/* @vite-ignore */ band);
    const seg = { kind: "segment" };
    const square = { id: "K1", corners: [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 40 }, { x: 0, y: 40 }], edges: [seg, seg, seg, seg], look: { fill: "#fde9c3", stroke: "#1c1917", line: "solid" } };
    const line = (id: string, a: Pt, b: Pt) => ({ id, corners: [a, b], edges: [seg], closed: false });
    return {
      tiles: tilesSvg({ format: "tiler-tiles", version: 1, tiles: [square] }, "quadrat"),
      bands: bandsSvg({ format: "tiler-bands", version: 1, lines: [line("B1", { x: 0, y: 0 }, { x: 40, y: 40 }), line("B2", { x: 40, y: 0 }, { x: 0, y: 40 })] }, "diagonalen"),
    };
  });
  const out = { tiles: info.outputPath("quadrat.tile.svg"), bands: info.outputPath("diagonalen.band.svg") };
  fs.writeFileSync(out.tiles, tiles);
  fs.writeFileSync(out.bands, bands);
  return out;
}

/** The Mosaik with both sets in its library. */
async function mosaik(page: Page, info: TestInfo) {
  await start(page, "mosaic");
  const f = await files(page, info);
  await page.setInputFiles("#mosaic-tiles-file", [f.tiles, f.bands]);
  await expect(page.locator(".library-tile")).toHaveCount(3);
}

/** Drag the n-th item of the library to a page point. */
async function dragIn(page: Page, n: number, to: Pt): Promise<void> {
  // the library is drawn anew after each drop: wait until the item stands again
  const item = page.locator(".library-tile").nth(n);
  let box: { x: number; y: number; width: number; height: number } | null = null;
  await expect.poll(async () => (box = await item.boundingBox()) !== null).toBe(true);
  box = box!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

const det = (m: Motion) => m.a * m.d - m.b * m.c;

test.describe("Mosaik", () => {
  test("Kacheln aus der Bibliothek ziehen; sie rasten exakt aneinander; drehen, spiegeln, verdoppeln, löschen, ⌘Z", async ({ page }, info) => {
    await mosaik(page, info);
    await dragIn(page, 0, { x: 600, y: 400 });
    await expect.poll(async () => (await placements(page)).length).toBe(1);
    const m1 = (await placements(page))[0].motion;
    // the second a little beside the right edge of the first: it snaps edge to edge
    const k = await scale(page);
    await dragIn(page, 0, { x: 600 + 40 * k + 4, y: 403 });
    await expect.poll(async () => (await placements(page)).length).toBe(2);
    const m2 = (await placements(page))[1].motion;
    expect([m2.e - m1.e, m2.f - m1.f]).toEqual([40, 0]);
    // the second is selected after the drop: turn, back, mirror
    await key(page, "r");
    await expect.poll(async () => Math.atan2((await placements(page))[1].motion.b, (await placements(page))[1].motion.a)).toBeCloseTo(Math.PI / 12, 9);
    await key(page, "Shift+R");
    await expect.poll(async () => (await placements(page))[1].motion.b).toBeCloseTo(0, 9);
    await key(page, "s");
    await expect.poll(async () => det((await placements(page))[1].motion)).toBeLessThan(0);
    await page.keyboard.press("Meta+d");
    await expect.poll(async () => (await placements(page)).length).toBe(3);
    await page.keyboard.press("Delete");
    await expect.poll(async () => (await placements(page)).length).toBe(2);
    await page.keyboard.press("Meta+z");
    await expect.poll(async () => (await placements(page)).length).toBe(3);
  });

  test("der Rapport: drei Ecken; Kopien zeigen und verbergen; Rapport löschen", async ({ page }, info) => {
    await mosaik(page, info);
    await dragIn(page, 0, { x: 600, y: 400 });
    await expect.poll(async () => (await placements(page)).length).toBe(1);
    const { e, f } = (await placements(page))[0].motion;
    await key(page, "t");
    for (const q of [{ x: e, y: f }, { x: e + 40, y: f }, { x: e, y: f + 40 }]) await clickAt(page, q, { x: 2, y: 1 });
    await expect.poll(async () => (await doc(page)).rapport?.a).toEqual({ x: 40, y: 0 });
    expect((await doc(page)).rapport.b).toEqual({ x: 0, y: 40 });
    const items = await menuItems(page, "Ansicht");
    expect(items.map((i) => i.label.replace(/^\W+/, "").trim())).toContain("Kopien des Rapports");
    await menu(page, "Bearbeiten", "Rapport löschen");
    await expect.poll(async () => (await doc(page)).rapport ?? null).toBeNull();
  });

  test("der Rapport ohne Ankerpunkte: Ursprung frei, die Verschiebungen rasten ein, wo die Kopie Ecke auf Ecke legt; ziehen passt ihn ein", async ({ page }, info) => {
    await mosaik(page, info);
    await dragIn(page, 1, { x: 600, y: 400 });
    await expect.poll(async () => (await placements(page)).length).toBe(1);
    await dragIn(page, 2, { x: 600, y: 400 });
    await expect.poll(async () => (await placements(page)).length).toBe(2);
    const p = (await placements(page))[0].motion;
    // the origin off the motif, free
    const o = { x: p.e + 20, y: p.f - 13 };
    await key(page, "t");
    await clickAt(page, o);
    // near o + (40, 0): the copy puts a corner of the diagonals exactly onto another
    await clickAt(page, { x: o.x + 40, y: o.y }, { x: 3, y: 2 });
    await clickAt(page, { x: o.x, y: o.y + 40 }, { x: -2, y: 3 });
    await expect.poll(async () => (await doc(page)).rapport?.a).toEqual({ x: 40, y: 0 });
    const r = (await doc(page)).rapport;
    expect(r.b).toEqual({ x: 0, y: 40 });
    expect(Math.abs(r.origin.x - o.x)).toBeLessThan(2);
    // drag the end of a to o + (40, 40)
    const k = await scale(page);
    const at = await toPage(page, { x: r.origin.x + 40, y: r.origin.y });
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x + 2, at.y + 40 * k - 3, { steps: 6 });
    await page.mouse.up();
    await expect.poll(async () => (await doc(page)).rapport?.a).toEqual({ x: 40, y: 40 });
    expect((await doc(page)).rapport.origin).toEqual(r.origin);
    await page.keyboard.press("Meta+z");
    await expect.poll(async () => (await doc(page)).rapport?.a).toEqual({ x: 40, y: 0 });
  });

  test("den Rapport an seinen Seiten einpassen: die Seite rastet durch ein Bandende ein; die Naht zeigt, ob die Bänder weitergehen", async ({ page }, info) => {
    await mosaik(page, info);
    await dragIn(page, 1, { x: 600, y: 400 });
    await expect.poll(async () => (await placements(page)).length).toBe(1);
    await dragIn(page, 2, { x: 600, y: 400 });
    await expect.poll(async () => (await placements(page)).length).toBe(2);
    const m = (await placements(page))[0].motion;
    const o = { x: m.e, y: m.f };
    await key(page, "t");
    for (const q of [o, { x: o.x + 40, y: o.y }, { x: o.x, y: o.y + 40 }]) await clickAt(page, q, { x: 2, y: 1 });
    await expect.poll(async () => (await doc(page)).rapport?.a).toEqual({ x: 40, y: 0 });
    await page.mouse.move(5, 5);
    await expect(page.locator("#status")).toContainText("alle 4 losen Enden setzen sich fort");
    // the right side and the lower one, from their middles, 10 further – free, with Alt: the bands end in the void
    const k = await scale(page);
    const pull = async (from: Pt, by: Pt) => {
      const p = await toPage(page, from);
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      await page.mouse.move(p.x + by.x * k, p.y + by.y * k, { steps: 5 });
      await page.mouse.up();
    };
    await page.keyboard.down("Alt");
    await pull({ x: o.x + 40, y: o.y + 25 }, { x: 10, y: 0 });
    await pull({ x: o.x + 15, y: o.y + 40 }, { x: 0, y: 10 });
    await page.keyboard.up("Alt");
    await expect.poll(async () => (await doc(page)).rapport.a.x).toBeCloseTo(50, 0);
    expect((await doc(page)).rapport.b.y).toBeCloseTo(50, 0);
    await page.mouse.move(5, 5);
    await expect(page.locator("#status")).toContainText("4 von 4 losen Enden ohne Fortsetzung");
    // the right side back near the ends: it snaps through them, and the bands go on across it
    await pull({ x: o.x + 50, y: o.y + 25 }, { x: -10 + 3 / k, y: 0 });
    await expect.poll(async () => (await doc(page)).rapport.a.x).toBeCloseTo(40, 9);
    expect((await doc(page)).rapport.a.y).toBe(0);
    await page.mouse.move(5, 5);
    await expect(page.locator("#status")).toContainText("alle 4 losen Enden setzen sich fort");
    // a corner dragged, away from any corner: it snaps where its side passes through a loose end – the lower side
    // through the end at o + (40, 0) stays level
    await pull({ x: o.x + 40, y: o.y }, { x: 20, y: 0.4 });
    await expect.poll(async () => (await doc(page)).rapport.a.x).toBeCloseTo(60, 0);
    expect((await doc(page)).rapport.a.y).toBe(0);
  });

  test("Bänder: Linien verbinden sich über den Rapport; eine Kreuzung umdrehen gilt für alle Kopien; abwechselnd flechten; Breite", async ({ page }, info) => {
    await mosaik(page, info);
    await dragIn(page, 1, { x: 600, y: 400 });
    await expect.poll(async () => (await placements(page)).length).toBe(1);
    await dragIn(page, 2, { x: 600, y: 400 });
    await expect.poll(async () => (await placements(page)).length).toBe(2);
    const [p1, p2] = await placements(page);
    expect([p2.motion.e, p2.motion.f]).toEqual([p1.motion.e, p1.motion.f]);
    const o = { x: p1.motion.e, y: p1.motion.f };
    await key(page, "t");
    for (const q of [o, { x: o.x + 40, y: o.y }, { x: o.x, y: o.y + 40 }]) await clickAt(page, q, { x: 2, y: 1 });
    await expect.poll(async () => (await doc(page)).rapport?.a).toEqual({ x: 40, y: 0 });
    const bands = async () =>
      page.evaluate(async (d) => {
        const mosaic = "/src/core/mosaic/index.ts";
        const { mosaicBands } = await import(/* @vite-ignore */ mosaic);
        const { strands, crossings } = mosaicBands(d, 1);
        const s = d.rapport.a.x;
        const mid = { x: d.rapport.origin.x + s / 2, y: d.rapport.origin.y + s / 2 };
        const inMiddle = crossings.filter((c: { at: Pt }) => [(c.at.x - mid.x) / s, (c.at.y - mid.y) / s].every((u) => Math.abs(u - Math.round(u)) < 1e-6));
        return { longest: Math.max(...strands.map((x: { corners: Pt[] }) => x.corners.length)), crossings: crossings.length, overMiddle: inMiddle.map((c: { directions: number[]; over: number }) => +c.directions[c.over].toFixed(6)) };
      }, await doc(page));
    const before = await bands();
    expect(before.longest).toBeGreaterThanOrEqual(4); // joined across the cells
    expect(before.crossings).toBeGreaterThanOrEqual(13);
    // turn the crossing in the middle of the cell
    await key(page, "v");
    await clickAt(page, { x: o.x + 20, y: o.y + 20 });
    await expect.poll(async () => (await doc(page)).choices.length).toBe(1);
    const after = await bands();
    expect(new Set(after.overMiddle).size).toBe(1);
    expect(after.overMiddle[0]).not.toBe(before.overMiddle[0]);
    await page.click('button:text-is("Abwechselnd flechten")');
    await expect.poll(async () => (await doc(page)).choices.length).toBe(2);
    // the panel is drawn anew with the next frame: then type
    await expect(page.locator("#side-mosaic")).toContainText("An 2 Kreuzungen von Hand gewählt");
    const width = page.locator("#side-mosaic input.band-number").first();
    await width.fill("6");
    await width.blur();
    await expect.poll(async () => (await doc(page)).bandLook?.width).toBe(6);
  });

  test("speichern und öffnen; Rapport und Mosaik exportieren", async ({ page }, info) => {
    await mosaik(page, info);
    await dragIn(page, 0, { x: 600, y: 400 });
    await expect.poll(async () => (await placements(page)).length).toBe(1);
    const { e, f } = (await placements(page))[0].motion;
    await key(page, "t");
    for (const q of [{ x: e, y: f }, { x: e + 40, y: f }, { x: e, y: f + 40 }]) await clickAt(page, q, { x: 2, y: 1 });
    await expect.poll(async () => (await doc(page)).rapport).toBeTruthy();
    const file = await saved(page, info, () => page.keyboard.press("Meta+s"));
    expect(file.name).toMatch(/\.mosaic\.svg$/);
    expect(file.text).toMatch(/<metadata id="tiler-mosaic">[\s\S]*<g id="mosaic">/);
    const svg = await saved(page, info, () => menu(page, "Datei", "Rapport als SVG exportieren"));
    expect(svg.text).toContain("<svg");
    const png = await saved(page, info, () => menu(page, "Datei", "Mosaik als PNG exportieren"));
    expect(fs.readFileSync(png.path).subarray(1, 4).toString()).toBe("PNG");
    await menu(page, "Datei", "Neu");
    await expect.poll(async () => (await placements(page)).length).toBe(0);
    await page.setInputFiles("#mosaic-file", file.path);
    await expect.poll(async () => (await placements(page)).length).toBe(1);
    expect((await doc(page)).rapport.a).toEqual({ x: 40, y: 0 });
    void toPage;
  });

  test("im Speicherdialog geht, was man tippt, in den Namen – nicht ans Mosaik dahinter", async ({ page }, info) => {
    await mosaik(page, info);
    await dragIn(page, 0, { x: 600, y: 400 });
    await expect.poll(async () => (await placements(page)).length).toBe(1);
    const before = (await placements(page))[0].motion;
    const ask = page.locator("dialog.save-dialog");
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      (async () => {
        await menu(page, "Datei", "Mosaik als SVG exportieren …");
        await ask.waitFor();
        // ⌘A and letters that are shortcuts of the Mosaik (r turns, s mirrors)
        await page.keyboard.press("Meta+a");
        await page.keyboard.type("rosen-ss", { delay: 20 });
        await page.keyboard.press("Enter");
      })(),
    ]);
    expect(dl.suggestedFilename()).toMatch(/^rosen-ss\./);
    expect((await placements(page))[0].motion).toEqual(before);
  });

  test("Neuladen setzt alles zurück: tiler behält nichts", async ({ page }, info) => {
    await mosaik(page, info);
    await dragIn(page, 0, { x: 600, y: 400 });
    await expect.poll(async () => (await placements(page)).length).toBe(1);
    await page.reload();
    await page.waitForFunction(() => !!(window as unknown as { __tiler?: unknown }).__tiler);
    // the first view, empty
    await expect(page.locator("[data-mode=analyse]")).toHaveClass(/active/);
    await page.click("[data-mode=mosaic]");
    await expect(page.locator(".library-tile")).toHaveCount(0);
    expect(await stored(page, "tiler.mosaic")).toBeNull();
  });

  test("die Bibliothek leeren: was im Mosaik liegt, bleibt; ⌘Z holt den Rest zurück", async ({ page }, info) => {
    await mosaik(page, info);
    await dragIn(page, 1, { x: 600, y: 400 });
    await expect.poll(async () => (await doc(page)).placements.length).toBe(1);
    const placed = (await doc(page)).placements[0].item;
    await menu(page, "Datei", "Bibliothek leeren");
    await expect(page.locator(".library-tile")).toHaveCount(1);
    await expect(page.locator(".library-tile")).toContainText(placed);
    // only placed items left: nothing more to clear, and it says why
    const item = (await menuItems(page, "Datei")).find((i) => i.label === "Bibliothek leeren")!;
    expect(item.enabled).toBe(false);
    await page.keyboard.press("Meta+z");
    await expect(page.locator(".library-tile")).toHaveCount(3);
  });
});
