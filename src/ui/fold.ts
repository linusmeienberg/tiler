/**
 * A sidebar that folds away to a narrow strip: its title is the button. Whether
 * it is open is remembered. Host: a section whose first child is that button.
 */
export function createFold(host: HTMLElement, changed: (open: boolean) => void): void {
  const button = host.querySelector("button")!;
  const key = `tiler.fold.${host.id}`;
  const set = (open: boolean): void => {
    host.classList.toggle("folded", !open);
    button.setAttribute("aria-expanded", String(open));
    button.title = open ? "Einklappen" : "Ausklappen";
    changed(open);
  };
  button.addEventListener("click", () => {
    const open = host.classList.contains("folded");
    set(open);
    try {
      localStorage.setItem(key, open ? "open" : "folded");
    } catch {
      /* not remembered */
    }
  });
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(key);
  } catch {
    /* open */
  }
  set(stored !== "folded");
}
