/**
 * Parts of the orbifold panel that need no app state: the table of the 17
 * groups (column: highest rotation order; row: no reflections, glide
 * reflections only, mirrors) and the line saying what the orbifold is.
 */
import { labelOf, type Orbifold } from "../orbifold/orbifold";
import { GROUPS } from "../groups/table";

/** Grid position of each group: column = highest rotation order, row = kind of reflections. */
const COLUMNS = [1, 2, 3, 4, 6];

/** The buttons of the 17 groups, laid out in `grid`; a click calls `choose`. */
export function buildGroupGrid(grid: HTMLElement, choose: (conway: string) => void): Map<string, HTMLButtonElement> {
  const groupButtons = new Map<string, HTMLButtonElement>();
  for (const [i, n] of COLUMNS.entries()) {
    const head = Object.assign(document.createElement("div"), {
      className: "col-head",
      textContent: String(n),
      title: n === 1 ? "ohne Drehungen" : `höchste Drehung: Ordnung ${n}`,
    });
    head.style.gridColumn = String(i + 1);
    head.style.gridRow = "1";
    grid.append(head);
  }
  // Rows: 2 no reflections, 3 glide reflections only, (separator) 5.. mirrors.
  const separator = Object.assign(document.createElement("div"), { className: "row-gap" });
  separator.style.gridRow = "4";
  grid.append(separator);
  const mirrorRow = new Map<number, number>();
  for (const g of GROUPS) {
    const t = g.traits;
    const col = COLUMNS.indexOf(t.maxOrder) + 1;
    let row: number;
    if (!t.reflections) row = 2;
    else if (!t.mirrors) row = 3;
    else {
      row = 5 + (mirrorRow.get(col) ?? 0);
      mirrorRow.set(col, row - 4);
    }
    const b = Object.assign(document.createElement("button"), { textContent: g.conway });
    b.style.gridColumn = String(col);
    b.style.gridRow = String(row);
    b.dataset.label = `${g.conway} (${g.iuc})`;
    b.addEventListener("click", () => choose(g.conway));
    groupButtons.set(g.conway, b);
    grid.append(b);
  }
  return groupButtons;
}

/** Highlight the current group and fade the excluded ones (`reason`: why a group does not fit, or null). */
export function showGroupGrid(
  groupButtons: Map<string, HTMLButtonElement>,
  o: { current: string | null; inAnalysis: boolean; disabled: boolean; reason: (conway: string) => string | null },
): void {
  const { current, inAnalysis } = o;
  for (const t of GROUPS) {
    const b = groupButtons.get(t.conway)!;
    const reason = o.reason(t.conway);
    b.classList.toggle("current", t.conway === current);
    b.classList.toggle("excluded", reason !== null);
    b.disabled = o.disabled;
    b.title = b.disabled
      ? `${b.dataset.label}`
      : `${b.dataset.label}${t.conway === current ? " – die gewählte Gruppe" : ""}${reason ? ` – passt nicht zu den ausgewählten Elementen: ${reason}` : ""}\n` +
        (inAnalysis ? "Klick: diese Gruppe wählen, um ihren Orbifold ins Bild zu legen (noch einmal: Wahl aufheben)" : "Klick: ein neuer, leerer Orbifold dieser Gruppe");
  }
}

/**
 * What the orbifold is and where it came from. While the analysis has no complete
 * group (`pending`), its state comes first (neutral, design doc 9); the orbifold
 * stays as it was.
 */
export function orbifoldState(m: Orbifold<unknown>, pending: string | null): string {
  const origin = m.group?.origin;
  const content = m.motif || m.strokes.length ? "mit Inhalt" : "Inhalt leer";
  const label = m.group ? labelOf(m.group) : "";
  const text = !m.group
    ? "Noch kein Orbifold: eine Gruppe wählen oder in der Ansicht Symmetrie bestimmen."
    : origin === "analyse"
      ? `${label} · aus der Symmetrie · ${content}`
      : origin === "generate"
        ? `${label} · aus der Parkettierung · ${content}`
        : origin === "file"
          ? `${label} · aus einer Datei · ${content}`
          : `${label} · gewählt · ${content}`;
  return pending ? `${pending}\nDer Orbifold bleibt ${m.group ? label : "leer"}.` : text;
}
