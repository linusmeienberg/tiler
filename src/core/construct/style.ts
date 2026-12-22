// Tags of elements, and the look of the groups they make (internal; the public functions are in index.ts).
import type { Construction, Edited, Id, Sketch, Style, Tag, TagStyle, TileStyle } from "./types";
import { tilesOf, withTiles } from "./tiles";

export const HELPERS = "konstruktionshelfer";
const TAG = /^\p{L}[\p{L}\p{N}_-]*$/u;

export const isTag = (name: string): boolean => TAG.test(name);

export function defaultStyle(): Style {
  return { [HELPERS]: { hidden: true } };
}

export const styleOf = (sketch: Sketch): Style => sketch.style ?? defaultStyle();

export function tagsOf(sketch: Sketch): Tag[] {
  return [...new Set([...Object.keys(styleOf(sketch)), ...elementsOf(sketch.construction).flatMap((s) => s.tags ?? [])])];
}

/** Everything that has an id and can have tags. */
export function elementsOf(construction: Construction): { id: Id; tags?: Tag[] }[] {
  return [...construction.steps, ...tilesOf(construction)];
}

/** Change the tags of all elements. */
function retag(construction: Construction, change: (id: Id, tags: Tag[]) => Tag[]): Construction {
  const each = <T extends { id: Id; tags?: Tag[] }>(all: T[]): T[] =>
    all.map((s) => {
      const old = s.tags ?? [];
      const tags = change(s.id, old);
      return tags === old ? s : withTags(s, tags);
    });
  return withTiles({ ...construction, steps: each(construction.steps) }, each(tilesOf(construction)));
}

/** The element with these tags; without the field if there are none. */
export function withTags<T extends { tags?: Tag[] }>(element: T, tags: Tag[]): T {
  const out = { ...element, tags };
  if (!tags.length) delete (out as { tags?: Tag[] }).tags;
  return out;
}

export function tag(construction: Construction, ids: Id[], name: Tag): Construction {
  if (!isTag(name)) return construction;
  return retag(construction, (id, tags) => (ids.includes(id) && !tags.includes(name) ? [...tags, name] : tags));
}

export function untag(construction: Construction, ids: Id[], name: Tag): Construction {
  return retag(construction, (id, tags) => (ids.includes(id) && tags.includes(name) ? tags.filter((t) => t !== name) : tags));
}

export function renameTag(sketch: Sketch, from: Tag, to: Tag): Edited {
  const all = tagsOf(sketch);
  if (!isTag(to) || !all.includes(from) || all.includes(to)) return { sketch, done: false };
  const construction = retag(sketch.construction, (_, tags) => (tags.includes(from) ? tags.map((t) => (t === from ? to : t)) : tags));
  const style = Object.fromEntries(Object.entries(styleOf(sketch)).map(([t, look]) => [t === from ? to : t, look]));
  return { sketch: { ...sketch, construction, style }, done: true };
}

export function removeTag(sketch: Sketch, name: Tag): Sketch {
  const style = Object.fromEntries(Object.entries(styleOf(sketch)).filter(([t]) => t !== name));
  return { ...sketch, construction: untag(sketch.construction, elementsOf(sketch.construction).map((s) => s.id), name), style };
}

export function appearance(sketch: Sketch): Record<Id, TagStyle> {
  const looks = Object.entries(styleOf(sketch));
  const out: Record<Id, TagStyle> = {};
  for (const step of elementsOf(sketch.construction)) {
    const look: TagStyle = { hidden: false };
    if (step.tags) {
      for (const [t, l] of looks) {
        if (!step.tags.includes(t)) continue;
        look.hidden ||= l.hidden;
        if (l.color) look.color = l.color;
        if (l.dashed) look.dashed = true;
      }
    }
    out[step.id] = look;
  }
  return out;
}

/** A colour as #rrggbb, or null for what is not one (or in a notation not known here). */
function hexColor(value: string): string | null {
  const v = value.toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  if (/^#[0-9a-f]{3}$/.test(v)) return "#" + [...v.slice(1)].map((c) => c + c).join("");
  const rgb = /^rgb\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*\)$/.exec(v);
  return rgb ? "#" + rgb.slice(1).map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("") : null;
}

