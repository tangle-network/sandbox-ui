import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  describeWorkflowStart,
  explainWorkflowError,
  sayDuration,
} from "./words";
import {
  type WorkflowQuestion,
  WorkflowTable,
  type WorkflowTableItem,
} from "./workflow-table";

const NOW = Date.parse("2026-12-24T17:00:00.000Z");
const at = (minutesAgo: number) =>
  new Date(NOW - minutesAgo * 60_000).toISOString();
const run = (id: string, status: string, minutesAgo: number) => ({
  id,
  status,
  createdAt: at(minutesAgo),
  startedAt: at(minutesAgo),
  completedAt: status === "running" ? null : at(minutesAgo - 5),
});

const failed: WorkflowTableItem = {
  id: "notes",
  name: "release-notes",
  description: "Send the release notes",
  enabled: true,
  triggers: [
    {
      kind: "schedule",
      cron: "0 9 * * 1-5",
      enabled: true,
      nextFireAt: at(-16 * 60),
    },
  ],
  lastRun: {
    ...run("r2", "failed", 125),
    error: "all-children-down (nested-recovery)",
  },
  recentRuns: [run("r2", "failed", 125), run("r1", "succeeded", 1565)],
};
const fine: WorkflowTableItem = {
  id: "links",
  name: "nightly-check",
  enabled: true,
  actions: [{ kind: "script.run" }, { kind: "notify" }],
  lastRun: { ...run("r3", "succeeded", 65), error: null },
};

const table = (
  workflows: WorkflowTableItem[] = [fine, failed],
  find = "",
  questions: WorkflowQuestion[] = [],
) => (
  <WorkflowTable
    workflows={workflows}
    questions={questions}
    nowMs={NOW}
    find={find}
    workflowHref={(id) => `/w/${id}`}
    runHref={(id, runId) => `/w/${id}/${runId}`}
    onSwitch={() => {}}
  />
);
const row = (name: string) =>
  screen.getByRole("link", { name }).closest("li") as HTMLElement;

