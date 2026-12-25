/**
 * How long a live stream may carry nothing: three of its runtime's signs of life. A runtime from
 * 4 December 2026 on writes a `: heartbeat` comment every 15 s, an older one a `heartbeat` event every 30 s.
 */
const COMMENT_SILENCE_MS = 45_000;
const EVENT_SILENCE_MS = 90_000;
const CHECK_MS = 5_000;

export interface SilenceWatch {
  /** A new connection starts. `giveUp` runs once it has carried nothing for the whole limit. */
  starting: (server: string, giveUp: () => void) => void;
  /** Bytes arrived. */
  heard: () => void;
  comment: (text: string) => void;
  event: (type: string | undefined) => void;
  stop: () => void;
}

/**
 * Notices a network that dies without closing its connection: the read waits forever, and so would the chat.
 * There is no limit until the server has sent a sign of life, so one that never does is never given up.
 * What a server showed holds for the next connections to it.
 */
export function silenceWatch(): SilenceWatch {
  let known: string | undefined;
  let limit = Infinity;
  let heardAt = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  const stop = () => clearInterval(timer);
  return {
    starting: (server, giveUp) => {
      stop();
      if (server !== known) limit = Infinity;
      known = server;
      heardAt = Date.now();
      timer = setInterval(() => {
        if (Date.now() - heardAt < limit) return;
        stop();
        giveUp();
      }, CHECK_MS);
    },
    heard: () => { heardAt = Date.now(); },
    comment: (text) => { if (text === 'heartbeat') limit = COMMENT_SILENCE_MS; },
    event: (type) => { if (type === 'heartbeat') limit = EVENT_SILENCE_MS; },
    stop,
  };
}
