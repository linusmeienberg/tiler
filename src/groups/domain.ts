/**
 * The orbifold patch as it is drawn: which edges are mirrors, which are glued
 * (with a pair number for the marks and the direction of the arrows), and the
 * cone points and mirror corners with the class each belongs to. Derived from a
 * patch; the patch is the state, this is only for drawing (2D marks, 3D bodies).
 */
import type { Point } from "../geometry/isometry";
import { vertexCycles, type Line, type Patch, type Via } from "./patch";

export interface OrbifoldEdge {
  /** Edge i runs from polygon[i] to polygon[i + 1]. */
  kind: "mirror" | "glued" | "open";
  /** For glued edges: the partner edge, the pair number and how they are glued. */
  partner?: number;
  pair?: number;
  via?: Via;
  /** Arrow direction: true if drawn from polygon[i] to polygon[i+1]. */
  forward?: boolean;
}

export interface OrbifoldVertex {
  point: Point;
  order: number;
  corner: boolean;
  classIndex: number;
}

export interface OrbifoldDomain {
  polygon: Point[];
  edges: OrbifoldEdge[];
  singular: OrbifoldVertex[];
}

/**
 * A patch in the drawing format of the orbifold: edges with pair numbers and
 * arrow directions, rotation centers with their class.
 */
export function domainOf(p: Patch): OrbifoldDomain {
  let pair = 0;
  const edges: OrbifoldEdge[] = p.edges.map(() => ({ kind: "open" }));
  p.edges.forEach((e, i) => {
    if (e.kind === "mirror") edges[i] = { kind: "mirror" };
    else if (e.partner > i) {
      // Orientation-preserving gluings join the edges running opposite ways round the polygon.
      edges[i] = { kind: "glued", partner: e.partner, pair, via: e.via, forward: true };
      edges[e.partner] = { kind: "glued", partner: i, pair, via: e.via, forward: e.via === "glide" };
      pair++;
    }
  });
  const singular: OrbifoldVertex[] = [];
  vertexCycles(p)
    .filter((z) => Math.round(z.order) >= 2)
    .sort((a, b) => Number(a.corner) - Number(b.corner) || b.order - a.order)
    .forEach((z, classIndex) => {
      for (const v of z.vertices) singular.push({ point: p.polygon[v], order: Math.round(z.order), corner: z.corner, classIndex });
    });
  singular.sort((a, b) => p.polygon.indexOf(a.point) - p.polygon.indexOf(b.point));
  return { polygon: p.polygon, edges, singular };
}

/** Symmetry elements and translations, for the bodies cut from the pattern rather than from D. */
export interface GroupLines {
  mirrors: Line[];
  glides: Line[];
  centers: { point: Point; order: number; classIndex: number }[];
  t1: Point;
  t2: Point;
  reference: Point;
}
