/**
 * The pictures of docs/beispiele/orbifold-bemalen.md and of docs/ansichten/orbifold.md and parkettierung.md: an empty
 * orbifold of the group 442, painted on its body (a pillow), and spread over the plane.
 */
import { expect, menu, start, test, view } from "../../tests/e2e/helpers";
import type { Page } from "@playwright/test";
import { keep, shot, tool } from "./ablauf";

/** A stroke of the brush through page points (a fraction of the stage each), as a hand drags it. */
async function stroke(page: Page, points: [number, number][]): Promise<void> {
  const box = (await page.locator("#stage-3d canvas, canvas:visible").first().boundingBox())!;
  const at = ([u, v]: [number, number]) => ({ x: box.x + u * box.width, y: box.y + v * box.height });
  const [first, ...rest] = points.map(at);
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  for (const p of rest) await page.mouse.move(p.x, p.y, { steps: 12 });
  await page.mouse.up();
}

/** Set a colour input of the side panel. */
async function colour(page: Page, value: string): Promise<void> {
  await page.locator("#orb-color").fill(value);
  await page.locator("#orb-color").dispatchEvent("change");
}

test("Einen Orbifold bemalen", async ({ page }) => {
  await start(page, "analyse");
  await page.click('#orbifold-groups button:text-is("442")');
  await expect(page.locator("#orbifold-state")).toContainText("442");
  await view(page, "orbifold");
  const box = (await page.locator("canvas:visible").first().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -100);
  await page.waitForTimeout(300);
  await shot(page, "malen-1-kissen");
  await tool(page, "Pinsel");
  await colour(page, "#1d4ed8");
  await page.locator("#orb-width").fill("4");
  await stroke(page, [[0.45, 0.35], [0.6, 0.42], [0.68, 0.38], [0.72, 0.55]]);
  await colour(page, "#dc2626");
  await stroke(page, [[0.55, 0.45], [0.65, 0.5], [0.7, 0.62]]);
  await colour(page, "#f59e0b");
  await stroke(page, [[0.5, 0.33], [0.58, 0.37], [0.62, 0.33]]);
  await expect(page.locator("#orb-strokes")).toContainText("3 Striche");
  await shot(page, "malen-2-bemalt");
  await view(page, "generate");
  await shot(page, "malen-3-ausgebreitet");
  await keep(page, () => menu(page, "Datei", "Orbifold speichern …"), "bemalt.p4.orbifold.svg");
});
