import { clickAt, expect, fitted632, fromMotif, fromSketch, hover, key, menu, menuItems, saved, sketch, start, status, stored, test, view, type Pt } from "./helpers";
import type { Page } from "@playwright/test";

const near = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-6;
const tiles = async (page: Page) => (await stored(page, "tiler.tiles"))?.tiles ?? [];
const lines = async (page: Page) => (await stored(page, "tiler.bands"))?.lines ?? [];

/** The orbifold of `fitted632` in the Parkettierung; the patch and the construction's points in pattern coordinates. */
async function parkett(page: Page) {
  const c = await fitted632(page);
  await view(page, "generate");
  const D: Pt[] = (await stored(page, "tiler.orbifold")).group.patch.polygon;
  const [A, X, C] = [await fromMotif(page, c.six.p), await fromMotif(page, c.X), await fromMotif(page, c.two.p)];
  return { ...c, D, A, X2: X, C };
}

test.describe("Parkettierung", () => {
  test("eine Kachel auf den Ecken des Patches, exakt; Auswahl, Löschen, ⌘Z", async ({ page }) => {
    const { D } = await parkett(page);
    await key(page, "m");
    for (const q of [D[0], D[1], D[2], D[0]]) await clickAt(page, q, { x: 3, y: -2 });
    await expect.poll(async () => (await tiles(page)).length).toBe(1);
    const t = (await tiles(page))[0];
    expect(t.corners.every((q: Pt, i: number) => near(q, D[i]))).toBe(true);
    await key(page, "v");
    await page.keyboard.press("Meta+a");
    await page.keyboard.press("Delete");
    await expect.poll(async () => (await tiles(page)).length).toBe(0);
    await page.keyboard.press("Meta+z");
    await expect.poll(async () => (await tiles(page)).length).toBe(1);
  });

  test("ein Sektor: Schnittpunkt von Kreis und Gerade rastet ein; auf dem Kreis nur seine Punkte", async ({ page }) => {
    const { A, X2: X, C } = await parkett(page);
    await key(page, "m");
    await clickAt(page, A, { x: 2, y: 2 });
    expect(await hover(page, X, { x: 3, y: -2 })).not.toContain("frei");
    await clickAt(page, X, { x: 3, y: -2 });
    // the circle, beside X: the next edge an arc on it
    const r = Math.hypot(X.x - A.x, X.y - A.y);
    const a = Math.atan2(X.y - A.y, X.x - A.x);
    const on = (t: number) => ({ x: A.x + r * Math.cos(t), y: A.y + r * Math.sin(t) });
    const dir = Math.sign(Math.atan2(C.y - A.y, C.x - A.x) - a) || 1;
    expect(await hover(page, on(a + dir * 0.12))).toContain("Kreis");
    await clickAt(page, on(a + dir * 0.12));
    expect(await hover(page, on(a + dir * 0.3))).toContain("nur einer der markierten Punkte");
    await expect(page.locator("#status")).toContainText("Bogen");
    await clickAt(page, C, { x: 3, y: 2 });
    // a circle chosen again (through C, around A), then Enter: it closes with a segment all the same (found in the user test)
    const rc = Math.hypot(C.x - A.x, C.y - A.y);
    const ac = Math.atan2(C.y - A.y, C.x - A.x);
    let picked = false;
    for (const da of [0.25, -0.25, 0.4, -0.4, 0.6, -0.6]) {
      const q = { x: A.x + rc * Math.cos(ac + da), y: A.y + rc * Math.sin(ac + da) };
      if ((await hover(page, q)).includes("Kreis:")) {
        await clickAt(page, q);
        picked = true;
        break;
      }
    }
    expect(picked).toBe(true);
    await expect(page.locator("#status")).toContainText("Bogen:");
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await tiles(page)).length).toBe(1);
    const t = (await tiles(page))[0];
    expect(t.edges.map((e: { kind: string }) => e.kind)).toEqual(["segment", "arc", "segment"]);
    expect(near(t.corners[1], X) && near(t.corners[2], C)).toBe(true);
  });

  test("eine Bandlinie mit Bogen: auf dem gewählten Kreis nur seine Punkte, wie bei Kacheln", async ({ page }) => {
    const { A, X2: X, C } = await parkett(page);
    await key(page, "n");
    await clickAt(page, A, { x: 2, y: 2 });
    expect(await hover(page, X, { x: 3, y: -2 })).not.toContain("frei");
    await clickAt(page, X, { x: 3, y: -2 });
    // the circle, beside X: the next edge an arc on it
    const r = Math.hypot(X.x - A.x, X.y - A.y);
    const a = Math.atan2(X.y - A.y, X.x - A.x);
    const on = (t: number) => ({ x: A.x + r * Math.cos(t), y: A.y + r * Math.sin(t) });
    const dir = Math.sign(Math.atan2(C.y - A.y, C.x - A.x) - a) || 1;
    expect(await hover(page, on(a + dir * 0.12))).toContain("Kreis");
    await clickAt(page, on(a + dir * 0.12));
    expect(await hover(page, on(a + dir * 0.3))).toContain("nur einer der markierten Punkte");
    await expect(page.locator("#status")).toContainText("Bogen");
    await clickAt(page, C, { x: 3, y: 2 });
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await lines(page)).length).toBe(1);
    const t = (await lines(page))[0];
    expect(t.edges.map((e: { kind: string }) => e.kind)).toEqual(["segment", "arc"]);
    expect(near(t.corners[1], X) && near(t.corners[2], C)).toBe(true);
  });

  test("Bandlinien: offen mit der Eingabetaste; speichern als .band.svg, Kacheln als .tile.svg", async ({ page }, info) => {
    const { D } = await parkett(page);
    await key(page, "n");
    await clickAt(page, D[0], { x: 2, y: 2 });
    await clickAt(page, D[2], { x: -2, y: 1 });
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await lines(page)).length).toBe(1);
    expect((await lines(page))[0].closed).toBe(false);
    await key(page, "m");
    for (const q of [D[0], D[1], D[2], D[0]]) await clickAt(page, q, { x: 3, y: -2 });
    await expect.poll(async () => (await tiles(page)).length).toBe(1);
    const items = (await menuItems(page, "Datei")).map((i) => i.label);
    expect(items).toEqual(expect.arrayContaining(["Kacheln speichern …", "Bänder speichern …", "Orbifold speichern …"]));
    expect(items).not.toContain("Konstruktion speichern …");
    const t = await saved(page, info, () => menu(page, "Datei", "Kacheln speichern …"));
    expect(t.name).toMatch(/\.tile\.svg$/);
    expect(t.text).toMatch(/<metadata id="tiler-tiles">[\s\S]*<g id="tiles">/);
    // a name of one's own, the ending typed along in part: it stays ».band.svg«
    const b = await saved(page, info, () => menu(page, "Datei", "Bänder speichern …"), "meine linien.svg");
    expect(b.name).toBe("meine linien.band.svg");
    expect(b.text).toMatch(/<g id="bands">\s*<path id="B1" class="band-line"/);
    // open them again, after deleting all
    await key(page, "v");
    await page.keyboard.press("Meta+a");
    await page.keyboard.press("Delete");
    await expect.poll(async () => (await tiles(page)).length + (await lines(page)).length).toBe(0);
    await page.setInputFiles("#tile-file", t.path);
    await page.setInputFiles("#band-file", b.path);
    await expect.poll(async () => [(await tiles(page)).length, (await lines(page)).length]).toEqual([1, 1]);
  });

  test("die Konstruktion als Motiv: Linien 1 px, Punkte 2,5 px bei jedem Zoom", async ({ page }) => {
    await parkett(page);
    const sizes = async () =>
      page.evaluate(() => {
        const g = document.querySelector("svg.plane .sketch-marks")!;
        // the scale as the plane is drawn now (the app's view may be a frame ahead)
        const s = +document.querySelector("svg.plane > g[transform]")!.getAttribute("transform")!.match(/matrix\(([^ ,]+)/)![1];
        return { r: +g.querySelector(".mark-point")!.getAttribute("r")!, w: +g.querySelector(".mark-curve")!.getAttribute("stroke-width")!, uses: document.querySelectorAll("svg.plane .sketch-over use").length, s };
      });
    // the plane takes the orbifold with a frame of its own
    await expect(page.locator("svg.plane .sketch-marks .mark-point").first()).toBeAttached();
    await expect.poll(async () => (await sizes()).uses).toBeGreaterThan(10);
    let m = await sizes();
    let s = m.s;
    expect(m.uses).toBeGreaterThan(10);
    expect(m.r * s).toBeCloseTo(2.5, 6);
    expect(m.w * s).toBeCloseTo(1, 6);
    await page.mouse.move(700, 450);
    await page.keyboard.down("Meta");
    for (let i = 0; i < 8; i++) await page.mouse.wheel(0, -100);
    await page.keyboard.up("Meta");
    await expect.poll(async () => (await sizes()).s).toBeGreaterThan(3 * s);
    m = await sizes();
    s = m.s;
    expect(m.r * s).toBeCloseTo(2.5, 6);
    expect(m.w * s).toBeCloseTo(1, 6);
    expect(await status(page)).toBeTruthy();
  });

  test("ein Bogen in einer Konstruktion, deren Datei eine gebrochene Grösse hat (Fund aus dem Nutzertest)", async ({ page }) => {
    // The hexagon of the first user test: its file is 424.64 × 447.85 big; rounded to whole pixels, its circles became
    // ellipses and every corner on them was refused.
    const c = (id: string, center: string, through: string) => ({ id, op: "circle", center, through });
    const x = (id: string, of: [string, string], pick: 0 | 1) => ({ id, op: "intersect", of, pick });
    const steps = [
      { id: "A", op: "point" }, { id: "B", op: "point" }, c("k1", "A", "B"), c("k2", "B", "A"), x("C", ["k1", "k2"], 0), x("D", ["k1", "k2"], 1),
      c("k3", "D", "A"), c("k4", "C", "A"), x("E", ["k3", "k1"], 0), x("F", ["k4", "k1"], 1), c("k5", "E", "A"), x("G", ["k5", "k1"], 0),
    ];
    const A = { x: 2, y: -6.5 }, B = { x: 102, y: -6.5 };
    await start(page, "construct", { "tiler.construction": sketch(steps, { A, B }) });
    await menu(page, "Datei", "Symmetrie bestimmen");
    await page.waitForFunction(() => (window as any).__tiler.fromSketch({ x: 0, y: 0 }) !== null);
    await key(page, "d");
    await page.keyboard.press("6");
    await clickAt(page, await fromSketch(page, A), { x: 1, y: 1 });
    await page.keyboard.press("3");
    await clickAt(page, await fromSketch(page, B), { x: 1, y: 1 });
    await page.keyboard.press("Escape");
    await page.keyboard.press("Meta+a");
    await page.click('#orbifold-groups button:text-is("632")');
    await expect(page.locator("#template-info")).toContainText("Eingepasst");
    await expect.poll(async () => !!(await stored(page, "tiler.orbifold"))?.motif).toBe(true);
    await view(page, "generate");
    const [a, b] = [await fromMotif(page, A), await fromMotif(page, B)];
    const D: Pt[] = (await stored(page, "tiler.orbifold")).group.patch.polygon;
    // the patch and the construction agree: the 3-center is B
    expect(D.some((q) => near(q, b))).toBe(true);
    const r = Math.hypot(b.x - a.x, b.y - a.y);
    const t0 = Math.atan2(b.y - a.y, b.x - a.x);
    const on = (t: number) => ({ x: a.x + r * Math.cos(t), y: a.y + r * Math.sin(t) });
    await key(page, "m");
    await clickAt(page, b, { x: 2, y: 1 });
    expect(await hover(page, on(t0 + 0.3))).toContain("Kreis");
    await clickAt(page, on(t0 + 0.3));
    // the corner of the hexagon 60° on: on k1, taken
    const next = on(t0 + Math.PI / 3);
    expect(await hover(page, next, { x: 2, y: 2 })).not.toContain("nur einer der markierten Punkte");
    await clickAt(page, next, { x: 2, y: 2 });
    await clickAt(page, a, { x: 1, y: 1 });
    await clickAt(page, b, { x: 2, y: 1 });
    await expect.poll(async () => (await tiles(page)).length).toBe(1);
    const t = (await tiles(page))[0];
    expect(t.edges.map((e: { kind: string }) => e.kind)).toEqual(["arc", "segment", "segment"]);
    expect(near(t.corners[1], next)).toBe(true);
  });

  test("eine zusammengesetzte Kachel aus einer Kachel und ihrem Bild unter der Symmetrie; im Mosaik ein Stück", async ({ page }, info) => {
    const { D } = await parkett(page);
    await key(page, "m");
    for (const q of [D[0], D[1], D[2], D[0]]) await clickAt(page, q, { x: 3, y: -2 });
    await expect.poll(async () => (await tiles(page)).length).toBe(1);
    // the tool Zusammensetzen: a click into the tile
    const mid = { x: (D[0].x + D[1].x + D[2].x) / 3, y: (D[0].y + D[1].y + D[2].y) / 3 };
    await expect(page.locator("#status")).toContainText("Werkzeug Zusammensetzen (G)");
    await key(page, "g");
    await clickAt(page, mid);
    await expect(page.locator("#status")).toContainText("Zusammengesetzte Kachel: 1 Teil");
    // its image turned by 60° about the 6-center D[0]
    const turn = (p: Pt) => {
      const [c, s] = [Math.cos(Math.PI / 3), Math.sin(Math.PI / 3)];
      const [x, y] = [p.x - D[0].x, p.y - D[0].y];
      return { x: D[0].x + c * x - s * y, y: D[0].y + s * x + c * y };
    };
    await clickAt(page, turn(mid));
    await expect(page.locator("#status")).toContainText("2 Teile");
    // a click on a part selects it, ⌫ takes the one selected out; Enter wants two
    await clickAt(page, turn(mid));
    await page.keyboard.press("Backspace");
    await expect(page.locator("#status")).toContainText("1 Teil");
    await page.keyboard.press("Enter");
    await expect(page.locator("#status")).toContainText("1 Teil");
    await clickAt(page, turn(mid));
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await stored(page, "tiler.tiles"))?.groups?.length ?? 0).toBe(1);
    const g = (await stored(page, "tiler.tiles")).groups[0];
    expect(g.id).toBe("KG1");
    expect(g.tiles.map((t: { id: string }) => t.id)).toEqual(["KG1-1", "KG1-2"]);
    const corners: Pt[] = g.tiles[1].corners;
    expect([D[0], D[1], D[2]].map(turn).every((q) => corners.some((p) => near(p, q)))).toBe(true);
    await expect(page.locator(".tile-list li", { hasText: "KG1" })).toContainText("zusammengesetzt aus 2 Kacheln");
    // saved with the set; in the Mosaik's library one item, placed as one
    const file = await saved(page, info, () => menu(page, "Datei", "Kacheln speichern …"));
    expect(file.text).toContain('<g id="KG1" class="tile-group">');
    await view(page, "mosaic");
    // straight from the Parkettierung, or from the file
    await menu(page, "Datei", "Kacheln und Bänder der Parkettierung übernehmen");
    await expect(page.locator(".library-tile")).toHaveCount(2);
    await page.keyboard.press("Meta+z");
    await expect(page.locator(".library-tile")).toHaveCount(0);
    await page.setInputFiles("#mosaic-tiles-file", file.path);
    await expect(page.locator(".library-tile")).toHaveCount(2);
    const item = page.locator(".library-tile").nth(1);
    await expect(item).toContainText("KG1");
    const box = (await item.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(700, 450, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await stored(page, "tiler.mosaic"))?.placements?.map((p: { item: string }) => p.item)).toEqual(["KG1"]);
  });

  test("ein zusammengesetztes Band aus zwei Bandlinien und Kopien von beiden", async ({ page }) => {
    const { D } = await parkett(page);
    const turn = (p: Pt, k = 1) => {
      const [c, s] = [Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)];
      const [x, y] = [p.x - D[0].x, p.y - D[0].y];
      return { x: D[0].x + c * x - s * y, y: D[0].y + s * x + c * y };
    };
    const along = (p: Pt, q: Pt, t: number) => ({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) });
    await key(page, "n");
    // A: from a 2-center to the other, B: from the 6-center to the 3-center
    await clickAt(page, D[1], { x: 2, y: 2 });
    await clickAt(page, D[3], { x: 2, y: -2 });
    await page.keyboard.press("Enter");
    await clickAt(page, D[0], { x: 2, y: 2 });
    await clickAt(page, D[2], { x: -2, y: 2 });
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await lines(page)).length).toBe(2);
    await key(page, "g");
    // on A (even where the motif snaps), then a copy of A
    const onA = along(D[1], D[3], 0.3);
    const onB = along(D[0], D[2], 0.6);
    await clickAt(page, onA);
    await expect(page.locator("#status")).toContainText("Zusammengesetztes Band: 1 Teil");
    await clickAt(page, turn(onA));
    await expect(page.locator("#status")).toContainText("2 Teile");
    // B goes in and is selected: now its copies are offered
    await clickAt(page, onB);
    await expect(page.locator("#status")).toContainText("3 Teile");
    await clickAt(page, turn(onB, 2));
    await expect(page.locator("#status")).toContainText("4 Teile");
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await stored(page, "tiler.bands"))?.groups?.[0]?.lines?.length ?? 0).toBe(4);
    await expect(page.locator(".tile-list li", { hasText: "BG1" })).toContainText("zusammengesetzt aus 4 Linien");
    // from the list too
    await page.locator(".tile-list li", { hasText: "B1" }).first().locator("button.compose").click();
    await expect(page.locator("#status")).toContainText("Zusammengesetztes Band: 1 Teil");
  });

});
