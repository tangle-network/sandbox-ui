import {
  type ComponentType,
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react"

/**
 * What a screen's frame says.
 *
 * needs   it waits for a person
 * active  it is at work
 * idle    nothing is going on in it
 */
export type ScreenTone = "needs" | "active" | "idle"

export interface ScreenTile {
  id: string
  name: string
  /** What it is doing, or what it asks. */
  detail?: ReactNode
  tone: ScreenTone
  href: string
  /**
   * What is on its screen: a picture, a page, a film, a document, a terminal.
   * It fills a 16 by 10 frame, takes no input there, and is mounted only while
   * the tile is near the window.
   */
  screen?: ReactNode
  /** Buttons that settle what it asks, without opening it. */
  actions?: ReactNode
  /** A menu of everything else, beside its name. */
  menu?: ReactNode
  /** Short facts a list shows in columns, such as its age and cost. */
  facts?: readonly ReactNode[]
}

export interface ScreenGroup {
  id: string
  title: string
  /** Shown after the title. Leave it out when the title already says how many. */
  count?: number
  tiles: readonly ScreenTile[]
  /** Larger screens, for the group a person should look at first. */
  large?: boolean
  /** Always one line each, for tiles with nothing on their screens. */
  lines?: boolean
  /** Below the group, such as a button for the rest of it. */
  after?: ReactNode
}

export interface ScreenWallProps {
  groups: readonly ScreenGroup[]
  /** Screens show each one at work. A list is one line each, for reading facts. */
  look: "screens" | "list"
  /** Your router's link. It gets `href`, `className` and `children`. */
  LinkComponent?: ComponentType<{
    href: string
    className?: string
    children?: ReactNode
  }>
  className?: string
}

const PlainLink: NonNullable<ScreenWallProps["LinkComponent"]> = (props) => (
  <a {...props} />
)

type Watch = (element: Element, seen: (near: boolean) => void) => () => void

/** One observer for the whole wall, told which tiles are within a screen of the window. */
function useNearness(): Watch {
  const seen = useRef(new Map<Element, (near: boolean) => void>())
  const observer = useRef<IntersectionObserver | null>(null)
  useEffect(
    () => () => {
      observer.current?.disconnect()
      observer.current = null
    },
    [],
  )
  return useCallback((element, onChange) => {
    if (typeof IntersectionObserver === "undefined") {
      onChange(true)
      return () => {}
    }
    observer.current ??= new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          seen.current.get(entry.target)?.(entry.isIntersecting)
      },
      { rootMargin: "320px 0px" },
    )
    seen.current.set(element, onChange)
    observer.current.observe(element)
    return () => {
      seen.current.delete(element)
      observer.current?.unobserve(element)
    }
  }, [])
}

function Screen({ tone, watch, children }: { tone: ScreenTone; watch: Watch; children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => (frame.current ? watch(frame.current, setNear) : undefined), [watch])
  return (
    <div className="scw-frame" data-tone={tone} ref={frame}>
      <div className="scw-screen" inert aria-hidden="true">
        {near && children}
      </div>
    </div>
  )
}

function Tile({
  tile,
  line,
  watch,
  Link,
}: {
  tile: ScreenTile
  line: boolean
  watch: Watch
  Link: NonNullable<ScreenWallProps["LinkComponent"]>
}) {
  const name = (
    <h3>
      <Link href={tile.href} className="scw-open">
        {tile.name}
      </Link>
    </h3>
  )
  if (line)
    return (
      <li className="scw-line">
        <i className="scw-chip" data-tone={tile.tone} aria-hidden="true" />
        <div className="scw-words">
          {name}
          <p>{tile.detail}</p>
        </div>
        {tile.facts?.map((fact, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a fact is its column.
          <div className="scw-fact" key={index}>
            {fact}
          </div>
        ))}
        <div className="scw-actions">
          {tile.actions}
          {tile.menu}
        </div>
      </li>
    )
  return (
    <li className="scw-tile">
      <Screen tone={tile.tone} watch={watch}>
        {tile.screen}
      </Screen>
      <div className="scw-head">
        {name}
        {tile.menu && <div className="scw-menu">{tile.menu}</div>}
      </div>
      <p>{tile.detail}</p>
      {tile.actions && <div className="scw-actions">{tile.actions}</div>}
    </li>
  )
}

/**
 * Many things at work at once, each on its own screen, in groups. The group
 * that needs a person comes first and larger, each with its question and the
 * buttons that settle it.
 *
 * It draws what it is given: it asks for nothing and has no timers, so the
 * host decides how fresh the screens are.
 */
export function ScreenWall({ groups, look, LinkComponent = PlainLink, className }: ScreenWallProps) {
  const watch = useNearness()
  const base = useId()
  return (
    <div className={className ? `scw ${className}` : "scw"}>
      {groups
        .filter((group) => group.tiles.length > 0)
        .map((group) => {
          const line = look === "list" || group.lines === true
          const heading = `${base}-${group.id}`
          return (
            <section key={group.id} aria-labelledby={heading}>
              <h2 id={heading}>
                {group.title}
                {group.count !== undefined && <span>{group.count}</span>}
              </h2>
              <ul
                data-look={line ? "list" : "screens"}
                data-large={group.large || undefined}
                style={{ "--scw-count": group.tiles.length } as CSSProperties}
              >
                {group.tiles.map((tile) => (
                  <Tile key={tile.id} tile={tile} line={line} watch={watch} Link={LinkComponent} />
                ))}
              </ul>
              {group.after}
            </section>
          )
        })}
    </div>
  )
}

/** The end of a terminal as a screen: its newest lines, whole, on the terminal's own dark ground. */
export function TerminalScreen({ lines }: { lines: readonly string[] }) {
  return (
    <div className="scw-terminal">
      <pre dir="auto">{lines.join("\n")}</pre>
    </div>
  )
}
