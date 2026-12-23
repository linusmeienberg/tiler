/**
 * The worked examples of the documentation as steps a hand takes, shared by the scripts that take its pictures
 * (scripts/doku). Each step is what docs/beispiele describes; the pictures are taken on the way.
 */
import type { Page } from "@playwright/test";
import { chip, clickAt, drag, expect, fromMotif, fromSketch, menu, scale, stored, toPage, type Pt } from "../../tests/e2e/helpers";

export const DIR = "docs/bilder";

/** A picture of the whole window, or of a part of the page (`clip`, page pixels), as docs/bilder/<name>.jpg. */
export async function shot(page: Page, name: string, clip?: { x: number; y: number; width: number; height: number }): Promise<void> {
  await page.mouse.move(-10, -10).catch(() => {});
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${DIR}/${name}.jpg`, clip, quality: 85 });
}

/** The same, without moving the pointer away first (a tool's preview or a hover shown). */
export async function shotHere(page: Page, name: string, clip?: { x: number; y: number; width: number; height: number }): Promise<void> {
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${DIR}/${name}.jpg`, clip, quality: 85 });
}

/** Zoom the view by `steps` turns of the wheel with ⌘ held, around a page point (in: negative). */
export async function zoom(page: Page, at: Pt, steps: number): Promise<void> {
  await page.mouse.move(at.x, at.y);
  await page.keyboard.down("Meta");
  for (let i = 0; i < Math.abs(steps); i++) await page.mouse.wheel(0, Math.sign(steps) * 100);
  await page.keyboard.up("Meta");
  await page.waitForTimeout(150);
}

/** Save through tiler's own name dialog (no system dialog in the scripts), the file kept as docs/dateien/<as>. */
export async function keep(page: Page, act: () => Promise<void>, as: string): Promise<string> {
  const ask = page.locator("dialog.save-dialog");
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    (async () => {
      await act();
      await ask.waitFor();
      await ask.locator('button[type="submit"]').click();
    })(),
  ]);
  const path = `docs/dateien/${as}`;
  await dl.saveAs(path);
  return path;
}

/** Take up a tool by its button in the tool list (on, whether it was on or not). */
export async function tool(page: Page, label: string): Promise<void> {
  const b = page.locator(`.tool-button:visible:has(span:text-is("${label}"))`);
  await page.waitForTimeout(60); // the tool list is drawn with the next frame
  if (!(await b.evaluate((e) => e.classList.contains("active")))) await b.click();
  await expect(b).toHaveClass(/active/);
}

/** The hexagon of the example »Vom Zirkel zum Mosaik«: centre A, radius R, the corners from B on, counterclockwise on screen. */
export const A: Pt = { x: 0, y: 0 };
export const R = 100;
export const corner = (i: number): Pt => ({ x: A.x + R * Math.cos((-i * Math.PI) / 3), y: A.y + R * Math.sin((-i * Math.PI) / 3) });
const mid = (p: Pt, q: Pt): Pt => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });

/** Konstruktion: two clicks of the compass – centre, then a point on the circle. */
async function compass(page: Page, c: Pt, through: Pt): Promise<void> {
  await clickAt(page, c);
  await clickAt(page, through);
}

/** The flower: the circle around A through B, then around each corner the circle through A, which gives the next corner. */
export async function flower(page: Page): Promise<void> {
  await tool(page, "Zirkel");
  await compass(page, A, corner(0));
  for (let i = 0; i < 6; i++) await compass(page, corner(i), A);
}

/** The hexagon's sides with the ruler, and the line from A to the corner of the next ring, which halves the side B P1. */
export async function sides(page: Page): Promise<void> {
  await tool(page, "Lineal");
  for (let i = 0; i < 6; i++) {
    await clickAt(page, corner(i));
    await clickAt(page, corner(i + 1));
  }
}

/** The corner of the next ring beyond the side from corner 0 to corner 1, where their two circles meet again. */
export const far: Pt = { x: corner(0).x + corner(1).x - A.x, y: corner(0).y + corner(1).y - A.y };
/** The 2-center M halfway from A to B, and the 3-center J in the middle of the triangle A B C. */
export const M: Pt = mid(A, corner(0));
export const J: Pt = { x: (A.x + corner(0).x + corner(1).x) / 3, y: (A.y + corner(0).y + corner(1).y) / 3 };

/** Two clicks of the ruler. */
async function ruler(page: Page, p: Pt, q: Pt): Promise<void> {
  await clickAt(page, p);
  await clickAt(page, q);
}

/**
 * The lines on which the orbifold will lie: through A and B, through C and the corner below it (they halve AB in M), and
 * through A and the far corner (it meets the line through C in J). Then M and J as points.
 */
export async function centres(page: Page): Promise<void> {
  await tool(page, "Lineal");
  await ruler(page, A, corner(0));
  await ruler(page, corner(1), corner(5));
  await ruler(page, A, far);
  await tool(page, "Punkt");
  await clickAt(page, M);
  await clickAt(page, J);
}

/** Symmetrie: a point of the construction (shown as the picture) on the page. */
export async function onPicture(page: Page, p: Pt): Promise<Pt> {
  return toPage(page, await fromSketch(page, p));
}

/** Symmetrie: the construction handed over, the view on its middle. */
export async function handOver(page: Page): Promise<void> {
  await menu(page, "Datei", "Symmetrie bestimmen");
  await page.waitForFunction(() => (window as unknown as { __tiler: { fromSketch(p: Pt): Pt | null } }).__tiler.fromSketch({ x: 0, y: 0 }) !== null);
}

