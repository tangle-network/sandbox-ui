import type { Meta, StoryObj } from "@storybook/react";
import { Button } from "@tangle-network/ui/primitives";
import { useState } from "react";
import { WorkflowTable, type WorkflowTableItem } from "../../workflows";

const NOW = Date.parse("2026-12-24T17:00:00.000Z");
const HOUR = 3_600_000;
const at = (ago: number) => new Date(NOW - ago).toISOString();

const jobs = [
  ["count-orders", "Count yesterday's orders"],
  ["stock-check", "Compare the shop's stock with the warehouse"],
  ["broken-links", "Look for broken links in the handbook"],
  ["thank-you", "Thank each customer for a review"],
  ["price-watch", "List the prices that changed since yesterday"],
  ["late-parcels", "Find parcels that are two days late"],
  ["weekly-post", "Draft the weekly post"],
  ["invoice-match", "Match each invoice to its order"],
  ["team-digest", "Sum up what the team finished"],
  ["photo-sizes", "Make small copies of new photos"],
  ["refund-list", "List the refunds of the week"],
  ["shelf-labels", "Print labels for new products"],
  ["store-hours", "Check the opening hours on every page"],
  ["survey-notes", "Group the answers of the survey"],
  ["old-drafts", "List drafts nobody opened for a month"],
] as const;

const made: WorkflowTableItem[] = jobs.map(([name, description], index) => {
  const runs = Array.from({ length: 6 }, (_, each) => ({
    id: `${name}-${each}`,
    status: "succeeded",
    createdAt: at((index + 1 + each * 24) * HOUR + (4 + (each % 3)) * 60_000),
    startedAt: at((index + 1 + each * 24) * HOUR + (4 + (each % 3)) * 60_000),
    completedAt: at((index + 1 + each * 24) * HOUR),
  }));
  return {
    id: name,
    name,
    description,
    enabled: true,
    createdAt: at((60 + index) * 24 * HOUR),
    triggers: [
      { kind: "schedule", cron: "0 7 * * *", enabled: true, nextFireAt: at(-14 * HOUR) },
    ],
    recentRuns: runs,
    lastRun: { ...runs[0]!, error: null },
  };
});

function Page() {
  const [workflows, setWorkflows] = useState(made);
  return (
    <div className="mx-auto w-full max-w-[1120px]">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Workflows</h1>
        <Button
          onClick={() =>
            setWorkflows([
              {
                id: "welcome-letter",
                name: "welcome-letter",
                description: "Write to each new customer",
                enabled: true,
                createdAt: at(1_000),
                triggers: [{ kind: "webhook", enabled: true }],
                recentRuns: [],
                lastRun: null,
              },
              ...made,
            ])
          }
        >
          New workflow
        </Button>
      </div>
      <WorkflowTable
        workflows={workflows}
        nowMs={NOW}
        workflowHref={(id) => `#/workflows/${id}`}
        runHref={(id, runId) => `#/workflows/${id}/runs/${runId}`}
        onSwitch={() => {}}
      />
    </div>
  );
}

export default { title: "Dashboard/JustMade" } satisfies Meta;

export const List: StoryObj = { render: () => <Page /> };
