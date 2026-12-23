/**
 * Saving files: with the system's save dialog where the browser offers one (showSaveFilePicker), its type fixed; else
 * (Safari, Firefox: a web page cannot open it there) tiler asks for the name itself, with the ending shown fixed beside
 * it, and the file goes to the browser's downloads. Either way the file ends in its `ending` (».tile.svg«, ».png« …).
 */

/** What is saved: the name offered (without the ending), the ending, and the kind of file for the dialog. */
export interface SaveRequest {
  name: string;
  /** The ending the file must have, with its leading dot: ».tile.svg«, ».png«. */
  ending: string;
  /** The kind of file, as the dialog names it: »tiler-Kacheln (SVG)«. */
  description: string;
}

/** A name for a file: without what file systems refuse, and without the ending if it was typed along. */
export function cleanName(name: string, ending: string): string {
  let n = name.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, "");
  if (n.toLowerCase().endsWith(ending.toLowerCase())) n = n.slice(0, -ending.length);
  // ».tile.svg« wanted, ».svg« typed: drop that too, the ending is added whole.
  const last = ending.slice(ending.lastIndexOf("."));
  if (n.toLowerCase().endsWith(last.toLowerCase())) n = n.slice(0, -last.length);
  return n.replace(/\.+$/, "").trim();
}

/** The name with the ending: »name.tile.svg«. */
export function withEnding(name: string, ending: string): string {
  return (cleanName(name, ending) || "datei") + ending;
}

type Picker = (o: object) => Promise<FileSystemFileHandle>;

/**
 * Save `blob`; returns the name it was saved under (with its ending), null: the user cancelled. The ending is fixed: in
 * the system's dialog by the type of file, and – where it was cut to its last part (».svg«) – by renaming the file, if
 * the browser can.
 */
export async function saveFile(blob: Blob, request: SaveRequest): Promise<string | null> {
  const { ending, description } = request;
  const mime = blob.type || "application/octet-stream";
  const picker = (window as unknown as { showSaveFilePicker?: Picker }).showSaveFilePicker;
  if (picker) {
    try {
      const handle = await picker({ suggestedName: withEnding(request.name, ending), types: [{ description, accept: { [mime]: [ending.slice(ending.lastIndexOf("."))] } }], excludeAcceptAllOption: true });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      let name = handle.name;
      if (!name.toLowerCase().endsWith(ending.toLowerCase())) {
        const fixed = withEnding(name, ending);
        const move = (handle as unknown as { move?: (n: string) => Promise<void> }).move;
        try {
          if (move) {
            await move.call(handle, fixed);
            name = fixed;
          }
        } catch {
          /* kept under the name chosen */
        }
      }
      return name;
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return null;
      // otherwise: ask here, as a download
    }
  }
  const chosen = await askName(request);
  if (chosen === null) return null;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = chosen;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return chosen;
}

/** tiler's own dialog for the name: a field for it, the ending fixed beside it. The name with its ending; null: cancelled. */
function askName({ name, ending, description }: SaveRequest): Promise<string | null> {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "save-dialog";
    const form = document.createElement("form");
    form.method = "dialog";
    const title = Object.assign(document.createElement("h3"), { textContent: `Speichern: ${description}` });
    const row = Object.assign(document.createElement("label"), { className: "save-name" });
    const input = Object.assign(document.createElement("input"), { type: "text", value: cleanName(name, ending), spellcheck: false, ariaLabel: "Dateiname" });
    row.append(input, Object.assign(document.createElement("span"), { className: "save-ending", textContent: ending }));
    const note = Object.assign(document.createElement("p"), { className: "info", textContent: "Der Browser legt die Datei in seinen Download-Ordner (einen Dialog des Systems bieten hier nur Chrome und Edge)." });
    const cancel = Object.assign(document.createElement("button"), { type: "button", textContent: "Abbrechen" });
    const ok = Object.assign(document.createElement("button"), { type: "submit", textContent: "Speichern", className: "primary" });
    const buttons = Object.assign(document.createElement("div"), { className: "save-buttons" });
    buttons.append(cancel, ok);
    form.append(title, row, note, buttons);
    dialog.append(form);
    document.body.append(dialog);
    let result: string | null = null;
    const update = (): void => {
      ok.disabled = !cleanName(input.value, ending);
    };
    input.addEventListener("input", update);
    form.addEventListener("submit", () => {
      result = cleanName(input.value, ending) ? withEnding(input.value, ending) : null;
    });
    cancel.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(result);
    });
    // Keys typed here are the name's, not shortcuts of the views.
    dialog.addEventListener("keydown", (e) => e.stopPropagation());
    dialog.showModal();
    // in the field, the name marked: typing replaces it
    input.focus();
    input.select();
    update();
  });
}
