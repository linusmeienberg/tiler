// A construction as an SVG document (internal; the public functions are in index.ts).
import type { Construction, Frame, SvgOptions, Tag, Values, Vec } from "./types";
import { evaluateShapes, pathData, shapesOf } from "./shapes";
import { appearance, defaultStyle, defaultTileStyle, styleSheet, tileStyleSheet } from "./style";

const escape = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function clipLine(a: Vec, b: Vec, frame: Frame): [Vec, Vec] | null {
  // Liang–Barsky over the whole line: the parameters inside all four borders.
  const d = { x: b.x - a.x, y: b.y - a.y };
  let from = -Infinity;
  let to = Infinity;
  for (const [p, q] of [
    [-d.x, a.x - frame.x],
    [d.x, frame.x + frame.w - a.x],
    [-d.y, a.y - frame.y],
    [d.y, frame.y + frame.h - a.y],
  ]) {
    if (p === 0) {
      if (q < 0) return null;
    } else if (p < 0) from = Math.max(from, q / p);
    else to = Math.min(to, q / p);
  }
  if (!(from < to) || !Number.isFinite(from) || !Number.isFinite(to)) return null;
  const at = (t: number): Vec => ({ x: a.x + t * d.x, y: a.y + t * d.y });
  return [at(from), at(to)];
}

const classes = (kind: string, tags: Tag[] = []): string => `class="${escape([kind, ...tags.map((t) => `tag-${t}`)].join(" "))}"`;

export function toSvg(construction: Construction, values: Values, options: SvgOptions): string {
  const { frame } = options;
  const unit = Math.max(frame.w, frame.h) / 400; // the width of a thin line
  const curves: string[] = [];
  const points: string[] = [];
  for (const step of construction.steps) {
    const v = values[step.id];
    if (!v) continue;
    const id = `id="${escape(step.id)}" data-op="${step.op}"`;
    const css = (kind: string): string => classes(kind, step.tags);
    if (v.kind === "line") {
      const ends = clipLine(v.a, v.b, frame);
      if (ends) curves.push(`<line ${id} ${css("curve")} x1="${ends[0].x}" y1="${ends[0].y}" x2="${ends[1].x}" y2="${ends[1].y}"/>`);
    } else if (v.kind === "circle") {
      curves.push(`<circle ${id} ${css("curve")} cx="${v.center.x}" cy="${v.center.y}" r="${v.radius}"/>`);
    } else {
      const fill = step.op === "point" ? "#2563eb" : "#1c1917";
      points.push(`<circle ${id} ${css("point")} cx="${v.x}" cy="${v.y}" r="${3.5 * unit}" fill="${fill}"/>`);
      points.push(`<text ${css("name")} x="${v.x + 6 * unit}" y="${v.y - 6 * unit}">${escape(step.id)}</text>`);
    }
  }
  const shapes = evaluateShapes(construction, values);
  const looks = appearance({ construction, placement: {}, ...(options.style ? { style: options.style } : {}) });
  const { edges, tiles } = shapesOf(construction);
  const path = (id: string, op: string, css: string): string => {
    const v = shapes[id];
    return v ? `<path id="${escape(id)}" data-op="${op}" ${css} d="${pathData(v)}"/>` : "";
  };
  // The edges of a tile are drawn with it.
  const drawn = new Set(tiles.filter((t) => shapes[t.id] && !looks[t.id].hidden).flatMap((t) => t.boundary));
  const usual = defaultTileStyle();
  const areas = tiles.map((t) => path(t.id, "tile", classes("tile", t.tags))).filter(Boolean);
  const cuts = edges.filter((e) => !drawn.has(e.id)).map((e) => path(e.id, e.op, classes("edge", e.tags))).filter(Boolean);
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${frame.w}" height="${frame.h}" viewBox="${frame.x} ${frame.y} ${frame.w} ${frame.h}">`,
    ...(options.title ? [`<title>${escape(options.title)}</title>`] : []),
    `<metadata id="tiler-construction">${escape(JSON.stringify(construction))}</metadata>`,
    `<style>`,
    escape([styleSheet(options.style ?? defaultStyle(), unit), tileStyleSheet(options.tileStyles ?? {}, unit)].filter(Boolean).join("\n")),
    `</style>`,
    ...(areas.length ? [`<g fill="${usual.fill}" stroke="${usual.stroke}" stroke-width="${2 * unit}" stroke-linejoin="round">`, ...areas, `</g>`] : []),
    `<g fill="none" stroke="#57534e" stroke-width="${unit}">`,
    ...curves,
    `</g>`,
    ...(cuts.length ? [`<g fill="none" stroke="#1c1917" stroke-width="${2 * unit}">`, ...cuts, `</g>`] : []),
    `<g font-family="Georgia, serif" font-size="${14 * unit}" fill="#1c1917">`,
    ...points,
    `</g>`,
    `</svg>`,
    ``,
  ].join("\n");
}
