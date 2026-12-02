import { describe, expect, it } from "vitest";
import { construct } from "../src/construction";
import { GROUPS, DEFAULT_PARAMS, realize } from "../src/groups";
import { inventory } from "../src/inventory";
import { drawnTraits, exclusion, TRAITS } from "../src/possible";
import { reflection, rotation, type Isometry } from "../src/isometry";
import { toGenerators } from "../src/scene";
import { templateFor } from "../src/template";

const traits = (c: string) => TRAITS.find((t) => t.conway === c)!;

function elementsOf(gens: { name: string; g: Isometry }[], base = { x: 31.7, y: 18.3 }) {
  return construct(gens, base, { radius: 900 });
}

describe("templates", () => {
  for (const g of GROUPS) {
    it(`${g.conway}: the template generates exactly the group`, () => {
      const t = templateFor(g.conway, { x: 500, y: 400 }, 120);
      expect(t.length).toBeGreaterThan(0);
      expect(t.length).toBeLessThanOrEqual(5);
      const scene = { elements: t.map((e, i) => ({ ...e, id: i + 1 })), nextId: t.length + 1 };
      const base = { x: 517.3, y: 409.1 };
      const c = construct(toGenerators(scene), base, { radius: 1500 });
      expect(inventory(c, base)?.symbol).toBe(g.conway);
    });
  }
});

describe("possible groups", () => {
  it("TRAITS covers the 17 groups", () => {
    expect(TRAITS.map((t) => t.conway).sort()).toEqual(GROUPS.map((g) => g.conway).sort());
  });

  it("a group never excludes itself", () => {
    for (const g of GROUPS) {
      const r = realize(g, DEFAULT_PARAMS);
      const c = elementsOf(r.generators);
      expect(exclusion(traits(g.conway), drawnTraits(c.elements.map((e) => e.g))), g.conway).toBeNull();
    }
  });

  it("nothing drawn excludes nothing", () => {
    const h = drawnTraits([]);
    expect(TRAITS.filter((t) => exclusion(t, h) !== null)).toEqual([]);
  });

  it("one mirror leaves the 10 groups with mirrors", () => {
    const h = drawnTraits(elementsOf([{ name: "m", g: reflection({ x: 0, y: 0 }, { x: 0, y: 1 }) }]).elements.map((e) => e.g));
    expect(TRAITS.filter((t) => exclusion(t, h) === null).length).toBe(10);
  });

  it("a 4-center on a mirror leaves only *442, off the mirror *442 and 4*2", () => {
    const m = { name: "m", g: reflection({ x: 0, y: 0 }, { x: 0, y: 1 }) };
    const on = drawnTraits(elementsOf([m, { name: "r", g: rotation({ x: 0, y: 5 }, 4) }]).elements.map((e) => e.g));
    expect(TRAITS.filter((t) => exclusion(t, on) === null).map((t) => t.conway)).toEqual(["*442"]);
    const off = drawnTraits(elementsOf([m, { name: "r", g: rotation({ x: 20, y: 5 }, 4) }], { x: 3.1, y: 7.7 }).elements.map((e) => e.g));
    expect(TRAITS.filter((t) => exclusion(t, off) === null).map((t) => t.conway)).toEqual(["*442", "4*2"]);
  });
});
