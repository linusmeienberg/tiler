/**
 * Menu bar component (design doc L5): built from a description of menus and
 * items. It knows nothing about where it is placed (L9). An item that is not
 * applicable right now is greyed out and says why in its tooltip (L2).
 */

export interface MenuItem {
  label: string;
  /** Shown on the right, e.g. "⌘S" (a function: asked when the menu opens); the key handling itself is up to the caller. */
  shortcut?: string | (() => string);
  /** What the item does (omitted for submenus and separators). */
  action?: () => void;
  /** Called when the menu opens: null if applicable, otherwise the reason why not. */
  unavailable?: () => string | null;
  /** What the item is for (tooltip). */
  hint?: string;
  submenu?: MenuItem[];
  /** For options: called when the menu opens; true shows a check mark. */
  checked?: () => boolean;
}

export const SEPARATOR: MenuItem = { label: "—" };

export interface Menu {
  label: string;
  items: MenuItem[];
}

/** Build the menu bar into `host`. Returns a function that closes any open menu. */
export function createMenubar(host: HTMLElement, menus: Menu[]): () => void {
  host.classList.add("menubar");
  let open: { button: HTMLButtonElement; popup: HTMLElement } | null = null;

  const close = () => {
    if (!open) return;
    open.popup.remove();
    open.button.classList.remove("open");
    open = null;
  };

  const buildList = (items: MenuItem[]): HTMLElement => {
    const list = document.createElement("div");
    list.className = "menu-popup";
    list.setAttribute("role", "menu");
    for (const item of items) {
      if (item === SEPARATOR) {
        list.append(Object.assign(document.createElement("div"), { className: "menu-separator" }));
        continue;
      }
      const row = document.createElement("button");
      row.className = "menu-item";
      row.setAttribute("role", "menuitem");
      const reason = item.unavailable?.() ?? null;
      row.disabled = reason !== null;
      row.title = reason ?? item.hint ?? "";
      const label = Object.assign(document.createElement("span"), { textContent: item.label });
      if (item.checked) {
        const on = item.checked();
        row.setAttribute("role", "menuitemradio");
        row.setAttribute("aria-checked", String(on));
        label.textContent = `${on ? "✓" : "\u2003"} ${item.label}`;
      }
      const right = Object.assign(document.createElement("span"), {
        className: "menu-shortcut",
        textContent: item.submenu ? "▸" : (typeof item.shortcut === "function" ? item.shortcut() : (item.shortcut ?? "")),
      });
      row.append(label, right);
      if (item.submenu) {
        const sub = buildList(item.submenu);
        sub.classList.add("menu-submenu");
        row.append(sub);
        row.classList.add("has-submenu");
      } else {
        row.addEventListener("click", (e) => {
          e.stopPropagation();
          close();
          item.action?.();
        });
      }
      list.append(row);
    }
    return list;
  };

  for (const menu of menus) {
    const button = document.createElement("button");
    button.className = "menu-title";
    button.textContent = menu.label;
    button.setAttribute("aria-haspopup", "menu");
    const show = () => {
      close();
      const popup = buildList(menu.items);
      button.after(popup);
      const r = button.getBoundingClientRect();
      const h = host.getBoundingClientRect();
      popup.style.left = `${r.left - h.left}px`;
      button.classList.add("open");
      open = { button, popup };
    };
    button.addEventListener("click", (e) => {
      e.stopPropagation();
      if (open?.button === button) close();
      else show();
    });
    // Moving over another title while a menu is open switches to it, as in desktop apps.
    button.addEventListener("pointerenter", () => {
      if (open && open.button !== button) show();
    });
    host.append(button);
  }

  window.addEventListener("click", close);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
  window.addEventListener("blur", close);
  return close;
}
