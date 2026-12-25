/**
 * What the platform answers while a sandbox's agent cannot be reached, in the
 * words a person reads. The codes come from the sandbox proxy, whose own text
 * names internals ("Sidecar with id … is not ready").
 */
const WORDS: Record<string, string> = {
  SIDECAR_NOT_READY: 'The sandbox is still starting.',
  SIDECAR_STUCK_STARTING: 'The sandbox is taking too long to start. Stop it and start it again.',
  SIDECAR_RESTARTING: 'The sandbox is restarting its agent.',
  SIDECAR_RECOVERING: 'The sandbox is restarting its agent.',
  SIDECAR_WEDGED: 'The sandbox is restarting its agent.',
  SIDECAR_HEALTH_CHECK_FAILED: 'The sandbox is not answering.',
  SIDECAR_CONNECTION_LOST: 'The connection to the sandbox dropped.',
  SIDECAR_RESUME_FAILED: 'The sandbox could not be started again.',
  SIDECAR_NOT_FOUND: 'This sandbox no longer exists.',
  SANDBOX_NOT_FOUND: 'This sandbox no longer exists.',
  HOST_AGENT_RESTARTING: 'The sandbox is restarting.',
  HOST_LOST: 'The machine that ran this sandbox stopped answering.',
  HOST_UNAVAILABLE: 'The machine that runs this sandbox is not answering.',
}

/** Plain words for a refused request, or undefined when its own message must stand. */
export function refusalWords(status: number, code?: string): string | undefined {
  const known = code === undefined ? undefined : WORDS[code]
  if (known) return known
  if (code !== undefined) return undefined
  if (status === 429) return 'The sandbox is busy and turned this request away. Try again in a minute.'
  if (status === 401 || status === 403) return 'Your access to this sandbox ended. Reload the page.'
  if (status === 404) return 'This sandbox or session no longer exists.'
  if (status >= 500) return 'The sandbox is not answering.'
  return undefined
}

/** Why a terminal did not open, from the status and code that refused it. */
export function terminalRefusal(status: number, code?: string): string {
  if (status === 429)
    return 'Too many terminals opened at once. Close one you are not using, wait a minute, then reconnect.'
  // Its page knows whether the sandbox is gone; a refused terminal does not.
  if (status === 404) return 'The terminal could not find this sandbox.'
  return refusalWords(status, code) ?? refusalWords(status) ?? `The terminal could not open (HTTP ${status}).`
}
