import { expect, menuItems, start, test, type Mode } from "./helpers";

/** What the menu Datei offers in each view: only what works there. */
const FILE: Record<Mode, string[]> = {
  construct: ["Neu", "Konstruktion öffnen …", "Konstruktion speichern …", "Symmetrie bestimmen"],
  analyse: ["Neu", "Bild öffnen …", "Orbifold öffnen …", "Orbifold speichern …"],
  orbifold: ["Neu", "Orbifold öffnen …", "Orbifold speichern …"],
  generate: ["Neu", "Orbifold öffnen …", "Orbifold speichern …", "Bänder öffnen …", "Bänder speichern …", "Kacheln öffnen …", "Kacheln speichern …", "Als PNG exportieren (1×) …", "Als PNG exportieren (2×) …", "Als PNG exportieren (4×) …", "Als SVG exportieren …"],
  mosaic: ["Neu", "Mosaik öffnen …", "Mosaik speichern …", "Kacheln und Bänder der Parkettierung übernehmen", "Bibliothek leeren", "Kacheln und Bänder laden …", "Rapport als SVG exportieren …", "Rapport als PNG exportieren …", "Mosaik als SVG exportieren …", "Mosaik als PNG exportieren …"],
};

const TITLES: Record<Mode, string[]> = {
  construct: ["Datei", "Bearbeiten", "Ansicht", "Hilfe"],
  analyse: ["Datei", "Bearbeiten", "Beispiele", "Ansicht", "Hilfe"],
  orbifold: ["Datei", "Bearbeiten", "Ansicht", "Hilfe"],
  generate: ["Datei", "Bearbeiten", "Ansicht", "Hilfe"],
  mosaic: ["Datei", "Bearbeiten", "Ansicht", "Hilfe"],
};

for (const mode of Object.keys(FILE) as Mode[]) {
  test(`Menüs in der Ansicht ${mode}: nur, was dort wirkt; jeder Eintrag erreichbar oder mit Grund`, async ({ page }) => {
    await start(page, mode);
    expect(await page.locator(".menubar .menu-title:visible").allTextContents()).toEqual(TITLES[mode]);
    const file = await menuItems(page, "Datei");
    expect(file.map((i) => i.label).sort()).toEqual([...FILE[mode]].sort());
    for (const title of TITLES[mode]) {
      await page.click(`.menubar .menu-title:text-is("${title}")`);
      const rows = page.locator(".menu-popup > .menu-item");
      for (let i = 0; i < (await rows.count()); i++) {
        const row = rows.nth(i);
        // a disabled item says why (its tooltip)
        if (await row.isDisabled()) expect((await row.getAttribute("title"))?.length, await row.textContent() ?? "").toBeGreaterThan(0);
      }
      await page.keyboard.press("Escape");
    }
  });
}
