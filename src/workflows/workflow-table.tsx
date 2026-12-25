"use client";

import { Button, Switch } from "@tangle-network/ui/primitives";
import { RunStatusIcon } from "@tangle-network/ui/run/status-meta";
import {
  type ComponentType,
  type CSSProperties,
  type ReactNode,
  useId,
  useState,
} from "react";
import {
  describeWorkflow,
  describeWorkflowRun,
  describeWorkflowStart,
  explainWorkflowError,
  sayAgo,
  sayDuration,
  sayWorkflowTiming,
  type WorkflowRunFacts,
  type WorkflowRunLook,
  type WorkflowStartTrigger,
  type WorkflowStep,
  workflowRunLength,
  workflowRunLook,
  workflowRunWord,
} from "./words";

/** A workflow as the platform's list returns it. */
export interface WorkflowTableItem {
  id: string;
  name: string;
  description?: string | null;
  enabled: boolean;
  triggers?: readonly WorkflowStartTrigger[] | null;
  actions?: readonly WorkflowStep[] | null;
  /** `graph` when a team of agents does it, which has no list of steps. */
  execution?: { kind: string } | null;
  /** What stops it from running at all. */
  validationErrors?: readonly { message: string }[] | null;
  lastRun?: (WorkflowRunFacts & { error?: string | null }) | null;
  /** The latest runs, newest first. */
  recentRuns?: readonly WorkflowRunFacts[] | null;
  /** When it was made. Places one that never ran; without it, that one comes last. */
  createdAt?: string | null;
}

/** A question a run asked and now waits on. */
export interface WorkflowQuestion {
  id: string;
  workflowId: string;
  runId: string;
  title: string;
  /** The answers to choose from. Empty when it takes more than a choice: the row then opens the run. */
  options: readonly string[];
}

/** What a workflow needs from a person. */
export type WorkflowNeed =
  | {
      kind: "question";
      runId: string;
      text: string;
      question: WorkflowQuestion;
      /** Questions that come after this one. */
      more: number;
    }
  | { kind: "broken"; text: string }
  | { kind: "failed"; runId: string; text: string };

export type WorkflowLink = ComponentType<{
  href: string;
  className?: string;
  children?: ReactNode;
  title?: string;
  tabIndex?: number;
  style?: CSSProperties;
  "data-look"?: WorkflowRunLook;
}>;

const PlainLink: WorkflowLink = (props) => <a {...props} />;

/**
 * What a workflow needs from a person, if anything. Its first question comes
 * before anything else, so put the one that cannot wait first. A run can also
 * wait for a time or an event, and that asks nothing of anybody. A failed run
 * needs somebody only while the workflow is on: switching it off settles that.
 */
export function workflowNeed(
  workflow: WorkflowTableItem,
  questions: readonly WorkflowQuestion[] = [],
): WorkflowNeed | null {
  const [question] = questions;
  if (question)
    return {
      kind: "question",
      runId: question.runId,
      text: question.title,
      question,
      more: questions.length - 1,
    };
  const { lastRun } = workflow;
  if (!workflow.enabled) return null;
  const problem = workflow.validationErrors?.[0];
  if (problem)
    return {
      kind: "broken",
      text: `It cannot run. ${explainWorkflowError(problem.message)}`,
    };
  if (lastRun?.status === "failed")
    return {
      kind: "failed",
      runId: lastRun.id,
      text: explainWorkflowError(lastRun.error ?? ""),
    };
  return null;
}

/** Bars shorter than this are hard to see, whatever the run took. */
const SHORTEST_BAR = 0.3;

/**
 * One bar for each of the latest runs, oldest first. Its colour is how the run
 * ended and its height how long it took beside the others. A run at work moves.
 */
