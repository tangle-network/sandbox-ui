/**
 * A prompt as its reader wrote it (REVIEW-8 #5: the first message rendered raw JSON with literal \n\n). The CLI bridge
 * frames every user turn as "[system] <session resources and permission posture>\n\n[user] <payload>"; the frame is the
 * same on every turn and stays in the event's source (Details). A payload that is a JSON assignment (program, idea,
 * objective, instruction, ...) reads as its objective and instruction; any other payload is shown as written.
 */
export function promptText(text: string): string {
  const at = text.indexOf('[user] ')
  const payload = text.startsWith('[system] ') && at >= 0 ? text.slice(at + '[user] '.length).trim() : text.trim()
  if (!payload.startsWith('{')) return payload
  try {
    const value = JSON.parse(payload) as Record<string, unknown>
    const parts = ['objective', 'instruction'].map((key) => value[key]).filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    return parts.length ? parts.join('\n\n') : payload
  } catch {
    return payload
  }
}

/** Only call for delegated-input. Runtime keeps the sender and exact handoff in Context. */
export function delegatedRequest(text: string): string | undefined {
  const header = /^Request from [^\n]+\n/.exec(text)
  if (!header) return
  const task = text.slice(header[0].length)
  if (!task.trim()) return
  if (!task.trimStart().startsWith('{')) return task
  try {
    const { from, evidence } = JSON.parse(task)
    if (typeof from?.node !== 'string' || !Object.hasOwn(evidence ?? {}, from.node)) return task
    const request = (from.result?.json ?? from.result)?.request
    if (typeof request === 'string' && request.trim()) return request
  } catch {
    // Keep a partial assignment readable even if it is not complete JSON.
  }
  return task
}
