import type { AgentInteractiveSessionControlClaim } from '@tangle-network/agent-interface';
import {
  avoidHosts,
  DIRECT_WITHIN_MS,
  type DirectTerminal,
  directAddress,
  dropAddress,
  knownAddress,
  takeDialed,
  type TerminalAddress,
  terminalSocket,
  type Way,
} from '../terminal/dial';
import { terminalRefusal } from './refusal-words';

/** The box did not answer, so no terminal was opened: dialing again works once it is back. */
export class NotAnswering extends Error {
  constructor(
    message: string,
    /**
     * Its host is updating, which can take minutes, too much was asked at once,
     * or it was not found: an expired token and a controller that restarts
     * answer that too, so it is asked again before it is believed.
     */
    readonly why?: 'updating' | 'busy' | 'missing',
    /** How long the refusal asks to wait, in ms. */
    readonly afterMs?: number,
  ) {
    super(message);
  }
}
/**
 * Whether the box may answer the same request later: the proxies answer these
 * for one they cannot reach. Any other refusal is final (no access, no such
 * sandbox, a stopped one), and so is a host that is gone, whose sandbox only
 * its owner can resume.
 */
const mayAnswerLater = (status: number, code?: string) =>
  [502, 503, 504].includes(status) && code !== 'HOST_LOST';

/** How long a dropped connection is dialed again before the person is asked. */
const RESTORE_FOR_MS = 10 * 60_000;
const RESTORE_PAUSE_MS = 500;
const RESTORE_LONGEST_PAUSE_MS = 15_000;
/** How long before its token expires a connection is replaced. */
const RENEW_WITHIN_MS = 5 * 60_000;
const RENEW_AGAIN_MS = 10_000;
const QUIET_MS = 200;

/** A way in that is not open after this gets the other one beside it. */
const BESIDE_AFTER_MS = 500;
/** What the proxies between a browser and a box may take to open a connection. */
const PROXIED_WITHIN_MS = 10_000;

interface EitherWay {
  apiUrl: string;
  connectionId: string;
  direct: DirectTerminal | undefined;
  token: string;
  /** The size to start a shell at while the connection opens, when it may start one. */
  grid: { cols: number; rows: number } | undefined;
  /** The terminal no longer wants this connection. */
  signal: AbortSignal;
}

/** Waits until a connection is open. One that fails, or is no longer wanted, is closed. */
const opening = (way: Way, signal: AbortSignal) =>
  new Promise<Way>((resolve, reject) => {
    const { socket, host, since } = way;
    const end = (act: () => void) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', fail);
      socket.onopen = socket.onclose = null;
      act();
    };
    const fail = () => end(() => {
      socket.close();
      reject(new Error('The connection did not open'));
    });
    const within = host ? DIRECT_WITHIN_MS : PROXIED_WITHIN_MS;
    const timer = setTimeout(fail, since + within - performance.now());
    signal.addEventListener('abort', fail);
    socket.onopen = () => end(() => resolve(way));
    socket.onclose = fail;
    if (signal.aborted) fail();
    else if (socket.readyState === WebSocket.OPEN) socket.onopen?.(new Event('open'));
  });

/**
 * The first of a terminal's two ways in that opens: its own host, or the proxies.
 * They are dialed one after the other, half a second apart, or at once when the
 * first fails. A host in the middle of an update takes a connection and never
 * answers it. No first frame is sent before one is open, and both name the same
 * terminal, so there is one shell whichever wins.
 */
async function firstOpen(either: EitherWay): Promise<Way | null> {
  const { apiUrl, connectionId, direct, token, grid, signal } = either;
  const ahead = takeDialed(apiUrl, connectionId);
  if (ahead?.socket.readyState === WebSocket.OPEN) return ahead;
  let won: Way | null = null;
  let hostSilent = false;
  const dial = (base: string, credential: string, host: boolean) => {
    const socket = won ? null : terminalSocket(base, connectionId, credential, grid, !host && hostSilent);
    if (!socket) throw new Error('No connection can be opened');
    return opening({ socket, host, since: performance.now() }, signal);
  };
  let hostTried: Promise<Way> | undefined;
  const onHost = async () => {
    const address = await directAddress(apiUrl, connectionId, direct);
    if (!address) throw new Error('This terminal has no address on a host');
    hostTried = dial(address.apiUrl, address.token, true);
    return hostTried;
  };
  const proxied = async () => dial(apiUrl, token, false);
  const [first, other] = ahead
    ? [opening(ahead, signal), ahead.host ? proxied : onHost]
    : [direct ? onHost() : proxied(), direct ? proxied : undefined];
  if (ahead?.host) hostTried = first;
  const waited = ahead ? performance.now() - ahead.since : 0;
  const early = await Promise.race([
    first.then(() => 'open' as const, () => 'failed' as const),
    new Promise<'late'>((act) => setTimeout(act, BESIDE_AFTER_MS - waited, 'late')),
  ]);
  if (early === 'open') return first;
  if (signal.aborted) return null;
  hostSilent = early === 'late' && hostTried !== undefined;
  const ways = other ? [first, other()] : [first];
  won = await Promise.any(ways).catch(() => null);
  for (const way of ways)
    way.then(
      // Both opened: one is enough.
      (late) => late !== won && late.socket.close(),
      () => undefined,
    );
  if (won && !won.host)
    // The host may only be slow. One that does not answer at all is left alone for a while.
    hostTried?.catch(() => {
      if (signal.aborted) return;
      dropAddress(apiUrl, connectionId);
      avoidHosts(apiUrl, connectionId);
    });
  return won;
}

