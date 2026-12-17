import { describe, expect, it } from "vitest";
import { construct } from "../src/construction";
import { assess } from "../src/feedback";
import { inventory } from "../src/inventory";
import { addElement, emptyScene, toGenerators, type Scene } from "../src/scene";

const base = { x: 137.1, y: 91.3 };
const radius = 600;

function state(scene: Scene) {
  const gens = toGenerators(scene);
  const c = gens.length ? construct(gens, base, { radius }) : null;
  const inv = c && c.copiesPerCell !== null ? inventory(c, base) : null;
  return assess(scene, c, inv, base, radius);
}

describe("analysis feedback (design doc 9)", () => {
  it("is empty without elements", () => {
    expect(state(emptyScene()).kind).toBe("empty");
  });

  it("one rotation center: a state, not an error – no translations yet", () => {
    const s = emptyScene();
    addElement(s, { kind: "rotation", points: [{ x: 100, y: 100 }], order: 4 });
    const st = state(s);
    expect(st.kind).toBe("incomplete");
    expect(st.kind === "incomplete" && st.text).toContain("Translationen");
  });

  it("one lattice vector: the second direction is missing", () => {
    const s = emptyScene();
    addElement(s, { kind: "lattice", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] });
    const st = state(s);
    expect(st.kind === "incomplete" && st.text).toContain("zweite Translationsrichtung");
  });

  it("a full square lattice with a 4-center is complete", () => {
    const s = emptyScene();
    addElement(s, { kind: "lattice", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }] });
    addElement(s, { kind: "rotation", points: [{ x: 0, y: 0 }], order: 4 });
    expect(state(s).kind).toBe("complete");
  });

  it("square lattice + 3-center: a contradiction naming the elements to look at", () => {
    const s = emptyScene();
    addElement(s, { kind: "lattice", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }] });
    const r = addElement(s, { kind: "rotation", points: [{ x: 0, y: 0 }], order: 3 });
    const started = performance.now();
    const st = state(s);
    const ms = performance.now() - started;
    expect(st.kind).toBe("contradiction");
    if (st.kind !== "contradiction") return;
    // Without either one the rest is fine.
    expect(st.culprits).toContain(r.id);
    expect(st.next).toContain("verschieben oder löschen");
    expect(ms).toBeLessThan(2000);
  });

  it("two parallel mirrors at an irrational distance ratio to a lattice: the mirror is the culprit", () => {
    const s = emptyScene();
    addElement(s, { kind: "lattice", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }] });
    addElement(s, { kind: "mirror", points: [{ x: 0, y: 0 }, { x: 0, y: 100 }] });
    const bad = addElement(s, { kind: "mirror", points: [{ x: 31.4159, y: 0 }, { x: 31.4159, y: 100 }] });
    const st = state(s);
    expect(st.kind).toBe("contradiction");
    if (st.kind === "contradiction") expect(st.culprits).toContain(bad.id);
  });
});
