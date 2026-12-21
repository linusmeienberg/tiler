/**
 * Reads the documentation of a core package from the source of its public
 * files (index.ts, types.ts): every exported function, interface and type with
 * the doc comment before it. It relies on the layout those files have:
 * exports start at the beginning of a line and end with `}` or `;` there.
 */
export interface DocItem {
  kind: "function" | "type";
  name: string;
  /** The declaration: a function's signature, or the whole type. */
  code: string;
  /** The doc comment as text; empty: undocumented. */
  text: string;
}

export interface DocFile {
  /** The comment at the top of the file. */
  intro: string;
  items: DocItem[];
}

/** The text of a doc comment, without its stars. */
function commentText(comment: string): string {
  return comment
    .replace(/^\/\*\*/, "")
    .replace(/\*\/$/, "")
    .split("\n")
    .map((line) => line.replace(/^\s*\* ?/, "").trimEnd())
    .join("\n")
    .trim();
}

export function parseSource(source: string): DocFile {
  const items: DocItem[] = [];
  for (const m of source.matchAll(/^export (?:(function|interface|type) (\w+))/gm)) {
    const rest = source.slice(m.index);
    const end = m[1] === "function" ? / \{\n/ : m[1] === "interface" ? /\n\}/ : /;\n/;
    const at = end.exec(rest)!;
    const code = rest.slice(0, m[1] === "function" ? at.index : at.index + at[0].trimEnd().length);
    const comment = /\/\*\*(?:(?!\*\/)[\s\S])*\*\/\n$/.exec(source.slice(0, m.index));
    items.push({
      kind: m[1] === "function" ? "function" : "type",
      name: m[2],
      code: code.replace(/^export /, ""),
      text: comment ? commentText(comment[0].trimEnd()) : "",
    });
  }
  const intro = /^\/\*\*[\s\S]*?\*\//.exec(source);
  return { intro: intro ? commentText(intro[0]) : "", items };
}

const escape = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Doc text as HTML: paragraphs, lists (`- `, continued by indented lines) and `code`. */
export function textToHtml(text: string): string {
  const inline = (s: string): string => escape(s).replace(/`([^`]+)`/g, "<code>$1</code>");
  return text
    .split(/\n\s*\n/)
    .filter((block) => block.trim())
    .map((block) => {
      const [before, ...entries] = ("\n" + block).split(/\n- /);
      const list = entries.length ? `<ul>${entries.map((e) => `<li>${inline(e.replace(/\s*\n\s*/g, " "))}</li>`).join("")}</ul>` : "";
      return (before.trim() ? `<p>${inline(before.trim().replace(/\n/g, " "))}</p>` : "") + list;
    })
    .join("");
}

/** Code as HTML: comments set apart, names of documented types linked. */
export function codeToHtml(code: string, types: ReadonlySet<string>, own = ""): string {
  return code
    .split(/(\/\*\*[\s\S]*?\*\/|"[^"\n]*")/)
    .map((part, i) => {
      if (i % 2) return part.startsWith("/") ? `<span class="comment">${escape(part)}</span>` : escape(part);
      return escape(part).replace(/\b[A-Z]\w*\b/g, (name) => (types.has(name) && name !== own ? `<a href="#${name}">${name}</a>` : name));
    })
    .join("");
}
