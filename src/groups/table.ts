/**
 * The 17 wallpaper groups: names, orbifold patch, symmetry elements and traits.
 *
 * Everything is given in the coordinates of the group's standard patch
 * (centroid at the origin, counter-clockwise; y points down on screen). The
 * patch alone determines the group (see patch.ts); the symmetry elements are
 * stated here as well, on purpose – they are what the fit assigns drawn
 * elements to, and tests/groups/table.test.ts checks that they agree with the
 * patch.
 *
 * - centers: patch vertices that are rotation centers (corner: on mirrors);
 * - mirrors: mirror edges;
 * - glides: per pair of edges glued by a glide reflection, its axis from a point
 *   on it to that point moved by the glide vector;
 * - translations: per pair of edges glued by a translation, a point of one edge
 *   and its image on the other;
 * - family: how the patch may be deformed and stay a patch of the group
 *   (affine: any linear map; stretch: along the mirror or glide directions;
 *   similarity: rotation and scale only, fixed by its angles).
 *
 * The order of centers and of the edge elements gives their letters in the
 * orbifold panel (A, B, … and a, b, …).
 *
 * Generated once (by a script, since removed) from the earlier lattice tables; maintained
 * by hand since.
 */
import type { Point } from "../geometry/isometry";
import type { Patch } from "./patch";

export interface GroupEntry {
  conway: string;
  iuc: string;
  family: "affine" | "stretch" | "similarity";
  patch: Patch;
  elements: {
    centers: { vertex: number; order: 2 | 3 | 4 | 6; corner: boolean }[];
    mirrors: { edge: number }[];
    glides: { edges: [number, number]; axis: [Point, Point] }[];
    translations: { edges: [number, number]; from: Point; to: Point }[];
  };
  traits: {
    /** Highest rotation order (1: none). */
    maxOrder: 1 | 2 | 3 | 4 | 6;
    mirrors: boolean;
    /** Mirrors or glide reflections. */
    reflections: boolean;
    /** Orders of the mirror corners. */
    corners: number[];
  };
}

