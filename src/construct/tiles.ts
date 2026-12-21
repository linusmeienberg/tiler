/**
 * The tiles of the construction as a list below its groups, with the look of
 * every tile: its fill, and colour and type of the line along its edges.
 */
import { defaultTileStyle, tilesOf, type Id, type Sketch, type Tile, type TileStyle } from "../core/construct";

const LINES: [TileStyle["line"], string][] = [
  ["solid", "━━"],
  ["dashed", "╍╍"],
  ["dotted", "┅┅"],
];

export type Restyle = (tile: Id, change: (style: TileStyle) => TileStyle) => void;

/** A colour that may be none: a colour field, and a button that switches it off. */
function colour(value: string | null, fallback: string, title: string, set: (color: string | null) => void): HTMLElement {
  const box = Object.assign(document.createElement("span"), { className: "tile-colour" });
  const input = Object.assign(document.createElement("input"), { type: "color", value: value ?? fallback, title });
  input.addEventListener("change", () => set(input.value));
  const off = Object.assign(document.createElement("button"), { textContent: "∅", title: value ? `${title}: keine` : `${title}: wieder an` });
  off.setAttribute("aria-pressed", String(!value));
  off.addEventListener("click", () => set(value ? null : input.value));
  box.classList.toggle("off", !value);
  box.append(input, off);
  return box;
}

/** Fill `host` with the tiles; every row is an <li data-id>. */
export function drawTiles(host: HTMLElement, sketch: Sketch, describe: (tile: Tile) => string, restyle: Restyle): void {
  const usual = defaultTileStyle();
  const row = (tile: Tile): HTMLLIElement => {
    const li = document.createElement("li");
    li.dataset.id = tile.id;
    li.append(Object.assign(document.createElement("b"), { textContent: tile.id }), " " + describe(tile));
    for (const t of tile.tags ?? []) li.append(" ", Object.assign(document.createElement("small"), { textContent: t }));
    const style = sketch.tileStyles?.[tile.id] ?? usual;
    const line = Object.assign(document.createElement("select"), { title: "Linientyp der Kanten" });
    for (const [value, text] of LINES) line.append(new Option(text, value, false, value === style.line));
    line.addEventListener("change", () => restyle(tile.id, (s) => ({ ...s, line: line.value as TileStyle["line"] })));
    const look = Object.assign(document.createElement("div"), { className: "tile-look" });
    look.append(
      colour(style.fill, usual.fill!, "Füllung", (fill) => restyle(tile.id, (s) => ({ ...s, fill }))),
      colour(style.stroke, usual.stroke!, "Kanten", (stroke) => restyle(tile.id, (s) => ({ ...s, stroke }))),
      line,
    );
    li.append(look);
    return li;
  };
  const tiles = tilesOf(sketch.construction);
  if (!tiles.length) {
    host.replaceChildren();
    return;
  }
  const list = Object.assign(document.createElement("ol"), { className: "construct-steps" });
  list.append(...tiles.map(row));
  host.replaceChildren(Object.assign(document.createElement("h3"), { textContent: "Kacheln" }), list);
}
