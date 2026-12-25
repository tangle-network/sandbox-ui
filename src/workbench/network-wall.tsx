import { Button, Input, SegmentedControl } from "@tangle-network/ui/primitives"
import { timeAgo } from "@tangle-network/ui/utils"
import { LoaderCircle, LockKeyhole } from "lucide-react"
import {
  type CSSProperties,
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
  type NetworkRequest,
  type NetworkRow,
  reachesHost,
  reachesTangle,
  readHosts,
  sameNetworkPolicy,
  withMode,
} from "./network-rules"
import { useRequestMarks } from "./use-request-marks"

const MODES = [
  { value: "open", label: "Open" },
  { value: "strict", label: "Only these hosts" },
  { value: "blocked", label: "None" },
] as const

interface NetworkTraffic {
  /** Whether a policy lets a host through. Pass the check your proxy enforces. */
  covers: NetworkCheck
  rows: readonly NetworkRow[]
  /**
   * The latest requests, newest first, or undefined until they are read. One
   * that is new since the last reading travels its line, at the spacing it had,
   * and then joins the list.
   */
  requests?: readonly NetworkRequest[]
}

export interface NetworkWallProps extends NetworkTraffic {
  /** What stands behind the wall, such as the sandbox's name. */
  label: string
  /** Requests to Tangle's own hosts, the row every mode but blocked always reaches. */
  tangleRequests: number
  /** The rules in force. */
  saved: NetworkPolicy
  /** The rules being drawn. Any difference from `saved` is marked as not in force yet. */
  draft: NetworkPolicy
  onDraftChange: (next: NetworkPolicy) => void
  onApply: () => void
  onDiscard: () => void
  applying?: boolean
  /** Why this person cannot change the rules, in a sentence. Every control that would is left out. */
  readOnly?: string
  /** Why the last apply did not take, in a sentence. The draft stays, so Apply tries it again. */
  error?: string | null
  /** When a change takes effect: at once, or the next time the sandbox restarts. */
  applies: "now" | "restart"
  /** What the traffic record is missing, or that the last change is waiting. */
  note?: ReactNode
}

