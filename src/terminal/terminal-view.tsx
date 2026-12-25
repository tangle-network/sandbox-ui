import "@xterm/xterm/css/xterm.css";
import type { AgentInteractiveSessionControlClaim } from "@tangle-network/agent-interface";
import { useEffect, useRef, useCallback, useMemo, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { UnicodeGraphemesAddon } from "@xterm/addon-unicode-graphemes";
// `@xterm/addon-webgl` is a *true* optional peer: xterm falls back to
// its DOM/canvas renderer when the addon is absent. Keep it out of the
// static import graph so a consumer who skips installing the package
// still gets a working terminal — a missing-module error here would
// otherwise crash the whole module at load time, taking the rest of
// TerminalView with it. The dynamic import is awaited inside the
// effect below; the type-only import keeps `WebglAddon` typed without
// pulling the runtime module.
import type { WebglAddon as WebglAddonType } from "@xterm/addon-webgl";
import { useFollowTail } from "@tangle-network/ui/hooks/use-follow-tail";
import type { DirectTerminal } from "./dial";
import { localEcho } from "./local-echo";
import { usePtySession, type UsePtySessionReturn } from "../hooks/use-pty-session";

/** The text of an OSC 52 copy, `<selection>;<base64>`, or null for anything else. */
function decodeCopy(data: string): string | null {
  const encoded = data.slice(data.indexOf(";") + 1);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return null;
  try {
    return new TextDecoder().decode(
      Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0)),
    );
  } catch {
    return null;
  }
}

/** What a terminal answers a program that asks about it: its colors, its
 *  attributes, a mode, the cursor's place. No key sends one of these. */
const ANSWER = /^\x1b(?:[\]P]|\[(?:[?>=]?[\d;]*[cn]|\??\d+;\d+R|\??[\d;]*\$y|[\d;]*t))/;
/** Output that pauses this long has reached what the box sends live. */
const REPLAY_PAUSE_MS = 400;
/** A program that never pauses gets its answers again after this. */
const REPLAY_AT_MOST_MS = 5_000;

/**
 * The time in which output is the box repeating what a terminal already showed.
 * A program's old question, replayed, was answered when it was asked: a second
 * answer would arrive as text at whatever reads the shell now. The terminal
 * answers as it parses, which a busy page does long after the bytes arrive.
 */
const replayWindow = () => {
  let until = 0;
  let atMost = 0;
  let parsing = 0;
  return {
    /** The box repeats next. A busy page or box starts late, so no pause ends it yet. */
    open() {
      until = atMost = performance.now() + REPLAY_AT_MOST_MS;
    },
    /** Output arrived; call `parsed` once the terminal has read it. */
    arrived(parsed: (act: () => void) => void) {
      const now = performance.now();
      if (now >= until) return;
      until = Math.min(now + REPLAY_PAUSE_MS, atMost);
      parsing += 1;
      parsed(() => { parsing -= 1; });
    },
    answers: (data: string) => parsing > 0 && ANSWER.test(data),
  };
};

