import { ItemActions } from "@tangle-network/ui/primitives";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import {
  WorkflowNeedLine,
  type WorkflowQuestion,
  type WorkflowRunFacts,
  WorkflowRunList,
  WorkflowTable,
  type WorkflowTableItem,
} from "../../workflows";

const NOW = Date.parse("2026-12-24T17:00:00.000Z");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const at = (ago: number) => new Date(NOW - ago).toISOString();

/** Runs from a string, newest first: f finished, x failed, c cancelled, w waiting, r running. */
function runs(
  id: string,
  outcomes: string,
  { ago, every, took }: { ago: number; every: number; took: number },
): WorkflowRunFacts[] {
  const status: Record<string, string> = {
    f: "succeeded",
    x: "failed",
    c: "cancelled",
    w: "waiting",
    r: "running",
  };
  return [...outcomes].map((outcome, index) => {
    const start = ago + index * every;
    // Lengths differ from run to run, as real ones do.
    const length = took * (0.55 + ((index * 7) % 10) / 12);
    const over = outcome !== "w" && outcome !== "r";
    return {
      id: `${id}-${index}`,
      status: status[outcome]!,
      createdAt: at(start),
      startedAt: at(start),
      completedAt: over ? at(Math.max(0, start - length)) : null,
    };
  });
}

function workflow(
  name: string,
  description: string | null,
  rest: Partial<WorkflowTableItem> & { error?: string } = {},
): WorkflowTableItem {
  const { error, ...item } = rest;
  const recentRuns = item.recentRuns ?? [];
  return {
    id: name,
    name,
    description,
    enabled: true,
    triggers: [],
    actions: [{ kind: "agent.run" }],
    validationErrors: [],
    ...item,
    recentRuns,
    lastRun: recentRuns[0]
      ? { ...recentRuns[0], error: error ?? null }
      : null,
  };
}

const schedule = (cron: string, hours: number, enabled = true) => ({
  kind: "schedule",
  cron,
  enabled,
  nextFireAt: enabled ? new Date(NOW + hours * HOUR).toISOString() : null,
});

const team: WorkflowTableItem[] = [
  workflow("release-notes", "Write the release notes and send them to the team", {
    triggers: [schedule("0 9 * * 1-5", 16)],
    recentRuns: runs("notes", "xffffxffffffff", {
      ago: 2 * HOUR,
      every: 24 * HOUR,
      took: 9 * MINUTE,
    }),
    error: "action 1 (notify): notify: HTTP 405: Method Not Allowed",
  }),
  workflow("weekly-post", "Draft the weekly post, then ask before it goes out", {
    triggers: [schedule("0 8 * * 1", 87)],
    recentRuns: runs("post", "wfffcfff", {
      ago: 40 * MINUTE,
      every: 168 * HOUR,
      took: 14 * MINUTE,
    }),
  }),
  workflow("fanout-review", "Three reviewers read a report side by side", {
    recentRuns: runs("fanout", "xxf", {
      ago: 26 * HOUR,
      every: 30 * HOUR,
      took: 31 * MINUTE,
    }),
    error: "all-children-down (nested-recovery)",
  }),
  workflow("pr-review", "Review each new pull request and comment on it", {
    triggers: [
      {
        kind: "provider_event",
        provider: "github",
        enabled: true,
        eventFilter: {
          event: "pull_request",
          action: "opened",
          repo: "acme/storefront",
        },
      },
    ],
    recentRuns: runs("review", "rfffffxfffffff", {
      ago: 3 * MINUTE,
      every: 5 * HOUR,
      took: 6 * MINUTE,
    }),
  }),
  workflow("nightly-check", "Look for broken links in the handbook", {
    triggers: [schedule("30 2 * * *", 9)],
    recentRuns: runs("nightly", "ffffffffffffff", {
      ago: 14 * HOUR,
      every: 24 * HOUR,
      took: 4 * MINUTE,
    }),
  }),
  workflow("new-signup", null, {
    triggers: [{ kind: "webhook", enabled: true }],
    actions: [
      { kind: "agent.run" },
      { kind: "decision" },
      { kind: "integration.invoke", config: { path: "slack.chat.postMessage" } },
    ],
  }),
  workflow("stock-count", "Compare the shop's stock with the warehouse", {
    enabled: false,
    triggers: [schedule("0 6 * * 1-3", 0, false)],
    recentRuns: runs("stock", "xff", {
      ago: 400 * HOUR,
      every: 48 * HOUR,
      took: 2 * MINUTE,
    }),
    error: "no-result-selected",
  }),
];

const questions: WorkflowQuestion[] = [
  {
    id: "q1",
    workflowId: "weekly-post",
    runId: "post-0",
    title: "Publish the weekly post?",
    options: ["publish", "discard"],
  },
];

function LiveTable({
  workflows,
  asks = [],
  find,
}: {
  workflows: WorkflowTableItem[];
  asks?: WorkflowQuestion[];
  find?: string;
}) {
  const [rows, setRows] = useState(workflows);
  const [open, setOpen] = useState(asks);
  return (
    <div className="mx-auto w-full max-w-[1120px]">
      <WorkflowTable
        workflows={rows}
        questions={open}
        nowMs={NOW}
        find={find}
        workflowHref={(id) => `#/workflows/${id}`}
        runHref={(id, runId) => `#/workflows/${id}/runs/${runId}`}
        onSwitch={({ id }, enabled) =>
          setRows((all) =>
            all.map((row) => (row.id === id ? { ...row, enabled } : row)),
          )
        }
        onRunAgain={() => {}}
        onAnswer={(question) => {
          setOpen((all) => all.filter(({ id }) => id !== question.id));
          setRows((all) =>
            all.map((row) =>
              row.id === question.workflowId && row.lastRun
                ? { ...row, lastRun: { ...row.lastRun, status: "running" } }
                : row,
            ),
          );
        }}
        menu={({ name }) => (
          <ItemActions
            label={`More for ${name}`}
            commands={[
              { label: "Run now", onSelect: () => {} },
              { label: "Delete…", onSelect: () => {} },
            ]}
            links={[]}
          />
        )}
      />
    </div>
  );
}

