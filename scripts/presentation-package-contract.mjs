import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { build, preview } from "vite";
import tailwindcss from "@tailwindcss/postcss";
import { chromium } from "playwright";
import { assertBuiltAgainstPeerFloor, peerFloor } from "./validate-built-css.mjs";

async function loadPreviewStyles(page, port, emittedStyles) {
  const origin = `http://127.0.0.1:${port}`;
  const requests = new Map();
  const recordStyle = (request) => {
    if (request.resourceType() === "stylesheet") requests.set(request.url(), request);
  };
  async function navigate() {
    requests.clear();
    await page.goto(origin, { waitUntil: "networkidle" });
    assert(requests.size > 0, "the consumer requested no stylesheets");
    const sources = [];
    for (const [href, request] of requests) {
      const url = new URL(href);
      const expected = emittedStyles.get(url.pathname);
      assert(url.origin === origin && expected, `stylesheet is outside this fixture build: ${href}`);
      const response = await request.response();
      const failure = request.failure();
      assert(response?.ok() && !failure, `stylesheet ${href}: ${failure?.errorText ?? response?.status()}`);
      const body = await response.body();
      assert(body.equals(expected), `stylesheet response differs from build: ${href}`);
      sources.push(body.toString("utf8"));
    }
    return sources;
  }
  page.on("request", recordStyle);
  try {
    return await navigate();
  } catch (error) {
    if (!error.message.includes("net::ERR_NETWORK_CHANGED")) throw error;
    console.warn("Chromium reported a network change while loading the local preview. Retrying the same URL once.");
    return await navigate();
  } finally {
    page.off("request", recordStyle);
  }
}

export function presentationConsumerSpecs(manifest, uiVersion = manifest.devDependencies["@tangle-network/ui"]) {
  return [
    `@tangle-network/ui@${uiVersion}`,
    `@tangle-network/brand@${peerFloor(manifest.peerDependencies["@tangle-network/brand"])}`,
    `tailwindcss@${peerFloor(manifest.devDependencies.tailwindcss)}`,
    `@types/react@${manifest.devDependencies["@types/react"]}`,
    `@types/react-dom@${manifest.devDependencies["@types/react-dom"]}`,
  ];
}

