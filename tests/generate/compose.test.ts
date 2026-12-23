import { describe, expect, it } from "vitest";
import { imagesOf, movedBy, samePlace, type Shape } from "../../src/generate/compose";
import { tableGroup } from "../../src/orbifold/orbifold";
import { reflection, rotation } from "../../src/geometry/isometry";
import { sizeOf } from "../../src/groups/patch";

const patch = tableGroup("442").patch; // a square, turned by quarter turns about its corners
const D = patch.polygon;
const side = Math.hypot(D[1].x - D[0].x, D[1].y - D[0].y);
const seg = { kind: "segment" as const };

describe("composite tiles: images under the symmetry of the Parkettierung", () => {
  const box = { x0: -3 * side, y0: -3 * side, x1: 3 * side, y1: 3 * side };
  it("a triangle at a 4-center: its turns about that center among its images, each once, not itself", () => {
    // a triangle in the patch with one corner at D[0], a 4-center
    const t: Shape = { corners: [D[0], D[1], { x: (D[0].x + D[2].x) / 2, y: (D[0].y + D[2].y) / 2 }], edges: [seg, seg, seg] };
    const images = imagesOf([t], patch, box);
    let turned = t;
    for (let k = 1; k <= 3; k++) {
      turned = movedBy(turned, rotation(D[0], 4));
      expect(images.some((im) => samePlace(im, [turned], 1e-6))).toBe(true);
    }
    expect(images.some((im) => samePlace(im, [t], 1e-6))).toBe(false);
    for (let i = 0; i < images.length; i++) for (let j = i + 1; j < images.length; j++) expect(samePlace(images[i], images[j], 1e-6)).toBe(false);
    // all of them come into the box
    expect(images.every((im) => im[0].corners.some((p) => p.x >= box.x0 && p.x <= box.x1 && p.y >= box.y0 && p.y <= box.y1))).toBe(true);
  });
  it("a square around a 4-center, symmetric itself: its quarter turns are no images of their own", () => {
    const c = D[0];
    const r = side / 4;
    const sq: Shape = { corners: [0, 1, 2, 3].map((k) => ({ x: c.x + r * Math.cos((k * Math.PI) / 2 + 0.3), y: c.y + r * Math.sin((k * Math.PI) / 2 + 0.3) })), edges: [seg, seg, seg, seg] };
    const images = imagesOf([sq], patch, box);
    expect(images.some((im) => samePlace(im, [movedBy(sq, rotation(c, 4))], 1e-6))).toBe(false);
    expect(images.length).toBeGreaterThan(0);
  });
  it("a tile far out, over several copies: images as for one near", () => {
    const t: Shape = { corners: [D[0], D[1], D[2]], edges: [seg, seg, seg] };
    const near = imagesOf([t], patch, box);
    const far = movedBy(t, rotation(D[2], 4));
    const fromFar = imagesOf([far], patch, box);
    // the orbit is the same: t itself is an image of the far one, and they have one image fewer than the orbit each
    expect(fromFar.some((im) => samePlace(im, [t], 1e-6))).toBe(true);
    expect(near.some((im) => samePlace(im, [far], 1e-6))).toBe(true);
    expect(Math.abs(near.length - fromFar.length)).toBeLessThanOrEqual(2);
  });
  it("a mirror turns arcs the other way round; composite units move as one", () => {
    const arc: Shape = { corners: [D[0], D[1]], edges: [{ kind: "arc", center: D[2], clockwise: true }, seg] };
    const m = movedBy(arc, reflection(D[0], D[2]));
    expect(m.edges[0]).toMatchObject({ kind: "arc", clockwise: false });
    const unit = [arc, { corners: [D[1], D[2], D[3]], edges: [seg, seg, seg] }];
    const images = imagesOf(unit, patch, box);
    expect(images.every((im) => im.length === 2)).toBe(true);
    expect(sizeOf(patch)).toBeGreaterThan(0);
  });
});