export function WorkflowRunBars({
  runs,
  nowMs,
  runHref,
  LinkComponent: Link = PlainLink,
}: {
  /** Newest first, as the platform lists them. */
  runs: readonly WorkflowRunFacts[];
  nowMs: number;
  runHref: (runId: string) => string;
  LinkComponent?: WorkflowLink;
}) {
  if (runs.length === 0) return null;
  const lengths = runs.map((run) => workflowRunLength(run, nowMs) ?? 0);
  const longest = Math.max(...lengths);
  const counts = new Map<string, number>();
  for (const run of runs) {
    const word = workflowRunWord(run.status).toLowerCase();
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  const summary = [...counts].map(([word, count]) => `${count} ${word}`);
  return (
    <span
      className="wft-bars"
      role="img"
      aria-label={
        runs.length === 1
          ? `Last run: ${workflowRunWord(runs[0]!.status).toLowerCase()}`
          : `Last ${runs.length} runs: ${summary.join(", ")}`
      }
    >
      {runs
        .map((run, index) => (
          // A pointer's way in. The keyboard reaches the same runs on the
          // workflow's own page, without fourteen stops in every row.
          <Link
            key={run.id}
            href={runHref(run.id)}
            tabIndex={-1}
            title={describeWorkflowRun(run, nowMs)}
            className="wft-mark"
            data-look={workflowRunLook(run.status)}
            style={
              {
                "--wft-tall":
                  longest > 0
                    ? SHORTEST_BAR +
                      (1 - SHORTEST_BAR) * Math.sqrt(lengths[index]! / longest)
                    : SHORTEST_BAR,
              } as CSSProperties
            }
          />
        ))
        .reverse()}
    </span>
  );
}

export interface WorkflowTableProps {
  workflows: readonly WorkflowTableItem[];
  /** Questions that runs are waiting on, across these workflows, the most pressing first. */
  questions?: readonly WorkflowQuestion[];
  /** The time to count from. The host moves it on, so every row says the same moment. */
  nowMs: number;
  /** Shows only the workflows whose name, purpose or start has these words. */
  find?: string;
  workflowHref: (workflowId: string) => string;
  runHref: (workflowId: string, runId: string) => string;
  /** Your router's link. */
  LinkComponent?: WorkflowLink;
  /** Workflows with a change on its way. Their controls wait for it. */
  busy?: ReadonlySet<string>;
  onSwitch: (workflow: WorkflowTableItem, on: boolean) => void;
  /** Runs a failed run again. Leave it out where nobody can. */
  onRunAgain?: (workflow: WorkflowTableItem, runId: string) => void;
  /** Answers a question without opening the run. */
  onAnswer?: (question: WorkflowQuestion, option: string) => void;
  /** Everything else, as a menu at the end of the row. */
  menu?: (workflow: WorkflowTableItem) => ReactNode;
  className?: string;
}

/** A group opens with this many. The rest are one press away. */
const FIRST_SHOWN = 12;

/** Longer lists of answers are given on the run's own page. */
const MOST_ANSWERS = 3;

/** One that never ran counts from when it was made. As the oldest, a new one would hide behind "Show all". */
const latest = ({ lastRun, createdAt }: WorkflowTableItem) => {
  if (lastRun?.status === "running" || lastRun?.status === "queued")
    return Number.POSITIVE_INFINITY;
  const at = lastRun ? (lastRun.completedAt ?? lastRun.createdAt) : createdAt;
  return at ? Date.parse(at) : 0;
};

const sentenceCase = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Every workflow in a line: what it does, what starts it, how its latest runs
 * went, and what it needs from a person. The ones that need somebody come
 * first, with the buttons that settle it.
 *
 * It draws what it is given. It asks for nothing and has no timers, so the host
 * decides how fresh it is.
 */
export function WorkflowTable({
  workflows,
  questions = [],
  nowMs,
  find = "",
  className,
  ...row
}: WorkflowTableProps) {
  const base = useId();
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const asked = new Map<string, WorkflowQuestion[]>();
  for (const each of questions)
    asked.set(each.workflowId, [...(asked.get(each.workflowId) ?? []), each]);
  const wanted = find.trim().toLowerCase();
  const rows = workflows
    .map((workflow) => {
      const start = describeWorkflowStart(workflow.triggers);
      return {
        workflow,
        start,
        purpose: describeWorkflow(workflow),
        need: workflowNeed(workflow, asked.get(workflow.id)),
      };
    })
    .filter(
      ({ workflow, purpose, start }) =>
        !wanted ||
        [workflow.name, purpose, start.text].some((text) =>
          text.toLowerCase().includes(wanted),
        ),
    )
    // Two with nothing to tell them apart keep the host's order.
    .sort((a, b) => {
      const [first, second] = [latest(a.workflow), latest(b.workflow)];
      return first === second ? 0 : second - first;
    });
  const needing = rows.filter(({ need }) => need);
  const groups = [
    {
      id: "needs",
      title: needing.length === 1 ? "1 needs you" : `${needing.length} need you`,
      rows: needing,
    },
    {
      id: "others",
      // Alone, they are simply the workflows, and the page already says so.
      title: needing.length > 0 ? "Others" : null,
      rows: rows.filter(({ need }) => !need),
    },
  ].filter((group) => group.rows.length > 0);

  if (groups.length === 0)
    return wanted ? (
      <p className="wft-none" role="status">
        No workflow matches “{find.trim()}”.
      </p>
    ) : null;
  return (
    <div className={className ? `wft ${className}` : "wft"}>
      {groups.map((group) => {
        const heading = `${base}-${group.id}`;
        const all = opened.has(group.id) || group.rows.length <= FIRST_SHOWN;
        return (
          <section
            key={group.id}
            aria-labelledby={group.title ? heading : undefined}
          >
            {group.title && (
              <h2 id={heading}>
                {group.id === "needs" && (
                  <RunStatusIcon status="needs-you" size={26} aria-hidden />
                )}
                {group.title}
              </h2>
            )}
            <ul>
              {(all ? group.rows : group.rows.slice(0, FIRST_SHOWN)).map(
                (each) => (
                  <WorkflowRow
                    key={each.workflow.id}
                    {...each}
                    {...row}
                    nowMs={nowMs}
                  />
                ),
              )}
            </ul>
            {!all && (
              <Button
                variant="ghost"
                className="mt-3"
                onClick={() => setOpened(new Set([...opened, group.id]))}
              >
                Show all {group.rows.length}
              </Button>
            )}
          </section>
        );
      })}
    </div>
  );
}

function WorkflowRow({
  workflow,
  start,
  purpose,
  need,
  nowMs,
  workflowHref,
  runHref,
  LinkComponent: Link = PlainLink,
  busy,
  onSwitch,
  onRunAgain,
  onAnswer,
  menu,
}: Omit<WorkflowTableProps, "workflows" | "questions" | "find" | "className"> & {
  workflow: WorkflowTableItem;
  start: ReturnType<typeof describeWorkflowStart>;
  purpose: string;
  need: WorkflowNeed | null;
}) {
  const { id, name, enabled, lastRun } = workflow;
  const waiting = busy?.has(id) ?? false;
  // An older platform sends the last run alone. One bar is still true.
  const runs = workflow.recentRuns ?? (lastRun ? [lastRun] : []);
  const timing = sayWorkflowTiming(enabled, start, nowMs);
  return (
    <li className="wft-row" data-off={!enabled || undefined}>
      <div className="wft-what">
        <h3>
          <Link href={workflowHref(id)} className="wft-open">
            {name}
          </Link>
        </h3>
        {purpose && <p>{purpose}</p>}
      </div>
      <div className="wft-start">
        <p>
          <span className="sr-only">Starts: </span>
          {start.text}
        </p>
        {timing && <p>{timing}</p>}
      </div>
      <div className="wft-runs">
        <WorkflowRunBars
          runs={runs}
          nowMs={nowMs}
          runHref={(runId) => runHref(id, runId)}
          LinkComponent={Link}
        />
        <p>
          {lastRun
            ? describeWorkflowRun({ ...lastRun, startedAt: null }, nowMs)
            : "No runs yet"}
        </p>
      </div>
      <div className="wft-tools">
        <Switch
          checked={enabled}
          disabled={waiting}
          aria-label={name}
          onCheckedChange={(on) => onSwitch(workflow, on)}
        />
        {menu?.(workflow)}
      </div>
      {need && (
        <WorkflowNeedLine
          need={need}
          busy={waiting}
          runHref={(runId) => runHref(id, runId)}
          fixHref={workflowHref(id)}
          LinkComponent={Link}
          onAnswer={onAnswer}
          onRunAgain={onRunAgain && ((runId) => onRunAgain(workflow, runId))}
        />
      )}
    </li>
  );
}

export interface WorkflowNeedLineProps {
  need: WorkflowNeed;
  /** A change is on its way, so the buttons wait. */
  busy?: boolean;
  /**
   * Leave it out on the run's own page. A run that failed then has the sign of
   * a failure and not the raised hand, because later runs may have gone well.
   */
  runHref?: (runId: string) => string;
  /** Where a workflow that cannot run is put right. */
  fixHref?: string;
  LinkComponent?: WorkflowLink;
  onAnswer?: (question: WorkflowQuestion, option: string) => void;
  onRunAgain?: (runId: string) => void;
  /** What to read before settling it, such as the draft a question is about. It stands under the sentence. */
  children?: ReactNode;
}

/** What a workflow needs, in a sentence, with the buttons that settle it. */
export function WorkflowNeedLine({
  need,
  busy,
  runHref,
  fixHref,
  LinkComponent: Link = PlainLink,
  onAnswer,
  onRunAgain,
  children,
}: WorkflowNeedLineProps) {
  // With no page to send a longer list to, every answer is given here.
  const answers =
    need.kind === "question" &&
    onAnswer &&
    need.question.options.length > 0 &&
    (!runHref || need.question.options.length <= MOST_ANSWERS)
      ? need.question.options
      : null;
  return (
    <div className="wft-need">
      <div className="wft-say" data-reading={children ? "" : undefined}>
        <RunStatusIcon
          status={need.kind === "failed" && !runHref ? "failed" : "needs-you"}
          size={18}
          aria-hidden
        />
        <p>
          {need.text}
          {need.kind === "question" && need.more > 0 && (
            <span>
              {" "}
              {need.more} more question{need.more === 1 ? "" : "s"} after this
              one.
            </span>
          )}
        </p>
        {children}
      </div>
      <div className="wft-act">
        {answers?.map((option) => (
          <Button
            key={option}
            variant="outline"
            disabled={busy}
            onClick={() =>
              need.kind === "question" && onAnswer?.(need.question, option)
            }
          >
            <span className="truncate">{sentenceCase(option)}</span>
          </Button>
        ))}
        {need.kind === "question" && !answers && runHref && (
          <Button asChild variant="outline">
            <Link href={runHref(need.runId)}>Answer</Link>
          </Button>
        )}
        {need.kind === "failed" && onRunAgain && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => onRunAgain(need.runId)}
          >
            Run again
          </Button>
        )}
        {need.kind === "failed" && runHref && (
          <Button asChild variant="ghost">
            <Link href={runHref(need.runId)}>Open the run</Link>
          </Button>
        )}
        {need.kind === "broken" && fixHref && (
          <Button asChild variant="outline">
            <Link href={fixHref}>Fix it</Link>
          </Button>
        )}
      </div>
    </div>
  );
}

