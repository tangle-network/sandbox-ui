/** The runtime writes at least a heartbeat every 15 s, so three missed ones mean the connection is dead. */
export const SESSION_STREAM_SILENCE_MS = 45_000;
const CHECK_MS = 5_000;

export interface SilenceWatch {
  /** Bytes arrived. */
  heard: () => void;
  /** Whether the connection was given up for its silence. */
  silent: () => boolean;
  stop: () => void;
}

/**
 * Calls `giveUp` once a connection has carried nothing for the whole limit. A network that dies
 * without closing the connection reports nothing: its read waits forever, and so would the chat.
 */
export function watchSilence(giveUp: () => void): SilenceWatch {
  let heardAt = Date.now();
  let silent = false;
  const timer = setInterval(() => {
    if (Date.now() - heardAt < SESSION_STREAM_SILENCE_MS) return;
    silent = true;
    clearInterval(timer);
    giveUp();
  }, CHECK_MS);
  return {
    heard: () => { heardAt = Date.now(); },
    silent: () => silent,
    stop: () => clearInterval(timer),
  };
}
