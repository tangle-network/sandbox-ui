/**
 * A workflow in the words a person reads: what starts it, how a run went and
 * why it failed. The shapes are structural, so the platform's own rows fit
 * without a mapping.
 */
import { describeCron } from "./cron";
import { humanizeIdentifier } from "./naming";
import { providerLabel } from "./provider-label";

export interface WorkflowStartTrigger {
  /** `schedule`, `webhook` or `provider_event`. */
  kind: string;
  enabled?: boolean;
  provider?: string | null;
  eventFilter?: {
    event?: string | null;
    action?: string | null;
    repo?: string | null;
  } | null;
  cron?: string | null;
  /** The zone the schedule's hours are in, such as `America/New_York`. */
  timezone?: string | null;
  nextFireAt?: string | null;
}

export interface WorkflowStart {
  /** "Weekdays at 09:00", "GitHub pull request opened in acme/app". */
  text: string;
  /** The soonest time a schedule will start it, when one is set. */
  nextAt: string | null;
  /** It has triggers and every one of them is switched off. */
  paused: boolean;
  /** The schedule as it was written, when no plain words fit it. */
  written?: string;
}

/** Whose clock an hour is on, said only when it is not the reader's: " in New York". */
function elsewhere(zone: string | null | undefined): string {
  if (!zone || zone === new Intl.DateTimeFormat().resolvedOptions().timeZone)
    return "";
  const place = zone.split("/").pop()!.replaceAll("_", " ");
  return zone.includes("/") && !zone.startsWith("Etc/")
    ? ` in ${place}`
    : ` ${place}`;
}

function startText(trigger: WorkflowStartTrigger): {
  text: string;
  written?: string;
} {
  if (trigger.kind === "schedule") {
    const cron = trigger.cron?.trim();
    if (!cron) return { text: "On a schedule with no time set" };
    const text = describeCron(cron);
    if (text === cron) return { text: "On its own schedule", written: cron };
    return {
      text: / at \d/.test(text) ? text + elsewhere(trigger.timezone) : text,
    };
  }
  if (trigger.kind === "webhook") return { text: "When its webhook is called" };
  const { event, action, repo } = trigger.eventFilter ?? {};
  const source = trigger.provider ? providerLabel(trigger.provider) : null;
  const what = [event, action]
    .filter((part): part is string => !!part)
    .map((part) => humanizeIdentifier(part, "lower"))
    .join(" ");
  const text = [source, what || "event"].filter(Boolean).join(" ");
  return {
    text: `${text.charAt(0).toUpperCase()}${text.slice(1)}${repo ? ` in ${repo}` : ""}`,
  };
}

/** What starts a workflow, from its triggers. One that is on speaks before one that is off. */
export function describeWorkflowStart(
  triggers: readonly WorkflowStartTrigger[] | null | undefined,
): WorkflowStart {
  const all = triggers ?? [];
  const on = all.filter((trigger) => trigger.enabled !== false);
  const paused = all.length > 0 && on.length === 0;
  const [first, ...rest] = on.length > 0 ? on : all;
  if (!first) return { text: "When you run it", nextAt: null, paused: false };
  const { text, written } = startText(first);
  const more =
    rest.length === 0
      ? ""
      : `, and ${rest.length} other way${rest.length === 1 ? "" : "s"}`;
  const next = on
    .map((trigger) => trigger.nextFireAt)
    .filter((at): at is string => !!at && !Number.isNaN(Date.parse(at)))
    .sort((a, b) => Date.parse(a) - Date.parse(b))[0];
  return { text: text + more, nextAt: next ?? null, paused, written };
}

// ---------- Steps ----------

export interface WorkflowStep {
  kind: string;
  config?: unknown;
}

