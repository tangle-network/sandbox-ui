import { useEffect, useState } from 'react'

export type StepLocation = {
  step?: string
  tab?: string
  file?: string
  call?: string
  mode?: 'map' | 'details' | 'step'
}
type Location = StepLocation & { run?: string }

function readLocation(): Location {
  if (typeof window === 'undefined' || !window.location.hash.startsWith('#run=')) return {}
  const params = new URLSearchParams(window.location.hash.slice(1))
  const mode = params.get('mode')
  return {
    run: params.get('run') || undefined,
    step: params.get('step') || undefined,
    tab: params.get('tab') || undefined,
    file: params.get('file') || undefined,
    call: params.get('call') || undefined,
    mode: mode === 'map' || mode === 'details' ? mode : 'step',
  }
}

// Fragments identify rows in the current authorized snapshot. They never supply a request URL.
export function useRunLocation(enabled: boolean) {
  const [current, set] = useState<Location>(() => enabled ? readLocation() : {})
  useEffect(() => {
    if (!enabled) return
    const restore = () => set(readLocation())
    window.addEventListener('hashchange', restore)
    return () => window.removeEventListener('hashchange', restore)
  }, [enabled])
  function navigate(next: Location) {
    set(next)
    if (!enabled || !next.run || (location.hash && !location.hash.startsWith('#run='))) return
    const params = new URLSearchParams({ run: next.run })
    for (const key of ['step', 'tab', 'file', 'call', 'mode'] as const) {
      const value = next[key]
      if (value && !(key === 'mode' && value === 'step')) params.set(key, value)
    }
    try { history.replaceState(history.state, '', '#' + params) }
    catch { /* A sandboxed frame may only permit in-memory navigation. */ }
  }
  return { current, navigate }
}
