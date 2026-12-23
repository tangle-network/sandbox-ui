import {
  avoidHosts,
  type DirectTerminal,
  directAddress,
  dropAddress,
  isDialed,
  type TerminalAddress,
} from '../terminal/dial';

/** How long a dropped connection is dialed again before the person is asked. */
const RESTORE_FOR_MS = 10 * 60_000;
const RESTORE_PAUSE_MS = 500;
const RESTORE_LONGEST_PAUSE_MS = 15_000;

/** Connects on the terminal's own host first, then through `apiUrl`. */
export async function dialEitherWay({
  apiUrl,
  connectionId,
  direct,
  connect,
  current,
}: {
  apiUrl: string;
  connectionId: string;
  direct: DirectTerminal | undefined;
  connect: (address?: TerminalAddress) => Promise<boolean>;
  current: () => boolean;
}): Promise<boolean> {
  // A connection dialed ahead already found its way in.
  const address = isDialed(apiUrl, connectionId)
    ? null
    : await directAddress(apiUrl, connectionId, direct);
  if (!current()) return false;
  if (!address) return connect();
  if (await connect(address)) return true;
  if (!current()) return false;
  dropAddress(apiUrl, connectionId);
  if (!(await connect())) return false;
  avoidHosts();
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
  });
  if (!res.ok) throw new Error(`Failed to create terminal: ${res.status}`);
  const body = await res.json();
  const sessionId: string = body.data?.sessionId ?? body.sessionId;
  if (!sessionId) throw new Error('No sessionId in response');
  return sessionId;
}

type Frame =
  | { type: 'ready'; restored: boolean }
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
  const { type, message, data: bytes, restored } = frame as Record<string, unknown>;
  switch (type) {
    case 'ready':
      return { type, restored: restored === true };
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
