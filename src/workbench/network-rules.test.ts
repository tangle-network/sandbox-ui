import { describe, expect, it } from "vitest"
import {
  allowHosts,
  blockHost,
  type NetworkCheck,
  type NetworkPolicy,
  type NetworkRow,
  networkPolicyPatch,
  reachesHost,
  readHosts,
  sameNetworkPolicy,
  withMode,
} from "./network-rules"

const developer = ["github.com", "crates.io"]
const covers: NetworkCheck = (policy, host) =>
  policy.mode === "open" ||
  (policy.mode === "strict" &&
    ((policy.includeImplicitDomains === true && developer.includes(host)) ||
      (policy.allowDomains ?? []).some((entry) => {
        const domain = typeof entry === "string" ? entry : entry.domain
        return domain.startsWith("*.") ? host.endsWith(domain.slice(1)) : host === domain
      })))

const strict = (allowDomains: string[], includeImplicitDomains = false): NetworkPolicy => ({
  mode: "strict",
  allowDomains,
  includeImplicitDomains,
})
const row = (host: string, allowed = 1, more: Partial<NetworkRow> = {}): NetworkRow => ({
  host,
  allowed,
  rejected: 0,
  ...more,
})
const reached = (policy: NetworkPolicy, rows: NetworkRow[]) =>
  rows.filter((each) => reachesHost(covers, policy, each)).map((each) => each.host)

describe("the network wall's rules", () => {
  it("allows a refused host and keeps everything else as it was", () => {
    const rows = [row("paste.example", 0, { rejected: 3 }), row("github.com")]
    const next = allowHosts(strict([], true), ["paste.example"])
    expect(networkPolicyPatch(next)).toEqual(strict(["paste.example"], true))
    expect(reached(next, rows)).toEqual(["paste.example", "github.com"])
  })

  it("refuses one host by naming the ones that stay", () => {
    const rows = [row("github.com"), row("crates.io"), row("tracker.example")]
    const open = blockHost(covers, { mode: "open" }, rows[2], rows)
    expect(networkPolicyPatch(open)).toEqual(strict(["github.com", "crates.io"]))
    // A developer host has no entry of its own, so the group closes and the other one in use is named.
    const developers = blockHost(covers, strict([], true), rows[0], rows)
    expect(networkPolicyPatch(developers)).toEqual(strict(["crates.io"]))
  })

  it("drops the wildcard that covers a refused host", () => {
    const rows = [row("a.example.com"), row("b.example.com")]
    const next = blockHost(covers, strict(["*.example.com"]), rows[0], rows)
    expect(reached(next, rows)).toEqual(["b.example.com"])
  })

  it("keeps a host the sandbox holds a key for in any strict list, and not when blocked", () => {
    const rows = [row("api.provider.example", 5, { keyed: true })]
    expect(reached(strict([]), rows)).toEqual(["api.provider.example"])
    expect(reached({ mode: "blocked" }, rows)).toEqual([])
  })

  it("turns strict from open without cutting off a host in use", () => {
    const open: NetworkPolicy = { mode: "open" }
    expect(withMode(open, open, "strict", [row("github.com", 4)])).toEqual(strict(["github.com"]))
    // With nothing used yet it starts from the developer hosts.
    expect(withMode(open, open, "strict", [])).toEqual({ mode: "strict", includeImplicitDomains: true })
  })

  it("compares two policies by what they reach, not by order or by what is left out", () => {
    expect(sameNetworkPolicy(strict(["a.example", "b.example"]), { mode: "strict", allowDomains: ["b.example", "a.example"] })).toBe(true)
    expect(sameNetworkPolicy({ mode: "blocked" }, { mode: "blocked", allowControlPlane: true })).toBe(false)
  })

  it("reads hosts from pasted links and names the one it cannot", () => {
    expect(readHosts("https://api.github.com/repos, *.example.com\nexample.com")).toEqual({
      hosts: ["api.github.com", "*.example.com", "example.com"],
    })
    expect(readHosts("api.github.com localhost").bad).toBe("localhost")
  })
})
