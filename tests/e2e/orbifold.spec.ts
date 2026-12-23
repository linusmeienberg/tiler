import { expect, fitted632, saved, start, stored, test, view } from "./helpers";

test("der Orbifold: in 3D ansehen, speichern und anderswo wieder öffnen", async ({ page, browser }, info) => {
  await fitted632(page);
  await view(page, "orbifold");
  await expect(page.locator("#stage canvas:visible").first()).toBeVisible();
  const file = await saved(page, info, () => page.keyboard.press("Meta+s"));
  // named after the picture, with the crystallographic symbol (no ★)
  expect(file.name).toMatch(/^[^★]+\.p6\.orbifold\.svg$/);
  expect(file.text).toMatch(/<g id="orbifold-motif"[\s\S]*<g id="orbifold-edges"/);
  // A browser of its own (as on another computer): nothing stored there yet.
  const context = await browser.newContext({ viewport: { width: 1500, height: 900 }, baseURL: "http://localhost:5198/" });
  const other = await context.newPage();
  await start(other, "generate");
  expect((await stored(other, "tiler.orbifold"))?.motif ?? null).toBeNull();
  await other.setInputFiles("#orbifold-file", file.path);
  await expect.poll(async () => JSON.stringify((await stored(other, "tiler.orbifold"))?.group ?? null)).toContain("632");
  expect((await stored(other, "tiler.orbifold")).motif).toBeTruthy();
  await expect(other.locator("svg.plane .sketch-over use").first()).toBeAttached();
  await context.close();
});