describe("WorkflowTable", () => {
  it("puts what needs a person first, in plain words", () => {
    render(table());
    const needs = screen.getByRole("region", { name: "1 needs you" });
    const item = within(needs).getByRole("listitem");
    expect(item).toHaveTextContent("Weekdays at 09:00");
    expect(item).toHaveTextContent("Next in 16 hours");
    expect(item).toHaveTextContent("Failed 2 hours ago");
    expect(item).toHaveTextContent(
      "Every agent it started stopped before finishing. Work that was interrupted could not be picked up again.",
    );
    expect(item).not.toHaveTextContent("all-children-down");
  });

  it("draws one bar per real run, oldest first, and links each to its run", () => {
    render(table());
    const chart = within(row("release-notes")).getByRole("img", {
      name: "Last 2 runs: 1 failed, 1 finished",
    });
    expect(
      [...chart.querySelectorAll("a")].map((bar) => bar.getAttribute("href")),
    ).toEqual(["/w/notes/r1", "/w/notes/r2"]);
    // A platform that sends the last run alone still gets its one bar.
    expect(
      within(row("nightly-check")).getByRole("img", {
        name: "Last run: finished",
      }),
    ).toBeVisible();
    expect(row("nightly-check")).toHaveTextContent(
      "Run a script, then send a message",
    );
  });

  it("asks nothing of a person about a workflow that is off", () => {
    render(table([{ ...failed, enabled: false }]));
    expect(screen.queryByText("1 needs you")).not.toBeInTheDocument();
    expect(row("release-notes")).toHaveTextContent("Off");
    expect(row("release-notes")).toHaveTextContent("Failed 2 hours ago");
  });

  it("asks a person about a waiting run only when it has a question", () => {
    // A run also waits for a time, an event or another workflow.
    const parked = { ...fine, lastRun: run("r3", "waiting", 65) };
    const { rerender } = render(table([parked]));
    expect(screen.queryByText("1 needs you")).not.toBeInTheDocument();
    expect(row("nightly-check")).toHaveTextContent("Waiting");
    const ask = (id: string, title: string) => ({
      id,
      workflowId: "links",
      runId: "r3",
      title,
      options: ["yes", "no"],
    });
    rerender(
      table([parked], "", [ask("q1", "Send it?"), ask("q2", "Then archive?")]),
    );
    const needs = screen.getByRole("region", { name: "1 needs you" });
    expect(needs).toHaveTextContent("Send it? 1 more question after this one.");
  });

  it("opens a long list with twelve, shows the rest on request, and finds by words", () => {
    const many = Array.from({ length: 70 }, (_, index) => ({
      ...fine,
      id: `w${index}`,
      name: `report-${index}`,
    }));
    const { rerender } = render(table(many));
    expect(screen.getAllByRole("listitem")).toHaveLength(12);
    fireEvent.click(screen.getByRole("button", { name: "Show all 70" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(70);
    rerender(table(many, "REPORT-69"));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    rerender(table(many, "invoice"));
    expect(screen.getByRole("status")).toHaveTextContent(
      "No workflow matches “invoice”.",
    );
  });

  it("puts one just made first, before it ever ran", () => {
    const many = Array.from({ length: 20 }, (_, index) => ({
      ...fine,
      id: `w${index}`,
      name: `report-${index}`,
    }));
    const never = { ...fine, lastRun: null };
    render(
      table([
        ...many,
        { ...never, id: "old", name: "never-used", createdAt: at(9_000) },
        { ...never, id: "new", name: "just-made", createdAt: at(1) },
      ]),
    );
    expect(screen.getAllByRole("listitem")[0]).toBe(row("just-made"));
    expect(
      screen.queryByRole("link", { name: "never-used" }),
    ).not.toBeInTheDocument();
  });
});

describe("explainWorkflowError", () => {
  it.each([
    [
      "no-result-selected",
      "The agents finished, but none of their answers was chosen as the result.",
    ],
    [
      "action 1 (notify): notify: HTTP 405: <html>\nMethod Not Allowed</html>",
      "The address it posts to refused the message (HTTP 405).",
    ],
    // An address can hold the secret that opens it.
    [
      "action 2 (notify): notify: url resolves to a disallowed address: http://chat.example.com/hooks/T0/s3cret",
      "The address it posts to is not a public https address, so nothing was sent.",
    ],
    [
      "notify: signing key 'nsk_1' signs for https://a.example.com/hooks/s3cret, but this delivery targets https://b.example.com/hooks/0ther; refusing to sign it",
      "Its signing key belongs to another address, so nothing was sent.",
    ],
    [
      "agent.run: agent did not complete successfully: claude-code execution failed: There's an issue with the selected model",
      "There's an issue with the selected model.",
    ],
    [
      `action 0 (agent.run): agent.run: agent never executed: Model "acme/large-2" is not in this key's allow-list (acme/small-1, acme/small-2), so the sandbox's first turn would fail. Name one of those models, or run the harness on your own model credential.`,
      "The key it runs on does not allow the model acme/large-2. Choose another model.",
    ],
    [
      "agent.run: agent never executed: git clone failed: repository not found",
      "Git clone failed: repository not found.",
    ],
    // A reason that only looks like a layer stays whole.
    ["fetch failed: ECONNREFUSED", "Fetch failed: ECONNREFUSED."],
    [
      "decision timed out (onTimeout: fail)",
      "Nobody answered its question in time.",
    ],
    // A code nobody has words for is shown, not hidden.
    ["some-new-code", "Some-new-code."],
    ["", "It failed without saying why."],
  ])("says %j in words", (error, words) => {
    expect(explainWorkflowError(error)).toBe(words);
  });

  it("keeps a page of output to its beginning", () => {
    const said = explainWorkflowError(`exit 1: ${"no such file ".repeat(150)}`);
    expect(said.length).toBeLessThan(300);
    expect(said).toMatch(/^Exit 1: no such file .*…$/);
  });
});

describe("sayDuration", () => {
  it.each([
    [59_600, "1 minute"],
    [59.6 * 60_000, "1 hour"],
    [2 * 3_600_000 - 20_000, "2 hours"],
    [80 * 60_000, "1 hour 20 minutes"],
    [30 * 3_600_000, "30 hours"],
    [72 * 3_600_000, "3 days"],
    [60 * 3_600_000, "2 days 12 hours"],
  ])("never says sixty of anything: %d ms", (ms, words) => {
    expect(sayDuration(ms)).toBe(words);
  });
});

describe("describeWorkflowStart", () => {
  it("says what starts it, and never prints a schedule nobody can read", () => {
    expect(describeWorkflowStart([]).text).toBe("When you run it");
    expect(
      describeWorkflowStart([
        {
          kind: "provider_event",
          provider: "github",
          eventFilter: {
            event: "pull_request",
            action: "opened",
            repo: "acme/shop",
          },
        },
        { kind: "webhook" },
      ]).text,
    ).toBe("GitHub pull request opened in acme/shop, and 1 other way");
    expect(
      describeWorkflowStart([{ kind: "schedule", cron: "17 4 28-31 * *" }]),
    ).toMatchObject({ text: "On its own schedule", written: "17 4 28-31 * *" });
    expect(
      describeWorkflowStart([
        { kind: "schedule", cron: "0 9 * * *", enabled: false },
      ]),
    ).toMatchObject({ text: "Daily at 09:00", paused: true });
    // Nine in the morning somewhere else is not nine in the morning here.
    expect(
      describeWorkflowStart([
        {
          kind: "schedule",
          cron: "0 9 * * *",
          timezone: "Pacific/Kiritimati",
        },
      ]).text,
    ).toBe("Daily at 09:00 in Kiritimati");
  });
});