/** Covers a terminal that has no shell yet; a later drop leaves its screen. */
function ConnectionState({ connected, error, waiting, retry }: { connected: boolean; error: string | null; waiting?: string | null; retry: () => void }) {
  const [attached, setAttached] = useState(connected);
  if (connected && !attached) setAttached(true);
  if (connected && !error) return null;
  if (attached && !error)
    return (
      <p role="status" className="absolute right-3 top-3 z-10 rounded-md bg-surface-container-highest px-2.5 py-1 text-[13px] text-foreground">
        Reconnecting…
      </p>
    );
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-surface-container-lowest">
      {error ? (
        <div className="text-center">
          <p className="text-sm text-foreground mb-3">{error}</p>
          <button
            onClick={retry}
            className="text-sm text-foreground hover:opacity-80 underline cursor-pointer"
          >
            Retry connection
          </button>
        </div>
      ) : (
        <p role="status" className="px-4 text-center text-[13px] text-muted-foreground">{waiting ?? 'Connecting to terminal…'}</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TerminalTheme {
  background: string;
  foreground: string;
  cursor: string;
  cursorAccent: string;
  selectionBackground: string;
  selectionForeground: string;
  black: string;
  red: string;
  green: string;
  yellow: string;
  blue: string;
  magenta: string;
  cyan: string;
  white: string;
  brightBlack: string;
  brightRed: string;
  brightGreen: string;
  brightYellow: string;
  brightBlue: string;
  brightMagenta: string;
  brightCyan: string;
  brightWhite: string;
}

type Grid = { cols: number; rows: number };

/** A caller-owned terminal connection, rendered without opening a shell. */
export interface TerminalSession extends UsePtySessionReturn {
  subscribeData(listener: (data: string) => void): () => void;
}

/** A read-only session carrying its source dimensions with each resize. */
export interface ObservedTerminalSession extends TerminalSession {
  /** Supply the source grid with each observed chunk to replay resizes in order. */
  subscribeData(listener: (data: string, grid?: Grid) => void): () => void;
  /**
   * Mirror the PTY at its source dimensions. The observer cannot type or
   * resize the session. A narrow tile can scroll without wrapping TUI rows.
   * Update the size when the controlling window resizes the source.
   */
  observedSize: Grid;
}

function isObserved(session: TerminalSession): session is ObservedTerminalSession {
  return "observedSize" in session && session.observedSize !== undefined;
}

export interface TerminalViewProps {
  /** Native session transport. The built-in shell transport stays disabled. */
  session?: TerminalSession;
  /** Base URL of the sidecar. */
  apiUrl: string;
  /** Bearer token for authentication. */
  token: string;
  /** xterm color theme override. */
  theme?: Partial<TerminalTheme>;
  /** Title shown in the welcome box. Default: "Terminal". */
  title?: string;
  /** Subtitle shown in the welcome box. Default: "Connected to PTY session". */
  subtitle?: string;
  /** @deprecated No longer used — the PTY provides its own prompt. */
  prompt?: string;
  /**
   * Monospace font size in CSS pixels. Default 13. Changing it updates
   * the live terminal and refits so xterm recomputes cols/rows from the
   * new measured cell size instead of re-creating the terminal (which
   * would drop scrollback).
   */
  fontSize?: number;
  /** Whether the terminal tab is currently active and visible. */
  isActive?: boolean;
  /**
   * Stable id reused across remounts so the sidecar restores the same
   * PTY session instead of spawning a fresh shell. Omit for a new
   * session per mount.
   */
  connectionId?: string;
  /** Exact incarnation issued for an interactive agent session. */
  incarnationId?: string;
  /** Write claim for the exact interactive agent session. */
  control?: AgentInteractiveSessionControlClaim;
  /**
   * Finds this terminal on its own host, so its keys skip the proxies in front
   * of `apiUrl`, which stays the way in when the host cannot be reached.
   */
  direct?: DirectTerminal;
  /** Told whether the terminal has a live connection, at first and at each change. */
  onConnectionChange?: (connected: boolean) => void;
}

// ---------------------------------------------------------------------------
// Default theme
// ---------------------------------------------------------------------------

export const DEFAULT_TERMINAL_THEME: TerminalTheme = {
  background: "#0c0c0e",
  foreground: "#d4d4d8",
  cursor: "#34d399",
  cursorAccent: "#0c0c0e",
  selectionBackground: "#7c3aed33",
  selectionForeground: "#d4d4d8",
  black: "#18181b",
  red: "#ef4444",
  green: "#34d399",
  yellow: "#fbbf24",
  blue: "#60a5fa",
  magenta: "#a78bfa",
  cyan: "#22d3ee",
  white: "#d4d4d8",
  brightBlack: "#52525b",
  brightRed: "#f87171",
  brightGreen: "#6ee7b7",
  brightYellow: "#fde68a",
  brightBlue: "#93c5fd",
  brightMagenta: "#c4b5fd",
  brightCyan: "#67e8f9",
  brightWhite: "#fafafa",
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

let softwareDrawn: boolean | undefined;

/** Without a GPU the browser draws WebGL on the CPU, slower than the DOM. The
 *  answer holds for the page, and asking takes a WebGL context of its own. */
function drawsInSoftware(): boolean {
  if (softwareDrawn !== undefined) return softwareDrawn;
  const gl = document.createElement("canvas").getContext("webgl2");
  const names = gl?.getExtension("WEBGL_debug_renderer_info");
  const renderer = names ? String(gl?.getParameter(names.UNMASKED_RENDERER_WEBGL)) : "";
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  softwareDrawn = /swiftshader|llvmpipe|software|basic render/i.test(renderer);
  return softwareDrawn;
}

// The terminal parses the first write after a key at once and draws it in the
// next frame, so output goes straight to it. An observer also replays the
// source's resizes: it waits for the parser before it changes the grid.
function terminalWriter(term: Terminal, observing: boolean) {
  type Batch = { grid?: Grid; chunks: string[] };
  const queue: Batch[] = [];
  let writing = false;
  let disposed = false;

  function flush() {
    while (!disposed && !writing) {
      const batch = queue.shift();
      if (!batch) return;
      const { grid, chunks } = batch;
      if (grid && (term.cols !== grid.cols || term.rows !== grid.rows)) {
        term.resize(grid.cols, grid.rows);
      }
      if (!chunks.length) continue;
      writing = true;
      term.write(chunks.join(""), () => {
        writing = false;
        flush();
      });
    }
  }

  return {
    enqueue(data: string, grid?: Grid) {
      if (!observing) {
        if (data) term.write(data);
        return;
      }
      if (!data && !grid) return;
      let last = queue[queue.length - 1];
      if (!last || (grid && (grid.cols !== last.grid?.cols || grid.rows !== last.grid?.rows))) {
        if (last && !last.chunks.length) queue.pop();
        last = { grid, chunks: [] };
        queue.push(last);
      }
      if (data) last.chunks.push(data);
      flush();
    },
    dispose() {
      disposed = true;
      queue.length = 0;
    },
  };
}

export default function TerminalView({
  session,
  apiUrl,
  token,
  theme,
  isActive = true,
  connectionId,
  incarnationId,
  control,
  direct,
  onConnectionChange,
  fontSize = 13,
}: TerminalViewProps) {
  const resolvedTheme = useMemo(
    () => ({ ...DEFAULT_TERMINAL_THEME, ...theme }),
    [theme],
  );

  // Reject non-positive / non-finite sizes (0, negative, NaN, Infinity)
  // before they reach xterm — those produce broken cell measurements and
  // an unusable terminal, and fall back to the default. Any positive
  // finite size is passed through; callers clamp their own upper bound.
  const resolvedFontSize =
    Number.isFinite(fontSize) && fontSize > 0 ? fontSize : 13;

  // Read at terminal-creation time only. Kept in a ref so a fontSize
  // change does not land in the creation effect's dependency array and
  // re-create the terminal — live updates are applied by the dedicated
  // effect below, mirroring how the theme is updated in place.
  const fontSizeRef = useRef(resolvedFontSize);
  fontSizeRef.current = resolvedFontSize;

  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);

  const writer = useRef<ReturnType<typeof terminalWriter> | null>(null);
  const replay = useRef(replayWindow());
  const onReplay = useCallback(() => {
    replay.current.open();
    writer.current?.enqueue("\x1bc");
  }, []);
  const onData = useCallback((data: string, grid?: Grid) => {
    writer.current?.enqueue(data, grid);
    replay.current.arrived((act) => (termRef.current ? termRef.current.write("", act) : act()));
  }, []);

  const usesCallerSession = session !== undefined;
  const shellSession = usePtySession({
    enabled: !usesCallerSession,
    apiUrl,
    token,
    onData,
    connectionId,
    incarnationId,
    control,
    direct,
    onReplay,
  });
  const { isConnected, error, waiting, inputLost, sendCommand, resizeTerminal, reconnect } =
    session ?? shellSession;
  useEffect(() => {
    onConnectionChange?.(isConnected);
  }, [isConnected, onConnectionChange]);
  const subscribeData = session?.subscribeData;
  const grid = session && isObserved(session) ? session.observedSize : undefined;
  const observing = grid !== undefined;
  const { cols, rows } = grid ?? {};
  const viewport = useRef<HTMLDivElement>(null);
  const { following } = useFollowTail(viewport, {
    identity: observing ? subscribeData : undefined,
    follow: observing,
    requireScrollInput: true,
  });
  // Start at the source size even on synchronous replay. Resize in place after mount.
  const source = useRef(grid);
  source.current = grid;

  // Mouse-tracking TUIs cancel wheel events inside xterm, even if its custom
  // handler declines them. Keep the browser's native pan on the outer viewport.
  useEffect(() => {
    const pane = viewport.current;
    if (!observing || !pane) return;
    const pan = (event: WheelEvent) => {
      const term = termRef.current;
      // Let xterm scroll the normal buffer when the source fits. Its
      // alternate buffer has no history, so the outer pane handles panning.
      if (!event.deltaX && pane.scrollHeight <= pane.clientHeight &&
          term?.buffer.active.baseY && term.modes.mouseTrackingMode === "none") return;
      if (event.deltaY < 0) following.current = false;
      event.stopPropagation();
    };
    pane.addEventListener("wheel", pan, { capture: true, passive: true });
    return () => pane.removeEventListener("wheel", pan, true);
  }, [observing, following]);

  // Initialize xterm
  useEffect(() => {
    if (!containerRef.current) return;

    const term = new Terminal({
      ...(source.current && { cols: source.current.cols, rows: source.current.rows }),
      disableStdin: observing,
      theme: resolvedTheme,
      fontFamily: '"JetBrains Mono", "Fira Code", "Cascadia Code", Menlo, monospace',
      fontSize: fontSizeRef.current,
      lineHeight: 1.4,
      cursorBlink: !observing,
      cursorStyle: "bar",
      scrollback: 5000,
      allowProposedApi: true,
    });

    const fitAddon = new FitAddon();
    const webLinksAddon = new WebLinksAddon();

    term.loadAddon(new UnicodeGraphemesAddon());
    term.unicode.activeVersion = '15-graphemes';
    term.loadAddon(fitAddon);
    term.loadAddon(webLinksAddon);
    // OSC 52: a program's own copy key, such as "c to copy" at an agent's
    // sign-in link. Only while the person is acting, so replayed scrollback and
    // background output leave their clipboard alone. A read ("?") never
    // decodes, so the clipboard stays unreadable to the shell.
    term.parser.registerOscHandler(52, (data) => {
      const copied = decodeCopy(data);
      if (copied && !observing && navigator.userActivation?.isActive)
        navigator.clipboard?.writeText(copied).catch(console.error);
      return true;
    });
    term.open(containerRef.current);

    // Try to enable GPU-accelerated rendering. xterm falls back to its
    // DOM renderer if the addon throws (no WebGL context, headless
    // test environment, etc.) OR the package is not installed at all
    // (true optional peer). Context loss disposes the addon and lets
    // xterm fall back live, rather than leaving the terminal frozen.
    //
    // The dynamic import keeps `@xterm/addon-webgl` out of the static
    // import graph so a consumer who skips installing the package
    // does not crash the whole module at load time. `webglCancelled`
    // is a flag the cleanup below flips so a late-resolving import
    // doesn't attach a renderer to a disposed terminal.
    let webglAddon: WebglAddonType | null = null;
    let webglCancelled = false;
    void (async () => {
      try {
        if (drawsInSoftware()) return;
        const mod = await import("@xterm/addon-webgl");
        if (webglCancelled) return;
        try {
          const addon = new mod.WebglAddon();
          addon.onContextLoss(() => {
            webglAddon?.dispose();
            webglAddon = null;
          });
          // Track before loadAddon so a thrown attach (rare but
          // theoretically possible if xterm rejects the addon) still
          // gets cleaned up by the dispose path on unmount.
          webglAddon = addon;
          term.loadAddon(addon);
        } catch {
          // No WebGL context (headless / blocked GPU). xterm's
          // default renderer takes over silently.
        }
      } catch {
        // Package not installed — not an error, fall through to the
        // default renderer.
      }
    })();

    termRef.current = term;
    writer.current = terminalWriter(term, observing);
    fitAddonRef.current = fitAddon;

    // We now use a React-rendered glassmorphic overlay for the welcome message instead of term.writeln

    const echo = observing ? null : localEcho(term, containerRef.current);
    term.onData((data) => {
      if (observing) return;
      if (replay.current.answers(data)) return;
      echo?.typed(data);
      sendCommand(data).catch((err) => {
        termRef.current?.writeln(
          `\r\n\x1b[31m${err instanceof Error ? err.message : 'Send failed'}\x1b[0m`,
        );
      });
    });

    // A local font or container change never changes the owner's grid.
    let observer: ResizeObserver | undefined;
    let fitFrame: number | undefined;
    if (!observing) {
      term.onResize(({ cols, rows }) => {
        resizeTerminal(cols, rows).catch(console.error);
      });
      observer = new ResizeObserver(() => {
        if (fitFrame !== undefined) cancelAnimationFrame(fitFrame);
        fitFrame = requestAnimationFrame(() => {
          // Behind another tab it has no size. Fitting it to that would leave it
          // scrolled up when it is shown again, no longer following its output.
          if (containerRef.current?.clientWidth) fitAddon.fit();
        });
      });
      observer.observe(containerRef.current);
    }

    return () => {
      // Block a late-resolving WebGL import from attaching a renderer
      // to the about-to-be-disposed terminal. If the import already
      // resolved, `webglAddon` holds the addon and the dispose call
      // below tears it down.
      webglCancelled = true;
      observer?.disconnect();
      if (fitFrame !== undefined) cancelAnimationFrame(fitFrame);
      echo?.dispose();
      writer.current?.dispose();
      writer.current = null;
      webglAddon?.dispose();
      term.dispose();
      termRef.current = null;
      fitAddonRef.current = null;
    };
  }, [sendCommand, resizeTerminal, observing]);

  useEffect(() => {
    if (cols !== undefined && rows !== undefined) writer.current?.enqueue("", { cols, rows });
  }, [cols, rows]);

  // A synchronous replay must find its writer already installed.
  useEffect(() => subscribeData?.(onData), [subscribeData, onData, sendCommand, resizeTerminal, observing]);

  // Update theme without re-creating the terminal
  useEffect(() => {
    if (termRef.current) {
      termRef.current.options.theme = resolvedTheme;
    }
  }, [resolvedTheme]);

  // Update font size in place and refit. xterm derives cell metrics
  // (and therefore cols/rows) from the font size, so the fit must run
  // after the option changes to keep wrapping and box-drawing aligned.
  // The deferred fit is canceled on unmount (and before a newer change
  // supersedes it), matching the write-coalescing rAF above, so a
  // pending fit never fires against a disposed addon.
  useEffect(() => {
    const term = termRef.current;
    if (!term || term.options.fontSize === resolvedFontSize) return;
    term.options.fontSize = resolvedFontSize;
    if (observing) return;
    const rafId = requestAnimationFrame(() => fitAddonRef.current?.fit());
    return () => cancelAnimationFrame(rafId);
  }, [resolvedFontSize, observing]);

  // Synchronize size with sidecar once connected to trigger SIGWINCH
  useEffect(() => {
    if (!observing && isConnected && termRef.current) {
      resizeTerminal(termRef.current.cols, termRef.current.rows).catch(console.error);
      if (isActive) {
        termRef.current.focus();
      }
    }
  }, [isConnected, resizeTerminal, isActive, observing]);

  // Handle visibility changes from tab switches
  useEffect(() => {
    if (!observing && isActive && termRef.current && fitAddonRef.current) {
      // After the click that showed this terminal, which moves focus itself.
      const frame = requestAnimationFrame(() => {
        fitAddonRef.current?.fit();
        termRef.current?.focus();
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [isActive, observing]);

  return (
    <div 
      className="relative h-full w-full group cursor-text"
      ref={observing ? viewport : undefined}
      onClick={observing ? undefined : () => termRef.current?.focus()}
      style={observing ? { overflow: "auto", backgroundColor: resolvedTheme.background, overscrollBehavior: "contain" } : undefined}
    >
      <div
        ref={containerRef}
        className="h-full w-full overflow-hidden relative z-0"
        style={observing
          ? { width: "max-content", height: "max-content", minWidth: "100%", minHeight: "100%" }
          : { backgroundColor: resolvedTheme.background }}
      />

      <ConnectionState connected={isConnected} error={error} waiting={waiting} retry={reconnect} />
      {inputLost && (
        <p role="alert" className="absolute left-3 top-3 z-10 rounded-md bg-surface-container-highest px-2.5 py-1 text-[13px] text-foreground">
          Some of what you typed did not arrive. Check the line before you press Enter.
        </p>
      )}
    </div>
  );
}
