import { describe, expect, it } from "vitest";
import { codeToHtml, parseSource, textToHtml } from "../../src/apidoc/parse";

const files = import.meta.glob<string>(["/src/core/*/index.ts", "/src/core/*/types.ts"], { eager: true, query: "?raw", import: "default" });

describe.each(Object.entries(files))("%s", (_, source) => {
  const doc = parseSource(source);
  it("says what it is", () => expect(doc.intro).not.toBe(""));
  it("documents every export", () => {
    // Everything exported is found by the parser (re-exports aside), and has a comment.
    expect(doc.items.length).toBe([...source.matchAll(/^export (?!type \*)/gm)].length);
    expect(doc.items.filter((i) => !i.text).map((i) => i.name)).toEqual([]);
  });
});

it("reads declarations and comments", () => {
  const doc = parseSource("/** Top. */\n\n/** A type. */\nexport type T = 1 | 2;\n\n/**\n * Makes `T`:\n * - one\n *   thing\n */\nexport function f(x: T): T {\n  return x;\n}\nexport function g(): void {\n}\n");
  expect(doc.intro).toBe("Top.");
  expect(doc.items.map((i) => [i.name, i.code, i.text])).toEqual([
    ["T", "type T = 1 | 2;", "A type."],
    ["f", "function f(x: T): T", "Makes `T`:\n- one\n  thing"],
    ["g", "function g(): void", ""],
  ]);
  expect(textToHtml(doc.items[1].text)).toBe("<p>Makes <code>T</code>:</p><ul><li>one thing</li></ul>");
  expect(codeToHtml(doc.items[1].code, new Set(["T"]))).toBe('function f(x: <a href="#T">T</a>): <a href="#T">T</a>');
});
