import { Button, Input, SegmentedControl } from "@tangle-network/ui/primitives"
import { timeAgo } from "@tangle-network/ui/utils"
import { LoaderCircle, LockKeyhole } from "lucide-react"
import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import {
  allowHosts,
  blockHost,
  DEVELOPER_HOSTS,
  describeNetworkPolicy,
  type NetworkCheck,
  type NetworkPolicy,
  type NetworkRow,
  reachesHost,
  reachesTangle,
  readHosts,
  sameNetworkPolicy,
  withMode,
} from "./network-rules"

const MODES = [
  { value: "open", label: "Open" },
  { value: "strict", label: "Strict" },
  { value: "blocked", label: "Blocked" },
] as const

export interface NetworkWallProps {
  /** What stands behind the wall, such as the sandbox's name. */
  label: string
  /** Whether a policy lets a host through. Pass the check your proxy enforces. */
  covers: NetworkCheck
  /** The rules in force. */
  saved: NetworkPolicy
  /** The rules being drawn. Any difference from `saved` is marked as not in force yet. */
  draft: NetworkPolicy
  rows: readonly NetworkRow[]
  /** Requests to Tangle's own hosts, the row every mode but blocked always reaches. */
  tangleRequests: number
  onDraftChange: (next: NetworkPolicy) => void
  onApply: () => void
  onDiscard: () => void
  applying?: boolean
  /** Why the last apply did not take, in a sentence. The draft stays, so Apply tries it again. */
  error?: string | null
  /** When a change takes effect: at once, or the next time the sandbox restarts. */
  applies: "now" | "restart"
  /** What the traffic record is missing, or that the last change is waiting. */
  note?: ReactNode
}

const wireWidth = (requests: number) =>
  1.5 + Math.min(4.5, Math.log10(requests + 1) * 1.7)
