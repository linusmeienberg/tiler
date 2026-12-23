import { describe, expect, it } from "vitest";
import { applyA, fitTemplate, fittedPatch, incompatibility, templateOf, uniqueAssignments } from "../../src/analysis/fit";
import { domainOf } from "../../src/groups/domain";
import { elementsIn, gluing } from "../../src/groups/patch";
import { GROUPS } from "../../src/groups/table";
import { kind, type Isometry, type Point } from "../../src/geometry/isometry";
import type { SceneElement } from "../../src/analysis/scene";

/** A transformation of the group's family (template → image). */
function sample(family: string): Isometry {
  const th = 0.7;
  const c = Math.cos(th);
  const s = Math.sin(th);
  if (family === "affine") return { a: 1.3, b: 0.4, c: -0.2, d: 0.9, tx: 400, ty: 300 };
  // T = (D R)⁻¹ form is awkward to sample; take S = D R and invert numerically below.
  const [sx, sy] = family === "stretch" ? [0.8, 1.25] : [0.8, 0.8];
  const S = { a: sx * c, b: -sx * s, c: sy * s, d: sy * c, tx: -50, ty: 20 };
  const det = S.a * S.d - S.b * S.c;
  const a = S.d / det, b = -S.b / det, cc = -S.c / det, d = S.a / det;
  return { a, b, c: cc, d, tx: -(a * S.tx + b * S.ty), ty: -(cc * S.tx + d * S.ty) };
}

