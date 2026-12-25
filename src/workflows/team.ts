import { parse } from "yaml";
import { actionNodeId, asRecord, str, type WfEdgeSpec } from "./model";

type Fields = Record<string, unknown>;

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
  let team: Fields;
  try {
    team = asRecord(parse(definition));
  } catch {
    return null;
  }
  const members = list(team.nodes)
    .map(asRecord)
    .filter(({ id }) => str(id));
  if (members.length === 0) return null;
  const routes = list(team.edges).map(asRecord);
  // The members the run starts with, each written as its id or with a task.
  const starts = new Map(
    list(team.entry).map((entry) => {
      const { node, task } = asRecord(entry);
      return [str(entry) ?? node, task];
    }),
  );

  const stepOf = ({ id, check, profile, seat }: Fields): Fields => {
    if (check) return { id, check: {} };
    const { name, model, prompt } = asRecord(profile);
    return {
      id,
      "agent.run": {
        profile: { name },
        model: asRecord(model).default ?? seatModel(seat),
        // A task can also be a record of inputs, which says little by itself.
        prompt: str(starts.get(id)) ?? asRecord(prompt).systemPrompt,
      },
    };
  };
  /** What a `maps` route runs for every item: a member, or a team of its own. */
  const eachOf = ({ to, graph }: Fields): Fields => {
    const member = members.find(({ id }) => id === to);
    if (member) return { foreach: { do: stepOf(member) } };
    const ref = str(asRecord(graph).ref);
    const { describe } = asRecord(ref ? asRecord(team.graphs)[ref] : graph);
    return {
      foreach: { do: { id: ref ?? "team", "agent.run": { prompt: describe } } },
    };
  };

  const maps = routes.filter(({ kind }) => kind === "maps");
  // Each step by the member it is, or by the route that runs it for every item.
  const steps = new Map<unknown, Fields>();
  for (const member of members) {
    if (!maps.some(({ to }) => to === member.id))
      steps.set(member.id, stepOf(member));
    for (const route of maps)
      if (route.from === member.id) steps.set(route, eachOf(route));
  }
  const place = new Map([...steps.keys()].map((key, index) => [key, index]));

  /** Of the routes that leave a member, only the first that fits is taken. */
  const isChosen = ({ kind, from, when }: Fields) =>
    kind === "delegates" ||
    when !== undefined ||
    list(from).some(
      (source) =>
        routes.filter(
          (other) => other.kind === kind && list(other.from).includes(source),
        ).length > 1,
    );
  const edges = routes
    .flatMap((route): [from: unknown, to: unknown, sometimes?: boolean][] => {
      const { kind, from, to, join, over, analyst } = route;
      if (kind === "maps")
        return [
          [from, route],
          [route, join],
        ];
      if (kind === "analyzes") {
        // The analyst is a member of the team, or a reader outside it.
        const reader = steps.has(analyst) ? analyst : to;
        return [
          ...list(over).map((source): [unknown, unknown] => [source, reader]),
          ...(reader === to ? [] : [[analyst, to] as [unknown, unknown]]),
        ];
      }
      const sometimes = isChosen(route);
      return list(from).flatMap((source) =>
        list(to).map((target): [unknown, unknown, boolean] => [
          source,
          target,
          sometimes,
        ]),
      );
    })
    .flatMap(([from, to, sometimes]): WfEdgeSpec[] => {
      const [start, end] = [place.get(from), place.get(to)];
      // A route can also lead out of the team, to how the run ends.
      if (start === undefined || end === undefined) return [];
      return [
        {
          from: actionNodeId(start),
          to: actionNodeId(end),
          ...(sometimes ? { whenLabel: "sometimes" } : {}),
          // A member the run starts with has run by the time a route reaches it.
          ...(starts.has(to) ? { backEdge: true } : {}),
        },
      ];
    });
  // JSON is YAML, and quotes whatever the authors wrote.
  return { yaml: JSON.stringify({ do: [...steps.values()] }), edges };
}