const STEP_WORDS: Readonly<Record<string, string>> = {
  "agent.run": "run an agent",
  "script.run": "run a script",
  "sandbox.spawn": "start a sandbox",
  "sandbox.snapshot": "save a sandbox",
  "workflow.run": "run another workflow",
  "trace.analyze": "review a run",
  "line.send": "send a text",
  notify: "send a message",
  decision: "ask you",
  "wait.timer": "wait",
  "wait.event": "wait for an event",
  parallel: "do several things at once",
  foreach: "do the same for each item",
  graph: "run a team of agents",
};

function stepWords({ kind, config }: WorkflowStep): string {
  const path =
    kind === "integration.invoke" && config && typeof config === "object"
      ? (config as { path?: unknown }).path
      : undefined;
  if (typeof path === "string" && path)
    return `use ${providerLabel(path.split(".")[0]!)}`;
  return STEP_WORDS[kind] ?? humanizeIdentifier(kind, "lower");
}

/** What a workflow does when nobody wrote it down: "Run an agent, ask you, then send a message". */
export function describeWorkflowSteps(steps: readonly WorkflowStep[]): string {
  // Five agents side by side are one thing to a reader.
  const words = steps
    .map(stepWords)
    .filter((word, index, all) => word !== all[index - 1]);
  const shown = words.length > 4 ? [...words.slice(0, 3), "do more"] : words;
  const last = shown.pop();
  if (!last) return "";
  const text = shown.length > 0 ? `${shown.join(", ")}, then ${last}` : last;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** What a workflow does, in its author's words, or else from its steps. */
export function describeWorkflow({
  description,
  actions,
  execution,
}: {
  description?: string | null;
  actions?: readonly WorkflowStep[] | null;
  /** `graph` when a team of agents does it, which has no list of steps. */
  execution?: { kind: string } | null;
}): string {
  return (
    description?.trim() ||
    describeWorkflowSteps(
      execution?.kind === "graph" ? [execution] : (actions ?? []),
    )
  );
}

/**
 * A text without the `${…}` that a run fills in, which is code to a reader.
 * Undefined when there is nothing else in it.
 */
export function withoutReferences(text: string): string | undefined {
  const said = text.replace(/\$\{[^}]*(?:\}|$)/g, "…").trim();
  return /[^\s…]/.test(said) ? said : undefined;
}

// ---------- Times ----------

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "2 hours ago", "in 14 hours", "yesterday". Empty for a time that is missing or not a time. */
export function sayWhen(at: string | null | undefined, nowMs: number): string {
  const delta = at ? Date.parse(at) - nowMs : Number.NaN;
  if (Number.isNaN(delta)) return "";
  const size = Math.abs(delta);
  if (size < MINUTE) return delta > 0 ? "in under a minute" : "just now";
  const [unit, ms] =
    size < HOUR
      ? (["minute", MINUTE] as const)
      : size < DAY
        ? (["hour", HOUR] as const)
        : size < 60 * DAY
          ? (["day", DAY] as const)
          : (["month", 30 * DAY] as const);
  // Rounded toward now: "in 2 hours" is never less than two hours away.
  return relative.format(Math.trunc(delta / ms), unit);
}

/**
 * When something that has happened did. The reader's clock can be behind the
 * platform's, and what is over never reads as still to come.
 */
export function sayAgo(at: string | null | undefined, nowMs: number): string {
  return sayWhen(at, Math.max(nowMs, (at && Date.parse(at)) || 0));
}

/** "45 seconds", "12 minutes", "3 hours 20 minutes", "2 days 12 hours". */
export function sayDuration(ms: number): string {
  const count = (value: number, unit: string) =>
    `${value} ${unit}${value === 1 ? "" : "s"}`;
  /** The smaller unit is left out when it is nothing, or little beside ten. */
  const both = (value: number, unit: string, rest: number, smaller: string) =>
    rest === 0 || value >= 10
      ? count(value, unit)
      : `${count(value, unit)} ${count(rest, smaller)}`;
  if (ms < SECOND) return "under a second";
  // Rounded before it is split, so 59.6 minutes is an hour and never "60 minutes".
  const seconds = Math.round(ms / SECOND);
  if (seconds < 60) return count(seconds, "second");
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return count(minutes, "minute");
  const hours = Math.floor(minutes / 60);
  return hours >= 48
    ? both(Math.floor(hours / 24), "day", hours % 24, "hour")
    : both(hours, "hour", minutes % 60, "minute");
}

