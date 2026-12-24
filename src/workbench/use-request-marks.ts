import { useEffect, useRef, useState } from "react"
import type { NetworkRequest } from "./network-rules"

/** How long a request takes from the sandbox to its gate and on. `network-wall.css` moves the mark for as long. */
const TRAVEL_MS = 1000
/** A refused request stays at its gate long enough to be read. */
const STOPPED_MS = 2600
/** Requests closer than this would be one mark. */
const LEAST_APART_MS = 60
/** However long a reading covers, it has played before the next one arrives. */
const MOST_MS = 4500
/** What is older than this when it is read has happened, so it joins the list without moving. */
const NOW_MS = 30_000

export interface RequestMark {
  id: number
  request: NetworkRequest
}

/** How many of `requests`, newest first, came after `newest`. */
function newSince(requests: readonly NetworkRequest[], newest: NetworkRequest | undefined): number {
  if (!newest) return requests.length
  const at = requests.findIndex(
    (one) => one.at === newest.at && one.host === newest.host && one.action === newest.action,
  )
  if (at !== -1) return at
  // It has left the list: count what is later.
  const time = Date.parse(newest.at)
  const older = requests.findIndex((one) => Date.parse(one.at) <= time)
  return older === -1 ? requests.length : older
}

/**
 * Turns readings of the network record into marks that travel. A record is read
 * every few seconds, so the requests a reading adds are played at the spacing
 * they had. What was there at the first reading does not move, nor does anything
 * for a person who asks for less motion. `requests` is undefined until the first
 * reading.
 */
export function useRequestMarks(requests: readonly NetworkRequest[] | undefined) {
  const [marks, setMarks] = useState<RequestMark[]>([])
  /** How many of the newest have not reached their gate yet. */
  const [waiting, setWaiting] = useState(0)
  const seen = useRef(requests)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  const made = useRef(0)

  useEffect(() => {
    const before = seen.current
    seen.current = requests ?? before
    if (!requests || !before) return
    const fresh = requests
      .slice(0, newSince(requests, before[0]))
      .filter((one) => Date.now() - Date.parse(one.at) < NOW_MS)
      .reverse()
    if (fresh.length === 0) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const later = (ms: number, act: () => void) => {
      const timer = setTimeout(() => {
        timers.current.delete(timer)
        act()
      }, ms)
      timers.current.add(timer)
    }
    const first = Date.parse(fresh[0].at)
    const span = Date.parse(fresh[fresh.length - 1].at) - first
    const pace = Math.min(1, MOST_MS / Math.max(1, span))
    let last = -LEAST_APART_MS
    setWaiting((count) => count + fresh.length)
    for (const request of fresh) {
      last = Math.max(last + LEAST_APART_MS, (Date.parse(request.at) - first) * pace || 0)
      const id = ++made.current
      const stays = request.action === "reject" ? STOPPED_MS : TRAVEL_MS
      later(last, () => setMarks((all) => [...all, { id, request }]))
      later(last + TRAVEL_MS * 0.7, () => setWaiting((count) => Math.max(0, count - 1)))
      later(last + stays, () => setMarks((all) => all.filter((mark) => mark.id !== id)))
    }
  }, [requests])

  useEffect(() => {
    const running = timers.current
    return () => {
      for (const timer of running) clearTimeout(timer)
      running.clear()
    }
  }, [])

  return { marks, landed: (requests ?? []).slice(waiting) }
}