/** Symmetrie: the centres 6 in A, 3 in J, 2 in M, and the mirrors along the sides of the triangle A M J. */
export async function elements(page: Page): Promise<void> {
  await tool(page, "Drehzentrum");
  for (const [order, p] of [[6, A], [3, J], [2, M]] as const) {
    await page.keyboard.press(String(order));
    await page.mouse.click(...xy(await onPicture(page, p)));
  }
  await tool(page, "Spiegelachse");
  for (const [p, q] of [[A, M], [M, J], [J, A]]) await drag(page, await onPicture(page, p), await onPicture(page, q));
  await tool(page, "Auswahl");
}
const xy = (p: Pt): [number, number] => [p.x, p.y];

/** Symmetrie: all elements chosen, the group *632 from the table. */
export async function group(page: Page, name = "*632"): Promise<void> {
  await page.keyboard.press("Meta+a");
  await page.click(`#orbifold-groups button:text-is("${name}")`);
}

/** Symmetrie: carry a letter of the orbifold onto a point of the picture; `during` is called while it is held there. */
export async function carry(page: Page, letter: string, to: Pt, during?: () => Promise<void>, inPicture = onPicture): Promise<void> {
  const from = await chip(page, letter);
  const at = await inPicture(page, to);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(at.x, at.y, { steps: 10 });
  if (during) await during();
  await page.mouse.up();
}

/** Symmetrie: the mirrors' letters onto the mirrors – a between the 6 and the 2, b between the 6 and the 3, c between the 2 and the 3. */
export async function mirrors(page: Page, during?: () => Promise<void>): Promise<void> {
  await carry(page, "a", { x: -40, y: 0 }, during);
  await carry(page, "b", { x: -39, y: 22.5 });
  await carry(page, "c", { x: 50, y: 40 });
  await expect(page.locator("#orbifold-state")).toContainText("aus der Symmetrie");
}

/** Parkettierung: a point of the construction (the motif) in the plane. */
export async function inPlane(page: Page, p: Pt): Promise<Pt> {
  return fromMotif(page, p);
}

/** Parkettierung: click through points of the construction with the tool `label`, a little beside them as a hand would. */
async function through(page: Page, label: string, points: Pt[], end?: string): Promise<void> {
  await tool(page, label);
  for (const p of points) await clickAt(page, await inPlane(page, p), { x: 2, y: -2 });
  if (end) await page.keyboard.press(end);
}

/** Parkettierung: the hexagon B C D E F G as a tile (back at B it is closed). */
export async function hexagon(page: Page): Promise<void> {
  await through(page, "Kachel", [0, 1, 2, 3, 4, 5, 0].map(corner));
}

/** Parkettierung: the two triangles of the star as band lines, each closed. */
export async function star(page: Page): Promise<void> {
  await through(page, "Band", [0, 2, 4, 0].map(corner));
  await through(page, "Band", [1, 3, 5, 1].map(corner));
}

type Motion = { a: number; b: number; c: number; d: number; e: number; f: number };
const moved = (m: Motion, p: Pt): Pt => ({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f });
const mosaic = (page: Page) => stored(page, "tiler.mosaic");

/** Mosaik: drag the n-th piece of the library to a page point. */
export async function dragIn(page: Page, n: number, to: Pt): Promise<void> {
  const item = page.locator(".library-tile").nth(n);
  let box: { x: number; y: number; width: number; height: number } | null = null;
  await expect.poll(async () => (box = await item.boundingBox()) !== null).toBe(true);
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

/**
 * Mosaik: what the Parkettierung has drawn taken up; the hexagon in the middle, the two band lines onto it (they snap
 * to its corners). Gives where a point of the construction lies in the mosaic.
 */
export async function assemble(page: Page): Promise<(p: Pt) => Promise<Pt>> {
  await menu(page, "Datei", "Kacheln und Bänder der Parkettierung übernehmen");
  await expect(page.locator(".library-tile")).toHaveCount(3);
  const box = (await page.locator("#stage, canvas:visible").first().boundingBox())!;
  await dragIn(page, 0, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  await expect.poll(async () => (await mosaic(page))?.placements?.length ?? 0).toBe(1);
  return async (p: Pt) => {
    const d = await mosaic(page);
    return toPage(page, moved(d.placements[0].motion, await inPlane(page, p)));
  };
}

/**
 * Mosaik: a piece of the library put exactly where the hexagon's pattern has it (the band lines over it): dropped once
 * to learn where its own coordinates fall, taken back, and dropped again moved by the difference.
 */
export async function onHexagon(page: Page, n: number): Promise<void> {
  const box = (await page.locator("#stage, canvas:visible").first().boundingBox())!;
  const guess = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const count = (await mosaic(page)).placements.length;
  await dragIn(page, n, guess);
  await expect.poll(async () => (await mosaic(page)).placements.length).toBe(count + 1);
  const d = await mosaic(page);
  const [hex, piece] = [d.placements[0].motion, d.placements[count].motion];
  await page.keyboard.press("Meta+z");
  await expect.poll(async () => (await mosaic(page)).placements.length).toBe(count);
  const k = await scale(page);
  await dragIn(page, n, { x: guess.x + (hex.e - piece.e) * k, y: guess.y + (hex.f - piece.f) * k });
  await expect.poll(async () => (await mosaic(page)).placements.length).toBe(count + 1);
}

/**
 * Mosaik: the rapport with three clicks – E, then C and G: the moves from E to C and from E to G carry the hexagon to
 * its neighbours, and the cell, the rhombus E C (B+C−E) G, lies over the hexagon's middle.
 */
export async function rapport(page: Page, at: (p: Pt) => Promise<Pt>): Promise<void> {
  await tool(page, "Rapport");
  for (const p of [corner(3), corner(1), corner(5)]) {
    const q = await at(p);
    await page.mouse.click(q.x, q.y);
  }
  await expect.poll(async () => !!(await mosaic(page)).rapport).toBe(true);
  await tool(page, "Auswahl");
}
