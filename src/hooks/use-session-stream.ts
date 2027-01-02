import { refusalWords } from './refusal-words';
import { errorStatus, SessionStreamError, useSessionStatus } from './session-stream-status';
import { decodePartTextFrame, PART_TEXT, PART_TEXT_SUFFIX, PartTextCoder } from '@tangle-network/agent-core/sse';
import type { ReasoningEffort } from '@tangle-network/agent-interface';
import { createParser } from 'eventsource-parser';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SessionMessage, SessionPart, TextPart, ToolPart, ReasoningPart } from '@tangle-network/ui/types';
import { useReconnect } from './use-reconnect';
import { silenceWatch } from './session-stream-silence';
import { encodeTextForWire } from './wire-encoding';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Minimal session info returned by the listing API. */
export interface SessionInfo {
  id: string;
  title: string;
  parentID?: string;
}

export interface UseSessionStreamOptions {
  /** Base URL of the session proxy (e.g. "http://localhost:9100"). */
  apiUrl: string;
  /** Bearer token for authentication. */
  token: string | null;
  /** Session ID to stream events for. */
  sessionId: string;
  /** Only connect when true. Defaults to true. */
  enabled?: boolean;
}

/**
 * Per-message overrides forwarded to the sidecar's send-message endpoint.
 * Every field is optional — omitted fields fall back to the session's
 * backend configuration. Matches `SendMessageRequestSchema` on the sidecar.
 */
export interface SendMessageOptions {
  /** Backend agent identifier override (e.g. a named opencode agent). */
  agent?: string;
  /** Per-turn model override; session backend supplies apiKey/baseUrl. */
  model?: { providerID: string; modelID: string };
  /** Per-turn system prompt override. */
  system?: string;
  /** Thinking-effort hint; the sidecar maps it to a thinking-token budget. The full canonical
   *  `ReasoningEffort` (`@tangle-network/agent-interface`) — the UI shows only the levels the
   *  selected harness/model actually supports (a capability filter), never a hard-coded subset. */
  reasoningEffort?: ReasoningEffort;
  /** A mode of the session's own agent for this turn, such as Codex's `persistent` (`harnessModesFor` in
   *  `@tangle-network/agent-interface`). A sidecar whose capabilities do not list it refuses the message. */
  harnessMode?: string;
  /** What the agent may ask the person in this turn, in place of what the session was created with. */
  interactions?: { question?: boolean; permission?: boolean; plan?: boolean };
  /** The id of the question this message answers, once the turn that asked it is over. The sidecar takes one
   *  answer to a question and refuses a later one. */
  answers?: string;
  /** Reuse this ID in the same chat only for the same request. A lost reply leaves delivery uncertain. */
  turnId?: string;
  /** Stop waiting for the HTTP reply. The server may already have accepted the turn. */
  signal?: AbortSignal;
}

/**
 * A sandbox-level condition that degrades the session without ending it.
 *
 * Distinct from `error`, which reports a turn that failed: the session here is
 * running and will answer, it is just missing something the caller asked for.
 * Reported separately so it is not cleared by the next successful turn — the
 * condition outlives the turn that revealed it.
 */
export interface SessionDegradation {
  /** Which capability is degraded. A union so this can grow without a break. */
  readonly kind: 'hub-connections';
  /** Machine-readable cause. */
  readonly reason: string;
  /** Operator/user-facing sentence, authored by the sidecar. */
  readonly message: string;
  /**
   * What the session asked for, NOT how much it lost.
   *
   * There is deliberately no count of missing integrations: the sidecar reaches
   * this state only for an attach-all request, and the call that would
   * enumerate the tenant's connections is the one that failed authentication.
   * Any number rendered here would be fabricated.
   */
  readonly requestShape: string;
}

export interface UseSessionStreamResult {
  /** All messages in the session (fetched + streaming). */
  messages: SessionMessage[];
  /** Part map: messageId → SessionPart[]. */
  partMap: Record<string, SessionPart[]>;
  /** Whether the agent is currently streaming a response. */
  isStreaming: boolean;
  /** Send a text message to the agent, with optional per-turn overrides. */
  send: (text: string, options?: SendMessageOptions) => Promise<void>;
  /** Abort the current agent execution. */
  abort: () => Promise<void>;
  /** Refetch full message history from the API. */
  refetch: () => Promise<void>;
  /** Connection or stream error, if any. */
  error: string | null;
  /** Structured API or stream error code, when available. */
  errorCode?: string | null;
  /** The stream disconnected and an automatic retry is pending or in progress. */
  reconnecting?: boolean;
  /** Whether the SSE connection is active. */
  connected: boolean;
  /**
   * The degradation currently reported for THIS session, or `null`.
   *
   * Today the only one is a Hub credential the sandbox could not present, which
   * leaves the agent with an EMPTY toolbelt while the session otherwise runs
   * normally. Without surfacing it, that state is indistinguishable to the user
   * from having connected no integrations at all — so a caller that renders a
   * transcript should render this too.
   *
   * Seeded from session status rather than derived from the live stream alone:
   * the sidecar's bus never replays, so a reload — or attaching a beat after
   * spawn — would otherwise show a normal-looking session with no tools and no
   * explanation. Live frames update it, and a recovered credential clears it.
   */
  degradation: SessionDegradation | null;
}

