/**
 * Tool list component (design doc L2, L7).
 *
 * - Every tool has an icon, a name, a key and a tooltip saying what it is for.
 * - A tool that is not applicable right now is greyed out and says why.
 * - A tool's settings (e.g. the order of a rotation center) sit in a small
 *   submenu next to it, shown while the tool is active.
 * - Click toggles a tool. Its key toggles it when tapped, and activates it only
 *   while held when pressed longer (spring-loaded). Turning a tool off goes
 *   back to the default tool (the caller decides which).
 * - The active tool is highlighted.
 */

export interface ToolDef {
  id: string;
  label: string;
  /** Inline SVG (20 × 20, drawn with currentColor). */
  icon: string;
  key?: string;
  /** What the tool is for. */
  hint: string;
  /** Title of a new section, which begins with this tool. */
  section?: string;
  /** null if applicable, otherwise why not. */
  unavailable?: () => string | null;
  /** Builds the content of the tool's submenu (settings). */
  options?: (panel: HTMLElement) => void;
  /** Updates the submenu when the list is re-rendered. */
  refreshOptions?: (panel: HTMLElement) => void;
}

export interface ToolList {
  /** Update highlight, availability and submenus. */
  render(): void;
  /** Handle a key event; true if it was a tool key. */
  handleKey(e: KeyboardEvent): boolean;
}

const HOLD_MS = 300;

export function createToolList(
  host: HTMLElement,
  tools: ToolDef[],
  active: () => string | null,
  setActive: (id: string | null) => void,
): ToolList {
  host.classList.add("toollist");
  const rows = tools.map((t) => {
    if (t.section) host.append(Object.assign(document.createElement("h3"), { className: "tool-section", textContent: t.section }));
    const row = document.createElement("div");
    row.className = "tool";
    const button = document.createElement("button");
    button.className = "tool-button";
    button.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${t.icon}</svg><span>${t.label}</span>${t.key ? `<kbd>${t.key}</kbd>` : ""}`;
    button.addEventListener("click", () => setActive(active() === t.id ? null : t.id));
    row.append(button);
    let panel: HTMLElement | null = null;
    if (t.options) {
      panel = document.createElement("div");
      panel.className = "tool-options";
      t.options(panel);
      row.append(panel);
    }
    host.append(row);
    return { t, button, panel };
  });

  const render = () => {
    const current = active();
    for (const { t, button, panel } of rows) {
      const reason = t.unavailable?.() ?? null;
      button.disabled = reason !== null;
      button.title = reason ? `${t.label}: ${reason}` : `${t.label}${t.key ? ` (${t.key})` : ""} – ${t.hint}`;
      const on = current === t.id && reason === null;
      button.classList.toggle("active", on);
      if (panel) {
        panel.hidden = !on;
        if (on) t.refreshOptions?.(panel);
      }
    }
  };

  // Tap toggles; hold activates only while held.
  let press: { id: string; time: number; before: string | null } | null = null;
  const handleKey = (e: KeyboardEvent): boolean => {
    const t = tools.find((x) => x.key && x.key.toLowerCase() === e.key.toLowerCase());
    if (!t) return false;
    if (e.type === "keydown") {
      if (e.repeat || press) return true;
      if (t.unavailable?.()) return true;
      press = { id: t.id, time: performance.now(), before: active() };
      setActive(t.id);
    } else if (press?.id === t.id) {
      const held = performance.now() - press.time > HOLD_MS;
      if (held) setActive(press.before);
      else if (press.before === t.id) setActive(null); // tapped an active tool: off
      press = null;
    }
    return true;
  };
  window.addEventListener("blur", () => (press = null));

  render();
  return { render, handleKey };
}

/** Icons for the tools, drawn with currentColor. */
export const ICONS = {
  translation: `<circle cx="4" cy="15" r="2" fill="currentColor"/><path d="M5.5 13.5L15 4M15 4h-5M15 4v5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  rotation: `<path d="M10 2.5l7.5 7.5-7.5 7.5-7.5-7.5z" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="10" cy="10" r="1.8" fill="currentColor"/>`,
  mirror: `<path d="M10 2v16" stroke="currentColor" stroke-width="2"/><path d="M3 10h4M5 8l-2 2 2 2M17 10h-4M15 8l2 2-2 2" fill="none" stroke="currentColor" stroke-width="1.4"/>`,
  glide: `<path d="M10 2v16" stroke="currentColor" stroke-width="2" stroke-dasharray="3 2"/><path d="M4 6h3M5.5 4.5l1.5 1.5-1.5 1.5M16 14h-3M14.5 12.5l-1.5 1.5 1.5 1.5" fill="none" stroke="currentColor" stroke-width="1.4"/>`,
  point: `<circle cx="10" cy="10" r="3" fill="currentColor"/><path d="M10 2v4M10 14v4M2 10h4M14 10h4" stroke="currentColor" stroke-width="1.4"/>`,
  line: `<path d="M2 16L18 4" stroke="currentColor" stroke-width="1.6"/><circle cx="6" cy="13" r="2" fill="currentColor"/><circle cx="14" cy="7" r="2" fill="currentColor"/>`,
  compass: `<circle cx="10" cy="10" r="7.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="1.8" fill="currentColor"/><circle cx="15.1" cy="4.9" r="1.8" fill="currentColor"/>`,
  intersect: `<path d="M3 4l14 12M3 16L17 4" stroke="currentColor" stroke-width="1.5"/><circle cx="10" cy="10" r="2.8" fill="currentColor"/>`,
  bind: `<circle cx="4.5" cy="15.5" r="2.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6.5 13.5L11 9M11 9H7.5M11 9v3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M8 3l10 8M18 3L10 13" stroke="currentColor" stroke-width="1.2"/>`,
  group: `<rect x="2.5" y="2.5" width="15" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="3 2"/><circle cx="7" cy="12.5" r="1.8" fill="currentColor"/><circle cx="13" cy="12.5" r="1.8" fill="currentColor"/><circle cx="10" cy="7" r="1.8" fill="currentColor"/>`,
  apply: `<circle cx="4" cy="4.5" r="2" fill="currentColor"/><circle cx="4" cy="15.5" r="2" fill="currentColor"/><path d="M6.5 5.5L10 8.5M6.5 14.5L10 11.5" stroke="currentColor" stroke-width="1.4"/><rect x="10" y="6.5" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/>`,
  tile: `<path d="M4 16V8A6 6 0 0 1 16 8V16z" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>`,
  compose: `<path d="M2.5 16.5L9 4.5L15.5 16.5Z" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 4.5L17.5 4.5L15.5 16.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-dasharray="2 1.6" stroke-linejoin="round"/>`,
  band: `<path d="M2 14C6 2 14 18 18 6" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="butt"/><path d="M2 14C6 2 14 18 18 6" fill="none" stroke="white" stroke-width="2.4"/>`,
  select: `<path d="M5 2.5v13l3.3-3.1 2.4 5.1 2.2-1-2.4-5h4.6z" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/>`,
  brush: `<path d="M13.5 3.5l3 3-7 7-3-3z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6.5 10.5c-2 0-3 1.5-3 3.5 0 1-1 2-1.5 2.5 3 .5 6-1 6-3.5" fill="currentColor"/>`,
};
