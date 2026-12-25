# Storybook visual checks

`pnpm test:visual` builds Storybook, opens every story once on a phone, and runs the interaction and layout tests.

It also compares pictures of eight parts that most apps show, in light and dark, at 1440 and 390 pixels. They are listed in [stories.spec.mjs](stories.spec.mjs). Do not add a picture for a new story: check a behaviour, a size or a colour with an assertion.
Pictures are compared in our Linux sandbox only. The release runner draws text differently and compares none.
When a part should look different, run `pnpm build-storybook`, then `pnpm exec playwright test stories --update-snapshots=changed`, and look at each changed picture.

To reproduce the release check on Linux, install Chromium first, then run the suite on an isolated loopback network:

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
bwrap --dev-bind / / --unshare-net pnpm test:visual
```

Check both themes, mobile controls, long content, and the end of each pane.

`pnpm test:frames` times the live workflow graph while 17 agents stream, and `pnpm test:typing` types in a terminal over a slow link. The release runs both on a machine that runs nothing else: on a busy host the times are the host’s.

Every rendered story and flow fails on runtime errors, console errors, external requests, or document overflow above 1 CSS pixel.
The shared guard runs when the story is ready and again at the end of the test.
Context request events detect redirects and service workers that bypass request routing.
Scrolling inside a component remains valid.
Storybook bundles its fonts, so the checks need no outside font service.
Integration fixtures also bundle their original provider marks.
Their source URLs and hashes are recorded in `src/stories/integrations/fixtures/logos/sources.json`.

These checks exercise Storybook fixtures and component interactions.
They do not verify authenticated Sandbox actions or hosted consumer routes.
