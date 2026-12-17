/**
 * What the analysis says about the drawn elements, sorted into the kinds of
 * feedback of the design doc (section 9):
 *
 * - **state** (neutral, in the mosaic panel): nothing drawn yet, or not yet a
 *   wallpaper group – being unfinished is not an error (2.2);
 * - **contradiction** (red, in the image at the elements): the elements cannot
 *   all be right, with a next step;
 * - system errors (files, images) are reported by main.ts as messages.
 *
 * Texts describe first what one sees, then the term (L4). No DOM.
 */
import { construct, type Construction } from "./construction";
import type { Inventory } from "./inventory";
import { kind, type Point } from "./isometry";
import { labels, toGenerators, type Scene } from "./scene";

export type AnalysisState =
  | { kind: "empty" }
  | { kind: "incomplete"; text: string; next: string }
  | { kind: "contradiction"; text: string; next: string; culprits: number[] }
  | { kind: "complete" };

/**
 * `construction` and `inventory` as computed for the scene around `base`
 * (radius `radius`); used again to find the culprits of a contradiction.
 */
export function assess(scene: Scene, construction: Construction | null, inventory: Inventory | null, base: Point, radius: number): AnalysisState {
  if (!construction || scene.elements.length === 0) return { kind: "empty" };

  if (!construction.discrete) {
    const culprits = culpritsOf(scene, base, radius);
    const names = labels(scene);
    const name = (id: number) => (scene.elements.find((e) => e.id === id)?.kind === "lattice" ? "das Gitter" : (names.get(id) ?? ""));
    const list = culprits.map(name).join(", ");
    return {
      kind: "contradiction",
      text: "Diese Elemente erzeugen beliebig kleine Verschiebungen – sie können nicht alle stimmen (die Gruppe ist nicht diskret).",
      next:
        culprits.length === 1
          ? `Ohne ${list} passen die übrigen zusammen: ${list} verschieben oder löschen.`
          : culprits.length > 1
            ? `Schon ohne eines dieser Elemente passen die übrigen zusammen: ${list}. Eines davon verschieben oder löschen.`
            : "Das zuletzt gesetzte Element verschieben oder mit ⌘Z zurücknehmen.",
      culprits,
    };
  }

  if (!construction.translations) {
    const directions = translationDirections(construction);
    return directions === 0
      ? {
          kind: "incomplete",
          text: "Noch unvollständig: Das Muster wird noch nicht verschoben (es fehlen Translationen).",
          next: "Das Gitter einzeichnen oder weitere Elemente setzen.",
        }
      : {
          kind: "incomplete",
          text: "Noch unvollständig: Es fehlt eine zweite Translationsrichtung.",
          next: "Den zweiten Gittervektor ziehen oder ein Element setzen, das in eine andere Richtung verschiebt.",
        };
  }

  if (inventory && inventory.problems.length > 0) {
    return {
      kind: "contradiction",
      text: `Die Elemente ergeben keine der 17 Ornamentgruppen (${inventory.problems[0].replace(/\.$/, "")}).`,
      next: "Vermutlich liegen sie nicht genau: Elemente mit Einrasten (ohne Alt) neu setzen.",
      culprits: [],
    };
  }
  if (!inventory || construction.copiesPerCell === null) {
    return {
      kind: "incomplete",
      text: "Die Gruppe ist bestimmt, ihr Fundamentalbereich ließ sich hier aber nicht berechnen.",
      next: "Ein Element leicht verschieben.",
    };
  }
  return { kind: "complete" };
}

/** Elements without which the others generate a discrete group. */
export function culpritsOf(scene: Scene, base: Point, radius: number): number[] {
  if (scene.elements.length < 2) return scene.elements.map((e) => e.id);
  return scene.elements
    .filter((e) => {
      const rest = { ...scene, elements: scene.elements.filter((x) => x !== e) };
      const gens = toGenerators(rest);
      return gens.length > 0 && construct(gens, base, { radius, maxElements: 3000 }).discrete;
    })
    .map((e) => e.id);
}

/** 0, 1 or 2: independent directions among the translations of the (piece of the) group. */
function translationDirections(c: Construction): number {
  let first: Point | null = null;
  for (const e of c.elements) {
    if (kind(e.g) !== "translation") continue;
    const v = { x: e.g.tx, y: e.g.ty };
    if (!first) first = v;
    else if (Math.abs(first.x * v.y - first.y * v.x) > 1e-6 * Math.hypot(first.x, first.y) * Math.hypot(v.x, v.y)) return 2;
  }
  return first ? 1 : 0;
}
