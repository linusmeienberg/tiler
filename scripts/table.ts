/**
 * One-off: writes src/groups/table.ts from the current lattice-based code (the
 * group tables, the canonical orbifold and the fit templates). Afterwards the
 * table is maintained by hand, and this script goes with the old code.
 *
 *   node scripts/run.mjs scripts/table.ts
 */
import { writeFileSync } from "node:fs";
import { templateOf } from "../src/fit";
import { GROUPS } from "../src/groups";
import type { Point } from "../src/isometry";
import { TRAITS } from "../src/possible";
import { centroid } from "../src/geometry/polygon";

const FAMILY = { oblique: "affine", rect: "stretch", centered: "stretch", square: "similarity", hex: "similarity" } as const;

const num = (x: number) => {
  const r = Math.abs(x) < 1e-12 ? 0 : x;
  return String(r);
};
const pt = (p: Point) => `{ x: ${num(p.x)}, y: ${num(p.y)} }`;

const blocks: string[] = [];
for (const g of GROUPS) {
  const t = templateOf(g.conway);
  if (!t) throw new Error(`no template for ${g.conway}`);
  const d = t.domain;
  const c = centroid(d.polygon);
  const at = (p: Point) => ({ x: p.x - c.x, y: p.y - c.y });
  const vertexOf = (p: Point) => d.polygon.findIndex((v) => Math.hypot(v.x - p.x, v.y - p.y) < 1e-6);
  const traits = TRAITS.find((x) => x.conway === g.conway)!;

  const edges = d.edges.map((e) => {
    if (e.kind === "mirror") return `{ kind: "mirror" }`;
    if (e.kind !== "glued" || e.partner === undefined || !e.via) throw new Error(`${g.conway}: open edge`);
    return `{ kind: "glued", partner: ${e.partner}, via: "${e.via}" }`;
  });
  const centers: string[] = [];
  const mirrors: string[] = [];
  const glides: string[] = [];
  const translations: string[] = [];
  for (const f of t.features) {
    if (f.kind === "center") centers.push(`{ vertex: ${vertexOf(f.points[0])}, order: ${f.order}, corner: ${f.corner} }`);
    else if (f.kind === "mirror") mirrors.push(`{ edge: ${f.edges![0]} }`);
    else if (f.kind === "glide") glides.push(`{ edges: [${f.edges![0]}, ${f.edges![1]}], axis: [${pt(at(f.points[0]))}, ${pt(at(f.points[1]))}] }`);
    else if (f.kind === "translation") translations.push(`{ edges: [${f.edges![0]}, ${f.edges![1]}], from: ${pt(at(f.points[0]))}, to: ${pt(at(f.points[1]))} }`);
  }
  const list = (xs: string[], indent: string) => (xs.length ? `[\n${xs.map((x) => `${indent}  ${x},`).join("\n")}\n${indent}]` : "[]");
  blocks.push(`  {
    conway: "${g.conway}",
    iuc: "${g.iuc}",
    family: "${FAMILY[g.lattice]}",
    patch: {
      conway: "${g.conway}",
      polygon: ${list(d.polygon.map((p) => pt(at(p))), "      ")},
      edges: ${list(edges, "      ")},
    },
    elements: {
      centers: ${list(centers, "      ")},
      mirrors: ${list(mirrors, "      ")},
      glides: ${list(glides, "      ")},
      translations: ${list(translations, "      ")},
    },
    traits: { maxOrder: ${traits.maxOrder}, mirrors: ${traits.mirrors}, reflections: ${traits.reflections}, corners: [${traits.corners.join(", ")}] },
  },`);
}

const header = `/**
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
 * Generated once by scripts/table.ts from the earlier lattice tables; maintained
 * by hand since.
 */
import type { Point } from "../isometry";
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
${blocks.join("\n")}
];

export function groupOf(conway: string): GroupEntry {
  const g = GROUPS.find((x) => x.conway === conway || x.iuc === conway);
  if (!g) throw new Error(\`unknown group \${conway}\`);
  return g;
}
`;
writeFileSync("src/groups/table.ts", header);
console.log("wrote src/groups/table.ts");