/** When a workflow starts next: "Next in 14 hours", or why it will not. Empty when nothing sets a time. */
export function sayWorkflowTiming(
  enabled: boolean,
  { paused, nextAt }: Pick<WorkflowStart, "paused" | "nextAt">,
  nowMs: number,
): string {
  if (!enabled) return "Off";
  if (paused) return "Paused";
  if (!nextAt) return "";
  return Date.parse(nextAt) <= nowMs
    ? "Starting now"
    : `Next ${sayWhen(nextAt, nowMs)}`;
}

// ---------- Runs ----------

export interface WorkflowRunFacts {
  id: string;
  /** `queued`, `running`, `waiting`, `succeeded`, `failed` or `cancelled`. */
  status: string;
  createdAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
}

/** How a run looks: over well, over badly, waiting, at work, or stopped. */
export type WorkflowRunLook = "done" | "failed" | "waiting" | "working" | "stopped";

const RUN_LOOK: Readonly<Record<string, WorkflowRunLook>> = {
  succeeded: "done",
  failed: "failed",
  waiting: "waiting",
  running: "working",
  queued: "working",
  cancelled: "stopped",
};

export function workflowRunLook(status: string): WorkflowRunLook {
  return RUN_LOOK[status] ?? "stopped";
}

const RUN_WORDS: Readonly<Record<string, string>> = {
  succeeded: "Finished",
  failed: "Failed",
  // For a time, an event, another workflow or a person: only its question says which.
  waiting: "Waiting",
  running: "Running",
  queued: "Waiting to start",
  cancelled: "Cancelled",
};

export function workflowRunWord(status: string): string {
  return RUN_WORDS[status] ?? humanizeIdentifier(status);
}

/** How long a run worked, or has worked so far. Null before it starts, and when nothing recorded it. */
export function workflowRunLength(
  run: WorkflowRunFacts,
  nowMs: number,
): number | null {
  const start = run.startedAt ? Date.parse(run.startedAt) : Number.NaN;
  const end = run.completedAt
    ? Date.parse(run.completedAt)
    : run.status === "running"
      ? nowMs
      : Number.NaN;
  const ms = end - start;
  return Number.isNaN(ms) ? null : Math.max(0, ms);
}

/** One run in a sentence: "Failed 2 hours ago, after 12 minutes". */
export function describeWorkflowRun(
  run: WorkflowRunFacts,
  nowMs: number,
): string {
  const word = workflowRunWord(run.status);
  const length = workflowRunLength(run, nowMs);
  if (run.status === "running")
    return length === null ? word : `${word} for ${sayDuration(length)}`;
  // Not over, and nothing recorded when the wait began.
  if (run.status === "waiting" || run.status === "queued") return word;
  const when = sayAgo(run.completedAt ?? run.createdAt, nowMs);
  const text = when ? `${word} ${when}` : word;
  return length === null ? text : `${text}, after ${sayDuration(length)}`;
}

// ---------- Failures ----------

/** How a team of agents ended without a result, by the code its runtime reports. */
const ENDINGS: Readonly<Record<string, string>> = {
  "no-result-selected":
    "The agents finished, but none of their answers was chosen as the result.",
  "all-children-down": "Every agent it started stopped before finishing.",
  "no-children-spawned": "It never started an agent, so no work was done.",
  "driver-failed": "The agent leading the work stopped with an error.",
  "budget-exhausted": "It used up its budget before it finished.",
  deadline: "It ran out of time before it finished.",
  "deadline-exceeded": "It ran out of time before it finished.",
  stopped: "It was stopped before it finished.",
  aborted: "It was stopped before it finished.",
  cancelled: "It was cancelled before it finished.",
};

