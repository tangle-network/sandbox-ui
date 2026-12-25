import type { AgentInteractiveSessionControlClaim } from '@tangle-network/agent-interface';
import { useState, useEffect, useRef, useCallback } from 'react';
import { terminalRefusal } from './refusal-words';
import { type InputBatch, postInput, SentInput } from './sent-input';
import { useOpeningNotice } from './use-opening-notice';
import {
  DIRECT_WITHIN_MS,
  type DirectTerminal,
  refuseAddress,
  type Way,
  terminalSocket,
} from '../terminal/dial';
import {
  createHttpTerminal,
  dialEitherWay,
  initFrame,
  NotAnswering,
  readFrame,
  readTerminalStream,
  renewBeforeExpiry,
  restoreConnection,
} from './pty-connection';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface UsePtySessionOptions {
  /** Disable the built-in shell transport when a caller supplies a session. */
  enabled?: boolean;
  /** Base URL of the sidecar (e.g. "http://localhost:9100"). */
  apiUrl: string;
  /** Bearer token for authentication. */
  token: string;
  /** Called with raw PTY output (may contain ANSI escape codes). */
  onData: (data: string) => void;
  /**
   * Stable id identifying this terminal connection to the sidecar.
   * Reused on every connect/reconnect so the sidecar restores the same
   * PTY session (within its reconnect window) instead of spawning a
   * fresh shell. When omitted, a random id is generated per connect —
   * so the session does not survive a remount.
   */
  connectionId?: string;
  /**
   * Exact incarnation issued for an interactive agent session. When present,
   * it must be sent with `control` on every WebSocket init frame.
   */
  incarnationId?: string;
  /** Write claim for the exact interactive agent session. */
  control?: AgentInteractiveSessionControlClaim;
  /**
   * Finds the terminal on its own host, past the proxies in front of `apiUrl`.
   * Used for a shell with a stable `connectionId`; `apiUrl` stays the way in
   * when it answers nothing or the host cannot be reached.
   */
  direct?: DirectTerminal;
  /**
   * Called before the box sends again everything this terminal has shown: the
   * output that follows is old, and starts from an empty screen.
   */
  onReplay?: () => void;
}

export interface UsePtySessionReturn {
  /** Whether the underlying transport is connected and receiving data. */
  isConnected: boolean;
  /** Connection or API error, if any. */
  error: string | null;
  /** Why a terminal that is still opening takes long, or null. */
  waiting?: string | null;
  /** Something typed did not reach the shell, or may not have. True for a while. */
  inputLost?: boolean;
  /** Send a command to the PTY session. */
  sendCommand: (command: string) => Promise<void>;
  /** Safely resize the remote PTY. */
  resizeTerminal: (cols: number, rows: number) => Promise<void>;
  /** Tear down and reconnect. */
  reconnect: () => void;
}

// ---------------------------------------------------------------------------
// Input queue
// ---------------------------------------------------------------------------

function createEmptyBatch(): InputBatch {
  return { data: '', waiters: [] };
}

// ---------------------------------------------------------------------------
// WebSocket transport
// ---------------------------------------------------------------------------

/**
 * Time we wait for the terminal WebSocket to reach server-confirmed READY
 * before falling back to the HTTP+SSE transport. The cold terminal-WS
 * upgrade can traverse several proxy hops (browser → app worker → sandbox
 * edge → orchestrator dial → host-agent → sidecar) and take a few seconds
 * to establish; the budget must cover the full OPEN → init → ready exchange
 * so the direct WS path wins instead of dropping through to the fallback
 * dial on a cold connect.
 */
const WS_READY_TIMEOUT_MS = 10000;
/** How long the person is told that something typed was lost. */
const INPUT_LOST_FOR_MS = 15_000;

/** The size a new terminal starts its shell at: that of the last one fitted. */
const lastGrid = { cols: 80, rows: 24 };

