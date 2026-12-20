// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import {
  normalizeProviderId,
  ProviderIcon,
  providerLogoCandidates,
} from "./provider-logo";

afterEach(cleanup);

describe("normalizeProviderId", () => {
  it("lowercases, separates, and strips common suffixes", () => {
    expect(normalizeProviderId("Outlook-Mail")).toBe("outlook");
    expect(normalizeProviderId("stripe_pack")).toBe("stripe");
    expect(normalizeProviderId("Google Sheets")).toBe("google-sheets");
  });
});

describe("providerLogoCandidates", () => {
  it("sends protocol connectors straight to the monogram, keeping a supplied iconUrl", () => {
    for (const id of ["email", "smtp", "webhook"]) expect(providerLogoCandidates({ id })).toEqual([]);
    expect(providerLogoCandidates({ id: "email", iconUrl: "https://x.test/mail.svg" })).toEqual(["https://x.test/mail.svg"]);
  });

  it("pins Adobe Sign to a source that resolves before any CDN guess", () => {
    expect(providerLogoCandidates({ id: "adobesign" })[0]).toContain("adobe.com");
  });

  it("resolves the ActivePieces CDN by id, then a simpleicons slug", () => {
    expect(providerLogoCandidates({ id: "github" })).toEqual([
      "https://cdn.activepieces.com/pieces/github.png",
      "https://cdn.simpleicons.org/github",
    ]);
  });

  it("draws ph0ny's wordmark inside the tile instead of its clipped favicon", () => {
    for (const id of ["phony", "ph0ny"]) {
      const [first] = providerLogoCandidates({ id });
      expect(first.startsWith("data:image/svg+xml,")).toBe(true);
      const svg = decodeURIComponent(first.slice("data:image/svg+xml,".length));
      expect(svg).toContain('viewBox="0 0 64 64"');
      expect(svg).toContain('textLength="50"');
      expect(svg).toContain(">ph0ny</text>");
      expect(first).not.toContain("google.com/s2/favicons");
    }
  });

  it("puts the ActivePieces CDN first for a long-tail provider", () => {
    expect(providerLogoCandidates({ id: "attio" })[0]).toBe(
      "https://cdn.activepieces.com/pieces/attio.png",
    );
  });

  it("uses a pinned override before the default ActivePieces path", () => {
    const out = providerLogoCandidates({ id: "anthropic" });
    expect(out[0]).toBe("https://cdn.activepieces.com/pieces/claude.png");
    // The default `/anthropic.png` path still follows as a candidate.
    expect(out).toContain("https://cdn.activepieces.com/pieces/anthropic.png");
  });

  it("keeps the curated simpleicons slug as a fallback after the CDN", () => {
    const out = providerLogoCandidates({ id: "google-sheets" });
    expect(out[0]).toBe(
      "https://cdn.activepieces.com/pieces/google-sheets.png",
    );
    expect(out).toContain("https://cdn.simpleicons.org/googlesheets");
  });

  it("tries an explicit iconUrl before everything else", () => {
    const out = providerLogoCandidates({
      id: "github",
      iconUrl: "https://example.test/gh.png",
    });
    expect(out[0]).toBe("https://example.test/gh.png");
    expect(out).toContain("https://cdn.activepieces.com/pieces/github.png");
  });

  it("yields no candidates for an empty id (drives the monogram fallback)", () => {
    expect(providerLogoCandidates({ id: "" })).toEqual([]);
  });
});

describe("ProviderIcon", () => {
  it("renders the resolved logo image for a known provider", () => {
    const { container } = render(<ProviderIcon id="github" size={16} />);
    expect(container.querySelector('[data-product-mark="github"]')).not.toBeNull();
  });

  it("respects a supplied icon URL and normalizes a connector suffix", () => {
    const { container, rerender } = render(<ProviderIcon id="GitHub-App" size={16} />);
    expect(container.querySelector('[data-product-mark="github"]')).not.toBeNull();

    rerender(
      <ProviderIcon
        id="github"
        iconUrl="https://example.test/brand-github.png"
        size={16}
      />,
    );
    expect(container.querySelector("img")?.src).toBe("https://example.test/brand-github.png");
  });

  it("keeps an existing artwork source when the shared catalog has no mark", () => {
    const { container } = render(<ProviderIcon id="attio" />);
    expect(container.querySelector("img")?.getAttribute("src")).toBe(providerLogoCandidates({ id: "attio" })[0]);
  });

  it("falls back to a monogram tile when no logo can resolve", () => {
    const { container } = render(
      <ProviderIcon id="" displayName="Zephyr" size={16} />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toBe("Z");
  });

  it("resets the candidate cursor when iconUrl changes for the same id", () => {
    const { container, rerender } = render(
      <ProviderIcon id="acme" iconUrl="https://a.test/old.png" size={16} />,
    );
    const first = container.querySelector("img");
    expect(first?.getAttribute("src")).toBe("https://a.test/old.png");
    // The explicit icon fails to load → cursor advances off it.
    fireEvent.error(first as HTMLImageElement);
    expect(container.querySelector("img")?.getAttribute("src")).not.toBe(
      "https://a.test/old.png",
    );
    // A new iconUrl for the SAME id must reset the cursor and be tried first —
    // not stay stranded on the prior, exhausted chain.
    rerender(
      <ProviderIcon id="acme" iconUrl="https://a.test/new.png" size={16} />,
    );
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "https://a.test/new.png",
    );
  });
});
