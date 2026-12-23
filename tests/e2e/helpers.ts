/**
 * Helpers for the browser tests: start a view, use menus, files and the pointer in the view's own coordinates (through
 * `window.__tiler`, which the app offers in development only), read what the app stored.
 */
import { test as base, expect, type Page, type TestInfo } from "@playwright/test";

/** The tests, each failing if the page reports an error (an exception, or an error on the console). */
export const test = base.extend<{ errorsFree: void }>({
  errorsFree: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      await use();
      expect(errors, "Fehler im Browser").toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };
import fs from "node:fs";

export type Pt = { x: number; y: number };
export type Mode = "construct" | "analyse" | "orbifold" | "generate" | "mosaic";

/**
 * A fresh app (tiler keeps nothing across a reload) in `mode`; `state` gives what to take up first – by now a
 * construction, under "tiler.construction".
 */
export async function start(page: Page, mode: Mode, state: Record<string, unknown> = {}): Promise<void> {
  await page.goto("/");
  // The first frame: then the view is there.
  await page.waitForFunction(() => {
    try {
      (window as unknown as { __tiler: { toPage(p: Pt): Pt } }).__tiler.toPage({ x: 0, y: 0 });
      return true;
    } catch {
      return false;
    }
  });
  // Saving goes through a download (no file picker in the tests).
  await page.evaluate(() => {
    delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  });
  if (state["tiler.construction"]) {
    await page.click("[data-mode=construct]");
    const ok = await page.evaluate((d) => (window as unknown as { __tiler: { loadSketch(d: unknown): boolean } }).__tiler.loadSketch(d), state["tiler.construction"]);
    if (!ok) throw new Error("not a construction");
  }
  await page.click(`[data-mode=${mode}]`);
}

/** Switch to a view by its button. */
export async function view(page: Page, mode: Mode): Promise<void> {
  await page.click(`[data-mode=${mode}]`);
  await expect(page.locator(`[data-mode=${mode}]`)).toHaveClass(/active|selected|on/);
}

/** The labels of a menu as shown now, with whether they can be used. */
export async function menuItems(page: Page, title: string): Promise<{ label: string; enabled: boolean }[]> {
  await page.click(`.menubar .menu-title:text-is("${title}")`);
  const rows = page.locator(".menu-popup .menu-item");
  const out: { label: string; enabled: boolean }[] = [];
  for (let i = 0; i < (await rows.count()); i++) {
    const row = rows.nth(i);
    const label = (await row.locator("> span").first().textContent())?.trim() ?? "";
    out.push({ label, enabled: !(await row.isDisabled()) });
  }
  await page.keyboard.press("Escape");
  return out;
}

/** Choose a menu item (it must be there and usable). */
export async function menu(page: Page, title: string, item: string): Promise<void> {
  await page.click(`.menubar .menu-title:text-is("${title}")`);
  const row = page.locator(".menu-popup .menu-item", { hasText: item }).first();
  await expect(row).toBeEnabled();
  await row.click();
}

/** Run `act` and catch the file it saves: its path (in the test's output folder) and its text. */
export async function saved(page: Page, info: TestInfo, act: () => Promise<void>, as?: string): Promise<{ path: string; name: string; text: string }> {
  // Without the system's dialog (removed by `start`), tiler asks for the name itself: take what it offers, or `as`.
  const ask = page.locator("dialog.save-dialog");
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    (async () => {
      await act();
      await ask.waitFor();
      if (as !== undefined) await ask.locator("input").fill(as);
      await ask.locator('button[type="submit"]').click();
    })(),
  ]);
  const name = dl.suggestedFilename();
  const path = info.outputPath(name);
  await dl.saveAs(path);
  return { path, name, text: fs.readFileSync(path, "utf8") };
}

/** A point of the view (construction, image pixels, pattern or mosaic coordinates) on the page. */
export function toPage(page: Page, p: Pt): Promise<Pt> {
  return page.evaluate((p) => (window as unknown as { __tiler: { toPage(p: Pt): Pt } }).__tiler.toPage(p), p);
}

/** Screen pixels per unit of the view. */
export function scale(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __tiler: { scale(): number } }).__tiler.scale());
}

/** Click at a point of the view, `off` screen pixels beside it (as a hand would). */
export async function clickAt(page: Page, p: Pt, off: Pt = { x: 0, y: 0 }): Promise<void> {
  const q = await toPage(page, p);
  await page.mouse.click(q.x + off.x, q.y + off.y);
}

/** Move the pointer to a point of the view. */
export async function hover(page: Page, p: Pt, off: Pt = { x: 0, y: 0 }): Promise<string> {
  const q = await toPage(page, p);
  await page.mouse.move(q.x + off.x, q.y + off.y);
  return status(page);
}

/** Drag from one page point to another, in steps. */
export async function drag(page: Page, from: Pt, to: Pt): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

export const status = async (page: Page): Promise<string> => (await page.textContent("#status")) ?? "";

/** The state of a part of the app under `key` (as JSON data; the app's test handle). */
export function stored<T = any>(page: Page, key: string): Promise<T> {
  return page.evaluate((k) => (window as unknown as { __tiler: { state(k: string): unknown } }).__tiler.state(k), key) as Promise<T>;
}

