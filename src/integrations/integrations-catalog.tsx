"use client";

import { useState } from "react";
import {
  Alert, Button, Card, DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger, EmptyState,
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue, StatusPill,
  type StatusTone,
} from "@tangle-network/ui/primitives";
import { cn, focusFieldWithin, focusRing } from "@tangle-network/ui/utils";
import { AlertCircle, ExternalLink, MoreVertical, Search, Unplug } from "lucide-react";
import { ProviderIcon } from "./provider-logo";
import type {
  IntegrationDisplayConnection, IntegrationsCatalogProps, IntegrationsCatalogRow,
  IntegrationsProviderRow, IntegrationTone,
} from "./types";

/** The connection states a catalog tile shows, in the shared StatusPill vocabulary. */
export type IntegrationConnectionState = "connected" | "not_connected" | "error" | "pending";

const CONNECTION_TONES: Record<IntegrationConnectionState, StatusTone> = {
  connected: "success",
  not_connected: "neutral",
  error: "danger",
  pending: "warning",
};

/**
 * The one mapping from connection state to StatusPill tone. Amber means
 * pending only: "Not connected" is neutral, never warning.
 */
export function integrationConnectionTone(state: IntegrationConnectionState): StatusTone {
  return CONNECTION_TONES[state];
}

const OWNER_TONE_STATES: Record<IntegrationTone, IntegrationConnectionState> = {
  success: "connected",
  neutral: "not_connected",
  warning: "pending",
  error: "error",
};

/** The state, label and tone a catalog tile shows. */
export function integrationTileStatus(row: IntegrationsCatalogRow, { connecting = false }: { connecting?: boolean } = {}): {
  state: IntegrationConnectionState; label: string; tone: StatusTone;
} {
  const status = (state: IntegrationConnectionState, label: string) => ({ state, label, tone: integrationConnectionTone(state) });
  if (connecting) return status("pending", "Connecting…");
  if (row.kind === "app") {
    return row.installedCount > 0
      ? status("connected", `Installed · ${row.installedCount} ${row.installedCount === 1 ? "account" : "accounts"}`)
      : status("not_connected", "Not installed");
  }
  if (row.connections.length === 0) return status("not_connected", "Not connected");
  const connection = row.connections.find((item) => item.id === row.selectedConnectionId);
  if (!connection) return status("pending", "Select an account");
  return status(OWNER_TONE_STATES[connection.statusTone ?? "success"], connection.statusLabel);
}
export function catalogRowActive(row: IntegrationsCatalogRow): boolean {
  return row.kind === "app" ? row.installedCount > 0 : row.connections.length > 0;
}

export const integrationSelectContentClassName = "shadow-[var(--shadow-dropdown)]";
export const integrationSelectItemClassName = "focus:bg-[var(--accent-surface-strong)] data-[state=checked]:bg-[var(--accent-surface-strong)] data-[state=checked]:text-foreground";

