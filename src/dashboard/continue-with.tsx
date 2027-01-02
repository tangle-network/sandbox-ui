"use client";

import * as React from "react";
import { ArrowRight, ChevronDown, File as FileIcon, GitFork, Plus } from "lucide-react";
import { usePhone } from "@tangle-network/ui/hooks";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  Popover, PopoverContent, PopoverTrigger, Sheet, SheetContent, SheetTitle, SheetTrigger,
} from "@tangle-network/ui/primitives";
import { focusRing } from "@tangle-network/ui/utils";
import { SharedProductMark } from "../lib/shared-product-mark";
import { cn } from "../lib/utils";
import { HarnessLogo } from "./harness-logo";

/** One plan, key or balance of the person's own that the conversation can go on with. */
export interface ContinueRow {
  id: string;
  /** Catalog id of the logo, such as `codex`. */
  mark: string;
  /** The short name people know, such as "Kimi". */
  name: string;
  /** The person's own name for it. Only where two rows would read the same. */
  detail?: string;
  pays: "plan" | "key" | "balance";
  /** What the balance holds, in US dollars. Leave it out, or null, when it is not known. */
  usd?: number | null;
  /** Files in the computer that stay behind with this row. Names only. Leave it out when none do. */
  leaves?: readonly string[];
}

export interface ContinueControl {
  /** What can go on, the best first: it stands on the button. What is used up is not among them. */
  rows: readonly ContinueRow[];
  /** What answered last and can't go on. */
  stopped?: { mark: string; name: string; because: "limit" | "failed" };
  /** Files the next one can't open. The person adds them again or goes on without them. */
  files?: readonly string[];
  /** The `id` of the row that was pressed, until its first word arrives. */
  busy?: string;
  /** Set `busy` in the same turn, so that a second press does nothing. */
  onContinue: (id: string) => void;
  onConnect?: () => void;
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

const dollars = (usd: number) =>
  usd.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(usd) ? 0 : 2, maximumFractionDigits: 2 });
/** Who pays, said only where it isn't the plan that is named. */
const paidBy = (row: ContinueRow) => row.pays === "key" ? "Key" : row.pays === "balance" ? row.usd != null ? dollars(row.usd) : "Balance" : undefined;
const why = (stopped: NonNullable<ContinueControl["stopped"]>) => `${stopped.name} ${stopped.because === "limit" ? "is at its limit" : "stopped"}`;
const staying = (files: readonly string[]) => files.length === 1 ? [files[0], "stays here"] : [`${files.length} files`, "stay here"];
/** A layout effect, without React 18's warning on a server. */
const useBeforePaint = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

/** A row names who answers, not a tool: Gemini has its star here, and Kimi its globe without the dark tile. */
const Mark = ({ mark }: { mark: string }) => <span className="ctw-mark" aria-hidden>
  {mark === "gemini" && SharedProductMark ? <SharedProductMark name="gemini" size={18} decorative /> : <HarnessLogo type={mark === "kimi-code" ? "kimi" : mark} size={18} />}
</span>;
const Words = ({ row }: { row: ContinueRow }) => <>{row.name}{row.detail && <small> · {row.detail}</small>}</>;

interface PlanListProps {
  trigger: React.ReactElement;
  /** The name of the list, which is also its heading when `icon` is given. */
  label: string;
  icon?: React.ReactNode;
  rows: readonly ContinueRow[];
  onPick: (id: string) => void;
  onConnect?: () => void;
  /** Over the message box the list opens upwards, so the draft stays in view. */
  side?: "top" | "bottom";
  /** Where the keyboard goes after a choice, when the trigger leaves with it. */
  after?: React.RefObject<HTMLElement | null>;
}

/** One line per choice: a menu beside the button, or a sheet from the bottom on a phone. */
function PlanList({ trigger, label, icon, rows, onPick, onConnect, side, after }: PlanListProps) {
  const phone = usePhone();
  const [open, setOpen] = React.useState(false);
  const picked = React.useRef(false);
  const pick = (id: string) => { picked.current = true; onPick(id); };
  const face = (row: ContinueRow) => <>
    <Mark mark={row.mark} />
    <span><Words row={row} /></span>
    {paidBy(row) && <em>{paidBy(row)}</em>}
  </>;
  const connect = <><span className="ctw-mark" aria-hidden><Plus /></span>Connect a plan</>;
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
      <SheetContent side="bottom" hideCloseButton aria-describedby={undefined} className="ctw-sheet" onCloseAutoFocus={onCloseAutoFocus}>
        <SheetTitle className={icon ? "ctw-head" : "sr-only"}>{icon}{label}</SheetTitle>
        <ul>
          {rows.map(row => <li key={row.id}><button type="button" className={cn("ctw-row", focusRing)} onClick={close(() => pick(row.id))}>{face(row)}</button></li>)}
          {onConnect && <li><button type="button" className={cn("ctw-row ctw-connect", focusRing)} onClick={close(onConnect)}>{connect}</button></li>}
        </ul>
      </SheetContent>
    </Sheet>;
  }
  return <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
    <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
    <DropdownMenuContent loop aria-label={label} side={side} align={icon ? "start" : "end"} sideOffset={8} collisionPadding={12} className="ctw-menu" onCloseAutoFocus={onCloseAutoFocus}>
      {icon && <div className="ctw-head" aria-hidden>{icon}{label}</div>}
      {rows.map(row => <DropdownMenuItem key={row.id} className="ctw-row" textValue={row.name} onSelect={() => pick(row.id)}>{face(row)}</DropdownMenuItem>)}
      {onConnect && <DropdownMenuItem className="ctw-row ctw-connect" onSelect={onConnect}>{connect}</DropdownMenuItem>}
    </DropdownMenuContent>
  </DropdownMenu>;
}