export interface WorkflowRunListProps {
  /** Newest first, as the platform lists them. */
  runs: readonly (WorkflowRunFacts & { error?: string | null })[];
  nowMs: number;
  runHref: (runId: string) => string;
  LinkComponent?: WorkflowLink;
}

/** A workflow's runs, one to a line: how each went, why it failed, when and for how long. */
export function WorkflowRunList({
  runs,
  nowMs,
  runHref,
  LinkComponent: Link = PlainLink,
}: WorkflowRunListProps) {
  return (
    <div className="wft">
      <ul>
        {runs.map((run) => {
          const at = run.completedAt ?? run.createdAt;
          const length = workflowRunLength(run, nowMs);
          return (
            <li key={run.id} className="wft-row wft-run">
              <h3 className="wft-mark" data-look={workflowRunLook(run.status)}>
                <Link href={runHref(run.id)} className="wft-open">
                  {workflowRunWord(run.status)}
                </Link>
              </h3>
              <p className="wft-why">
                {run.status === "failed" && explainWorkflowError(run.error ?? "")}
              </p>
              <p>{sayAgo(at, nowMs)}</p>
              {/* A run at work has gone on since it began, and that is said beside it. */}
              <p>
                {length !== null &&
                  run.status !== "running" &&
                  sayDuration(length)}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
