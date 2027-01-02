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
  it("reads the shared list, and has no address for artwork that ships with it", () => {
    expect(providerLogoCandidates({ id: "anthropic" })).toEqual(["https://cdn.activepieces.com/pieces/claude.png"]);
    for (const id of ["github", "email", "plaid", ""]) expect(providerLogoCandidates({ id })).toEqual([]);
  });

  it("tries an explicit iconUrl before everything else", () => {
    const iconUrl = "https://example.test/attio.png";
    expect(providerLogoCandidates({ id: "attio", iconUrl })).toEqual([iconUrl, ...providerLogoCandidates({ id: "attio" })]);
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

  it("draws the shared mark for another id of the same app", () => {
    const { container } = render(<ProviderIcon id="jira-cloud" size={16} />);
    expect(container.querySelector('[data-product-mark="jira"]')).not.toBeNull();
  });

  it("keeps an existing artwork source when the shared catalog has no mark", () => {
    const { container } = render(<ProviderIcon id="attio" />);
    expect(container.querySelector("img")?.getAttribute("src")).toBe(providerLogoCandidates({ id: "attio" })[0]);
  });

  it("puts every picture on the same light plate, whoever supplied it", () => {
    const plate = (iconUrl?: string) => {
      const { container, unmount } = render(<ProviderIcon id="attio" iconUrl={iconUrl} size={48} />);
      const { backgroundColor, padding, boxSizing } = container.querySelector("img")!.style;
      unmount();
      return { backgroundColor, padding, boxSizing };
    };
    const catalog = plate();
    expect(catalog).toEqual({ backgroundColor: "rgb(255, 255, 255)", padding: "4px", boxSizing: "border-box" });
    expect(plate("https://example.test/dark-ink.png")).toEqual(catalog);
  });

  it("draws the shared placeholder when no logo can resolve", () => {
    const { container } = render(
      <ProviderIcon id="" displayName="Zephyr" size={16} />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector('[data-product-mark="fallback"]')).not.toBeNull();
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
