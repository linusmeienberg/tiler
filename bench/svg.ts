/**
 * Performance test: the plane of the generation drawn by Canvas 2D (as now)
 * and by SVG in three ways. Run from Playwright: window.bench(options).
 */
import { GROUPS } from "../src/groups/table";
import { copies, translations } from "../src/groups/patch";
import { normalized } from "../src/groups/patch";
import { boundingBox } from "../src/geometry/polygon";
import { apply, type Isometry, type Point } from "../src/geometry/isometry";

type Method = "canvas" | "svg-use" | "svg-cell" | "svg-pattern";
interface Options { grow?: number; conway: string; method: Method; copies: number; strokes: number; frames: number; zoom?: boolean; uniform?: boolean; still?: boolean }

const NS = "http://www.w3.org/2000/svg";
const stage = document.getElementById("stage")!;
const W = innerWidth, H = innerHeight, dpr = devicePixelRatio;

function picture(uniform = false): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const g = c.getContext("2d")!;
  g.fillStyle = uniform ? "#3366cc" : "#f5f0e6"; g.fillRect(0, 0, 1024, 1024);
  if (uniform) return c;
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${rnd() * 360},55%,${30 + rnd() * 40}%)`; g.beginPath(); g.arc(rnd() * 1024, rnd() * 1024, 5 + rnd() * 60, 0, 7); g.fill(); }
  return c;
}

function strokesIn(box: { x0: number; y0: number; x1: number; y1: number }, n: number): Point[][] {
  let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: n }, () => {
    let x = box.x0 + rnd() * (box.x1 - box.x0), y = box.y0 + rnd() * (box.y1 - box.y0), a = rnd() * 6.3;
    return Array.from({ length: 100 }, () => { a += (rnd() - 0.5) * 0.6; x += Math.cos(a) * 2; y += Math.sin(a) * 2; return { x, y }; });
  });
}

const frame = () => new Promise<number>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(performance.now()))));
const matrix = (g: Isometry) => `matrix(${g.a} ${g.c} ${g.b} ${g.d} ${g.tx} ${g.ty})`;
const pathD = (pts: Point[]) => "M" + pts.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join("L");

(window as any).bench = async (o: Options) => {
  stage.innerHTML = "";
  const patch = normalized(GROUPS.find((g) => g.conway === o.conway)!.patch);
  const D = patch.polygon;
  const bb = boundingBox(D);
  const area = Math.abs(D.reduce((s, v, i) => { const w = D[(i + 1) % D.length]; return s + v.x * w.y - w.x * v.y; }, 0)) / 2;
  // Scale so that the view holds about o.copies copies.
  let scale = Math.sqrt((W * H) / (o.copies * area));
  let view = { scale, ox: W / 2, oy: H / 2 };
  const worldBox = (v = view, m = 0) => ({ x0: (0 - v.ox) / v.scale - m, y0: (0 - v.oy) / v.scale - m, x1: (W - v.ox) / v.scale + m, y1: (H - v.oy) / v.scale + m });
  const img = picture(o.uniform);
  // The content reaches a little beyond the patch (as the app's content rectangle does).
  const m = 0.02 * Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0);
  const rect = { x: bb.x0 - m, y: bb.y0 - m, w: bb.x1 - bb.x0 + 2 * m, h: bb.y1 - bb.y0 + 2 * m };
  if (o.uniform) o.strokes = 0;
  const strokes = strokesIn({ x0: bb.x0 + 0.2 * rect.w, y0: bb.y0 + 0.2 * rect.h, x1: bb.x1 - 0.2 * rect.w, y1: bb.y1 - 0.2 * rect.h }, o.strokes);
  const width = 0.02 * Math.max(rect.w, rect.h);
  const pan = (k: number) => ({ ...view, ox: view.ox + 7 * Math.cos(k / 5) * 3, oy: view.oy + 5 * Math.sin(k / 7) * 3 });
  // Zoom about the middle of the screen: 3 % per frame, 10 frames in, 10 out.
  const zoom = (k: number) => { const f = Math.floor(k / 10) % 2 === 0 ? 1.03 : 1 / 1.03; return { scale: view.scale * f, ox: W / 2 + (view.ox - W / 2) * f, oy: H / 2 + (view.oy - H / 2) * f }; };
  const t0 = performance.now();
  let render: (v: typeof view) => void;
  let edit: (k: number) => void;
  let nCopies = 0;

  if (o.method === "canvas") {
    const canvas = document.createElement("canvas"); canvas.width = W * dpr; canvas.height = H * dpr; stage.append(canvas);
    const ctx = canvas.getContext("2d")!;
    // Content incl. strokes baked into one picture (as the snapshot now).
    const pic = document.createElement("canvas"); pic.width = 1024; pic.height = Math.round(1024 * rect.h / rect.w);
    const bake = () => {
      const p = pic.getContext("2d")!; p.setTransform(1, 0, 0, 1, 0, 0); p.drawImage(img, 0, 0, pic.width, pic.height);
      p.setTransform(pic.width / rect.w, 0, 0, pic.height / rect.h, -rect.x * pic.width / rect.w, -rect.y * pic.height / rect.h);
      p.lineWidth = width; p.strokeStyle = "#b91c1c"; p.lineCap = p.lineJoin = "round";
      for (const s of strokes) { p.beginPath(); s.forEach((q, i) => (i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y))); p.stroke(); }
    };
    bake();
    render = (v) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
      const list = copies(patch, worldBox(v), 100_000) ?? []; nCopies = list.length;
      for (const g of list) {
        ctx.save(); ctx.setTransform(dpr * v.scale, 0, 0, dpr * v.scale, dpr * v.ox, dpr * v.oy); ctx.transform(g.a, g.c, g.b, g.d, g.tx, g.ty);
        // As the app: the clip grown by half a screen pixel against seams.
        const c0 = D.reduce((a, q) => ({ x: a.x + q.x / D.length, y: a.y + q.y / D.length }), { x: 0, y: 0 }); const gr = 0.5 / v.scale;
        ctx.beginPath(); D.forEach((q, i) => { const d = Math.hypot(q.x - c0.x, q.y - c0.y) || 1; const x = q.x + (q.x - c0.x) / d * gr, y = q.y + (q.y - c0.y) / d * gr; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.clip();
        ctx.drawImage(pic, rect.x, rect.y, rect.w, rect.h); ctx.restore();
      }
    };
    edit = (k) => { strokes[0].push({ x: strokes[0][strokes[0].length - 1].x + Math.cos(k) , y: strokes[0][strokes[0].length - 1].y + Math.sin(k) }); bake(); render(view); };
  } else {
    const svg = document.createElementNS(NS, "svg"); stage.append(svg);
    const defs = document.createElementNS(NS, "defs"); svg.append(defs);
    const clip = document.createElementNS(NS, "clipPath"); clip.id = "D";
    const poly = document.createElementNS(NS, "polygon");
    // Grown by (o.grow ?? 0) screen pixels, so that neighbouring copies overlap a little (no seams from antialiasing).
    const growClip = (v: { scale: number }) => { const c0 = D.reduce((acc, q) => ({ x: acc.x + q.x / D.length, y: acc.y + q.y / D.length }), { x: 0, y: 0 }); const gr = (o.grow ?? 0) / v.scale; poly.setAttribute("points", D.map((q) => { const d = Math.hypot(q.x - c0.x, q.y - c0.y) || 1; return `${q.x + (q.x - c0.x) / d * gr},${q.y + (q.y - c0.y) / d * gr}`; }).join(" ")); };
    growClip(view); clip.append(poly); defs.append(clip);
    const tile = document.createElementNS(NS, "g"); tile.id = "tile"; tile.setAttribute("clip-path", "url(#D)");
    const im = document.createElementNS(NS, "image");
    im.setAttribute("href", img.toDataURL("image/png")); im.setAttribute("x", String(rect.x)); im.setAttribute("y", String(rect.y)); im.setAttribute("width", String(rect.w)); im.setAttribute("height", String(rect.h)); im.setAttribute("preserveAspectRatio", "none");
    tile.append(im);
    const paths = strokes.map((s) => { const p = document.createElementNS(NS, "path"); p.setAttribute("d", pathD(s)); p.setAttribute("fill", "none"); p.setAttribute("stroke", "#b91c1c"); p.setAttribute("stroke-width", String(width)); p.setAttribute("stroke-linecap", "round"); p.setAttribute("stroke-linejoin", "round"); tile.append(p); return p; });
    defs.append(tile);
    await new Promise((r) => (im.addEventListener("load", r, { once: true }), setTimeout(r, 3000)));
    const root = document.createElementNS(NS, "g"); svg.append(root);
    const { t1, t2 } = translations(patch);
    if (o.method === "svg-use") {
      const list = copies(patch, worldBox(view, 0.5 * Math.max(W, H) / scale), 100_000) ?? []; nCopies = list.length;
      for (const g of list) { const u = document.createElementNS(NS, "use"); u.setAttribute("href", "#tile"); u.setAttribute("transform", matrix(g)); root.append(u); }
    } else {
      // One period cell: the copies whose centre lies in it.
      const c0 = D.reduce((a, q) => ({ x: a.x + q.x / D.length, y: a.y + q.y / D.length }), { x: 0, y: 0 });
      const det = t1.x * t2.y - t1.y * t2.x;
      const inCell = (p: Point) => { const u = (p.x * t2.y - p.y * t2.x) / det, v = (t1.x * p.y - t1.y * p.x) / det; return u >= -1e-9 && u < 1 - 1e-9 && v >= -1e-9 && v < 1 - 1e-9; };
      const r = Math.hypot(t1.x, t1.y) + Math.hypot(t2.x, t2.y);
      const cellCopies = (copies(patch, { x0: -2 * r, y0: -2 * r, x1: 2 * r, y1: 2 * r }, 100_000) ?? []).filter((g) => inCell({ x: apply(g, c0).x - c0.x, y: apply(g, c0).y - c0.y }));
      const cell = document.createElementNS(NS, "g"); cell.id = "cell";
      for (const g of cellCopies) { const u = document.createElementNS(NS, "use"); u.setAttribute("href", "#tile"); u.setAttribute("transform", matrix(g)); cell.append(u); }
      if (o.method === "svg-cell") {
        defs.append(cell);
        const b = worldBox(view, 0.5 * Math.max(W, H) / scale + r);
        // Lattice points n·t1 + m·t2 covering the box.
        const corners = [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].map(([x, y]) => [(x * t2.y - y * t2.x) / det, (t1.x * y - t1.y * x) / det]);
        const [n0, n1] = [Math.floor(Math.min(...corners.map((c) => c[0]))) - 1, Math.ceil(Math.max(...corners.map((c) => c[0]))) + 1];
        const [m0, m1] = [Math.floor(Math.min(...corners.map((c) => c[1]))) - 1, Math.ceil(Math.max(...corners.map((c) => c[1]))) + 1];
        for (let n = n0; n <= n1; n++) for (let m = m0; m <= m1; m++) {
          const u = document.createElementNS(NS, "use"); u.setAttribute("href", "#cell"); u.setAttribute("transform", `translate(${n * t1.x + m * t2.x} ${n * t1.y + m * t2.y})`); root.append(u); nCopies += cellCopies.length;
        }
      } else {
        const pat = document.createElementNS(NS, "pattern"); pat.id = "pat"; pat.setAttribute("patternUnits", "userSpaceOnUse");
        // Pattern space: unit square ↦ cell (t1, t2).
        pat.setAttribute("width", "1"); pat.setAttribute("height", "1"); pat.setAttribute("patternTransform", `matrix(${t1.x} ${t1.y} ${t2.x} ${t2.y} 0 0)`);
        const inner = document.createElementNS(NS, "g"); inner.setAttribute("transform", `matrix(${t2.y / det} ${-t1.y / det} ${-t2.x / det} ${t1.x / det} 0 0)`);
        // The cell content wraps around: draw it with its 8 neighbours so the unit square is full.
        for (const [n, m] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) { const u = document.createElementNS(NS, "use"); u.setAttribute("href", "#cell"); u.setAttribute("transform", `translate(${n * t1.x + m * t2.x} ${n * t1.y + m * t2.y})`); inner.append(u); }
        defs.append(cell); pat.append(inner); defs.append(pat);
        const big = 1e6; const rr = document.createElementNS(NS, "rect"); rr.setAttribute("x", String(-big)); rr.setAttribute("y", String(-big)); rr.setAttribute("width", String(2 * big)); rr.setAttribute("height", String(2 * big)); rr.setAttribute("fill", "url(#pat)"); root.append(rr);
        nCopies = Math.round((W * H) / (scale * scale * area));
      }
    }
    render = (v) => root.setAttribute("transform", `matrix(${v.scale} 0 0 ${v.scale} ${v.ox} ${v.oy})`);
    edit = (k) => { const s = strokes[0]; s.push({ x: s[s.length - 1].x + Math.cos(k), y: s[s.length - 1].y + Math.sin(k) }); paths[0].setAttribute("d", pathD(s)); };
  }
  render(view);
  const tBuild = (await frame()) - t0;
  if (o.still) return { copies: nCopies, build: +tBuild.toFixed(0) };
  // A rAF loop: each frame applies one change; the gaps between frames are what the user sees.
  const loop = (change: (k: number) => void) => new Promise<number[]>((resolve) => {
    const gaps: number[] = []; let last = -1; let k = 0;
    const step = (now: number) => {
      if (last >= 0) gaps.push(now - last);
      last = now;
      if (k === o.frames) return resolve(gaps);
      change(k++);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  await frame();
  const pans = await loop((k) => { view = o.zoom ? zoom(k) : pan(k); render(view); });
  const edits = await loop((k) => edit(k));
  const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const p90 = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.9)];
  return { copies: nCopies, build: +tBuild.toFixed(0), pan: +med(pans).toFixed(1), pan90: +p90(pans).toFixed(1), edit: +med(edits).toFixed(1), edit90: +p90(edits).toFixed(1) };
};
/** Pixels of a screenshot (PNG data URL) that differ from the uniform colour by more than `tol` in any channel. */
(window as any).countOff = async (url: string, tol = 24) => {
  const im = new Image(); im.src = url; await im.decode();
  const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
  const g = c.getContext("2d")!; g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let off = 0;
  for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 0x33) > tol || Math.abs(d[i + 1] - 0x66) > tol || Math.abs(d[i + 2] - 0xcc) > tol) off++;
  return { off, total: d.length / 4 };
};
(window as any).benchReady = true;
