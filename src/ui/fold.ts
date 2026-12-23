/**
 * A sidebar that folds away to a narrow strip: its title is the button. Whether
 * it is open at first: `open`. Host: a section whose first child is that button.
 */
export function createFold(host: HTMLElement, changed: (open: boolean) => void, open = true): void {
  const button = host.querySelector("button")!;
  const set = (open: boolean): void => {
    host.classList.toggle("folded", !open);
    button.setAttribute("aria-expanded", String(open));
    button.title = open ? "Einklappen" : "Ausklappen";
    changed(open);
  };
  button.addEventListener("click", () => set(host.classList.contains("folded")));
  set(open);
}
