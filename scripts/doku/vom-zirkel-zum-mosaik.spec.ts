/**
 * The pictures of docs/beispiele/vom-zirkel-zum-mosaik.md and of the pages of the views it passes through
 * (docs/ansichten): a hexagon constructed, its symmetry *632 assigned, a tile and two band lines drawn on the plane, and
 * an interlaced mosaic made of them. The files saved on the way are kept in docs/dateien.
 */
import { expect, menu, start, test, view } from "../../tests/e2e/helpers";
import { A, assemble, centres, elements, flower, group, handOver, hexagon, keep, mirrors, onHexagon, onPicture, rapport, shot, shotHere, sides, star, tool, zoom } from "./ablauf";

test("Vom Zirkel zum Mosaik", async ({ page }) => {
  await start(page, "construct");
  // Konstruktion
  await flower(page);
  await tool(page, "Auswahl");
  await shot(page, "zirkel-1-blume");
  await sides(page);
  await tool(page, "Auswahl");
  await shot(page, "zirkel-2-sechseck");
  await centres(page);
  await tool(page, "Auswahl");
  await shot(page, "zirkel-3-zentren");
  await page.click("#construct-graph .fold-title");
  await page.keyboard.press("f");
  await shot(page, "ansicht-konstruktion");
  await page.click("#construct-graph .fold-title");
  await keep(page, () => menu(page, "Datei", "Konstruktion speichern …"), "sechseck.construction.svg");

  // Symmetrie
  await handOver(page);
  await shot(page, "zirkel-4-symmetrie");
  await elements(page);
  await zoom(page, await onPicture(page, A), -5);
  await shot(page, "zirkel-5-elemente");
  await group(page);
  await shot(page, "zirkel-6-orbifold-im-bild");
  await mirrors(page, () => shotHere(page, "zirkel-7-ziehen"));
  await shot(page, "zirkel-8-eingepasst");
  await keep(page, () => menu(page, "Datei", "Orbifold speichern …"), "sechseck.p6m.orbifold.svg");

  // Parkettierung
  await view(page, "generate");
  await shot(page, "zirkel-9-parkettierung");
  await hexagon(page);
  await star(page);
  await tool(page, "Auswahl");
  await page.keyboard.press("Escape");
  await shot(page, "zirkel-10-kachel-und-baender");
  await keep(page, () => menu(page, "Datei", "Kacheln speichern …"), "sechseck.tile.svg");
  await keep(page, () => menu(page, "Datei", "Bänder speichern …"), "stern.band.svg");

  // Mosaik
  await view(page, "mosaic");
  const at = await assemble(page);
  await onHexagon(page, 1);
  await onHexagon(page, 2);
  await page.keyboard.press("Escape");
  await shot(page, "zirkel-11-mosaik");
  await rapport(page, at);
  await page.keyboard.press("Escape");
  await shot(page, "zirkel-12-rapport");
  await page.locator('input[type=color][title="Band"]').fill("#1e3a8a");
  await page.locator("input.band-number >> nth=0").fill("9");
  await page.locator("input.band-number >> nth=0").dispatchEvent("change");
  await page.click('button:text-is("Abwechselnd flechten")');
  await expect(page.locator("body")).toContainText("von Hand");
  await page.keyboard.press("Escape");
  await shot(page, "zirkel-13-geflochten");
  await keep(page, () => menu(page, "Datei", "Mosaik speichern …"), "stern.mosaic.svg");
  await keep(page, () => menu(page, "Datei", "Rapport als SVG exportieren …"), "stern-rapport.svg");
});
