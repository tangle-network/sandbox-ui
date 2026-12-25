"use client"

import * as React from "react"
import { File, registerCustomCSSVariableTheme } from "@pierre/diffs"
import { revealInScroller } from "../lib/reveal-in-scroller"

/** Returns the name, so whoever draws with the theme has registered it. A bundler may drop a call that stands alone. */
function registerBrandTheme() {
  const name = "tangle-code" as const
  registerCustomCSSVariableTheme(name, {
    background: "var(--code-surface)",
    foreground: "var(--code-text)",
    "token-comment": "var(--code-token-comment)",
    "token-keyword": "var(--code-token-keyword)",
    "token-string": "var(--code-token-string)",
    "token-string-expression": "var(--code-token-string)",
    "token-function": "var(--code-token-function)",
    "token-constant": "var(--code-token-number)",
    "token-link": "var(--code-token-function)",
    "token-parameter": "var(--code-text)",
    "token-punctuation": "var(--code-text)",
  })
  return name
}

const BRAND_THEME = registerBrandTheme()

/**
 * The one code theme: CodeSurface and DiffView draw with Brand's code colors. It is named for both schemes
 * because the renderer locks a single theme name to dark. Set `data-code-scheme` on the surrounding element so
 * the colors follow the same scheme.
 */
export const CODE_THEME = { dark: BRAND_THEME, light: BRAND_THEME } as const

export const CODE_FONT_FAMILY = 'var(--font-mono, "Geist Mono", "JetBrains Mono", ui-monospace, monospace)'

/**
 * The longest line that is shown whole and coloured. The renderer ends a longer one with a button that shows the rest,
 * and its own limit of 1,000 would hide the end of a JSON result or a paragraph. Colouring a much longer line holds up the page.
 */
export const LONGEST_LINE = 16_384

const CONTAINER_TAG = "diffs-container"

/** Follow the host's Brand theme (`data-theme` or the `light` class on <html>) unless the caller fixes one. */
export function useHostThemeType(explicit?: "light" | "dark"): "light" | "dark" {
  const read = () => {
    if (typeof document === "undefined") return "dark"
    const root = document.documentElement
    return root.getAttribute("data-theme") === "light" || root.classList.contains("light") ? "light" : "dark"
  }
  const [host, setHost] = React.useState<"light" | "dark">(read)
  React.useEffect(() => {
    if (explicit) return
    setHost(read())
    const observer = new MutationObserver(() => setHost(read()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] })
    return () => observer.disconnect()
  }, [explicit])
  return explicit ?? host
}

export interface CodeSurfaceProps {
  code: string
  /** Names the file and picks its grammar: every Shiki language, loaded on first use. */
  filename: string
  /** A Shiki language id that overrides the filename, such as `rust` for a file without an extension. */
  language?: string
  showLineNumbers?: boolean
  /** Wrap long lines inside the pane instead of scrolling sideways. */
  wrap?: boolean
  /** A 1-based line to select and scroll into view. */
  line?: number
  /** Defaults to the host's Brand theme. */
  themeType?: "light" | "dark"
  className?: string
}

/**
 * Read-only code renderer on @pierre/diffs' `File`, the same Shiki highlighter and theme as DiffView. A new
 * custom element per render survives StrictMode remounts; the surrounding element owns scrolling.
 */
export function CodeSurface({
  code,
  filename,
  language,
  showLineNumbers = true,
  wrap = false,
  line,
  themeType,
  className,
}: CodeSurfaceProps) {
  const theme = useHostThemeType(themeType)
  const hostRef = React.useRef<HTMLDivElement>(null)
  const instanceRef = React.useRef<File | null>(null)
  const containerRef = React.useRef<HTMLElement | null>(null)
  const latestTheme = React.useRef(theme)
  const appliedTheme = React.useRef(theme)
  const pendingLine = React.useRef<number | undefined>(line)

  React.useLayoutEffect(() => {
    latestTheme.current = theme
  }, [theme])

  // Lines render as plain text first and again once the grammar loads, so a requested line is revealed after
  // whichever render first contains it.
  const reveal = React.useCallback(() => {
    const target = pendingLine.current
    const element = target ? containerRef.current?.shadowRoot?.querySelector<HTMLElement>(`[data-line="${target}"]`) : null
    if (!target || !element) return
    pendingLine.current = undefined
    instanceRef.current?.setSelectedLines({ start: target, end: target })
    revealInScroller(element, "center")
  }, [])

  React.useLayoutEffect(() => {
    const host = hostRef.current
    if (host == null) return
    const container = document.createElement(CONTAINER_TAG)
    container.style.setProperty("--diffs-font-family", CODE_FONT_FAMILY)
    container.style.display = "block"
    container.style.minWidth = "0"
    container.style.maxWidth = "100%"
    host.appendChild(container)
    containerRef.current = container
    const instance = new File({
      theme: CODE_THEME,
      themeType: latestTheme.current,
      overflow: wrap ? "wrap" : "scroll",
      tokenizeMaxLineLength: LONGEST_LINE,
      disableFileHeader: true,
      disableLineNumbers: !showLineNumbers,
      onPostRender: () => reveal(),
    })
    instanceRef.current = instance
    appliedTheme.current = latestTheme.current
    instance.render({ file: { name: filename, contents: code, ...(language ? { lang: language } : {}) }, fileContainer: container })
    return () => {
      if (instanceRef.current === instance) instanceRef.current = null
      instance.cleanUp()
      container.remove()
    }
  }, [code, filename, language, showLineNumbers, wrap, reveal])

  React.useLayoutEffect(() => {
    if (appliedTheme.current === theme) return
    instanceRef.current?.setThemeType(theme)
    appliedTheme.current = theme
  }, [theme])

  React.useLayoutEffect(() => {
    pendingLine.current = line
    if (line === undefined) instanceRef.current?.setSelectedLines(null)
    else reveal()
  }, [code, filename, language, showLineNumbers, wrap, line, reveal])

  return (
    <div
      ref={hostRef}
      data-code-surface=""
      data-code-scheme={theme}
      role="region"
      aria-label={filename}
      tabIndex={0}
      className={className}
      style={{ height: "100%", minWidth: 0, overflow: "auto", background: "var(--code-surface)", fontSize: "var(--code-font-size, 0.8125rem)" }}
    />
  )
}
