/**
 * The documentation of the core packages (api.html): read from the doc comments
 * of their public files, so it is always that of the code; with the conformance
 * fixtures as drawn examples.
 */
import { evaluate, frameAround, toSvg, type Construction, type Placement } from "../core/construct";
import functions from "../core/construct/index.ts?raw";
import types from "../core/construct/types.ts?raw";
import { codeToHtml, parseSource, textToHtml, type DocItem } from "./parse";
import "./style.css";

interface Fixture {
  title: string;
  description: string;
  construction: Construction;
  placement: Placement;
}
const fixtures = import.meta.glob<Fixture>("../../tests/fixtures/construct/*.json", { eager: true, import: "default" });

const api = parseSource(functions);
const data = parseSource(types);
const typeNames = new Set(data.items.map((i) => i.name));

const entry = (item: DocItem): string => `
  <section class="item" id="${item.name}">
    <h3><a href="#${item.name}">${item.name}</a></h3>
    <pre><code>${codeToHtml(item.code, typeNames, item.name)}</code></pre>
    ${textToHtml(item.text)}
  </section>`;

function example(f: Fixture): string {
  const values = evaluate(f.construction, f.placement);
  const svg = toSvg(f.construction, values, { frame: frameAround(values, 0.1)!, title: f.title });
  const steps = f.construction.steps.map((s) => "  " + JSON.stringify(s)).join(",\n");
  return `
  <section class="item example">
    <h3>${f.title}</h3>
    ${textToHtml(f.description)}
    <div class="pair">
      <img alt="${f.title}" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}" />
      <pre><code>${codeToHtml(`"steps": [\n${steps}\n]\n\n"placement": ${JSON.stringify(f.placement)}`, new Set())}</code></pre>
    </div>
  </section>`;
}

const links = (items: DocItem[]): string => items.map((i) => `<a href="#${i.name}">${i.name}</a>`).join("");

document.querySelector("#nav")!.innerHTML = `
  <strong>core/construct</strong>
  <h4>Functions</h4>${links(api.items)}
  <h4>Types</h4>${links(data.items)}
  <h4><a href="#examples">Examples</a></h4>`;
document.querySelector("#content")!.innerHTML = `
  <h1>core/construct</h1>
  ${textToHtml(api.intro)}
  <h2>Functions</h2>${api.items.map(entry).join("")}
  <h2>Types</h2>${textToHtml(data.intro)}${data.items.map(entry).join("")}
  <h2 id="examples">Examples</h2>
  <p>The conformance fixtures (<code>tests/fixtures/construct</code>), drawn by <code>toSvg</code>.</p>
  ${Object.values(fixtures).map(example).join("")}`;
// The page is filled after loading: go to the linked entry now.
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
