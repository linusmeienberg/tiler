/**
 * Menu bar component (design doc L5): built from a description of menus and
 * items. It knows nothing about where it is placed (L9). An item that is not
 * applicable right now is greyed out and says why in its tooltip (L2). An item
 * that has no function where the user is (another view) is not shown at all,
 * nor is a menu without such items.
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
  /** Called when the menu opens: false leaves the item out (it has no function in the current view). Default: shown. */
  shown?: () => boolean;
}

export const SEPARATOR: MenuItem = { label: "—" };

export interface Menu {
  label: string;
  /** A function: the items are made anew each time the menu opens. */
  items: MenuItem[] | (() => MenuItem[]);
}

/** The items shown now: without those left out, and without separators at the ends or next to each other. */
function shownItems(menu: Menu): MenuItem[] {
  const all = typeof menu.items === "function" ? menu.items() : menu.items;
  const out: MenuItem[] = [];
  for (const item of all) {
    if (item === SEPARATOR) {
      if (out.length && out[out.length - 1] !== SEPARATOR) out.push(item);
    } else if (item.shown?.() ?? true) out.push(item);
  }
  while (out[out.length - 1] === SEPARATOR) out.pop();
  return out;
}

export interface Menubar {
  /** Close any open menu. */
  close(): void;
  /** Show only the menus that have items in the current view (call when the view changes). */
  refresh(): void;
}

/** Build the menu bar into `host`. */
export function createMenubar(host: HTMLElement, menus: Menu[]): Menubar {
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

  const titles: { menu: Menu; button: HTMLButtonElement }[] = [];
  for (const menu of menus) {
    const button = document.createElement("button");
    titles.push({ menu, button });
    button.className = "menu-title";
    button.textContent = menu.label;
    button.setAttribute("aria-haspopup", "menu");
    const show = () => {
      close();
      const popup = buildList(shownItems(menu));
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
  const refresh = (): void => {
    for (const { menu, button } of titles) button.hidden = shownItems(menu).length === 0;
  };
  refresh();
  return { close, refresh };
}