/** A controlled selector shared by the catalog and detail; never picks an account. */
export function ConnectionSelector({ connections, value, onChange, label }: {
  connections: readonly IntegrationDisplayConnection[];
  value: string | null;
  onChange: (id: string | null) => void;
  label: string;
}) {
  const selectedIndex = connections.findIndex((connection) => connection.id === value);
  const accountLabel = (connection: IntegrationDisplayConnection) => {
    const display = connection.accountDisplay?.trim();
    if (!display) return connection.id;
    const duplicates = connections.filter((item) => item.accountDisplay?.trim() === display);
    if (duplicates.length < 2) return display;
    let length = Math.min(6, connection.id.length);
    while (length < connection.id.length && duplicates.some((item) => item.id !== connection.id && item.id.endsWith(connection.id.slice(-length)))) length++;
    return `${display} · ${length < connection.id.length ? "…" : ""}${connection.id.slice(-length)}`;
  };
  return (
    <Select value={selectedIndex < 0 ? "" : String(selectedIndex)}
      onValueChange={(next) => {
        if (next === "none") onChange(null);
        else {
          const connection = connections.find((_, index) => String(index) === next);
          if (connection) onChange(connection.id);
        }
      }}>
      <SelectTrigger aria-label={label} className={cn("h-10 w-full min-w-0 max-w-md data-[state=open]:border-primary data-[state=open]:bg-[var(--accent-surface-strong)]", selectedIndex >= 0 && "border-primary/30 bg-[var(--accent-surface-soft)]")}>
        <SelectValue placeholder="Select an account" />
      </SelectTrigger>
      <SelectContent className={integrationSelectContentClassName}>
        <SelectItem value="none" className={integrationSelectItemClassName}>Select an account</SelectItem>
        {connections.map((connection, index) => (
          <SelectItem key={connection.id} value={String(index)} className={integrationSelectItemClassName}>{accountLabel(connection)}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ConnectionMenu({ row, connection, onManage, onDisconnect, compact }: {
  compact: boolean;
  row: IntegrationsProviderRow;
  connection: IntegrationDisplayConnection;
  onManage: IntegrationsCatalogProps["onManage"];
  onDisconnect: IntegrationsCatalogProps["onDisconnect"];
}) {
  const manage = connection.capabilities.manage && (connection.manageHref || onManage);
  const disconnect = connection.capabilities.disconnect && onDisconnect;
  const actions = connection.actions ?? [];
  if (!manage && !disconnect && actions.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" data-testid={`menu-${row.providerId}`}
          aria-label={`More actions for ${row.title}`} title="More actions"
          className={cn("relative z-20 flex shrink-0 items-center justify-center rounded-md transition-colors", compact ? "h-6 w-6 text-muted-foreground/70 hover:bg-background hover:text-foreground focus-visible:bg-background focus-visible:text-foreground" : "h-7 w-7 text-muted-foreground hover:bg-accent hover:text-foreground", focusRing)}>
          <MoreVertical className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="start" className="min-w-[160px] rounded-md">
        {manage && (connection.manageHref ? (
          <DropdownMenuItem asChild>
            <a href={connection.manageHref}
              target={connection.manageInNewWindow ? "_blank" : undefined}
              rel={connection.manageInNewWindow ? "noopener noreferrer" : undefined}
              data-testid={`manage-item-${row.providerId}`}>
              <ExternalLink className="mr-2 h-4 w-4" /> Manage
            </a>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem data-testid={`manage-item-${row.providerId}`} onSelect={() => onManage?.(connection, row)}>
            <ExternalLink className="mr-2 h-4 w-4" /> Manage
          </DropdownMenuItem>
        ))}
        {actions.map((action) => (
          <DropdownMenuItem key={action.id} disabled={action.disabled} onSelect={action.onSelect}>
            {action.label}
          </DropdownMenuItem>
        ))}
        {disconnect && (manage || actions.length > 0) ? <DropdownMenuSeparator /> : null}
        {disconnect ? (
          <DropdownMenuItem data-testid={`disconnect-${row.providerId}`} className="text-destructive focus:text-destructive"
            onSelect={() => onDisconnect?.(connection, row)}>
            <Unplug className="mr-2 h-4 w-4" /> Disconnect
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Platform's catalog presentation, with app-owned state, destinations and effects. */
export function IntegrationsCatalog({
  rows, query, onQueryChange, categoryFilter = "", onCategoryFilterChange,
  sort, onSortChange, onSelectConnection, onConnect, onManage, onDisconnect,
  onRequestIntegration, onRetry, loading = false, error, actionError, connectError,
  busyProviderId, reserveConnectionContext = false, skeletonCount, pageSize, emptyCatalogLabel = "No integrations are available to connect yet.",
  title, description, layout = "cards", className,
}: IntegrationsCatalogProps) {
  const compact = layout === "tiles";
  const categories = [...new Set(rows.flatMap((row) => row.category ? [row.category] : []))].sort();
  const q = query.trim().toLowerCase();
  const filtered = rows.filter((row) =>
    (!categoryFilter || row.category === categoryFilter) &&
    (!q || `${row.title} ${row.providerId} ${row.description ?? ""}`.toLowerCase().includes(q)),
  );
  const hiddenActive = rows.filter((row) => catalogRowActive(row) && !filtered.includes(row)).length;
  const limit = pageSize ?? (compact ? 24 : 12);
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? filtered : filtered.filter((row, index) => index < limit || catalogRowActive(row));
  const state = error ? "error" : loading && rows.length === 0 ? "loading" : rows.length === 0 ? "empty" : "loaded";
  const gridClass = compact
    // Columns follow the catalog's own width, not the viewport, so a tile stays wide
    // enough (about 130px) for its status pill in a sidebar layout and on a phone.
    ? "grid grid-cols-2 gap-3 @md:grid-cols-3 @xl:grid-cols-4 @3xl:grid-cols-5 @4xl:grid-cols-6"
    : "grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3";
  const boxClass = cn(compact
    ? "flex min-w-0 aspect-square flex-col items-center justify-center gap-2 rounded-xl border p-3 text-center"
    : "flex min-w-0 min-h-[200px] flex-col gap-3 rounded-xl border p-4 text-left",
    compact && reserveConnectionContext && "w-full min-h-[136px]");
  const headerClass = cn("flex w-full min-w-0 gap-2", compact ? "flex-col items-center" : "items-start gap-3");
  // One fixed-height line for the status pill, so a skeleton tile measures the tile it becomes.
  // In a tile it may use the tile's whole width: the state is read in full, and the name gives way.
  const statusClass = cn("flex h-6 min-w-0 items-center", compact ? "-mx-3 self-stretch justify-center" : "w-full justify-start");
  const clearFilters = () => { onQueryChange(""); onCategoryFilterChange?.(""); };

  return (
    <section className={cn("@container w-full min-w-0 space-y-4", className)}
      aria-label={title ?? "Integrations"} aria-busy={loading}
      data-testid={state === "loading" ? "integrations-skeleton" : "integrations-panel"}
      data-catalog-state={state}>
      {title ? <header><h2 className="text-lg font-semibold">{title}</h2>{description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}</header> : null}
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className={cn("flex min-w-0 flex-1 items-center gap-2 rounded-lg border bg-card px-3 py-2", focusFieldWithin)}>
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input type="text" value={query} onChange={(event) => onQueryChange(event.target.value)}
            aria-label="Search integrations" placeholder="Search integrations…" autoFocus={compact}
            data-testid="integration-search" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
        </div>
        {onCategoryFilterChange ? (
          <Select value={categoryFilter ? `category:${categoryFilter}` : "all"}
            onValueChange={(value) => onCategoryFilterChange(value === "all" ? "" : value.slice("category:".length))}>
            <SelectTrigger aria-label="Filter by category" className="h-10 w-full sm:w-auto sm:min-w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className={integrationSelectContentClassName}>
              <SelectItem value="all" className={integrationSelectItemClassName}>All categories</SelectItem>
              {categoryFilter && !categories.includes(categoryFilter) ? <SelectItem value={`category:${categoryFilter}`} className={integrationSelectItemClassName}>{categoryFilter}</SelectItem> : null}
              {categories.map((category) => <SelectItem key={category} value={`category:${category}`} className={integrationSelectItemClassName}>{category}</SelectItem>)}
            </SelectContent>
          </Select>
        ) : null}
        {sort && onSortChange ? (
          <div role="group" aria-label="Sort integrations" className="flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card p-1">
            {([ ["featured", "Featured"], ["alpha", "A–Z"] ] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={sort === value} onClick={() => onSortChange(value)} data-testid={`sort-${value}`}
                className={cn("rounded-md px-2.5 py-1 text-xs font-medium transition-colors", focusRing, sort === value ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground")}>
                {label}
              </button>
            ))}
          </div>
        ) : null}
        {onRequestIntegration ? <Button variant="outline" onClick={() => onRequestIntegration(query.trim())}>Request an integration</Button> : null}
      </div>
      {actionError ? <p role="alert" className="text-sm text-destructive">{actionError}</p> : null}
      {connectError ? <p role="alert" data-testid="integration-connect-error" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{connectError}</p> : null}
      {(q || categoryFilter) && state === "loaded" ? <span role="status" className="sr-only">{filtered.length} matching integrations</span> : null}
      <div className={gridClass} data-testid="integrations-catalog-grid">
        {state === "loading" ? Array.from({ length: skeletonCount ?? limit }, (_, i) => (
          <Card key={i} aria-hidden="true" className={cn(boxClass, "animate-pulse")}>
            <div className={headerClass}>
              <div className="shrink-0 rounded-2xl bg-muted" style={{ width: 48, height: 48 }} />
              <div className="flex h-8 w-full items-center justify-center"><div className="h-2.5 w-3/4 rounded bg-muted" /></div>
            </div>
            <div className={statusClass}><div className="h-6 w-20 rounded-full bg-muted" /></div>
            {!compact ? <div className="mt-auto h-9 border-t border-border" /> : null}
          </Card>
        )) : state === "error" ? (
          // The danger triple reads red on every plane; text-destructive alone is a pale
          // red in dark themes (it must clear 4.5:1 on the popover) and read as white.
          <Alert tone="danger" icon={<AlertCircle />} className="col-span-full items-center">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
              <p className="break-words">{error}</p>
              {onRetry ? <Button variant="outline" size="sm" onClick={onRetry}>Retry</Button> : null}
            </div>
          </Alert>
        ) : filtered.length === 0 ? (
          <Card className="col-span-full min-h-[200px] min-w-0 rounded-xl p-4">
            <EmptyState title={state === "empty" ? "No integrations" : "No matches"}
              description={state === "empty" ? emptyCatalogLabel : `No integrations match "${query.trim()}".`} />
            {(q || categoryFilter) ? <div className="flex flex-col items-center gap-2">
              {hiddenActive > 0 ? <p className="text-sm text-muted-foreground">{hiddenActive} active integrations are hidden by your filters.</p> : null}
              <Button variant="outline" onClick={clearFilters}>Clear filters</Button>
            </div> : null}
          </Card>
        ) : visible.map((row) => {
          const provider = row.kind === "provider" ? row : undefined;
          const connection = provider?.connections.find((item) => item.id === provider.selectedConnectionId);
          const active = catalogRowActive(row);
          const canConnect = provider?.canConnect && onConnect;
          const connecting = busyProviderId === row.providerId;
          const wholeButton = !active && !!canConnect && !row.to;
          const manageHref = connection?.capabilities.manage ? connection.manageHref : undefined;
          const status = integrationTileStatus(row, { connecting });
          const pill = (
            <div className={statusClass}>
              <StatusPill tone={status.tone} size="sm" className={cn("max-w-full", compact && "px-1.5")} data-testid={`status-${row.providerId}`} data-tone={status.tone}>
                <span className="truncate">{status.label}</span>
              </StatusPill>
            </div>
          );
          const header = (
            <div className={headerClass}>
              <ProviderIcon id={row.kind === "app" ? row.logoProviderId : row.providerId}
                iconUrl={row.iconUrl} displayName={row.title} size={48} className="rounded-2xl" />
              <div className="flex h-8 w-full min-w-0 flex-col justify-center leading-4">
                {row.to ? <a href={row.to} className={cn("relative z-20 truncate text-sm font-medium hover:underline", focusRing)}>{row.title}</a> :
                  <span className={cn("w-full font-medium text-foreground", compact ? "text-xs" : "text-sm", connection?.accountDisplay ? "truncate" : "line-clamp-2")}>{row.title}</span>}
                {connection?.accountDisplay ? <span className="w-full truncate text-xs leading-4 text-muted-foreground" data-testid={`account-${row.providerId}`}>{connection.accountDisplay}</span> : null}
              </div>
            </div>
          );
          return (
            <Card key={`${row.kind}:${row.providerId}`} interactive={wholeButton || (compact && !!manageHref)}
              data-testid={`integration-${row.providerId}`} data-connected={active ? "true" : "false"}
              data-connection-state={status.state}
              data-connecting={connecting ? "true" : undefined} aria-busy={connecting || undefined}
              // The overlay button below is the control; its click bubbles here.
              onClick={wholeButton ? () => { if (!connecting && provider) onConnect?.(provider); } : undefined}
              title={connection?.accountDisplay ? `${row.title} — ${connection.accountDisplay}` : row.description ?? row.title}
              className={cn(boxClass, "group relative", connection?.detail && compact && "w-full min-h-[136px]")}>
              {wholeButton ? <button type="button" disabled={connecting} aria-label={`Connect ${row.title}`}
                data-testid={`connect-${row.providerId}`} className={cn("absolute inset-0 z-10 rounded-xl", focusRing)} /> : null}
              {compact && manageHref ? <a href={manageHref} target={connection?.manageInNewWindow ? "_blank" : undefined}
                rel={connection?.manageInNewWindow ? "noopener noreferrer" : undefined}
                aria-label={`Manage ${row.title}${connection?.manageInNewWindow ? " (opens in new window)" : ""}`}
                data-testid={`manage-${row.providerId}`} className={cn("absolute inset-0 z-10 rounded-xl", focusRing)} /> : null}
              {header}
              {provider && (provider.connections.length > 1 || (active && !connection)) ? (
                <div className="relative z-20 w-full min-w-0">
                  <ConnectionSelector connections={provider.connections} value={provider.selectedConnectionId}
                    onChange={(id) => onSelectConnection(row.providerId, id)} label={`Account for ${row.title}`} />
                </div>
              ) : null}
              {connection?.detail ? <span className="w-full truncate text-xs leading-4 text-muted-foreground" title={connection.detail}>{connection.detail}</span> : null}
              {pill}
              {!compact ? <div className="mt-auto flex min-h-9 items-center gap-2 border-t border-border pt-3">
                {row.kind === "app" ? <a href={row.to} className={cn("text-sm font-medium hover:underline", focusRing)}>{row.installedCount ? "Manage" : "Set up"}</a> :
                  !active && canConnect ? (wholeButton ? <span className="text-sm font-medium">{connecting ? "Connecting…" : "Connect"}</span> : <Button variant="outline" disabled={connecting} onClick={() => onConnect?.(row)}>{connecting ? "Connecting…" : "Connect"}</Button>) :
                  manageHref ? <a href={manageHref} target={connection?.manageInNewWindow ? "_blank" : undefined} rel={connection?.manageInNewWindow ? "noopener noreferrer" : undefined} data-testid={`manage-${row.providerId}`} className={cn("text-sm font-medium hover:underline", focusRing)}>Manage</a> :
                  connection?.capabilities.manage && onManage ? <Button variant="outline" onClick={() => onManage(connection, row)}>Manage</Button> : null}
                {provider && connection ? <div className="ml-auto"><ConnectionMenu compact={compact} key={connection.id} row={provider} connection={connection} onManage={onManage} onDisconnect={onDisconnect} /></div> : null}
              </div> : provider && connection ? <div className="absolute right-1.5 top-1.5 z-20"><ConnectionMenu compact={compact} key={connection.id} row={provider} connection={connection} onManage={onManage} onDisconnect={onDisconnect} /></div> : null}
            </Card>
          );
        })}
      </div>
      {state === "loaded" && visible.length < filtered.length ? (
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => setShowAll(true)} data-testid="integrations-show-all">
            Show all {filtered.length} integrations
          </Button>
        </div>
      ) : null}
    </section>
  );
}