export const GROUPS: GroupEntry[] = [
  {
    conway: "o",
    iuc: "p1",
    family: "affine",
    patch: {
      conway: "o",
      polygon: [
        { x: -108.98773305148234, y: -108.18369254437565 },
        { x: 51.01226694851766, y: -108.18369254437565 },
        { x: 108.98773305148231, y: 108.18369254437565 },
        { x: -51.01226694851769, y: 108.18369254437565 },
      ],
      edges: [
        { kind: "glued", partner: 2, via: "translation" },
        { kind: "glued", partner: 3, via: "translation" },
        { kind: "glued", partner: 0, via: "translation" },
        { kind: "glued", partner: 1, via: "translation" },
      ],
    },
    elements: {
      centers: [],
      mirrors: [],
      glides: [],
      translations: [
        { edges: [0, 2], from: { x: 28.98773305148231, y: 108.18369254437565 }, to: { x: -28.987733051482337, y: -108.18369254437565 } },
        { edges: [1, 3], from: { x: -80.00000000000001, y: 0 }, to: { x: 80, y: 0 } },
      ],
    },
    traits: { maxOrder: 1, mirrors: false, reflections: false, corners: [] },
  },
  {
    conway: "2222",
    iuc: "p2",
    family: "affine",
    patch: {
      conway: "2222",
      polygon: [
        { x: 0.9275786563205487, y: -54.37967961478846 },
        { x: 80.92757865632055, y: -54.37967961478846 },
        { x: 80.92757865632055, y: 40.135317196650774 },
        { x: 29.91531170780287, y: 53.80401292958719 },
        { x: -21.09695524071502, y: 67.47270866252325 },
        { x: -50.08468829219713, y: 53.80401292958719 },
        { x: -79.07242134367945, y: 40.13531719665103 },
        { x: -79.07242134367945, y: -54.37967961478846 },
      ],
      edges: [
        { kind: "glued", partner: 7, via: "rotation" },
        { kind: "glued", partner: 6, via: "translation" },
        { kind: "glued", partner: 3, via: "rotation" },
        { kind: "glued", partner: 2, via: "rotation" },
        { kind: "glued", partner: 5, via: "rotation" },
        { kind: "glued", partner: 4, via: "rotation" },
        { kind: "glued", partner: 1, via: "translation" },
        { kind: "glued", partner: 0, via: "rotation" },
      ],
    },
    elements: {
      centers: [
        { vertex: 0, order: 2, corner: false },
        { vertex: 1, order: 2, corner: false },
        { vertex: 3, order: 2, corner: false },
        { vertex: 5, order: 2, corner: false },
        { vertex: 7, order: 2, corner: false },
      ],
      mirrors: [],
      glides: [],
      translations: [
        { edges: [1, 6], from: { x: -79.07242134367945, y: -7.122181209068714 }, to: { x: 80.92757865632055, y: -7.122181209068714 } },
      ],
    },
    traits: { maxOrder: 2, mirrors: false, reflections: false, corners: [] },
  },
  {
    conway: "**",
    iuc: "pm",
    family: "stretch",
    patch: {
      conway: "**",
      polygon: [
        { x: 80, y: 56 },
        { x: -80, y: 56 },
        { x: -80, y: -56 },
        { x: 80, y: -56 },
      ],
      edges: [
        { kind: "mirror" },
        { kind: "glued", partner: 3, via: "translation" },
        { kind: "mirror" },
        { kind: "glued", partner: 1, via: "translation" },
      ],
    },
    elements: {
      centers: [],
      mirrors: [
        { edge: 0 },
        { edge: 2 },
      ],
      glides: [],
      translations: [
        { edges: [1, 3], from: { x: 80, y: 0 }, to: { x: -80, y: 0 } },
      ],
    },
    traits: { maxOrder: 1, mirrors: true, reflections: true, corners: [] },
  },
  {
    conway: "xx",
    iuc: "pg",
    family: "stretch",
    patch: {
      conway: "xx",
      polygon: [
        { x: 80, y: 56 },
        { x: 0, y: 56 },
        { x: -80, y: 56 },
        { x: -80, y: -56 },
        { x: 0, y: -56 },
        { x: 80, y: -56 },
      ],
      edges: [
        { kind: "glued", partner: 1, via: "glide" },
        { kind: "glued", partner: 0, via: "glide" },
        { kind: "glued", partner: 5, via: "translation" },
        { kind: "glued", partner: 4, via: "glide" },
        { kind: "glued", partner: 3, via: "glide" },
        { kind: "glued", partner: 2, via: "translation" },
      ],
    },
    elements: {
      centers: [],
      mirrors: [],
      glides: [
        { edges: [0, 1], axis: [{ x: 0, y: 56 }, { x: 80, y: 56 }] },
        { edges: [3, 4], axis: [{ x: 0, y: -56 }, { x: 80, y: -56 }] },
      ],
      translations: [
        { edges: [2, 5], from: { x: 80, y: 0 }, to: { x: -80, y: 0 } },
      ],
    },
    traits: { maxOrder: 1, mirrors: false, reflections: true, corners: [] },
  },
  {
    conway: "*x",
    iuc: "cm",
    family: "stretch",
    patch: {
      conway: "*x",
      polygon: [
        { x: -80, y: 28 },
        { x: -80, y: -28 },
        { x: 80, y: -28 },
        { x: 80, y: 28 },
        { x: 0, y: 28 },
      ],
      edges: [
        { kind: "glued", partner: 2, via: "translation" },
        { kind: "mirror" },
        { kind: "glued", partner: 0, via: "translation" },
        { kind: "glued", partner: 4, via: "glide" },
        { kind: "glued", partner: 3, via: "glide" },
      ],
    },
    elements: {
      centers: [],
      mirrors: [
        { edge: 1 },
      ],
      glides: [
        { edges: [3, 4], axis: [{ x: 0, y: 28 }, { x: 80, y: 28 }] },
      ],
      translations: [
        { edges: [0, 2], from: { x: 80, y: 0 }, to: { x: -80, y: 0 } },
      ],
    },
    traits: { maxOrder: 1, mirrors: true, reflections: true, corners: [] },
  },
  {
    conway: "*2222",
    iuc: "pmm",
    family: "stretch",
    patch: {
      conway: "*2222",
      polygon: [
        { x: -40, y: 56 },
        { x: -40, y: -56 },
        { x: 40, y: -56 },
        { x: 40, y: 56 },
      ],
      edges: [
        { kind: "mirror" },
        { kind: "mirror" },
        { kind: "mirror" },
        { kind: "mirror" },
      ],
    },
    elements: {
      centers: [
        { vertex: 0, order: 2, corner: true },
        { vertex: 1, order: 2, corner: true },
        { vertex: 2, order: 2, corner: true },
        { vertex: 3, order: 2, corner: true },
      ],
      mirrors: [
        { edge: 0 },
        { edge: 1 },
        { edge: 2 },
        { edge: 3 },
      ],
      glides: [],
      translations: [],
    },
    traits: { maxOrder: 2, mirrors: true, reflections: true, corners: [2, 2, 2, 2] },
  },
  {
    conway: "22*",
    iuc: "pmg",
    family: "stretch",
    patch: {
      conway: "22*",
      polygon: [
        { x: 39.999999999999986, y: -56 },
        { x: 39.999999999999986, y: 56 },
        { x: 0, y: 56 },
        { x: -39.99999999999998, y: 56 },
        { x: -39.99999999999998, y: -56 },
        { x: 0, y: -56 },
      ],
      edges: [
        { kind: "mirror" },
        { kind: "glued", partner: 2, via: "rotation" },
        { kind: "glued", partner: 1, via: "rotation" },
        { kind: "mirror" },
        { kind: "glued", partner: 5, via: "rotation" },
        { kind: "glued", partner: 4, via: "rotation" },
      ],
    },
    elements: {
      centers: [
        { vertex: 2, order: 2, corner: false },
        { vertex: 5, order: 2, corner: false },
      ],
      mirrors: [
        { edge: 0 },
        { edge: 3 },
      ],
      glides: [],
      translations: [],
    },
    traits: { maxOrder: 2, mirrors: true, reflections: true, corners: [] },
  },
  {
    conway: "22x",
    iuc: "pgg",
    family: "stretch",
    patch: {
      conway: "22x",
      polygon: [
        { x: 0, y: -30.429543245869777 },
        { x: 80, y: -30.429543245869777 },
        { x: 80, y: -3.0009718172983675 },
        { x: 0, y: 54.141885325558775 },
        { x: -80, y: -3.0009718172983604 },
        { x: -80, y: -30.429543245869777 },
      ],
      edges: [
        { kind: "glued", partner: 5, via: "rotation" },
        { kind: "glued", partner: 4, via: "translation" },
        { kind: "glued", partner: 3, via: "glide" },
        { kind: "glued", partner: 2, via: "glide" },
        { kind: "glued", partner: 1, via: "translation" },
        { kind: "glued", partner: 0, via: "rotation" },
      ],
    },
    elements: {
      centers: [
        { vertex: 0, order: 2, corner: false },
        { vertex: 1, order: 2, corner: false },
        { vertex: 5, order: 2, corner: false },
      ],
      mirrors: [],
      glides: [
        { edges: [2, 3], axis: [{ x: 0, y: 25.570456754130223 }, { x: 80, y: 25.570456754130223 }] },
      ],
      translations: [
        { edges: [1, 4], from: { x: -80, y: -16.71525753158407 }, to: { x: 80, y: -16.71525753158407 } },
      ],
    },
    traits: { maxOrder: 2, mirrors: false, reflections: true, corners: [] },
  },
  {
    conway: "2*22",
    iuc: "cmm",
    family: "stretch",
    patch: {
      conway: "2*22",
      polygon: [
        { x: 13.333333333333332, y: -18.66666666666667 },
        { x: 53.33333333333333, y: 37.33333333333333 },
        { x: -26.666666666666668, y: 37.33333333333333 },
        { x: -26.666666666666668, y: -74.66666666666667 },
      ],
      edges: [
        { kind: "glued", partner: 3, via: "rotation" },
        { kind: "mirror" },
        { kind: "mirror" },
        { kind: "glued", partner: 0, via: "rotation" },
      ],
    },
    elements: {
      centers: [
        { vertex: 0, order: 2, corner: false },
        { vertex: 1, order: 2, corner: true },
        { vertex: 2, order: 2, corner: true },
        { vertex: 3, order: 2, corner: true },
      ],
      mirrors: [
        { edge: 1 },
        { edge: 2 },
      ],
      glides: [],
      translations: [],
    },
    traits: { maxOrder: 2, mirrors: true, reflections: true, corners: [2, 2] },
  },
  {
    conway: "442",
    iuc: "p4",
    family: "similarity",
    patch: {
      conway: "442",
      polygon: [
        { x: -40, y: -40 },
        { x: 40, y: -40 },
        { x: 40, y: 40 },
        { x: -40, y: 40 },
      ],
      edges: [
        { kind: "glued", partner: 3, via: "rotation" },
        { kind: "glued", partner: 2, via: "rotation" },
        { kind: "glued", partner: 1, via: "rotation" },
        { kind: "glued", partner: 0, via: "rotation" },
      ],
    },
    elements: {
      centers: [
        { vertex: 0, order: 4, corner: false },
        { vertex: 1, order: 2, corner: false },
        { vertex: 2, order: 4, corner: false },
        { vertex: 3, order: 2, corner: false },
      ],
      mirrors: [],
      glides: [],
      translations: [],
    },
    traits: { maxOrder: 4, mirrors: false, reflections: false, corners: [] },
  },
  {
    conway: "*442",
    iuc: "p4m",
    family: "similarity",
    patch: {
      conway: "*442",
      polygon: [
        { x: -26.666666666666654, y: 26.666666666666643 },
        { x: -26.66666666666665, y: -53.3333333333333 },
        { x: 53.33333333333329, y: 26.666666666666643 },
      ],
      edges: [
        { kind: "mirror" },
        { kind: "mirror" },
        { kind: "mirror" },
      ],
    },
    elements: {
      centers: [
        { vertex: 0, order: 2, corner: true },
        { vertex: 1, order: 4, corner: true },
        { vertex: 2, order: 4, corner: true },
      ],
      mirrors: [
        { edge: 0 },
        { edge: 1 },
        { edge: 2 },
      ],
      glides: [],
      translations: [],
    },
    traits: { maxOrder: 4, mirrors: true, reflections: true, corners: [4, 4, 2] },
  },
  {
    conway: "4*2",
    iuc: "p4g",
    family: "similarity",
    patch: {
      conway: "4*2",
      polygon: [
        { x: -26.666666666666686, y: -26.66666666666672 },
        { x: 53.333333333333314, y: -26.666666666666607 },
        { x: -26.66666666666663, y: 53.333333333333336 },
      ],
      edges: [
        { kind: "glued", partner: 2, via: "rotation" },
        { kind: "mirror" },
        { kind: "glued", partner: 0, via: "rotation" },
      ],
    },
    elements: {
      centers: [
        { vertex: 0, order: 4, corner: false },
        { vertex: 1, order: 2, corner: true },
        { vertex: 2, order: 2, corner: true },
      ],
      mirrors: [
        { edge: 1 },
      ],
      glides: [],
      translations: [],
    },
    traits: { maxOrder: 4, mirrors: true, reflections: true, corners: [2] },
  },
  {
    conway: "333",
    iuc: "p3",
    family: "similarity",
    patch: {
      conway: "333",
      polygon: [
        { x: 0, y: -46.18802153517005 },
        { x: 80, y: 0 },
        { x: 0, y: 46.18802153517005 },
        { x: -80, y: 0 },
      ],
      edges: [
        { kind: "glued", partner: 3, via: "rotation" },
        { kind: "glued", partner: 2, via: "rotation" },
        { kind: "glued", partner: 1, via: "rotation" },
        { kind: "glued", partner: 0, via: "rotation" },
      ],
    },
    elements: {
      centers: [
        { vertex: 0, order: 3, corner: false },
        { vertex: 1, order: 3, corner: false },
        { vertex: 2, order: 3, corner: false },
        { vertex: 3, order: 3, corner: false },
      ],
      mirrors: [],
      glides: [],
      translations: [],
    },
    traits: { maxOrder: 3, mirrors: false, reflections: false, corners: [] },
  },
  {
    conway: "*333",
    iuc: "p3m1",
    family: "similarity",
    patch: {
      conway: "*333",
      polygon: [
        { x: -26.66666666666666, y: 46.188021535170044 },
        { x: -26.666666666666668, y: -46.18802153517006 },
        { x: 53.333333333333314, y: 0 },
      ],
      edges: [
        { kind: "mirror" },
        { kind: "mirror" },
        { kind: "mirror" },
      ],
    },
    elements: {
      centers: [
        { vertex: 0, order: 3, corner: true },
        { vertex: 1, order: 3, corner: true },
        { vertex: 2, order: 3, corner: true },
      ],
      mirrors: [
        { edge: 0 },
        { edge: 1 },
        { edge: 2 },
      ],
      glides: [],
      translations: [],
    },
    traits: { maxOrder: 3, mirrors: true, reflections: true, corners: [3, 3, 3] },
  },
  {
    conway: "3*3",
    iuc: "p31m",
    family: "similarity",
    patch: {
      conway: "3*3",
      polygon: [
        { x: 26.666666666666643, y: -15.39600717839 },
        { x: 26.66666666666667, y: 76.98003589195008 },
        { x: -53.3333333333333, y: -61.58402871356008 },
      ],
      edges: [
        { kind: "glued", partner: 2, via: "rotation" },
        { kind: "mirror" },
        { kind: "glued", partner: 0, via: "rotation" },
      ],
    },
    elements: {
      centers: [
        { vertex: 0, order: 3, corner: false },
        { vertex: 1, order: 3, corner: true },
        { vertex: 2, order: 3, corner: true },
      ],
      mirrors: [
        { edge: 1 },
      ],
      glides: [],
      translations: [],
    },
    traits: { maxOrder: 3, mirrors: true, reflections: true, corners: [3] },
  },
  {
    conway: "632",
    iuc: "p6",
    family: "similarity",
    patch: {
      conway: "632",
      polygon: [
        { x: -46.66666666666666, y: -26.943012562182528 },
        { x: 33.33333333333334, y: -26.943012562182528 },
        { x: 33.33333333333334, y: 19.24500897298751 },
        { x: -6.666666666666657, y: 42.33901974057255 },
      ],
      edges: [
        { kind: "glued", partner: 3, via: "rotation" },
        { kind: "glued", partner: 2, via: "rotation" },
        { kind: "glued", partner: 1, via: "rotation" },
        { kind: "glued", partner: 0, via: "rotation" },
      ],
    },
    elements: {
      centers: [
        { vertex: 0, order: 6, corner: false },
        { vertex: 1, order: 2, corner: false },
        { vertex: 2, order: 3, corner: false },
        { vertex: 3, order: 2, corner: false },
      ],
      mirrors: [],
      glides: [],
      translations: [],
    },
    traits: { maxOrder: 6, mirrors: false, reflections: false, corners: [] },
  },
  {
    conway: "*632",
    iuc: "p6m",
    family: "similarity",
    patch: {
      conway: "*632",
      polygon: [
        { x: 0, y: 30.792014356780008 },
        { x: -39.99999999999994, y: -38.49001794597499 },
        { x: 39.99999999999996, y: 7.69800358919499 },
      ],
      edges: [
        { kind: "mirror" },
        { kind: "mirror" },
        { kind: "mirror" },
      ],
    },
    elements: {
      centers: [
        { vertex: 0, order: 2, corner: true },
        { vertex: 1, order: 6, corner: true },
        { vertex: 2, order: 3, corner: true },
      ],
      mirrors: [
        { edge: 0 },
        { edge: 1 },
        { edge: 2 },
      ],
      glides: [],
      translations: [],
    },
    traits: { maxOrder: 6, mirrors: true, reflections: true, corners: [6, 3, 2] },
  },
];

export function groupOf(conway: string): GroupEntry {
  const g = GROUPS.find((x) => x.conway === conway || x.iuc === conway);
  if (!g) throw new Error(`unknown group ${conway}`);
  return g;
}