/** Reuse package-smoke's real tarball install; no source aliases or second install. */
export async function validatePresentationConsumer({ root, consumerDir, manifest, tarballPath, agentInterfaceVersion }) {
  const mediaRoot = process.env.SANDBOX_UI_CONSUMER_VIDEO_DIR ??
    (process.env.GITHUB_ACTIONS === "true" && process.env.RUNNER_TEMP ? join(process.env.RUNNER_TEMP, "release", "consumer-media") : undefined);
  const archiveSha256 = mediaRoot ? createHash("sha256").update(readFileSync(tarballPath)).digest("hex") : undefined;
  const sourceSha = mediaRoot ? execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim() : undefined;
  const versions = {};
  for (const name of ["@tangle-network/ui", "@tangle-network/brand"]) {
    const installed = JSON.parse(readFileSync(join(consumerDir, "node_modules", name, "package.json"), "utf8"));
    assertBuiltAgainstPeerFloor(installed.version, manifest.peerDependencies[name], { exact: true, packageName: name });
    versions[name] = installed.version;
  }
  const fixture = join(consumerDir, "presentation");
  mkdirSync(fixture);
  copyFileSync(join(root, "scripts/bridge-consumer.mjs"), join(fixture, "bridge-consumer.mjs"));
  copyFileSync(join(root, "scripts/presentation-consumer.tsx"), join(fixture, "consumer.tsx"));
  copyFileSync(join(root, "tests/integration/motion-consumer.tsx"), join(fixture, "motion-consumer.tsx"));
  copyFileSync(join(root, "scripts/record-consumers.tsx"), join(fixture, "record-consumers.tsx"));
  const dockFixture = readFileSync(join(root, "src/stories/chat/artifact-dock-fixture.tsx"), "utf8");
  const dockSource = "../../chat/artifact-agent-dock";
  assert.equal(dockFixture.split(dockSource).length, 2, "the shared dock fixture must have one component import");
  writeFileSync(join(fixture, "artifact-dock-fixture.tsx"), dockFixture.replace(dockSource, "@tangle-network/sandbox-ui/chat"));
  execFileSync(join(root, "node_modules/.bin/tsc"), [
    "--noEmit", "--strict", "--skipLibCheck", "--target", "ES2022", "--jsx", "react-jsx",
    "--resolveJsonModule", "--module", "ESNext", "--moduleResolution", "bundler", "--lib", "ES2022,DOM",
    join(fixture, "consumer.tsx"),
  ], { cwd: consumerDir, stdio: "inherit" });

  writeFileSync(join(fixture, "host.css"), `
@import "tailwindcss" source(none);
@import "@tangle-network/brand/styles/tokens.css";
@import "@tangle-network/brand/styles/theme.css";
@import "@tangle-network/brand/styles/named-themes.css";
@import "@tangle-network/brand/styles/globals.css";
@source "../node_modules/@tangle-network/ui/src/**/*.tsx";
@source "../node_modules/@tangle-network/ui/src/**/*.ts";
@source "../node_modules/@tangle-network/sandbox-ui/dist/**/*.js";
@source "../node_modules/@tangle-network/charts/dist/**/*.js";
@source "./artifact-dock-fixture.tsx";
`);
  // The public entry must reach installed sandbox-ui/UI sources without host node_modules paths.
  writeFileSync(join(fixture, "entry.css"), `
@import "tailwindcss" source(none);
@import "@tangle-network/sandbox-ui/tailwind.css";
@source "./artifact-dock-fixture.tsx";
@source "./consumer.tsx";
@layer theme {
  .light { --hsl-foreground: 0 0% 20%; }
  .dark { --hsl-foreground: 0 0% 80%; }
}
`);
  const cssPath = join(consumerDir, "node_modules/@tangle-network/sandbox-ui/dist/globals.css");
  for (const entry of ["globals.css", "tailwind.css"]) {
    const published = readFileSync(join(consumerDir, `node_modules/@tangle-network/sandbox-ui/dist/${entry}`), "utf8");
    assert.match(published, /\.rv-spine-card\s*\{/, `${entry} carries the retained reader's chart surface`);
  }
  const cssSha256 = createHash("sha256").update(readFileSync(cssPath)).digest("hex");
  const browser = await chromium.launch({ headless: true });
  const states = [];
  try {
    for (const lane of ["compiled", "host", "entry"]) {
      writeFileSync(join(fixture, "main.tsx"), `
import React from "react";
import { createRoot } from "react-dom/client";
import { PresentationConsumer } from "./consumer";
${lane === "compiled" ? 'import "./bridge-consumer.mjs";' : ""}
// Charts owns the graph's stylesheet; every host imports it beside sandbox-ui's (README, Styles).
import "@tangle-network/charts/react/agent-graph.css";
import ${JSON.stringify(lane === "compiled" ? "@tangle-network/sandbox-ui/globals.css" : `./${lane}.css`)};
createRoot(document.getElementById("root")!).render(<PresentationConsumer hostLayout={${lane === "entry"}} />);
`);
      writeFileSync(join(fixture, "index.html"), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/main.tsx"></script></body></html>');
      const outDir = join(fixture, `dist-${lane}`);
      await build({
        root: fixture, logLevel: "error",
        // In the compiled lane Vite consumes the published bytes without a
        // Tailwind compiler. Only the host and entry lanes emit utilities.
        css: { postcss: { plugins: lane === "compiled" ? [] : [tailwindcss()] } },
        build: { outDir, emptyOutDir: true },
      });
      const assetsDir = join(outDir, "assets");
      const emittedStyles = new Map(readdirSync(assetsDir).filter((name) => name.endsWith(".css"))
        .map((name) => [`/assets/${name}`, readFileSync(join(assetsDir, name))]));
      if (lane === "entry") assertEntryUtilities({ consumerDir, css: [...emittedStyles.values()].join("\n") });
      const server = await preview({
        root: fixture, logLevel: "error", build: { outDir },
        preview: { host: "127.0.0.1", port: 0, strictPort: true },
      });
      try {
        const address = server.httpServer.address();
        assert(address && typeof address === "object", "preview must bind a local TCP port");
        for (const width of [390, 1512]) {
          for (const mode of ["light", "dark"]) {
            const mediaDir = mediaRoot && lane === "compiled" ? join(mediaRoot, `${manifest.version}-interface-${agentInterfaceVersion}-${width}-${mode}`) : undefined;
            const started = performance.now();
            let passed = false;
            let artifactDock;
            const page = await browser.newPage({
              viewport: { width, height: 900 }, reducedMotion: "reduce",
              recordVideo: mediaDir ? { dir: mediaDir, size: { width, height: 900 } } : undefined,
            });
            const errors = [];
            page.on("pageerror", (error) => errors.push(error.message));
            try {
              const styles = await loadPreviewStyles(page, address.port, emittedStyles);
              await page.waitForFunction(() => document.documentElement.dataset.presentationReady === "true");
              await page.evaluate((value) => { document.documentElement.className = value; }, mode);
              // Compiling both selectors is insufficient. A precompiled utility
              // appended to the source entry can win over the host breakpoint.
              if (lane === "entry") {
                const columns = await page.locator("[data-heading-layout]").evaluate(element =>
                  getComputedStyle(element).gridTemplateColumns.split(" ").length);
                assert.equal(columns, width === 390 ? 1 : 2, "host headings must reflow at the container breakpoint");
              }
              if (mediaDir) await page.screenshot({ path: join(mediaDir, "initial.png") });
              const measured = await page.evaluate((styles) => {
                const required = (selector) => {
                  const element = document.querySelector(selector);
                  if (!(element instanceof HTMLElement)) throw new Error(`Missing ${selector}`);
                  return element;
                };
                const sheetSelectors = [];
                const visit = (rules) => {
                  for (const rule of rules) {
                    if ("selectorText" in rule) sheetSelectors.push(rule.selectorText);
                    if ("cssRules" in rule) visit(rule.cssRules);
                  }
                };
                for (const css of styles) {
                  const sheet = new CSSStyleSheet();
                  sheet.replaceSync(css);
                  visit(sheet.cssRules);
                }
                const classes = new Set([...document.querySelectorAll("[data-presentation] [class]")].flatMap((element) => [...element.classList]));
                const missing = [...classes].filter((name) => {
                  const marker = `.${CSS.escape(name)}`;
                  return !sheetSelectors.some((selector) => {
                    let start = selector.indexOf(marker);
                    while (start !== -1) {
                      const next = selector[start + marker.length];
                      if (!next || !/[\w\\-]/.test(next)) return true;
                      start = selector.indexOf(marker, start + marker.length);
                    }
                    return false;
                  });
                });
                const title = required("#page-title");
                const shell = required("[data-presentation] > div");
                const action = required("button");
                const card = required("[data-card]");
                const table = required('[role="region"]');
                const typeTokens = {
                  display: ["--font-size-display", "3rem"], hero: ["--font-size-hero", "2.5rem"],
                  page: ["--font-size-3xl", "1.875rem"], section: ["--font-size-xl", "1.25rem"],
                  subsection: ["--font-size-base", "1rem"], eyebrow: ["--font-size-xs", "0.75rem"],
                };
                const typography = [...document.querySelectorAll("[data-type-role]")].map((element) => {
                  const role = element.dataset.typeRole;
                  const [token, fallback] = typeTokens[role];
                  const actual = getComputedStyle(element).fontSize;
                  const previous = element.style.fontSize;
                  element.style.fontSize = `var(${token},${fallback})`;
                  const expected = getComputedStyle(element).fontSize;
                  element.style.fontSize = previous;
                  return { role, actual, expected, tag: element.tagName, ariaRole: element.getAttribute("role") };
                });
                return {
                  missing, typography, classCount: classes.size,
                  h1Count: document.querySelectorAll("h1").length,
                  sectionTag: [...document.querySelectorAll("h2")].find((element) => element.textContent === "Resource limits")?.tagName,
                  padding: getComputedStyle(shell).paddingLeft,
                  shellWidth: shell.getBoundingClientRect().width,
                  bodyOverflow: document.documentElement.scrollWidth - innerWidth,
                  actionBelowTitle: action.getBoundingClientRect().top >= title.getBoundingClientRect().bottom,
                  cardRole: card.getAttribute("role"), cardTabIndex: card.tabIndex,
                  headerPadding: getComputedStyle(required("[data-card-header]")).paddingLeft,
                  contentPadding: getComputedStyle(required("[data-card-content]")).paddingLeft,
                  footerPadding: getComputedStyle(required("[data-card-footer]")).paddingLeft,
                  tableOverflow: table.scrollWidth > table.clientWidth,
                  bodyColor: getComputedStyle(document.body).color,
                  bodyBackground: getComputedStyle(document.body).backgroundColor,
                  cardBackground: getComputedStyle(card).backgroundColor,
                };
              }, styles);
              if (lane === "entry") assert.equal(measured.bodyColor,
                mode === "light" ? "rgb(51, 51, 51)" : "rgb(204, 204, 204)",
                "host theme refinements must override imported Brand defaults");
              assert.deepEqual(measured.missing, [], `${lane}/${width}/${mode}: compiled utility rules are missing`);
              assert(measured.classCount > 25, "empty fixture cannot pass the utility gate");
              for (const type of measured.typography) {
                assert.equal(type.actual, type.expected, `${lane}: ${type.role} font size`);
                assert.equal(type.tag, type.role === "eyebrow" ? "P" : "H2");
                assert.equal(type.ariaRole, null, "legacy visual roles must not leak to ARIA");
              }
              assert.equal(measured.h1Count, 1);
              assert.equal(measured.sectionTag, "H2");
              assert.equal(measured.padding, width < 1024 ? "24px" : "32px");
              assert(measured.shellWidth <= Math.min(width, 1152) + 1);
              assert(measured.bodyOverflow <= 1, "table/title must not widen the document");
              if (width === 390) assert(measured.actionBelowTitle, "phone action must wrap");
              assert.equal(measured.cardRole, null);
              assert.equal(measured.cardTabIndex, -1, "decorative hover must not add a tab stop");
              assert.deepEqual([measured.headerPadding, measured.contentPadding, measured.footerPadding], ["16px", "16px", "16px"]);
              assert(measured.tableOverflow, "fixture must exercise real horizontal overflow");
              assert.notEqual(measured.cardBackground, "rgba(0, 0, 0, 0)", "card surface must be painted");
              assert.notEqual(measured.cardBackground, measured.bodyBackground, "card surface must separate from the page");
              await page.keyboard.press("Tab");
              assert.equal(await page.evaluate(() => document.activeElement?.textContent), "Create sandbox");
              const focusVisible = await page.evaluate(() => {
                const style = getComputedStyle(document.activeElement);
                return style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0;
              });
              assert(focusVisible, "keyboard focus must be visible");
              await page.keyboard.press("Enter");
              await page.waitForFunction(() => document.querySelector("[data-presentation]")?.getAttribute("data-action-count") === "1");
              await page.keyboard.press("Tab");
              assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Resource usage");
              await page.keyboard.press("ArrowRight");
              await page.waitForFunction(() => document.querySelector('[role="region"]').scrollLeft > 0);
              const windowed = page.locator("[data-virtual-list-consumer]");
              await windowed.getByText("Source entry 0", { exact: true }).waitFor();
              assert(await windowed.locator("[data-source-entry]").count() < 100, "500 entries must use a bounded DOM window");
              await windowed.getByRole("list").focus();
              await page.keyboard.press("End");
              await windowed.getByText("Source entry 499", { exact: true }).waitFor();
              await page.keyboard.press("Home");
              await windowed.getByText("Source entry 0", { exact: true }).waitFor();
              await windowed.getByRole("button", { name: "Append retained entries" }).click();
              await windowed.getByText("Source entry 549", { exact: true }).waitFor();
              assert(await windowed.locator("[data-source-entry]").count() < 100, "appended target must remain windowed");
              const list = windowed.getByRole("list");
              await list.focus();
              await page.keyboard.press("Home");
              await windowed.getByText("Source entry 0", { exact: true }).waitFor();
              await page.keyboard.press("End");
              await windowed.getByText("Source entry 549", { exact: true }).waitFor();
              assert(await windowed.locator("[data-source-entry]").count() < 100, "variable-height End navigation stays windowed");
              // Pointer input still releases target settling before reading back.
              await list.click({ position: { x: 8, y: 8 } });
              await list.evaluate(element => { element.scrollTop = 0; });
              await windowed.getByText("Source entry 0", { exact: true }).waitFor();
              await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
              assert.equal(await list.evaluate(element => element.scrollTop), 0, "reader input retains the top window");
              assert.deepEqual(errors, [], "packed browser consumer must not throw");
              const topology = page.locator("[data-record-topology]");
              await topology.scrollIntoViewIfNeeded();
              await topology.locator('.agent-graph[data-layout="ready"],.agent-graph[data-layout="list"]').waitFor();
              const node = topology.locator(".ag-phone-select,.react-flow__node-agent,.react-flow__node-liveAgent").first();
              await node.click();
              assert.equal(await topology.getByLabel("Topology selection").textContent(), await topology.getAttribute("data-agent-id"));
              const cardStyle = await topology.locator(".ag-live-card").first().evaluate(card => ({
                background: getComputedStyle(card).backgroundColor, radius: parseFloat(getComputedStyle(card).borderRadius),
              }));
              assert.notEqual(cardStyle.background, "rgba(0, 0, 0, 0)", "each public style entry carries authored graph surfaces");
              assert(cardStyle.radius > 0, "each public style entry carries graph geometry");
              artifactDock = await proveArtifactDock(page, { width, mediaDir });
              assert.deepEqual(errors, [], "packed artifact dock consumer must not throw");
              const motion = lane === "host" ? undefined : await (await import("../tests/integration/record-tools.browser.mjs"))
                .proveMotionPolicy(page, { lane, width, mode, mediaDir });
              states.push({ lane, width, mode, topology: cardStyle, artifactDock, motion, ...measured });
              if (mediaDir) await page.screenshot({ path: join(mediaDir, "completed.png") });
              passed = true;
            } finally {
              await page.close();
              if (mediaDir) {
                writeFileSync(join(mediaDir, "provenance.json"), JSON.stringify({
                  scope: "Installed library consumer with fixture data; not production-app rollout",
                  package: `${manifest.name}@${manifest.version}`, archiveSha256, cssSha256, versions,
                  sourceSha,
                  agentInterfaceVersion, lane, width, mode, passed, artifactDock, elapsedMs: Math.round(performance.now() - started),
                  video: basename(await page.video().path()),
                }, null, 2));
                if (!passed) {
                  const name = basename(mediaDir);
                  assert.match(name, /^[A-Za-z0-9][A-Za-z0-9._-]*$/, "consumer media directory must have a safe basename");
                  const retained = join(root, "test-results", "consumer-media");
                  mkdirSync(retained, { recursive: true });
                  cpSync(mediaDir, join(retained, name), { recursive: true });
                }
              }
            }
          }
        }
      } finally {
        await new Promise((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
      }
    }
  } finally {
    await browser.close();
  }
  for (const lane of ["compiled", "host", "entry"]) {
    const light = states.find((state) => state.lane === lane && state.mode === "light");
    const dark = states.find((state) => state.lane === lane && state.mode === "dark");
    assert.notEqual(light.bodyColor, dark.bodyColor, `${lane}: mode switching did not resolve different colors`);
    assert.notEqual(light.cardBackground, dark.cardBackground, `${lane}: card surface did not follow the theme`);
  }
  console.log(JSON.stringify({ check: "packed-presentation", versions, cssSha256, states }, null, 2));
}

async function proveArtifactDock(page, { width, mediaDir }) {
  const viewport = page.viewportSize();
  assert(viewport);
  const fixture = page.locator("[data-artifact-dock-fixture]");
  const opener = fixture.getByRole("button", { name: "Ask about this file", exact: true });
  const waitForOpenerFocus = async () => {
    await page.waitForFunction(() => document.querySelector("[data-artifact-dock-fixture] button") === document.activeElement);
    assert(await opener.evaluate(element => element === document.activeElement));
  };
  const dock = page.getByRole("complementary", { name: "Agent chat about retry-policy.ts", exact: true });
  const close = dock.getByRole("button", { name: "Close artifact chat", exact: true });
  const send = dock.getByRole("button", { name: "Send", exact: true });
  const composer = dock.getByPlaceholder("Ask about retry-policy.ts…");
  await fixture.scrollIntoViewIfNeeded();
  await opener.click();
  await dock.waitFor();
  const dialog = page.getByRole("dialog", { name: "retry-policy.ts", exact: true });
  if (width === 390) await dialog.waitFor();
  else {
    assert.equal(await dialog.count(), 0, "desktop dock remains inline");
    assert(await dock.evaluate(element => Boolean(element.closest("[data-artifact-dock-fixture]"))));
  }
  const layout = await (width === 390 ? dialog : dock).evaluate(element => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x, y, width, height, position: getComputedStyle(element).position, display: getComputedStyle(element).display };
  });
  if (width === 390) {
    assert(Math.abs(layout.x) <= 1 && Math.abs(layout.y) <= 1 && Math.abs(layout.width - viewport.width) <= 1 && Math.abs(layout.height - viewport.height) <= 1,
      "the phone conversation occupies one full viewport pane");
  }
  const draft = "Retain this draft through dismissal";
  await composer.fill(draft);
  const controls = {};
  for (const [name, control] of [["Close", close], ["Send", send]]) {
    controls[name] = await control.evaluate(element => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height, hit: element.contains(document.elementFromPoint(x + width / 2, y + height / 2)) };
    });
    const box = controls[name];
    assert(box.width > 0 && box.height > 0 && box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1 && box.hit,
      `${name} must be visible and reachable inside the viewport`);
  }
  for (const dismissal of width === 390 ? ["close", "escape"] : ["close"]) {
    if (dismissal === "escape") await page.keyboard.press("Escape");
    else await close.click();
    await dock.waitFor({ state: "hidden" });
    if (width === 390) await waitForOpenerFocus();
    await opener.click();
    await dock.waitFor();
    assert.equal(await composer.inputValue(), draft, "reopening preserves the typed draft");
  }
  const prompt = "Show the retry change";
  await composer.fill(prompt);
  await send.click();
  await page.locator('[data-artifact-dock-fixture][data-stream-completed="1"]').waitFor();
  await dock.getByText(`For this artifact, I would review: ${prompt.toLowerCase()}`, { exact: true }).waitFor();
  const completeWords = Number(await fixture.getAttribute("data-stream-delta"));
  const cancelledPrompt = ("Cancel before the fixture finishes " + "continuation ".repeat(40)).trim();
  await composer.fill(cancelledPrompt);
  await send.click();
  await dock.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.locator('[data-artifact-dock-fixture][data-stream-cancelled="1"]').waitFor();
  const streams = await fixture.evaluate(element => ({
    sent: Number(element.dataset.streamSent), completed: Number(element.dataset.streamCompleted),
    cancelled: Number(element.dataset.streamCancelled), delta: Number(element.dataset.streamDelta),
  }));
  assert.deepEqual([streams.sent, streams.completed, streams.cancelled], [2, 1, 1]);
  assert(streams.delta > completeWords && streams.delta < completeWords + `For this artifact, I would review: ${cancelledPrompt}`.split(" ").length,
    "Cancel aborts a started fixture stream before all chunks are emitted");
  await dock.getByRole("button", { name: "Cancel", exact: true }).waitFor({ state: "hidden" });
  if (mediaDir) await page.screenshot({ path: join(mediaDir, "artifact-dock.png") });
  await close.click();
  await dock.waitFor({ state: "hidden" });
  if (width === 390) await waitForOpenerFocus();
  return { phone: width === 390, layout, controls, dismissals: width === 390 ? ["close", "escape"] : ["close"], draftPreserved: true, streams };
}