/** Connects on the terminal's own host or through `apiUrl`, whichever opens first. */
export async function dialEitherWay({
  connect,
  ...either
}: EitherWay & { connect: (way?: Way) => Promise<boolean> }): Promise<boolean> {
  const { apiUrl, connectionId, signal } = either;
  const way = await firstOpen(either);
  if (!way || signal.aborted) {
    way?.socket.close();
    return false;
  }
  if (await connect(way)) return true;
  if (signal.aborted || !way.host) return false;
  // The host opened the connection and did not open the terminal.
  dropAddress(apiUrl, connectionId);
  if (!(await connect())) return false;
  avoidHosts(apiUrl, connectionId);
  return true;
}

/**
 * The shell outlives its connection, so a drop is dialed again at once and then
 * at a growing pace. What was typed meanwhile waits in the input queue, and what
 * is on screen stays. Only after RESTORE_FOR_MS is the person asked.
 */
export async function restoreConnection({
  attempt,
  current,
  wait,
  lost,
}: {
  attempt: () => Promise<boolean>;
  /** No newer connect took over, and the box did not refuse. */
  current: () => boolean;
  wait: (act: () => void, ms: number) => void;
  lost: () => void;
}): Promise<void> {
  const until = performance.now() + RESTORE_FOR_MS;
  for (let pause = RESTORE_PAUSE_MS; ; pause = Math.min(pause * 2, RESTORE_LONGEST_PAUSE_MS)) {
    if ((await attempt()) || !current()) return;
    if (performance.now() > until) return lost();
    await new Promise<void>((act) => wait(act, pause));
  }
}

interface NextConnection {
  apiUrl: string;
  connectionId: string;
  direct: DirectTerminal | undefined;
  using: WebSocket | null;
  grid: () => { cols: number; rows: number };
  /** The terminal reads and writes through this connection from now on. */
  take: (next: WebSocket) => void;
}

/**
 * A host closes a connection when its token expires. Before that, the next one
 * is opened beside it and taken in a moment when both are quiet: each has then
 * delivered all the shell wrote, so nothing is repeated, lost or drawn again. A
 * terminal that is never quiet is closed and restored.
 */
export async function renewBeforeExpiry({
  apiUrl,
  connectionId,
  direct,
  using,
  grid,
  take,
}: NextConnection): Promise<void> {
  while (direct && using) {
    const address = await knownAddress(apiUrl, connectionId);
    if (!address) return;
    const wait = address.expiresAt - Date.now() - RENEW_WITHIN_MS;
    await new Promise((act) => setTimeout(act, wait));
    if (using.readyState !== WebSocket.OPEN) return;
    let next: WebSocket | null = null;
    // A refused renewal is asked for again while this connection still lives.
    while (!next) {
      dropAddress(apiUrl, connectionId);
      const renewed = await directAddress(apiUrl, connectionId, direct);
      next = renewed && (await openBeside(using, renewed, connectionId, grid()));
      if (next) break;
      if (using.readyState !== WebSocket.OPEN) return;
      await new Promise((act) => setTimeout(act, RENEW_AGAIN_MS));
      if (using.readyState !== WebSocket.OPEN) return;
    }
    take(next);
    using.close();
    using = next;
  }
}

/** Opens a second connection to a terminal; null if either one closes first. */
async function openBeside(
  using: WebSocket,
  address: TerminalAddress,
  connectionId: string,
  grid: { cols: number; rows: number },
): Promise<WebSocket | null> {
  const next = terminalSocket(address.apiUrl, connectionId, address.token, grid);
  if (!next) return null;
  next.binaryType = 'arraybuffer';
  let ready = false;
  let heardAt = 0;
  const hear = ({ target, data }: MessageEvent) => {
    heardAt = performance.now();
    if (target === next && readFrame(data).type === 'ready') ready = true;
  };
  next.onopen = () => next.send(JSON.stringify({ type: 'init', ...grid }));
  using.addEventListener('message', hear);
  next.addEventListener('message', hear);
  const open = () => using.readyState === WebSocket.OPEN && next.readyState <= WebSocket.OPEN;
  while (open() && !(ready && performance.now() - heardAt >= QUIET_MS))
    await new Promise((act) => setTimeout(act, 50));
  using.removeEventListener('message', hear);
  next.removeEventListener('message', hear);
  if (open()) return next;
  next.close();
  return null;
}

