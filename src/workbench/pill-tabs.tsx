"use client"

import * as React from "react"
import { focusRing } from "@tangle-network/ui/utils"
import { cn } from "../lib/utils"

export interface PillTabItem<T extends string> {
  value: T
  label: string
  icon?: React.ReactNode
}

export interface PillTabsProps<T extends string> {
  items: ReadonlyArray<PillTabItem<T>>
  value: T
  onChange: (value: T) => void
  /** Use the larger targets in a main workbench header. */
  size?: "sm" | "md"
  className?: string
  "aria-label"?: string
  /** Stable IDs supplied by the parent when it renders the associated panel. */
  idPrefix?: string
  panelId?: string
}

/**
 * Sliding-pill segmented control. Reimplemented from blueprint-agent's
 * framer-motion `PillTabs` with a measured CSS transform instead — no motion
 * dependency. A `ResizeObserver` re-measures on container resize and font
 * load so the indicator tracks the active tab exactly. Token-swapped onto the
 * sandbox-ui surface ladder.
 */
export function PillTabs<T extends string>({
  items,
  value,
  onChange,
  size = "sm",
  className,
  "aria-label": ariaLabel,
  idPrefix,
  panelId,
}: PillTabsProps<T>) {
  const containerRef = React.useRef<HTMLDivElement>(null)
  const tabRefs = React.useRef(new Map<T, HTMLButtonElement>())
  const indicatorRef = React.useRef<HTMLSpanElement>(null)
  const previous = React.useRef<T | null>(null)

  React.useLayoutEffect(() => {
    const container = containerRef.current
    const indicator = indicatorRef.current
    if (!container || !indicator) return
    const active = tabRefs.current.get(value)
    indicator.hidden = !active
    if (!active) {
      previous.current = null
      return
    }
    // The rail is the offset parent, even in a scrolling or scaled drawer.
    // Place the pill in the same layout pass as its label. Queueing a React
    // render from ResizeObserver left the old width visible for a frame.
    const measure = (slide: boolean) => {
      const transform = `translateX(${active.offsetLeft}px)`
      const width = `${active.offsetWidth}px`
      if (indicator.style.transform === transform && indicator.style.width === width) return
      indicator.style.transitionProperty = slide ? "" : "none"
      indicator.style.transform = transform
      indicator.style.width = width
    }
    measure(previous.current !== null && previous.current !== value)
    previous.current = value
    const ro = new ResizeObserver(() => measure(false))
    ro.observe(container)
    // A label, font or icon can shift the active tab inside a fixed-width rail.
    for (const tab of tabRefs.current.values()) ro.observe(tab, { box: "border-box" })
    return () => ro.disconnect()
  }, [items, value])

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "relative inline-flex items-center gap-0.5 rounded-full border border-[var(--md3-outline-variant)] bg-surface-container-low p-1",
        className,
      )}
    >
      <span
        ref={indicatorRef}
        aria-hidden
        hidden
        className={cn(
          "pointer-events-none absolute top-1 bottom-1 left-0 rounded-full bg-surface-container-high",
          "shadow-[var(--shadow-card)] ring-1 ring-[var(--md3-outline-variant)]",
          "transition-[transform,width] duration-200 ease-out motion-reduce:transition-none",
        )}
      />
      {items.map((item) => {
        const selected = item.value === value
        return (
          <button
            key={item.value}
            ref={(el) => {
              if (el) tabRefs.current.set(item.value, el)
              else tabRefs.current.delete(item.value)
            }}
            type="button"
            role="tab"
            id={idPrefix ? `${idPrefix}-${item.value}` : undefined}
            aria-controls={panelId}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.value)}
            onKeyDown={(event) => {
              const index = items.findIndex((candidate) => candidate.value === item.value)
              let nextIndex: number
              switch (event.key) {
                case "ArrowRight":
                  nextIndex = (index + 1) % items.length
                  break
                case "ArrowLeft":
                  nextIndex = (index - 1 + items.length) % items.length
                  break
                case "Home":
                  nextIndex = 0
                  break
                case "End":
                  nextIndex = items.length - 1
                  break
                default:
                  return
              }
              event.preventDefault()
              const next = items[nextIndex]
              onChange(next.value)
              const nextTab = tabRefs.current.get(next.value)
              const container = containerRef.current
              if (!nextTab || !container) return
              nextTab.focus({ preventScroll: true })
              // Compositor momentum can arrive after a key press, even
              // when the selected tab was already focused (Home / End).
              // Reconcile once after that scroll, without moving outer panes.
              const reveal = () => {
                if (document.activeElement !== nextTab || !container.contains(nextTab)) return
                const padding = getComputedStyle(container)
                const target = nextTab.getBoundingClientRect()
                const targetLeft = target.left - (Number.parseFloat(padding.paddingLeft) || 0)
                const targetRight = target.right + (Number.parseFloat(padding.paddingRight) || 0)
                for (let port: HTMLElement | null = container; port; port = port.parentElement) {
                  if (!["auto", "scroll", "hidden"].includes(getComputedStyle(port).overflowX)) continue
                  const left = port.getBoundingClientRect().left + port.clientLeft
                  const right = left + port.clientWidth
                  const delta = targetLeft < left ? targetLeft - left : targetRight > right ? targetRight - right : 0
                  if (delta) port.scrollBy({ left: delta, behavior: "instant" })
                  break
                }
              }
              reveal()
              requestAnimationFrame(reveal)
            }}
            className={cn(
              "relative z-10 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full font-medium whitespace-nowrap",
              "transition-colors duration-150 active:bg-[var(--ix-sel-bg)] motion-reduce:transition-none",
              size === "md" ? "min-h-9 px-3.5 py-1.5 text-sm" : "px-3 py-1 text-xs",
              focusRing,
              selected
                ? "text-foreground"
                : "text-muted-foreground hover:bg-[var(--ix-hover-bg)] hover:text-foreground",
            )}
          >
            {item.icon && <span data-pill-icon title={item.label} className="flex h-3.5 w-3.5 items-center justify-center">{item.icon}</span>}
            <span data-pill-label>{item.label}</span>
          </button>
        )
      })}
    </div>
  )
}