export function styleSheet(style: Style, unit: number): string {
  const rules: string[] = [];
  for (const [t, look] of Object.entries(style)) {
    const color = look.color ? hexColor(look.color) : null;
    // A visible group needs a rule, too: without one it would be unknown when read again.
    rules.push(`.tag-${t} { ${look.hidden ? "display: none" : "opacity: 1"} }`);
    const curve = [...(color ? [`stroke: ${color}`] : []), ...(look.dashed ? [`stroke-dasharray: ${6 * unit} ${4 * unit}`] : [])];
    if (curve.length) rules.push(`.curve.tag-${t} { ${curve.join("; ")} }`);
    if (color) rules.push(`.point.tag-${t}, .name.tag-${t} { fill: ${color} }`);
  }
  return rules.join("\n");
}

/** The names of the points hidden, as CSS: `.name { display: none }`; empty where they are shown. */
export const namesSheet = (shown: boolean): string => (shown ? "" : ".name { display: none }");

/** Whether CSS (as `namesSheet` writes it) leaves the names of the points shown. */
export function namesShownIn(css: string): boolean {
  for (const [, selector, body] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (selector.split(",").some((s) => s.trim() === ".name") && /display\s*:\s*none/i.test(body)) return false;
  }
  return true;
}

export function styleFrom(css: string): Style {
  const found = new Map<Tag, TagStyle>();
  for (const [, selector, body] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const [, t] of selector.matchAll(/\.tag-(\p{L}[\p{L}\p{N}_-]*)/gu)) {
      const look = found.get(t) ?? { hidden: false };
      found.set(t, look);
      for (const declaration of body.split(";")) {
        const at = declaration.indexOf(":");
        const name = declaration.slice(0, at).trim().toLowerCase();
        const value = declaration.slice(at + 1).replace(/!important/i, "").trim();
        if (name === "display") look.hidden = value.toLowerCase() === "none";
        else if (name === "stroke-dasharray") {
          if (value.toLowerCase() === "none") delete look.dashed;
          else look.dashed = true;
        } else if (name === "stroke" || name === "fill") {
          const color = hexColor(value);
          if (color) look.color = color;
        }
      }
    }
  }
  return { ...defaultStyle(), ...Object.fromEntries(found) };
}

export const defaultTileStyle = (): TileStyle => ({ fill: "#fde9c3", stroke: "#1c1917", line: "solid" });

export function tileStyleSheet(styles: Record<Id, TileStyle>, unit: number): string {
  const color = (c: string | null): string => (c && hexColor(c)) || "none";
  const lines = { solid: "stroke-dasharray: none", dashed: `stroke-dasharray: ${6 * unit} ${4 * unit}`, dotted: `stroke-dasharray: 0 ${4 * unit}; stroke-linecap: round` };
  return Object.entries(styles)
    .map(([id, s]) => `#${id} { fill: ${color(s.fill)}; stroke: ${color(s.stroke)}; ${lines[s.line]} }`)
    .join("\n");
}

export function tileStylesFrom(construction: Construction, css: string): Record<Id, TileStyle> {
  const tiles = new Set(tilesOf(construction).map((t) => t.id));
  const out: Record<Id, TileStyle> = {};
  for (const [, selector, body] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const [, id] of selector.matchAll(/#([A-Za-z_][A-Za-z0-9_-]*)/g)) {
      if (!tiles.has(id)) continue;
      const look = (out[id] ??= defaultTileStyle());
      for (const declaration of body.split(";")) {
        const at = declaration.indexOf(":");
        const name = declaration.slice(0, at).trim().toLowerCase();
        const value = declaration.slice(at + 1).replace(/!important/i, "").trim().toLowerCase();
        if (name === "fill" || name === "stroke") look[name] = value === "none" ? null : (hexColor(value) ?? look[name]);
        else if (name === "stroke-dasharray") look.line = value === "none" ? "solid" : parseFloat(value) === 0 ? "dotted" : "dashed";
      }
    }
  }
  return out;
}