describe("placing the orbifold by assigned elements", () => {
  for (const g of GROUPS) {
    it(`${g.conway}: all features assigned → the template is found again`, () => {
      const t = templateOf(g.conway)!;
      expect(t).not.toBeNull();
      const T0 = sample(g.family);
      const els: SceneElement[] = [];
      const assigned: Record<number, string> = {};
      t.features.forEach((f, i) => {
        const id = i + 1;
        if (f.kind === "center") els.push({ id, kind: "rotation", order: f.order as 2 | 3 | 4 | 6, points: [applyA(T0, f.points[0])] });
        else els.push({ id, kind: f.kind, points: f.points.map((p) => applyA(T0, p)) });
        assigned[id] = f.id;
      });
      const r = fitTemplate(t, els, assigned);
      expect(r.status).toBe("fitted");
      if (r.status !== "fitted") return;
      expect(r.deviation).toBeLessThan(1e-6);
      // The carried generators are isometries.
      const fitted = fittedPatch(t, r.T);
      fitted.edges.forEach((_, i) => {
        const g = gluing(fitted, i);
        expect(Math.abs(g.a * g.d - g.b * g.c)).toBeCloseTo(1, 6);
        expect(kind(g)).not.toBe("identity");
      });
    });
  }

  it("*442 with one mirror only: says which features are still needed", () => {
    const t = templateOf("*442")!;
    const mirror = t.features.find((f) => f.kind === "mirror")!;
    const els: SceneElement[] = [{ id: 1, kind: "mirror", points: mirror.points }];
    const r = fitTemplate(t, els, { 1: mirror.id });
    expect(r.status).toBe("underdetermined");
    if (r.status === "underdetermined") expect(r.missing.length).toBeGreaterThan(0);
  });

  it("narrowing by identity: a 3-center excludes the square groups, a mirror the ones without", () => {
    const r: SceneElement = { id: 1, kind: "rotation", points: [{ x: 0, y: 0 }], order: 3 };
    expect(incompatibility("442", [r])).not.toBeNull();
    expect(incompatibility("*333", [r])).toBeNull();
    const m: SceneElement = { id: 2, kind: "mirror", points: [{ x: 0, y: 0 }, { x: 1, y: 0 }] };
    expect(incompatibility("333", [m])).not.toBeNull();
    expect(incompatibility("3*3", [r, m])).toBeNull();
    const ok = GROUPS.filter((g) => incompatibility(g.conway, [m]) === null).map((g) => g.conway);
    expect(ok).toHaveLength(10);
  });

  it("a center on a mirror is a corner: a 4-center where two mirrors meet is *442, not 4*2", () => {
    const c: SceneElement = { id: 1, kind: "rotation", points: [{ x: 10, y: 10 }], order: 4 };
    const m1: SceneElement = { id: 2, kind: "mirror", points: [{ x: 0, y: 10 }, { x: 50, y: 10 }] };
    const m2: SceneElement = { id: 3, kind: "mirror", points: [{ x: 0, y: 0 }, { x: 40, y: 40 }] };
    const fit = (els: SceneElement[]) => GROUPS.filter((g) => incompatibility(g.conway, els) === null).map((g) => g.conway);
    expect(fit([c, m1, m2])).toEqual(["*442"]);
    expect(incompatibility("4*2", [c, m1])).toContain("auf einer Spiegelachse");
    // off the mirror: either group
    const off: SceneElement = { ...c, points: [{ x: 10, y: 20 }] };
    expect(fit([off, m1]).sort()).toEqual(["*442", "4*2"]);
    // a 2-center on a mirror: not pmg (22*), whose 2-centers lie between its mirrors
    const two: SceneElement = { id: 4, kind: "rotation", points: [{ x: 30, y: 10 }], order: 2 };
    expect(incompatibility("22*", [two, m1])).not.toBeNull();
    expect(incompatibility("2*22", [two, m1])).toBeNull();
  });

  it("an element of a unique identity is assigned without asking", () => {
    const t = templateOf("4*2")!;
    const els: SceneElement[] = [{ id: 1, kind: "mirror", points: [{ x: 0, y: 0 }, { x: 1, y: 0 }] }];
    const mirrors = t.features.filter((f) => f.kind === "mirror");
    const a = uniqueAssignments(t, els, {});
    expect(Boolean(a[1])).toBe(mirrors.length === 1);
  });

  it("the placed orbifold keeps its direction and gluing under a reflection", () => {
    const area = (P: Point[]) => P.reduce((s, p, i) => s + p.x * P[(i + 1) % P.length].y - P[(i + 1) % P.length].x * p.y, 0);
    const flip: Isometry = { a: 0.5, b: 0, c: 0, d: -0.5, tx: 300, ty: 300 };
    for (const g of GROUPS) {
      const t = templateOf(g.conway)!;
      const d = domainOf(fittedPatch(t, flip));
      expect(Math.sign(area(d.polygon))).toBe(Math.sign(area(t.domain.polygon)));
      d.edges.forEach((e, i) => {
        if (e.partner === undefined) return;
        expect(d.edges[e.partner].partner).toBe(i);
        // Glued edges have equal length.
        const len = (k: number) => Math.hypot(d.polygon[(k + 1) % d.polygon.length].x - d.polygon[k].x, d.polygon[(k + 1) % d.polygon.length].y - d.polygon[k].y);
        expect(len(e.partner)).toBeCloseTo(len(i), 6);
      });
      // Mirror edges are still mirror edges of the group: their kind and position match the carried template.
      const mirrors = d.edges.filter((e) => e.kind === "mirror").length;
      expect(mirrors).toBe(t.domain.edges.filter((e) => e.kind === "mirror").length);
    }
  });

  it("*632: three centers of different triangles are a contradiction, those of one triangle are placed", () => {
    const t = templateOf("*632")!;
    // p6m of the example sheet: a 6-center and its neighbouring 3- and 2-centers.
    const six = { x: 172.83, y: 455.75 };
    const els = (three: Point, two: Point): SceneElement[] => [
      { id: 1, kind: "rotation", order: 6, points: [six] },
      { id: 2, kind: "rotation", order: 3, points: [three] },
      { id: 3, kind: "rotation", order: 2, points: [two] },
    ];
    const assigned = uniqueAssignments(t, els(six, six), {});
    expect(Object.keys(assigned)).toHaveLength(3);
    const good = fitTemplate(t, els({ x: 181.6, y: 440.56 }, { x: 172.83, y: 440.58 }), assigned);
    expect(good.status).toBe("fitted");
    if (good.status === "fitted") expect(applyA(good.T, t.domain.polygon[1]).x).toBeCloseTo(six.x, 0);
    // The 2-center on the far side of the 6-center: no triangle has these three corners.
    const bad = fitTemplate(t, els({ x: 181.6, y: 440.56 }, { x: 172.83, y: 470.92 }), assigned);
    expect(bad.status).toBe("contradiction");
  });

  it("no lattice: glides with their glide vector, and translations (wonders) fix what corners and mirrors leave open", () => {
    const fit = (conway: string, use: (k: string) => boolean) => {
      const t = templateOf(conway)!;
      const fs = t.features.filter((f) => use(f.kind));
      const els: SceneElement[] = fs.map((f, i) => ({ id: i + 1, kind: f.kind === "center" ? "rotation" : f.kind, order: f.order as 2, points: f.points }));
      return fitTemplate(t, els, Object.fromEntries(fs.map((f, i) => [i + 1, f.id])));
    };
    for (const g of GROUPS) expect(templateOf(g.conway)!.features.map((f) => f.kind)).not.toContain("lattice");
    // xx, *x: the glide vector gives the length along the axes.
    expect(fit("xx", (k) => k === "glide").status).toBe("fitted");
    expect(fit("*x", (k) => k === "glide" || k === "mirror").status).toBe("fitted");
    // **: nothing along the mirrors but the translation gluing the strip.
    const pm = fit("**", (k) => k === "mirror");
    expect(pm.status).toBe("underdetermined");
    if (pm.status === "underdetermined") expect(pm.missing.map((f) => f.kind)).toEqual(["translation"]);
    expect(fit("**", () => true).status).toBe("fitted");
    // o: two wonders.
    expect(templateOf("o")!.features.map((f) => f.kind)).toEqual(["translation", "translation"]);
    expect(fit("o", () => true).status).toBe("fitted");
  });

  it("22x: the glide features lie on the group's glide axes, not on the glued edges", () => {
    const t = templateOf("22x")!;
    const inv = elementsIn(t.patch, { x0: -400, y0: -400, x1: 400, y1: 400 });
    for (const f of t.features.filter((x) => x.kind === "glide")) {
      const [a, b] = f.points;
      expect(inv.glides.some((l) => [a, b].every((p) => Math.abs((p.x - l.a.x) * l.u.y - (p.y - l.a.y) * l.u.x) < 1e-6))).toBe(true);
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(f.glide!, 6);
    }
  });
});

