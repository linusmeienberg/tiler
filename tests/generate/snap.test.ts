import { describe, expect, it } from "vitest";
import { circleNear, cornerNear, cornersOnCircle, motifGeometry } from "../../src/generate/snap";
import { tableGroup } from "../../src/orbifold/orbifold";
import { copies } from "../../src/groups/patch";
import { apply } from "../../src/geometry/isometry";
import { dist } from "../../src/geometry/polygon";

const patch = tableGroup("442").patch; // a square, turned by quarter turns about its corners
const D = patch.polygon;
const c = { x: (D[0].x + D[2].x) / 2, y: (D[0].y + D[2].y) / 2 };

describe("snapping in the Parkettierung", () => {
  // The motif: both diagonals of the square, a circle around its middle.
  const r = dist(c, D[0]) / 2;
  const prims = { corners: [], edges: [[D[0], D[2]], [D[1], D[3]]] as [typeof c, typeof c][], circles: [{ center: c, radius: r }] };
  const geo = motifGeometry(patch, prims);
  it("finds the corners of the patch, the crossing of the motif's lines and where they meet the circle", () => {
    expect(geo.corners.length).toBe(4 + 1 + 4);
    expect(geo.corners.some((q) => dist(q, c) < 1e-9)).toBe(true);
  });
  it("snaps in every copy, exactly to the image of the corner", () => {
    const far = (copies(patch, { x0: 300, y0: 300, x1: 301, y1: 301 }) ?? [])[0];
    const image = apply(far, c);
    const hit = cornerNear(geo, patch, { x: image.x + 2, y: image.y - 1 }, 5)!;
    expect(dist(hit, image)).toBeLessThan(1e-9);
    expect(cornerNear(geo, patch, { x: image.x + 20, y: image.y }, 5)).toBeNull();
    // Corners of tiles first, when nearer.
    expect(dist(cornerNear(geo, patch, image, 5, [{ x: image.x + 0.5, y: image.y }])!, image)).toBeLessThan(1e-9);
  });
  it("offers the circle through the last corner", () => {
    const on = geo.corners.find((q) => Math.abs(dist(q, c) - r) < 1e-9)!;
    const at = { x: c.x, y: c.y + r + 1 };
    expect(circleNear(geo, patch, at, 3, on)).toEqual({ center: c, radius: r });
    expect(circleNear(geo, patch, at, 3, D[0])).toBeNull(); // not through that corner
  });
  it("lists the corners on a circle, in every copy it reaches", () => {
    const on = cornersOnCircle(geo, patch, { center: c, radius: r }, [{ x: c.x + r, y: c.y }]);
    // Where the diagonals meet it (four), and the corner of a tile given on it.
    expect(on.length).toBe(5);
    expect(on.every((q) => Math.abs(dist(q, c) - r) < 1e-9)).toBe(true);
  });
  it("a raster motif: only the patch", () => {
    expect(motifGeometry(patch, null).corners.length).toBe(4);
  });
});
