---
"@tangle-network/sandbox-ui": major
---

Files are shown by `FileBrowser` from `@tangle-network/ui/files`, and the parts here that did the same work are gone.

What people see:

- The files an agent left behind, in `LiveRun`, are in the shared file browser: a search over names and text, a tab for each open file, and a reader for Markdown, JSON and tables beside the source. The open file stays in place while the agent works.
- On a phone, Copy file, Download and Full screen are under one More button, so the file's name has room.
- On a wide screen, long lines are no longer wrapped at first. The wrap button is in the file's bar, and the browser remembers the choice.
- In `CodeView` and `DiffView`, a line over 16,384 characters ends in a "…" button that shows the rest, and a file with many long lines has no colours. Both keep the page from stopping while it opens such a file.

What to change in an app:

- Install `@tangle-network/ui` 12.0.56 or newer and `@tangle-network/brand` 1.31.40 or newer. ui 11 is no longer supported.
- `CodeView` draws one file and has no tree. Remove `paths`, `gitStatus`, `onFileSelect` and `showTree`, `showTree={false}` too. For several files, use `FileBrowser`.
- `AgentWorkspace`, `SandboxArtifactPane` and `DirectoryPane` are gone, with their types. Use `FileBrowser`.
- `SandboxWorkbench` loses `directory` and `layout.directoryPlacement`. Pass the files as `rail`.
- `WorkspaceArtifactView` is no longer exported. Use `FileArtifactPane`, `Markdown` or `OpenUIArtifactRenderer` from `@tangle-network/ui`.
- `WorkspaceFilesPane` is gone. Use `FileBrowser`: `readers` draws a kind of file your way, `actions` holds your buttons, `marks` says what happened to each file, and `names` gives a folder a name to read.
- The `/vault-tree` entry is gone, with `VaultTree`, `fileTreeFromPaths` and `filterFileNodes`. Use `FileBrowserTree`, which takes paths and needs no nodes. It fills its container and scrolls by itself. In a container without a height it shows its rows up to 480 px. `onExpanded` says which folders are open; the rows are in a shadow root, so a page can no longer find them with `querySelector`.
- `ToolStep`, from `/run/record`, is gone. Use `AgentTimeline` or `AgentTimelineStep` from `@tangle-network/ui/chat/agent-timeline`.
