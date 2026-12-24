/** Which hosts a sandbox can reach. Strict reaches the list, and the developer hosts too when they are included. */
export interface NetworkPolicy {
  mode: "open" | "strict" | "blocked"
  allowDomains?: (string | { domain: string; allowPrivateIps: string[] })[]
  includeImplicitDomains?: boolean
  /** Blocked only: Tangle's own hosts stay reachable. */
  allowControlPlane?: boolean
}

/** One host behind the wall: what the sandbox asked of it and what it was last answered. */
export interface NetworkRow {
  host: string
  allowed: number
  rejected: number
  lastAt?: string
  /** Reached though the saved list does not cover it: a model provider this sandbox holds a key for. */
  keyed?: boolean
}

/** One request, as the proxy answered it. */
export interface NetworkRequest {
  host: string
  action: "allow" | "reject"
  /** ISO time. */
  at: string
  /** What the host answered. Without one, a request that was let through got no answer. */
  status?: number
  /** Identical refusals this one stands for. */
  count?: number
  /** One of Tangle's own hosts, which share a line. */
  tangle?: boolean
}

/** Whether a policy lets a host through. The app passes the same check its proxy enforces. */
export type NetworkCheck = (policy: NetworkPolicy, host: string) => boolean

/** The hosts `includeImplicitDomains` adds to strict, as a person knows them. */
export const DEVELOPER_HOSTS =
  "npm, PyPI, crates.io, GitHub, GitLab, Hugging Face, Debian and Ubuntu packages, container registries and model providers"

/** Most entries `allowDomains` takes. */
const MAX_ALLOWED = 100

type AllowEntry = NonNullable<NetworkPolicy["allowDomains"]>[number]
const domainOf = (entry: AllowEntry) =>
  (typeof entry === "string" ? entry : entry.domain).toLowerCase()

export const reachesTangle = (policy: NetworkPolicy) =>
  policy.mode !== "blocked" || policy.allowControlPlane === true

/** Whether `policy` lets the sandbox reach a host, by the check or by a key it holds. */
export const reachesHost = (covers: NetworkCheck, policy: NetworkPolicy, row: NetworkRow): boolean =>
  covers(policy, row.host) || (policy.mode === "strict" && row.keyed === true)

/** Lets hosts through. From blocked, only them. */
export function allowHosts(
  policy: NetworkPolicy,
  hosts: readonly string[],
): NetworkPolicy {
  if (policy.mode === "open") return policy
  const list = policy.mode === "blocked" ? [] : (policy.allowDomains ?? [])
  const known = new Set(list.map(domainOf))
  return {
    mode: "strict",
    allowDomains: [...list, ...hosts.filter((host) => !known.has(host))],
    includeImplicitDomains:
      policy.mode === "strict" && policy.includeImplicitDomains === true,
  }
}

/**
 * Refuses one host. There is no block list, so refusing a host the policy
 * covers some other way (open, a wildcard, the developer list) means naming the
 * hosts that stay.
 */
export function blockHost(
  covers: NetworkCheck,
  policy: NetworkPolicy,
  row: NetworkRow,
  rows: readonly NetworkRow[],
): NetworkPolicy {
  const list = policy.mode === "strict" ? (policy.allowDomains ?? []) : []
  const kept = list.filter(
    (entry) => !covers({ mode: "strict", allowDomains: [domainOf(entry)] }, row.host),
  )
  const next: NetworkPolicy = {
    mode: "strict",
    allowDomains: kept,
    includeImplicitDomains:
      policy.mode === "strict" && policy.includeImplicitDomains === true,
  }
  if (reachesHost(covers, next, row)) next.includeImplicitDomains = false
  const stays = rows.filter(
    (other) =>
      other.host !== row.host &&
      reachesHost(covers, policy, other) &&
      !reachesHost(covers, next, other),
  )
  return allowHosts(
    next,
    stays.map((other) => other.host),
  )
}

/**
 * Changes the mode. Strict drawn from open starts from what the sandbox used:
 * those hosts stay and any other is refused. With nothing used yet it starts
 * from the developer list.
 */
export function withMode(
  policy: NetworkPolicy,
  saved: NetworkPolicy,
  mode: NetworkPolicy["mode"],
  rows: readonly NetworkRow[],
): NetworkPolicy {
  if (mode === policy.mode) return policy
  if (mode === saved.mode) return saved
  if (mode === "open") return { mode }
  if (mode === "blocked") return { mode, allowControlPlane: true }
  const used = rows.filter((row) => row.allowed > 0).map((row) => row.host)
  return used.length > 0 && used.length <= MAX_ALLOWED
    ? { mode, allowDomains: used, includeImplicitDomains: false }
    : { mode, includeImplicitDomains: true }
}

/** The policy as the PATCH takes it: every field strict and blocked read is stated, so none is left over from before. */
export function networkPolicyPatch(policy: NetworkPolicy): NetworkPolicy {
  if (policy.mode === "strict")
    return {
      mode: "strict",
      allowDomains: policy.allowDomains ?? [],
      includeImplicitDomains: policy.includeImplicitDomains === true,
    }
  if (policy.mode === "blocked")
    return {
      mode: "blocked",
      allowControlPlane: policy.allowControlPlane === true,
    }
  return { mode: "open" }
}

const policyKey = (policy: NetworkPolicy) => {
  const { allowDomains, ...rest } = networkPolicyPatch(policy)
  return JSON.stringify([rest, (allowDomains ?? []).map(domainOf).sort()])
}
export const sameNetworkPolicy = (a: NetworkPolicy, b: NetworkPolicy) =>
  policyKey(a) === policyKey(b)

/** The rule in force, in one sentence. */
export function describeNetworkPolicy(policy: NetworkPolicy): string {
  if (policy.mode === "open") return "This sandbox can reach any public host."
  if (policy.mode === "blocked")
    return policy.allowControlPlane
      ? "This sandbox can reach Tangle only, which is where its models answer."
      : "This sandbox can reach nothing outside, its models included."
  const count = policy.allowDomains?.length ?? 0
  if (policy.includeImplicitDomains)
    return `This sandbox can reach common developer hosts, such as package registries and GitHub${count ? `, and ${count} more you named` : ""}. Any other host is refused.`
  return count
    ? "This sandbox can reach the hosts you named. Any other host is refused."
    : "This sandbox can reach its models. Any other host is refused."
}

const DOMAIN =
  /^(\*\*?\.)?([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/

/** Host names from whatever was pasted: links, one per line, or separated by commas. */
export function readHosts(text: string): { hosts: string[]; bad?: string } {
  const hosts: string[] = []
  for (const word of text.split(/[\s,]+/).filter(Boolean)) {
    const host = word
      .toLowerCase()
      .replace(/^[a-z]+:\/\//, "")
      .replace(/[/:?#].*$/, "")
    if (!DOMAIN.test(host)) return { hosts: [], bad: word }
    if (!hosts.includes(host)) hosts.push(host)
  }
  return { hosts }
}