const requests = (count: number) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? "request" : "requests"}`
/** The gate over the hosts `includeImplicitDomains` adds. Each one used has a row of its own as well. */
const DEVELOPER = "Developer hosts"
function nameHosts(hosts: readonly string[]): string {
  const named = hosts.filter((host) => host !== DEVELOPER)
  const some = named.length === 1 ? named[0] : `${named.length} hosts`
  if (named.length === hosts.length) return some
  return named.length
    ? `the developer hosts and ${some}`
    : "the developer hosts"
}

function traffic(row: NetworkRow, open: boolean): string {
  const counts = [
    row.allowed > 0 && requests(row.allowed),
    row.rejected > 0 && `${row.rejected.toLocaleString("en-US")} refused`,
  ].filter(Boolean)
  if (counts.length === 0) return "Not used yet"
  // An open gate over a host that was only ever refused is a rule newer than its traffic.
  const before = open && row.allowed === 0 ? " before" : ""
  const last = row.lastAt ? `, ${timeAgo(Date.parse(row.lastAt))}` : ""
  return `${counts.join(", ")}${before}${last}`
}

/** What applying the draft does, in one sentence. */
function changeOf(
  saved: NetworkPolicy,
  draft: NetworkPolicy,
  opens: string[],
  shuts: string[],
): string {
  const parts = [
    opens.length > 0 && `lets ${nameHosts(opens)} through`,
    shuts.length > 0 && `refuses ${nameHosts(shuts)}`,
  ].filter((part) => part !== false)
  const others =
    draft.mode === "strict" &&
    !draft.includeImplicitDomains &&
    (saved.mode === "open" || saved.includeImplicitDomains)
      ? "Only the hosts shown as open stay reachable."
      : draft.mode === "open"
        ? "Any public host becomes reachable."
        : ""
  const first = parts.join(" and ")
  return [
    first && `This ${first}.`,
    others || (first ? "" : "This changes the rule for new hosts."),
  ]
    .filter(Boolean)
    .join(" ")
}

/**
 * The sandbox on one side, the hosts it asked for on the other, and the wall
 * between them. Each host's gate in the wall opens and closes it.
 */
export function NetworkWall({
  label,
  covers,
  saved,
  draft,
  rows,
  tangleRequests,
  onDraftChange,
  onApply,
  onDiscard,
  applying = false,
  error,
  applies,
  note,
}: NetworkWallProps) {
  const [text, setText] = useState("")
  const [bad, setBad] = useState<string | null>(null)
  const map = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const wires = useRef<HTMLDivElement>(null)
  /** The part of the wires on screen, and the height they leave the sandbox at. */
  const [view, setView] = useState({ width: 120, top: 0, bottom: 0, from: 0 })
  const look = useCallback(() => {
    if (!map.current || !box.current || !wires.current) return
    const strip = wires.current.getBoundingClientRect()
    const seen = map.current.getBoundingClientRect()
    const sandbox = box.current.getBoundingClientRect()
    const top = Math.max(0, seen.top - strip.top)
    const bottom = Math.min(strip.height, seen.bottom - strip.top)
    setView({
      width: strip.width,
      top,
      bottom,
      // A phone has no room for the box; its wires come in from the edge.
      from: sandbox.height
        ? sandbox.top + sandbox.height / 2 - strip.top
        : (top + bottom) / 2,
    })
  }, [])
  useLayoutEffect(() => {
    if (!map.current || !wires.current) return
    const observer = new ResizeObserver(look)
    observer.observe(map.current)
    observer.observe(wires.current)
    return () => observer.disconnect()
  }, [look])

  const lines = [
    ...rows.map((row) => ({
      host: row.host,
      on: reachesHost(covers, draft, row),
      was: reachesHost(covers, saved, row),
      requests: row.allowed || row.rejected,
      fixed: draft.mode === "strict" && row.keyed === true,
      detail: row.keyed
        ? `${traffic(row, true)}. This sandbox holds a key for it`
        : traffic(row, reachesHost(covers, saved, row)),
      turn: () =>
        onDraftChange(
          reachesHost(covers, draft, row)
            ? blockHost(covers, draft, row, rows)
            : allowHosts(draft, [row.host]),
        ),
    })),
    ...(draft.mode === "strict"
      ? [
          {
            host: DEVELOPER,
            on: draft.includeImplicitDomains === true,
            was:
              saved.mode === "open" ||
              (saved.mode === "strict" &&
                saved.includeImplicitDomains === true),
            requests: 0,
            fixed: false,
            detail: "npm, PyPI, GitHub and more",
            title: DEVELOPER_HOSTS,
            turn: () =>
              onDraftChange({
                ...draft,
                includeImplicitDomains: !draft.includeImplicitDomains,
              }),
          },
        ]
      : []),
    {
      host: "Tangle",
      on: reachesTangle(draft),
      was: reachesTangle(saved),
      requests: tangleRequests,
      fixed: draft.mode !== "blocked",
      detail: `Its models and the Sandbox API${tangleRequests ? `, ${requests(tangleRequests)}` : ""}`,
      turn: () =>
        onDraftChange({
          ...draft,
          allowControlPlane: !draft.allowControlPlane,
        }),
    },
  ]
  const rowHeight = 52
  const height = lines.length * rowHeight
  const { width } = view
  // A wire to a row off screen would only cross the ones that can be read.
  const wired = lines
    .map((line, index) => ({ ...line, y: (index + 0.5) * rowHeight }))
    .filter(({ y }) => y > view.top && y < view.bottom)
  const dirty = !sameNetworkPolicy(saved, draft)
  const opens = lines.filter((l) => l.on && !l.was).map((l) => l.host)
  const shuts = lines.filter((l) => !l.on && l.was).map((l) => l.host)

  const add = (event: FormEvent) => {
    event.preventDefault()
    const read = readHosts(text)
    if (read.bad || read.hosts.length === 0) {
      setBad(read.bad ?? null)
      return
    }
    onDraftChange(allowHosts(draft, read.hosts))
    setText("")
  }

  return (
    <div className="nw" data-applying={applying || undefined}>
      <p className="nw-top">
        {describeNetworkPolicy(saved)}
        {note && <> {note}</>}
      </p>
      <div
        className="nw-map"
        ref={map}
        style={{ ["--row" as string]: `${rowHeight}px` }}
        onScroll={look}
      >
        <div className="nw-box" ref={box}>
          <b>{label}</b>
        </div>
        <div className="nw-wires" ref={wires}>
          <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            aria-hidden="true"
          >
            {wired.map(({ y, ...line }, index) => {
              const from =
                view.from +
                (index - (wired.length - 1) / 2) *
                  Math.min(6, 60 / wired.length)
              return (
                <path
                  key={line.host}
                  data-on={line.on || undefined}
                  data-new={line.on !== line.was || undefined}
                  d={`M0 ${from}C${width * 0.5} ${from} ${width * 0.42} ${y} ${width} ${y}`}
                  strokeWidth={wireWidth(line.requests)}
                />
              )
            })}
          </svg>
        </div>
        <ul aria-label="Hosts this sandbox can or cannot reach">
          {lines.map((line) => {
            const changed = line.on !== line.was
            return (
              <li
                key={line.host}
                data-on={line.on || undefined}
                data-new={changed || undefined}
              >
                {/* The button at the row's end says the same thing to a keyboard. */}
                <button
                  type="button"
                  className="nw-gate"
                  tabIndex={-1}
                  aria-hidden="true"
                  disabled={line.fixed || applying}
                  onClick={line.turn}
                >
                  <i />
                  <i />
                </button>
                <span
                  className="nw-out"
                  style={{ height: wireWidth(line.requests) }}
                />
                <span className="nw-host">
                  <b title={"title" in line ? line.title : line.host}>
                    {line.host}
                  </b>
                  <small>
                    {changed ? (
                      <strong>
                        {line.on
                          ? "Opens when you apply"
                          : "Closes when you apply"}
                      </strong>
                    ) : (
                      line.detail
                    )}
                  </small>
                </span>
                {line.fixed ? (
                  <span className="nw-fixed" title="Always reachable">
                    <LockKeyhole
                      size={16}
                      role="img"
                      aria-label="Always reachable"
                    />
                  </span>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant={line.on ? "ghost" : "outline"}
                    disabled={applying}
                    aria-label={`${line.on ? "Block" : "Allow"} ${line.host}`}
                    onClick={line.turn}
                  >
                    {line.on ? "Block" : "Allow"}
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      </div>
      <div className="nw-foot">
        <SegmentedControl
          aria-label="Network mode"
          value={draft.mode}
          onValueChange={(mode) => {
            if (!applying) onDraftChange(withMode(draft, saved, mode, rows))
          }}
          options={[...MODES]}
        />
        {draft.mode !== "open" && (
          <form onSubmit={add}>
            <Input
              aria-label="Allow a host"
              aria-invalid={bad ? true : undefined}
              placeholder="Allow a host, such as api.github.com"
              value={text}
              disabled={applying}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              onChange={(event) => {
                setText(event.target.value)
                setBad(null)
              }}
            />
            <Button
              type="submit"
              variant="outline"
              disabled={!text.trim() || applying}
            >
              Allow
            </Button>
          </form>
        )}
        {bad && (
          <p className="nw-bad" role="alert">
            “{bad}” is not a host name. Use the host only, such as
            api.github.com.
          </p>
        )}
        {applying ? (
          <p role="status" className="nw-apply">
            <LoaderCircle className="animate-spin" size={16} aria-hidden="true" />
            Applying…
          </p>
        ) : dirty || error ? (
          <div className="nw-apply">
            <p
              role={error ? "alert" : undefined}
              data-failed={error ? "" : undefined}
            >
              {error ?? (
                <>
                  <b>{changeOf(saved, draft, opens, shuts)}</b>{" "}
                  {applies === "now"
                    ? "Connections drop for a few seconds."
                    : "It takes effect when the sandbox restarts."}
                </>
              )}
            </p>
            <Button type="button" variant="ghost" onClick={onDiscard}>
              Discard
            </Button>
            <Button type="button" onClick={onApply}>
              {error ? "Try again" : "Apply"}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** The same picture at thumbnail size. */
export function NetworkWallMini({
  covers,
  rows,
  policy,
}: {
  covers: NetworkCheck
  rows: readonly NetworkRow[]
  policy: NetworkPolicy
}) {
  const shown = [
    ...rows
      .slice(0, 7)
      .map((row) => ({ host: row.host, on: reachesHost(covers, policy, row) })),
    { host: "Tangle", on: reachesTangle(policy) },
  ]
  return (
    <svg className="nw-mini" viewBox="0 0 160 100" aria-hidden="true">
      <rect x="10" y="36" width="34" height="28" rx="5" />
      {shown.map(({ host, on }, index) => {
        const y =
          shown.length < 2 ? 50 : 12 + (index * 76) / (shown.length - 1)
        return (
          <g key={host} data-on={on || undefined}>
            <path d={`M44 50C70 50 74 ${y} 100 ${y}`} />
            <path className="nw-mini-wall" d={`M100 ${y - 4.4}V${y + 4.4}`} />
            {on && (
              <>
                <path d={`M100 ${y}H124`} />
                <circle cx="130" cy={y} r="3.4" />
              </>
            )}
          </g>
        )
      })}
    </svg>
  )
}