/** What stopped the last agent, by the code its runtime reports. */
const CAUSES: Readonly<Record<string, string>> = {
  "credential-refused": "A key or sign-in it used was refused.",
  "request-rejected": "A service it called refused the request.",
  "upstream-unavailable": "A service it needs was not available.",
  transport: "The connection to it was lost.",
  "provider-contract": "The service running it sent an answer we could not read.",
  "retained-unobservable":
    "We lost sight of the work and could not tell how it ended.",
  "nested-recovery":
    "Work that was interrupted could not be picked up again.",
  platform: "Something went wrong on our side.",
  "work-failed": "The agent's own work failed.",
  "budget-exhausted": "It used up its budget.",
  "deadline-exceeded": "It ran out of time.",
  aborted: "It was stopped.",
};

/**
 * Whole messages that name our machinery and not what happened to the person's
 * work. Each pattern takes the message to its end, so no code is left behind.
 */
const MESSAGES: readonly (readonly [RegExp, string])[] = [
  [
    /^worker lease expired\b.*$/is,
    "Our server stopped partway through. The run was not repeated, so nothing was done twice.",
  ],
  [/^decision timed out\b.*$/is, "Nobody answered its question in time."],
  [/^(run cancelled|cancelled by the owner)$/i, "It was cancelled."],
  [
    /^CYCLE_BUDGET_EXCEEDED\b.*$/s,
    "It went around the same steps too many times and was stopped.",
  ],
  [
    /^notify: HTTP (\d{3})\b.*$/s,
    "The address it posts to refused the message (HTTP $1).",
  ],
  // These two print the address, and part of it can be the secret that opens it.
  [
    /^notify: url resolves to a disallowed address\b.*$/s,
    "The address it posts to is not a public https address, so nothing was sent.",
  ],
  [
    /^notify: signing key \S+ signs for\b.*$/s,
    "Its signing key belongs to another address, so nothing was sent.",
  ],
  // It goes on to list every model the key allows.
  [
    /^Model "([^"\n]+)" is not in this key's allow-list\b.*$/s,
    "The key it runs on does not allow the model $1. Choose another model.",
  ],
];

/**
 * The layers a runtime wraps around a reason: "action 2 (notify):",
 * "agent.run:", "agent never executed:", "… did not complete successfully:",
 * "claude-code execution failed:". Any other prefix may be the reason itself,
 * such as "Error: 401", so it stays.
 */
const WRAPPER =
  /^(?:action \d+(?: \([\w.-]+\))?:\s+|[a-z][\w-]*\.[\w.-]+:\s+|agent never executed:\s+|[^:\n]{0,80}?did not complete successfully:\s+|[\w.-]+ execution failed:\s+)/i;

/** A script can fail with pages of output. This much of it says what happened. */
const LONGEST_REASON = 280;

/** A code a runtime ends work with, in words. Null for any other text, which speaks for itself. */
export function sayEnding(text: string): string | null {
  const code = /^([a-z][a-z-]*)(?: \(([a-z][a-z-]*)\))?$/.exec(text);
  if (!code) return null;
  const ending = ENDINGS[code[1]!];
  if (!ending) return CAUSES[code[1]!] ?? null;
  const cause = code[2] && CAUSES[code[2]];
  return cause ? `${ending} ${cause}` : ending;
}

/** Why a run failed, in a sentence a person can act on. The full text stays on the run. */
export function explainWorkflowError(error: string): string {
  let text = error.trim();
  for (;;) {
    const inner = text.replace(WRAPPER, "");
    if (inner === text || inner.length === 0) break;
    text = inner;
  }
  const ending = sayEnding(text);
  if (ending) return ending;
  for (const [pattern, words] of MESSAGES)
    if (pattern.test(text)) return text.replace(pattern, words);
  if (!text) return "It failed without saying why.";
  if (text.length > LONGEST_REASON)
    text = `${text.slice(0, LONGEST_REASON).replace(/\s+\S*$/, "")}…`;
  const sentence = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?…]$/.test(sentence) ? sentence : `${sentence}.`;
}
