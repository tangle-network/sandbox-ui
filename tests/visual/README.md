# Storybook visual checks

`pnpm test:visual` builds Storybook and does three things:

- compares pictures of the few parts people see most, in light and dark, at 1440 and 390 pixels. The list is `pictures` in [stories.spec.mjs](stories.spec.mjs);
- opens every other story once on a phone;
- runs the interaction and layout tests.

Do not add a picture for a new story. Add one only for a part people see in most apps, and take another out if the list grows.
Check a behaviour, a size or a colour with an assertion.

To reproduce the release check on Linux, install Chromium first, then run the suite on an isolated loopback network:

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
bwrap --dev-bind / / --unshare-net pnpm test:visual
```

To accept an intentional visual change, run `pnpm exec playwright test -g '<story-or-flow>' --update-snapshots=changed` after `pnpm build-storybook`.
Review changed PNGs before committing them.
The release compares against renderings from its own runner, and another Linux host can place text one pixel differently.
When a release fails on a baseline you reviewed, take the `-actual.png` files from that run's `sandbox-ui-visual-diagnostics` artifact, review them, and commit those.
Check both themes, mobile controls, long content, and the end of each pane.
Run the complete gate without snapshot updates before pushing.
The regular test command never updates snapshots.

`pnpm test:frames` times the live workflow graph while 17 agents stream, and `pnpm test:typing` types in a terminal over a slow link. The release runs both on a machine that runs nothing else: on a busy host the times are the host’s.

Every rendered story and flow fails on runtime errors, console errors, external requests, or document overflow above 1 CSS pixel.
The shared guard runs before capture and again after screenshots while the browser remains open.
Context request events detect redirects and service workers that bypass request routing.
Scrolling inside a component remains valid.
Storybook bundles fonts so visual checks do not depend on remote font services.
Integration fixtures also bundle their original provider marks.
Their source URLs and hashes are recorded in `src/stories/integrations/fixtures/logos/sources.json`.

These checks exercise Storybook fixtures and component interactions.
They do not verify authenticated Sandbox actions or hosted consumer routes.
