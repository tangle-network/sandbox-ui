"use client";

import * as React from "react";
import { ArrowRight, Check, ChevronDown, Clock3, File as FileIcon, GitFork, Paperclip, Plus } from "lucide-react";
import { TangleKnot } from "@tangle-network/brand";
import { usePhone } from "@tangle-network/ui/hooks";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  Popover, PopoverContent, PopoverTrigger, Sheet, SheetContent, SheetTitle, SheetTrigger,
} from "@tangle-network/ui/primitives";
import { focusRing } from "@tangle-network/ui/utils";
import { cn } from "../lib/utils";
import { HarnessLogo } from "./harness-logo";

/** What the last work on a plan showed. Times are ISO 8601. No provider says how much of a plan is used, so there is no share here. */
export type ContinueRowState =
  | { is: "answered"; at: string }
  | { is: "untried" }
  | { is: "limit"; at?: string; until?: string }
  | { is: "stopped"; at?: string };

/** One plan, key or balance of the person's own that the conversation can go on with. */
export interface ContinueRow {
  id: string;
  /** Catalog id of the logo, such as `codex`. */
  mark: string;
  name: string;
  /** Who receives the conversation. The button names it before anything is sent. */
  company: string;
  pays: "plan" | "key" | "balance";
  state: ContinueRowState;
  /** What the balance holds, in US dollars. Leave it out, or null, when it is not known. */
  usd?: number | null;
  /** Shows "Only this question" with the row. */
  once?: boolean;
  /** Shows "Also later messages" with the row. Not together with `once`. */
  stays?: boolean;
  /** Never one of the small buttons beside the main one, which have room for the name only. Set it where the name alone doesn't say who receives the conversation. */
  listOnly?: boolean;
  /** Files in the computer that stay behind with this row. Names only. Leave it out when none do. */
  leaves?: readonly string[];
}

export interface ContinueControl {
  /** The best first. They are shown in this order. */
  rows: readonly ContinueRow[];
  /** What answered last and can't go on. */
  stopped?: { mark: string; name: string; because: "limit" | "failed"; until?: string };
  /** Files the next one can't open. The person adds them again or goes on without them. */
  files?: readonly string[];
  /** What goes to the company of whichever row is pressed, as short labels such as "4 messages". */
  along?: readonly string[];
  /** The `id` of the row that was pressed, until its first word arrives. */
  busy?: string;
  /** Set `busy` in the same turn, so that a second press does nothing. */
  onContinue: (id: string) => void;
  onConnect?: () => void;
  /** Opens the connection of a plan at its limit, from its row in the list. Without it such a row only tells its state. */
  onOpen?: (id: string) => void;
  onAddFiles?: () => void;
  onWithoutFiles?: () => void;
}

export interface ContinueWithProps {
  /** Null while there is nothing to continue. Children stay mounted either way. */
  control: ContinueControl | null;
  /** The message box. Without one, only the control is drawn, as in a card. */
  children?: React.ReactNode;
  className?: string;
}

export interface ContinueMenuProps {
  verb: "continue" | "fork";
  rows: readonly ContinueRow[];
  onPick: (id: string) => void;
  onConnect?: () => void;
  disabled?: boolean;
  className?: string;
}

export interface ContinueCount { whole: number; changed: number; leftOut: number; reason?: string }

export interface ContinuedLineProps {
  from: { mark: string; name: string };
  to: { mark: string; name: string };
  counts: {
    messages: ContinueCount; toolCalls: ContinueCount; toolResults: ContinueCount;
    reasoning: ContinueCount; images: ContinueCount; attachments: ContinueCount;
  };
  /** Files in the computer. Null when it isn't known whether it is the same computer. */
  files: "stayed" | "left" | null;
  className?: string;
}

const payNames = { plan: "Plan", key: "Key", balance: "Balance" } as const;
/** What a press pays for, where that has to be said. */
const paysFor = (row: ContinueRow) => row.once ? "Only this question" : row.stays ? "Also later messages" : undefined;
/** Nothing goes on by itself with a row that is used up or stopped. */
const usable = (row: ContinueRow) => row.state.is !== "limit" && row.state.is !== "stopped";
const dollars = (usd: number) =>
  usd.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(usd) ? 0 : 2, maximumFractionDigits: 2 });
