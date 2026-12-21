/**
 * The groups of the construction in their sidebar, and the form of the tool that
 * makes them. The sidebar says which of them are shown, how they are drawn, and whether the selected elements belong to them.
 */
import { appearance, defaultStyle, elementsOf, isTag, tagsOf, type Id, type Sketch, type Tag, type TagStyle } from "../core/construct";

/** The standard group for auxiliary lines. */
export const HELPERS: Tag = Object.keys(defaultStyle())[0];

export interface GroupActions {
  /** Put the selected elements into a group, or take them out. */
  assign(tag: Tag, member: boolean): void;
  /** Change the look of a group, from what it is by then. */
  restyle(tag: Tag, change: (style: TagStyle) => TagStyle): void;
  /** Select the elements of a group. */
  select(tag: Tag, additive: boolean): void;
  /** false: the name is taken. */
  rename(tag: Tag, name: Tag): boolean;
  dissolve(tag: Tag): void;
}

const EYE = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M1.5 10S4.5 4.5 10 4.5 18.5 10 18.5 10 15.5 15.5 10 15.5 1.5 10 1.5 10z" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="10" cy="10" r="2.6" fill="currentColor"/></svg>`;
const EYE_OFF = EYE.replace("</svg>", `<path d="M3.5 17L16.5 3" stroke="currentColor" stroke-width="1.6"/></svg>`);

/** What the user typed as a name: blanks become hyphens. */
const nameFrom = (text: string): string => text.trim().normalize("NFC").replace(/\s+/g, "-");

function element<K extends keyof HTMLElementTagNameMap>(name: K, props: Partial<HTMLElementTagNameMap[K]>): HTMLElementTagNameMap[K] {
  return Object.assign(document.createElement(name), props);
}

function refuse(input: HTMLInputElement, reason: string): void {
  input.setCustomValidity(reason);
  input.reportValidity();
  input.addEventListener("input", () => input.setCustomValidity(""), { once: true });
}
const NOT_A_NAME = "Nur Buchstaben, Ziffern, - und _, mit einem Buchstaben am Anfang";

/** The settings of the tool that makes groups: a name, and how many elements are picked. The result updates them. */
export function createGroupForm(host: HTMLElement, make: (name: Tag) => void): (picked: number, suggested: Tag) => void {
  const form = element("form", { className: "group-new" });
  const input = element("input", { type: "text", id: "group-name", title: "Name der Gruppe; gibt es sie schon, kommen die Elemente dazu" });
  const button = element("button", {});
  form.append(input, button);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = nameFrom(input.value) || input.placeholder;
    if (!isTag(name)) return refuse(input, NOT_A_NAME);
    input.value = "";
    input.blur();
    make(name);
  });
  // Out of the field, back to the drawing.
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") input.blur();
  });
  host.append(form);
  return (picked, suggested) => {
    input.placeholder = suggested;
    button.disabled = !picked;
    button.textContent = picked ? `Gruppe aus ${picked} bilden` : "Elemente anklicken";
  };
}