/** The wait after too many requests when the answer names none. */
const BUSY_FOR_MS = 10_000;

/** Creates a terminal over HTTP, for a browser or path without WebSockets. */
export async function createHttpTerminal(
  apiUrl: string,
  token: string,
  grid: { cols: number; rows: number },
): Promise<string> {
  // The body is mandatory: the sidecar route declares a JSON object, so a
  // `Content-Type: application/json` request with no body is rejected as
  // malformed before the handler runs. Sending the current geometry also
  // spares the fresh PTY a resize round-trip — same fields the WS `init`
  // frame carries.
  const res = await fetch(`${apiUrl}/terminals`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(grid),
  }).catch(() => {
    throw new NotAnswering(terminalRefusal(503));
  });
  if (!res.ok) {
    const refused = await res.json().catch(() => null);
    if (refused?.code === 'HOST_AGENT_RESTARTING')
      throw new NotAnswering('The sandbox is restarting. Try again in a minute.', 'updating');
    const words = terminalRefusal(res.status, refused?.code);
    if (res.status === 429) {
      // Another origin's page may read the wait in the body, not in the header.
      const seconds = Number(refused?.retryAfter ?? res.headers.get('Retry-After'));
      throw new NotAnswering(words, 'busy', seconds > 0 ? seconds * 1000 : BUSY_FOR_MS);
    }
    if (res.status === 401 || res.status === 404) throw new NotAnswering(words, 'missing');
    throw mayAnswerLater(res.status, refused?.code) ? new NotAnswering(words) : new Error(words);
  }
  const body = await res.json();
  const sessionId: string = body.data?.sessionId ?? body.sessionId;
  if (!sessionId) throw new Error('No sessionId in response');
  return sessionId;
}

/** The first frame of a connection: who attaches, and at what size. */
export function initFrame({
  exact,
  ...init
}: {
  /** An exact interactive session: its identity must be complete. */
  exact: boolean;
  incarnationId: string | undefined;
  control: AgentInteractiveSessionControlClaim | undefined;
  cols: number;
  rows: number;
}): string {
  if (exact && (!init.incarnationId || !init.control))
    throw new Error('Interactive terminal identity is incomplete');
  return JSON.stringify({ type: 'init', ...init });
}

type Frame =
  /** `receipts`: the box confirms each input that carries a key. */
  | { type: 'ready'; restored: boolean; receipts: boolean }
  | { type: 'received'; key: string; lost: boolean }
  /** Something typed did not reach the box, which waits for it. */
  | { type: 'resend' }
  | { type: 'output'; text: string }
  | { type: 'error' | 'broken'; message: string }
  /** `none`: token renewals and recording frames belong to the platform. */
  | { type: 'exit' | 'none' };

/** Reads one frame of a terminal's socket: JSON controls, or the shell's bytes. */
export function readFrame(data: string | ArrayBuffer): Frame {
  if (typeof data !== 'string') return { type: 'output', text: new TextDecoder().decode(data) };
  let frame: unknown;
  try {
    frame = JSON.parse(data);
  } catch {
    return { type: 'output', text: data };
  }
  if (frame === null || typeof frame !== 'object' || Array.isArray(frame))
    return { type: 'output', text: data };
  const { type, message, data: bytes, restored, receipts, idempotencyKey, lost } = frame as Record<string, unknown>;
  switch (type) {
    case 'ready':
      return { type, restored: restored === true, receipts: receipts === true };
    case 'received':
      return { type, key: String(idempotencyKey), lost: lost === true };
    case 'resend':
      return { type };
    case 'error':
      return { type, message: typeof message === 'string' ? message : 'Terminal WebSocket error' };
    case 'exit':
      return { type };
    case 'output':
      // An exact interactive attach sends sequenced PTY output as base64 UTF-8.
      try {
        return { type, text: new TextDecoder().decode(Uint8Array.from(atob(String(bytes)), (c) => c.charCodeAt(0))) };
      } catch {
        return { type: 'broken', message: 'Terminal output frame is not valid base64' };
      }
    case 'renewed':
    case 'rec':
    case 'rec.done':
      return { type: 'none' };
    default:
      return {
        type: 'broken',
        message: `Unknown terminal control frame: ${typeof type === 'string' ? type : '<missing type>'}`,
      };
  }
}

/** Hands on what the HTTP stream of a terminal carries, until the server ends it. */
export async function readTerminalStream(
  body: ReadableStream<Uint8Array>,
  onText: (text: string) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';
    for (const line of frames.flatMap((frame) => frame.split('\n'))) {
      const raw = line.startsWith('data:') ? line.slice(5).trim() : '';
      if (!raw) continue;
      let event = null;
      try {
        event = JSON.parse(raw);
      } catch {
        // Not JSON: an older stream sends the shell's output as it is.
      }
      if (event === null) {
        onText(raw);
        continue;
      }
      if (event.type !== 'data.stdout' && event.type !== 'data.stderr') continue;
      const text = event.properties?.text;
      if (text) onText(text);
    }
  }
}
