import { chip, clickAt, expect, test, drag, fitted632, fromSketch, handedOver, hover, key, menu, pixel, start, stored, toPage, view, type Pt } from "./helpers";

/** Whether a small dark mark is at p (within 3 px), with light around it at 6 px: a point drawn at a fixed size. */
async function smallMark(page: import("@playwright/test").Page, p: Pt): Promise<boolean> {
  let best = { sum: 1e9, at: p };
  for (let dx = -3; dx <= 3; dx++)
    for (let dy = -3; dy <= 3; dy++) {
      const v = await pixel(page, { x: p.x + dx, y: p.y + dy });
      if (v[0] + v[1] + v[2] < best.sum) best = { sum: v[0] + v[1] + v[2], at: { x: p.x + dx, y: p.y + dy } };
    }
  let light = 0;
  for (let a = 0; a < 16; a++) {
    const v = await pixel(page, { x: best.at.x + 6 * Math.cos((a * Math.PI) / 8), y: best.at.y + 6 * Math.sin((a * Math.PI) / 8) });
    if (v[0] > 200) light++;
  }
  return best.sum < 3 * 80 && light >= 12;
}

test.describe("Symmetrie", () => {
  test("eine Konstruktion wird übergeben; ein Drehzentrum rastet exakt an einem Schnittpunkt ein und ist verankert", async ({ page }) => {
    const c = await handedOver(page);
    await expect(page.locator(".tool-toggle input")).toBeChecked();
    const X = await fromSketch(page, c.X);
    await key(page, "d");
    await page.keyboard.press("6");
    await clickAt(page, X, { x: 3, y: -2 });
    await expect.poll(async () => (await stored(page, "tiler.scene"))?.elements?.length).toBe(1);
    const el = (await stored(page, "tiler.scene")).elements[0];
    expect(el.pinned).toBe(true);
    expect(Math.hypot(el.points[0].x - X.x, el.points[0].y - X.y)).toBeLessThan(1e-9);
    // E turns snapping off: placed where clicked, not pinned.
    await page.keyboard.press("Escape");
    await key(page, "e");
    await expect(page.locator(".tool-toggle input")).not.toBeChecked();
    await key(page, "d");
    await clickAt(page, X, { x: 6, y: 6 });
    await expect.poll(async () => (await stored(page, "tiler.scene")).elements.length).toBe(2);
    expect((await stored(page, "tiler.scene")).elements[1].pinned).toBeFalsy();
  });

  test("Linien und Punkte der Konstruktion bleiben beim Zoomen gleich gross", async ({ page }) => {
    const c = await handedOver(page);
    const X = await fromSketch(page, c.X);
    expect(await smallMark(page, await toPage(page, X))).toBe(true);
    const q = await toPage(page, X);
    await page.mouse.move(q.x, q.y);
    await page.keyboard.down("Meta");
    for (let i = 0; i < 10; i++) await page.mouse.wheel(0, -100);
    await page.keyboard.up("Meta");
    await page.mouse.move(5, 5);
    await expect.poll(async () => (await page.evaluate(() => (window as any).__tiler.scale())) as number).toBeGreaterThan(5);
    expect(await smallMark(page, await toPage(page, X))).toBe(true);
  });

  test("Zentren einzeichnen, Gruppe wählen, zuordnen: der Orbifold mit dem Motiv entsteht", async ({ page }) => {
    await fitted632(page);
    const orb = await stored(page, "tiler.orbifold");
    expect(JSON.stringify(orb.group)).toContain("632");
    expect(orb.motif.rect.w).toBeGreaterThan(0);
  });

  test("widersprüchlich verankerte Elemente werden zurückgewiesen", async ({ page }) => {
    const c = await handedOver(page);
    await key(page, "d");
    // the 2-center on X instead of C: with 6 at A and 3 at B no 632 fits
    for (const [order, p] of [[6, c.six.p], [3, c.three.p], [2, c.X]] as const) {
      await page.keyboard.press(String(order));
      await clickAt(page, await fromSketch(page, p), { x: 2, y: -1 });
    }
    await page.keyboard.press("Escape");
    await page.keyboard.press("Meta+a");
    await page.click('#orbifold-groups button:text-is("632")');
    await drag(page, await chip(page, c.two.label), await toPage(page, await fromSketch(page, c.X)));
    await expect(page.locator("#orbifold-state")).toContainText("Passt nicht zusammen");
    await expect(page.locator("#orbifold-state")).not.toContainText("aus der Symmetrie");
  });

  test("ein Beispielbild laden; Menüs zeigen nur, was hier wirkt", async ({ page }) => {
    await start(page, "analyse");
    await menu(page, "Beispiele", "Testmuster (gezeichnet)");
    await expect(page.locator(".tool-toggle input")).toBeEnabled();
    await view(page, "analyse");
    await hover(page, { x: 10, y: 10 });
  });

  test("ein neues Bild beginnt ohne die Elemente des vorigen; ⌘Z holt sie zurück (Fund aus dem Nutzertest)", async ({ page }) => {
    await start(page, "analyse");
    // no group seems chosen at the start
    await expect(page.locator("#orbifold-thumb")).toContainText("noch keine Symmetriegruppe");
    await menu(page, "Beispiele", "Testmuster (gezeichnet)");
    await expect(page.locator(".tool-toggle input")).toBeEnabled();
    await key(page, "d");
    await page.keyboard.press("4");
    await clickAt(page, { x: 400, y: 300 });
    await expect.poll(async () => (await stored(page, "tiler.scene"))?.elements?.length).toBe(1);
    await menu(page, "Beispiele", "Die 17 Ornamentgruppen");
    await expect(page.locator("#message-text")).toContainText("neues Bild");
    await expect.poll(async () => (await stored(page, "tiler.scene"))?.elements?.length).toBe(0);
    await page.keyboard.press("Meta+z");
    await expect.poll(async () => (await stored(page, "tiler.scene"))?.elements?.length).toBe(1);
  });

  test("Zoom mit dem Mausrad in kleinen Schritten; ist das Bild weg, sagt die Statuszeile, wie es zurückkommt", async ({ page }) => {
    await start(page, "analyse");
    await menu(page, "Beispiele", "Testmuster (gezeichnet)");
    await expect(page.locator(".tool-toggle input")).toBeEnabled();
    const s0 = await page.evaluate(() => (window as any).__tiler.scale());
    await page.mouse.move(700, 400);
    await page.keyboard.down("Meta");
    await page.mouse.wheel(0, -100);
    await page.keyboard.up("Meta");
    await expect.poll(() => page.evaluate(() => (window as any).__tiler.scale())).not.toBe(s0);
    const s1 = await page.evaluate(() => (window as any).__tiler.scale());
    expect(s1 / s0).toBeGreaterThan(1.1);
    expect(s1 / s0).toBeLessThan(1.3);
    await expect(page.locator("#status")).not.toContainText("ausserhalb der Ansicht");
    for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 400);
    await expect(page.locator("#status")).toContainText("ausserhalb der Ansicht");
    await page.keyboard.press("f");
    await expect(page.locator("#status")).not.toContainText("ausserhalb der Ansicht");
  });

  test("der Orbifold im Bild: am Griff verschieben; ein Buchstabe geht nur auf ein passendes Element", async ({ page }) => {
    const c = await handedOver(page);
    await key(page, "d");
    for (const k of [c.six, c.three, c.two]) {
      await page.keyboard.press(String(k.order));
      await clickAt(page, await fromSketch(page, k.p), { x: 2, y: -1 });
    }
    await page.keyboard.press("Escape");
    await page.keyboard.press("Meta+a");
    await page.click('#orbifold-groups button:text-is("632")');
    // the orbifold lies in the picture; its grip moves it, the letters along
    const grip = await page.evaluate(() => (window as unknown as { __tiler: { grip(): Pt | null } }).__tiler.grip());
    expect(grip).not.toBeNull();
    const before = await chip(page, "B");
    await drag(page, grip!, { x: grip!.x + 60, y: grip!.y + 30 });
    const after = await chip(page, "B");
    expect(after.x - before.x).toBeCloseTo(60, 0);
    expect(after.y - before.y).toBeCloseTo(30, 0);
    // B (a 2-center) onto the 6-center: not taken
    await drag(page, after, await toPage(page, await fromSketch(page, c.six.p)));
    await expect(page.locator("#orbifold-state")).toContainText("Ohne Buchstaben");
    // onto the 2-center: fitted
    await drag(page, await chip(page, "B"), await toPage(page, await fromSketch(page, c.two.p)));
    await expect(page.locator("#orbifold-state")).toContainText("aus der Symmetrie");
  });
});
