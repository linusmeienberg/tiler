/**
 * The edges and tiles of the construction as a list below the steps, with the
 * look of every tile: its fill, and colour and type of the line along its edges.
 */
import { defaultTileStyle, shapesOf, type Edge, type Id, type Sketch, type Tile, type TileStyle } from "../core/construct";

const LINES: [TileStyle["line"], string][] = [
  ["solid", "━━"],
  ["dashed", "╍╍"],
  ["dotted", "┅┅"],
];

export type Restyle = (tile: Id, change: (style: TileStyle) => TileStyle) => void;

/** A colour that may be none: a colour field, and a button that switches it off. */
function colour(value: string | null, fallback: string, title: string, set: (color: string | null) => void): HTMLElement {
  const box = Object.assign(document.createElement("span"), { className: "shape-colour" });
  const input = Object.assign(document.createElement("input"), { type: "color", value: value ?? fallback, title });
  input.addEventListener("change", () => set(input.value));
  const off = Object.assign(document.createElement("button"), { textContent: "∅", title: value ? `${title}: keine` : `${title}: wieder an` });
  off.setAttribute("aria-pressed", String(!value));
  off.addEventListener("click", () => set(value ? null : input.value));
  box.classList.toggle("off", !value);
  box.append(input, off);
  return box;
}

/** Fill `host` with the edges and tiles; every row is an <li data-id>. */
export function drawShapes(host: HTMLElement, sketch: Sketch, describe: (shape: Edge | Tile) => string, restyle: Restyle): void {
  const { edges, tiles } = shapesOf(sketch.construction);
  const usual = defaultTileStyle();
  const row = (shape: Edge | Tile): HTMLLIElement => {
    const li = document.createElement("li");
    li.dataset.id = shape.id;
    li.append(Object.assign(document.createElement("b"), { textContent: shape.id }), " " + describe(shape));
    for (const t of shape.tags ?? []) li.append(" ", Object.assign(document.createElement("small"), { textContent: t }));
    return li;
  };
  const tileRow = (tile: Tile): HTMLLIElement => {
    const li = row(tile);
    const style = sketch.tileStyles?.[tile.id] ?? usual;
    const line = Object.assign(document.createElement("select"), { title: "Linientyp der Kanten" });
    for (const [value, text] of LINES) line.append(new Option(text, value, false, value === style.line));
    line.addEventListener("change", () => restyle(tile.id, (s) => ({ ...s, line: line.value as TileStyle["line"] })));
    const look = Object.assign(document.createElement("div"), { className: "shape-look" });
    look.append(
      colour(style.fill, usual.fill!, "Füllung", (fill) => restyle(tile.id, (s) => ({ ...s, fill }))),
      colour(style.stroke, usual.stroke!, "Kanten", (stroke) => restyle(tile.id, (s) => ({ ...s, stroke }))),
      line,
    );
    li.append(look);
    return li;
  };
  const section = (title: string, rows: HTMLLIElement[]): HTMLElement[] => {
    if (!rows.length) return [];
    const list = Object.assign(document.createElement("ol"), { className: "construct-steps" });
    list.append(...rows);
    return [Object.assign(document.createElement("h3"), { textContent: title }), list];
  };
  host.replaceChildren(...section("Kacheln", tiles.map(tileRow)), ...section("Strecken und Bögen", edges.map(row)));
}