const meta = {
  title: "Dashboard/WorkflowTable",
  component: WorkflowTable,
  parameters: { layout: "padded" },
} satisfies Meta<typeof WorkflowTable>;

export default meta;
type Story = StoryObj;

export const NeedsYou: Story = {
  render: () => <LiveTable workflows={team} asks={questions} />,
};

export const AllWell: Story = {
  render: () => (
    <LiveTable
      workflows={team.filter(({ id }) =>
        ["nightly-check", "pr-review", "new-signup"].includes(id),
      )}
    />
  ),
};

/** The names, reasons and lists that break a layout. */
export const Extremes: Story = {
  render: () => (
    <LiveTable
      workflows={[
        workflow(
          `quarterly-${"supplier-reconciliation-".repeat(6)}report`,
          "Read every invoice from the last quarter, match each to its order, list the ones that differ by more than a tenth and ask accounting about them",
          {
            triggers: [
              schedule("17 4 28-31 * *", 200),
              { kind: "webhook", enabled: true },
              { kind: "webhook", enabled: true },
            ],
            recentRuns: runs("long", "xcxcxcxcxcxcxc", {
              ago: 1 * HOUR,
              every: 3 * HOUR,
              took: 170 * MINUTE,
            }),
            error: `agent.run: agent did not complete successfully: claude-code execution failed: There's an issue with the selected model. ${"It may not exist or you may not have access to it. ".repeat(4)}`,
          },
        ),
        workflow("unbuilt", "Send the newsletter", {
          validationErrors: [
            { message: "no active Slack connection for this account" },
          ],
        }),
        workflow("many-answers", "Pick a colour for the poster", {
          recentRuns: runs("many", "w", { ago: HOUR, every: 1, took: 1 }),
        }),
        // It waits for a time, so nobody has to do anything.
        workflow("send-on-friday", "Write the letter, then send it on Friday", {
          recentRuns: runs("friday", "wff", {
            ago: 0.5 * HOUR,
            every: 168 * HOUR,
            took: 5 * MINUTE,
          }),
        }),
        ...Array.from({ length: 15 }, (_, index) =>
          workflow(`report-${index + 1}`, "Count yesterday's orders", {
            triggers: [schedule("0 7 * * *", 14)],
            recentRuns: runs(`report-${index}`, "fff", {
              ago: (10 + index) * HOUR,
              every: 24 * HOUR,
              took: 3 * MINUTE,
            }),
          }),
        ),
      ]}
      asks={[
        {
          id: "q2",
          workflowId: "many-answers",
          runId: "many-0",
          title: "Which colour?",
          options: ["red", "blue", "green", "yellow"],
        },
        {
          id: "q3",
          workflowId: "many-answers",
          runId: "many-1",
          title: "Which size?",
          options: ["small", "large"],
        },
      ]}
    />
  ),
};

/** One workflow's runs, as its own page lists them. */
export const Runs: Story = {
  render: () => (
    <div className="mx-auto w-full max-w-[1120px]">
      <WorkflowRunList
        nowMs={NOW}
        runHref={(runId) => `#/runs/${runId}`}
        runs={runs("each", "rwxfcxf", {
          ago: 4 * MINUTE,
          every: 26 * HOUR,
          took: 12 * MINUTE,
        }).map((run, index) => ({
          ...run,
          error:
            index === 2
              ? "all-children-down (nested-recovery)"
              : run.status === "failed"
                ? "action 1 (notify): notify: HTTP 405: Method Not Allowed"
                : null,
        }))}
      />
    </div>
  ),
};

/** On a run's own page: what a question is about, with every answer, and a run that failed. */
export const OnARun: Story = {
  render: () => (
    <div className="mx-auto grid w-full max-w-[1120px] gap-10">
      <WorkflowNeedLine
        need={{
          kind: "question",
          runId: "post-0",
          text: "Where should this go?",
          question: {
            id: "q4",
            workflowId: "weekly-post",
            runId: "post-0",
            title: "Where should this go?",
            options: [
              "the blog",
              "the newsletter",
              "both of them",
              "ask the team first",
              "nowhere",
            ],
          },
          more: 0,
        }}
        onAnswer={() => {}}
      >
        <div className="grid max-w-[72ch] gap-3">
          <p>
            Orders now load twice as fast, and the basket keeps its items when
            you sign in. The date picker no longer skips the last day of the
            month.
          </p>
          <p>
            Next week we open the store on Saturdays, so expect a second round
            of small changes to the opening hours page.
          </p>
        </div>
      </WorkflowNeedLine>
      <WorkflowNeedLine
        need={{
          kind: "failed",
          runId: "notes-1",
          text: "The address it posts to refused the message (HTTP 405).",
        }}
        onRunAgain={() => {}}
      >
        <details open>
          <summary className="cursor-pointer text-muted-foreground">
            Show the full message
          </summary>
          <pre className="mt-2 whitespace-pre-wrap rounded-lg border border-border p-3 font-mono [overflow-wrap:anywhere]">
            action 1 (notify): notify: HTTP 405: Method Not Allowed
          </pre>
        </details>
      </WorkflowNeedLine>
    </div>
  ),
};

export const NothingFound: Story = {
  render: () => <LiveTable workflows={team} find="invoice" />,
};
