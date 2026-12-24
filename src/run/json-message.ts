/** Validate first, then change whitespace only. Reserializing the parsed
 * object would lose duplicate fields, precise numbers and escape sequences. */
function jsonRecord(text: string) {
  if (!/^\s*[{[]/.test(text)) return
  let fields: Record<string, unknown>
  try { fields = JSON.parse(text) } catch { return }
  let depth = 0
  const line = () => "\n" + "  ".repeat(Math.min(depth, 20))
  const code = text.replace(/"(?:\\.|[^"\\])*"|\{\s*\}|\[\s*\]|[{}[\],:]|\s+/g, token => {
    if (token === "{" || token === "[") { depth++; return token + line() }
    if (token === "}" || token === "]") { depth--; return line() + token }
    if (token === ",") return "," + line()
    if (token === ":") return ": "
    return token.trim()
  })
  return { fields, code }
}

/** A message's JSON as its author wrote it, only re-indented, or undefined when the text is not JSON. */
export function formatJson(text: string) { return jsonRecord(text)?.code }

/** A message that is a JSON record, or opens with one and goes on in words (`tail`).
 * An incomplete fragment is never read as a record. */
export function jsonMessage(text: string) {
  if (!/^\s*[{[]/.test(text)) return
  const full = jsonRecord(text)
  if (full) return { ...full, tail: "" }
  const end = text.search(/\n\s*\n/)
  if (end < 0) return
  const opening = jsonRecord(text.slice(0, end))
  if (opening) return { ...opening, tail: text.slice(end) }
}