/** The rotation centers of an orbifold template (Symmetrie), by order: in the template's coordinates. */
export function centers(page: Page, group: string): Promise<{ order: number; p: Pt; label: string }[]> {
  return page.evaluate(async (g) => {
    const fit = "/src/analysis/fit.ts";
    const { templateOf } = await import(/* @vite-ignore */ fit);
    return templateOf(g)
      .features.filter((f: { kind: string }) => f.kind === "center")
      .map((f: { order: number; points: Pt[]; label: string }) => ({ order: f.order, p: f.points[0], label: f.label }));
  }, group);
}

/** A colour on the stage canvas at a page point: [r, g, b, a]. */
export function pixel(page: Page, at: Pt): Promise<number[]> {
  return page.evaluate((at) => {
    const c = document.querySelector<HTMLCanvasElement>("#canvas")!;
    const r = c.getBoundingClientRect();
    const k = c.width / r.width;
    return [...c.getContext("2d")!.getImageData(Math.round((at.x - r.left) * k), Math.round((at.y - r.top) * k), 1, 1).data];
  }, at);
}

/** A construction as the app keeps it: steps and the places of its free points. */
export function sketch(steps: unknown[], placement: Record<string, Pt>, extra: Record<string, unknown> = {}) {
  return { construction: { format: "tiler-construction", version: 1, steps }, placement, ...extra };
}

/** Tap a key as a hand does (held a moment: the tool lists tell tapping from holding). */
export async function key(page: Page, k: string): Promise<void> {
  await page.keyboard.press(k, { delay: 40 });
}

/** Symmetrie: a point of the construction shown as the picture, in the picture's pixels. */
export async function fromSketch(page: Page, p: Pt): Promise<Pt> {
  const q = await page.evaluate((p) => (window as unknown as { __tiler: { fromSketch(p: Pt): Pt | null } }).__tiler.fromSketch(p), p);
  if (!q) throw new Error("no construction in the picture");
  return q;
}

/** Symmetrie: where a chip of the orbifold template is on the page. */
export async function chip(page: Page, label: string): Promise<Pt> {
  // The template is drawn with the next frame after the group is chosen.
  const h = await page.waitForFunction((l) => (window as unknown as { __tiler: { chip(l: string): Pt | null } }).__tiler.chip(l), label);
  return (await h.jsonValue()) as Pt;
}

/**
 * The construction used across the views: the centers of 632 (from its template) as free points A (6), B (3), C (2); the
 * circle c around A through C, the line h through A and B, and X where they meet between A and B – a point the construction
 * has, the snapping must also find where it is not named.
 */
export async function construction632(page: Page) {
  const all = await centers(page, "632");
  const [six, three, two] = [6, 3, 2].map((o) => all.find((c) => c.order === o)!);
  const r = Math.hypot(two.p.x - six.p.x, two.p.y - six.p.y);
  const d = Math.hypot(three.p.x - six.p.x, three.p.y - six.p.y);
  const X = { x: six.p.x + (r * (three.p.x - six.p.x)) / d, y: six.p.y + (r * (three.p.y - six.p.y)) / d };
  const steps = [
    { id: "A", op: "point" },
    { id: "B", op: "point" },
    { id: "C", op: "point" },
    { id: "c", op: "circle", center: "A", through: "C" },
    { id: "h", op: "line", through: ["A", "B"] },
    { id: "X", op: "intersect", of: ["c", "h"], pick: 1 },
  ];
  return { sketch: sketch(steps, { A: six.p, B: three.p, C: two.p }), six, three, two, X, r };
}

/** The construction of `construction632` handed over to the Symmetrie (Datei → Symmetrie bestimmen). */
export async function handedOver(page: Page) {
  await start(page, "construct");
  const c = await construction632(page);
  await start(page, "construct", { "tiler.construction": c.sketch });
  await menu(page, "Datei", "Symmetrie bestimmen");
  await expect(page.locator("[data-mode=analyse]")).toHaveClass(/active/);
  await page.waitForFunction(() => (window as unknown as { __tiler: { fromSketch(p: Pt): Pt | null } }).__tiler.fromSketch({ x: 0, y: 0 }) !== null);
  return c;
}

/** Symmetrie: the centers 6, 3 and 2 drawn onto the points A, B, C, all chosen, the group 632, the 2-center assigned. */
export async function fitted632(page: Page) {
  const c = await handedOver(page);
  await key(page, "d");
  for (const k of [c.six, c.three, c.two]) {
    await page.keyboard.press(String(k.order));
    await clickAt(page, await fromSketch(page, k.p), { x: 2, y: -1 });
  }
  await page.keyboard.press("Escape");
  await page.keyboard.press("Meta+a");
  await page.click('#orbifold-groups button:text-is("632")');
  // The two 2-centers of 632 are alike: which one C is must be said (the chip of the template onto the element).
  await drag(page, await chip(page, c.two.label), await toPage(page, await fromSketch(page, c.two.p)));
  await expect(page.locator("#orbifold-state")).toContainText("aus der Symmetrie");
  // The orbifold is stored a moment later.
  await expect.poll(async () => !!(await stored(page, "tiler.orbifold"))?.motif).toBe(true);
  return c;
}

/** Parkettierung, Mosaik: a point of the construction that is the motif, in pattern coordinates. */
export async function fromMotif(page: Page, p: Pt): Promise<Pt> {
  const q = await page.evaluate((p) => (window as unknown as { __tiler: { fromMotif(p: Pt): Pt | null } }).__tiler.fromMotif(p), p);
  if (!q) throw new Error("no construction as motif");
  return q;
}
