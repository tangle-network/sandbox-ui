import { useLayoutEffect, useRef, useState } from 'react'
import { cn } from '../lib/utils'

/** Text held to a few lines with a control to read the rest; the control appears only when lines are hidden. */
export function Clamped({ text, lines, className }: { text: string; lines: 2 | 3; className?: string }) {
  const [open, setOpen] = useState(false), [over, setOver] = useState(false), ref = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element || open) return
    const measure = () => setOver(element.scrollHeight > element.clientHeight + 1)
    measure()
    const observer = new ResizeObserver(() => requestAnimationFrame(measure))
    observer.observe(element)
    return () => observer.disconnect()
  }, [text, open, lines])
  return (<div className="min-w-0">
    <p ref={ref} className={cn("m-0 whitespace-pre-wrap break-words", !open && (lines === 2 ? "line-clamp-2" : "line-clamp-3"), className)}>{text}</p>
    {(over || open) && <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
      className="mt-0.5 rounded-sm text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--ring))]">{open ? "Show less" : "Show all"}</button>}
  </div>)
}
