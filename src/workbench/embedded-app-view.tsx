"use client"

import * as React from "react"
import { Button } from "@tangle-network/ui/primitives"
import { ExternalLink, RotateCw } from "lucide-react"
import { cn } from "../lib/utils"
import { ShellHeader } from "../workspace/shell-header"
import { previewAccessLabel, previewReadinessLabel, safePreviewUrl, type PreviewAccess, type PreviewReadiness } from "./preview-policy"

export interface EmbeddedApp {
  /** Stable app identity. The host uses it to preserve selection across updates. */
  id: string
  name: string
  /** Resolved, credential-free sandbox preview URL. */
  previewUrl?: string
  /** The host supplies this state from its application or preview service. */
  status: "starting" | "ready" | "unavailable"
  statusMessage?: string
}

export interface EmbeddedAppViewProps {
  app: EmbeddedApp
  /** Product-approved origins, obtained independently of the app URL. */
  allowedOrigins?: readonly string[]
  /** Service-observed HTTP result. Never derive it from iframe load. */
  readiness?: PreviewReadiness
  /** Enforced access policy, supplied by the host service. */
  access?: PreviewAccess
  /** Product actions beside the app name in the ready preview header. */
  toolbarActions?: React.ReactNode
  /** Recheck or restart the preview through the host's own service. */
  onRetry?: () => void
  className?: string
}

/** One load of the app. The caller remounts it to load again. */
function PreviewFrame({ url, title }: { url: string; title: string }) {
  const [state, setState] = React.useState<"loading" | "slow" | "loaded">("loading")
  React.useEffect(() => {
    const timer = setTimeout(() => setState((now) => now === "loading" ? "slow" : now), 8000)
    return () => clearTimeout(timer)
  }, [])
  // A frame on the page's own origin with both scripts and its origin could remove its own sandbox.
  const ownOrigin = typeof window !== "undefined" && new URL(url).origin === window.location.origin
  return (
    <div className="relative min-h-0 min-w-0 flex-1 bg-surface-container-lowest">
      <iframe src={url} title={title} className="h-full w-full border-0 bg-white" referrerPolicy="no-referrer"
        sandbox={ownOrigin ? "allow-scripts allow-forms" : "allow-scripts allow-same-origin allow-forms"}
        onLoad={() => setState("loaded")} />
      {state !== "loaded" && <div role="status" className="pointer-events-none absolute inset-0 flex items-center justify-center bg-surface-container-lowest">
        <p className="px-4 text-center text-sm text-muted-foreground">
          {state === "slow" ? "The preview frame is still loading. This does not establish whether the application is ready." : "Loading preview frame…"}
        </p>
      </div>}
    </div>
  )
}

/**
 * An app-sized preview surface for a product workspace.
 * The host owns app discovery, persistence, access policy, and readiness checks.
 */
export function EmbeddedAppView({ app, allowedOrigins, readiness, access, toolbarActions, onRetry, className }: EmbeddedAppViewProps) {
  const [reloads, setReloads] = React.useState(0)
  let previewUrl: string | null = null
  let urlError: string | null = null
  if (app.status === "ready") {
    try {
      previewUrl = safePreviewUrl(app.previewUrl ?? "", allowedOrigins)
    } catch (failure) {
      urlError = failure instanceof Error ? failure.message : "Preview URL is invalid."
    }
  }

  if (previewUrl) {
    return (
      <section aria-label={`${app.name} app`} className={cn("h-full w-full min-h-0 min-w-0", className)}>
        {/* Another app starts with its own header: no menu or dialog of the last one stays open. */}
        <div key={app.id} className="flex h-full min-h-0 min-w-0 flex-col bg-surface-container">
          <ShellHeader className="min-w-0 gap-1 overflow-x-auto px-2">
            <h2 className="min-w-11 flex-1 truncate text-sm font-medium text-foreground" title={app.name}>{app.name}</h2>
            {toolbarActions && <div className="flex shrink-0 items-center gap-1">{toolbarActions}</div>}
            <div className="flex shrink-0 items-center">
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => setReloads((count) => count + 1)} aria-label={`Reload ${app.name}`}>
                <RotateCw aria-hidden="true" className="size-4" />
              </Button>
              <Button asChild type="button" variant="ghost" size="icon-sm">
                <a href={previewUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${app.name} in new tab`}>
                  <ExternalLink aria-hidden="true" className="size-4" />
                </a>
              </Button>
            </div>
          </ShellHeader>
          {(readiness || access) && <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-3 py-2 text-xs text-muted-foreground">
            <span>{previewAccessLabel(access)}</span>
            <span role="status">{previewReadinessLabel(readiness)}</span>
            {readiness && "checkedAt" in readiness && <time dateTime={readiness.checkedAt}>Checked {readiness.checkedAt}</time>}
            {access && "expiresAt" in access && access.expiresAt && <time dateTime={access.expiresAt}>Expires {access.expiresAt}</time>}
          </div>}
          <PreviewFrame key={`${previewUrl}:${reloads}`} url={previewUrl} title={app.name} />
        </div>
      </section>
    )
  }

  const starting = app.status === "starting"
  const message = starting
    ? app.statusMessage ?? "The app preview is starting."
    : urlError ?? app.statusMessage ?? "The app preview is unavailable."

  return (
    <section aria-label={`${app.name} app`} className={cn("flex h-full w-full min-h-0 min-w-0 flex-col bg-surface-container", className)}>
      <div className="flex min-h-0 flex-1 items-center justify-center p-6">
        <div className="max-w-md text-center">
          <h2 className="text-base font-medium text-foreground">{app.name}</h2>
          <p role={starting ? "status" : "alert"} className="mt-2 text-sm text-muted-foreground">{message}</p>
          {(readiness || access) && (
            <p className="mt-2 text-xs text-muted-foreground">
              {previewReadinessLabel(readiness)} · {previewAccessLabel(access)}
            </p>
          )}
          {!starting && onRetry && (
            <Button type="button" variant="outline" size="sm" className="mt-4" onClick={onRetry}>
              Retry preview
            </Button>
          )}
        </div>
      </div>
    </section>
  )
}