/**
 * The fixture page renders a handful of components, so the browser check above
 * cannot see whether the entry compiles what the REST of the packages write.
 * Each marker is a class written by exactly one package's shipped JS, checked
 * here before the emitted CSS is, so a marker that stops being unique fails
 * loudly instead of passing for the wrong reason.
 */
function assertEntryUtilities({ consumerDir, css }) {
  const shippedJs = (pkg) => readdirSync(join(consumerDir, "node_modules", pkg, "dist"), { recursive: true })
    .filter((name) => name.endsWith(".js"))
    .map((name) => readFileSync(join(consumerDir, "node_modules", pkg, "dist", name), "utf8")).join("\n");
  const owners = { "@tangle-network/sandbox-ui": shippedJs("@tangle-network/sandbox-ui"), "@tangle-network/ui": shippedJs("@tangle-network/ui") };
  const markers = [
    // sandbox-ui's own components.
    { owner: "@tangle-network/sandbox-ui", candidate: "w-[268px]", selector: ".w-\\[268px\\]" },
    // ui's Dialog panel: the class that went missing when apps scanned only sandbox-ui.
    { owner: "@tangle-network/ui", candidate: "translate-x-[-50%]", selector: ".translate-x-\\[-50\\%\\]" },
  ];
  for (const { owner, candidate, selector } of markers) {
    for (const [pkg, js] of Object.entries(owners)) {
      assert.equal(js.includes(candidate), pkg === owner, `marker ${candidate} must appear only in ${owner}'s shipped JS; pick another marker`);
    }
    assert(css.includes(selector), `entry did not compile ${candidate} from ${owner}`);
  }
  // Classes no scanned file writes: the inline safelist and Brand's registrations.
  for (const selector of [".text-\\[var\\(--text-dim\\)\\]", ".bg-\\[var\\(--run-mix-failed\\)\\]", ".tangle-prose", "--md3-surface-container-low"]) {
    assert(css.includes(selector), `entry is missing ${selector}`);
  }
  // Prose lists keep their markers through Tailwind's preflight, and a long URL
  // wraps inside the column instead of running past the card edge.
  for (const [rule, pattern] of [
    ["ordered-list numbers", /\.tangle-prose ol\s*\{[^}]*list-style-type:\s*decimal/],
    ["bullet markers", /\.tangle-prose ul\s*\{[^}]*list-style-type:\s*disc/],
    ["long-word wrapping", /\.tangle-prose\s*\{[^}]*overflow-wrap:\s*break-word/],
  ]) {
    assert(pattern.test(css), `entry compiled no ${rule} for .tangle-prose`);
  }
}
