/**
 * Save a file with the browser's save dialog where it has one, otherwise as a
 * download. Returns the name it was saved under; null: the user cancelled.
 */
export async function saveFile(blob: Blob, suggestedName: string, type: { description: string; accept: Record<string, string[]> }): Promise<string | null> {
  const picker = (window as unknown as { showSaveFilePicker?: (o: object) => Promise<FileSystemFileHandle> }).showSaveFilePicker;
  if (picker) {
    try {
      const handle = await picker({ suggestedName, types: [type] });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return handle.name;
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return null;
      // otherwise fall back to a plain download
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = suggestedName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return suggestedName;
}
