/** Why a request was refused: the server's own reason, or the status when it gave none. */
export async function refusal(response: Response): Promise<string> {
  try {
    const body = await response.json()
    if (body && typeof body === 'object' && typeof body.reason === 'string') return body.reason
  } catch {
    /* the status is the reason */
  }
  return `HTTP ${response.status}`
}
