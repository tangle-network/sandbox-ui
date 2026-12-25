import { parse } from "yaml";
import { actionNodeId, asRecord, str, type WfEdgeSpec } from "./model";

const list = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : value == null ? [] : [value];

/** The model in a seat, which is written `harness/model@effort`. */
const seatModel = (seat: unknown) =>
  str(seat)?.replace(/^[^/]*\//, "").replace(/@[^@]*$/, "");

/**
 * A team of agents is written as members (`nodes`) and the routes between them
 * (`edges`), where any other workflow has its steps in `do`. This writes a team
 * as those steps, for {@link buildWorkflowGraph} and the graph to read. Null for
 * a definition that is not a team.
 */
export function teamAsWorkflow(
  definition: string,
): { yaml: string; edges: WfEdgeSpec[] } | null {
  let team: Record<string, unknown>;
  try {
    team = asRecord(parse(definition));
  } catch {
    return null;
  }
  const members = list(team.nodes)
    .map(asRecord)
    .filter(({ id }) => str(id));
  if (members.length === 0) return null;
  const place = new Map(
    members.map(({ id }, index) => [id, actionNodeId(index)]),
  );
  const tasks = new Map(
    list(team.entry)
      .map(asRecord)
      .map(({ node, task }) => [node, task]),
  );
  const steps = members.map(({ id, check, profile, seat }) => {
    if (check) return { id, check: {} };
    const { name, model, prompt } = asRecord(profile);
    return {
      id,
      "agent.run": {
        profile: { name },
        model: asRecord(model).default ?? seatModel(seat),
        prompt: tasks.get(id) ?? asRecord(prompt).systemPrompt,
      },
    };
  });
  const edges = list(team.edges)
    .map(asRecord)
    .flatMap(({ kind, from, to, when }) =>
      list(from).flatMap((source) =>
        list(to).flatMap((target): WfEdgeSpec[] => {
          const [start, end] = [place.get(source), place.get(target)];
          // A route can also lead out of the team, to how the run ends.
          if (!start || !end) return [];
          // A lead hands work on only when it decides to.
          const sometimes = when !== undefined || kind === "delegates";
          return [
            {
              from: start,
              to: end,
              ...(sometimes ? { whenLabel: "sometimes" } : {}),
            },
          ];
        }),
      ),
    );
  // JSON is YAML, and quotes whatever the authors wrote.
  return { yaml: JSON.stringify({ do: steps }), edges };
}
