import { clickAt, expect, key, test, menu, menuItems, saved, start, stored } from "./helpers";

type Step = { id: string; op: string; of?: string[] };
const steps = async (page: import("@playwright/test").Page): Promise<Step[]> => (await stored(page, "tiler.construction"))?.construction.steps ?? [];

test.describe("Konstruktion", () => {
  test("Punkte, Lineal, Zirkel und Schnitt bauen eine Konstruktion; ⌘Z und ⇧⌘Z", async ({ page }) => {
    await start(page, "construct");
    await key(page, "p");
    await clickAt(page, { x: 0, y: 0 });
    await clickAt(page, { x: 60, y: 0 });
    await expect.poll(async () => (await steps(page)).map((s) => s.op)).toEqual(["point", "point"]);
    const [A, B] = (await steps(page)).map((s) => s.id);
    const at = (await stored(page, "tiler.construction")).placement;
    // Lineal through both, Zirkel around the first through the second: they snap to the points.
    await key(page, "l");
    await clickAt(page, at[A], { x: 2, y: 1 });
    await clickAt(page, at[B], { x: -1, y: 2 });
    await key(page, "k");
    await clickAt(page, at[A], { x: 1, y: -2 });
    await clickAt(page, at[B], { x: 2, y: 2 });
    await expect.poll(async () => (await steps(page)).map((s) => s.op)).toEqual(["point", "point", "line", "circle"]);
    // Schnitt: line and circle meet twice; one of them is B, the other is new.
    await key(page, "s");
    const far = { x: at[A].x - (at[B].x - at[A].x), y: at[A].y - (at[B].y - at[A].y) };
    await clickAt(page, { x: (at[A].x + at[B].x) / 2, y: (at[A].y + at[B].y) / 2 });
    await clickAt(page, { x: at[A].x, y: at[A].y + Math.hypot(at[B].x - at[A].x, at[B].y - at[A].y) });
    await expect.poll(async () => (await steps(page)).filter((s) => s.op === "intersect").length).toBeGreaterThanOrEqual(1);
    const n = (await steps(page)).length;
    void far;
    await page.keyboard.press("Meta+z");
    await expect.poll(async () => (await steps(page)).length).toBeLessThan(n);
    await page.keyboard.press("Meta+Shift+z");
    await expect.poll(async () => (await steps(page)).length).toBe(n);
  });

  test("speichern, Namen ausblenden, wieder öffnen; die Datei trägt die Konstruktion", async ({ page }, info) => {
    const placement = { A: { x: 0, y: 0 }, B: { x: 100, y: 0 } };
    await start(page, "construct", { "tiler.construction": { construction: { format: "tiler-construction", version: 1, steps: [{ id: "A", op: "point" }, { id: "B", op: "point" }, { id: "h", op: "line", through: ["A", "B"] }] }, placement } });
    const items = (await menuItems(page, "Datei")).map((i) => i.label);
    expect(items).toEqual(expect.arrayContaining(["Konstruktion öffnen …", "Konstruktion speichern …", "Symmetrie bestimmen"]));
    expect(items).not.toContain("Mosaik speichern …");
    await key(page, "n"); // names off
    const file = await saved(page, info, () => page.keyboard.press("Meta+s"));
    expect(file.name).toMatch(/\.construction\.svg$/);
    expect(file.text).toContain('<metadata id="tiler-construction">');
    expect(file.text).toContain(".name { display: none }");
    // A new sheet, then the file again.
    await menu(page, "Datei", "Neu");
    await expect.poll(async () => (await stored(page, "tiler.construction"))?.construction.steps.length ?? 0).toBe(0);
    await page.setInputFiles("#construction-file", file.path);
    await expect.poll(async () => (await stored(page, "tiler.construction"))?.construction.steps.length).toBe(3);
    expect((await stored(page, "tiler.construction")).placement.B).toEqual({ x: 100, y: 0 });
    await expect(page.locator("svg.construction text")).toHaveCount(0);
  });
});
