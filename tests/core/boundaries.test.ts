import { expect, it } from "vitest";

const sources = import.meta.glob<string>("/src/core/**/*.ts", { eager: true, query: "?raw", import: "default" });

/** The modules a source file imports, as paths; packages by name. */
function importsOf(file: string, text: string): string[] {
  const found = [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"'\s]+)["']/g)].map((m) => m[1]);
  return found.map((m) => (m.startsWith(".") ? new URL(m, "file://" + file).pathname : m));
}

it("finds the core", () => expect(Object.keys(sources).length).toBeGreaterThan(3));

it.each(Object.entries(sources))("%s imports only from src/core", (file, text) => {
  expect(importsOf(file, text).filter((m) => !m.startsWith("/src/core/"))).toEqual([]);
});
