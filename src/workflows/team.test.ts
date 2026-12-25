import { describe, expect, it } from "vitest";
import { buildWorkflowGraph } from "./model";
import { teamAsWorkflow } from "./team";

/** Each route of a team as "A -> B", with how sure it is and whether it returns. */
function routesOf(definition: string) {
  const team = teamAsWorkflow(definition);
  const { nodes, edges, error } = buildWorkflowGraph(team?.yaml ?? "", {
    edges: team?.edges,
  });
  expect(error).toBeUndefined();
  const title = (id: string) => nodes.find((node) => node.id === id)?.data.title;
  return {
    steps: nodes.map(({ data }) => [data.title, data.description]),
    routes: edges.map(({ source, target, whenLabel, backEdge }) =>
      [
        `${title(source)} -> ${title(target)}`,
        whenLabel,
        backEdge && "again",
      ]
        .filter(Boolean)
        .join(", "),
    ),
  };
}

describe("teamAsWorkflow", () => {
  it("starts a debate with both sides, and returns to them from the judge", () => {
    const { steps, routes } = routesOf(`
nodes:
  - { id: a, profile: { prompt: { systemPrompt: "Answer the question." } } }
  - { id: b, profile: { prompt: { systemPrompt: "Answer it as well." } } }
  - { id: judge, profile: { prompt: { systemPrompt: "Read both answers." } } }
entry:
  - { node: a, task: { question: "\${params.question}" } }
  - { node: b, task: "Take the other side." }
edges:
  - { kind: routes, from: [a, b], to: judge }
  - { kind: routes, from: judge, to: [a, b], when: { pointer: /converged, equals: false } }
  - { kind: routes, from: judge, to: { finish: synthesis } }
`);
    expect(steps).toEqual([
      ["A", "Answer the question."],
      ["B", "Take the other side."],
      ["Judge", "Read both answers."],
    ]);
    expect(routes).toEqual([
      "A -> Judge",
      "B -> Judge",
      "Judge -> A, sometimes, again",
      "Judge -> B, sometimes, again",
    ]);
  });

  it("runs a smaller team for each item, and takes one of the ways out of a check", () => {
    const { steps, routes } = routesOf(`
graphs:
  prove: { describe: "Two provers try one candidate.", nodes: [{ id: prover }], entry: [prover] }
nodes:
  - { id: explorer, profile: { prompt: { systemPrompt: "Propose statements." } } }
  - { id: collect, check: { command: "true" } }
  - { id: tally, check: { command: "true" } }
  - { id: report, profile: { prompt: { systemPrompt: "Write it up." } } }
entry: [explorer]
edges:
  - { kind: routes, from: explorer, to: collect }
  - { kind: maps, from: collect, pointer: /candidates, graph: { ref: prove }, join: tally }
  - { kind: routes, from: tally, to: explorer, when: { pointer: /open/0, exists: true } }
  - { kind: routes, from: tally, to: report }
`);
    expect(steps.map(([title]) => title)).toEqual([
      "Explorer",
      "Collect",
      "For each",
      "Prove",
      "Tally",
      "Report",
    ]);
    expect(steps[3]).toEqual(["Prove", "Two provers try one candidate."]);
    expect(routes).toEqual([
      "For each -> Prove",
      "Explorer -> Collect",
      "Collect -> For each",
      "For each -> Tally",
      "Tally -> Explorer, sometimes, again",
      "Tally -> Report, sometimes",
    ]);
  });
});