/** Build the panel in `host`; the result updates it. */
export function createGroups(host: HTMLElement, actions: GroupActions): (sketch: Sketch, selected: Id[]) => void {
  const rows = element("div", {});
  host.append(rows);

  /** Groups whose settings are unfolded. */
  const open = new Set<Tag>();
  let last: { sketch: Sketch; selected: Id[] } | null = null;

  const settings = (tag: Tag, style: TagStyle): HTMLElement => {
    const line = element("div", { className: "group-settings" });
    const name = element("input", { type: "text", value: tag, title: "Name der Gruppe" });
    name.addEventListener("change", () => {
      const to = nameFrom(name.value);
      if (to === tag) return;
      if (!isTag(to)) return refuse(name, NOT_A_NAME);
      const taken = last && tagsOf(last.sketch).includes(to);
      if (!taken) open.add(to); // its settings stay unfolded
      if (actions.rename(tag, to)) open.delete(tag);
      else refuse(name, "Diese Gruppe gibt es schon");
    });
    const color = element("input", { type: "color", value: style.color ?? "#57534e", title: "Farbe der Gruppe" });
    color.addEventListener("change", () => actions.restyle(tag, (s) => ({ ...s, color: color.value })));
    line.append(name, color);
    if (style.color) {
      const usual = element("button", { textContent: "↺", title: "Wieder die übliche Farbe" });
      usual.addEventListener("click", () => actions.restyle(tag, ({ color: _, ...rest }) => rest));
      line.append(usual);
    }
    const dashed = element("button", { textContent: "┅", title: "Linien gestrichelt" });
    dashed.setAttribute("aria-pressed", String(!!style.dashed));
    dashed.addEventListener("click", () => actions.restyle(tag, ({ dashed: was, ...rest }) => (was ? rest : { ...rest, dashed: true })));
    const dissolve = element("button", { textContent: "✕", title: "Gruppe auflösen; ihre Elemente bleiben" });
    dissolve.addEventListener("click", () => actions.dissolve(tag));
    line.append(dashed, dissolve);
    return line;
  };

  const row = (tag: Tag, sketch: Sketch, selected: ReadonlySet<Id>): HTMLElement => {
    const style: TagStyle = (sketch.style ?? defaultStyle())[tag] ?? { hidden: false };
    const members = elementsOf(sketch.construction).filter((s) => s.tags?.includes(tag));
    const inside = members.filter((s) => selected.has(s.id)).length;
    const box = element("div", { className: "element-group" });
    box.dataset.tag = tag;

    const member = element("input", { type: "checkbox", checked: inside > 0 && inside === selected.size, indeterminate: inside > 0 && inside < selected.size, disabled: !selected.size });
    member.title = selected.size ? "Die ausgewählten Elemente gehören zu dieser Gruppe" : "Erst Elemente auswählen, um sie der Gruppe zuzuteilen";
    member.addEventListener("change", () => actions.assign(tag, member.checked));

    const eye = element("button", { className: "group-eye", innerHTML: style.hidden ? EYE_OFF : EYE, title: (style.hidden ? "Einblenden" : "Ausblenden") + (tag === HELPERS ? " (⇧H)" : "") });
    eye.setAttribute("aria-pressed", String(!style.hidden));
    eye.addEventListener("click", () => actions.restyle(tag, (s) => ({ ...s, hidden: !s.hidden })));

    const name = element("button", { className: "group-name", title: `${tag}: ihre Elemente auswählen (Shift: dazu)` });
    name.append(element("span", { textContent: tag }), element("small", { textContent: String(members.length) }));
    if (style.color) name.style.color = style.color;
    name.addEventListener("click", (e) => actions.select(tag, e.shiftKey || e.metaKey));

    const more = element("button", { className: "group-more", textContent: "⋯", title: "Name, Farbe, Strichart" });
    more.setAttribute("aria-expanded", String(open.has(tag)));
    more.addEventListener("click", () => {
      if (!open.delete(tag)) open.add(tag);
      if (last) draw(last.sketch, last.selected);
    });

    const line = element("div", { className: "group-line" });
    line.append(member, eye, name, more);
    box.append(line);
    if (open.has(tag)) box.append(settings(tag, style));
    return box;
  };

  const draw = (sketch: Sketch, selected: Id[]): void => {
    const set = new Set(selected);
    rows.replaceChildren(...tagsOf(sketch).map((tag) => row(tag, sketch, set)));
  };
  return (sketch, selected) => {
    if (last && last.sketch.construction === sketch.construction && last.sketch.style === sketch.style && last.selected === selected) return;
    last = { sketch, selected };
    draw(sketch, selected);
  };
}

/** The elements that groups hide. */
export function hiddenIn(sketch: Sketch): Set<Id> {
  return new Set(Object.entries(appearance(sketch)).flatMap(([id, look]) => (look.hidden ? [id] : [])));
}