const never = () => () => {};
/** A layout effect, without React 18's warning on a server. */
const useBeforePaint = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

/** A time of today, a weekday within a week, else a date, on the reader's own clock. */
function moment(iso: string | undefined) {
  const date = new Date(iso ?? "");
  if (!Number.isFinite(date.valueOf())) return undefined;
  const midnight = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate()).valueOf();
  const days = Math.round((midnight(date) - midnight(new Date())) / 86_400_000);
  const time: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };
  const shape = days === 0 ? time : Math.abs(days) < 7 ? { weekday: "short" as const, ...time } : { day: "numeric" as const, month: "short" as const };
  return { today: days === 0, text: new Intl.DateTimeFormat(undefined, shape).format(date) };
}

/** The server doesn't know the reader's clock, so a time appears once the browser draws it. */
function useMoment(iso: string | undefined) {
  const inBrowser = React.useSyncExternalStore(never, () => true, () => false);
  return inBrowser ? moment(iso) : undefined;
}

/** Every logo stands on the same light plate, so a dark one is seen in both themes. */
function Plate({ mark }: { mark: string }) {
  return <span className="ctw-plate" aria-hidden><HarnessLogo type={mark} size={24} /></span>;
}

/** `bare` stands where nothing else says that the balance pays. */
function RowState({ row, bare }: { row: ContinueRow; bare?: boolean }) {
  const { state } = row;
  const at = useMoment(state.is === "answered" ? state.at : state.is === "limit" ? state.until : undefined);
  if (row.pays === "balance" && usable(row)) {
    return <span className="ctw-state" data-is="money">
      <TangleKnot size={17} label="" />{row.usd != null ? <><span className="sr-only">Balance</span>{" "}<b>{dollars(row.usd)}</b></> : bare && "Balance"}
    </span>;
  }
  if (state.is === "answered") {
    return <span className="ctw-state" data-is="answered">
      <Check aria-hidden /><span className="sr-only">Answered</span>{" "}{at && <time dateTime={state.at}>{at.text}</time>}
    </span>;
  }
  if (state.is === "untried") return <span className="ctw-state">Not used yet</span>;
  if (state.is === "stopped") return <span className="ctw-state" data-is="limit">Stopped</span>;
  return <span className="ctw-state" data-is="limit">
    <Clock3 aria-hidden />{at ? <><span className="sr-only">At its limit, back</span>{" "}<time dateTime={state.until}>{at.text}</time></> : "At its limit"}
  </span>;
}

/** What a press would leave behind, or nothing for a row that can't be pressed. A long name is cut, the words after it are not. */
const left = (row?: ContinueRow) => row && row.state.is !== "limit" && row.leaves?.length ? row.leaves : undefined;
const leftWords = (files: readonly string[]) => files.length === 1 ? [files[0], "stays behind"] : [`${files.length} files`, "stay behind"];
const sameLeft = (one: ContinueRow, other?: ContinueRow) => [...left(one) ?? []].sort().join("\n") === [...left(other) ?? []].sort().join("\n");

function Leaves({ files }: { files: readonly string[] }) {
  const [what, stay] = leftWords(files);
  return <><FileIcon aria-hidden /><bdi>{what}</bdi>{" "}<span>{stay}</span></>;
}

/** What stays behind is said once, under the button. A row says it only where that differs. */
function RowLeaves({ row, main }: { row: ContinueRow; main?: ContinueRow }) {
  const files = left(row);
  if (row.state.is === "limit" || (main && sameLeft(row, main)) || (!files && !left(main))) return null;
  return <small className="ctw-leaves">{files ? <Leaves files={files} /> : <><FileIcon aria-hidden /><span>No file stays behind</span></>}</small>;
}

/** What a press sends, or nothing while there is nothing to press. */
const goesAlong = ({ rows, files, along }: ContinueControl) =>
  along?.length && !files?.length && rows.some(row => row.state.is !== "limit") ? along : undefined;

