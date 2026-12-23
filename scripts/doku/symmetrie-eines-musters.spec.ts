/**
 * The pictures of docs/beispiele/symmetrie-eines-musters.md and of docs/ansichten/symmetrie.md: the pattern p4g of the
 * example sheet »Die 17 Ornamentgruppen«, its symmetry elements drawn where the sheet's fixture has them
 * (tests/fixtures/ornamentgruppen.json), the group 4*2 chosen, the orbifold fitted and checked against the picture.
 */
import fs from "node:fs";
import { expect, menu, start, test, toPage, type Pt } from "../../tests/e2e/helpers";
import { carry, keep, shot, shotHere, tool, zoom } from "./ablauf";

type Element = { id: number; kind: string; order?: number; points: Pt[] };
const sheet = JSON.parse(fs.readFileSync("tests/fixtures/ornamentgruppen.json", "utf8"));
const p4g: { region: number[]; elements: Element[] } = sheet.p4g;
const el = (id: number) => p4g.elements.find((e) => e.id === id)!;

test("Die Symmetrie eines Musters bestimmen", async ({ page }) => {
  await start(page, "analyse");
  await menu(page, "Beispiele", "Die 17 Ornamentgruppen");
  await page.waitForFunction(() => document.querySelector("#orbifold-state")?.textContent?.includes("Symmetrieelemente"));
  await shot(page, "muster-1-beispielblatt");
  const [x0, y0, x1, y1] = p4g.region;
  await zoom(page, await toPage(page, { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }), -7);
  await shot(page, "muster-2-ausschnitt");

  // the 4-center, the two 2-centers, and the mirror between those
  await tool(page, "Drehzentrum");
  for (const id of [1, 2, 3]) {
    await page.keyboard.press(String(el(id).order));
    const q = await toPage(page, el(id).points[0]);
    await page.mouse.click(q.x, q.y);
  }
  await page.keyboard.press("4");
  await tool(page, "Spiegelachse");
  const [m0, m1] = el(4).points;
  const [q0, q1] = [await toPage(page, m0), await toPage(page, m1)];
  await page.mouse.move(q0.x, q0.y);
  await page.mouse.down();
  await page.mouse.move((q0.x + q1.x) / 2, (q0.y + q1.y) / 2, { steps: 6 });
  await shotHere(page, "muster-3-spiegel-ziehen");
  await page.mouse.move(q1.x, q1.y, { steps: 6 });
  await page.mouse.up();
  await tool(page, "Auswahl");
  await shot(page, "muster-4-elemente");

  await page.keyboard.press("Meta+a");
  await shot(page, "muster-5-tabelle");
  await page.click('#orbifold-groups button:text-is("4*2")');
  await shot(page, "muster-6-orbifold-im-bild");
  const inPicture = (page: import("@playwright/test").Page, p: Pt) => toPage(page, p);
  await carry(page, "B", el(2).points[0], () => shotHere(page, "muster-7-ziehen"), inPicture);
  await carry(page, "C", el(3).points[0], undefined, inPicture);
  await expect(page.locator("#orbifold-state")).toContainText("aus der Symmetrie");
  await shot(page, "muster-8-eingepasst");

  await menu(page, "Ansicht", "Bild: aus dem Orbifold");
  await shot(page, "muster-9-aus-dem-orbifold");
  await menu(page, "Ansicht", "Bild: Abweichung");
  await shot(page, "muster-10-abweichung");
  await menu(page, "Ansicht", "Bild: Original");
  await keep(page, () => menu(page, "Datei", "Orbifold speichern …"), "p4g.orbifold.svg");
});
