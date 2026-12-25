export interface EnvRow {
  /** The name as saved: uppercase, with `_` for `.` and `-`. */
  key: string
  value: string
  /** 1-based line the name is on. */
  lineNumber: number
  /** What a person may not expect about this value. */
  note?: string
}

/** A line that saves nothing. `message` never holds the line's text: it may be part of a secret. */
export interface EnvProblem {
  lineNumber: number
  message: string
}

const NAME = /^[A-Za-z0-9_.-]*[A-Za-z0-9][A-Za-z0-9_.-]*$/

/** For a value that goes on past its first line, tells which line ends it. */
function lastLineOf(value: string): ((line: string) => boolean) | undefined {
  const quote = value[0]
  if (quote === '"' || quote === "'" || quote === "`")
    return value.indexOf(quote, 1) < 0 ? (line) => line.trimEnd().endsWith(quote) : undefined
  if (/^-----BEGIN [A-Z0-9 ]+-----/.test(value) && !value.includes("-----END"))
    return (line) => line.includes("-----END")
  return undefined
}

/** Drops one pair of quotes around the whole value; `"a"b"` keeps its own. */
function unquote(value: string): string {
  const inner = value.slice(1, -1)
  return value.length >= 2 && /["'`]/.test(value[0]) && value.at(-1) === value[0] && !inner.includes(value[0])
    ? inner
    : value
}

/**
 * Reads the secrets in a pasted `.env` file and says which lines hold none.
 * A value may span lines inside quotes or as a PEM block. When its end is
 * missing, reading stops there: a later line could be key material that looks
 * like `NAME=value`.
 */
export function parseEnvText(text: string): { rows: EnvRow[]; problems: EnvProblem[] } {
  const found = new Map<string, EnvRow>()
  const problems: EnvProblem[] = []
  const lines = text.split(/\r?\n/)

  for (let i = 0; i < lines.length; i++) {
    const lineNumber = i + 1
    const line = lines[i].trim().replace(/^export\s+/, "")
    if (!line || line.startsWith("#")) continue

    const equals = line.indexOf("=")
    const name = line.slice(0, Math.max(equals, 0)).trim()
    let value = line.slice(equals + 1).trim()
    if (equals < 0 || /^=+$/.test(value)) {
      problems.push({ lineNumber, message: "is not a NAME=value pair" })
      continue
    }
    if (!NAME.test(name)) {
      problems.push({ lineNumber, message: name ? "needs a name made of letters, numbers and underscores" : "has no name before the =" })
      continue
    }
    const key = name.toUpperCase().replace(/[^A-Z0-9_]/g, "_")

    const isLast = lastLineOf(value)
    if (isLast) {
      const end = lines.findIndex((later, at) => at > i && isLast(later))
      if (end < 0) {
        problems.push({ lineNumber, message: `starts ${key} but its value never ends, so nothing after it was read` })
        break
      }
      value = [value, ...lines.slice(i + 1, end + 1)].join("\n").trimEnd()
      i = end
    } else if (/[{[\\]$/.test(value)) {
      problems.push({ lineNumber, message: `starts ${key} on several lines. Put the whole value in single quotes` })
      continue
    }

    const kept = unquote(value)
    if (!kept.trim()) {
      problems.push({ lineNumber, message: `gives ${key} no value` })
      continue
    }
    const earlier = found.get(key)
    const note = earlier
      ? `Used instead of line ${earlier.lineNumber}`
      : kept === value && /\s#/.test(value)
        ? "Includes the text after #"
        : undefined
    found.delete(key)
    found.set(key, { key, value: kept, lineNumber, note })
  }

  return { rows: [...found.values()], problems }
}
