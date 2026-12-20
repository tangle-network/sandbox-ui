import { createRequire } from "node:module"
import { cp, mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import postcss from "postcss"
import tailwindcss from "@tailwindcss/postcss"
import {
  assertBuiltAgainstPeerFloor,
  assertTextRamp,
  collectForwardedTokenUtilities,
  validateBuiltCss,
} from "./validate-built-css.mjs"

import { withEntrySources } from "./tailwind-entry.mjs"

const rootDir = dirname(fileURLToPath(new URL("../package.json", import.meta.url)))
const srcStylesDir = join(rootDir, "src", "styles")
const distDir = join(rootDir, "dist")

// Resolve brand's tokens.css via Node's package-exports so `dist/tokens.css`
// is byte-identical to whatever brand publishes — single source of truth.
// Touching the brand package is the only way to change tokens; sandbox-ui
// only re-ships them.
const require = createRequire(import.meta.url)
const brandTokensPath = require.resolve("@tangle-network/brand/styles/tokens.css")

await mkdir(distDir, { recursive: true })
await cp(brandTokensPath, join(distDir, "tokens.css"))

const globalsCss = await readFile(join(srcStylesDir, "globals.css"), "utf8")
const from = join(srcStylesDir, "globals.css")

// Tailwind resolves every `@import` itself, through package exports, exactly as
// it does in a consumer that compiles the `./tailwind.css` source entry. Using
// the consumer's own resolution path here keeps the precompiled bundle and the
// source entry from drifting apart.
const result = await postcss([tailwindcss()]).process(globalsCss, { from })

// Build-output sanity: no URL @imports leak into dist, and every token-backed
// utility the forwarded UI source uses actually emits a rule. The second check
// reads the SAME `src/` tree the `@source` globs scan, so the requirement and
// the scan can never disagree about which version of the peer is in play.
// Resolved as a PATH rather than through package-exports, because this must be
// the same tree the `@source` glob in globals.css walks
// (`../../node_modules/@tangle-network/ui/src/**`). Going through Node's
// resolver would also fail outright — `@tangle-network/ui` does not export
// `./package.json`.
const uiDir = join(rootDir, "node_modules", "@tangle-network", "ui")
const legacyUiDir = join(rootDir, "node_modules", "ui-11-floor")

const manifest = JSON.parse(await readFile(join(rootDir, "package.json"), "utf8"))
const brand = JSON.parse(await readFile(join(rootDir, "node_modules/@tangle-network/brand/package.json"), "utf8"))
assertBuiltAgainstPeerFloor(brand.version, manifest.peerDependencies["@tangle-network/brand"], {
  exact: true, packageName: "@tangle-network/brand",
})

const [legacyFloor, currentFloor, ...otherFloors] = manifest.peerDependencies["@tangle-network/ui"].split("||").map(range => range.trim())
if (!currentFloor || otherFloors.length) throw new Error("Provide a CSS source tree for each supported UI major")
for (const [dir, range] of [[uiDir, currentFloor], [legacyUiDir, legacyFloor]]) {
  const ui = JSON.parse(await readFile(join(dir, "package.json"), "utf8"))
  assertBuiltAgainstPeerFloor(ui.version, range, { exact: true })
  validateBuiltCss(result.css, {
    from: join(distDir, "globals.css"),
    requiredUtilities: collectForwardedTokenUtilities(join(dir, "src")),
  })
}
assertTextRamp(result.css)

await writeFile(join(distDir, "globals.css"), result.css)
await writeFile(join(distDir, "styles.css"), result.css)

// Both stylesheet entries include the authored Sandbox rules.
const tailwindEntry = await readFile(join(srcStylesDir, "tailwind.css"), "utf8")
const authored = postcss.parse(globalsCss, { from })
for (const node of [...authored.nodes]) {
  const buildImport = node.type === "atrule" && node.name === "import" &&
    /^["'](?:tailwindcss|\.\/tailwind\.css)["']/.test(node.params)
  if (node.type === "comment" || (node.type === "atrule" && node.name === "source") || buildImport) node.remove()
}
// Tailwind caches the compiler by input path. Reusing globals.css here can
// append that entire compiled sheet after the host's responsive utilities.
// Keep the same directory for relative imports, with a distinct input identity.
const authoredStyles = await postcss([tailwindcss()]).process(authored, {
  from: join(srcStylesDir, "sandbox-authored.css"),
})
await writeFile(join(distDir, "tailwind.css"), withEntrySources(`${tailwindEntry}\n${authoredStyles.css}`))