export { SessionStreamError } from './session-stream-status';

// ---------------------------------------------------------------------------
// API message shape (what the sidecar returns)
// ---------------------------------------------------------------------------

interface ApiMessagePart {
  type: string;
  text?: string;
  tool?: string;
  id?: string;
  state?: {
    status?: string;
    input?: unknown;
    output?: unknown;
    error?: string;
    metadata?: Record<string, unknown>;
  };
  time?: { start?: number; end?: number };
}

interface ApiMessage {
  info: { id: string; role: string; timestamp?: string };
  parts: ApiMessagePart[];
  source?: string;
}

/**
 * A message this client sent that the backend's history has not replaced yet.
 *
 * The session bus emits `message.updated` only for the assistant's reply, so a
 * user message first reaches this hook through the `session.idle` refetch —
 * after the agent has finished answering it. Echoing locally on send is what
 * puts it on screen immediately; the echo is carried here until the turn ends
 * so an unrelated refetch (a history resync, or the previous turn's refetch
 * still in flight) cannot wipe it back off.
 *
 * An echo belongs to the session that produced it, and only that session's turn
 * ending retires it — so the map is emptied whenever the hook is pointed at a
 * different session.
 */
interface PendingEcho {
  message: SessionMessage;
  parts: SessionPart[];
  canonicalMessageId?: string;
  executionId?: string;
}

interface SessionPartsState {
  values: Record<string, SessionPart[]>;
  sourceIds: Record<string, string[]>;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mapApiMessage(msg: ApiMessage, counterRef: { current: number }): { message: SessionMessage; parts: SessionPart[] } {
  const created = msg.info.timestamp ? new Date(msg.info.timestamp).getTime() : Date.now();
  const message: SessionMessage = {
    id: msg.info.id,
    role: msg.info.role as 'user' | 'assistant' | 'system',
    time: { created },
    _insertionIndex: counterRef.current++,
  };

  const parts: SessionPart[] = (msg.parts ?? []).map((p, i) => {
    if (p.type === 'tool' && p.tool) {
      return {
        type: 'tool',
        id: p.id ?? `${msg.info.id}-tool-${i}`,
        tool: p.tool,
        state: {
          status: (p.state?.status as 'pending' | 'running' | 'completed' | 'error') ?? 'completed',
          input: p.state?.input,
          output: p.state?.output,
          error: p.state?.error,
          metadata: p.state?.metadata,
          time: p.time,
        },
      } satisfies ToolPart;
    }
    if (p.type === 'reasoning') {
      return {
        type: 'reasoning',
        text: p.text ?? '',
        time: p.time,
      } satisfies ReasoningPart;
    }
    return { type: 'text', text: p.text ?? '' } satisfies TextPart;
  });

  return { message, parts };
}

interface ErrorDetails {
  code?: string;
  message?: string;
}

function readErrorDetails(value: unknown): ErrorDetails {
  if (typeof value === 'string') return { message: value };
  if (!value || typeof value !== 'object') return {};

  const record = value as Record<string, unknown>;
  const nested = readErrorDetails(record.error);
  return {
    code:
      (typeof record.code === 'string' ? record.code : undefined)
      ?? nested.code,
    message:
      (typeof record.message === 'string' ? record.message : undefined)
      ?? nested.message,
  };
}

function formatError(details: ErrorDetails, fallback: string): string {
  const message = details.message ?? fallback;
  return details.code && !message.includes(details.code)
    ? `${message} (${details.code})`
    : message;
}

async function responseError(res: Response, prefix: string): Promise<SessionStreamError> {
  let details: ErrorDetails = {};
  try {
    details = readErrorDetails(await res.json());
  } catch {
    // Some proxies return an empty or non-JSON body. The HTTP status remains
    // actionable and is never hidden behind a successful-looking result.
  }

  const code = details.code ?? `HTTP_${res.status}`;
  const fallback = `${prefix}: HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ''}`;
  return new SessionStreamError(
    code,
    (details.message && !details.code ? undefined : refusalWords(res.status, details.code))
      ?? formatError(details, fallback),
    res.status,
  );
}

async function fetchJson<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (init?.body) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, { ...init, headers: { ...headers, ...init?.headers }, credentials: 'include' });
  if (!res.ok) throw await responseError(res, 'Request failed');
  return res.json();
}

/**
 * Parse a Hub degradation payload.
 *
 * ONE rule for both halves of the same state: the `hubConnectionsDegraded`
 * field of a session status response, and the properties of a live
 * `hub.connections.degraded` frame. A live notice and the one that survives a
 * reload describe the same thing, so a payload either path rejects must be one
 * the other rejects too — otherwise a status read parses to `null` and erases
 * a notice the frame just raised.
 *
 * `message` is required. It is the only field a user reads, the producer's
 * schema makes it mandatory, and inventing prose for a payload that omits it
 * would assert a cause the sidecar never gave: `reason` is a free string, so a
 * generic "started with no integrations attached" can contradict it. A
 * partially-understood degradation is worse than none.
 *
 * Returns `null` for anything unreadable. What that MEANS is the caller's to
 * decide — an absent status field is health, an unreadable one is no evidence
 * either way.
 */
function readDegradation(raw: unknown): SessionDegradation | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.message !== 'string') return null;
  return {
    kind: 'hub-connections',
    reason: typeof record.reason === 'string' ? record.reason : 'unknown',
    message: record.message,
    requestShape: typeof record.requestShape === 'string' ? record.requestShape : 'unknown',
  };
}

