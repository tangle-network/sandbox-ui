# Read source without losing the filename

These recordings use the public Storybook examples and the Linux build of Sandbox UI. The phone uses Chromium touch emulation. Files contain example code. No account or hosted service is involved.

## Try the controls

Open a file, find the next matching line, close Find, jump to a line, wrap long code and copy the original. Compare the diff and return to the same file. The agent view also shows how to switch back to the directory.

| Viewport | Before | Single file | Search, line, wrap and diff | Agent |
|---|---|---|---|---|
| 390 px | [Play](before-single-390.mp4) | [Play](after-single-390.mp4) | [Play](after-artifact-390.mp4) | [Play](after-agent-390.mp4) |
| 1440 px | [Play](before-single-1440.mp4) | [Play](after-single-1440.mp4) | [Play](after-artifact-1440.mp4) | [Play](after-agent-1440.mp4) |
| 320 px | No earlier recording | [Play](after-single-320.mp4) | [Play](after-artifact-320.mp4) | [Play](after-agent-320.mp4) |

The paired films compare 7b82ddb1, which already includes Find, with 00e84090. On a touch phone at 390 px the first code row starts at 65 px instead of 204 px. At 1440 px it starts at 57 px instead of 145 px. Videos run at original speed.

## Light and dark

Stills compare main at d819f3ce with 65391496. That final revision refreshes two reference images and packs to the same bytes as 00e84090. The non-touch 390 px single-file baseline moved from 184 to 57 px.

| Example | Width | Light | Dark |
|---|---|---|---|
| Single file | 390 px | [before](before-single-390-light.png) / [after](after-single-390-light.png) | [before](before-single-390-dark.png) / [after](after-single-390-dark.png) |
| Single file | 1440 px | [before](before-single-1440-light.png) / [after](after-single-1440-light.png) | [before](before-single-1440-dark.png) / [after](after-single-1440-dark.png) |
| Embedded code | 390 px | [before](before-embed-390-light.png) / [after](after-embed-390-light.png) | [before](before-embed-390-dark.png) / [after](after-embed-390-dark.png) |
| Embedded code | 1440 px | [before](before-embed-1440-light.png) / [after](after-embed-1440-light.png) | [before](before-embed-1440-dark.png) / [after](after-embed-1440-dark.png) |
| Artifact area | 390 px | [before](before-files-390-light.png) / [after](after-files-390-light.png) | [before](before-files-390-dark.png) / [after](after-files-390-dark.png) |
| Artifact area | 1440 px | [before](before-files-1440-light.png) / [after](after-files-1440-light.png) | [before](before-files-1440-dark.png) / [after](after-files-1440-dark.png) |
| Agent workspace | 390 px | [before](before-agent-390-light.png) / [after](after-agent-390-light.png) | [before](before-agent-390-dark.png) / [after](after-agent-390-dark.png) |
| Agent workspace | 1440 px | [before](before-agent-1440-light.png) / [after](after-agent-1440-light.png) | [before](before-agent-1440-dark.png) / [after](after-agent-1440-dark.png) |
| File tree | 390 px | [before](before-tree-390-light.png) / [after](after-tree-390-light.png) | [before](before-tree-390-dark.png) / [after](after-tree-390-dark.png) |
| File tree | 1440 px | [before](before-tree-1440-light.png) / [after](after-tree-1440-light.png) | [before](before-tree-1440-dark.png) / [after](after-tree-1440-dark.png) |

The checks compared both copy actions with the exact source and patch, checked keyboard focus, and exercised touch controls down to 320 px. They did not test a physical device.