function Along({ id, labels }: { id: string; labels: readonly string[] }) {
  return <p id={id} className="ctw-along">Goes along: {labels.map((label, index) => <React.Fragment key={index}>
    <span><bdi>{label}</bdi>{index < labels.length - 1 && " ·"}</span>{" "}
  </React.Fragment>)}</p>;
}

interface PlanListProps {
  trigger: React.ReactElement;
  /** The name of the list, which is also its heading when `icon` is given. */
  label: string;
  icon?: React.ReactNode;
  rows: readonly ContinueRow[];
  onPick: (id: string) => void;
  onConnect?: () => void;
  onOpen?: (id: string) => void;
  /** What a press sends. A sheet covers the lines under the button, so it says them again. */
  along?: readonly string[];
  /** The row on the button. */
  main?: ContinueRow;
  /** The lines under the button. They stay in view beside a menu, and describe it. */
  about?: string;
  /** Over the message box the list opens upwards, so the draft stays in view. */
  side?: "top" | "bottom";
  /** Where the keyboard goes after a choice, when the trigger leaves with it. */
  after?: React.RefObject<HTMLElement | null>;
}

/** The rows of a plan list: a menu beside the button, or a sheet from the bottom on a phone. */
function PlanList({ trigger, label, icon, rows, onPick, onConnect, onOpen, along, main, about, side, after }: PlanListProps) {
  const phone = usePhone();
  const alongId = React.useId();
  const behind = left(main);
  const behindId = React.useId();
  const [open, setOpen] = React.useState(false);
  const picked = React.useRef(false);
  const pick = (id: string) => { picked.current = true; onPick(id); };
  const used = (row: ContinueRow) => row.state.is === "limit";
  /** A row that is used up opens its connection, where there is a way to, and never continues. */
  const act = (row: ContinueRow) => used(row) ? onOpen && (() => onOpen(row.id)) : () => pick(row.id);
  const face = (row: ContinueRow) => <>
    <Plate mark={row.mark} />
    <span className="ctw-who"><b>{row.name}</b>{" "}<small>{row.company} · {payNames[row.pays]}</small>{paysFor(row) && <>{" "}<small className="ctw-for">{paysFor(row)}</small></>}</span>{" "}
    {used(row) && onOpen ? <span className="ctw-used"><RowState row={row} />{" "}<span>Open<span className="sr-only"> connection</span></span></span> : <RowState row={row} />}{" "}
    <RowLeaves row={row} main={main} />
  </>;
  const connect = <><span className="ctw-plus" aria-hidden><Plus /></span>Connect a plan</>;
  const onCloseAutoFocus = (event: Event) => {
    const target = picked.current ? after?.current : undefined;
    picked.current = false;
    if (!target) return;
    event.preventDefault();
    target.focus({ preventScroll: true });
  };
  if (phone) {
    const close = (then: () => void) => () => { setOpen(false); then(); };
    return <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent side="bottom" hideCloseButton aria-describedby={[along && alongId, behind && behindId].filter(Boolean).join(" ") || undefined} className="ctw-sheet" onCloseAutoFocus={onCloseAutoFocus}>
        <SheetTitle className={icon ? "ctw-head" : "sr-only"}>{icon}{label}</SheetTitle>
        {along && <Along id={alongId} labels={along} />}
        {behind && <p id={behindId} className="ctw-leaves"><Leaves files={behind} /></p>}
        <ul>
          {rows.map(row => <li key={row.id}>
            <button type="button" className={cn("ctw-row", focusRing)} data-used={used(row) || undefined} aria-disabled={!act(row) || undefined}
              onClick={act(row) && close(act(row)!)}>{face(row)}</button>
          </li>)}
          {onConnect && <li><button type="button" className={cn("ctw-row ctw-connect", focusRing)} onClick={close(onConnect)}>{connect}</button></li>}
        </ul>
      </SheetContent>
    </Sheet>;
  }
  return <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
    <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
    <DropdownMenuContent loop aria-label={label} aria-describedby={about} side={side} align={icon ? "start" : "end"} sideOffset={8} collisionPadding={12} className="ctw-menu" onCloseAutoFocus={onCloseAutoFocus}>
      {icon && <div className="ctw-head" aria-hidden>{icon}{label}</div>}
      {/* The keyboard still reaches a row that is used up, to read when it is back. */}
      {rows.map(row => <DropdownMenuItem key={row.id} className="ctw-row" textValue={row.name} data-used={used(row) || undefined} aria-disabled={!act(row) || undefined}
        onSelect={event => { const go = act(row); if (go) go(); else event.preventDefault(); }}>{face(row)}</DropdownMenuItem>)}
      {onConnect && <DropdownMenuItem className="ctw-row ctw-connect" onSelect={onConnect}>{connect}</DropdownMenuItem>}
    </DropdownMenuContent>
  </DropdownMenu>;
}