function ContinueBar({ control }: { control: ContinueControl }) {
  const { rows, stopped, files, busy, onContinue, onConnect, onAddFiles, onWithoutFiles } = control;
  const mainButton = React.useRef<HTMLButtonElement>(null);
  const main = rows.find(row => row.id === busy) ?? rows[0];
  const missing = !busy && files?.length ? files : undefined;
  const behind = !missing && main?.leaves?.length ? staying(main.leaves) : undefined;
  const behindId = React.useId();
  const them = missing?.length === 1 ? "it" : "them";
  const more = Boolean(!busy && !missing && main && (rows.length > 1 || onConnect));

  return <section className="ctw-bar" aria-label="Continue" aria-busy={busy ? true : undefined}>
    {missing ? <p className="ctw-why"><span className="ctw-mark" aria-hidden><FileIcon /></span><span>{missing.length === 1 ? missing[0] : `${missing.length} files`} can’t go along</span></p>
      : stopped && <p className="ctw-why" data-stopped><Mark mark={stopped.mark} /><span>{why(stopped)}</span></p>}
    <div className="ctw-do" data-split={more || undefined}>
      {missing ? <>
        {onAddFiles && <button ref={mainButton} type="button" className={cn("ctw-main ctw-press", focusRing)} onClick={onAddFiles}><b>Add {them} again</b></button>}
        {onWithoutFiles && <button type="button" className={cn("ctw-without ctw-press", focusRing)} onClick={onWithoutFiles}>Without {them}</button>}
      </> : main
        // The same button goes on while it waits, so the keyboard keeps its place.
        ? <button ref={mainButton} type="button" className={cn("ctw-main ctw-press", focusRing)} aria-disabled={busy ? true : undefined} aria-describedby={behind && behindId}
            onClick={busy ? undefined : () => onContinue(main.id)}>
            <Mark mark={main.mark} />
            <span><b>{busy ? "Continuing" : "Continue"} with {main.name}</b>{main.detail && <small> · {main.detail}</small>}{paidBy(main) && <small> · {paidBy(main)}</small>}</span>
          </button>
        : onConnect && <button ref={mainButton} type="button" className={cn("ctw-main ctw-press", focusRing)} onClick={onConnect}><b>Connect a plan</b></button>}
      {more && <PlanList label="More ways to continue" rows={rows.filter(row => row !== main)} onPick={onContinue} onConnect={onConnect} side="top" after={mainButton}
        trigger={<button type="button" className={cn("ctw-more ctw-press", focusRing)} aria-label="More ways to continue"><ChevronDown aria-hidden /></button>} />}
    </div>
    {behind && <p id={behindId} className="ctw-behind"><bdi>{behind[0]}</bdi> <span>{behind[1]}</span></p>}
  </section>;
}

function spoken({ rows, stopped, files, busy }: ContinueControl) {
  const main = rows.find(row => row.id === busy) ?? rows[0];
  if (busy && main) return `Continuing with ${main.name}`;
  const next = files?.length ? `${files.join(", ")} can’t go along.`
    : main && `Continue with ${[main.name, main.detail, paidBy(main)].filter(Boolean).join(", ")}?${main.leaves?.length ? ` ${staying(main.leaves).join(" ")}.` : ""}`;
  return [stopped && `${why(stopped)}.`, next].filter(Boolean).join(" ");
}

/**
 * When a plan is used up or stops, the same conversation goes on with another one. One quiet row stands on the message
 * box, in one outline with it. It says what stopped, offers the next one, and does nothing until it is pressed.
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
    // A key on the control is the keyboard, also where the browser shows no ring for a focus that a script set.
    onKeyDown={event => { if ((event.target as Element).closest(".ctw-bar")) keyboard.current = true; }}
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
            {count.changed > 0 && <dd className="ctw-reason">{count.changed} shortened or changed</dd>}
            {count.reason && count.leftOut > 0 && <dd className="ctw-reason">{count.reason}</dd>}
          </div>)}
          {files && <div><dt>Files</dt><dd data-short={files === "left" || undefined}>{files === "stayed" ? "Same computer" : "Not here"}</dd></div>}
        </dl>
      </PopoverContent>
    </Popover>
  </div>;
}