/** Record that a live Hub frame has been applied for `sessionId`. */
function bumpHubFrameEpoch(epochs: Map<string, number>, sessionId: string): void {
  epochs.set(sessionId, (epochs.get(sessionId) ?? 0) + 1);
}

/**
 * Set or clear one session's entry, returning the SAME map when nothing changes.
 *
 * Identity stability matters: this map is read during render, so a new
 * reference on every no-op frame would re-render every consumer of the hook for
 * a session whose state did not move.
 */
function withDegradation(
  prev: ReadonlyMap<string, SessionDegradation>,
  sessionId: string,
  value: SessionDegradation | null,
): ReadonlyMap<string, SessionDegradation> {
  const current = prev.get(sessionId) ?? null;
  if (value === null) {
    if (current === null) return prev;
    const next = new Map(prev);
    next.delete(sessionId);
    return next;
  }
  if (
    current &&
    current.reason === value.reason &&
    current.message === value.message &&
    current.requestShape === value.requestShape
  ) {
    return prev;
  }
  return new Map(prev).set(sessionId, value);
}

// A replay starts at the turn's first frame, so it passes through states the
// page is already past. These two keep what is on screen from running backwards.
const isEarlierText = (shown: SessionPart | undefined, text: string): boolean =>
  (shown?.type === 'text' || shown?.type === 'reasoning')
  && shown.text.length > text.length
  && shown.text.startsWith(text);
const isSettled = (status: string | undefined): boolean =>
  status === 'completed' || status === 'error';

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/** The first wait after a lost stream. Each failed attempt doubles it, up to 30 s. */
export const SESSION_STREAM_RECONNECT_DELAY_MS = 1000;

/**
 * Streams chat messages from a sidecar session gateway via SSE.
 *
 * Fetches existing message history on mount, then subscribes to SSE for
 * real-time updates. Maps the sidecar's message format to agent-ui's
 * SessionMessage + partMap format.
 */