/** The width of the bar, 0 until the browser has measured it. */
function useWidth(bar: React.RefObject<HTMLElement | null>) {
  const [width, setWidth] = React.useState(0);
  useBeforePaint(() => {
    const node = bar.current;
    if (!node) return;
    const measure = () => setWidth(node.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [bar]);
  return width;
}

function ContinueBar({ control }: { control: ContinueControl }) {
  const { rows, stopped, files, busy, onContinue, onConnect, onOpen, onAddFiles, onWithoutFiles } = control;
  const bar = React.useRef<HTMLElement>(null);
  const width = useWidth(bar);
  const mainButton = React.useRef<HTMLButtonElement>(null);
  const back = useMoment(stopped?.because === "limit" ? stopped.until : undefined);
  const main = rows.find(row => row.id === busy) ?? rows.find(usable);
  const missing = !busy && files?.length ? files : undefined;
  const behind = missing ? undefined : left(main);
  const behindId = React.useId();
  const goes = goesAlong(control);
  const goesId = React.useId();
  const about = [goes && goesId, behind && behindId].filter(Boolean).join(" ") || undefined;
  // The next plans stand beside the button where there is room: none on a phone or in a narrow column, and one fewer
  // for as long as the button's own words don't fit. A balance is pressed only where its amount is shown, and a plan
  // with more to say, or that leaves other files behind than the button, only where the list says so.
  const wide = width >= 600;
  const shape = `${width} ${main?.id} ${stopped?.name} ${back?.text}`;
  const [fewer, setFewer] = React.useState({ shape: "", by: 0 });
  const by = fewer.shape === shape ? fewer.by : 0;
  const tiles = busy || missing || !wide ? [] : rows
    .filter(row => row !== main && usable(row) && row.pays !== "balance" && !paysFor(row) && !row.listOnly && sameLeft(row, main)).slice(0, 2 - by);
  useBeforePaint(() => {
    const words = mainButton.current?.querySelector("b");
    if (tiles.length && words && words.scrollWidth > words.clientWidth) setFewer({ shape, by: 3 - tiles.length });
  });
  const rest = rows.filter(row => row !== main && !tiles.includes(row));
  const press = cn("ctw-press", focusRing);

  let first: React.ReactNode = null;
  if (missing && !onAddFiles) {
    first = <div className="ctw-main ctw-still">
      <span className="ctw-plate" aria-hidden><FileIcon /></span>
      <span className="ctw-who"><b>{missing.length === 1 ? missing[0] : `${missing.length} files`}</b>{" "}<small>Can’t go along yet</small></span>
    </div>;
  } else if (missing) {
    first = <button ref={mainButton} type="button" className={cn("ctw-main", press)} onClick={onAddFiles}>
      {main ? <Plate mark={main.mark} /> : <span className="ctw-plate" aria-hidden><FileIcon /></span>}
      <span className="ctw-who">
        <b>Add {missing.length === 1 ? missing[0] : `${missing.length} files`} again</b>{" "}
        {main && <small><span>{main.name} · {main.company}</span></small>}
      </span>
      <Paperclip className="ctw-go" aria-hidden />
    </button>;
  } else if (main) {
    // The same button goes on while it waits, so the keyboard keeps its place.
    first = <button ref={mainButton} type="button" className={cn("ctw-main", press)} aria-disabled={busy ? true : undefined} aria-describedby={about}
      onClick={busy ? undefined : () => onContinue(main.id)}>
      <Plate mark={main.mark} />
      <span className="ctw-who">
        <b>{busy ? "Continuing" : "Continue"} with {main.name}</b>{" "}
        <small><span>{main.company}{main.pays === "balance" ? "" : ` · ${payNames[main.pays]}`}</span>{" "}<RowState row={main} bare />{paysFor(main) && <>{" "}<span className="ctw-for">{paysFor(main)}</span></>}</small>
      </span>
      {busy ? <span className="ctw-dots" aria-hidden><i /><i /><i /></span> : <ArrowRight className="ctw-go" aria-hidden />}
    </button>;
  } else if (onConnect) {
    first = <button ref={mainButton} type="button" className={cn("ctw-main", press)} onClick={onConnect}>
      <span className="ctw-plate" aria-hidden><Plus /></span>
      <span className="ctw-who"><b>Connect a plan</b></span>
    </button>;
  }

  return <section className="ctw-bar" ref={bar} data-wide={wide || undefined} aria-label="Continue" aria-busy={busy ? true : undefined}>
    {stopped && <div className="ctw-stopped">
      <span aria-hidden><HarnessLogo type={stopped.mark} size={24} /></span>
      <p>
        <span>{stopped.name} <em>{stopped.because === "limit" ? "at its limit" : "stopped"}</em></span>
        {back && <time dateTime={stopped.until}>Back {back.today && "at "}{back.text}</time>}
      </p>
    </div>}
    <div className="ctw-picks">
      {first}
      {tiles.map(row => <button key={row.id} type="button" className={cn("ctw-next", press)} aria-label={`Continue with ${row.name}, ${row.company}, ${payNames[row.pays]}`} aria-describedby={about}
        onClick={() => onContinue(row.id)}><Plate mark={row.mark} /><span>{row.name}{row.pays === "key" && <small> · Key</small>}</span></button>)}
      {missing && onWithoutFiles && <button type="button" className={cn("ctw-next ctw-without", press)} onClick={onWithoutFiles}>
        Without {missing.length === 1 ? "it" : "them"}
      </button>}
      {!busy && !missing && (rest.length > 0 || (main && onConnect)) && <PlanList label="More ways to continue" rows={rest} onPick={onContinue}
        onConnect={onConnect} onOpen={onOpen} along={goes} main={main} about={about} side="top" after={mainButton}
        trigger={<button type="button" className={cn("ctw-more", press)} aria-label="More ways to continue"><ChevronDown aria-hidden /></button>} />}
    </div>
    {goes && <Along id={goesId} labels={goes} />}
    {behind && <p id={behindId} className="ctw-leaves"><Leaves files={behind} /></p>}
  </section>;
}

function spoken(control: ContinueControl) {
  const { rows, stopped, files, busy } = control;
  const main = rows.find(row => row.id === busy) ?? rows.find(usable);
  if (busy && main) return `Continuing with ${main.name}`;
  const why = stopped && `${stopped.name} ${stopped.because === "limit" ? "at its limit" : "stopped"}.`;
  const next = files?.length ? `${files.join(", ")} can’t go along.` : main
    && `Continue with ${main.name}, ${main.company}, ${payNames[main.pays]}${main.once && main.usd != null ? ` ${dollars(main.usd)}` : ""}?${paysFor(main) ? ` ${paysFor(main)}.` : ""}`;
  const goes = goesAlong(control);
  const behind = files?.length ? undefined : left(main);
  return [why, next, goes && `Goes along: ${goes.join(", ")}.`, behind && `${leftWords(behind).join(" ")}.`].filter(Boolean).join(" ");
}

/**
 * When a plan is used up or stops, the same conversation goes on with another one. The control stands on the message box
 * in one outline, names the company that receives the conversation, and does nothing until it is pressed.
 */
export function ContinueWith({ control, children, className }: ContinueWithProps) {
  const root = React.useRef<HTMLDivElement>(null);
  const keyboard = React.useRef(false);
  const open = control !== null;
  const busy = control?.busy;
  // A press can take its button away, and the answer takes the whole control. A keyboard that was there goes on
  // in the button that waits, then in the message box, not at the top of the page.
  useBeforePaint(() => {
    if (!keyboard.current || (document.activeElement && document.activeElement !== document.body)) return;
    const next = open ? ".ctw-main" : ".ctw-box :is(textarea, [contenteditable]:not([contenteditable=false]))";
    root.current?.querySelector<HTMLElement>(next)?.focus({ preventScroll: true });
  }, [open, busy]);
  return <div ref={root} className={cn("ctw", className)} data-open={open || undefined} data-alone={children == null || undefined}
    onBlur={() => { keyboard.current = false; }}
    onFocus={event => { keyboard.current = Boolean(event.target.closest(".ctw-bar")) && event.target.matches(":focus-visible"); }}>
    <span className="sr-only" role="status">{control && spoken(control)}</span>
    {control && <ContinueBar control={control} />}
    {children != null && <div className="ctw-box">{children}</div>}
  </div>;
}

/** Fork a conversation, or continue it, from one message: a button that opens the plans to go on with. */
export function ContinueMenu({ verb, rows, onPick, onConnect, disabled, className }: ContinueMenuProps) {
  const fork = verb === "fork";
  const Icon = fork ? GitFork : ArrowRight;
  return <PlanList label={fork ? "Fork with" : "Continue with"} icon={<Icon aria-hidden />} rows={rows} onPick={onPick} onConnect={onConnect}
    trigger={<button type="button" disabled={disabled} className={cn("ctw-verb ctw-press", focusRing, className)}>
      <Icon aria-hidden />{fork ? "Fork" : "Continue"}
    </button>} />;
}

const many = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;

/** The place in a conversation where another plan took over, with what came along. */
export function ContinuedLine({ from, to, counts, files, className }: ContinuedLineProps) {
  const without = ([["messages", "message"], ["toolCalls", "step"], ["images", "image"], ["attachments", "file"]] as const)
    .filter(([kind]) => counts[kind].leftOut > 0).map(([kind, one]) => many(counts[kind].leftOut, one));
  const kept = (count: ContinueCount) => count.whole + count.changed;
  const lines = ([
    ["Messages", counts.messages], ["Steps", counts.toolCalls], ["Results", counts.toolResults],
    ["Thinking", counts.reasoning], ["Images", counts.images], ["Attached files", counts.attachments],
  ] as const).filter(([, count]) => kept(count) + count.leftOut > 0);
  return <div className={cn("ctw-line", className)}>
    <span className="ctw-sides">
      <span className="sr-only">Continued with {to.name}, before that {from.name}</span>
      <span aria-hidden><HarnessLogo type={from.mark} size={20} /></span>
      <ArrowRight aria-hidden />
      <span aria-hidden><HarnessLogo type={to.mark} size={20} /></span>
    </span>
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className={cn("ctw-chip ctw-press", focusRing)}>
          <span>{without.length ? `Without ${without.join(", ")}` : many(kept(counts.messages), "message")}</span><ChevronDown aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" collisionPadding={12} aria-label="What came along" className="ctw-receipt">
        <dl>
          {lines.map(([name, count]) => <div key={name}>
            <dt>{name}</dt>
            <dd data-short={count.leftOut > 0 || undefined}>{kept(count)} of {kept(count) + count.leftOut}</dd>
            {count.changed > 0 && <dd className="ctw-why">{count.changed} shortened or changed</dd>}
            {count.reason && count.leftOut > 0 && <dd className="ctw-why">{count.reason}</dd>}
          </div>)}
          {files && <div><dt>Files</dt><dd data-short={files === "left" || undefined}>{files === "stayed" ? "Same computer" : "Not here"}</dd></div>}
        </dl>
      </PopoverContent>
    </Popover>
  </div>;
}
