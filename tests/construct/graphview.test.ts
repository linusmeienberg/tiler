import { expect, it } from "vitest";
import { layout } from "../../src/construct/graphview";
import { inputsOf, orders, type Construction } from "../../src/core/construct";

const fixtures = Object.entries(import.meta.glob<{ construction: Construction }>("../fixtures/construct/*.json", { eager: true, import: "default" }));

it.each(fixtures)("lays out %s", (_, { construction }) => {
  const { nodes, layers } = layout(construction);
  const order = orders(construction);
  expect(nodes.map((n) => [n.id, n.layer])).toEqual(construction.steps.map((s) => [s.id, order[s.id]]));
  for (const row of layers) for (let i = 1; i < row.length; i++) expect(row[i].x - row[i - 1].x).toBeGreaterThan(45);
  // Following the arrows down from a node, through the slots passed, leads to exactly its inputs.
  for (const step of construction.steps) {
    const ends = nodes.find((n) => n.id === step.id)!.down.map((s) => {
      while (s.passing) s = s.down[0];
      return s.id;
    });
    expect(ends.sort()).toEqual([...new Set(inputsOf(step))].sort());
  }
});
