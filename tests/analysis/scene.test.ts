import { describe, expect, it } from "vitest";
import { addElement, elementsInRect, isFixed, orbifoldElements, removeElement, emptyScene, handlesAt, hitsAt, hitElement, hitHandle, labels, withoutUnknown, type Scene } from "../../src/analysis/scene";

/** Three mirrors of a *442 cell whose corner is at (37, 23). */
function sampleScene(): Scene {
  const scene = emptyScene();
  addElement(scene, { kind: "mirror", points: [{ x: 37, y: 23 }, { x: 82, y: 23 }] });
  addElement(scene, { kind: "mirror", points: [{ x: 82, y: 23 }, { x: 82, y: 68 }] });
  addElement(scene, { kind: "mirror", points: [{ x: 37, y: 23 }, { x: 82, y: 68 }] });
  return scene;
}

describe("scene", () => {
  it("names elements per kind", () => {
    const scene = sampleScene();
    addElement(scene, { kind: "rotation", points: [{ x: 82, y: 68 }], order: 4 });
    addElement(scene, { kind: "translation", points: [{ x: 0, y: 0 }, { x: 90, y: 0 }] });
    expect([...labels(scene).values()]).toEqual(["m₁", "m₂", "m₃", "r₁", "v₁"]);
  });

  it("drops elements of unknown kinds (a lattice from older versions) with their marks", () => {
    const old = {
      elements: [
        { id: 1, kind: "lattice", points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }] },
        { id: 2, kind: "mirror", points: [{ x: 0, y: 0 }, { x: 1, y: 0 }] },
      ],
      nextId: 3,
      selected: [1, 2],
      assign: { 1: "a", 2: "b" },
    } as unknown as Scene;
    const s = withoutUnknown(old);
    expect(s.elements.map((e) => e.id)).toEqual([2]);
    expect(s.selected).toEqual([2]);
    expect(s.assign).toEqual({ 2: "b" });
  });

  it("finds the elements with a point in a rectangle, whichever corner it is drawn from", () => {
    const scene = sampleScene();
    addElement(scene, { kind: "rotation", points: [{ x: 200, y: 200 }], order: 2 });
    expect(elementsInRect(scene, { x: 80, y: 60 }, { x: 90, y: 70 })).toEqual([2, 3]); // (82, 68)
    expect(elementsInRect(scene, { x: 210, y: 210 }, { x: 190, y: 190 })).toEqual([4]);
    expect(elementsInRect(scene, { x: 100, y: 100 }, { x: 150, y: 150 })).toEqual([]);
  });

  it("lists every element under a point, points before arrows before axes", () => {
    const scene = sampleScene(); // m₁ y = 23, m₂ x = 82, m₃ the diagonal; m₂ and m₃ meet at (82, 68)
    addElement(scene, { kind: "rotation", points: [{ x: 82, y: 68 }], order: 4 }); // 4
    addElement(scene, { kind: "translation", points: [{ x: 82, y: 68 }, { x: 120, y: 68 }] }); // 5
    const at = hitsAt(scene, { x: 83, y: 68 }, 3);
    expect(at.slice(0, 2)).toEqual([4, 5]);
    expect(at.slice(2).sort()).toEqual([2, 3]);
    expect(hitsAt(scene, { x: 82, y: 300 }, 3)).toEqual([2]); // far along m₂ only
    expect(handlesAt(scene, { x: 82, y: 68 }, 1).map((h) => h.id).sort()).toEqual([2, 3, 4, 5]);
  });

  it("hits handles first, then infinite axes", () => {
    const scene = sampleScene();
    const h = hitHandle(scene, { x: 83, y: 24 }, 3)!; // m₁ and m₂ share the corner (82, 23)
    expect(scene.elements.find((e) => e.id === h.id)!.points[h.index]).toEqual({ x: 82, y: 23 });
    // Far along m₂ (x = 82), away from all handles.
    expect(hitElement(scene, { x: 83, y: 400 }, 3)).toBe(2);
    expect(hitElement(scene, { x: 300, y: 400 }, 3)).toBeNull();
  });

  it("fixes the orbifold's elements once some are assigned", () => {
    const scene: Scene = { elements: [], nextId: 1 };
    const a = addElement(scene, { kind: "rotation", points: [{ x: 0, y: 0 }], order: 2 });
    const b = addElement(scene, { kind: "rotation", points: [{ x: 5, y: 0 }], order: 2 });
    scene.selected = [b.id];
    expect(orbifoldElements(scene).map((e) => e.id)).toEqual([b.id]);
    expect(isFixed(scene)).toBe(false);
    scene.group = "2222";
    scene.assign = { [a.id]: "A" };
    expect(isFixed(scene)).toBe(true);
    expect(orbifoldElements(scene).map((e) => e.id)).toEqual([a.id]);
    removeElement(scene, a.id);
    expect(isFixed(scene)).toBe(false);
    expect(orbifoldElements(scene).map((e) => e.id)).toEqual([b.id]);
  });
});
