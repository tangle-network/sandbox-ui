/** Convert an http(s) base URL into the matching ws(s) URL. */
function toWsUrl(
  apiUrl: string,
  sessionId: string,
  defaultShell?: { cols: number; rows: number },
  hostSilent = false,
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
    // Sandbox counts these by region; the terminal is the same with or without.
    if (hostSilent) url.searchParams.set('hostSilent', '1');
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
  hostSilent?: boolean,
): WebSocket | null {
  const url = toWsUrl(apiUrl, connectionId, defaultShell, hostSilent);
  const credential = toBearerSubprotocol(token);
  if (typeof WebSocket === 'undefined' || !url || !credential) return null;
  try {
    return new WebSocket(url, [TERMINAL_WS_ECHO_SUBPROTOCOL, credential]);
  } catch {
    return null;
  }
}

/** Where one terminal answers on the box's own host, and what opens it there. */
export interface TerminalAddress {
  /** Base URL that `/terminals/:id/ws` is under. */
  apiUrl: string;
  token: string;
  /** When the token stops opening connections, in epoch ms. */
  expiresAt: number;
}
/** Asks for a terminal's address on its host; a rejection means there is none. */
export type DirectTerminal = (connectionId: string) => Promise<TerminalAddress>;

const addresses = new Map<string, Promise<TerminalAddress | null>>();
/** An address or a connection slower than this is not the short way. */
export const DIRECT_WITHIN_MS = 3_000;
/** A network that cannot reach the hosts is not asked to on every terminal. */
const AVOID_MS = 60_000;
const EXPIRING_MS = 60_000;
let avoidUntil = 0;
/** Terminals the box does not open for the token of their address. */
const refused = new Set<string>();

/**
 * The terminal's address on its host, asked for once and kept until it nearly
 * expires, so a connection that drops is opened again without asking. Null when
 * there is none, or when a host did not answer in the last minute: the caller
 * then connects through `apiUrl`.
 */
export async function directAddress(
  apiUrl: string,
  connectionId: string,
  direct: DirectTerminal | undefined,
): Promise<TerminalAddress | null> {
  const key = dialKey(apiUrl, connectionId);
  if (!direct || refused.has(key) || performance.now() < avoidUntil) return null;
  const known = await addresses.get(key);
  if (known && known.expiresAt - Date.now() > EXPIRING_MS) return known;
  const asked = new Promise<TerminalAddress | null>((resolve) => {
    setTimeout(resolve, DIRECT_WITHIN_MS, null);
    direct(connectionId).then(resolve, () => resolve(null));
  });
  addresses.set(key, asked);
  return asked;
}

/** The address this terminal was last given, if one was asked for. */
export const knownAddress = async (apiUrl: string, connectionId: string) =>
  addresses.get(dialKey(apiUrl, connectionId));

/** The host did not take the connection: the box may have moved to another. */
export function dropAddress(apiUrl: string, connectionId: string): void {
  addresses.delete(dialKey(apiUrl, connectionId));
}

/** The host answered, and this terminal is not the address's to open. */
export function refuseAddress(apiUrl: string, connectionId: string): void {
  refused.add(dialKey(apiUrl, connectionId));
}

/** `apiUrl` answered where the host did not, so the network keeps us from it. */
export function avoidHosts(apiUrl: string, connectionId: string): void {
  if (refused.has(dialKey(apiUrl, connectionId))) return;
  avoidUntil = performance.now() + AVOID_MS;
}

/** A connection being opened or open, before a terminal reads and writes through it. */
export interface Way {
  socket: WebSocket;
  /** It goes to the box's own host, not through `apiUrl`. */
  host: boolean;
  /** When it was dialed, by `performance.now()`. */
  since: number;
}

const dialed = new Map<string, Way>();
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
  direct,
}: {
  apiUrl: string;
  token: string;
  connectionId: string;
  direct?: DirectTerminal;
}): () => void {
  const key = dialKey(apiUrl, connectionId);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let mine: WebSocket | null = null;
  let redialMs = REDIAL_MS;
  let wanted = true;
  const dial = async (host: DirectTerminal | undefined) => {
    const address = await directAddress(apiUrl, connectionId, host);
    if (!wanted) return;
    mine = terminalSocket(address?.apiUrl ?? apiUrl, connectionId, address?.token ?? token);
    if (!mine) return;
    const socket = mine;
    const former = dialed.get(key);
    dialed.set(key, { socket, host: address !== null, since: performance.now() });
    former?.socket.close();
    let opened = false;
    // A host that takes the connection and never answers it does not refuse it either.
    if (address)
      setTimeout(() => {
        if (!opened && dialed.get(key)?.socket === socket) socket.close();
      }, DIRECT_WITHIN_MS);
    socket.onopen = () => {
      opened = true;
      if (direct && !host) avoidHosts(apiUrl, connectionId);
      redialMs = REDIAL_MS;
    };
    socket.onclose = () => {
      if (dialed.get(key)?.socket !== socket) return;
      dialed.delete(key);
      if (!wanted) return;
      if (address && !opened) {
        dropAddress(apiUrl, connectionId);
        void dial(undefined);
        return;
      }
      timer = setTimeout(dial, redialMs, direct);
      redialMs = Math.min(redialMs * 2, LONGEST_REDIAL_MS);
    };
  };
  void dial(direct);
  return () => {
    wanted = false;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!mine || dialed.get(key)?.socket !== mine) return;
      dialed.delete(key);
      mine.close();
    }, TAKE_MS);
  };
}

/** The connection dialed ahead for this terminal; the caller owns it now. */
export function takeDialed(
  apiUrl: string,
  connectionId: string,
): Way | undefined {
  const key = dialKey(apiUrl, connectionId);
  const way = dialed.get(key);
  dialed.delete(key);
  return way && way.socket.readyState <= WebSocket.OPEN ? way : undefined;
}

const dialKey = (apiUrl: string, connectionId: string) =>
  `${apiUrl} ${connectionId}`;