describe("pinned elements", () => {
  /** The features of a group carried into the image by T0, as elements; `pin`: the ids pinned, `move`: shifts of single points. */
  const placed = (conway: string, pin: number[], move: Record<number, Point> = {}) => {
    const g = GROUPS.find((x) => x.conway === conway)!;
    const t = templateOf(conway)!;
    const T0 = sample(g.family);
    const els: SceneElement[] = [];
    const assigned: Record<number, string> = {};
    t.features.forEach((f, i) => {
      const id = i + 1;
      const shift = move[id] ?? { x: 0, y: 0 };
      const points = f.points.map((p, k) => {
        const q = applyA(T0, p);
        return k === 0 ? { x: q.x + shift.x, y: q.y + shift.y } : q;
      });
      const el: SceneElement = f.kind === "center" ? { id, kind: "rotation", order: f.order as 2 | 3 | 4 | 6, points: [points[0]] } : { id, kind: f.kind, points };
      if (pin.includes(id)) el.pinned = true;
      els.push(el);
      assigned[id] = f.id;
    });
    return { t, T0, els, assigned };
  };
  const far = (T: Isometry, U: Isometry) => Math.max(...[[0, 0], [100, 0], [0, 100]].map(([x, y]) => Math.hypot(applyA(T, { x, y }).x - applyA(U, { x, y }).x, applyA(T, { x, y }).y - applyA(U, { x, y }).y)));

  it("fix the orbifold where they are; elements drawn by hand do not move it", () => {
    // *442: A, B, C are the corners. A and B pinned decide everything; C is drawn 6 px off.
    const { t, T0, els, assigned } = placed("*442", [1, 2], { 3: { x: 6, y: -4 } });
    const r = fitTemplate(t, els, assigned);
    expect(r.status).toBe("fitted");
    if (r.status !== "fitted") return;
    expect(far(r.T, T0)).toBeLessThan(1e-6);
    expect(r.deviation).toBeCloseTo(Math.hypot(6, 4), 3); // C is the one corrected
  });
  it("a slip drawn by hand is corrected, the same slip of a pinned element is refused", () => {
    const loose = placed("*442", [], { 1: { x: 3, y: 0 } });
    expect(fitTemplate(loose.t, loose.els, loose.assigned).status).toBe("fitted");
    const pinned = placed("*442", [1, 2, 3], { 1: { x: 3, y: 0 } });
    const r = fitTemplate(pinned.t, pinned.els, pinned.assigned);
    expect(r.status).toBe("inconsistent");
    if (r.status === "inconsistent") expect(r.elements[0]).toBe(1);
  });
  it("rounding as in a vector graphic is no contradiction", () => {
    const { t, els, assigned } = placed("632", [1, 2, 3], { 1: { x: 0.004, y: -0.003 } });
    expect(fitTemplate(t, els, assigned).status).toBe("fitted");
  });
  for (const g of GROUPS) {
    it(`${g.conway}: all pinned → found exactly`, () => {
      const { t, T0, els, assigned } = placed(g.conway, templateOf(g.conway)!.features.map((_, i) => i + 1));
      const r = fitTemplate(t, els, assigned);
      expect(r.status).toBe("fitted");
      if (r.status !== "fitted") return;
      // Where moving the orbifold along its axes does not change the group, only its shape and turn are fixed.
      const free = ["o", "**", "xx", "*x"].includes(g.conway);
      expect(free ? far({ ...r.T, tx: 0, ty: 0 }, { ...T0, tx: 0, ty: 0 }) : far(r.T, T0)).toBeLessThan(1e-6);
    });
  }
});
