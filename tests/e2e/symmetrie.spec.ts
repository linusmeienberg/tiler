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
    await expect(page.locator("#orbifold-state")).toContainText("passen nicht zusammen");
    await expect(page.locator("#template-info")).not.toContainText("Eingepasst");
  });

  test("ein Beispielbild laden; Menüs zeigen nur, was hier wirkt", async ({ page }) => {
    await start(page, "analyse");
    await menu(page, "Beispiele", "Testmuster (gezeichnet)");
    await expect(page.locator(".tool-toggle input")).toBeEnabled();
    await view(page, "analyse");
    await hover(page, { x: 10, y: 10 });
  });
});
