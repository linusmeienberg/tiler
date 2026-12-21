// Tags of elements, and the look of the groups they make (internal; the public functions are in index.ts).
import type { Construction, Edited, Id, Sketch, Step, Style, Tag, TagStyle } from "./types";

export const HELPERS = "konstruktionshelfer";
const TAG = /^\p{L}[\p{L}\p{N}_-]*$/u;

export const isTag = (name: string): boolean => TAG.test(name);

export function defaultStyle(): Style {
  return { [HELPERS]: { hidden: true } };
}

export const styleOf = (sketch: Sketch): Style => sketch.style ?? defaultStyle();

export function tagsOf(sketch: Sketch): Tag[] {
  return [...new Set([...Object.keys(styleOf(sketch)), ...sketch.construction.steps.flatMap((s) => s.tags ?? [])])];
}

/** The step with these tags; without the field if there are none. */
export function withTags(step: Step, tags: Tag[]): Step {
  const { tags: _, ...rest } = step;
  return tags.length ? { ...rest, tags } : rest;
}

export function tag(construction: Construction, ids: Id[], name: Tag): Construction {
  if (!isTag(name)) return construction;
  const steps = construction.steps.map((s) => (ids.includes(s.id) && !s.tags?.includes(name) ? withTags(s, [...(s.tags ?? []), name]) : s));
  return { ...construction, steps };
}

export function untag(construction: Construction, ids: Id[], name: Tag): Construction {
  const steps = construction.steps.map((s) => (ids.includes(s.id) && s.tags?.includes(name) ? withTags(s, s.tags.filter((t) => t !== name)) : s));
  return { ...construction, steps };
}

export function renameTag(sketch: Sketch, from: Tag, to: Tag): Edited {
  const all = tagsOf(sketch);
  if (!isTag(to) || !all.includes(from) || all.includes(to)) return { sketch, done: false };
  const steps = sketch.construction.steps.map((s) => (s.tags?.includes(from) ? withTags(s, s.tags.map((t) => (t === from ? to : t))) : s));
  const style = Object.fromEntries(Object.entries(styleOf(sketch)).map(([t, look]) => [t === from ? to : t, look]));
  return { sketch: { ...sketch, construction: { ...sketch.construction, steps }, style }, done: true };
}

export function removeTag(sketch: Sketch, name: Tag): Sketch {
  const style = Object.fromEntries(Object.entries(styleOf(sketch)).filter(([t]) => t !== name));
  return { ...sketch, construction: untag(sketch.construction, sketch.construction.steps.map((s) => s.id), name), style };
}

export function appearance(sketch: Sketch): Record<Id, TagStyle> {
  const looks = Object.entries(styleOf(sketch));
  const out: Record<Id, TagStyle> = {};
  for (const step of sketch.construction.steps) {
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
