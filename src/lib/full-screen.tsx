import { useEffect, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@tangle-network/ui/primitives";

/** Classes for a pane that covers the page. */
export const FULL_SCREEN = "fixed inset-0 z-50 h-auto max-h-none w-auto max-w-none rounded-none border-0";

/** Whether a pane covers the page, and the button that switches it. Escape returns, unless something in the pane took the key. */
export function useFullScreen() {
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      setExpanded(false);
    };
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [expanded]);
  const toggle = () => setExpanded((value) => !value);
  const label = expanded ? "Exit full screen" : "Full screen";
  const Icon = expanded ? Minimize2 : Maximize2;
  const button = (
    <Button type="button" variant="ghost" size="icon-sm" onClick={toggle} aria-pressed={expanded}
      aria-label={label} title={expanded ? `${label} (Esc)` : label} className="shrink-0 text-muted-foreground">
      <Icon aria-hidden />
    </Button>
  );
  return { expanded, toggle, label, button };
}