const countOf = (count: number) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? "request" : "requests"}`
const lineWidth = (requests: number) =>
  requests === 0 ? 1.5 : 2 + Math.min(3.5, Math.log10(requests) * 1.4)

const TANGLE = "Tangle"
/** The gate over the hosts `includeImplicitDomains` adds. Each one used has a row of its own as well. */
const DEVELOPER = "Developer hosts"
/** Every host without a row. */
const OTHER = "Any other host"

interface Line {
  host: string
  on: boolean
  requests: number
}

/** The gates in the wall, top to bottom: refused hosts first, then the busiest, then the groups. */
function linesOf(policy: NetworkPolicy, { covers, rows }: NetworkTraffic, tangleRequests = 0) {
  const hosts = rows.map((row) => ({
    host: row.host,
    row,
    on: reachesHost(covers, policy, row),
    requests: row.allowed || row.rejected,
  }))
  const groups: Line[] = [
    { host: TANGLE, on: reachesTangle(policy), requests: tangleRequests },
    { host: OTHER, on: policy.mode === "open", requests: 0 },
  ]
  if (policy.mode === "strict")
    groups.unshift({ host: DEVELOPER, on: policy.includeImplicitDomains === true, requests: 0 })
  return { hosts, groups }
}

/** The line a request travels: Tangle's, or its host's own. */
const lineFor = (request: NetworkRequest) => (request.tangle ? TANGLE : request.host)

function trafficOf(row: NetworkRow, open: boolean): string {
  const counts = [
    row.allowed > 0 && countOf(row.allowed),
    row.rejected > 0 && `${row.rejected.toLocaleString("en-US")} refused`,
  ].filter(Boolean)
  if (counts.length === 0) return "Not used yet"
  // An open gate over a host that was only ever refused is a rule newer than its traffic.
  const before = open && row.allowed === 0 ? " before" : ""
  const last = row.lastAt ? `, ${timeAgo(Date.parse(row.lastAt))}` : ""
  return `${counts.join(", ")}${before}${last}`
}

function nameHosts(hosts: readonly string[]): string {
  const named = hosts.filter((host) => host !== DEVELOPER)
  const some = named.length === 1 ? named[0] : `${named.length} hosts`
  if (named.length === hosts.length) return some
  return named.length ? `the developer hosts and ${some}` : "the developer hosts"
}

/** What applying the draft does, in one sentence. */
function changeOf(saved: NetworkPolicy, draft: NetworkPolicy, opens: string[], shuts: string[]): string {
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
  return [first && `This ${first}.`, others || (first ? "" : "This changes the rule for new hosts.")]
    .filter(Boolean)
    .join(" ")
}

type Result = "Refused" | "Reached" | "No answer" | `Answered ${number}`
function resultOf({ action, status }: NetworkRequest): Result {
  if (action === "reject") return "Refused"
  if (status === undefined) return "No answer"
  return status < 400 ? "Reached" : `Answered ${status}`
}

/** Requests to one host this close together, as an install makes, are one entry in the list. */
const TOGETHER_MS = 10_000

/** The list of recent requests, newest first. An entry is dated by its newest request. */
function logOf(requests: readonly NetworkRequest[]) {
  const log: { host: string; result: Result; at: string; count: number }[] = []
  for (const request of requests) {
    const host = lineFor(request)
    const result = resultOf(request)
    const same = log.filter((entry) => entry.host === host && entry.result === result).at(-1)
    if (same && Date.parse(same.at) - Date.parse(request.at) < TOGETHER_MS) same.count += request.count ?? 1
    else log.push({ host, result, at: request.at, count: request.count ?? 1 })
  }
  return log
}

/** One request on its way: through an open gate to its place, or stopped at a closed one. */
function Mark({ request, path, as: As = "i" }: { request: NetworkRequest; path?: string; as?: "i" | "circle" }) {
  if (!path) return null
  return (
    <As
      className="nw-mark"
      data-stopped={request.action === "reject" || undefined}
      style={{ ["--path" as string]: `path("${path}")` } as CSSProperties}
    />
  )
}

const ROW = 48
/** A phone has no room for the sandbox's box, so its lines are short. */
const PHONE_WIRES = 44

/**
 * The sandbox on one side, the hosts it asked for on the other, and the wall
 * between them. Each host has a gate in the wall. Its line runs through the gate
 * when it is open and stops there when it is closed, and so does each request.
 */
export function NetworkWall({
  label,
  tangleRequests,
  saved,
  draft,
  onDraftChange,
  onApply,
  onDiscard,
  applying = false,
  readOnly,
  error,
  applies,
  note,
  ...traffic
}: NetworkWallProps) {
  const { covers, rows } = traffic
  const { marks, landed } = useRequestMarks(traffic.requests)
  const [text, setText] = useState("")
  const [bad, setBad] = useState<string | null>(null)
  /** The host pointed at, in the wall or in the list: the other lights up too. */
  const [lit, setLit] = useState<string | null>(null)
  const map = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const wires = useRef<HTMLDivElement>(null)
  /** The part of the lines on screen, and the height they leave the sandbox at. */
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
      // A phone has no room for the box; its lines come in from the edge.
      from: sandbox.height ? sandbox.top + sandbox.height / 2 - strip.top : (top + bottom) / 2,
    })
  }, [])
  useLayoutEffect(() => {
    if (!map.current || !wires.current) return
    const observer = new ResizeObserver(look)
    observer.observe(map.current)
    observer.observe(wires.current)
    return () => observer.disconnect()
  }, [look])

  const { hosts, groups } = linesOf(draft, traffic, tangleRequests)
  const before = linesOf(saved, traffic)
  const wasOn = new Map([...before.hosts, ...before.groups].map((line) => [line.host, line.on]))
  // The developer hosts have no gate of their own in open, which lets them through, or in blocked.
  wasOn.set(DEVELOPER, saved.mode === "open" || (saved.mode === "strict" && saved.includeImplicitDomains === true))
  const lines = [
    ...hosts.map(({ row, ...line }) => ({
      ...line,
      fixed: draft.mode === "strict" && row.keyed === true,
      title: line.host,
      detail: row.keyed
        ? `${trafficOf(row, true)}. This sandbox holds a key for it`
        : trafficOf(row, reachesHost(covers, saved, row)),
      turn: () =>
        onDraftChange(line.on ? blockHost(covers, draft, row, rows) : allowHosts(draft, [row.host])),
    })),
    ...groups.map((line) => ({
      ...line,
      fixed: line.host === TANGLE && draft.mode !== "blocked",
      ...(line.host === DEVELOPER
        ? {
            title: DEVELOPER_HOSTS,
            detail: "npm, PyPI, GitHub and more",
            turn: () => onDraftChange({ ...draft, includeImplicitDomains: !line.on }),
          }
        : line.host === TANGLE
          ? {
              title: TANGLE,
              detail: `Its models and the Sandbox API${line.requests ? `, ${countOf(line.requests)}` : ""}`,
              turn: () => onDraftChange({ ...draft, allowControlPlane: !line.on }),
            }
          : { title: OTHER, detail: line.on ? "Let through" : "Refused", turn: undefined }),
    })),
  ].map((line, index) => ({
    ...line,
    y: (index + 0.5) * ROW,
    was: wasOn.get(line.host) ?? line.on,
  }))
  // A line to a row off screen would only cross the ones that can be read. The
  // hosts it never asked for have no line until something may pass.
  const drawn = lines.filter(
    ({ y, host, on }) => y > view.top && y < view.bottom && (on || host !== OTHER),
  )
  const { width, from } = view
  /** Where a line that passes through ends, just short of the host's name. */
  const place = width + (width > PHONE_WIRES ? 52 : 28)
  /** The way to a host's gate, and through it. */
  const route = (host: string, through: boolean) => {
    const index = drawn.findIndex((line) => line.host === host)
    if (index === -1) return
    const { y } = drawn[index]
    const start = from + (index - (drawn.length - 1) / 2) * Math.min(6, 60 / drawn.length)
    return `M0 ${start}C${width * 0.5} ${start} ${width * 0.42} ${y} ${width} ${y}${through ? `H${place}` : ""}`
  }
  const dirty = !sameNetworkPolicy(saved, draft)
  const changed = lines.filter((line) => line.on !== line.was && line.host !== OTHER)
  const opens = changed.filter((line) => line.on).map((line) => line.host)
  const shuts = changed.filter((line) => !line.on).map((line) => line.host)
  const log = logOf(landed)
  const point = (host: string) => ({
    "data-lit": lit === host || undefined,
    onPointerEnter: () => setLit(host),
    onPointerLeave: () => setLit(null),
  })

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
    <div className="nw" data-mode={draft.mode} data-applying={applying || undefined}>
      <p className="sr-only">{describeNetworkPolicy(saved)}</p>
      {note && <p className="nw-note">{note}</p>}
      <div
        className="nw-map"
        ref={map}
        onScroll={look}
        data-alone={log.length === 0 || undefined}
        style={{ ["--row" as string]: `${ROW}px` }}
      >
        <div className="nw-box" ref={box}>
          <b>{label}</b>
        </div>
        <div className="nw-wires" ref={wires}>
          <svg width={width} height={lines.length * ROW} aria-hidden="true">
            {drawn.map((line) => (
              <g
                key={line.host}
                data-on={line.on || undefined}
                data-new={line.on !== line.was || undefined}
                data-lit={lit === line.host || undefined}
              >
                <path d={route(line.host, line.on)} strokeWidth={lineWidth(line.requests)} />
                {line.on && <circle cx={place} cy={line.y} r="4" />}
              </g>
            ))}
          </svg>
          {marks.map(({ id, request }) => (
            <Mark key={id} request={request} path={route(lineFor(request), request.action === "allow")} />
          ))}
        </div>
        <ul aria-label="Hosts this sandbox can or cannot reach">
          {lines.map((line) => (
            <li
              key={line.host}
              data-on={line.on || undefined}
              data-new={line.on !== line.was || undefined}
              data-rest={line.host === OTHER || undefined}
              {...point(line.host)}
            >
              {/* The button at the row's end says the same thing to a keyboard. */}
              <button
                type="button"
                className="nw-gate"
                tabIndex={-1}
                aria-hidden="true"
                disabled={!line.turn || line.fixed || applying || !!readOnly}
                onClick={line.turn}
              >
                <i />
                <i />
              </button>
              <span className="nw-host">
                <b title={line.title}>{line.host}</b>
                <small>
                  {line.on !== line.was ? (
                    <strong>{line.on ? "Opens when you apply" : "Closes when you apply"}</strong>
                  ) : (
                    line.detail
                  )}
                </small>
              </span>
              {line.fixed ? (
                <span className="nw-fixed" title="Always reachable">
                  <LockKeyhole size={16} role="img" aria-label="Always reachable" />
                </span>
              ) : (
                line.turn &&
                !readOnly && (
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
                )
              )}
            </li>
          ))}
        </ul>
      </div>
      {log.length > 0 && (
        <section className="nw-log" aria-label="Traffic">
          <h3>Traffic</h3>
          <ol>
            {log.map(({ host, result, at, count }, index) => (
              // The list grows at its top, so an entry is known by its place from the end.
              <li key={log.length - index} data-refused={result === "Refused" || undefined} {...point(host)}>
                <time dateTime={at}>{new Date(at).toLocaleTimeString()}</time>
                <span>
                  <b>{host}</b>
                  {count > 1 && ` ${countOf(count)}`}
                </span>
                <em>{result}</em>
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className="nw-foot">
        {readOnly ? (
          <p>
            {describeNetworkPolicy(saved)} {readOnly}
          </p>
        ) : (
          <SegmentedControl
            aria-label="Network mode"
            value={draft.mode}
            onValueChange={(mode) => {
              if (!applying) onDraftChange(withMode(draft, saved, mode, rows))
            }}
            options={[...MODES]}
          />
        )}
        {draft.mode !== "open" && !readOnly && (
          <form onSubmit={add}>
            <Input
              aria-label="Allow a host"
              aria-invalid={bad ? true : undefined}
              placeholder="Allow a host, like pypi.org"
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
            <Button type="submit" variant="outline" disabled={!text.trim() || applying}>
              Allow
            </Button>
          </form>
        )}
        {bad && (
          <p className="nw-bad" role="alert">
            “{bad}” is not a host name. Use the host only, such as api.github.com.
          </p>
        )}
        {applying ? (
          <p role="status" className="nw-apply">
            <LoaderCircle className="nw-spin" size={16} aria-hidden="true" />
            Applying…
          </p>
        ) : (dirty || error) && !readOnly ? (
          <div className="nw-apply">
            <p role={error ? "alert" : undefined} data-failed={error ? "" : undefined}>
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

export interface NetworkWallMiniProps extends NetworkTraffic {
  policy: NetworkPolicy
}

const MOST = 5

/** At thumbnail size: this computer, a line to each site it reached, and a cross at each one its rules stop. */
export function NetworkWallMini({ policy, covers, rows, requests }: NetworkWallMiniProps) {
  const { marks } = useRequestMarks(requests)
  const used = rows.map((row) => ({ row, on: reachesHost(covers, policy, row) }))
  const stopped = used.filter(({ row, on }) => !on && row.allowed + row.rejected > 0)
  const reached = used.filter(({ row, on }) => on && row.allowed > 0)
  const total = stopped.length + reached.length
  const room = total > MOST ? MOST - 1 : total
  const crossed = stopped.slice(0, Math.max(2, room - reached.length))
  const shown = [...crossed, ...reached.slice(0, room - crossed.length)]
  const more = total - shown.length
  const count = shown.length + (more ? 1 : 0)
  const step = Math.min(26, 88 / count)
  const middle = (index: number) => 50 + (index - (count - 1) / 2) * step
  const route = (index: number) =>
    `M46 50C74 50 70 ${middle(index)} 98 ${middle(index)}H${index === shown.length ? 112 : 140}`
  const lineOf = (request: NetworkRequest) => {
    if (request.tangle) return undefined
    const own = shown.findIndex(({ row }) => row.host === request.host)
    return own !== -1 ? route(own) : more ? route(shown.length) : undefined
  }
  return (
    <svg className="nw-mini" viewBox="0 0 160 100" aria-hidden="true">
      {shown.map(({ row, on }, index) => (
        <g key={row.host} data-on={on || undefined}>
          <path d={route(index)} />
          {on ? (
            <circle cx="142" cy={middle(index)} r="4" />
          ) : (
            <g className="nw-mini-stop" transform={`translate(142 ${middle(index)})`}>
              <circle r="7" />
              <path d="M-2.5 -2.5L2.5 2.5M2.5 -2.5L-2.5 2.5" />
            </g>
          )}
        </g>
      ))}
      {more > 0 && (
        <g className="nw-mini-more">
          <path d={route(shown.length)} />
          <text x="118" y={middle(shown.length)}>
            +{more}
          </text>
        </g>
      )}
      <g className="nw-mini-computer" transform={count ? undefined : "translate(52 0)"}>
        <rect x="10" y="36" width="36" height="25" rx="5" />
        <path d="M21 66H35" />
      </g>
      {marks.map(({ id, request }) => (
        <Mark key={id} as="circle" request={request} path={lineOf(request)} />
      ))}
    </svg>
  )
}
