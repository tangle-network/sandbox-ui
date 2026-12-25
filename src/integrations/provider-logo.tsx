/**
 * Provider branding: resolve a connector/provider slug to a logo and render it
 * with graceful fallbacks. Shared by the integrations catalog tiles and the
 * assistant's proposal card (its integration-requirement rows), so both surfaces
 * show the same brand mark for a given provider from one source of truth.
 *
 * Dependency-light on purpose — only React — so it can be pulled into the
 * always-loaded assistant entry without dragging the integrations panel's tree
 * along with it.
 */

import { SharedProductMark, sharedIntegrationArtwork } from "../lib/shared-product-mark";
import * as React from "react";

/** Strip separators and common suffixes so "Outlook-Mail" / "stripe_pack" map to
 *  one stable key. */
export function normalizeProviderId(id: string): string {
  return id
    .toLowerCase()
    .replace(/[_\s]+/g, "-")
    .replace(/-(business|oauth|api|app|mail|sms|pack|connector|v\d+)$/g, "");
}

/**
 * Logo URLs to try for a provider, most specific first: the caller's `iconUrl`,
 * then the shared list in `@tangle-network/ui`. A provider whose artwork ships
 * in that package has no URL here. UI releases before the list only get the
 * connector catalog's default address.
 */
export function providerLogoCandidates({ id, iconUrl }: {
  id: string;
  iconUrl?: string | null;
}): string[] {
  const key = id.trim().toLowerCase();
  const shared = sharedIntegrationArtwork
    ? sharedIntegrationArtwork(id).urls
    : key ? [`https://cdn.activepieces.com/pieces/${encodeURIComponent(key)}.png`] : [];
  return iconUrl ? [iconUrl, ...shared] : [...shared];
}

/** Deterministic accent color for the monogram fallback, keyed off the id. */
export function monogramColor(seed: string): string {
  const palette = [
    "#6366f1",
    "#8b5cf6",
    "#ec4899",
    "#f43f5e",
    "#f97316",
    "#eab308",
    "#22c55e",
    "#14b8a6",
    "#0ea5e9",
    "#3b82f6",
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length];
}

export interface ProviderIconProps {
  /** Provider/connector slug, e.g. "github". */
  id: string;
  /** Explicit icon URL, tried before the shared list. */
  iconUrl?: string | null;
  /** Name for the monogram fallback initial; defaults to the id. */
  displayName?: string;
  /** Square edge length in px. Default 24. */
  size?: number;
  className?: string;
}

/**
 * A provider's brand mark: the resolved logo, walking a candidate chain on load
 * error, and a deterministic monogram tile when no logo resolves. Rounding is
 * left to the caller's `className` so the same component fits a large catalog
 * tile and a small inline requirement row.
 */
export function ProviderIcon({
  id,
  iconUrl,
  displayName,
  size = 24,
  className,
}: ProviderIconProps) {
  const candidates = React.useMemo(
    () => providerLogoCandidates({ id, iconUrl }),
    [id, iconUrl],
  );
  const [index, setIndex] = React.useState(0);
  const [missingMark, setMissingMark] = React.useState<string>();
  // Reset the candidate cursor when the inputs that build the chain change, so an
  // instance reused for a different provider — or the same id with a new iconUrl —
  // doesn't strand on the prior chain's exhausted cursor (or the monogram).
  // Keyed on both `id` and `iconUrl` since both feed `providerLogoCandidates`.
  // React's "adjust state on prop change during render" pattern. The space
  // separator can't appear in a normalized slug or a URL, so the key is unambiguous.
  const candidateKey = `${id} ${iconUrl ?? ""}`;
  const [seenKey, setSeenKey] = React.useState(candidateKey);
  if (candidateKey !== seenKey) {
    setSeenKey(candidateKey);
    setIndex(0);
  }
  const label = (displayName ?? id).trim();
  const markName = sharedIntegrationArtwork?.(id).mark?.id ?? (normalizeProviderId(id) || label);
  const src = candidates[index];
  if (SharedProductMark && (!iconUrl || index > 0)) {
    const mark = <SharedProductMark name={markName} size={size} className={className} decorative />;
    if (!src) return mark;
    if (missingMark !== markName) {
      // UI 12 identifies its monogram on the rendered mark. Try the existing
      // external artwork when no catalog image exists, keeping it off the network otherwise.
      return <span className="inline-flex shrink-0" ref={(node) => {
        if (node?.firstElementChild?.getAttribute("data-product-mark") === "fallback") setMissingMark(markName);
      }}>{mark}</span>;
    }
  }
  const initial = label.charAt(0).toUpperCase() || "?";
  // The catalog's default GitHub mark is monochrome black. Invert only that
  // derived mark for dark themes; caller-provided brand artwork keeps its
  // original colors.
  const usesDefaultGithubMark =
    !iconUrl && normalizeProviderId(id) === "github";

  if (!src) {
    return (
      <span
        className={`flex shrink-0 items-center justify-center font-semibold text-white ${className ?? ""}`}
        style={{
          width: size,
          height: size,
          backgroundColor: monogramColor(id),
          fontSize: Math.round(size * 0.42),
        }}
        aria-hidden
      >
        {initial}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      className={`shrink-0 object-contain ${usesDefaultGithubMark ? "dark:invert [[data-sandbox-theme='']_&]:invert" : ""} ${className ?? ""}`}
      style={{ width: size, height: size }}
      onError={() => setIndex((i) => i + 1)}
    />
  );
}
