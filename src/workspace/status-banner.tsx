/**
 * StatusBanner — inline notice for connection and provisioning states.
 */

import { Loader2, AlertCircle, AlertTriangle, CheckCircle, Wifi, WifiOff } from "lucide-react";
import { cn } from "../lib/utils";
import { focusRing } from "@tangle-network/ui/utils";

export type BannerType =
  | "provisioning"
  | "connecting"
  | "error"
  | "warning"
  | "success"
  | "info";

export interface StatusBannerProps {
  type: BannerType;
  message: string;
  detail?: string;
  onDismiss?: () => void;
  className?: string;
}

const BANNER_STYLES: Record<
  BannerType,
  { bg: string; border: string; text: string; icon: typeof Loader2 }
> = {
  provisioning: { bg: "bg-primary/5", border: "border-primary/20", text: "text-[var(--accent-text)]", icon: Loader2 },
  connecting: { bg: "bg-[var(--code-number)]/5", border: "border-[var(--code-number)]/20", text: "text-[var(--code-number)]", icon: Wifi },
  error: {
    bg: "bg-[var(--surface-danger-bg)]",
    border: "border-[var(--surface-danger-border)]",
    text: "text-[var(--surface-danger-text)]",
    icon: AlertCircle,
  },
  // Degraded, not broken: the thing still works, with less than was asked for.
  // `error` would overstate it and `info` would understate it, and a notice
  // styled as neither gets read as neither. Uses the brand's theme-reactive
  // `--surface-warning-*` triple rather than a `warning` color utility —
  // `warning` is not registered in this package's `@theme`, so `bg-warning`
  // and friends emit no rule at all.
  warning: {
    bg: "bg-[var(--surface-warning-bg)]",
    border: "border-[var(--surface-warning-border)]",
    text: "text-[var(--surface-warning-text)]",
    icon: AlertTriangle,
  },
  success: { bg: "bg-[var(--code-success)]/5", border: "border-[var(--code-success)]/20", text: "text-[var(--code-success)]", icon: CheckCircle },
  info: { bg: "bg-background", border: "border-border", text: "text-muted-foreground", icon: AlertCircle },
};

export function StatusBanner({ type, message, detail, onDismiss, className }: StatusBannerProps) {
  const style = BANNER_STYLES[type];
  const Icon = style.icon;
  const isAnimated = type === "provisioning" || type === "connecting";
  // Every variant is inserted after first paint — a degradation arrives on a
  // live frame or an async status read, provisioning resolves, a connection
  // drops — so without a live region a screen reader is told nothing at all.
  // `alert` interrupts, which is right for a failure and wrong for a session
  // that still runs, so only `error` gets it.
  //
  // Known limit: the region enters the accessibility tree in the SAME mutation
  // as its text, because the caller mounts this component conditionally. That
  // is the case `alert` gets special insertion handling for and `status` does
  // not, so the polite variants are not guaranteed to be spoken. Announcing
  // them reliably needs a region that is already mounted and empty, which is a
  // change to what a caller renders, not to this component.
  const role = type === "error" ? "alert" : "status";

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-lg border px-3 py-2.5 font-sans text-sm",
        style.bg,
        style.border,
        className,
      )}
    >
      {/* The live region wraps the text and NOTHING interactive. Both `alert`
          and `status` carry an implicit `aria-atomic="true"`, so the region is
          announced as one unit — a Dismiss button inside it gets read out as
          part of the message, stripped of its button semantics and with no way
          to reach it, since focus never moves to a live region. */}
      <div role={role} className="flex min-w-0 flex-1 items-start gap-2.5">
        {/* While provisioning/connecting the spin is the only thing saying the
            work is still in flight, so it stays under reduced motion. */}
        <Icon
          className={cn("mt-0.5 h-4 w-4 shrink-0", style.text, isAnimated && "animate-spin")}
          {...(isAnimated ? { "data-motion": "essential" } : {})}
        />
        <div className="min-w-0 flex-1">
          <p className="break-words font-medium text-foreground">{message}</p>
          {detail && (
            <p className="mt-0.5 break-words font-mono text-xs text-muted-foreground tabular-nums">
              {detail}
            </p>
          )}
        </div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className={`ml-auto shrink-0 font-sans text-[length:inherit] font-medium leading-[inherit] text-muted-foreground transition-colors hover:text-foreground ${focusRing}`}
        >
          Dismiss
        </button>
      )}
    </div>
  );
}