function createTerminalConnectionId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return `terminal-${cryptoApi.randomUUID()}`;
  }
  return `terminal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function interactiveIdentityKey(
  incarnationId: string | undefined,
  control: AgentInteractiveSessionControlClaim | undefined,
): string {
  if (incarnationId === undefined && control === undefined) return 'plain';
  if (incarnationId === undefined || control === undefined) {
    return `incomplete:${incarnationId ?? ''}`;
  }
  return [
    incarnationId,
    control.refDigest,
    String(control.generation),
    control.leaseId,
    control.holderId,
    control.expiresAt,
  ].join('\0');
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * Manages a PTY session against the sidecar terminal API.
 *
 * Transport:
 *   1. Try the current sidecar WebSocket contract directly:
 *      GET /terminals/:id/ws, then send `{"type":"init",...}`.
 *      - Server → client: BINARY frames carrying PTY output; TEXT frames
 *        carrying lifecycle/control messages.
 *      - Client → server: TEXT frames carrying JSON input/resize messages.
 *   2. If direct WS does not reach server `ready` within
 *      WS_READY_TIMEOUT_MS, or it errors before ready, fall back to the older
 *      terminal contract:
 *      - POST /terminals creates the session.
 *      - GET /terminals/:id/ws tries the older WS transport.
 *      - GET /terminals/:id/stream (SSE for output)
 *      - POST /terminals/:id/input (one batched POST at a time)
 *      - PATCH /terminals/:id (resize)
 *   3. DELETE /terminals/:id closes sessions created by the older REST API.
 *
 * The WS path eliminates the per-keystroke HTTP round-trip that
 * dominates typing latency through edge proxies; the HTTP+SSE path is
 * preserved as a fallback so the hook keeps working against
 * deployments that have not yet shipped the WS endpoint.
 */
export function usePtySession({
  enabled = true,
  apiUrl,
  token,
  onData,
  connectionId: providedConnectionId,
  incarnationId,
  control,
  direct,
  onReplay,
}: UsePtySessionOptions): UsePtySessionReturn {
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { waiting, opening, unanswered } = useOpeningNotice(isConnected || error !== null);

  const [inputLost, setInputLost] = useState(false);
  useEffect(() => {
    if (!inputLost) return;
    const timer = setTimeout(setInputLost, INPUT_LOST_FOR_MS, false);
    return () => clearTimeout(timer);
  }, [inputLost]);

  const sessionIdRef = useRef<string | null>(null);
  // Monotonic token bumped once per `connect()` call. Each cycle captures
  // its value and bails when it no longer matches, so a superseded cycle
  // stops instead of running the fallback. This must NOT key off the
  // connection id: a caller-supplied stable `connectionId` is identical
  // across concurrent cycles (StrictMode double-invoke, token refresh
  // mid-handshake), so an id comparison cannot tell cycles apart.
  const connectGenRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const retryCountRef = useRef(0);
  const mountedRef = useRef(true);
  const onDataRef = useRef(onData);
  const onReplayRef = useRef(onReplay);
  const directRef = useRef(direct);
  // Latest token, read at dial/request time. Kept in a ref — NOT a
  // dependency — so a freshly minted token (the connection endpoint
  // mints a new one on every call, incl. the dev double-invoke and the
  // periodic refresh) does not re-run the connect effect and tear down
  // a live/connecting socket. The token only matters at handshake time.
  const tokenRef = useRef(token);
  const incarnationIdRef = useRef(incarnationId);
  const controlRef = useRef(control);
  const exactAttachRequiredRef = useRef(
    incarnationId !== undefined || control !== undefined,
  );
  const connectStreamRef = useRef<((sessionId: string) => Promise<void>) | null>(null);
  const restoreRef = useRef<(() => void) | null>(null);
  const silentRef = useRef<() => void>(() => {});
  const [sent] = useState(() => new SentInput(() => silentRef.current()));
  /** The box confirms what it types; one from before 25 December 2026 does not. */
  const receiptsRef = useRef(false);
  const connectRef = useRef<(() => void) | null>(null);
  const dialRef = useRef<(connectionId: string, gen: number) => Promise<boolean>>(
    async () => false,
  );
  const shouldDeleteSessionRef = useRef(false);
  const transportReadyRef = useRef(false);
  // A protocol violation must not fall through to a different transport or
  // start an automatic reconnect loop. The caller can explicitly reconnect
  // after the server and client protocol versions have been reconciled.
  const protocolFailureRef = useRef(false);
  const colsRef = useRef(lastGrid.cols);
  const rowsRef = useRef(lastGrid.rows);

  // Active WebSocket, if the WS transport won the race in `connect`.
  // Null when running on the SSE+POST fallback.
  const wsRef = useRef<WebSocket | null>(null);

  // Tracks the in-flight handshake so cleanup can abort a CONNECTING
  // socket. `wsRef` only gets the socket once `onopen` fires, so
  // without a separate pending handle a prop change during the
  // handshake window leaves the socket orphaned. The orphan would
  // later complete its handshake against a session that's already
  // been DELETEd, briefly take over `wsRef` in its own `onopen`, and
  // schedule a duplicate SSE stream against the new session via its
  // eventual `onclose`.
  const pendingWsRef = useRef<WebSocket | null>(null);

  // True when a resize arrived while a WebSocket handshake was in flight.
  // That resize is not sent: the `init` frame the socket sends on open
  // carries the latest geometry, and the direct dial owns no REST session
  // to PATCH (the sidecar answers 404). The flag survives only into the
  // SSE fallback, which has no init frame and must PATCH once its stream
  // is ready.
  const geometryPendingRef = useRef(false);

  // Input serialization: at most one input dispatch is in flight per
  // session. Keystrokes that arrive while a request is in flight are
  // concatenated into `pendingBatchRef` and dispatched as a single
  // follow-up. Without this, xterm's onData fires one unordered fetch
  // per keystroke, which under modest typing speed produces >1s lag and
  // scrambled characters because (a) each POST pays the proxy/TLS
  // round-trip separately and (b) the sidecar receives the N concurrent
  // requests in arrival order, not keystroke order. Coalescing collapses
  // bursts into O(RTT) requests and guarantees the server sees one write
  // at a time per terminal. The same queue is reused on the WS path so
  // that a single send carries every byte that arrived during the
  // previous tick — this is mostly a noop on WS (sends are local) but
  // keeps the API contract identical across transports.
  const pendingBatchRef = useRef<InputBatch>(createEmptyBatch());
  const drainPromiseRef = useRef<Promise<void> | null>(null);
  // Session-scoped controller used to cancel in-flight input POSTs when
  // `cleanup` runs, so a batch that was swapped out of `pendingBatchRef`
  // and is awaiting its fetch does not settle invisibly to `cleanup` —
  // its waiters reject via the drain's catch path instead.
  const inputAbortRef = useRef<AbortController | null>(null);
  // Indirection ref so `connect` (declared above `ensureDrainRunning`)
  // can poke the input queue once the sessionId lands, without forcing
  // `ensureDrainRunning` into `connect`'s dep array — which would churn
  // the `useEffect` that owns terminal creation.
  const ensureDrainRunningRef = useRef<(() => void) | null>(null);

  const rejectPendingInput = useCallback((reason: string) => {
    const batch = pendingBatchRef.current;
    pendingBatchRef.current = createEmptyBatch();
    if ((batch.data || sent.size > 0) && mountedRef.current) setInputLost(true);
    const err = new Error(reason);
    sent.loseAll(err);
    for (const w of batch.waiters) w.reject(err);
  }, [sent]);

  // -- Abort SSE stream only (does NOT delete the terminal session) ----------

  const abortStream = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = undefined;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  const closeWs = useCallback(() => {
    // Tear down both the active OPEN socket (in `wsRef`) AND any
    // socket still handshaking (in `pendingWsRef`). Closing during
    // CONNECTING aborts the handshake so the orphan never reaches
    // `onopen`; the matching identity-checked clear in the handlers
    // below ensures a late event from this WS no longer mutates
    // shared state.
    const active = wsRef.current;
    if (active) {
      wsRef.current = null;
      try {
        active.close();
      } catch {
        // Older Safari throws if close() races a connection failure;
        // the socket is already gone in that case so swallow.
      }
    }
    const pending = pendingWsRef.current;
    if (pending) {
      pendingWsRef.current = null;
      try {
        pending.close();
      } catch {
        // already gone
      }
    }
  }, []);

  // -- Full cleanup: abort transports + delete terminal session --------------

  const cleanup = useCallback((keepInput = false) => {
    abortStream();
    closeWs();
    // Abort any in-flight input POST. Its waiters are not visible to
    // `rejectPendingInput` (they live on a batch the drain loop already
    // swapped out of `pendingBatchRef`), so without this they would
    // settle based on a response that is no longer meaningful once the
    // session has been deleted.
    if (inputAbortRef.current) {
      inputAbortRef.current.abort();
      inputAbortRef.current = null;
    }
    transportReadyRef.current = false;
    geometryPendingRef.current = false;
    if (sessionIdRef.current) {
      const sid = sessionIdRef.current;
      const shouldDeleteSession = shouldDeleteSessionRef.current;
      sessionIdRef.current = null;
      shouldDeleteSessionRef.current = false;
      if (shouldDeleteSession) {
        fetch(`${apiUrl}/terminals/${sid}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${tokenRef.current}` },
          credentials: 'include',
        }).catch(() => {});
      }
    }
    // Reject any keystrokes that were buffered waiting for a session.
    // Without this, waiters enqueued between `connect` starting and
    // `cleanup` running would stay pending indefinitely. A connection that is
    // being restored keeps them: its shell is still there to take them.
    if (!keepInput) rejectPendingInput('Terminal session is not connected');
    setIsConnected(false);
  }, [apiUrl, abortStream, closeWs, rejectPendingInput]);

  // -- Try WebSocket transport ------------------------------------------------
  //
  // Resolves with `true` only after the server sends `ready` and the WS is
  // driving input/output for the session, or `false` if the WS could not be
  // constructed, failed before ready, or did not become ready before
  // WS_READY_TIMEOUT_MS elapsed. The caller falls back to SSE+POST when
  // this returns `false`, unless the server reported a protocol failure.

  const connectWs = useCallback((
    sessionId: string,
    options: { initOnOpen?: boolean; way?: Way; ready?: WebSocket } = {},
  ): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      if (typeof WebSocket === 'undefined') {
        resolve(false);
        return;
      }
      // Starting a plain shell during upgrade removes the init-frame round trip.
      // Exact interactive sessions must authenticate their control claim in init.
      // Input that waits is for the shell it was typed into: a dial that starts a
      // new one would make the box say that it is still there.
      const plain = options.initOnOpen && !exactAttachRequiredRef.current && sent.size === 0;
      const given = options.ready ?? options.way?.socket;
      const ws =
        given ??
        terminalSocket(
          apiUrl,
          sessionId,
          tokenRef.current,
          plain ? { cols: colsRef.current, rows: rowsRef.current } : undefined,
        );
      if (!ws) {
        resolve(false);
        return;
      }
      ws.binaryType = 'arraybuffer';
      // Register the handshaking socket so a prop-change-driven
      // `cleanup()` can abort it before it ever reaches `onopen`.
      // The slot is identity-checked when later events fire so a WS
      // that's been displaced by a newer connectWs call cannot clear
      // the new WS's pending entry.
      pendingWsRef.current = ws;

      const isCurrentSocket = () =>
        wsRef.current === ws || pendingWsRef.current === ws;

      let opened = false;
      let settled = false;
      const settle = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(handshakeTimer);
        resolve(ok);
      };

      const handshakeTimer = setTimeout(() => {
        // The WS did not complete the full OPEN → init → ready handshake.
        // Kill the socket so it cannot race the SSE fallback, then surrender.
        try {
          ws.close();
        } catch {
          // already gone
        }
        settle(false);
      }, options.way?.host ? DIRECT_WITHIN_MS : WS_READY_TIMEOUT_MS);

      const failProtocol = (message: string) => {
        protocolFailureRef.current = true;
        transportReadyRef.current = false;
        if (wsRef.current === ws) wsRef.current = null;
        setIsConnected(false);
        setError(message);
        rejectPendingInput(message);
        try {
          ws.close();
        } catch {
          // already gone
        }
        settle(false);
      };

      const onOpen = () => {
        opened = true;
        // If `pendingWsRef` no longer points at us, this WS was
        // cleaned up while handshaking and a newer connect cycle has
        // taken over. Spec-compliant runtimes don't fire `onopen`
        // after a CONNECTING-time `close()`, but treat it as
        // defense-in-depth: never let an orphan handshake overwrite
        // the active wsRef or flip `isConnected` on the new
        // transport's behalf.
        if (pendingWsRef.current !== ws || !mountedRef.current) {
          try {
            ws.close();
          } catch {
            // already gone
          }
          settle(false);
          return;
        }
        pendingWsRef.current = null;
        if (options.initOnOpen) {
          try {
            ws.send(initFrame({
              incarnationId: incarnationIdRef.current,
              control: controlRef.current,
              exact: exactAttachRequiredRef.current,
              cols: colsRef.current,
              rows: rowsRef.current,
            }));
            geometryPendingRef.current = false;
          } catch {
            try {
              ws.close();
            } catch {
              // already gone
            }
            settle(false);
            return;
          }
        }
        if (protocolFailureRef.current) return;
        wsRef.current = ws;
        // The connection it replaces may still hold a key; the box types it once.
        if (options.ready) sent.sendAgain(ws);
      };
      ws.onopen = onOpen;

      ws.onmessage = (ev) => {
        if (!mountedRef.current || !isCurrentSocket()) return;
        const frame = readFrame(ev.data);
        switch (frame.type) {
          case 'ready':
            // OPEN only proves that the socket exists. The server's
            // ready frame proves that init was accepted and the PTY is
            // attached. Input remains queued until this point.
            transportReadyRef.current = true;
            receiptsRef.current = frame.receipts;
            // What the last connection did not confirm goes first. A new shell
            // must not get the rest of a line meant for the one that ended.
            if (sent.size > 0 && frame.restored && frame.receipts) sent.sendAgain(ws);
            else if (sent.size > 0) {
              sent.loseAll(new Error('The shell this was typed into ended'));
              setInputLost(true);
            }
            setIsConnected(true);
            setError(null);
            retryCountRef.current = 0;
            if (frame.restored) onReplayRef.current?.();
            settle(true);
            return;
          case 'error':
            if (transportReadyRef.current) return setError(frame.message);
            if (!options.way?.host) return failProtocol(frame.message);
            // The refusal is the address's; `apiUrl` decides for the terminal.
            refuseAddress(apiUrl, sessionId);
            ws.close();
            settle(false);
            return;
          case 'received':
            if (frame.lost) {
              sent.lose(frame.key, new Error('The terminal did not take this input'));
              setInputLost(true);
            } else sent.received(frame.key);
            ensureDrainRunningRef.current?.();
            return;
          case 'resend':
            sent.resend(ws);
            return;
          case 'exit':
            transportReadyRef.current = false;
            setIsConnected(false);
            return;
          case 'broken':
            return failProtocol(frame.message);
          case 'output':
            if (frame.text) onDataRef.current(frame.text);
        }
      };

      ws.onclose = () => {
        // Identity-checked clear of the pending slot. If the slot
        // already moved on to a newer connectWs cycle (e.g. cleanup
        // ran while we were handshaking) we mustn't clobber the
        // newer WS's entry.
        if (pendingWsRef.current === ws) {
          pendingWsRef.current = null;
        }
        // Snapshot whether THIS socket is the active transport before
        // we touch any shared state. In real browsers `onclose` is
        // emitted asynchronously, so a prop change that closed this
        // WS while it was OPEN can have already advanced the hook to
        // a new session (cleanup() nulled wsRef, then a new connect()
        // populated it with a different ws). Without this snapshot
        // the orphaned `setIsConnected(false)` and reconnect-timer
        // scheduling below would corrupt the active transport's
        // state — opening a duplicate SSE stream against the new
        // session and flickering isConnected.
        const wasActive = wsRef.current === ws;
        const wasReady = wasActive && transportReadyRef.current;
        if (wasActive) {
          wsRef.current = null;
          transportReadyRef.current = false;
        }
        if (!opened) {
          // Never reached OPEN — surrender so the caller falls back.
          settle(false);
          return;
        }
        if (!wasReady) {
          // The socket opened but the server closed it before acknowledging
          // init. This is still a failed handshake, not a mid-session loss.
          settle(false);
          return;
        }
        // Lost the connection mid-session. What it did not confirm, and later
        // input, wait for the next connection. A socket that is no longer the active transport is
        // an orphan of a torn-down connect cycle and restores nothing.
        if (
          protocolFailureRef.current ||
          !wasActive ||
          !mountedRef.current
        ) return;
        setIsConnected(false);
        const sid = sessionIdRef.current;
        if (sid && shouldDeleteSessionRef.current) {
          retryTimerRef.current = setTimeout(() => {
            if (mountedRef.current && sessionIdRef.current === sid)
              connectStreamRef.current?.(sid);
          }, 1000);
        } else if (sid) restoreRef.current?.();
      };

      // A socket that is open has no `open` event left to give.
      if (given?.readyState === WebSocket.OPEN) onOpen();
      else if (given) settle(false);
      if (options.ready) settle(true);
    });
  }, [apiUrl, rejectPendingInput, sent]);

  // -- Resize over the REST contract (SSE+POST fallback only) ----------------

  const patchGeometry = useCallback(async (
    sessionId: string,
    cols: number,
    rows: number,
  ) => {
    try {
      const res = await fetch(`${apiUrl}/terminals/${sessionId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${tokenRef.current}`,
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ cols, rows }),
      });
      if (!res.ok) {
        console.error('Failed to resize terminal:', res.status);
      }
    } catch (err) {
      console.error('Failed to resize terminal', err);
    }
  }, [apiUrl]);

  // -- Connect SSE stream to an existing terminal session --------------------

  const connectStream = useCallback(async (sessionId: string) => {
    if (exactAttachRequiredRef.current) {
      throw new Error(
        'Interactive terminal requires an exact WebSocket attachment',
      );
    }
    abortStream();
    setError(null);

    try {
      const controller = new AbortController();
      abortRef.current = controller;

      const streamRes = await fetch(`${apiUrl}/terminals/${sessionId}/stream`, {
        headers: { Authorization: `Bearer ${tokenRef.current}` },
        credentials: 'include',
        signal: controller.signal,
      });

      if (!streamRes.ok || !streamRes.body) {
        const err = new Error(terminalRefusal(streamRes.status));
        (err as Error & { httpStatus?: number }).httpStatus = streamRes.status;
        throw err;
      }

      if (mountedRef.current) {
        transportReadyRef.current = true;
        setIsConnected(true);
        setError(null);
        retryCountRef.current = 0;
        ensureDrainRunningRef.current?.();
        if (geometryPendingRef.current) {
          geometryPendingRef.current = false;
          void patchGeometry(sessionId, colsRef.current, rowsRef.current);
        }
      }

      await readTerminalStream(streamRes.body, (text) => {
        if (mountedRef.current) onDataRef.current(text);
      });

      // Stream ended cleanly (server closed connection) — reconnect to existing session
      if (mountedRef.current) {
        transportReadyRef.current = false;
        setIsConnected(false);
        retryTimerRef.current = setTimeout(() => {
          if (mountedRef.current && sessionIdRef.current) {
            connectStreamRef.current?.(sessionIdRef.current);
          }
        }, 1000);
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      if (mountedRef.current) {
        const message = err instanceof Error ? err.message : 'Stream connection failed';
        setError(message);
        transportReadyRef.current = false;
        setIsConnected(false);

        // Don't retry on client errors (4xx) — they won't resolve on retry
        const httpStatus = (err as Error & { httpStatus?: number }).httpStatus;
        const is4xx = httpStatus !== undefined && httpStatus >= 400 && httpStatus < 500;
        const MAX_RETRIES = 8;
        if (!is4xx && retryCountRef.current < MAX_RETRIES) {
          const delay = Math.min(3000 * Math.pow(2, retryCountRef.current), 30000);
          retryCountRef.current++;
          retryTimerRef.current = setTimeout(() => {
            if (mountedRef.current && sessionIdRef.current) {
              connectStreamRef.current?.(sessionIdRef.current);
            }
          }, delay);
        }
      }
    }
  }, [apiUrl, abortStream, patchGeometry]);

  onDataRef.current = onData;
  onReplayRef.current = onReplay;
  directRef.current = direct;
  tokenRef.current = token;
  incarnationIdRef.current = incarnationId;
  controlRef.current = control;
  exactAttachRequiredRef.current =
    incarnationId !== undefined || control !== undefined;
  connectStreamRef.current = connectStream;
  const exactIdentityKey = interactiveIdentityKey(incarnationId, control);

  // -- Full connect: create terminal + open transport ------------------------

  const connect = useCallback(async () => {
    // What was typed while the box does not answer waits for the terminal.
    cleanup(opening());
    const myGen = ++connectGenRef.current;
    protocolFailureRef.current = false;
    retryCountRef.current = 0;
    setError(null);

    if (
      exactAttachRequiredRef.current &&
      (!incarnationIdRef.current || !controlRef.current)
    ) {
      setError('Interactive terminal identity is incomplete');
      return;
    }

    try {
      // Reuse the caller-supplied stable id when present so the sidecar
      // restores the same PTY across remounts; otherwise mint a throwaway
      // id (session does not survive a remount).
      const connectionId = providedConnectionId ?? createTerminalConnectionId();
      if (!mountedRef.current) return;
      sessionIdRef.current = connectionId;
      shouldDeleteSessionRef.current = false;
      transportReadyRef.current = false;
      inputAbortRef.current = new AbortController();

      const directWsOk = await dialRef.current(connectionId, myGen);
      if (!mountedRef.current || connectGenRef.current !== myGen) return;
      if (protocolFailureRef.current) return;

      ensureDrainRunningRef.current?.();

      if (directWsOk) {
        return;
      }

      if (exactAttachRequiredRef.current) {
        throw new Error(
          'Interactive terminal WebSocket attach failed; exact identity was not accepted',
        );
      }

      sessionIdRef.current = null;
      transportReadyRef.current = false;
      if (inputAbortRef.current) {
        inputAbortRef.current.abort();
        inputAbortRef.current = null;
      }

      const sessionId = await createHttpTerminal(apiUrl, tokenRef.current, {
        cols: colsRef.current,
        rows: rowsRef.current,
      });
      geometryPendingRef.current = false;

      if (!mountedRef.current) return;
      sessionIdRef.current = sessionId;
      shouldDeleteSessionRef.current = true;
      transportReadyRef.current = false;
      // Paired with the abort in `cleanup`. Lives for the duration of
      // the session so any input POST issued by the drain loop is
      // cancellable synchronously with session teardown.
      inputAbortRef.current = new AbortController();

      // Try the WebSocket transport first. Falls back to SSE+POST if
      // the WS does not open quickly — the existing input queue keeps
      // any keystrokes already buffered from being lost in the swap.
      // `initOnOpen` is required: the sidecar WS contract rejects any
      // first frame that is not `init`, so this dial must send it too.
      const wsOk = await connectWs(sessionId, { initOnOpen: true });
      // Bail if the hook unmounted OR a newer connect cycle has taken
      // over. Without this supersession check, a stale connect would
      // fall through to `connectStream(sessionId)` against a session
      // that's already been DELETEd, opening an SSE stream that briefly
      // competes with the new transport.
      if (!mountedRef.current || connectGenRef.current !== myGen) return;
      if (protocolFailureRef.current) return;

      // Flush any keystrokes that arrived between mount and now. They
      // were accepted into `pendingBatchRef` but the drain loop exited
      // early because sessionIdRef was still null. Runs for both
      // transports; the drain checks readyState to pick its dispatch.
      ensureDrainRunningRef.current?.();

      if (wsOk) {
        // WS is now driving I/O. Don't open the SSE stream — the WS
        // delivers output directly via onmessage. If the WS later drops
        // mid-session, its onclose schedules a reconnect that goes
        // through the SSE path so we degrade gracefully on flaky links.
        return;
      }

      await connectStream(sessionId);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      if (!mountedRef.current || connectGenRef.current !== myGen) return;
      const again =
        err instanceof NotAnswering
          ? unanswered(() => connectRef.current?.(), err)
          : undefined;
      if (again !== undefined) {
        retryTimerRef.current = again;
      } else {
        const message = err instanceof Error ? err.message : 'Terminal connection failed';
        setError(message);
        transportReadyRef.current = false;
        setIsConnected(false);
      }
    }
  }, [
    apiUrl,
    providedConnectionId,
    cleanup,
    connectWs,
    connectStream,
    exactIdentityKey,
  ]);

  connectRef.current = connect;

  // -- The two ways in, and a dropped connection ------------------------------

  const isLatest = (gen: number) =>
    mountedRef.current && connectGenRef.current === gen && !protocolFailureRef.current;

  dialRef.current = async (connectionId, gen) => {
    const direct =
      providedConnectionId && !exactAttachRequiredRef.current ? directRef.current : undefined;
    const signal = inputAbortRef.current?.signal;
    if (!signal) return false;
    const connected = await dialEitherWay({
      apiUrl,
      connectionId,
      direct,
      token: tokenRef.current,
      grid:
        exactAttachRequiredRef.current || sent.size > 0
          ? undefined
          : { cols: colsRef.current, rows: rowsRef.current },
      signal,
      connect: (way) =>
        isLatest(gen) ? connectWs(connectionId, { initOnOpen: true, way }) : Promise.resolve(false),
    });
    void renewBeforeExpiry({
      apiUrl,
      connectionId,
      direct,
      using: wsRef.current,
      grid: () => ({ cols: colsRef.current, rows: rowsRef.current }),
      take: (ready) => void connectWs(connectionId, { ready }),
    });
    return connected;
  };

  restoreRef.current = () => {
    const connectionId = sessionIdRef.current;
    if (!connectionId || !providedConnectionId) return void connect();
    let gen = 0;
    void restoreConnection({
      attempt: async () => {
        cleanup(true);
        gen = ++connectGenRef.current;
        sessionIdRef.current = connectionId;
        inputAbortRef.current = new AbortController();
        if (!(await dialRef.current(connectionId, gen))) return false;
        ensureDrainRunningRef.current?.();
        return true;
      },
      current: () => isLatest(gen),
      wait: (act, ms) => { retryTimerRef.current = setTimeout(act, ms); },
      lost: () => {
        rejectPendingInput('Terminal session is not connected');
        setError('The connection to this terminal was lost');
      },
    });
  };

  // The connection is open and confirms nothing: it is replaced like a lost one.
  silentRef.current = () => {
    if (
      !transportReadyRef.current ||
      !wsRef.current ||
      !providedConnectionId ||
      exactAttachRequiredRef.current ||
      shouldDeleteSessionRef.current
    ) return;
    setIsConnected(false);
    restoreRef.current?.();
  };

  // -- Resize terminal -------------------------------------------------------

  const resizeTerminal = useCallback(async (cols: number, rows: number) => {
    if (cols > 0) lastGrid.cols = colsRef.current = cols;
    if (rows > 0) lastGrid.rows = rowsRef.current = rows;

    const sid = sessionIdRef.current;
    if (!sid || cols <= 0 || rows <= 0) return;

    if (!transportReadyRef.current && !shouldDeleteSessionRef.current) {
      // Not ready, or being restored: the init frame carries colsRef/rowsRef,
      // the server refuses any other frame before `ready`, and there is no REST
      // session to PATCH.
      geometryPendingRef.current = true;
      return;
    }

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: 'resize', cols, rows }));
        return;
      } catch (err) {
        // Send failed (socket racing close, backpressure errored, etc.).
        // Fall through to the HTTP path so the resize is still applied.
        console.warn('Terminal resize over WS failed; falling back to HTTP', err);
      }
    }

    if (exactAttachRequiredRef.current) {
      throw new Error(
        'Interactive terminal is not attached with its exact identity',
      );
    }

    await patchGeometry(sid, cols, rows);
  }, [apiUrl, patchGeometry]);

  // -- Send command ----------------------------------------------------------
  //
  // `sendCommand` is called once per keystroke by xterm's onData handler
  // without any awaiting between calls. To prevent N concurrent dispatches
  // from racing through the network to the sidecar, we serialize dispatch
  // and coalesce any keystrokes that arrive while a request is in flight.

  // A shell attached over a WebSocket takes input there only. While that socket
  // closes, input waits for the next one: sent over HTTP it would race it.
  const canSend = useCallback(
    () =>
      Boolean(sessionIdRef.current && transportReadyRef.current) &&
      !sent.full &&
      (shouldDeleteSessionRef.current ||
        exactAttachRequiredRef.current ||
        wsRef.current?.readyState === WebSocket.OPEN),
    [sent],
  );

  const drainInputQueue = useCallback(async () => {
    while (pendingBatchRef.current.data.length > 0 || sent.size > 0) {
      const sid = sessionIdRef.current;
      if (!sid || !canSend()) {
        // Queued until `connect` attaches a shell; `cleanup` rejects it.
        return;
      }

      // WebSocket path. ws.send is synchronous, so nothing here waits: a batch
      // goes at once, and its receipt settles it. A box that gives none is
      // trusted to have what the socket took.
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        const batch = pendingBatchRef.current;
        if (batch.data.length === 0) return;
        pendingBatchRef.current = createEmptyBatch();
        if (receiptsRef.current) {
          sent.send(ws, batch);
          continue;
        }
        try {
          ws.send(JSON.stringify({ type: 'input', data: batch.data }));
          for (const w of batch.waiters) w.resolve();
        } catch (err) {
          for (const w of batch.waiters) w.reject(err);
          setInputLost(true);
        }
        continue;
      }

      if (exactAttachRequiredRef.current) {
        rejectPendingInput('Interactive terminal is not attached with its exact identity');
        return;
      }

      // HTTP fallback path: one POST at a time, and the next batch only once
      // this one is typed or given up, so nothing overtakes it.
      const signal = inputAbortRef.current?.signal;
      let next = sent.first;
      if (!next) {
        next = sent.add(pendingBatchRef.current);
        pendingBatchRef.current = createEmptyBatch();
      }
      try {
        await postInput(
          `${apiUrl}/terminals/${sid}/input`,
          () => ({
            headers: {
              Authorization: `Bearer ${tokenRef.current}`,
              'Content-Type': 'application/json',
            },
            credentials: 'include',
          }),
          next,
          receiptsRef.current,
          signal,
        );
        sent.received(next.key);
      } catch (err) {
        // `cleanup` settles or keeps what a torn-down connection still held.
        if (signal?.aborted) return;
        console.error('Failed to send command', err);
        sent.lose(next.key, err);
        setInputLost(true);
      }
    }
  }, [apiUrl, canSend, rejectPendingInput, sent]);

  const ensureDrainRunning = useCallback(() => {
    if (drainPromiseRef.current) return;
    // Wrap the drain so we can null out the slot and re-check atomically.
    // Between the drain loop observing an empty queue and the `.finally`
    // below clearing `drainPromiseRef`, a new waiter can slip in and see
    // the slot as "busy". We detect that here and restart, rather than
    // letting the waiter sit forever.
    //
    // The session/transport-ready guard prevents a microtask starvation
    // loop when `sendCommand` runs before `connect` has set the session:
    // `drainInputQueue` exits immediately (sid null), the `.finally`
    // fires as a microtask, sees pending data, and schedules another
    // `run()` — which also exits immediately, schedules another finally,
    // and so on. Each iteration enqueues a fresh microtask, starving
    // the event loop and preventing the in-flight `POST /terminals`
    // macrotask from ever being dispatched. Only restart when there is
    // actually a session to drain into; `connect` pokes
    // `ensureDrainRunningRef.current?.()` once the sessionId lands,
    // and the drain picks up the buffered keystrokes from there.
    const run = (): Promise<void> =>
      drainInputQueue().finally(() => {
        if (pendingBatchRef.current.data.length > 0 && canSend()) {
          drainPromiseRef.current = run();
        } else {
          drainPromiseRef.current = null;
        }
      });
    drainPromiseRef.current = run();
  }, [drainInputQueue, canSend]);
  ensureDrainRunningRef.current = ensureDrainRunning;

  const sendCommand = useCallback((command: string): Promise<void> => {
    return new Promise<void>((resolve, reject) => {
      // Empty payloads keep the previous contract (resolve with no
      // network traffic) and avoid churning the queue.
      if (command.length === 0) {
        resolve();
        return;
      }
      if (protocolFailureRef.current) {
        reject(new Error('Terminal protocol failure'));
        return;
      }
      pendingBatchRef.current.data += command;
      pendingBatchRef.current.waiters.push({ resolve, reject });
      ensureDrainRunning();
    });
  }, [ensureDrainRunning]);

  // -- Lifecycle -------------------------------------------------------------

  useEffect(() => {
    if (!enabled) return;
    mountedRef.current = true;
    connect();
    return () => {
      mountedRef.current = false;
      cleanup();
    };
  }, [enabled, connect, cleanup]);

  return { isConnected, error, waiting, inputLost, sendCommand, resizeTerminal, reconnect: connect };
}