export function useSessionStream({
  apiUrl,
  token,
  sessionId,
  enabled = true,
}: UseSessionStreamOptions): UseSessionStreamResult {
  const [messages, setMessages] = useState<SessionMessage[]>([]);
  const [partsState, setPartsState] = useState<SessionPartsState>({
    values: {},
    sourceIds: {},
  });
  const partMap = partsState.values;
  const [status, updateStatus] = useSessionStatus(sessionId);
  const connected = status.connection === 'connected';
  // Keyed by session, not a single slot. Two sessions on the same container can
  // both be degraded — one slot would erase the first while its toolbelt is
  // still empty — and reading by key rather than clearing in an effect avoids
  // committing one frame of the previous session's warning against the new one,
  // which a passive effect could only do after that render was on screen.
  const [degradationBySession, setDegradationBySession] = useState<
    ReadonlyMap<string, SessionDegradation>
  >(() => new Map());
  const degradation = degradationBySession.get(sessionId) ?? null;

  const abortRef = useRef<AbortController | null>(null);
  const reconnect = useReconnect(SESSION_STREAM_RECONNECT_DELAY_MS);
  const [silence] = useState(silenceWatch);
  const activeAssistantMessageIdsRef = useRef<Set<string>>(new Set());
  const completedExecutionIdsRef = useRef<Set<string>>(new Set());
  const lastEventIdRef = useRef('');
  // A live hub frame or newer status read supersedes an in-flight seed for that session.
  const hubFrameEpochRef = useRef<Map<string, number>>(new Map());
  const seedGenerationRef = useRef<Map<string, number>>(new Map());
  // True while the live connection carries an `executionId`/`replayExecutionIds`
  // cursor. The sidecar's system-event listener returns early on such a stream,
  // so it delivers NO `hub.*` frame for that connection's whole life.
  const executionScopedStreamRef = useRef(false);
  const sessionEpoch = useRef(0);
  const insertionCounterRef = useRef(0);
  const echoCounterRef = useRef(0);
  const pendingEchoesRef = useRef<Map<string, PendingEcho>>(new Map());
  const handleSSEEventRef = useRef<((type: string, raw: Record<string, unknown>) => void) | null>(null);

  // ── Echo lifetime ───────────────────────────────────────────────────

  // Only the producing session's turn ending retires its echoes, so pointing
  // the hook at another session strands them. Dropping them on the identity
  // change is what keeps a later return to the original session from
  // re-applying an echo whose canonical copy is in the history by then.
  useEffect(() => {
    pendingEchoesRef.current.clear();
    activeAssistantMessageIdsRef.current.clear();
    completedExecutionIdsRef.current.clear();
    lastEventIdRef.current = '';
    // Invalidate outstanding admissions and history reads before another session
    // can use their execution cursor or messages, including a later visit to this ID.
    return () => { sessionEpoch.current++; };
  }, [apiUrl, sessionId]);

  // ── Fetch full message history ──────────────────────────────────────

  const refetch = useCallback(async () => {
    if (!token || !sessionId || !apiUrl) return;
    const epoch = sessionEpoch.current;
    try {
      const url = `${apiUrl}/agents/sessions/${encodeURIComponent(sessionId)}/messages?limit=200`;
      const data = await fetchJson<ApiMessage[] | { messages: ApiMessage[] }>(url, token);
      if (epoch !== sessionEpoch.current) return;
      const apiMessages = Array.isArray(data) ? data : (data.messages ?? []);

      const newMessages: SessionMessage[] = [];
      const newPartMap: Record<string, SessionPart[]> = {};

      for (const apiMsg of apiMessages) {
        const { message, parts } = mapApiMessage(apiMsg, insertionCounterRef);
        newMessages.push(message);
        newPartMap[message.id] = parts;
      }

      // History is authoritative for everything the backend has recorded, but
      // an in-flight turn's user message may not be in it yet — carry those
      // echoes across so the sender's message does not blink out mid-turn.
      // They are the newest messages by construction, hence appended last.
      const canonicalIds = new Set(newMessages.map((message) => message.id));
      const echoes = [...pendingEchoesRef.current.entries()]
        .filter(([, echo]) =>
          !echo.canonicalMessageId || !canonicalIds.has(echo.canonicalMessageId),
        )
        .map(([, echo]) => echo);

      for (const [echoId, echo] of pendingEchoesRef.current) {
        if (echo.canonicalMessageId && canonicalIds.has(echo.canonicalMessageId)) {
          pendingEchoesRef.current.delete(echoId);
        }
      }

      // A running turn is on the live stream only, until it ends.
      const running = new Set(
        [...activeAssistantMessageIdsRef.current].filter((id) => !canonicalIds.has(id)),
      );
      const keepRunning = <T,>(byMessage: Record<string, T>): Record<string, T> =>
        Object.fromEntries(Object.entries(byMessage).filter(([id]) => running.has(id)));

      setMessages((prev) => [
        ...newMessages,
        ...echoes.map((echo) => echo.message),
        ...prev.filter((message) => running.has(message.id)),
      ]);
      setPartsState((prev) => ({
        values: {
          ...newPartMap,
          ...Object.fromEntries(echoes.map((echo) => [echo.message.id, echo.parts])),
          ...keepRunning(prev.values),
        },
        sourceIds: keepRunning(prev.sourceIds),
      }));
    } catch (err) {
      if (epoch === sessionEpoch.current) updateStatus(errorStatus(err, 'Failed to fetch messages'));
    }
  }, [apiUrl, token, sessionId]);

  // ── Degradation seed ────────────────────────────────────────────────

  /**
   * Read the session's degradation back from session status.
   *
   * The sidecar's event bus is live-only and never replays, so the
   * `hub.connections.degraded` frame is gone for a client that reloads or
   * attaches after spawn — while the toolbelt stays empty. Status is the
   * durable half of the same state, and it is also what retires the notice
   * after a credential refresh.
   *
   * Failures are swallowed: this is supplementary information, and surfacing a
   * status fetch error as a session error would be worse than not showing the
   * notice. `refetch` already reports a broken session gateway.
   */
  const seedDegradation = useCallback(async () => {
    if (!token || !sessionId || !apiUrl) return;
    const epochAtRequest = hubFrameEpochRef.current.get(sessionId) ?? 0;
    const generation = (seedGenerationRef.current.get(sessionId) ?? 0) + 1;
    seedGenerationRef.current.set(sessionId, generation);
    let seeded: SessionDegradation | null;
    try {
      const url = `${apiUrl}/agents/sessions/${encodeURIComponent(sessionId)}`;
      const status = await fetchJson<{ hubConnectionsDegraded?: unknown }>(url, token);
      const field = status.hubConnectionsDegraded;
      if (field === undefined || field === null) {
        // The sidecar answered and named no degradation. That is health, and it
        // is what retires the notice after a credential refresh.
        seeded = null;
      } else {
        seeded = readDegradation(field);
        // Present, and unreadable. Not evidence of health — no evidence at all,
        // so it must not delete a notice a live frame raised.
        if (!seeded) return;
      }
    } catch {
      return;
    }
    // A live frame overtook the request. It describes a later moment than this
    // response does, so applying the seed would either resurrect a notice the
    // sidecar just retired or erase one it just raised.
    if ((hubFrameEpochRef.current.get(sessionId) ?? 0) !== epochAtRequest) return;
    // A later read for this session was issued while this one was in flight.
    // That one asked the sidecar a newer question, so this answer is stale no
    // matter which order the two responses happened to arrive in.
    if (seedGenerationRef.current.get(sessionId) !== generation) return;
    setDegradationBySession((prev) => withDegradation(prev, sessionId, seeded));
  }, [apiUrl, token, sessionId]);

  // ── SSE connection ──────────────────────────────────────────────────

  const connectSSE = useCallback(async () => {
    if (!token || !sessionId || !apiUrl || !enabled) return;

    reconnect.starting();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    let silent = false;
    silence.starting(apiUrl, () => {
      silent = true;
      controller.abort();
    });

    try {
      const eventQuery = new URLSearchParams({ sessionId, [PART_TEXT]: PART_TEXT_SUFFIX });
      const activeExecutionIds = [...activeAssistantMessageIdsRef.current];
      executionScopedStreamRef.current = activeExecutionIds.length > 0;
      if (activeExecutionIds.length === 1 && lastEventIdRef.current) {
        eventQuery.set('executionId', activeExecutionIds[0]);
      } else if (activeExecutionIds.length > 0) {
        // One EventSource cursor cannot identify a position in multiple
        // execution buffers, and a page that opened mid-turn has no cursor.
        // Ask the sidecar to replay every active turn from its beginning;
        // cumulative message snapshots are folded idempotently.
        eventQuery.set('replayExecutionIds', activeExecutionIds.join(','));
      }
      if (lastEventIdRef.current) {
        // Query cursors avoid a browser CORS preflight while preserving the
        // same resume semantics as Last-Event-ID on the sidecar.
        eventQuery.set('since', lastEventIdRef.current);
      }
      const url = `${apiUrl}/agents/events?${eventQuery.toString()}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
        credentials: 'include',
      });

      if (!res.ok) throw await responseError(res, 'Live response connection failed');
      if (controller.signal.aborted) return;
      silence.heard();
      reconnect.opened();
      updateStatus({ connection: 'connected', error: null, errorCode: null });

      // Re-read the durable degradation on every attach, not once on mount.
      // The bus is live-only, so a credential rejected while the stream was
      // down is on session status and NOWHERE else — the transcript heals
      // across an outage through `replayExecutionIds`/`since` above, and
      // without this the notice would be the one thing that does not. Called
      // directly rather than through a ref: `seedDegradation`'s deps are a
      // strict subset of this callback's, so the binding is always the one for
      // THIS attach's session. A ref holds the NEWEST callback instead, which
      // lets an attach for one session issue the read for another.
      void seedDegradation();

      const reader = res.body?.getReader();
      if (!reader) throw new Error('No response body');

      const decoder = new TextDecoder();
      const partText = new PartTextCoder();
      let parserFailure: SessionStreamError | null = null;
      const parser = createParser({
        onComment: silence.comment,
        onEvent(event) {
          silence.event(event.event);
          if (event.id) lastEventIdRef.current = event.id;
          if (!event.data) return;

          try {
            const parsed = JSON.parse(event.data) as Record<string, unknown>;
            decodePartTextFrame(partText, parsed);
            handleSSEEventRef.current?.(event.event ?? 'message', parsed);
          } catch {
            parserFailure = new SessionStreamError(
              'INVALID_SESSION_EVENT',
              'The live response stream sent malformed data.',
            );
          }
        },
        onError(parseError) {
          parserFailure = new SessionStreamError(
            'INVALID_EVENT_STREAM',
            `The live response stream could not be parsed: ${parseError.message}`,
          );
        },
      });

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        silence.heard();
        parser.feed(decoder.decode(value, { stream: true }));
        if (parserFailure) throw parserFailure;
      }

      const tail = decoder.decode();
      if (tail) parser.feed(tail);
      parser.reset({ consume: true });
      if (parserFailure) throw parserFailure;
      throw new SessionStreamError(
        'SESSION_STREAM_CLOSED',
        'The live response stream closed before the session ended. Reconnecting…',
      );
    } catch (cause) {
      const err = silent
        ? new SessionStreamError('SESSION_STREAM_SILENT', 'The live response stream went silent. Reconnecting…')
        : cause;
      if (err === cause && (controller.signal.aborted || (cause as Error).name === 'AbortError')) return;
      updateStatus({ connection: 'reconnecting', ...errorStatus(err, 'SSE connection error') });

      reconnect.after(() => void connectSSE());
    } finally {
      // A connection that replaced this one keeps its own watch.
      if (abortRef.current === controller) silence.stop();
    }
  }, [apiUrl, token, sessionId, enabled, reconnect, silence]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Joins the turn the session was already running when this page opened.
   *
   * The history holds finished turns and a plain stream starts at the present,
   * so without this the page shows the question alone, as if nothing ran.
   */
  const joinRunningTurn = useCallback(async (isCurrent: () => boolean) => {
    const url = `${apiUrl}/agents/sessions/${encodeURIComponent(sessionId)}`;
    const session = await fetchJson<{ activeExecutionId?: string | null; reconnectable?: boolean }>(url, token ?? '')
      // `refetch` reads the same gateway and reports it when it is down.
      .catch(() => null);
    const executionId = session?.reconnectable ? session.activeExecutionId : undefined;
    if (
      !executionId
      || !isCurrent()
      || executionScopedStreamRef.current
      || completedExecutionIdsRef.current.has(executionId)
    ) return;
    activeAssistantMessageIdsRef.current.add(executionId);
    updateStatus({ isStreaming: true });
    // The replay brings every part in order; one already caught live would stay first.
    setPartsState((prev) => ({
      values: { ...prev.values, [executionId]: [] },
      sourceIds: { ...prev.sourceIds, [executionId]: [] },
    }));
    await connectSSE();
  }, [apiUrl, token, sessionId, connectSSE, updateStatus]);

  // ── SSE event handler ──────────────────────────────────────────────

  const handleSSEEvent = useCallback((type: string, raw: Record<string, unknown>) => {
    // Unwrap sidecar event envelope — sidecar sends { type, properties: { info|part } }
    const envelope = raw?.properties as Record<string, unknown> | undefined;
    const props: Record<string, unknown> = envelope?.info as Record<string, unknown>
      ?? envelope?.part as Record<string, unknown>
      ?? envelope
      ?? raw;
    const associatePendingEcho = (executionId: string) => {
      for (const echo of pendingEchoesRef.current.values()) {
        if (!echo.executionId) {
          echo.executionId = executionId;
          return;
        }
      }
    };
    const retireExecution = (executionId: string): boolean => {
      if (!executionId) {
        const activeExecutionIds = [...activeAssistantMessageIdsRef.current];
        if (activeExecutionIds.length === 1) {
          return retireExecution(activeExecutionIds[0]);
        }
        if (activeExecutionIds.length > 1) {
          // An unattributed terminal cannot safely choose which concurrent
          // turn ended. Keep both live and surface the event error instead of
          // silently terminating an unrelated response.
          return true;
        }
        pendingEchoesRef.current.clear();
        return false;
      }

      completedExecutionIdsRef.current.add(executionId);
      activeAssistantMessageIdsRef.current.delete(executionId);
      for (const [echoId, echo] of pendingEchoesRef.current) {
        if (
          echo.executionId === executionId
          || (!echo.executionId && pendingEchoesRef.current.size === 1)
        ) {
          pendingEchoesRef.current.delete(echoId);
        }
      }
      return activeAssistantMessageIdsRef.current.size > 0;
    };

    if (type === 'message.updated') {
      // A new or updated message — create/update the message entry
      const id = (props.id as string) ?? (props.messageId as string) ?? '';
      const role = (props.role as string) ?? 'assistant';
      if (!id) return;

      setMessages((prev) => {
        const exists = prev.some((m) => m.id === id);
        if (exists) return prev;
        return [
          ...prev,
          {
            id,
            role: role as 'user' | 'assistant' | 'system',
            time: { created: Date.now() },
            _insertionIndex: insertionCounterRef.current++,
          },
        ];
      });

      if (role === 'assistant') {
        associatePendingEcho(id);
        if (!completedExecutionIdsRef.current.has(id)) {
          activeAssistantMessageIdsRef.current.add(id);
          updateStatus({ isStreaming: true });
        }
      }
    } else if (type === 'message.part.updated') {
      // Part events can arrive before message.updated. Their own message id is
      // authoritative; relying on a global "current message" silently drops
      // the first visible output and corrupts overlapping assistant turns.
      const msgId =
        (props.messageID as string)
        ?? (props.messageId as string)
        ?? '';
      if (!msgId) return;

      const partType = (props.type as string) ?? 'text';
      const sourcePartId =
        (props.id as string)
        ?? `${partType}-${msgId}`;
      associatePendingEcho(msgId);
      if (!completedExecutionIdsRef.current.has(msgId)) {
        activeAssistantMessageIdsRef.current.add(msgId);
        updateStatus({ isStreaming: true });
      }
      setMessages((prev) => {
        if (prev.some((message) => message.id === msgId)) return prev;
        return [
          ...prev,
          {
            id: msgId,
            role: 'assistant',
            time: { created: Date.now() },
            _insertionIndex: insertionCounterRef.current++,
          },
        ];
      });

      setPartsState((prev) => {
        const existing = prev.values[msgId] ?? [];
        const sourceIds = prev.sourceIds[msgId] ?? [];
        const updated = [...existing];
        const updatedSourceIds = [...sourceIds];
        const knownIndex = sourceIds.indexOf(sourcePartId);

        if (partType === 'text') {
          const text = (props.text as string) ?? (props.content as string) ?? '';
          const textPart: TextPart = { type: 'text', text };
          if (isEarlierText(existing[knownIndex], text)) return prev;
          if (knownIndex >= 0) {
            updated[knownIndex] = textPart;
          } else {
            updatedSourceIds.push(sourcePartId);
            updated.push(textPart);
          }
        } else if (partType === 'tool') {
          const toolId = (props.id as string) ?? (props.toolId as string) ?? sourcePartId;
          const toolName = (props.tool as string) ?? (props.name as string) ?? 'unknown';
          const state = (props.state as ToolPart['state']) ?? { status: 'running' as const };
          const shown = existing[knownIndex];
          if (shown?.type === 'tool' && isSettled(shown.state.status) && !isSettled(state.status)) return prev;
          const toolPart: ToolPart = {
            type: 'tool',
            id: toolId,
            tool: toolName,
            state: {
              status: (state.status as ToolPart['state']['status']) ?? 'running',
              input: state.input,
              output: state.output,
              error: state.error,
              metadata: state.metadata,
              time: state.time,
            },
          };
          if (knownIndex >= 0) {
            updated[knownIndex] = toolPart;
          } else {
            updatedSourceIds.push(sourcePartId);
            updated.push(toolPart);
          }
        } else if (partType === 'reasoning') {
          const text = (props.text as string) ?? '';
          const reasoningPart: ReasoningPart = { type: 'reasoning', text };
          if (isEarlierText(existing[knownIndex], text)) return prev;
          if (knownIndex >= 0) {
            updated[knownIndex] = reasoningPart;
          } else {
            updatedSourceIds.push(sourcePartId);
            updated.push(reasoningPart);
          }
        } else {
          return prev;
        }

        return {
          values: { ...prev.values, [msgId]: updated },
          sourceIds: { ...prev.sourceIds, [msgId]: updatedSourceIds },
        };
      });
    } else if (type === 'session.idle') {
      const executionId =
        (props.executionId as string)
        ?? (props.executionID as string)
        ?? '';
      const stillStreaming = retireExecution(executionId);
      updateStatus({ isStreaming: stillStreaming });
      // The turn is over, so its messages are in the backend's history now:
      // retire the echoes so the refetch below installs the canonical copies.
      // Retiring before the refetch keeps an echo created while it is in
      // flight (the composer unlocks on this event) out of the retired set.
      //
      // On an execution-scoped stream the attach seed is the ONLY way a
      // degradation can arrive, and it reads once — if the spawn records after
      // that read, nothing else on that connection will ever say so. A turn
      // ending is the moment a spawn has definitely happened, so ask again.
      //
      // Deliberately NOT done for an ordinary stream. Those receive `hub.*`
      // live, so a re-read there would buy nothing and would cost the notice:
      // a status read that comes back healthy retires it, which would put the
      // notice back on exactly the "cleared by the next successful turn"
      // footing that keeping it out of `error` exists to avoid.
      //
      // Safe as a second call site only because the seed generation discards
      // whichever read is superseded.
      if (!stillStreaming) {
        refetch();
        if (executionScopedStreamRef.current) void seedDegradation();
      }
    } else if (type === 'hub.connections.degraded') {
      // The session started with NO Hub integrations because the sandbox's Hub
      // credential was rejected. It is NOT a turn failure — the agent runs and
      // answers, just without the tenant's tools — so it must not go through
      // the turn error, which the next successful turn would clear.
      //
      // `hub.*` is a SYSTEM prefix on the sidecar: this frame is forwarded to
      // every session-filtered stream on the container, so the session it
      // arrived on says nothing about which session degraded. Attribution has
      // to come from the payload, and a frame that carries no session — an
      // older sidecar — is dropped rather than guessed at.
      const framedSessionId = typeof props.sessionId === 'string' ? props.sessionId : null;
      if (!framedSessionId) return;
      // Read by the same rule as session status, so the two paths cannot
      // disagree about what a degradation is. An unreadable frame is dropped
      // WITHOUT bumping the epoch: it names no moment worth preferring over the
      // durable copy a seed is about to deliver.
      const value = readDegradation(props);
      if (!value) return;
      bumpHubFrameEpoch(hubFrameEpochRef.current, framedSessionId);
      setDegradationBySession((prev) => withDegradation(prev, framedSessionId, value));
    } else if (type === 'hub.connections.restored') {
      // The credential came back and a later spawn attached a full toolbelt.
      // Without this the notice is an edge with no opposite edge: a false "your
      // tools are missing" would stand until the page was reloaded.
      const framedSessionId = typeof props.sessionId === 'string' ? props.sessionId : null;
      if (!framedSessionId) return;
      bumpHubFrameEpoch(hubFrameEpochRef.current, framedSessionId);
      setDegradationBySession((prev) => withDegradation(prev, framedSessionId, null));
    } else if (type === 'session.error') {
      const executionId =
        (props.executionId as string)
        ?? (props.executionID as string)
        ?? '';
      const stillStreaming = retireExecution(executionId);
      updateStatus({ isStreaming: stillStreaming });
      const details = readErrorDetails(props);
      updateStatus({ error: formatError(details, 'Agent response failed'), errorCode: details.code ?? null });
      if (!stillStreaming) refetch();
    }
  // The `hub.*` branches take their session from the FRAME, never from props,
  // which is what makes a system-broadcast frame safe to process on whichever
  // stream it lands on. The turn-lifecycle branches are the opposite and always
  // were: `refetch` and `seedDegradation` both act on the session being viewed,
  // which is the session a filtered `session.idle` can only have come from.
  }, [refetch, seedDegradation, updateStatus]);

  handleSSEEventRef.current = handleSSEEvent;

  // ── Send message ───────────────────────────────────────────────────

  /**
   * Sends the text and echoes it into the transcript immediately.
   *
   * The echo is what makes the sender's own message visible during the turn:
   * the session bus carries `message.updated` only for the assistant's reply,
   * so the user's message otherwise first surfaces in the `session.idle`
   * refetch — after the agent has finished answering it. The echo carries a
   * client-minted id and never has to agree with the backend's, because it is
   * retired wholesale when the turn ends rather than matched against a
   * canonical message.
   */
  const send = useCallback(async (text: string, options?: SendMessageOptions) => {
    if (!token || !sessionId || !apiUrl || !enabled) {
      const admissionError = new SessionStreamError(
        'CHAT_NOT_READY',
        'Chat is not ready yet. Wait for the session connection and try again.',
      );
      updateStatus({ error: admissionError.message, errorCode: admissionError.code });
      throw admissionError;
    }
    if (!connected) {
      const admissionError = new SessionStreamError(
        'CHAT_DISCONNECTED',
        'Chat is reconnecting. Your message was not sent.',
      );
      updateStatus({ error: admissionError.message, errorCode: admissionError.code });
      throw admissionError;
    }
    if (
      pendingEchoesRef.current.size > 0
      || activeAssistantMessageIdsRef.current.size > 0
    ) {
      const admissionError = new SessionStreamError(
        'CHAT_BUSY',
        'The agent is still responding. Wait for this turn to finish before sending another message.',
      );
      updateStatus({ error: admissionError.message, errorCode: admissionError.code });
      throw admissionError;
    }
    updateStatus({ error: null, errorCode: null });

    const epoch = sessionEpoch.current;
    const echoId = `local-echo-${echoCounterRef.current++}`;
    const echo: PendingEcho = {
      message: {
        id: echoId,
        role: 'user',
        time: { created: Date.now() },
        _insertionIndex: insertionCounterRef.current++,
      },
      parts: [{ type: 'text', text } satisfies TextPart],
    };
    pendingEchoesRef.current.set(echoId, echo);
    setMessages((prev) => [...prev, echo.message]);
    setPartsState((prev) => ({
      values: { ...prev.values, [echoId]: echo.parts },
      sourceIds: prev.sourceIds,
    }));
    // The turn is in flight from the user's point of view the moment they hit
    // send; composers gate their submit on this.
    updateStatus({ isStreaming: true });

    try {
      const url = `${apiUrl}/agents/sessions/${encodeURIComponent(sessionId)}/messages`;
      const response = await fetchJson<{
        info?: { id?: string; role?: string; timestamp?: string };
        userMessageId?: string;
        processing?: boolean;
        parts?: unknown[];
      }>(url, token, {
        method: 'POST',
        ...(options?.signal ? { signal: options.signal } : {}),
        body: JSON.stringify({
          // The sidecar base64-decodes every text part at the route boundary;
          // a raw-UTF-8 part is rejected 400 (or mis-decoded). See wire-encoding.ts.
          parts: [{ type: 'text', text: encodeTextForWire(text) }],
          ...(options?.agent ? { agent: options.agent } : {}),
          ...(options?.model ? { model: options.model } : {}),
          ...(options?.system ? { system: options.system } : {}),
          ...(options?.reasoningEffort
            ? { reasoningEffort: options.reasoningEffort }
            : {}),
          ...(options?.harnessMode ? { harnessMode: options.harnessMode } : {}),
          ...(options?.interactions ? { interactions: options.interactions } : {}),
          ...(options?.answers ? { answers: options.answers } : {}),
          ...(options?.turnId !== undefined ? { turnId: options.turnId } : {}),
        }),
      });
      // The sender needs an admission even after changing chats. A successful
      // HTTP status alone cannot tell a caller whether to retire its draft.
      if (options?.turnId !== undefined && (
        response?.processing !== true
        || response.info?.role !== 'assistant'
        || typeof response.info.id !== 'string' || !response.info.id
        || typeof response.info.timestamp !== 'string'
        || typeof response.userMessageId !== 'string' || !response.userMessageId
        || !Array.isArray(response.parts) || response.parts.length !== 0
      )) {
        throw new SessionStreamError('ADMISSION_UNCONFIRMED', 'The sandbox did not confirm delivery.');
      }
      if (epoch !== sessionEpoch.current) return;
      if (response.userMessageId) {
        const pending = pendingEchoesRef.current.get(echoId);
        if (pending) pending.canonicalMessageId = response.userMessageId;
      }
      const executionId = response.info?.id;
      if (executionId) {
        const pending = pendingEchoesRef.current.get(echoId);
        if (pending) pending.executionId = executionId;
        if (!completedExecutionIdsRef.current.has(executionId)) {
          activeAssistantMessageIdsRef.current.add(executionId);
        }
      }
    } catch (err) {
      if (epoch !== sessionEpoch.current) throw err;
      // Retire the local echo. If the server accepted the turn before the
      // reply was lost, the stream or history can still supply its copy.
      pendingEchoesRef.current.delete(echoId);
      setMessages((prev) => prev.filter((message) => message.id !== echoId));
      setPartsState((prev) => {
        if (!(echoId in prev.values)) return prev;
        const values = { ...prev.values };
        const sourceIds = { ...prev.sourceIds };
        delete values[echoId];
        delete sourceIds[echoId];
        return { values, sourceIds };
      });
      // Release the composer only when nothing else is running. A detached
      // turn can still be streaming even though this admission failed.
      if (
        pendingEchoesRef.current.size === 0
        && activeAssistantMessageIdsRef.current.size === 0
      ) {
        updateStatus({ isStreaming: false });
      }
      updateStatus(errorStatus(err, 'Failed to send message'));
      throw err;
    }
  }, [apiUrl, connected, enabled, token, sessionId]);

  // ── Abort ──────────────────────────────────────────────────────────

  const abort = useCallback(async () => {
    if (!token || !sessionId || !apiUrl) return;
    try {
      const url = `${apiUrl}/agents/sessions/${encodeURIComponent(sessionId)}/abort`;
      await fetchJson<unknown>(url, token, { method: 'POST' });
    } catch (err) {
      updateStatus(errorStatus(err, 'Failed to abort'));
    }
  }, [apiUrl, token, sessionId]);

  // ── Lifecycle ──────────────────────────────────────────────────────

  useEffect(() => {
    if (!enabled || !token || !sessionId) return;
    let current = true;
    refetch();
    connectSSE();
    joinRunningTurn(() => current);
    return () => {
      current = false;
      abortRef.current?.abort();
      reconnect.stop();
      updateStatus({ connection: 'disconnected' });
    };
  }, [enabled, token, sessionId, refetch, connectSSE, joinRunningTurn, updateStatus, reconnect]);

  return {
    messages,
    partMap,
    isStreaming: status.isStreaming,
    send,
    abort,
    refetch,
    error: status.error,
    errorCode: status.errorCode,
    reconnecting: status.connection === 'reconnecting',
    connected,
    degradation,
  };
}
