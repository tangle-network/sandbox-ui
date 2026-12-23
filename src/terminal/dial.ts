/** Convert an http(s) base URL into the matching ws(s) URL. */
function toWsUrl(
  apiUrl: string,
  sessionId: string,
  defaultShell?: { cols: number; rows: number },
): string | null {
  try {
    const base = typeof window !== 'undefined' ? window.location.href : undefined;
    const url = new URL(`${apiUrl}/terminals/${sessionId}/ws`, base);
    if (url.protocol === 'https:') url.protocol = 'wss:';
    else if (url.protocol === 'http:') url.protocol = 'ws:';
    else return null;
    if (defaultShell) {
      url.searchParams.set('cols', String(defaultShell.cols));
      url.searchParams.set('rows', String(defaultShell.rows));
      url.searchParams.set('defaultShell', '1');
    }
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Encode the bearer token as a WebSocket subprotocol identifier.
 *
 * Browsers cannot set the `Authorization` header on a WebSocket
 * upgrade. The naive workaround — putting the token in a query
 * parameter — is a real security risk: query strings are routinely
 * captured in edge-proxy access logs, browser DevTools network
 * panels, referrer headers on internal links, and log-aggregation
 * systems where they may be retained for years. Move the token to
 * `Sec-WebSocket-Protocol` instead, which is a request *header* and
 * is treated like other auth headers by the same systems (i.e. not
 * surfaced in URL-shaped logs).
 *
 * Per RFC 7230 a subprotocol identifier is a `token`, which excludes
 * `+`, `/`, and `=`. Bearer tokens minted by the sandbox API are
 * not guaranteed to satisfy that grammar, so we base64url-encode the
 * value first. The matching server reverses the encoding before
 * validating.
 *
 * The credential is offered alongside {@link TERMINAL_WS_ECHO_SUBPROTOCOL}.
 * A server must never echo `bearer.<…>` — that would put the live credential
 * in a response header — so it selects the marker instead. The marker is
 * required, not decorative: Chrome fails a handshake with "Sent non-empty
 * 'Sec-WebSocket-Protocol' header but no response was received" when the
 * client offered subprotocols and the server selected none, so a
 * credential-only offer can never complete against a correct server.
 */
const BEARER_SUBPROTOCOL_PREFIX = 'bearer.';

/**
 * Non-credential subprotocol the server echoes into the 101 to satisfy the
 * client's subprotocol negotiation. Must match the value the backends select
 * (`TERMINAL_WS_ECHO_SUBPROTOCOL` in sandbox-api / the sidecar's
 * `ws-subprotocol-auth`).
 */
const TERMINAL_WS_ECHO_SUBPROTOCOL = 'tangle.terminal.v1';

function toBearerSubprotocol(token: string): string | null {
  if (typeof btoa === 'undefined') return null;
  let encoded: string;
  try {
    encoded = btoa(token);
  } catch {
    // `btoa` rejects strings whose characters exceed U+00FF. Bearer
    // tokens minted by the sandbox API are ASCII, so this branch is
    // not expected in production; surrender so the caller falls
    // back to HTTP+SSE rather than opening a malformed WS.
    return null;
  }
  // base64url: drop padding, swap `+`/`/` for `-`/`_`.
  return `${BEARER_SUBPROTOCOL_PREFIX}${encoded
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')}`;
}

/** Opens one terminal connection, or answers null where the browser cannot. */
export function terminalSocket(
  apiUrl: string,
  connectionId: string,
  token: string,
  defaultShell?: { cols: number; rows: number },
): WebSocket | null {
  const url = toWsUrl(apiUrl, connectionId, defaultShell);
  const credential = toBearerSubprotocol(token);
  if (typeof WebSocket === 'undefined' || !url || !credential) return null;
  try {
    return new WebSocket(url, [TERMINAL_WS_ECHO_SUBPROTOCOL, credential]);
  } catch {
    return null;
  }
}

const dialed = new Map<string, WebSocket>();
const REDIAL_MS = 5_000;
const LONGEST_REDIAL_MS = 60_000;
/** What a view has to mount and take a connection its caller let go of. */
const TAKE_MS = 5_000;

/**
 * Opens the connection of a terminal the person has not asked for yet, so the
 * `TerminalView` that later mounts with this `apiUrl` and `connectionId` waits
 * for a shell only, not for the handshake through every proxy. No shell starts
 * until then: the box starts one on the view's first frame, with whatever
 * environment it has at that moment.
 *
 * The connection is opened again if it drops while unused. Call the returned
 * function when the terminal is no longer likely, or as its view mounts: the
 * connection closes a few seconds later unless a view took it.
 */
export function dialTerminal({
  apiUrl,
  token,
  connectionId,
}: {
  apiUrl: string;
  token: string;
  connectionId: string;
}): () => void {
  const key = dialKey(apiUrl, connectionId);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let mine: WebSocket | null = null;
  let redialMs = REDIAL_MS;
  let wanted = true;
  const dial = () => {
    mine = terminalSocket(apiUrl, connectionId, token);
    if (!mine) return;
    const socket = mine;
    const former = dialed.get(key);
    dialed.set(key, socket);
    former?.close();
    socket.onopen = () => { redialMs = REDIAL_MS; };
    socket.onclose = () => {
      if (dialed.get(key) !== socket) return;
      dialed.delete(key);
      if (!wanted) return;
      timer = setTimeout(dial, redialMs);
      redialMs = Math.min(redialMs * 2, LONGEST_REDIAL_MS);
    };
  };
  dial();
  return () => {
    wanted = false;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!mine || dialed.get(key) !== mine) return;
      dialed.delete(key);
      mine.close();
    }, TAKE_MS);
  };
}

/** The connection dialed ahead for this terminal; the caller owns it now. */
export function takeDialed(
  apiUrl: string,
  connectionId: string,
): WebSocket | undefined {
  const key = dialKey(apiUrl, connectionId);
  const socket = dialed.get(key);
  dialed.delete(key);
  return socket && socket.readyState <= WebSocket.OPEN ? socket : undefined;
}

const dialKey = (apiUrl: string, connectionId: string) =>
  `${apiUrl} ${connectionId}`;
