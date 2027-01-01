## 14.0.0

Panes, hooks and settings are gone that no app we know of used, and each job has one part left. That is the whole break: an app that uses none of the names below updates from 13.0.x without a change. If your app does import one of the names below, stay on 13.0.x or change it as the table says.

What people see: nothing changes in an app that builds. `EmbeddedAppView` draws, guards and reloads an app as before.

What to change in an app:

| If you use | Use instead |
| --- | --- |
| `PreviewView` | `EmbeddedAppView`. It has no address bar, no `onNavigate` and no `onCheckReadiness`; pass `readiness` from your service. |
| `StatusBar` | `StatusBanner` for the connection, `SandboxStatusPill` for the sandbox. Its credits and context badges have no replacement: draw your own. |
| `RuntimePane`, and `runtime` or `layout.runtimePlacement` of `SandboxWorkbench` | `TerminalPanel` for lines of output, `TerminalView` for a live terminal. Pass the pane in `artifacts`. |
| `SandboxCard`, `NewSandboxCard`, `SandboxTable`, `ResourceMeter`, `ResourceSnapshot`, `canAdminSandbox`, `TeamRole` | your own list, with `SandboxStatusPill` for the state |
| `GitPanel`, `PortsList`, `ProcessList`, `SystemLogsViewer` | your own pane. `GitStatusData`, `GitCommitData`, `ProcessInfo` and `McpServer` are still exported. |
| `ArtifactAgentDock` | the chat of `@tangle-network/agent-app`, or `ChatContainer` |
| `BillingPage`, `UsageSummary` | `BillingDashboard` and `UsageChart`. They take your data as props; neither fetches it or lists plans. |
| `PricingPage`, `formatPrice` | your own plan list |
| `ProductVariant` from `./pages` | the same type from `./dashboard` |
| the CSS class `sandbox-table` | your own table styles |
| `ActivityFeed`, `TemplateCard`, `PromoBanner` | your own markup; `Card` from `@tangle-network/ui/primitives` is the surface |
| `useSandboxMetrics` | your own request. `SystemMetricsSnapshot`, `SandboxMetricsSample`, `SandboxLatencyMetrics` and `LatencyPercentiles` are still exported. |
| `useSidecarAuth`, `sessionAtom`, `connectSession`, `disconnectSession` | your own sign-in. Pass its token to `TerminalView` and `useSessionStream`. |
| `ApiKeyConnectModal`, `OAuthConnectionParameterModal`, `WorkspacePaneHeader` | `ApiKeyConnectDialog`, `OAuthConnectionParameterDialog`, `ShellHeader`: the same parts under their first names |
| `topBarLeading` of `DashboardLayout` | `sidebarLeading` |
| `onLogoClick`, `logoAriaLabel`, `collapseEmptyTopBar` of `DashboardLayout`; `showThemeToggle`, `railCollapseToggle` of `SidebarLayout`; `prompt` of `TerminalView` | remove them; they did nothing |

Their types are gone with them.

`@tangle-network/charts` 5 is accepted beside 4: this package uses nothing that 5.0.0 removed.

`@types/react` and `@types/react-dom` are named as optional peers, so props keep their types with an installer that links only what a package names.

## 13.0.11

- **13.0.10: don't use `earlierSandboxes`, use 13.0.11.** In 13.0.10 a tick for one name could also give another name's value to earlier sandboxes, and a secret could be saved before the page knew who had used its name.
- `SecretsPage`: "Also give it to earlier sandboxes" holds only for what was shown when it was ticked. Any change of a name, a value or the sandboxes takes the tick back, and so does closing the dialog.
- A new name can't be saved until `earlierSandboxes` has answered. If it fails, the dialog says why and only new sandboxes get the value.

## 13.0.10

- `SecretsPage` can say, before a secret is saved, that sandboxes used its name until an earlier secret was deleted, and for which addresses. They get the new value only when "Also give it to earlier sandboxes" is ticked. Pass `earlierSandboxes` in `apiClient` to turn it on; `createSecret` then gets `{ earlierSandboxes: "update" }` when those sandboxes should have the value. The import of a .env file asks once for all its names. `EarlierSandboxesChoice` is the same question for a form of your own.

## 13.0.9

- `SecretsPage`: a blank line in `deleteConsequence` starts a new paragraph in the delete dialog. Two warnings no longer run together in one block.

## 13.0.8

- A run and its steps have the same word, sign and color in every view: Not started, Running, Waiting, Needs you, Done, Failed, Stopped and Skipped. `LiveRun` said Cancelled and Queued; `WorkflowTable`, `describeWorkflowRun` and `workflowRunWord` said Finished, Cancelled and Waiting to start.
- In the graph of `LiveRun`, a step that has not begun reads Not started instead of Needs you. A step the run passed over reads Skipped instead of Not run. "Waiting" stays for work held up by a time, an event or a person.
- The sign beside a step is read aloud with the step's own word. It was read as Unknown for a skipped step and for one without a final result.
  - **When you upgrade:** use `@tangle-network/ui` 12.0.62 and `@tangle-network/brand` 1.31.43 or newer. A test that looks for "Finished" or "Cancelled" on a workflow run needs "Done" and "Stopped".

## 13.0.7

- `useSessionStream` connects again when its connection goes silent. A network that died without closing the connection left the chat waiting forever. Now the page says that it is reconnecting (`SESSION_STREAM_SILENT`) and then shows what the agent wrote meanwhile. The limit is three of the runtime's signs of life: 45 seconds, or 90 for a sandbox whose runtime is from before 4 December 2026. A quiet turn keeps its connection, and so does one to a server that sends no sign of life.
- A lost connection comes back after a random wait. The first is between half a second and two seconds, and later ones grow up to 30 seconds. After an outage, the open chats no longer return in the same second.

## 13.0.6

- An integration card shows its connection state in full on a phone. A long name is shortened instead of the state.
- The bar above an open file always shows the file's name. A long name keeps its start and its ending, and in a narrow pane the folder and the state make room for it. Screen readers still hear both.

## 13.0.5

- Times in a live run, its messages and its tool calls are on the reader's own clock, like the chat beside them. Point at one to see the date, seconds and zone. A page drawn on a server says UTC until it is live. A published record, `AgentRecord` and `RecordEpisodes`, stays in UTC.
  - **When you upgrade:** use `@tangle-network/ui` 12.0.59, `@tangle-network/brand` 1.31.42 and `@tangle-network/charts` 4.0.77 or newer.
- `AgentGraph`: on a small agent card, the model's logo fits its tile. It was drawn too large there and cut off at the edges.

## 13.0.4

- A line drawn ahead of the box no longer continues over a new prompt. It could when the line was longer than the terminal is wide.

## 13.0.3

- A terminal that has not opened yet says that it is connecting. It said Reconnecting while its sandbox did not answer or was not found, although it had never been connected. A terminal that was open and dropped still says Reconnecting.

## 13.0.2

- `NetworkWall` names its modes Open, Only these hosts and None. They were Open, Strict and Blocked.

## 13.0.1

- A new terminal opens within about a second when its host takes the connection and never answers, as a host does for some seconds while it updates. It used to wait for that host. If the first way in has not answered after half a second, `TerminalView` dials the other one beside it, uses whichever opens first and closes the other. There is still one shell, and nothing typed is sent twice.
- What a terminal's old output asks the terminal (its cursor, its colors) is not answered into the command line after a reconnect, also when the old output arrives late.

## 13.0.0

**Breaking.** Files are shown by `FileBrowser` from `@tangle-network/ui/files`, and the parts here that did the same work are gone.

What people see:

- The files an agent left behind, in `LiveRun`, are in the shared file browser: a search over names and text, a tab for each open file, and a reader for Markdown, JSON and tables beside the source. The open file stays in place while the agent works.
- On a phone, Copy file, Download and Full screen are under one More button, so the file's name has room.
- On a wide screen, long lines are no longer wrapped at first. The wrap button is in the file's bar, and the browser remembers the choice.
- In `CodeView` and `DiffView`, a line over 16,384 characters ends in a "…" button that shows the rest, and a file with many long lines has no colours. Both keep the page from stopping while it opens such a file.

What to change in an app:

- Install `@tangle-network/ui` 12.0.56 or newer and `@tangle-network/brand` 1.31.40 or newer. ui 11 is no longer supported.
- An app with `@drewstone/agent-record` needs its 4.0.9. An app with `@tangle-network/agent-app` needs a release of it that accepts 13; 4.0.232 does not yet.
- `CodeView` draws one file and has no tree. Remove `paths`, `gitStatus`, `onFileSelect` and `showTree`, `showTree={false}` too. For several files, use `FileBrowser`.
- `AgentWorkspace`, `SandboxArtifactPane` and `DirectoryPane` are gone, with their types. Use `FileBrowser`.
- `SandboxWorkbench` loses `directory` and `layout.directoryPlacement`. Pass the files as `rail`.
- `WorkspaceArtifactView` is no longer exported. Use `FileArtifactPane`, `Markdown` or `OpenUIArtifactRenderer` from `@tangle-network/ui`.
- `WorkspaceFilesPane` is gone. Use `FileBrowser`: `readers` draws a kind of file your way, `actions` holds your buttons, `marks` says what happened to each file, and `names` gives a folder a name to read.
- The `/vault-tree` entry is gone, with `VaultTree`, `fileTreeFromPaths` and `filterFileNodes`. Use `FileBrowserTree`, which takes paths and needs no nodes. It fills its container and scrolls by itself. In a container without a height it shows its rows up to 480 px. `onExpanded` says which folders are open; the rows are in a shadow root, so a page can no longer find them with `querySelector`.
- `ToolStep`, from `/run/record`, is gone. Use `AgentTimeline` or `AgentTimelineStep` from `@tangle-network/ui/chat/agent-timeline`.

## 12.1.27

- `WorkflowGraph`: on a phone, the Expand and Full screen buttons no longer cover the first step. A graph drawn from top to bottom starts below them, and Fit View leaves the same room.

## 12.1.26

- What is typed into a terminal reaches the shell once and in order, or the terminal says that it did not. Each piece now stays with the page until the box confirms it, and goes again over the next connection. A connection that dropped used to take with it whatever had just been typed, the Enter included. Needs a box from 25 December 2026 or later; an older one works as before.
- Each piece names the one before it. A box that is missing one asks for it before it types the next, so letters lost on a connection that stays open arrive in their place. What a box refuses is shown as lost. A box from before 25 December 2026 is typed into as before.
- A terminal whose connection stays open and confirms nothing for five seconds is connected again. On the HTTP fallback, input that is turned away (429, 503) is sent again instead of dropped, which lost single letters.
- A terminal that is not found, or refused for an expired token, asks again for five seconds before it says so. A refused renewal of its token is asked for again while the old connection lives.
- `TerminalView` takes `onConnectionChange`, told whether the terminal is connected.
- A terminal opened while its sandbox does not answer keeps trying for two minutes, says "Reconnecting", and opens by itself when the sandbox is back. It used to ask once after the connection failed, then stop at an error with a button. What was typed meanwhile is sent once. After two minutes it says why and offers "Retry connection". When too many requests were made at once, it waits as long as the answer asks, within the same two minutes. A refusal that waiting cannot change (your access ended, the sandbox no longer exists, its machine is gone) still ends the opening at once.

## 12.1.25

- `WorkflowTable` puts a workflow that was just made at the top, before it ever ran. It used to come last, which hid it behind "Show all" in a list of more than twelve. The table reads `createdAt`, which the platform's list already sends; a row without it stays last.

## 12.1.24

- `TerminalView` draws letters ahead of the box over the end of a row too, and takes them back over it. A long command used to wait for the network at each wrap. On the terminal's last row the letters after the wrap still wait for one round trip, since the screen has to move up first.

## 12.1.23

- `ProviderIcon` takes a connector's logo from the one list in `@tangle-network/ui`, so it matches what other Tangle products draw. Kafka, the ad platforms (Google, LinkedIn, Meta, Microsoft, Pinterest, Reddit, Snapchat, TikTok, X and Amazon), webhooks and inbound email now have a logo. Microsoft 365, LinkedIn and Salesforce use the connector catalog's picture. Pictures from the catalog sit on a white chip, so dark ones show on a dark page.
- `/css-validation` passes on the check in `@tangle-network/brand`, which is now the one copy.
  - **When you upgrade:** use `@tangle-network/ui` 12.0.49 and `@tangle-network/brand` 1.31.37 or later. UI 11 still works, and there a connector without a bundled logo only gets the catalog's default picture.
- A tool call's input wraps on a narrow screen again. With recent `@tangle-network/ui` releases its long lines ran off the side.
- Tool rows, runs and file cards show their icon again. With recent `@tangle-network/ui` releases there was an empty square, because its icons are in a Brand stylesheet this package did not load.

## 12.1.22

- `explainWorkflowError` gives the reason an agent could not start, without "agent never executed:" before it, and says in one sentence that a key does not allow a model. It used to list every model the key does allow.
- `NetworkWallMini` draws this computer, a line to each site it reached and a cross at each site its rules stop. The wall and its doors stay in the large view, where there is room to read them.
- A terminal that was behind another tab follows its output again when it is shown. It was fitted to no size while hidden, which left it scrolled up.

## 12.1.21

- This was prepared as 12.2.0, 12.2.1 and 12.2.2, which never reached npm. Nothing here breaks an app, so it ships as a patch.
- `ChangesPane` keeps a file's name in view when the pane is narrow, and cuts the folder before it instead.
- What a workflow needs from a person has the raised hand of the Needs you state, in the table, beside its count and on `WorkflowNeedLine`. On a run's own page, a run that failed has the sign of a failure instead, because later runs may have gone well. The sign and its colour come from `@tangle-network/ui`, so from 12.0.48 it looks as it does in every other list.
- `WorkflowNeedLine` takes `children` for what to read before settling it, such as the draft a question is about. They stand under its sentence, and before the buttons where those go on a line of their own.
- The bar and the dot of a run that waits have the colour of the text, where they were amber. In a run's timeline a step that waits takes its colour from `@tangle-network/ui`, which stops being amber for one that needs you from 12.0.48.
- A run opened from a link to its details no longer has a pale line along two sides of that pane.
- A chat that waits for a person has a raised hand on its row in the session sidebar, unless a badge already says so, and its dot is no longer amber.
- A terminal that could not open says why, and offers "Retry connection", in the text colour. The words were red and the link was green. A "not found" answer now reads "The terminal could not find this sandbox.", because a sandbox that was just started can give it too.
- The snapshot list shows its date and size as plain text, without a clock and a disk beside them. The time stays on one line at larger text sizes.
- `WorkflowTable`, from `/workflows`, lists workflows one to a line: what each does, what starts it, a bar for each of its latest runs, and what it needs from a person with the buttons that settle it. The ones that need somebody come first. It takes the platform's own list rows, makes no requests, and stacks on a phone. `WorkflowRunBars` draws the bars alone, `WorkflowNeedLine` says what one workflow needs, and `WorkflowRunList` lists its runs.
- `explainWorkflowError`, `describeWorkflowStart` and `describeWorkflowRun` say a failure code, a trigger and a run in plain words. `providerLabel` gives the name a service goes by.
- `teamAsWorkflow` reads a team of agents, written as `nodes` and `edges`, as the steps and routes the graph draws: the members it starts with, the work it does for each item of a list, and the routes that return to a step. An edge you pass to the graph takes `backEdge` for one that returns where the edges alone do not show it. `describeWorkflow` says what any workflow does in one line.
- The graph never shows a `${…}` in a question's title, and a preview's cards are no longer tab stops unless they do something.
- A schedule on a range of days or at several hours is said in words, here and on the graph. It used to show as the cron expression.
- The workflow graph names a step that waits, starts another workflow or sends a text, and gives it an icon. It used to draw a blank circle.
- A preview of the graph stands on the card or page around it in dark, where it used to paint its own near-black box. With `fitHeight` it draws no dots, leaves no room for a toolbar it does not have, and grows its names to 15px where there is room.
- A graph that is still loading says so without a dashed box around it.
- The words on a group of parallel steps are larger, no longer in capitals, readable in dark, and stand clear of the lines that enter the group.
- `LiveRun` takes `heading={false}` on a page that already says the workflow run's name, state and start. Its buttons for the timeline, the graph and the details stay. The run then takes the look of the page: one text size, no panel around it, and rows where it had cards.
- An agent that has finished says "This conversation is not available right now." when its messages do not arrive. It used to say it was reconnecting. One whose messages were never recorded says so in the same words everywhere.
- A workflow run that ended with a runtime's code, such as "all-children-down", says what it means. The code itself stays in the run's details, under "Recorded as".
- The buttons of a workflow run's graph have a row of their own at every width, as they had on a phone, so they no longer cover a step. The graph is centered in the room above them, where a phone used to cut off its first step.
- A workflow run's timeline shows up to eight steps on a phone and ten on a wide screen before it scrolls. It used to hide the sixth with no sign of it.
- A run opened from a link to its graph or its details no longer has a blue outline around that pane.
- A step with parallel branches says how many once. It also had a "×2" in its corner. `WfNodeData` keeps the `badge` that held it, and no step sets it.
- The Dismiss button of a `StatusBanner` has the size of the banner's text. It was smaller.

## 12.1.20

- `SecretsPage` and `StartupScriptsPage`: on a phone, Delete sits beside the name instead of on a line of its own. The example buttons in New startup script and Choose a file in Import .env are the size of the buttons around them. No props changed.

## 12.1.19

- `ChangesPane` no longer says "+0 -0" for a file whose lines were not counted, such as one git does not track yet.

## 12.1.18

- A message can say what the agent may ask the person: `SendMessageOptions` takes `interactions`, for that message only. It also takes `answers`, the id of a question whose turn is over, so the sidecar takes one answer to it and refuses a later one.

## 12.1.17

- Code and diffs use the Brand code colors on every surface. A diff follows the page's light or dark theme when the host does not set one.
- `CODE_THEME` registers its colors as part of its own value, so a bundler cannot leave the registration out of an app that draws with it. The package's own check stopped 12.1.15 and 12.1.16 on this. 12.1.14 to 12.1.16 never reached npm; their changes ship here.

## 12.1.16

- `StartupScriptsPage` lists the scripts plainly, in the order they run. Each one says which new sandboxes run it, which secrets it reads and which of those are not saved, and has a switch, Edit and Delete. A change that fails says so on its row. No props changed.

## 12.1.15

- `NetworkWall` shows its buttons, its mode and its host field at the size of its rows. They were smaller.
- Writing a startup script is one form in `StartupScriptsPage`. It used to start with a page of choices, and two of the five ready-made scripts were wrong: one failed until its repository was changed, which stops every new sandbox from starting, and one installed an agent that is already there. There are three now, and the first cannot be saved with its sample repository.
- The form keeps a script when the page behind it is clicked. It shows a chosen secret that is not saved, and says the script runs without it. The time limit goes up to 600 seconds, which is what the API takes, and can be typed digit by digit.

## 12.1.14

- `SecretsPage` imports the good lines of a .env file and names each line it leaves out by its number and why, never its text. One bad line used to block the whole import. A value can span lines, in quotes or as a PEM block.
- A secret that is already saved can be given a new value from its row, from New secret or from an import. This needs `updateSecret` in your `apiClient`; without it, the page says to delete the secret first.
- The page is a plain list: each secret, when it was saved or last changed, and its actions. A failed delete says so in its dialog, and a list that could not load offers Try again. No props changed.

## 12.1.13

- A message can turn on a mode of its session's agent: `SendMessageOptions` takes `harnessMode`, such as `ultracode` for Claude Code or `persistent` for Codex. It holds for that message only.

## 12.1.12

- The dashboard's sidebar shows the Tangle logo and the product's name at 28 px, up from 24. With brand 1.31.35 or later, the name is as tall as the logo's own letters.

## 12.1.11

- A terminal opened while its sandbox's host updates says so and opens by itself when the host is back. It used to show "Connecting to terminal…" for up to half a minute, then an error with a button. A terminal that takes over 3 seconds to open says it is still connecting. `usePtySession` returns that text as `waiting`.
- `NetworkWall` draws what a sandbox can reach: the sandbox, a wall, and a gate in it for each host. A line runs through an open gate to its host and stops at a closed one. Pass `requests`, the latest ones your proxy logged, and each new one travels its line, goes through or stops with a cross, and then joins the list of traffic with its time and result. Nothing moves without a request, or for a person who asks for less motion. A change is drawn first and takes effect when it is applied; `readOnly` leaves out every control for someone who may not change the rules, and says why. `NetworkWallMini` is the same picture at thumbnail size. Both come from `/workbench`, take plain data, and ask your app which hosts a policy lets through (`covers`), so the picture agrees with the proxy that enforces it.

## 12.1.9

- The harness picker names DeepSeek Harness, Goose and Qwen Code and shows their marks. It used to print their ids.
- The agent list, and the note on a locked control, open toward the side of the screen that has room for them.

## 12.1.8

- An app loads only the parts of this package it uses. `package.json` now lists the files that act when they are imported (stylesheets and the ready-made viewers), so a bundler can leave the rest out. Importing one component used to bring in the terminal, the workflow reader and more: a page that takes only `ShellHeader` from the package root now loads 250 kB of script, not 866 kB. If your app set `moduleSideEffects` for this package in its bundler, remove that.
  - **When you upgrade:** `@xyflow/react/dist/style.css` and `@xterm/xterm/css/xterm.css` now arrive only with this package's own graph and terminal. If your app draws its own graph with React Flow or its own terminal with xterm, import that stylesheet in your app.
- A recorded step can carry a title. On a tool call in an agent's stream, set `title` beside `toolName`: the conversation shows it, and the command or path when the step is opened. On a trace's span, put the title in `name`, the tool in `detail` and the command in `input`: the timeline, the graph and the wall show the title with that tool's icon. The wall no longer writes "Started" before a title.

## 12.1.7

- A page that shows no product logo no longer loads the logos. The shared logo used to pull all of `@tangle-network/ui/primitives`, logos included, into every page. An app that patched `shared-product-mark` to import `ProductMark` by name can drop that part of its patch. UI 11 still works, except in an app built with webpack, which needs UI 12.
- The graph and the wall of agents say what a step is in words, such as "Running a command", "Searching the web" or "Writing to Draw the maps". They used to print "Started Bash" and "Started SendMessage". A step the host named itself keeps its name.
- The list beside a trace is headed "Messages". `AgentMessages` takes a `title` for a heading of your own and shows the count without one.
- Needs `@tangle-network/charts` 4.0.72, which gives a long name on a crowded graph two lines and tells apart names that start the same.

## 12.1.6

- Letters typed after a delete are drawn where the box puts them. A delete brings the cursor back over the same text, and the terminal took that screen for a later key than the one it answered, so `abxx`, two deletes and `c` showed `abxc` for a moment.
- After keys whose effect the terminal cannot know, nothing is drawn ahead until the box has caught up.
- Input typed while a terminal connection closes waits for the next connection. It was sent over HTTP beside it, so letters could arrive twice, out of order or not at all.
- A program's old question, replayed after a reconnect, is no longer answered into the shell when the page is slow to read the replay.

## 12.1.5

- `TraceWorkspace` takes `messages`: what the agents said to each other, live or recorded. The list stands beside the timeline and the graph, and the graph draws each message as it is sent. An agent's conversation takes the list's place while it is open.
- `TraceWorkspace` takes `wall`: the graph's Grid layout becomes a wall of agents, one card each with its state, its latest step and its last message.
- One play control moves the timeline, the graph, the wall and the messages together, and so does dragging the timeline.
- `AgentMessages`, `AgentMessageText`, `AgentWall` and `AgentWallCard` are exported from `/run` and `/run/trace` for a page of your own. They take plain data.
- Opening an agent on the hub graph shows its conversation only. A card used to open over the graph as well.
- Needs `@tangle-network/charts` 4.0.71, which keeps a replayed message lit long enough to read.

## 12.1.4

- `SnapshotList` says a snapshot is being made, with the seconds so far, when `onCreate` returns its request. It takes a `description` under its one "Snapshots" heading, so the page does not add a second.
- A lost chat stream waits longer after each failed attempt (1 s, doubling to 30 s) instead of asking every second forever. Coming back to the tab or the network tries again at once.
- A sandbox that is starting, restarting or gone says so in plain words, in chat and in the terminal, instead of "Sidecar with id … is not ready (SIDECAR_NOT_READY)" or "Failed to create terminal: 429". `errorCode` still carries the code.

## 12.1.3

- `useSessionStream` joins a turn that was already running when the page opened. It shows the work so far, then the live stream, and `isStreaming` is true. It used to show the question alone, as if nothing ran.
- A long turn's stream carries each growing text once instead of in full on every frame.

## 12.1.2

- `TerminalView` and `dialTerminal` take `direct`: a function that finds a terminal on its own host. A shell then opens there, past the proxies in front of `apiUrl`, and goes through `apiUrl` when the host cannot be reached. The connection is replaced in a quiet moment before its token expires.
- A dropped connection is dialed again at once instead of after a second. What is on screen stays, and what is typed meanwhile arrives when the connection is back.
- Reopening a terminal no longer types a program's old question into the shell. A full-screen agent asks the terminal for its colors and cursor; a reload replayed those questions, and the answers landed at the prompt as text.
- A secret is not drawn when a script asks for it with the words of an earlier question. A prompt must echo on two lines before a key at the next one is drawn ahead of the box, and a prompt reached by someone else's command starts untrusted.

## 12.1.1

- A program running in the terminal can copy to your clipboard (OSC 52), so "c to copy" at a coding agent's sign-in link works. It works only while you are acting in the page, and a program can never read your clipboard.

## 12.1.0

- `dialTerminal` opens a terminal's connection before the person asks for it. A `TerminalView` that then mounts with the same `apiUrl` and `connectionId` waits for its shell only, not for the handshake. No shell starts until the view mounts.
- A new terminal starts its shell at the size of the last one, and a resize waits for the box to accept the terminal, which refuses other frames before that.
- A page asks once whether its browser draws WebGL on the CPU, not at every terminal.

## 12.0.2

- Publishes the 12.0.1 changes, which did not reach npm. No component changes.

## 12.0.1

- `TerminalView` draws a typed character in the next frame instead of waiting for the box to echo it. The box's own output always replaces the guess. Nothing is drawn until the box has echoed on that line or prompt, so a hidden password stays hidden, and full-screen programs that answer keys their own way are never guessed.
- Terminal output goes straight to the terminal instead of waiting for an extra frame, and a browser without a GPU draws with the DOM, which repaints three times faster than WebGL in software.
- Ctrl+L reaches the program. It used to clear the screen locally and send Enter, which ran a half-typed command and submitted an agent's prompt.
- A bare line feed keeps its column, as in other terminals. A terminal that becomes active takes the keyboard after the click that showed it.

## 12.0.0

- **Breaking: the `/chat` thinking picker is removed.** `ReasoningLevelPicker`, `ReasoningLevel`, `ReasoningLevelOption`, `ReasoningLevelPickerProps`, `DEFAULT_REASONING_LEVEL_OPTIONS` and `HARNESS_REASONING_OPTIONS` are gone. Use `ThinkingPicker` from `@tangle-network/ui/chat`: pass the coding agent and model, and it offers the levels they take by the agent's own names. The type is `'auto' | ReasoningEffort` from `@tangle-network/agent-interface`. Everything else is unchanged from 11.0.47.

## 11.0.47

- Expandable sidebar items now accept `open` and `onOpenChange` so the host can carry a section’s state between the desktop rail and phone drawer. Existing uncontrolled sections keep their defaults.

## 11.0.46

- Publishes the 11.0.44 changes. Neither 11.0.44 nor 11.0.45 reached npm. The package again names each UI primitive and utility it re-exports, as 11.0.43 did.

## 11.0.45

- Publishes the 11.0.44 changes, which did not reach npm. No component changes.

## 11.0.44

- The agent picker, model badges and connected apps use the shared product logos on UI 12. Apps using UI 11 can take the same release.

## 11.0.43

- `WorkspaceFilesPane` takes `onSelectionChange`: it reports the text the reader selects in the open file, and the first and last line when the preview marks its lines with `data-line` (`CodeView` and `CodeSurface` do), so a host can offer the selected lines as context. Each change is reported once, `null` when a click in the preview collapses the selection, the open file changes or the pane unmounts, and nothing when the selection moves to the host's own controls, so what the host built from it stays.
- `preview.mode` (`"view"` or `"edit"`) says what the preview's content shows and marks it with `data-preview-mode`. Add `preview.onModeChange` for a Preview | Edit toggle in the file's header row (`preview.modeLabels` renames the buttons, such as "Source" for a read-only source view). The host still passes the content for each mode.

## 11.0.42

- Pass `presentation: "group"` on an `expandable` rail item to show it as a plain heading with flush rows: each row's icon column lines up with the nav icons and its text with their labels. The disclosure presentation stays the default.
- Rail sub-items take `status`: `"attention"` draws an ink dot (put the reason in `detail`) and `"running"` a turning accent ring, in the icon column. It is separate from `isLoading`, which still means an agent is mid-reply.
- The selected rail sub-item is neutral (the ink's selected layer, primary ink), matching the nav rows; the accent no longer marks places. The "view all" row is no longer an underlined accent link.
- The rail's primary action is a light accent tint with accent text instead of a solid fill.

## 11.0.41

- Find matching lines in a file with the search button or Ctrl/Command+F. Move between lines with Enter and Shift+Enter. On phones the toolbar keeps the filename visible and the full path is available to screen readers.
- Preserve the selected line and wrapping when expanding a file with the optional `view` prop. Compact JSON lines under 16,384 characters now retain syntax colors.
- Pass `toolbarStart` to `CodeView` when the enclosing reader already names the file. The same bar can show the source or revision beside the shared line, search, wrap and copy controls.
- Keyboard navigation keeps the selected workbench tab and its focus ring visible after a swipe. The scroll correction stays inside the tab strip.
- Set `initialPage: "latest", prefetchEarlier: true` on `useAgentStream` history to open a settled recording with up to 2,000 rows in order. The reader starts at the most recent page and collects earlier pages before displaying the conversation. Live streams and existing opening modes are unchanged.

## 11.0.39

- Stylesheet checks now accept scoped `:has()` rules when a minifier groups them inside `:is()`. The check still rejects rules that inspect the whole page.

## 11.0.38

- Snapshot lists show when an upload is pending, complete, or failed. On narrow screens, Restore and Save as template are both visible without scrolling sideways.
- A replay can show the verified exit code of a command whose reply was lost. The code appears when the replay reaches the recorded completion time.

## 11.0.37

- A dated recording keeps the graph clock at the end of the trace. Reopening a session that was running when recording stopped no longer adds days of apparent inactivity.
- Earlier graph positions show the agent’s recorded steps when its recent activity falls after the cursor. The inspector and timeline leave unverified totals and replies out of paused views.
- Pausing on a running agent's last observation keeps its current price and result out of the replay. Completed agents retain their price labels and lower bounds.
- Pass `renderAgentSeat` to `TraceWorkspace` to show the same harness and model marks in the graph and the agent reader. Use `SeatMark` from the dashboard entry for a compact label. Charts 4.0.53 and later render the slot. Older peers retain the plain text.
- The bundled flow waterfall styles come from Charts 4.0.52. They no longer contain an unscoped `:has()` selector, so host checks for scoped `:has()` (such as Sandbox web's build) accept them.

## 11.0.36

- The workflow graph keeps your zoom and position when you open a file or conversation and return to the graph.

## 11.0.35

- Set `initialPage: "latest"` in the history options for `useAgentStream` to open a finished agent at the end of its recording. Earlier pages and the beginning remain available. Other history views still start with the first page.
- The conversation timeline imports tool names from the Charts presentation module so it can load independently of the agent graph.

## 11.0.34

- Recorded workflow maps now choose the direction that keeps cards legible beside the inspector. An explicit layout direction still wins.
- Conversation panes can import `foldAgentRows`, `useAgentStream` and `replyLabel` from `/run/record` without loading the terminal or graph. Timeline panes can load `TraceWorkspace` and `TraceWaterfall` separately from `/run/trace`.
- When an agent continues a paragraph after several tool calls, the transcript updates that paragraph once. New messages still appear in order.
- Codex MCP results with an explicit `is_error` flag now show the same failure as results with `isError`.

## 11.0.33

- Open a step beside the workflow map on wide screens. On a phone the step replaces the map, leaving room for the conversation. Links reopen the same step, tab and file.
- Start with the assigned task and the agent’s reply. Open saved files from the result, inspect a patch, or expand the original data when you need it.
- A stopped worker shows “No final result”. A check that reports it did not run shows “Not run”, even when its script exited successfully.
- Tool replies without a final outcome keep their recorded state. Codex tool activity and OpenCode shell failures are visible in replay.

## 11.0.32

- Workbench tabs keep the selection aligned as the drawer changes width. The pill still slides when you choose another tab.
- Model logos stay in place as tool events stream into a live team. On a replay, worker names include their assigning agent for screen readers.
- Set `AgentStreamHistory.supportsHead` for producers that take `head=1`. The first page can now count events even when cursors are byte offsets.
- `AgentStreamHistory.onLiveTail` gives the host the latest live page before the stream opens. A host can show progress already reported on that page.
- When the journal saves a tool call and reply together, the reader only shows zero milliseconds if the tool reported it.
- A tool entry keeps the reply’s own recorded time in `resultAt`. A request can start before another agent offers a result and receive it afterwards.
- A large workspace can have a complete download and a limited file preview. The file pane explains the reported limit and keeps the available files reachable.
- In the updated Charts examples, the details card leaves Zoom and Fit accessible. Arrow keys move between agents at the same scale. Tab enters the focused agent’s details and Escape returns to that agent.
- SeatMark can show the harness name alongside the harness and model logos. Pass `harnessLabel` for a named pair or use it with an empty model for a harness column.
- A reconnected agent conversation clears its connection warning as soon as the stream opens, even if the agent has no new output. A warning from the producer stays visible until data returns.

## 11.0.31

- A shell row shows the command inside the shell wrapper. Tap a failed command to inspect its full invocation, output and exit code when recorded.
- The run header and conversation use UTC. A recording warning stays beside the conversation, leaving the request and response together.

## 11.0.30

- Fit View keeps arrows visible when a recorded workflow wraps to the next row.
- A failed workflow shows the reason above the selected conversation. Open Timeline to compare step durations or Graph to follow a dependency.
- Opening a group of tools keeps the heading in view while new messages arrive. Choose New output to follow the conversation again.
- Keyboard focus marks the tool icon. Tool names match across the conversation and call details. The original name remains available in the call.

## 11.0.29

- The primitives entry now forwards ItemActions, DataTableNote and DataTableLoading from the shared UI package.
- Tool summaries fit narrow conversation panels. Open a group to see its full title, then open a call to see its arguments and result. Knowledge tools show the same short names across harnesses. Open Original tool name to read the recorded name.
- Long arguments wrap inside the tool panel. Open Original result to read the entire recorded output.
- A delegated graph task opens with the request. Its full handoff stays in Context. Failed shell commands keep their output in the call so a line of normal output never appears as the failure reason.
- Returning from a call shows New output only when the conversation changed while you were away.

## 11.0.28

- Opening a recorded workflow graph keeps the selected step in view, even on a narrow phone. Changing steps keeps your zoom. A single border marks the selected card. The execution list fits more steps and shows the recorded model when known.
- Failed agents show the recorded reason above the conversation and say when that reason is missing. When the run has no messages to display, open the step data to see its status. On phones the graph controls sit below the map.

## 11.0.27

- Open Partial history or Why it stopped beside the run status to inspect missing events and stop reasons. Close Run details to return to the same step or graph.
- Long summaries open with a short preview so the result heading and copy action stay visible on a phone. Use Full summary to read the rest.

## 11.0.26

- Watch an existing interactive terminal at the source window's rows and columns with `ObservedTerminalSession.observedSize`. A viewer can scroll or change font size without rewrapping the screen, sending keys or resizing the remote terminal. Pass the dimensions with each output chunk to replay a session that changed size.

## 11.0.24

- Agent conversations show a readable result summary and keep the exact JSON available to inspect and copy. Long values wrap inside a scrollable preview.
- When an agent ends its reply with the same JSON that the run recorded, the conversation shows it once and keeps the surrounding prose.

## 11.0.23

- Download stays reachable beside Full screen when comparing a file with Git. The full source reference stays under Provenance.
- Downloading a file without an extension preserves its original name.
- Long lines wrap in agent previews. On narrow screens, use Back to files to switch files even when a preview cannot load.
- A workflow shows a stop reason once when the run and its outcome report the same cause.

## 11.0.22

- The first Tab in SidebarLayout and DashboardLayout reveals Skip to main content. Press Enter to move past the sidebar without losing an open message, file or timeline link.

## 11.0.21

- Download the selected file from the preview toolbar, including after reopening a run link. Its source and hashes stay under Provenance.
- Run details show formatted instructions. Show source reveals the exact task, including markup. Embedded images never load from the task.

## 11.0.20

- TraceWorkspace accepts an optional renderAgentMark alongside agentGraph. Existing graph settings retain their published type.

- Records that retain event times without episodes now show an event log. Open a timeline marker or follow an event link to inspect the agent, timestamp and event ID. Filtering and zooming narrow the log to the same part of the run.

## 11.0.19

- Workbench tabs expose a separate icon and label so a narrow header can keep accessible names in a single row.
- The graph layout control sits beside the view switch. Host applications can put run actions on the same toolbar. Opening a host reader from Hub leaves focus on the selected agent when the reader closes.
- Replaying a conversation shows results and text fragments at their recorded times. Going back to live restores the latest entries without reconnecting.
- Trace workspaces accept the host’s existing agent mark in every graph layout. At a replay cursor, a timed agent still in progress keeps its identity without exposing facts from its final card.
- Agent history preserves each recorded start and result when a resumed journal reuses a completed tool ID. The reader can identify repeated IDs. Native snapshots still update in place and reconnects still ignore repeated cursors.

## 11.0.18

- Open a tool call from a workflow conversation, move between calls and press Escape to return.
- Reopen the selected step, tab, file or tool call from a run link. The local viewer remembers your place. Apps can enable links with `linkSteps` on `LiveRun`.

## 11.0.17

- Expandable sidebar rows can show a short second line to distinguish destinations with similar titles. The link and its actions include that detail for screen readers.

## 11.0.16

- Apps using the Tailwind source entry keep their responsive layout and spacing. The entry no longer ships a second compiled set of utility classes. Both style entries retain the record reader and workflow styles.

## 11.0.15

- Workbench tabs give distinct hover, press and selection feedback. The indicator tracks the selected label through late font changes, aligns inside the rail border and stays still under reduced motion. A new medium size supports roomier surfaces.

## 11.0.14

- Live agent transcripts update each streamed paragraph in place, including after a reconnect. Native tool calls show their recorded status, arguments and output. A long call keeps one progress notice until its result arrives.

## 11.0.13

- Apps compiling the public Tailwind entry receive the same retained conversation and chart styles as apps loading compiled CSS. Record typography follows the host sans family and honors explicit record font overrides.

## 11.0.12

- Retained episodes use the same controlled tool rows as live chat. One disclosure opens the full published target, arguments and output inline. Agent findings and recorded run outcomes have separate citations and labels.
- The team timeline sits in an inset plot. Agent names in the retained timeline use a more legible text shade of their chart series in both themes. Timeline marks keep the original series color.

## 11.0.11

- The retained `AgentRecord` uses the workspace’s Brand surfaces, chart colors and sans typography. Its time spine fills the available pane while conversation text keeps a reading measure. Compact layouts now follow the pane’s width inside a desktop shell.
- Opening an episode or linked step aligns its start in the nearest scroll pane. Embedded records keep the host page in place, and standalone records reveal the linked step in the page.

## 11.0.10

- `TangleLoginButton` renders the canonical Brand knot instead of a placeholder letter mark. `AuthPage`'s decorative knot no longer repeats "Tangle" in its sign-in link's accessible name.

## 11.0.9

- `SidebarLayout` takes `mobileBarActions`: buttons shown in the phone top bar (below `hideBelow`), just before the account avatar. They sit in the bar and scroll away with it, so a host no longer floats its own button over the page with `position: fixed`, where it stayed behind over a row's controls once the page scrolled. They are mounted only while the bar shows, never in the desktop rail. Without the prop the bar is unchanged.

## 11.0.8

- Sidebar rows are named by the text they show, so a speech-input user can say what they see and a screen reader reads the same words (WCAG 2.5.3, label in name). A `RailButton` is named by its label, then its `trailing` text after a space ("Personal $5.00"); in the icon-only rail the label is read but not shown. Its icon and badge are hidden from screen readers, and the badge count stays its description; the count is drawn by CSS, so it is never part of the visible label. A row no longer carries `aria-label` unless an `asChild` child passes one, which must contain the row's visible text.
- The labeled `ProfileAvatar` is named by the name it shows, then "User menu" ("Ada Lovelace User menu"); the avatar alone is still "User menu". The avatar is hidden from screen readers. A test that finds the account row by exactly "User menu" matches the end of the name instead.
- `SidebarLayout`'s phone "Open navigation" button refers to the drawer (`aria-controls`) only while the drawer is open. The closed drawer is not in the document, so the reference pointed at nothing, and axe reported it for review on every page.

## 11.0.7

- Every Sandbox table sits on `@tangle-network/ui`'s data table: the sandbox list, snapshots, secrets, connector schema fields, research report tables, and Markdown tables in records and documents share one card, header, row rules, hover and end-aligned numbers in light and dark. On a phone, research report and Markdown tables stack each row into labelled pairs under its first cell instead of squeezing every column to its longest word. The package stylesheet now includes ui's `styles/presentation.css` in the components layer, so a utility on a cell still wins.
- `@tangle-network/sandbox-ui/primitives` forwards ui's `DataTable`, `DataTableFrame`, `DataTableStatus`, `DataTableBar`, `DataTableMoney`, `DataTableEmpty` and `UploadProgressDialog` with their prop types, so a host builds its own tables on the same primitive.
- Requires `@tangle-network/ui` 11.51.61 and `@tangle-network/brand` 1.31.14 or later.

## 11.0.5

- Harness pickers and session headers show the product marks for Factory Droids, NanoClaw, NanoCode, Exo, Pi, Prime Agent, Cursor, Gemini CLI and the Agent Client Protocol. These marks ship inside the package and render offline.

## 11.0.4

- Dashboard anchors clear the fixed mobile navigation bar. Pages that import Sandbox styles can update their content without rechecking the whole document for a dashboard.
- Build tools can check a compiled PostCSS root with `assertScopedHasSelectors` from `@tangle-network/sandbox-ui/css-validation`. The check reports the stylesheet and selector when a relational selector has a broad subject.

## 11.0.3

- An open `useDocument` view now refreshes when a stale archive finishes rebuilding, even when regular polling is disabled. The last readable report stays on screen while the server prepares its replacement.

## 11.0.2

- `useSessionStream` reports whether it is reconnecting and returns the error code when the server provides one. Switching chats clears the previous chat’s connection, error and streaming state.
- Pass `marks="model"` to `SeatMark` when the harness has its own column. Long values fit narrow rows, and existing harness-and-model rows retain both marks.
- The React quick start shows the rendered output of its file-diff example.

## 11.0.1

- Connector actions, file panels and exposed port URLs share the clipboard control. Keyboard and touch users get the same pending, copied and failure feedback in each view.

## 11.0.0

- Removes `Conversation`, `AgentTree`, `indexRecord`, `recordModel`, `RecordIndex` and `ToolCall` from `/run/record`; a retained record is read through `AgentRecord`, whose every value comes from `@drewstone/agent-record` 4.0.0's story. The idle fold of a live transcript omits a missing time instead of printing a placeholder.
- `AgentRecord` is redesigned from zero as a story view: what was asked (the full brief folded away), the result quoted from the run's own words with a link to where it landed, the ending in order, and one facts line; a cast list with one line per agent that filters the view to it; one slim time spine with a lane per agent, steps marked by kind, failed steps as red ticks, quiet stretches compressed, numbered turning-point markers that never overlap, and drag to zoom; the turning points; episodes titled by someone's own sentence with a one-line excerpt, steps with their command, input, output and outcome, and runs of quiet episodes folded in long lists; what the record leaves out and the download at the foot. It replaces the waterfall, tabs, agent and event selects, usage view and capture-coverage JSON. Its values come from `@drewstone/agent-record/story`; the view computes none.
- Removes `recordModel.recordFlowTrace` from `/run/record`; no maintained host draws the record through the waterfall.
- `/run/record` tool rows no longer open a hover card, and print a duration only when one was measured and a result only when it is a note, an error or still running. Record links no longer underline on hover.

## 10.0.1

- Do not start nonessential CSS transitions under reduced motion, including document scrollbar colours. Keep ordinary motion, essential-motion opt-outs, and the existing animation floor.

## 10.0.0

- Forward VirtualList's root, run and record entries to the canonical UI binding, preserving existing call inputs and paths. Release admission classifies this declaration migration as a major; the attempted9.0.2 was not published.
- Share UI's bounded VirtualCommand and collection navigation/grouping capability. Primitive, root and record aliases forward exact supported bindings, including Command/defaultFilter; the required UI floor is declared in package.json.

## 9.0.1

- Render recorded inspector facts and tool aggregates through the shared Charts view, with one tool cap and overflow details. Whole-run aggregates stay hidden before the selected agent’s end while scrubbing.
- Require the published shared UI hover policy and Charts fact renderer.

## 8.0.7

- A rail session row's title ends in "…" before its actions button while the button shows (hover, keyboard focus or open menu) instead of running under it. The Codex `HarnessLogo` is the single-colour Codex mark in the foreground colour, as the composer draws it, not the colour tile whose cloud shrank to a blue blob at 15 px.

## 8.0.6 publishes these 8.0.5 changes (admission refused 8.0.5 as a major for a widened `HarnessLogoProps.size`)

- `SeatMark` (from `@tangle-network/sandbox-ui/dashboard` and the package root) shows a chat seat as one row: harness logo, model brand mark, model name and effort in the UI sans, with both marks at 1.25em and a 1.25 line height so every child shares one centre line, standalone or inside a pill. `title` reads "harness · model · effort".
- A `variant: "primary"` rail item (such as "New session") is the brand primary `Button`, even on its own route, so it no longer has the same fill as the current row. `RailButton`, `RailFlyout` and `RailExpandable` rows use Brand's list row (`ixRow` + `ixSelected`): the hover wash, and when active the selected tint with a 1 px inset ring (`--ix-sel-bg`, `--ix-sel-ring`), marked by `aria-current="page"` or `data-state="active"`.

## 8.0.4

- `RailTooltip` closes on a press and stays closed while its trigger's menu is open (`aria-expanded="true"`). On a collapsed rail, a footer picker's tooltip no longer floats beside the picker it opened, repeating its label and value.
- `RailButton`'s `trailing` content takes the row's colour instead of always being muted, so it darkens on hover with the label and follows a caller's emphasis class.
- The labeled `ProfileAvatar` row is a 36 px rail row: a 24 px avatar centred on the nav icon column and the name on the nav label column (both were 6 and 12 px to the right), in the muted row colour, so the account row is quieter than the rows above it. In the phone drawer it keeps a 44 px target.
- The phone drawer closes when a router link inside it navigates in place, including a link in a menu opened from the drawer, such as a Billing item in a footer picker or Settings in the account menu. Before, only nav items closed it, and the new page opened behind the drawer.

## 8.0.3

- The `ProfileAvatar` menu wraps keyboard focus: ArrowUp on its first item moves to Sign Out, ArrowDown on the last returns to the first, as the platform's own account menu did before it adopted this one.

## 8.0.2

- `RailButton` takes `trailing`: on a labeled rail, content at the row's end, such as a value and a disclosure chevron. The label truncates before it, so a long name stays on one 36 px row. A menu trigger such as a wallet or workspace picker can now be a rail row instead of a bordered form control.
- The labeled `ProfileAvatar` row pads 10 px and rounds 6 px, like every rail row, so the avatar's left edge lines up with the nav icons above it (was 12 px, 2 px to their right) and its hover matches theirs.

## 8.0.1

- A guard chip no longer covers the card beside its edge: a cluster carrying a guard is moved off node boxes, as an insert control or problem chip already was, and the canvas frames it where it lands. A routed edge's cluster now moves across the straight run it sits on, so it stays beside its own edge. On the platform's Ralph loop the `VERDICT: revise` guard and its `↺ ≤12` chip sat over the Reviewer's model line; they now sit beside the return run, clear of the card.

## 8.0.0

- Publishes the 7.0.10 changes below, which release admission refused as a minor: the exported `BuildWorkflowGraphOptions` gained `wrap?`, a change of export shape. No other change.

## 7.0.10 (not published)

- `WorkflowGraph` takes `fitHeight={px}`: the canvas sizes its height to the laid-out graph, drawn whole at the largest zoom its width and that cap allow (never past 1), running top to bottom when that draws it larger. A graph that would shrink past its fit floor gets the full cap and frames as a fixed canvas. Hosts that set a height are unchanged. On the platform's 702 px panel the Ralph loop now opens at zoom 1 instead of 0.56.
- Graph text is at least 11 px: compact run metrics, badges, the run footer, problem marks, parallel captions and edge chips (were 9-10 px). A guard chip wraps to three lines within its 160 px corridor with the full text on `title`, instead of truncating.
- A loop's return edge no longer widens every layer gap to 180 px: it is routed around the layers and its chips ride that run. A forward guard keeps the corridor, 64 px between top-to-bottom layers. Framing covers routed edges and their chips, so a return run below the graph is not cut off.
- `WorkflowGraphLazy` creates its lazy component once per module, so a remount renders at once instead of flashing "Loading graph…"; a manual retry still re-imports.

## 7.0.9

- Carries the 7.0.8 fix, which was not published: its release stopped at six Storybook visual references (the Usage summary on a phone and the Files view of `AgentWorkspace`) that the sentence-case pass had left behind. The references now match the components; no component changed.

## 7.0.8

- `AgentWorkspace` opens its Terminal the first time the reader switches to it: the terminal grant was read only when the agent changed, so a workspace opened on Files waited on "Opening a terminal into the agent's box…" for good. A read now also runs when it first appears for its key.

## 7.0.7

- Refresh the development wire-contract dependency to Runtime 8. Public UI APIs and peer floors remain unchanged.

## 7.0.6

- Test the viewer wire contract against Runtime 7 and refresh first-party Interface, Brand, Charts and UI resolutions. Require UI ^11.51.17 and Brand ^1.31.4 so the packed CSS is proved against its declared peer floors. Forward UI’s ExpandablePanel and phone hooks, reusing the canonical phone hook in run workspaces.

## 7.0.5

- `AgentWorkspace` (`@tangle-network/sandbox-ui/run`): one agent's workspace behind a Files | Trace | Terminal control. The host reads everything through an `AgentWorkspaceSource` (`list`, `read`, `stream`, `terminal`): the files as a `WorkspaceFilesPane` that names where they came from (live box, git mirror), each file read-only in `CodeView` with a Diff view when the host gives a baseline, the conversation as of the run cursor, and a `TerminalView` once the host mints a grant; a gone box says so instead of an empty pane. `view` and `path` are controlled when the host carries them in a route. Back and Escape return to the run.
- `TraceWorkspace`'s Graph view offers Grid beside Tree and Hub (charts 4.0.21 `layout="grid"`: every agent's card at once, root first, in reading order), and `agentGraph.defaultLayout` accepts it. The inspector's conversation and the workspace's Trace share one `useAgentConversation`.
- Requires `@tangle-network/charts` ^4.0.21.
- `tests/visual/content-share.mjs` carries the content-share rule for every app's proof (one bar of at most 48 px, the open panel at least 85 % of the viewport, the first chart, table, grid, code or conversation within 112 px of its top), moved from the Lab viewer; the Grid, Files and Trace stories are measured at 1440×900.

## 7.0.4

- Below `lg`, `DashboardLayout` sets the document's `scroll-padding-top` to its fixed 3rem mobile bar, so `#anchor` jumps and `scrollIntoView({ block: "start" })` land below the bar. Apps can drop their own reservation for it.
- `SessionSidebar` with `groupBy="status"` labels its catch-all group "Idle" instead of "Done": it holds idle sessions and sessions with no status, neither of which is known to have finished.

## 7.0.3

- Sidebar Collapse and Expand keep keyboard focus in both directions, including headers with a brand, custom content or no mark.

## 7.0.2

- Fixed-height TraceWorkspace hosts keep their graph height, so graph nodes remain visible and clickable in LiveRun. Filled hosts continue to use the parent height.
- Tool spans use a provider logo only when the producer supplies an icon key; tool details such as bash keep the charts tool glyph instead of requesting unrelated CDN logos.

## 7.0.1

- Requires `@tangle-network/charts` ^4.0.15, whose `FlowWaterfall` drops `renderAgentDetail` and `agentFill="agent"` and takes `maxHeight="fill"`. `TraceWorkspace` defaults to `maxHeight="fill"` and no longer measures free space itself: give it a height and the waterfall or graph fills it, including below the fold. Pass a number only for a fixed-height host.
- Hosts must now import charts CSS: `@tangle-network/sandbox-ui/styles`, `globals.css` and `tailwind.css` no longer bundle `@tangle-network/charts` CSS (flow-waterfall, agent-graph, live). A stale copy of the 4.0.x waterfall rules kept the removed hatching alive beside charts' own stylesheet. Hosts import the charts stylesheets they render themselves (README, Styles).
- The agent conversation reads as a conversation: back-to-back tool calls (and the reasoning between them) fold into one row, "Ran 5 tools · Shell, Read ×2, knowledge read +1 more", whose arguments and results open with it; a live agent's newest call stays its own row. A tool outside the kit no longer prints its raw arguments inline, and `mcp__<server>__` prefixes and underscores never reach the row. User messages longer than six lines fold.
- An agent without a conversation shows its failure, commission and the host's `transcriptNote` sentence at the top, with Details open, instead of a centred sentence in an empty pane.
- `TraceWorkspace` no longer draws the "Latest activity" feed under the waterfall; the bars already show what ran.
- The inspector's Details summary draws one chevron even under host styles that add a `summary::before` marker; the phone sheet's Back is the brand ghost `Button`, and the sheet, not Back, takes focus when it opens.

## 7.0.0

Release admission names this a break, as at 5.0.0: `TraceWorkspaceProps` extends `Omit<TraceWaterfallProps, ...>`, so the added optional `transcriptNote` changes a shape it cannot split. 6.x consumers adopt with no code change.

- `TraceWorkspace` fills its parent's height: give it a definite height (`h-full` in a sized column) and the waterfall rows or agent graph grow into the room; `maxHeight` is only the starting height.
- The selected agent's inspector puts the conversation at the center: a compact header (status, full name, model mark, one line of duration, cost and tokens, a fresh/cached/out token bar, a Live marker while streaming), the failure reason in danger ink, the commission folded to two lines (dropped when the conversation opens with it), then the transcript. Recorded facts and `renderAgentDrawer` move into a closed Details disclosure, without the facts the header states.
- `docked` is a resizable split: drag the separator or use ArrowLeft/ArrowRight on it; the width (default 40%, at least 360px) is remembered per viewer. Below 768px the inspector is a full-screen sheet with Back, focus moved in, and Escape returning focus.
- New optional `transcriptNote(agentId)`: the host's reason an agent has no conversation, shown instead of an empty pane; without it the inspector says "No conversation was recorded for this agent."
- The graph's Tree/Hub layout picker is the brand `SegmentedControl` (`radiogroup` "Graph layout"), replacing the native select.

## 5.0.0

- `TraceWorkspace` takes `renderAgentDrawer(agentId)`: the host's own account of the selected agent, such as its profile, shown in its drawer under the recorded facts. Release admission names this a break because `TraceWorkspaceProps` extends `Omit<TraceWaterfallProps, ...>`, whose shape it cannot split; the prop is optional, so 4.x consumers adopt with no code change.
- Hold `@pierre/diffs` below 1.6.3: 1.6.3 (published 2026-11-03) declares `catalog:` and `workspace:*` dependencies, so a fresh npm install of this package failed.

## 4.0.1

- The live agent stream names its generation on reconnect even without a history reader, so `TraceWorkspace`'s drawer resets when an agent restarts instead of dropping the new generation's rows (#514).

## 4.0.0

- Breaking: remove `AgentMessagingConnection`, its types (`AgentMessagingConnectionProps`, `AgentEnrollmentViewState`, `AgentTargetSummary`, `SharedMessagingRouteViewState`) and the `connections` subpath. No application imported them since they shipped on 2026-10-01; only the Discovery viewer and agent-runtime's development pin are on 3.x.
- `JsonView` (`workbench`) reads JSON and JSON Lines as a collapsible, virtualized tree: small documents open whole, larger ones open level by level, long strings wrap, and Expand all / Collapse all and the tree keyboard work at any size.

## 3.0.3

- Share bounded native stream history and canonical timeline items, with scoped tool identity, stable generation reconnects and immediate request isolation.
- Reuse the retained tool, prompt and idle presentation for live consumers.

# Changelog

## 3.0.2

- VirtualList keeps its target through one `useSettleTarget` hook beside `useMeasuredHeights` and `useViewport`; the component is render-only and its reveal, Home/End and release behavior is unchanged.

## 3.0.1

- Forward the complete shared utility bindings and adopt shared formatter and hover-card behavior from UI and Charts. Keep mobile graph details reachable and restore the actual opening control, including repeated tool calls and header status chips. Preserve historical stopped actors separately from native Runtime failures; rebuild standalone viewer assets with the same public cohort.

## 3.0.0

- Use Charts4 and UI11.51.7 for shared clocks and canonical graph statuses (`done` replaces `succeeded`). Expose the existing ResearchReport module without unused graph/session-store imports. Rebuild standalone report assets with explicit UTC user-message times for server/browser consistency.

## 2.0.20

- Share the retained agent hierarchy through the record surface, with canonical identities, selected-agent actions, future/ended wording and the maintained execution-status icon.

## 2.0.19

- Discard prior-account run/document state and ETags when authenticated transport changes. Remove retained previews, coverage claims and download URLs on permission or absence responses, with valid revalidation recovery. Expose the same document hook without unrelated optional peers.

## 2.0.18

- Own the native Runtime live view, authenticated selected-agent inspection and retained files; ship standalone assets from the same component. Share the existing ETag document reader and preserve recorded no-winner/refusal outcomes. Read-only file inspection uses the existing files/code/diff components without pulling terminal peers into a live-view import.

## 2.0.15

- Preserve selected agent and files when closing a conversation. Support the host authenticated stream transport, retain full tool values, and size the retained workspace in its existing section.

## 2.0.12

- Use Charts' canonical multi-agent topology and presentation helpers. Sandbox UI supplies model/provider identity; the private renderer, layouts and authored graph styles are removed.

## 2.0.11

- Session hooks call the sidecar's `agents/sessions` and `agents/events` routes, and `useSandboxMetrics` reads `/v1/sandboxes/{id}/runtime/metrics/json`. The Sandbox API's `/v1/sidecar-proxy` spelling and its `session/` alias are being retired; pass the runtime proxy base (`/v1/sandboxes/{id}/runtime`) as `apiUrl`.

## 2.0.9

- Export the existing retained-row `VirtualList` from `run/record` and `run`; measured rows contain their margins in every host.

## 2.0.8

- Preserve producer-specific node, capture and event types in retained conversation projections; expose tool-call types so downstream declarations can be emitted.
- Provide the narrow `run/record` entry so offline report bundles do not load graph features. Existing `run` exports remain the same bindings.

## 2.0.7

- Own the retained conversation renderer previously in agent-record, including windowing, source anchors, prompt reconstruction, tool receipts, idle groups and uncaptured-data labels. Export it from `run`; validated presentation inputs require no runtime parser dependency.

## 2.0.6

- Keep phone activity in a stable, scrollable row so operator requests and failures remain near the top during updates.
- Preserve the reader’s zoom when selecting wide teams or resizing a selected graph; explicit zoom controls retain their behavior.
- Adopt Charts’ complete timeline facts and readable phone names.

## 2.0.5

- Collapsible agent teams, a context map for overflow, visible-only desktop nodes and bounded phone pages keep 100+ agents readable and reachable. Selecting a collapsed agent reveals it.
- Pointer and keyboard detail cards retain complete recorded metrics with units, wrap and scroll long tool inventories, and preserve unknown values. Supplied facts replace matching default estimates.

## 2.0.4

- Keep live graph cards at a readable scale, place managers with their worker groups, and align complete result rows.
- Preserve phone reading order through state changes; show complete recent-change text and timestamps.
- Render recorded command updates immediately without routine queue motion, using the shared type and control scale.
- Adopt the compact Charts phone layout, static key and clarified work and recorded-end encodings.

## 2.0.3

- Wrapped Hub attention headers retain their height so phone metrics stay visible above the scrollable canvas.
- Adopt the Charts footer correction so desktop playback times remain separate from the mini rail.

## 2.0.2

- Hub tool and call counters keep unavailable history unknown, including node details; explicitly empty histories remain measured zero. Bounded Hub views scroll to every agent and keep opened details visible.
- Adopt Charts 2.0.3 so reduced motion breathes the Live badge's dot while its text stays still.

## 2.0.1

- Run attention counts stay readable beside long failure details in narrower desktop panes. Small headers wrap their count chips while preserving complete status labels.

## 2.0.0

- Breaking: the optional charts peer and public trace types move to the 2.x line. Token totals can be absent when telemetry was not reported; consumers must handle unknown totals instead of assuming zero.
- AgentGraph and its hub use the shared run status metadata. Waiting on a peer is neutral; Needs you has a Respond action; failed agents retain their evidence. Recorded activity identifies quiet agents in the cards and run counts.
- TraceWorkspace has one Agents/Steps/Graph control, one time cursor and one selection across tree and hub layouts. Latest activity retains observed status changes and pauses while the reader hovers or focuses it. Untimed workers remain selectable without invented timestamps.
- Containers narrower than 600px show readable, selectable agent lists. Desktop cards use the shared radius, shadow and selection roles.
- Running marks share one opacity-only ambient epoch, including reduced motion. Streaming event tails keep their position; finite attention rings replace spinners and the repeating sheen.
- The catalog covers live, failed, needs-you, quiet, phone and reduced-motion graph states, and real recorded waterfall fixtures. Brand 1.31.1 and ui 11.51.1 supply their tokens and status semantics.

## 1.1.10

- `IntegrationConnectionDetail` accepts an optional `onBack` callback. Plain primary Back clicks prevent link navigation and invoke it, while modified clicks retain normal link behavior.

## 1.1.9

- Brand defaults live in `theme.brand`, below host theme refinements. Light-default hosts and their channel adapters can override them through the existing `theme` layer. The package builds against the generated Brand palette.

## 1.1.8

- The `@tangle-network/charts` peer admits charts 1.0, its first stable release (the same code as 0.21.25).

## 1.1.7

- `TraceWorkspace`'s agent drawer shows its live dot only while the stream is open and producing. A stream that is unreachable (`error` set) now shows the muted dot, like an ended one. Before this, a drawer opened after the viewer closed said "unreachable" next to a green live dot.

## 1.1.6

- `TraceWorkspace`'s agent drawer renders Runtime's `notice` rows by `provenance`: `delegated-input` is the agent's input (a user message), `recorded-result` is its delivered answer (an assistant message), and any other notice, such as `capture-unavailable`, is a muted line. JSON text in an input or result renders as a fenced block. These rows used to be dropped, so an agent with no captured conversation showed nothing.
- `useAgentStream` reports a refused or broken stream as `error` ("The agent stream is unreachable; the viewer may be closed.") instead of leaving the drawer on its thinking ellipsis forever. It keeps retrying, and the next rows clear the error.

## 1.1.4

- A failed agent in `AgentGraph live` keeps its whole card: the danger border, its failure (`result`, else its last event) in place of the thinking line at 13/17px in the failed ink with a two-line clamp, and its events stamped with the clock time they ran instead of a growing age. Only finished and stopped agents settle into a chip, and the chip is no longer dimmed: its result reads in the foreground at 12/16px, weight 500.

## 1.1.3

- `@tangle-network/charts` moves from `^0.21.4` to `^0.21.20`, as both the peer range and the installed dev version. The lockfile had installed charts 0.21.4, so every Storybook story with a waterfall (TraceWorkspace and the run stories) rendered a charts build fifteen releases old, and design reviews judged those stale frames. Stories, the visual suite and the deployed catalog now render the charts the packages ship with. Consumers need charts 0.21.20 or later; agent-record already serves 0.21.19 and moves with this release.

## 1.1.2

- `AgentGraph` fits a run too large for its 0.2 zoom floor (95 workers on a phone) whole: the floor drops to the zoom that fits it, where the Graph used to frame empty canvas and look blank.
- `TraceWorkspace` reserves no 70vh Files panel when the host passes no `files`.
- `TraceWorkspace`'s Graph keeps the first span per id, so a host that reuses its run id as the root agent's id gets one root over its workers, not a root drawn inside its own team with the workers below.

## 1.1.1

- `AgentGraph live` cards read like a system monitor, not a toy: the ASCII figure is gone; a status pill with a breathing dot and a thin travelling sheen on a running card's top edge say it is working; the thinking line gets two lines at 13px; the last three events stream in with a glyph for their kind of work (terminal, edit, read, search, web, git, wait) and how long ago each ran (`AgentGraphEvent.at`), older lines fading back. The model drops its vendor prefix (the brand mark says it), and the card is 304px wide so model, effort, time alive and commits fit.
- Running and done agents stay on the resting hairline in every AgentGraph card; only waiting, needs-you, failed and unknown colour a border, so a busy run is not a wall of glowing outlines.

## 1.1.0

- The file tree (`VaultTree`, and so `WorkspaceFilesPane`) reads at a glance: each file carries a type glyph in its type's ink from Brand's tone icons (Markdown, README, Rust, Cargo and package manifests, JavaScript and TypeScript, JSON, TOML and YAML, lockfiles, git files, licenses, images, tables, shell), a 1px guide per depth with the open file's parent guide in the stronger hairline, and one indent step of 12px instead of 1rem.
- New `status` prop on `VaultTree` and `WorkspaceFilesPane`: a change mark per path (`added`, `modified`, `deleted`) draws an A, M or D in the success, warning or danger ink at the row's end, and a collapsed folder that holds changes carries a dot. `FileChange` is exported from `@tangle-network/sandbox-ui/vault-tree`.

## 1.0.0

- Release 1.0.0 with the same API as 0.140.0; no code changes. From here a breaking change is a major release, and a caret range (`^1.0.0`) takes every later compatible release, so an app no longer needs a release of its own for each minor of this package.

## 0.140.0

- `WorkspaceFilesPane` is one card around the tree and the open file (`surface="card"`, the default): the tree no longer sits in a card of its own beside a bare viewer. Inside a pane that already frames its content, pass `surface="plain"` (no border, corner or shadow). Both columns open with a header row of one height on the page plane, so the search field and the open-file tabs share one strip and one baseline; the label shows in that row only when there is no search field. The splitter is a 1px line below that row with a 9px hit area. Every inset reads `--files-inset` (0.75rem).
- Open files use `FileTabs` from `@tangle-network/ui` (^11.45.0): the active tab joins the content, the close button sits inside the tab, long names are cut in the middle, and arrow keys, Home, End and Delete work on the tab list. The pane's hand-rolled tablist is deleted. File | Diff is the shared `SegmentedControl`; Back and full screen are shared `Button`s. In the stacked layout the header names the open file, not its full path.
- The file tree's selected row and hover use the brand's selected and hover tokens (`--ix-sel-bg`, `--ix-hover-bg`), so the open file reads against the card.

## 0.139.0

- Add `AgentGraph` to `@tangle-network/sandbox-ui/workflows`: the topology of a multi-agent run from `nodes` (label, role, harness, model, status, current turn, cost, tokens) and `edges` (`spawn`, `message`, `delegation`). Spawn edges lay out as a tree with ELK; message and delegation edges are dashed curves over it with a count badge, and never move a card. A parent's leaf workers pack into a grid whose width is chosen for the canvas, so a manager with sixteen workers reads at a 360px pane and on a phone. Status is a colour, a glyph and a word; the selected agent is ringed; click or Enter on a focused card calls `onSelect`. It fits the run on mount and when the tree changes, pans and pinch-zooms, follows light and dark, and loads React Flow and ELK on first render like `WorkflowGraphLazy`. `live` draws a running run as live cards: a small ASCII figure loops each agent's `activity`, its thinking line and last three `events` slide in, with model, effort, time alive and commits; settled agents shrink to a chip with their `result`, and new spawns grow in.
- `TraceWorkspace` gains a Timeline | Graph toggle. The Graph view draws the trace's agents as an `AgentGraph` spawn tree at the same cursor as the waterfall (an agent not started by then is left out; one that ends after it is still running), live cards while the run is live, and selecting an agent opens the same conversation drawer. `agentCards` adds what the trace cannot say about a live agent (activity, thinking line, events, commits, result).
- `@tangle-network/charts` peer range moves to `^0.21.4` (the run page serves 0.21.x; `^0.20.3` excluded it); 0.21.4 puts the brand marks on the agent row's second line.
- `AgentProfilePicker`: a row's Edit and Delete actions are always shown, in muted text. Hidden until hover, they could stay invisible to keyboard focus on hover-capable screens.
- Visual baselines: CodeSurface (Rust, TOML), CodeView, SandboxArtifactPane and DiffReadability refreshed for the Shiki renderer (0.138.0) and DiffView's dropped helper line (0.137.1).
- A hub tool without a `provider` draws a generic glyph instead of looking up a logo by its id, which missed every logo CDN; the hub canvas makes room for its last row's name.

## 0.138.2

- The file tree and `CodeSurface` reveal their selection inside their own scrolling pane only. `Element.scrollIntoView` moved the window too, so a `WorkspaceFilesPane` below the fold scrolled the host page to its open file a few seconds after load.

## 0.138.1

- A workflow graph node's run-status dot is an image named by its status ("Done", "Not taken"), so assistive technology reads it and axe no longer reports `aria-prohibited-attr` on every run-state node card.

## 0.138.0

- `CodeSurface` and `CodeView` highlight with the Shiki highlighter that `DiffView` already uses (through `@pierre/diffs`), so Rust, TOML, Go, C and C++, Solidity, SQL, shell, Dockerfile and every other Shiki language render highlighted; each grammar loads on first use. `CodeView` adds copy, a wrap toggle and go to line (Ctrl/Cmd+G), and both follow the host's light or dark theme unless `themeType` is set. `react-syntax-highlighter` leaves the package. `BRAND_PRISM_THEME` and `resolveLanguage` are removed (no consumers); `CODE_THEME` names the shared theme.
- `WorkspaceFilesPane` keeps the tree and the open file side by side by default (`layout="split"`) from 640 px of the pane's width, with a resizable sidebar: an ARIA separator you drag or move with the arrow keys (Shift for larger steps, Home/End), double-click resets it to 280 px, it stays between 200 px and half the pane, and it is remembered per viewer under `expansionKey`. The viewer fills the rest with its own scroll and a sticky path header. Narrower, or with `layout="stack"`, the preview replaces the tree until Back.
- WorkspaceFilesPane is a read-only editor frame: opened files keep tabs in the split layout, `preview.compare` adds a File | Diff toggle (such as against the previous release), and a full-screen toggle returns on Escape (`tabs`, `expandable`, both on by default). TraceWorkspace opens the selected agent's transcript in a right-hand drawer (close button or Escape clears the selection, and `onSelectAgent` receives `undefined`), lifts that agent in the waterfall and dims its peers, and gives the code workspace the full width at no less than 70% of the viewport; the scoreboard renders only when given. WorkspaceFilesPane moves focus to Back only when the reader opened the file from the tree; a preview that arrives from an initial or loaded `selectedPath` leaves focus where it was.
- `./run` adds `TraceWorkspace`: the agent timeline and span waterfall (`TraceWaterfall`, charts FlowWaterfall with Sandbox UI's brand marks) beside the selected agent's live conversation, streamed from a per-agent Server-Sent Events URL (`streamUrl(agentId)`; rows, reset and end events, reconnecting with `?after=lastSeq`) and rendered with `AgentTimeline` (text merges into the turn, tool calls are rows their results complete, reasoning stays collapsed). The panel follows new output unless the reader scrolled up, then shows a "New output" pill. Scrubbing is time travel: `onTimeChange(t | null)` reports the cursor, events draw as an event track (click or N/P), the conversation shows what had been said by `t`, and the page's `files` and `scoreboard` slots render as of the cursor or say "not time-indexed". `useAgentStream` and `foldAgentRows` are exported for hosts that render the stream elsewhere.
- `@tangle-network/sandbox-ui/workbench/diff` exports `DiffView` alone, so an artifact-only consumer loads the diff without the terminal workspace (xterm). The packed-artifact smoke builds a clean consumer of both focused entries and checks for one shared UI directory and no xterm.
- `./run` needs `@tangle-network/charts` ^0.20.3, an optional peer: only `TraceWaterfall` and `TraceWorkspace` load it.

## 0.137.2

- Dependencies move to their latest releases and drop every known critical and high advisory in the tree (storybook, vite, undici, source-map-js, zod): `eventsource-parser`, `lucide-react`, `nanostores`, `@pierre/diffs` and `@lobehub/icons-static-svg` take their newest versions. The `@tangle-network/ui` 11.42.0 and `@tangle-network/brand` ^1.26.2 peer floors are unchanged.

## 0.137.1

- `WorkspaceFilesPane` moves focus to Back only when the reader opens a file from the tree. A preview that arrives from a `selectedPath` the page loads after mounting leaves focus and scroll where they were.
- `DiffView` drops the helper line beside Wrap lines; the toggle's pressed state carries the mode.

## 0.137.0

- `./primitives` and the root entry forward every `@tangle-network/ui/primitives` export with `export *` instead of two hand-typed lists, so a primitive ui adds is reachable here without a sandbox-ui release. No name is removed. Newly reachable: `MetricChart`, `SeriesSparkline` and the series helpers on `./primitives` and the root; `Breadcrumb*`, `HoverCard*`, `TerminalInput` and `TerminalCursor` on the root. The root `TerminalLine` type stays the workspace terminal line.
- `@tangle-network/sandbox-ui/primitives` is deprecated as a compatibility re-export: new code imports `@tangle-network/ui/primitives`. Sandbox-ui keeps serving its own `Logo`, `TangleKnot` and `SectionTitle` there.
- Build against `@tangle-network/ui` 11.42.0 and require `@tangle-network/brand` ^1.26.2, the peer ui 11.42.0 declares; `@radix-ui/react-dialog`, `react-dropdown-menu` and `react-select` move to the versions ui uses, so a consumer installs one copy of each.
- `DiffView` renders on `@pierre/diffs` 1.6 (it threw "e is not a function" and drew an empty pane).
- `WorkspaceFilesPane` no longer focuses Back when it mounts with a preview already open, so a page that opens on a preselected file keeps its scroll position.

## 0.136.1

- A portrait graph taller than its canvas opens with its first step below the toolbar instead of under it; on a phone the toolbar spans most of the width and hid the trigger.
- A failed `foreach` item no longer draws an unrouted line across its grid to the next step.

## 0.136.0

- A settled `foreach` draws one node per item, each with its own status, duration and cost and opening its step, instead of one template tile. Five or more items lay out as a grid inside one frame, captioned with the step's concurrency ("14 items · 4 at a time"), reached by one connector in and one out. Hosts pass item state as per-item leaves (`a3-b0` … `a3-b13`) in `nodeState`; `buildWorkflowGraph` and `buildFlowGraph` also accept `itemCounts`.

## 0.135.0

- Lay out branching workflow graphs with ELK's layered algorithm (`elkjs`, a new optional peer loaded on first render). Nodes in a layer are ordered to minimise crossings, edges are routed orthogonally to the exact handle of each card, loops return around the outside as dashed back edges, and a long graph wraps into rows shaped to its canvas, so a 22-step factory opens whole and fills the panel instead of drawing a 5:1 strip. A plain line keeps the existing fold; a host without `elkjs` keeps the previous layout.
- Frame parallel fan-outs: steps that start together over unguarded edges, followed down their own lanes, get a labelled frame ("4 parallel lanes · 8 agents").
- Title a step by its author's `id` when that names it better than its kind (integrations, decisions with templated titles, unnamed agents); the kind moves to the subtitle.
- Collapse a `join: any_failed` failure handler's inputs into a caption on the node ("If any of 10 steps fails") instead of drawing an edge from every step.
- Add a `skipped` node status ("Not taken": dimmed and dashed) for branches a run did not take.
- Full-screen toggle on the full canvas; names of compact nodes stay readable when a large graph is framed whole; an unpinned `direction` follows the canvas (top-to-bottom on a portrait canvas); a minimap appears above 40 nodes.
- A trigger now connects to a step whose only other input is a loop's return edge.

## 0.134.12

- Start plain-shell terminals during the WebSocket upgrade with their current size, removing an extra network round trip before ready. Exact interactive sessions retain their control-claim handshake.
- Enable xterm Unicode 15 grapheme handling so emoji and joined emoji occupy the correct terminal cells.

## 0.134.11

- Rebuild bundled styles against UI 11.40.1 and Brand 1.26.0 and require those peer floors so shared controls retain 44px coarse-pointer targets and upload actions expose accessible labels. Forward the new shared Field and Settings primitives and Avatar props through the existing bridges.

## 0.134.10

- Keep artifact view tab scrolling inside its existing tab row so keyboard navigation preserves the pane header and active panel in narrow columns.

## 0.134.9

- Keyboard navigation in `PillTabs` reveals the focused tab fully inside horizontal scroll containers, including Arrow keys, Home and End on narrow phone panes. Focus, selection and panel relationships remain synchronized.

## 0.134.8

- Forward the checked UI markdown schema, Wizard and plain-text exports; retire obsolete local-token and class-only assertions in favor of shared-owner contracts and real browser proof.

- Phone Sidebar navigation uses the canonical UI Sheet for interrupted open/close, focus and dismissal cleanup; stateful headers keep one live slot. Requires UI11.38.1 and Brand1.25.1.
- Desktop rail, content margin and inline disclosure layout update immediately; navigation actions appear together. Controls consume Brand motion roles. Responding labels retain status semantics and show a static label under reduced motion instead of an essential-loop exception.
- Retire obsolete mock/class assertions; existing Chromium navigation coverage records keyboard reversal, live preference changes and quiet desktop layout.

## 0.134.7

- Admit the Agent Interface 5.2 cohort after qualifying the canonical harness, reasoning, and interactive-control contracts. Existing Interface 1/2/3 support is retained; no component behavior or presentation changes. Development and packed-consumer checks now exercise Interface 5.2.0.

## 0.134.6

- `SidebarLayoutNavItem.description` and `RailButton.description` explain destinations in their accessible descriptions and hover tooltips, including labeled rails. Existing navigation labels and default tooltip behavior are unchanged.
- `AgentProfilePicker` accepts optional `onEdit(id)` and `onNew()` callbacks to close the picker and open the host's full profile editor. Host editing is available for built-in and custom profiles; existing inline authoring and locked/disabled controls retain their behavior.

## 0.134.5

- `AgentProfilePicker` waits for create and update callbacks to finish before closing its inline editor. A failed save keeps the draft and shows an inline error for retry; pending saves cannot double-submit, and stale completions cannot close a newer editor. Create and edit actions are offered only when their corresponding callback exists. Synchronous callbacks remain supported.

## 0.134.4

- Asset Studio on a phone: `ApprovalQueue` shows one card per row below 480 px (two from 480 px, unchanged from `sm` up), and each `AssetCard`'s Edit, Reject and Approve are 14 px text with 14 px icons (`aria-hidden`) and a 40 px minimum height. At 390 px the queue drew two 170 px columns and the 12 px actions ran together as "Reject✓ Approve" (GTM journey B1, 2026-10-11).

## 0.134.3

- `WorkspaceSurface` renders `title` as the page heading (`h1`, or `headingLevel`), with the header's type unchanged, so every page on the shared panel has a heading at the source. A custom `header` gets one through the new `WorkspaceSurfaceTitle`. Without a `title` no empty heading renders. Products had added local `<h1>` wrappers, which brand's `page_heading` drift ratchet refuses.

## 0.134.2

- `ProviderMark` takes a `fallback` and renders it when no real logo is bundled, so a caller can keep its own monogram. In 0.134.1 it returned an element that rendered nothing, which a caller couldn't detect.

## 0.134.1

- `ProviderMark({ provider, size })` (from `dashboard`): a provider's or model maker's mark from its slug, or `null` when no real logo is bundled, so pickers share one mark table instead of inlining their own. Adds ByteDance (Seedance, LatentSync, Doubao) and Lightricks (LTX) marks, so every Studio video maker (ByteDance, Kling, Runway, Lightricks) shows its logo.

## 0.134.0

- `WorkspaceSurface`: one page of a workspace (assets, tasks, activity, integrations, a terminal) on the same rounded floating panel as the chat, under an inset `ShellHeader` (`title`, `actions`, or a custom `header`), with a body that scrolls inside the panel. `WorkspaceSurfaceFrame` is the shared gutter and panel; `WorkspaceLayout surface="inset"` now draws its center and right panes inside it, so the chat and every other page share one silhouette and one header line.

## 0.133.8

- `ProviderIcon` stops requesting logos that cannot exist. Protocol connectors (`email`, `smtp`, `imap`, `webhook`, `http`) go straight to the monogram unless an `iconUrl` is supplied, and Adobe Sign uses a pinned source. Production Connections had logged two 404s per load for `adobesign` and `email`.
- Visual suite: Storybook serves on a random free port unless `STORYBOOK_PORT` is set (concurrent gates on one host collided on 6106), and a screenshot gets 30 s to stabilise instead of 15 s (a loaded host timed out a random handful of stories per run).

## 0.133.7

- `AuthPage` controls show ui's ring-hue interaction language: the Tangle button and the social and email buttons take `ixControl` (ring-hue edge and glow on hover, deeper on press, a soft ring after a click, `focusRing` for the keyboard), the fields take `ixField` with `focusField`, and the footer link takes `ixControlSoft`. Their borders, field fill and shadows were inline styles, which outrank every class, so in Creative production hovering the submit button, the Tangle button or a field left `box-shadow: none`. The card carries `data-slot="card"`, so Brand's surface rule gives its fields the card's well (`--well-card`), the same fill as 0.133.4. Geometry and the card, page and text colours stay inline with their light fallbacks. Tests in `auth-page.test.tsx`.

## 0.133.6

- Integrations error states (the catalog and connection details) render as the shared `Alert` in its danger tone, so they read red on every plane: Brand's matched danger fill, border and ink. They were `text-destructive` on the card with a 40% destructive border; dark themes lighten destructive so it clears 4.5:1 as text on the popover, and in Hospitality dark (`rgb(249, 200, 200)`) the error read as white in a grey box. The catalog error is one row with an inline Retry instead of a 200 px empty box. Baselines: `integrations-settings--{catalog-error,detail-error,detail-selected}` mobile (`detail-selected` was already stale against `main`).
## 0.133.4

- `AuthPage` fields are surface-ladder wells: the fill is Brand's `--well-card` (recessed below a dark card, the page plane in light) and the edge is `--field-border` (3:1 or more), each with its old value as the fallback. They were `--bg-input` (2.6 L under a white card) edged by the 1.5:1 hairline, so `agent-app-signoff surface-ladder` failed every login and signup field in Creative production (14 field-step, 28 field-border). The fields also drop their inline `outline: none`, which hid Brand's focus line. Test in `auth-page.test.tsx`.

## 0.133.3

- `IntegrationsCatalog` tiles (the "Add integration" catalog in every agent app's Connections, and `IntegrationsPanel`) render as ui's `Card` (`data-slot="card"`), so a tile inside a section card steps to the raised level through Brand's surface rule. A tile that connects or opens as a whole uses Card `interactive`, with one keyboard-reachable Connect or Manage control. The hand-painted `bg-card`, success-green tile background and check badge are gone; skeleton, empty and error boxes are Cards too.
- Each tile shows its state as a `StatusPill`: Connected is `success`, Not connected and Not installed are `neutral`, an error is `danger`, and Connecting, Select an account and owner `warning` states are `warning`. Amber never means "not connected". `integrationConnectionTone` and `integrationTileStatus` export the mapping. `IntegrationsPanel` derives a tone from the connection status and health (expired or failing is `danger`, pending or degraded is `warning`). The card body is that one status line; a provider description stays in the tile's `title`.
- The compact `tiles` grid takes its columns from the catalog's own width (container queries: 2 columns under 448px, up to 6 from 896px) instead of the viewport, so each tile keeps room for its pill on a phone and beside a sidebar. Visual baselines regenerated for `Integrations/IntegrationsPanel` Default, Skeleton Matches Loaded, With Connections and Workspace Access, `Integrations/Settings` Catalog Light, Catalog Dark, Catalog Error and Geometry, and the `integration-disconnect` flow.
- `test:package`'s mode-switch check waits for the theme switch's CSS transitions to finish before reading colours. Two animation frames were not enough on a loaded host: the same build read the previous theme's body colour in a different lane each run, while the theme tokens were already correct.
- Brand 1.23.0 and ui 11.33.0. `./utils` (and the root) re-export ui's interaction helpers `ixControl`, `ixControlAfter`, `ixControlSoft`, `ixField`, `ixRow`, `ixSelected` and `ixTabUnderline`. Tests in `catalog-tiles.test.tsx`.

## 0.133.2

- The sidebar marks its active destination and active conversation with `aria-current="page"`: `RailButton` links, `RailExpandable` rows and session links (labeled rail, collapsed rail and its flyout), `RailFlyout` links, and the same items in the phone drawer. Brand's selected state (`aria-[current=page]`) now renders, and assistive tech announces the current page. A row whose session is open stays highlighted but leaves `aria-current` to the session, so one link names the page. Visuals are unchanged. Tests in `sidebar-layout.test.tsx` and `sidebar-mobile-nav.test.tsx`.

## 0.133.1

- An agent message reads at the transcript scale: Brand's `--transcript-font-size` (16px) and `--transcript-line-height` (1.6), the same as the person's message. ui's `TRANSCRIPT_TEXT` sets that leading with a layered utility, and this stylesheet's unlayered `.tangle-prose { line-height: 1.7 }` beat it, so production Legal measured the person's text at 1.6 and the agent's at 1.7. `tailwind.css` now carries Brand's unlayered `.tangle-prose.tangle-transcript-text` and `.tangle-transcript-text .tangle-prose` rules; `scripts/transcript-text.test.mjs` holds them.

## 0.132.3

- `SidebarLayout` mounts `railHeaderContent` in one place at a time: the rail on a desktop, the phone bar below `hideBelow`, and the drawer while it is open. It used to mount in the rail and the hidden phone bar at once, so a product-controlled menu such as a workspace switcher opened one menu per copy (Hospitality showed two offset workspace menus). Story: `Dashboard/SidebarLayout` Controlled header menu; visual check in `tests/visual/sidebar-navigation.spec.mjs`.

## 0.132.2

- The sidebar's labels read at 14px (`text-sm`) instead of 12px: flyout section titles, empty states, the account avatar initials, and the account menu's email, plan and appearance caption. The unread count inside its dot on an icon is the one glyph-sized exemption. The rail floor test in `dashboard-layout.test.tsx` now holds 14px.

## 0.132.1

- `WorkspaceFilesPane` takes `surface="plain"` for a pane that already names the files, such as a companion's Files tab. The tree sits on the pane's own surface, with no nested card, gutter, or second "Files" heading; the heading stays for assistive technology. The default `card` surface is unchanged. Story: `Workspace/WorkspaceFilesPane` In Pane.

## 0.132.0

- `WorkspaceLayout` takes `surface="inset"`: the center and right panes become one raised surface inside an even gutter on the `--md3-surface-dim` backdrop. The center always has a 48px header row whose top-right corner holds the right-pane toggle as a flat 32px icon button; an open right pane shares that header height, the same surface, and one divider. A closed pane leaves no edge column, so the surface ends one gutter from the shell edge. The default `flat` surface is unchanged.
- `rightOpenLabel`, `rightCloseLabel`, and `rightControlHint` name the right-pane controls; both controls show a tooltip with the label and hint, and carry `aria-expanded`. Defaults keep "Open right panel" and "Collapse right panel".
- Stories: `Workspace/WorkspaceLayout` Inset Surface (closed and open). `tests/visual/workspace-inset-surface.spec.mjs` checks the closed surface reaches the gutter at the viewport edge, the toggle sits inside the center header, and no right-pane element renders while closed, in both themes at desktop and phone widths.

## 0.131.5

- Peer floor moves to `@tangle-network/ui` ^11.30.2, whose `Toolbar` keeps its filters at content width above a 16rem search floor. At 1440px `ApprovalQueue`'s Schedule for field had been cut at the filter row's scroll edge.

## 0.131.4

- The ph0ny integration shows its wordmark whole. Its own favicon sets "ph0ny" wider than the 64px canvas, so account rows and catalog tiles showed "h0n" with the ends cut off; `ProviderIcon` now draws the same wordmark fitted inside the tile for `phony` and `ph0ny`.
- Peer floors move to `@tangle-network/ui` ^11.30.1 and `@tangle-network/brand` ^1.19.3 (the pair ui 11.30.1 requires). ui 11.30.1's `Toolbar` wraps its filters on phones, so `ApprovalQueue`'s filter bar shows Format, Status and Schedule for within a 390px screen.

## 0.131.3

- `AssetCard` thumbnails keep whole lines on a phone: email and copy text that runs past the thumbnail fades out instead of stopping halfway through a line, and headlines no longer shrink under the body. The format label and status badge wrap onto two lines when the card is narrow instead of cutting the label short.

## 0.131.2

- `EmailPreview` reads like a received email: the sender, subject and inbox line, then the body on the brand's page and typeface. A brand whose text colour is light gets a dark page; brand colours that would not read on the page fall back to its ink, and button labels take the more legible of white or near-black.
- `CopyPreview` is a typographic card: the channel and its character budget, the headline, the body and its hashtags. `COPY_PLATFORM_LABEL` names each channel.
- `AssetCard` thumbnails follow the same rules: images and video posters fit whole inside the frame with a margin, an email shows its sender, subject, inbox line and opening, and copy shows its channel, headline and body.
- New export: `emailPalette`.

## 0.131.1

- `ApprovalQueue`'s filter bar is a `Toolbar`: shared `Select`s for format and status and a `DatePicker` for the bulk-approve schedule replace two native `<select>`s and an `<input type="date">` that rendered a `mm/dd/yyyy` mask on the page background. The filters carry visible labels and sit on the raised card surface at the 36px control height.
- `WorkspaceFilesPane`'s search is the shared `Input` (small size) and its Clear search and back controls are shared `Button`s. The search had used `bg-input`, the input border token, and rendered as a dark slab.
- `./primitives` and the root forward ui 11.30's `Calendar`, `DatePicker`, `TimeSelect`, `RadioGroup` and `RadioGroupItem`, with their date helpers and prop types. Peer floors move to `@tangle-network/ui` ^11.30.0 and `@tangle-network/brand` ^1.19.2.

## 0.131.0

- `AssetCard` takes `onOpen(id)`. When set, the thumbnail and card body are one click target with a pointer cursor, a hover border and shadow, an expand mark, and a keyboard focus ring; Edit, Reject and Approve keep their own actions. `ApprovalQueue` takes `onOpen(id, visibleIds)` and passes the ids it currently shows, in order, so a detail view can step to the previous and next asset.
- Card thumbnails show a one-picture image slide as the image itself, fitted to a square, and a video's poster frame with a play mark and its length. Format and status read as words ("Feed image", "Pending review") at 12px or larger.
- New exports: `ASSET_FORMAT_LABEL`, `ASSET_STATUS_LABEL`, `imageOnlyUrl` and `videoPosterUrl`.

## 0.130.1

- `WorkspaceFilesPane` reports folder clicks again: `onSelect` fires on every folder row click with the folder's path and a trailing `/` (for example `research/`) and its directory node, as it did under `RichFileTree`, while the folder expands or collapses. 0.130.0 had stopped calling it for folders. `VaultTree` adds `onFolderSelect` for the same event.

## 0.130.0

- New `./vault-tree` entry (also on the root): `VaultTree`, the file tree the vault page and Files panels share. Folders start collapsed; `storageKey` remembers the reader's expansion in this browser (`localStorage`, `tangle:vault-tree:<key>`); opening or linking to a file reveals only that file's folders; only open folders' children render, 200 at a time; ARIA tree keyboard navigation with one tab stop. With `fileTreeFromPaths` and `filterFileNodes`.
- `WorkspaceFilesPane` renders `VaultTree` in a contained surface (card, border, header with `label` and `headerActions`, a name filter) instead of `RichFileTree`, so companion Files panels start collapsed. New `expansionKey` remembers expansion; pass the vault page's `treeStateKey` to share one expansion with it. `onSelect` now fires for files only; folder rows expand and collapse. The `RichFileTree` pass-through props (`initialExpansion`, `gitStatus`, `renderContextMenu`, `themeOverrides`, `header`, `height`) are removed; `search`, `className` and `style` remain.

## 0.129.2

- `SidebarLayout`'s mobile drawer and `WorkspaceLayout`'s desktop query skip their media-query listeners where `window.matchMedia` is missing (jsdom, older embedded webviews), as `DashboardLayout` already did, instead of throwing from an effect.

## 0.129.1

- `AuthPage` controls use the control scale's lg row: the Tangle, social and email buttons and the name, email and password fields are 44px with 16px text (were about 43px with 14px text), so every control on the card is one height and iOS no longer zooms a field on focus. The page keeps its inline styles, so it still renders completely in an app that loads no stylesheet.

## 0.129.0

- `./primitives` and the root forward `@tangle-network/ui` 11.28's control scale: `Button`, `Input`, `Textarea` and `SelectTrigger` share `sm` 32px, `md` (default) 36px and `lg` 44px heights with 12/14/16px text, read from Brand 1.18's control tokens. A default `Input` is now 36px (was 44px), matching the default `Button` and `SelectTrigger`; fields use 16px text on touch screens. New `HelpText` (with `HelpTextProps`) renders field hints and errors at 12px; `Button` adds `icon-sm` and `icon-lg`. See Brand's `docs/control-scale.md`.
- The dashboard sidebar's item and section labels use 14px text (were 13.5px, the one off-scale size every product rendered).
- Peer floors move to `@tangle-network/ui` ^11.28.0 and `@tangle-network/brand` ^1.18.0. `dist/tokens.css` is copied from brand 1.18, so it carries the control and form-text tokens.

## 0.128.3

- Connected integration catalogs use singular account wording when exactly one account needs selection.

- The mobile workspace drawer uses the shared Radix modal layer. Escape dismisses a nested account/Appearance menu before navigation, Tab stays in the active disclosure, and closing navigation restores focus to its opener. Crossing the desktop breakpoint closes the drawer and releases the page. Desktop navigation and public props are unchanged.
- Restore supported Radix dependency floors: dialog ^1.1.23, dropdown-menu ^2.1.24 and select ^2.3.7. These are the ui 11.26 peer cohort and allow consumers with a release-age policy to retain their qualified versions; newer compatible versions remain supported.

## 0.128.2

- A create-only agent profile picker no longer offers an Edit action that cannot save. Apps can enable profile creation without implementing profile updates.

## 0.128.1

- `./files` and the root forward `@tangle-network/ui` 11.26's document primitives: `PdfViewer`, which renders PDF pages with pdf.js so a file reads on Android Chrome and iOS Safari, `configurePdfViewer` for its worker and decoder assets, `FileCard`, and `FileList`, with their prop types. `FilePreview` and `FileArtifactPane` now show PDFs through `PdfViewer`.
- `pdfjs-dist` 6 is a new optional peer, needed only to render PDF pages. Without it, a PDF falls back to the browser's own viewer with a notice.
- The `@tangle-network/ui` peer floor moves to ^11.26.0.

## 0.128.0

- `./chat` forwards `MessageAuthor`, `isViewerMessage` and the `ChatAuthor` type from `@tangle-network/ui` 11.25, and `./types` forwards `ChatAuthor`. The forwarded `ChatMessage`, `UserMessage` and `AgentTimeline` take an optional `author` and the reader's `viewerId`, so a transcript shared by several people (a client, an attorney and the agent) names each of them: the reader's own messages keep the end-aligned bubble, and anyone else's sit at the start under their avatar, name and role. Without `author` they render as before.
- `./primitives` and the root forward the primitives ui added since 11.17: `Alert` (with `AlertTitle`, `AlertDescription`, `AlertProps`, `AlertTone`), `AlertDialog` and its parts, `Checkbox`, `Collapsible` and its parts, `ContextMenu` and its parts, `Pagination` (with `PaginationProps`), `Popover` and its parts, `Separator`, `Sheet` and its parts, `Slider`, and `Tooltip` (with `TooltipProvider`, `TooltipTrigger`, `TooltipContent`). Each is ui's own binding.
- Peer floors move to `@tangle-network/ui` ^11.25.0 and `@tangle-network/brand` ^1.17.0, which ui 11.25 requires. `dist/tokens.css` is copied from brand 1.17, so it carries brand 1.16's canonical surface ladder (indigo-lifted dark surfaces, a cool light canvas with white cards).
- The direct Radix dependencies move to the generation ui 11.25 resolves (`@radix-ui/react-dialog` ^1.2.0, `@radix-ui/react-dropdown-menu` ^2.1.25, `@radix-ui/react-select` ^2.3.8), so each Radix package resolves to one copy.

## 0.127.6

- The package is MIT licensed. Earlier releases carried no licence field or LICENSE file, which left consumers without a grant to use it. Code and exports are unchanged.

## 0.127.5

- Accept agent-interface 3 as a peer and compile the UI's model, harness, reasoning, and interactive-session types against it. Existing interface 1 and 2 consumers remain supported; UI exports and behavior are unchanged.

## 0.127.4

- The icon-only rail's badge dot (shown for counts of 10 or more) is filled with the accent text colour instead of the primary colour, and has a 2px ring in the rail's background colour that separates it from the icon. The dot has no digits, so its fill alone has to stand out: primary measured 2.09:1 against the dark rail, below the 3:1 minimum for graphics.
- `RailButton` and `RailModeButton` accept an optional `badgeLabel(count)`, and the `SidebarLayout` and `DashboardLayout` nav items pass it through wherever they pass `badge`. It words the count for assistive tech and the tooltip, such as `(n) => `${n} running``. It defaults to "<n> new".

## 0.127.3

- In the icon-only rail, a `RailButton` badge of 10 or more is drawn as an 8px dot in the badge colour, centred on the icon's top-right corner, instead of a numeric pill that covered most of the 17px icon. Counts from 1 to 9 keep the numeric pill, and the labeled rail still draws the full count (and "99+" above 99). The count is now announced: it is the button's accessible description ("12 new"), and the icon-only rail's tooltip shows it ("Inbox · 12 new"). The visual badge is hidden from assistive tech. Existing exports are unchanged.

## 0.127.2

- The rail's small text meets the 12px legibility floor: the user menu's avatar initials (10px, now medium weight), the nav badge count (9px) and the headings of rail flyouts and expandable groups (10px) are now `text-xs`. Existing exports are unchanged.

## 0.127.1

- `.tangle-prose` lists show their markers again: Tailwind's preflight set `list-style: none`, so numbered lists rendered as loose lines and bulleted lists as indented paragraphs. Numbers and bullets use the muted foreground colour.
- Long URLs, emails and identifiers in `.tangle-prose` wrap inside the column instead of running past the card edge.

## 0.127.0

- Remove `createFetchTransport` from `./chat`. No product imports it; hosts pass their own `ArtifactAgentDockTransport` to `ArtifactAgentDock`.
- Remove the internal `clampReasoningLevel` and `hasProviderLogo` helpers, which nothing called.
- `STATUS_PILL` (agent-dev-container's run page) and `HARNESS_REASONING_OPTIONS` (blueprint-agent's thinking control) stay, because products still import them. Every other export is unchanged.

## 0.126.1

- `BackendSelector`'s `field` variant shows its label as written, in the same weight and colour as other form labels, instead of a small uppercase caption. The label is now tied to the trigger with `for`, so screen readers announce it with the field and clicking it focuses the field. Existing exports are unchanged.

## 0.126.0

- Remove components and helpers that no Tangle product imports. An org-wide scan of every repository that depends on this package (agent-app, agent-dev-container, agent-builder, gtm-agent, hospitality-agent, relationships-agent, tax-agent, starter-foundry templates and twelve others) found no import or mention of them:
  - `./dashboard`: `BackendConfig`, `ClusterStatusBar`, `CreditBalance`, `InfoPanel`, `InvoiceTable`, `NetworkConfig`, `PlanCards`, `ProfileSelector`, `ProfileComparison`, `VariantList`, and the deprecated `RailThemeToggle`, `RailCollapseToggle` and `SidebarRailHeader` (use `RailHeader` and the `appearance` menu), with their prop and data types.
  - `./pages`: `ProvisioningWizard`, `resolveEnvironment`, `ProfilesPage`, `TemplatesPage` and `StandalonePricingPage`. The provisioning types that products import (`ProvisioningConfig`, `PlanTierInfo`, `PricingRates`, `ResourceLimits`, `StartupScriptEntry`, `SshKeyOption`, `SshAccessConfig`, `EnvironmentOption`, `EnvironmentEntry`) are unchanged.
  - `./workspace`: `AuditResults`, `SessionActivityMonitor` and the `AgentWorkbench` alias of `SandboxWorkbench`.
  - `./assets`: `VariantCompare`.
- `McpServer` stays exported from `./dashboard`. Every other export is unchanged.

## 0.125.3

- `AuthPage` follows the app's theme. Its page, card, text, borders, inputs and error text read Brand's semantic tokens (`--background`, `--card`, `--card-foreground`, `--muted-foreground`, `--border`, `--bg-input`, `--destructive`), each with the light value it used before, so an app with no token sheet renders as it did. The card sets its own ink, so the Tangle wordmark is readable on it in dark mode; before, the card stayed white and the wordmark inherited the page's near-white dark-mode text. The default Tangle button is the theme's ink with a canvas label, which inverts in dark mode; a product `accent` keeps its white label, and the new `accentForeground` prop sets the label explicitly. Existing exports are unchanged.

## 0.125.2

- The user menu's open-state avatar takes the same theme accent pair as the rail trigger (0.125.1), so a named theme no longer reverts to violet once the menu is open. Existing exports are unchanged.

## 0.125.1

- `styles`, `globals.css`, `tokens.css` and `tailwind.css` carry `@tangle-network/brand` 1.13.0, which adds the `hospitality`, `agents` and `website` named themes. An app selects one with `data-theme` on `<html>`; this package's precompiled sheet now has their rules, so an app no longer needs a local copy. The brand peer floor rises to ^1.13.0.
- The user menu's avatar initials take the theme accent (`--accent-surface-strong` fill, `--accent-text` ink) instead of a fixed violet, so a named theme's identity reaches the rail's avatar. Existing exports are unchanged.

## 0.125.0

- Add `@tangle-network/sandbox-ui/tailwind.css`, a Tailwind v4 source entry. An app that compiles Tailwind imports it after `tailwindcss` instead of linking `./styles` and hand-listing `@source` paths into `node_modules/@tangle-network/{sandbox-ui,ui}/dist`. It carries Brand's tokens, named themes and utility registrations, this package's runtime CSS, and `@source` lines for this package's `dist` and the `@tangle-network/ui` peer, resolved relative to the installed file under pnpm and npm.
- Brand's registrations are imported as `theme(default)`, so an app's `@config` preset keeps deciding the utility names it maps.
- `src/styles/tailwind.css` is the one source for both entries. `./styles` and `./globals.css` are declaration-for-declaration unchanged. Existing exports are unchanged.

## 0.124.0

- Re-export `Tag`, `Chip`, `IconTile`, `toneFor`, `initialsOf`, `CATEGORY_TONES` and `TONE_CLASSES` from `@tangle-network/ui` 11.17.0 through `./primitives` and the root, and compile their categorical tone classes into `styles`. `globals.css` and `tokens.css` carry `@tangle-network/brand` 1.11.0's eight categorical tones (`--tone-*`).
- Add the sandbox lifecycle adapter: `SANDBOX_STATUS`, `sandboxStatus(status)` and `SandboxStatusPill`, ui's `StatusPill` over one mapping (running → success; creating and provisioning → running; failed → danger; hibernating, stopped, expired and archived → neutral). `SandboxCard` and `SandboxTable` both read it, so a state can no longer be green on the card and grey in the table. Visible changes: the card's running ping and the table's pulsing running/provisioning dot are replaced by the pill's glyph (the running sandbox is a solid success disc; in-progress states an open ring), hibernating is neutral instead of amber, and table labels take the body colour with a toned glyph.
- The workflow `NodeStatusPill` renders ui's `StatusPill` from the new `STATUS_TONE` map, gaining the per-tone glyph. `STATUS_PILL` stays exported, deprecated; a host that built its own pill from it (Platform's run-page `StepStatusPill`) should move to ui's `StatusPill` with `STATUS_TONE` to keep matching the canvas. The agent card's identity strip is 25px for the taller pill.
- The peer floors rise to `@tangle-network/ui` ^11.17.0 and `@tangle-network/brand` ^1.11.0. Existing exports are unchanged.

## 0.123.3

- The dashboard layouts' theme sync keeps a Brand named theme. When an app selects `data-theme="aubergine"` (or any other named theme), toggling `.dark` no longer rewrites it to plain `dark`/`light`, which dropped the named theme's tokens. The sync still mirrors `.light`, and still writes `dark`/`light` when the attribute is empty or already plain. Existing exports are unchanged.

## 0.123.2

- `globals.css` and `tokens.css` carry `@tangle-network/brand` 1.10.3: the dark danger fill is a rose-red tint at the warning fill weight. The brand peer floor rises to ^1.10.3, the version the styles are built against. Existing exports are unchanged.

## 0.123.1

- `globals.css` and `tokens.css` carry `@tangle-network/brand` 1.10.2: the dark warning and danger fills are low-chroma raised tints, and the dark violet fill is a raised chip. The compiled styles include the classes `@tangle-network/ui` 11.16.6 uses for a quiet closed terminal command. The peer floors rise to `@tangle-network/ui` ^11.16.6 and `@tangle-network/brand` ^1.10.2, the versions the styles are built against. Existing exports are unchanged.

## 0.123.0

- Export the workflow node atoms from `@tangle-network/sandbox-ui/workflows`: `KIND_ICON`, `NodeMark`, `STATUS_COLOR`, `STATUS_LABEL`, `STATUS_PILL` and `NodeStatusPill`, the naming helpers (`humanizeIdentifier`, `actionPathLabel`, `parseActionPath`, `shortModel`), and the output classifier (`classifyOutput`, `condenseText`, `NodeOutputBody`). A host drawing a run outside the canvas can now match the graph's glyphs, status colours and labels. The peer floors rise to `@tangle-network/ui` ^11.16.6 and `@tangle-network/brand` ^1.10.2, the versions the styles are built against. Existing exports are unchanged.
- `buildWorkflowGraph` reads graph-form steps: `id`, `needs` and `join` are step topology, not the action, so a graph definition no longer titles every step "ID". An agent step with an inline profile is titled by that profile's `name`.

## 0.122.3

- Move New Sandbox and workspace switching to the sidebar, with notifications above the account menu. Remove the desktop top bar and page-title card styling.
- Keep notification menus within the viewport, restore focus on Escape, and use a focused mobile navigation drawer. Existing custom session headers and page actions remain unchanged.

## 0.122.2

- Show the current script action error ahead of an earlier load/options warning. Hide the load-only Retry action while displaying a mutation failure.

## 0.122.1

- Keep Startup Scripts load failures separate from a verified empty list, offer Retry, and retain last-good rows when refresh fails. Optional secret/environment failures no longer discard a successful scripts response.

## 0.122.0

- Export `SandboxPageShell` and `DashboardPageHeader` for broad, consistently spaced dashboard pages. Generic UI primitive exports stay unchanged.
- Compact sandbox table rows, remove Environment, keep Open or Resume as the primary action, and move secondary actions including Delete into the permission-aware menu. Hide unavailable or invalid resource gauges in tables and cards while retaining measured zero.
- Preserve Expired as a distinct terminal status with no Resume action.
- Simplify Secrets and Startup Scripts pages: keep the working lists, forms, and navigation; remove duplicate statistics and explanatory banners. Give Billing tabs a raised surface and a clear selected state.

## 0.121.1

- Hide the empty Modes heading in AgentProfilePicker when the app supplies only custom profiles. Existing options, selection, and authoring controls are unchanged.

## 0.121.0

- Let hosts disable unused notification controls and collapse an empty desktop dashboard header. Mobile navigation remains available; headers with host controls and existing defaults remain unchanged.

## 0.120.2

- Keep the dashboard header full width when the desktop sidebar is hidden on mobile. Desktop rail and panel offsets still follow collapse state.

## 0.120.1

- Let `WorkspaceArtifactView` hide an identity block already supplied by its containing Files pane, while preserving download, format, toolbar, and content controls. Standalone rendering keeps its existing defaults.

## 0.120.0

- Add `WorkspaceFilesPane` for compact workspace browsing and preview navigation. It accepts recursive roots or canonical paths, preserves empty folders and node metadata, retains the tree across previews, and restores keyboard focus on Back.
- Export `WorkspaceArtifactView` so composed agent shells and existing workbenches share one file, Markdown, OpenUI, and custom artifact renderer.
- Require UI 11.15.2, which keeps file-tree callbacks current and clears controlled selection so the same file can reopen after Back.

## 0.119.0

- Let `SecretsPage` fill a workspace pane with `variant="pane"`: a header bar above an edge-to-edge list that scrolls in the available height. The default `page` variant keeps the padded, bordered layout.
- Add `title`, `description`, `createDescription`, `emptyDescription`, and `deleteConsequence` so hosts other than Sandbox can describe where their secrets are used. Defaults keep the Sandbox copy.
- Add optional `SecretsApiClient.updateSecret`; when present, each row offers Replace, which overwrites the value without revealing it.
- Remove the secret count cards, the "All engines operational" audit panel, and the encryption and access-policy cards, which stated guarantees the component cannot verify. The list header shows the count; rows show the last update.
- Show a retry state when the first load fails instead of the empty state, and a skeleton while loading.
- Keep integration permission controls inline and use themed controlled account selectors in integration settings.

## 0.118.0

- Forward `Heading`, `PageHeader`, and `PageShell` from the canonical UI primitives through the root and `/primitives` exports. Keep the required legacy `HeadingProps` type and the `SectionTitle` h2 adapter.
- Use Brand's theme registrations for semantic colors and surfaces while retaining Sandbox motion, focus, and prose styles. Build and test the compiled CSS against the declared UI 11.13.0 and Brand 1.10.0 peer floors.
- Keep WorkflowGraph's React Flow chrome in the graph wrapper's resolved light or dark theme, including nested Vault workspaces inside a dark app root.
- Forward the UI Markdown heading-fragment helper through the Markdown and root exports.

## 0.117.1

- Declare `tailwindcss-animate` as a runtime dependency so the exported Tailwind preset works in production installs.

## 0.117.0

- Add `AgentMessagingConnection` through the package root and `/connections` subpath.
  Hosts provide authenticated private agent enrollment, safe target labels, and application/member shared route state.
  The component shows a message destination and action only when both the target and route are confirmed.
  Its status copy uses plain messaging terms while keeping the host route state contract unchanged.
- Keep the full desktop Sandbox table status label inside its column with space before the Sandbox name.
- Keep destructive action text legible in both themes.
  Give desktop Sandbox table Scope and Actions cells room for long names and multiple controls.
- Let `WorkspaceLayout` retain a right pane's DOM across collapse and responsive drawer moves with `keepRightMounted`.
  Set `collapsedControlsPlacement="overlay"` to float reopen controls over the center pane.
- Use readable text tokens for Sandbox table status labels, resource values, hovered names, and selected pagination in both themes.

## 0.116.9

- Fit sandbox lists to narrow screens while keeping full names and row actions accessible.
- Keep missing CPU/RAM readings unknown, preserve measured zero, and report accurate paginated ranges.

## 0.116.8

- Cancel integration requests and OAuth navigation when their hook lifetime ends.
- Coalesce integration refreshes and optionally refresh on return to a visible tab.
- Let layouts omit unavailable Settings links while retaining callbacks and signout actions.

## 0.116.7

- Runtime and backend menus scroll within the available viewport height on narrow screens.

## 0.116.6

- Add consumer-owned workspace access labels and actions to connected integration cards.
- Keep workspace actions inside the searchable provider catalog and surface asynchronous action failures.

## 0.116.5

- Keep SandboxTable's Resources and Actions within the desktop table when sandbox,
  team, or image labels are long. Full names and IDs remain available for selection
  and in hover titles.
- Bound long tables to the viewport height and add narrow-screen column controls,
  so Resources, Actions, and Resume remain reachable above a long list.

## 0.116.4

- Forward UI 11.11.4 OpenUI schema and validation bindings through openui and root exports.

## 0.116.3

- Rebuild bundled styles with the neutral Brand 1.9.0 token and theme sheets.
- Align emitted UI utilities with `@tangle-network/ui` 11.11.4.

## 0.116.2

- `useSandboxMetrics` supports an empty `apiBaseUrl` for same-origin proxy requests.
  Polling starts while a sandbox is selected and keeps the existing idle and pause behavior.

## 0.116.1

- Workspace layouts omit the empty center header row by default. A closed pane
  gets a compact edge control without covering content. Callers can request aligned headers.
- Sandbox workbenches show the session title, subtitle, and status in the
  transcript pane header instead of adding a second header above it.
- Mobile workspace drawers trap focus, close on Escape or backdrop activation,
  and return focus to the matching reopen control.

## 0.116.0

- `TerminalView` can render a caller-owned terminal session without opening its built-in shell transport.
- Workspace panes use semantic neutral surfaces and one-pixel dividers with wider resize hit areas; composer controls share the transcript column.
- Status notices wrap long messages and details, and file artifacts avoid repeating a filename already shown as their path.
- Metrics polling aborts a request after 15 seconds across response headers and body parsing, then retries serially while retaining the last successful sample.
## 0.115.7

- Expanded sidebar groups keep app and history child links at a 32px row height
  with 14px text, including when a child has no action menu.
  The disclosure chevron stays visible beside its destination icon at rest.

## 0.115.6

- The embedded preview toolbar fits its title, host actions, Reload, and Open
  in a 390px pane. Longer titles retain a full-name tooltip.

## 0.115.5

- The embedded app preview uses the shared 56px workspace pane header.
  Its title and actions stay on one row beside other pane headers.
  Narrow panes can scroll the toolbar when its actions do not fit.

## 0.115.4

- Markdown prose follows the nearest foreground and muted foreground aliases.
  Explicit brand themes now resolve those aliases inside their own scopes, while a nearer product override still wins.
- Table headers and cells use the prose color.
  Assistant text stays readable on light product skins and in named light themes.

## 0.115.3

- Embedded app views fill the available width inside flex panes by default.

## 0.115.2

- Borderless text fields inside rounded composite controls now show focus on the full outer boundary without a sharp inner outline. Standalone inputs, textareas, selects, and inner buttons retain their own focus indicators.

## 0.115.0

- `EmbeddedAppView` renders a named sandbox application at full pane height.
  Host-supplied starting, ready, and unavailable states govern when the iframe mounts.
  The ready view uses the existing preview URL policy and iframe isolation, with compact refresh and open controls.
  Products can constrain initial app URLs with `allowedOrigins`, show service-observed readiness and enforced access metadata, and place their own actions in the compact header.

## 0.114.0

- Workspace status bars wrap context badges and credits inside narrow panes.
  Context removal buttons have accessible names and do not submit enclosing forms.
- Dependencies move to their latest releases.
- `eventsource-parser` 4 is ESM only and supports Node.js 22.12 or later.
  Browser bundles are unaffected.
- tsdown builds the package on TypeScript 7 instead of tsup.
  Export paths are unchanged; internal chunk file names differ.

## 0.113.7

- **Integration tiles show the provider's real name.** The hub catalog sends
  each provider's name as `title` ("GitHub", "Google Sheets"), but the panel
  read only `displayName`, so every tile showed the lowercased id ("github",
  "google sheets"). `IntegrationProvider` now carries `title`; the tile label,
  A–Z sort, search and monogram use `displayName`, then `title`, then the id.

## 0.113.6

- Dashboard backend, billing, network, port, and sandbox controls have visible
  and programmatic names. The backend entry form names its fields, the credit
  form names its amount, and repeated Remove actions identify their targets.
- Port and process actions stay visible in narrow dashboard panes. Each mobile
  row shows its status and actions without hiding Remove or Kill.
- Port and process controls remain usable at 320 px with 200% text. The forms
  wrap, the port field rejects fractional, duplicate, and out-of-range values
  with an associated error, and focus moves to a useful control after Remove
  or Kill. Action results are announced in a persistent status region.
- Port URLs and enabled Expose and Spawn buttons use readable semantic colors
  in light and dark themes.

## 0.113.5

- **One soft focus treatment replaces the hard 2px indigo ring.** A focused
  field keeps its 1px border, shifts it to `--focus-border`, and adds a 3px
  `--focus-halo` ring. A button, rail item or tile shows a 1px focus line
  with the same halo, on keyboard focus only, so a mouse click draws no ring.
  The bundle compiles the new `@tangle-network/ui` primitives, and the
  dashboard, page, workspace, workbench and integration controls this package
  draws itself use the same helpers. Any control that sets no focus style of
  its own gets the same line and halo from the base layer, instead of the
  browser's blue outline. A native text field that sets none gets the 1px
  focus line over its border, without the halo. The quiet session search
  now shows its keyboard focus.
- **Peer floors raised to `@tangle-network/brand ^1.6.0` and
  `@tangle-network/ui ^11.10.0`**, which define the focus tokens and helpers.
- `./utils` re-exports `focusField`, `focusFieldWithin`, `focusFieldInvalid`,
  `focusRing` and `focusRingInset`. `./primitives` re-exports `TextShimmer`.
  `./files` re-exports `CSV_PREVIEW_ROW_LIMIT`, `FilePreviewKind`, `parseCsv`
  and `resolveFilePreviewKind`.
- **The artifact workbench works in narrow panes and from the keyboard.**
  `CodeView` switches between Files and Code below 560 px, leaving code readable.
  Pill tabs and artifact tabs support arrow, Home and End keys and name their panels.
  The terminal Close button has its own keyboard focus stop.
- **Preview addresses commit on Enter.** Typing no longer navigates the iframe.
  Invalid or unsupported addresses show an error, and a slow frame keeps its loading state.
- **Provisioning controls have names and state.** Sliders, advanced fields and the disclosure expose labels and state to assistive technology.
  Integration sorting uses pressed buttons instead of content tabs.
- **Secrets actions fit narrow screens.** The team hint and page actions wrap, and each mobile row shows its date and Delete action.
- **The collapsed rail renders `railHeaderContent` when no `logo` is given**
  (#280), and a `logo` that is a fragment around nothing counts as no logo
  (#282).

## 0.113.4

- **The `PortsList` Expose button is visible.** It uses the solid primary
  fill like other primary actions, and keeps a 55% fill while disabled
  (#281).

## 0.113.3

- **`WorkspaceLayout` keeps the center column at `minCenterWidth` (default
  400px) on desktop.** The stored pane widths used to render as-is, so a
  1024px window with a 280px rail and a 480px artifact pane left the
  transcript and composer 230px wide. The right pane now yields down to its
  minimum first, then the left; only the rendered widths change, and the
  stored widths return when the window has room.

## 0.113.2

- **`SandboxWorkbench` renders `emptyArtifactState` before the first artifact
  exists.** The artifact region used to mount only once the artifact list was
  non-empty, so an empty-state element such as a directory pane never showed.
  With the element given, the region renders on the right from the start;
  without it, the region stays hidden as before.
- **`ChangedFile.loadError`.** A consumer that could not resolve a file's two
  sides (a binary file, a failed read) sets the message on the file, and
  `ChangesPane` shows it under the file's header in place of "Loading diff…".

## 0.113.1

- **`DiffView` renders under React StrictMode.** The renderer is now driven
  from an effect on a host element the component creates for every mount,
  through `@pierre/diffs`' core `FileDiff`, instead of the library's React
  wrapper. The wrapper hydrates the element React hands it and treats an
  existing shadow `<pre>` as prerendered content; StrictMode attaches,
  detaches, and re-attaches that element on mount, so the second hydrate
  found the first mount's `<pre>` and rendered nothing. Every diff surface
  (`SandboxArtifactPane`'s Diff tab, `ChangesPane`) was blank in any
  StrictMode app in development. Same output, same options, no API change.

## 0.113.0

- **`SessionSidebar` gets a `quiet` variant for the rail.** One header row —
  a text "new" button with the Plus glyph and an optional collapse button
  (`onCollapse`, "Hide chats") — in place of the icon-in-a-box header and the
  running-count chip. Rows are `rounded-lg`; the selected row is a
  `bg-surface-container-high` fill with no border or accent bar, hover is
  `bg-surface-container`, and only non-neutral badges render. Search stays on
  by default but draws as a borderless field.
- **Rows carry a harness mark and a meta line.** `SessionSidebarItem.icon`
  renders in a 16×20 slot before the title, and the status dot becomes a 6px
  badge on the icon's corner. `SessionSidebarItem.meta` is the muted 12px line
  under the title; with `showUpdatedAt` a row that has no `meta` shows
  `updatedAt` as a compact relative age (`formatRelativeAge`, exported from
  `/workspace`: `now`, `5m`, `3h`, `2d`, `3w`, `4mo`, `1y`).
- **`groupBy="status"` partitions the list** into "Needs input", "Failed",
  "Working", and "Done", in that order, with labels only while more than one
  group has items. Status comes from the active-sessions store record when one
  exists, else `item.status`; the sort inside a group is unchanged.
- **`fill` lets a layout own the sidebar's size.** No inline width,
  `h-full w-full`; ignored while `resizable`.
- **`WorkspaceLayout` panes can be controlled.** `leftOpen` /
  `onLeftOpenChange` and `rightOpen` / `onRightOpenChange`; omit them and the
  uncontrolled path, persistence included, is unchanged. `keyboardShortcuts`
  (off by default) binds ⌘B / Ctrl+B to the left pane and ⌘E / Ctrl+E to the
  right, and ignores the chord while an input, textarea, select, or
  contentEditable has focus, or with Alt or Shift held. `leftCollapsedControl`
  replaces the default "Open left panel" button at the top-left of the center
  pane while the left pane is closed. `leftContentClassName` /
  `rightContentClassName` reach the pane content wrappers, and
  `centerHeaderVisibility="auto"` drops the center header row while it holds
  nothing — no `centerHeader`, no closed pane to reopen.
- **`SandboxWorkbench` takes the rail, the composer, and a quiet center.**
  `rail` is the first left section, ahead of the directory pane, and fills the
  pane with no region header or gutter when it is alone. `composer` renders
  under the transcript on the panel background inside
  `mx-auto w-full max-w-3xl px-3 pb-3`, the transcript's own column;
  `session.composerControls` still renders, above it. `centerHeader={null}`
  removes the branded "Tangle Sandbox" card and the framed
  "Execution timeline" pane, so the transcript renders directly on
  `bg-surface` and the shell's center header row shows only while a pane is
  closed; a node replaces the card. `layout` forwards the new
  `WorkspaceLayout` props.
- **Artifacts can pin and pick their tab icon.** `icon` (a lucide icon) on
  any artifact, and `pinned` so its tab sorts first and has no close button —
  a "Changes" tab with `GitCompare`, for example.
- Stories: `Workspace/SessionSidebar` "Quiet" and "Quiet, grouped by status";
  `Workspace/SandboxWorkbench` "Default" and "Three-pane quiet".

## 0.112.0

### The workbench gains a Changes pane

- **`ChangesPane` is the working tree as a review surface.** One row per
  changed file with the sidecar's numstat counts and a `GitStatusBadge`; the
  selected file's word-level diff beneath, drawn through `PanelHeader` +
  `DiffView`; a commit box and a push control in the footer. Data in,
  callbacks out — the pane never fetches. A host feeds it `GET /git/status`
  and `GET /git/diff`, resolves `baseline` / `current` for the file it is told
  was selected, and wires `onCommit` / `onPush` to `/git/add` + `/git/commit`
  and `/git/push`. A rejected promise is shown inline under the buttons; a
  resolved commit clears the message.
- **The list is capped at 40% of the pane and scrolls**, so the diff keeps
  its room however many files changed. Which side of a diff counts as
  "resolved" follows the status: an added or untracked file diffs against the
  empty string once `current` is present, a deleted file once `baseline` is;
  a modification waits for both, so a half-resolved file is never drawn as a
  wholesale rewrite.
- **Selection and focus are one thing in the list**, as in an SCM tree: the
  arrow keys, Home and End report the next path through `onSelectFile`, and
  the selected row is the list's single tab stop. When the host moves the
  selection while the list holds focus, focus follows; a selection made from
  elsewhere leaves focus alone.
- **`DiffView` accepts `showFileHeader`.** The renderer's own sticky header
  (name + counts) stays on by default; the Changes pane turns it off because
  its `PanelHeader` already names the file, so the name is not printed twice.
- **`DiffStatsBadge` is exported** from `/workbench` — the same `+n −m` pair
  `PanelHeader` prints, so a host can put the counts next to its own chrome.
- The dashboard's `GitPanel` stays what it is: a read-only branch + recent-
  commits summary. `ChangesPane` is the surface for reading and committing a
  diff.
### The workspace primitives render the three-pane shell

Chats rail on the left, transcript and composer in the center, artifacts on
the right — `SessionSidebar`, `WorkspaceLayout`, and `SandboxWorkbench`
now carry that design as opt-in props. Every default renders exactly as before.


## 0.111.1

### Agent Interface 2 support

- **The peer range accepts `@tangle-network/agent-interface` 1.x and 2.x.**
  Sandbox UI uses the same harness, reasoning, and interactive-session symbols
  in both generations, so consumers can install the current interface contract
  without a duplicate package or a peer-resolution failure.
- The development build and packed-consumer check run against 2.1.1.
  The release workflow still checks the oldest supported 1.0.0 contract.

## 0.111.0

### The workflow canvas frames itself tighter, and reports its density

- **Fit View reaches the zoom it says it does.** The control was mounted with no
  `fitViewOptions`, so the button fell through to React Flow's own default
  padding — a tenth of the canvas, scaled — and every fit stopped ~9% short of
  the largest whole view. Measured on a 15-node pipeline in an 854×480 panel,
  compact went 0.71 → 0.74 and expanded 0.56 → 0.59. The deliberate part of that
  mounting is kept: the button still runs against the canvas `minZoom` rather
  than `FIT_VIEW`'s floor, because asking for a fit outright is the one moment a
  reader has said the whole graph matters more than the size of it.
- **The fit gutter is a fixed inset, not a fraction.** `FIT_VIEW.padding` was
  `0.16` — a scale factor, so the margin a fit refused to use GREW with the
  panel, and the bigger the canvas the more of it went unused. It is now `12px`:
  the two overlays sit in opposite corners and are translucent chrome the canvas
  is expected to run under, so reserving a band wide enough to clear them on all
  four sides would cost more zoom than the scale factor did on the short axis,
  where a wide pipeline is already tightest.
- **`onCompactChange` reports the density toggle.** `defaultCompact` seeds the
  graph; nothing reported back out of it, so a host could choose an opening
  density but never learn the reader wanted the other one — every navigation put
  them back and the toggle had to be found again. Fired from the gesture, not
  from the state, so a host that persists it is never handed its own seed as
  though it were a choice — and the gesture carries its own density, so two
  presses that land in one batch are two densities rather than one reported
  twice.

## 0.110.0

### The workflow canvas gains its authoring gestures

- **Add a step ON an edge.** `onEdgeInsert` draws a "+" at each editable edge's
  midpoint and reports the pair it sits between. The layout reserves the
  corridor for it (`reserveEdgeInsert`), because a compact graph pitches its
  layers at 20px — the whole button — so drawing one without the lane puts it
  on top of the cards either side. Offered on exactly the edges `onEdgeDelete`
  and `onEdgeClick` are: a fan-out or trigger edge is a row no definition has.
- **Add a step by dropping a connection on empty canvas.** `onNodeInsert`
  reports the node the drag left and which handle it left from — `"after"` for
  the outbound one, `"before"` for the inbound one, which is how a step is added
  at the very start. React Flow ends every connection drag through the same
  callback, so a drop that landed on a node is never reported as an add.
- **The trigger gains add and remove.** `onTriggerAdd` draws a control in the
  canvas chrome rather than on a node, because the workflow that most needs it
  has no trigger node to hang one on. `onTriggerDelete` draws a "×" on each
  trigger card and reports its node id; read the `on:` position back with
  `triggerNodeIndex`. A trigger is the one node with a delete gesture — every
  other node is a `do` entry, whose removal is a list edit.
- **Authoring problems anchor to the node or edge that carries them.** The new
  `problems` prop takes `WfProblem[]`, each anchored to a node id or an edge's
  endpoints, with a severity and a message written for a reader. A node tints
  its border and wears a mark carrying every message; an edge recolours and
  states its problem on a chip. It is a channel separate from `nodeState` on
  purpose: run state is what a node DID, and folding the two together would
  render an unsaved compile error as a failed run.
- `onEdgeConnect` remains the ONE prop that turns the canvas into an editor.
  Every new callback refines that editor and is inert without it.
- The problem chip and the insert control opt back into pointer events, and the
  label cluster is lifted over the nodes. React Flow's label layer is
  `pointer-events: none` and is painted UNDER the node layer, so an edge that
  spans more than one layer had its control both buried and inert. The guard and
  cycle chips deliberately stay pointer-transparent: raised over a card, one that
  took pointer events would swallow clicks meant for the node beneath it.
- A drop is only an add when the pointer was released on the empty canvas, which
  is identified POSITIVELY — the element under the pointer has to be React Flow's
  own pane. React Flow ends a connection drag on a document-level pointer-up, so
  letting go anywhere reaches the callback, and `toNode` is resolved from a
  handle within the connection radius rather than from the node under the
  pointer: releasing in the middle of a card reported no target and added a step.
  So did releasing on an edge, on the zoom controls, on the panel, or off the
  graph entirely. Identifying the pane cannot miss a layer the way a list of
  things to exclude can, and it fails closed. The pane also has to be THIS
  graph's: React Flow completes a connection from a document-level pointer-up, so
  a drag begun in one canvas is still live over every other one on the page, and
  a release over a neighbour would otherwise add a step to the draft the drag
  started in.
- A cluster that takes the pointer is nudged clear of any card its edge's
  midpoint lands on — the insert control, and a problem chip, both of which take
  the pointer for their tooltips. The reserved corridor only widens the gap
  between ADJACENT layers, so an edge spanning more than one had its control
  sitting on, and swallowing clicks for, an unrelated node. The test is sized to
  the control's own footprint, not to its centre point, and how far it may move
  is counted in CARDS rather than pixels — a 292-unit node costs over 160 to
  clear in "TB" against about 50 in "LR", so any fixed distance either fails to
  clear one standard card or means nothing. A guard or cycle chip lets clicks
  through and stays where it is. Where there is nowhere to move to — a dense
  fan-out stacked either side of the edge — the cluster keeps its place and gives
  up its pointer events instead, because furniture that has to sit on a card must
  not also be what that card's clicks land on.
- Every problem message reaches the accessibility tree, not only a `title`
  tooltip. A mark carrying more than one problem showed "N problems" as its whole
  accessible name, so a screen-reader user could hear that a step was broken and
  never hear why. Each message names its OWN severity ("Error: …", "Warning: …"),
  because the mark shows one aggregate severity as a colour and a glyph and a
  reader receives neither — so an anchor holding an error and a warning together
  said nothing about which one blocks the compile. The mark on the canvas stays a
  LOCATOR: it says which step or dependency is at fault, and the host's own
  problem list is where the full text is read and acted on.

## 0.109.0

### The `./editor` tiptap packages become optional peers

- **`@tiptap/core`, `@tiptap/react` and `@tiptap/starter-kit` leave
  `dependencies`.** They move to `peerDependencies` with
  `peerDependenciesMeta.optional`, beside `@hocuspocus/provider`, `yjs` and
  the two collaboration extensions. A consumer that renders no editor now
  installs none of them.
- They were runtime dependencies to make `@tangle-network/ui/editor` resolve.
  That entry declares tiptap as optional peers, and reached them through
  static imports. A bundler resolves an uninstalled optional peer to a stub
  that exports only a default, so the named imports failed the build of every
  consumer without tiptap. Carrying the packages here hid that failure by
  installing them for everybody.
- `@tangle-network/ui` 11.6.0 reaches every editor peer through a dynamic
  `import()`, so the workaround is no longer needed. The peer range moves to
  `^11.6.0`, which this release requires.
- **A consumer that renders an editor must install the peers itself.**
  `DocumentEditorPane` in preview mode needs none. Its local mode needs
  `@tiptap/react` and `@tiptap/starter-kit`. `EditorProvider` and the
  collaboration hooks need `@hocuspocus/provider` and `yjs`. The collaborative
  `TiptapEditor` needs all of those, plus both collaboration extensions. The
  `@tangle-network/ui` README holds the table this list follows. A missing
  peer now throws while React renders, so wrap the editors in an error
  boundary.
- **`pnpm test:package` proves the omission rather than assuming it.** The
  smoke installed every optional peer, so no run exercised the direction the
  optional flag promises. `PACKAGE_OMIT_OPTIONAL_PEERS` names the peers to
  leave uninstalled. The script rejects a name the packed manifest does not
  declare optional, fails when npm installs an omitted peer through another
  dependency, and reads the emitted chunks to name the peers the bundle
  stubbed. An installed peer that stubbed is a resolution failure, and an omit
  run that stubbed nothing means the build never reached the peers.
  `test:package` now runs a second consumer build without the seven editor
  peers.

## 0.108.0

### A session reports a Hub credential it could not present

- `useSessionStream` exposes `degradation`. A sandbox whose Hub credential is
  rejected starts its session with an EMPTY toolbelt rather than failing, so
  without this the state is indistinguishable from a tenant who connected no
  integrations at all.
- It is reported separately from `error`, not through it. The session runs and
  answers normally; routing it through `error` would clear the notice on the
  next successful turn while the tools stayed gone.
- The notice is session state, seeded from session status, not a one-shot
  broadcast. The sidecar's event bus never replays, so a reload — or attaching a
  beat after spawn — would otherwise leave a session with an empty toolbelt and
  no explanation.
- A degradation belongs to the session named in the payload, not the stream it
  arrived on. The sidecar classes `hub.*` as a system event and delivers it to
  every session-filtered stream on the container, so a frame that names no
  session is ignored rather than attributed to whoever received it.
- Degradations are keyed by session, so two degraded sessions coexist and each
  keeps its own notice.
- A recovered credential retires the notice. `hub.connections.restored` clears
  the named session, and a session status that names no degradation clears it
  on the next attach.
- `degradation.requestShape` replaces `connectionCount`. There is no count of
  lost integrations: the sidecar reaches this state only for an attach-all
  request, and enumerating the tenant's connections is the call that failed
  authentication, so any number would be fabricated.
- Both halves of the state are read by one rule. A payload with no `message` is
  rejected on the live path and the durable one alike. The frame handler used
  to invent a message the status parser refused, so a reload, or a switch away
  and back, deleted a notice the frame had just raised.
- A degradation field that is present but unreadable is not read as health. It
  is no evidence either way, so it leaves a live notice standing.
- The durable copy is re-read on every attach, not once on mount. The bus never
  replays, so a credential rejected while the stream was down reaches the
  client through session status or not at all. The transcript already heals
  across an outage; the notice did not.
- Only the newest status read for a session can apply. Reading on every attach
  means two reads can be in flight at once, and the frame counter cannot order
  them because only frames write it, so without this the last response to
  arrive won whatever its snapshot's age. A slow healthy read landing after a
  degraded one deleted the notice with nothing left to correct it.
- A turn ending re-reads status, but only on a stream that carries an execution
  cursor. The sidecar sends no `hub.*` frame at all on such a stream, so the
  attach read is the only delivery path there and it happens once. An ordinary
  stream is left alone: it gets the frames live, and re-reading would put the
  notice back on the "cleared by the next successful turn" footing that keeping
  it out of `error` exists to avoid.
- `SessionDegradation` is exported from the package root. It is the type a
  caller has to name to hold the value or thread it through a prop.

- `StatusBanner` gains a `warning` type, for a surface that still works with
  less than was asked for. It uses the brand's `--surface-warning-*` triple:
  `warning` is not registered in this package's `@theme`, so `bg-warning` and
  friends emit no rule at all.
- `StatusBanner` carries a live region: assertive for `error`, polite for the
  rest, covering the existing variants as well as the new one. The region wraps
  the text only. Both roles are implicitly atomic, so a Dismiss button inside
  one is read out as part of the message with its button semantics stripped,
  and focus never moves to a live region.
- Worth knowing before relying on it: a caller mounts this component when the
  state changes, so the region enters the accessibility tree in the same
  mutation as its text. That is the case `alert` gets special handling for and
  `status` does not, so the polite variants are not guaranteed to be spoken.
  Announcing them reliably needs a region that is already mounted and empty,
  which is a change to what a caller renders.

Requires a sidecar that stamps `hub.connections.degraded` with `sessionId` and
serves `hubConnectionsDegraded` from session status
([agent-dev-container#6045](https://github.com/tangle-network/agent-dev-container/pull/6045)).
Against an older sidecar the hook reports no degradation rather than a guessed
one.

#### Correction to an earlier draft

While this entry was being written it claimed that "switching back to a degraded
session restores its notice" followed from a single stamped slot. It did not:
one slot holds one session, so a second session degrading erased the first
permanently while its toolbelt was still empty. Keying by session is what makes
the claim true. The draft carrying that claim was never released, and no version
below is the one it was drafted as.

## 0.107.0

### Breaking — `AgentComposer` is removed, one release after its deprecation (#263)

- `AgentComposer` is gone, along with its whole mention and attachment
  stack: the component and its types (`AgentComposerProps`,
  `AgentComposerMention`, `MentionItem`, `ComposerFile`,
  `ComposerContextItem`), the mention modules behind it (`mention-editor`,
  `mention-list`, `mention-serialize`), `MENTION_PILL_CLASS`, and the
  attachment helpers (`isAcceptedType`, `validateComposerFiles`,
  `ComposerFileRejection`, `ComposerFileValidationConfig`). sandbox-ui now
  ships no composer.
- Use `ChatComposer` from `@tangle-network/agent-app/web-react` (≥0.46),
  which is a strict superset. The move is four prop renames — `onChange` →
  `onValueChange`, `onSubmit()` → `onSend(message)`, `busy` → `isStreaming`,
  `attachments` → `pendingFiles` — and every other prop carries across
  unchanged. Add `sendVariant="icon"` and `focusShortcut={false}` for this
  component's exact chrome. The replacements for the helpers are
  `ComposerMentionProp` (the `mention` contract), the same-named
  `MentionItem`, `ComposerFile`, `ComposerContextItem`,
  `ComposerFileRejection` and `MENTION_PILL_CLASS`, and
  `isAcceptedFileType` / `filterAcceptedFiles` for accept checks — size and
  count limits live in the staging queue (`useComposerAttachments`) there.

  ```tsx
  // Before — sandbox-ui's composer:
  import { AgentComposer } from "@tangle-network/sandbox-ui/chat";
  <AgentComposer value={v} onChange={setV} onSubmit={send} busy={busy} attachments={files} controls={<Controls />} />

  // After — agent-app's, with the four renames and this component's chrome:
  import { ChatComposer } from "@tangle-network/agent-app/web-react";
  <ChatComposer value={v} onValueChange={setV} onSend={send} isStreaming={busy} pendingFiles={files} controls={<Controls />} sendVariant="icon" focusShortcut={false} />
  ```

- **`@tiptap/extension-mention` and `@tiptap/suggestion` leave
  `dependencies`.** They backed the mention editor and nothing else, so
  every consumer stops installing them. `@tiptap/core`, `@tiptap/react`,
  and `@tiptap/starter-kit` stay: the `./editor` entry re-exports
  `TiptapEditor` and `DocumentEditorPane` from `@tangle-network/ui/editor`,
  which needs them at runtime. The collaborative-editor tiptap entries in
  `peerDependencies` are a separate contract and are unchanged.
- Nothing else on `./chat` moves. `ReasoningLevelPicker` and its types,
  `AgentProfilePicker` and its types, `ArtifactAgentDock`, the timeline and
  message components, and the harness↔model policy re-exports are all
  unaffected.

## 0.106.0

### `AgentComposer` is deprecated again — this time against a true superset

- `AgentComposer` and its composer-only helpers carry `@deprecated` tags
  once more, on the same 11 exports 0.105.0 withdrew them from. 0.105.0's
  reason no longer holds: since agent-app 0.46, `ChatComposer` in
  `@tangle-network/agent-app/web-react` is a strict superset — it absorbed
  `mention` (as `ComposerMentionProp`), `contextItems`, the full attachment
  lifecycle (`pendingFiles` with `previewUrl` thumbnails, `onRejectFiles`,
  `onRetryFile`, clipboard paste), `autoFocus`, `canSubmitAttachmentsOnly`,
  `canSubmitWhileBusy`, `trailing`, `maxHeight`, and `minRows`.
- Migration is four prop renames — `onChange` → `onValueChange`,
  `onSubmit()` → `onSend(message)`, `busy` → `isStreaming`, `attachments` →
  `pendingFiles` — and every other prop carries across unchanged. The last
  consumers moved in agent-app#462 and gtm-agent#941, so `AgentComposer` now
  renders nowhere outside this package's own Storybook story.
- The deprecated exports on `./chat` are `AgentComposer`,
  `AgentComposerProps`, `AgentComposerMention`, `MentionItem`,
  `ComposerFile`, `ComposerContextItem`, `ComposerFileValidationConfig`,
  `ComposerFileRejection`, `isAcceptedType`, `validateComposerFiles`, and
  `MENTION_PILL_CLASS`. Each tag names its agent-app replacement. Removal
  lands at the next breaking release; no runtime behaviour changes in this
  release.

## 0.105.3

### Connectable handles are draggable

- A connectable handle stacks above the node card. The card painted over
  the handle, so a connection drag could not start in a real browser.
- Read-only anchors keep their stacking. They are invisible and must not
  intercept node clicks.

## 0.105.2

### Exact terminal control rotation

- An exact terminal reconnects when its incarnation or control claim changes.
- Late frames from a replaced socket cannot alter the replacement connection or output.
- Queued input waits for the replacement server to accept the new control claim.

## 0.105.1

### Terminal readiness protocol

- The terminal reports a connection only after the server accepts its initialization and sends `ready`.
- Input remains queued until that acknowledgement arrives.
- Recording control frames no longer enter terminal output.
- Unknown control frames close the connection instead of rendering untrusted protocol data.

## 0.105.0

### The `AgentComposer` deprecation is withdrawn

- `AgentComposer` and its composer-only helpers no longer carry an
  `@deprecated` tag, and nothing is scheduled for removal. 0.103.0 deprecated
  them on the grounds that `ChatComposer` in
  `@tangle-network/agent-app/web-react` was the canonical composer. That was
  wrong: the two composers cover different jobs and neither is a superset of
  the other, so the removal it announced could not be delivered without
  dropping features that consumers depend on.
- `AgentComposer` owns `@`-mentions (`mention`, and the rich-text input behind
  it), `contextItems`, and the full attachment lifecycle — `attachments` with
  `onRejectFiles` and `onRetryFile` — plus `autoFocus`,
  `canSubmitAttachmentsOnly`, `trailing`, `maxHeight`, and `minRows`.
  `ChatComposer` has no equivalent for any of them.
- `ChatComposer` owns send-failure recovery (`onSendFailed`,
  `sendFailureMessage`), one-shot prefill (`seed`), `controlsPlacement`,
  `floating`, `sendVariant`, parts-aware sends (`onSendParts`), and an
  uncontrolled mode (`initialValue`). `AgentComposer` has no equivalent for
  any of them.
- Pick by feature. A surface that needs mentions, context items, or attachment
  reject/retry takes `AgentComposer`; a plain send box takes `ChatComposer`.
  Moving between them stays a port rather than a rename, because the control
  models differ: `AgentComposer` requires `value` and `onChange` and calls
  `onSubmit` with no arguments, while `ChatComposer` can own its draft and
  hands the message to a refusable `onSend`.
- The exports this affects on `./chat` are `AgentComposer`,
  `AgentComposerProps`, `AgentComposerMention`, `MentionItem`, `ComposerFile`,
  `ComposerContextItem`, `ComposerFileValidationConfig`,
  `ComposerFileRejection`, `isAcceptedType`, `validateComposerFiles`, and
  `MENTION_PILL_CLASS`. No runtime behaviour changes in this release.

## 0.104.1

### Terminal attach identity

- Terminal clients now send the exact session incarnation and control proof with each WebSocket attach.
- The terminal rejects missing identity before it opens a connection.
- Control proofs remain in the WebSocket message body and never enter a URL.

## 0.104.0

### Peer range — declare agent-interface as a caret range

- The `@tangle-network/agent-interface` peer moves from `>=0.36.0 <0.54.0` to
  `^1.0.0`.
- Interface 1.0.0 publishes the surface of 0.56.0 unchanged and states a
  compatibility promise: a minor is additive, a patch is a fix, and only a
  major removes or narrows. A caret range reads that promise, so a later
  additive minor needs no release here.
- This is a minor bump, not a patch, because the range narrows: an app still
  holding an interface below 1.0.0 stays on 0.103.1.
- The packed smoke guard asserts the declared range and the resolved version
  apart, and the release-age exclusion names the scope instead of literal
  versions that go stale on every release.

## 0.103.1

### Peer range — accept agent-interface up to 0.53

- The `@tangle-network/agent-interface` peer range widens from
  `>=0.36.0 <0.48.0` to `>=0.36.0 <0.54.0`.
- The package consumes one interface symbol, the `ReasoningEffort` type,
  and its declaration is identical in 0.47.0 and 0.53.0.
- agent-knowledge 8.x requires interface `>=0.53.0`, so the old cap made
  no published set installable for an app that carries sandbox-ui and
  agent-knowledge together.

## 0.103.0

### Breaking — `HeadingRole` is removed

- The `HeadingRole` type alias is gone. It carried an `@deprecated` tag
  naming `HeadingVariant` as its replacement, and aliased that type with
  no difference in meaning.
- Replace `HeadingRole` with `HeadingVariant`. The union members are
  unchanged: `display`, `hero`, `page`, `section`, `subsection`,
  `eyebrow`.

### Deprecated — the `AgentComposer` API is frozen

- `AgentComposer` and its composer-only helpers carry an `@deprecated` tag.
  Use `ChatComposer` from `@tangle-network/agent-app/web-react`, which is the
  canonical composer. It adds send-failure recovery, seeds, control
  placement, floating elevation, and the circular icon send through
  `sendVariant="icon"`.
- Plan the move as a port, not a rename. 14 of the 28 props on
  `AgentComposerProps` have no same-named counterpart on `ChatComposerProps`,
  among them `contextItems`, `mention`, `trailing`, `maxHeight`, `minRows`,
  and `autoFocus`. The control model also differs. `AgentComposer` requires
  `value` and `onChange`, and calls `onSubmit` with no arguments.
  `ChatComposer` can own its draft, and gives the message to `onSend`, which
  can refuse a send.
- The frozen exports on `./chat` are `AgentComposer`, `AgentComposerProps`,
  `AgentComposerMention`, `MentionItem`, `ComposerFile`, `ComposerContextItem`,
  `ComposerFileValidationConfig`, `ComposerFileRejection`, `isAcceptedType`,
  `validateComposerFiles`, and `MENTION_PILL_CLASS`.
- Every one of them still works in this release. The next breaking release
  removes them.

### Internal — one source file is renamed

- `src/pages/pricing-page.tsx` becomes `src/pages/standalone-pricing-page.tsx`,
  so its name matches the `StandalonePricingPage` it exports and stops
  colliding with `src/dashboard/pricing-page.tsx`, a different component.
- No published path changes. The exports map declares no pattern entries,
  so `@tangle-network/sandbox-ui/pages/pricing-page` was never resolvable,
  and `files` ships `dist` only, so `src` never reached consumers. The
  `./pages` entry point still exports `StandalonePricingPage` and
  `StandalonePricingPageProps` under those names.
- The package smoke test now rejects a pattern subpath in the packed
  exports map. Each subpath must name one file, so that a source file
  rename stays internal and cannot break a deep import.

## 0.102.0

### Exports

- **The root, `./primitives`, and `./run` entry points re-export more
  `@tangle-network/ui` names.** (#248)

### Dependencies

- **The `@tangle-network/ui` peer floor moves to `^11.5.0`.**
  Install `@tangle-network/ui` 11.5.0 or later. (#248)

## 0.101.2

### Dependencies

- **The Radix stack resolves to one copy of each package.**
  A test guards the single-copy result. (#247)

## 0.101.1

### Exports

- **The entry points re-export the `@tangle-network/ui` names that the
  local shims had dropped.** A parity test guards the surface. (#246)

## 0.101.0

### Added

- **The chat composer shows context chips.** (#244)

### Dependencies

- **The token bundle builds against `@tangle-network/brand` 1.5.** (#243)

## 0.100.1

### Dependencies

- **Sandbox UI accepts Agent Interface 0.47.**
  The peer range upper bound moves to `<0.48.0`.
  This package reads four symbols from that peer — `ReasoningEffort`, `HarnessType`, `harnessTypeSchema` and `reasoningLadder` — and re-exports two more (`modelProvider`, `snapHarnessToModel`).
  0.47.0 changes none of them: it adds `agentProfileJsonSchema` and rewrites doc comments on `AgentProfile.harness`.
  The floor stays at 0.36.0 because no 0.47 surface is used.
  The development build and the packed-consumer check now run against 0.47.0, while the separate lower-bound check continues to prove 0.36.0.

  This unblocks a peer-consistent install for any consumer that pairs this package with `agent-runtime` or `agent-knowledge`, which both require `>=0.47.0 <0.48.0`.

## 0.99.2

### Added

- **`ProviderIcon` + `providerLogoCandidates` are exported from the `integrations` entry.** The integrations panel's brand-mark renderer (iconUrl → svgl → CDN → simple-icons → deterministic theme-safe monogram) was built and tested but never exported, so consumers' integration rows fell back to model-provider logos or blank tiles. No behavior change to existing exports.

## 0.99.1

### Dependencies

- **Sandbox UI accepts Agent Interface 0.46.**
  The development build and packed-consumer check now run against 0.46.1, while the separate lower-bound check continues to prove 0.36.0.

## 0.99.0

### Theming

- **`--text-dim` now clears WCAG AA against the surface ladder this package actually ships.** `@tangle-network/ui` 11.2.4 moved the Input/Textarea hint, the StatCard subtitle and the TerminalLine timestamp off alpha-faded foregrounds (`text-muted-foreground/70`, `opacity-70`, `opacity-50`) and onto a solid `text-[var(--text-dim)]`. That change is right — a translucent foreground renders as its colour composited over whatever plane sits behind it, so one class measured a different ratio on a card than on the canvas. But the token's *value* was tuned against brand 1.3.0's newer, lighter ladder, and this package resolves brand 1.1.0's darker one, so the correct class landed the wrong colour. Measured in Chromium against the built stylesheet, dark `#6b6b73` read 3.73:1 on the canvas, 3.31:1 on a card and 2.65:1 on the L4 overlay; light `#8e8e98` read 2.79:1 on the canvas. The dark input hint had been 4.63:1 under the old alpha class, so this was a regression below AA in every product on the precompiled theme. The token is corrected for the ladder shipped here — dark `#6b6b73` → `#92929a`, light `#8e8e98` → `#6b6b75` — which clears 4.5:1 on all eleven planes this package paints content on, in both themes, with the worst position at 4.52:1 (dark L4) and 4.54:1 (light canvas). Brand's named themes are untouched: each declares its own ladder and `--text-dim` as a matched pair, so the override is guarded with `:not([data-theme])`.

- **The precompiled bundle now emits the brand text ramp unconditionally.** `dist/globals.css` emitted *no* rule for `text-[var(--text-dim)]`. The `@source` glob scans the `@tangle-network/ui` installed **here at build time**, and a consumer resolves its own — the peer range permits a newer one — so every utility that newer version introduced is missing from the bundle. `@tangle-network/ui` 11.2.4 introduced exactly that: apps running their own Tailwind/UnoCSS scan over `@tangle-network/ui` were fine, while apps on the precompiled bundle (physim, blueprint-agent) rendered hints, subtitles and timestamps at inherited body colour — 15–17:1, identical to body copy. Not a contrast failure; the tier is simply gone, which no contrast check can see. A scan cannot fix this by construction, so the four text tiers (`--text-primary`, `--text-secondary`, `--text-muted`, `--text-dim`) are now declared with `@source inline(...)` and asserted from the built bytes. The fix holds for **any** `@tangle-network/ui` in the peer range, not just the one this package happens to resolve.

- **The `@source` globs are now the whole of what the bundle compiles from (`@import "tailwindcss" source(none)`).** Tailwind's automatic content detection walks the project root for anything not gitignored, so the bundle also absorbed class-shaped strings from `scripts/`, `docs/`, `.storybook/` and `CHANGELOG.md`. That was dead weight, and it made the new text-ramp check unfalsifiable: the check lists the utilities it verifies as literal strings, detection scanned that file, and the utilities were emitted *by* the check — every assertion passed while measuring nothing. Turning detection off drops 12 rules, all verified unused by any shipped source (`.text-[var(--x)]` and friends from test fixtures, `.accent-foreground` matched out of `text-accent-foreground`, `.pb-12`/`.pt-14` from prose); no rule used by a shipped component is lost.

- **The build's forwarded-utility check derives its requirement instead of hard-coding it.** It previously compared the built CSS against a hand-maintained list of six marker strings; nobody added the new token utilities to that list, which is why this shipped. It now reads the same `src/` tree the `@source` globs scan and requires every `*-[var(--token)]` utility found there, naming the utility *and its source file* when one is missing. It also fails, rather than passing quietly, when that source cannot be read at all, and when the bundle was compiled against a `@tangle-network/ui` older than the peer floor this package declares.

### Tooling

- `scripts/text-dim-contrast.mjs` measures `--text-dim` against every plane in both themes in real Chromium, resolving each surface through its real `bg-*` utility and rasterising the result so `color-mix()` and alpha compositing are answered by the renderer rather than by arithmetic. `scripts/text-dim-contrast.test.mjs` re-derives the same numbers from the token files with no browser and runs on every commit; the browser script asserts the two agree.

## 0.98.0

### Chat / Dashboard

- **Breaking — the legacy model pickers are removed, one release after their deprecation (#234).** `dashboard/ModelPicker` is gone along with its types (`ModelPickerProps`, `ModelPickerVariant`) and picker helpers (`modelDedupKey`, `dedupeModels`, `DEFAULT_FEATURED_MODEL_IDS`, `formatPricing`, `formatContext`, `isTextChatModel`), and so is `chat/AgentSessionControls` with its types (`AgentSessionControlsProps`, `AgentSessionHarnessControl`, `AgentSessionModelControl`, `AgentSessionProfileControl`, `AgentSessionReasoningControl`): the canonical model/effort/harness pickers are `ModelPicker`, `EffortPicker`, and `AgentSessionControls` from `@tangle-network/agent-app/web-react`. The chat entry keeps re-exporting the canonical harness↔model policy (`modelProvider`, `snapHarnessToModel`) straight from `@tangle-network/agent-interface`; the UI-only adapters over it (`isModelCompatibleWithHarness`, `snapModelToHarness`) went with the pickers. `ModelInfo`, `canonicalModelId`, and the model brand marks (`ModelBrandStack`, `modelBrandFor`) are unaffected and still come from `dashboard`.
- **Breaking — `AgentComposer` no longer renders a default control strip.** The `harness`, `profile`, `model`, `reasoning`, and `context` props are removed and `controls` is now required, so the pickers a composer shows are an explicit decision made by the app:

  ```tsx
  // Before — the composer rendered the legacy strip from control objects:
  <AgentComposer value={v} onChange={setV} onSubmit={send} model={model} reasoning={reasoning} />

  // After — pass the canonical strip (or your own composition) explicitly:
  import { AgentSessionControls } from "@tangle-network/agent-app/web-react";
  <AgentComposer value={v} onChange={setV} onSubmit={send} controls={<AgentSessionControls ... />} />
  ```

  Pass `controls={null}` for a bare composer with no pickers.

## 0.97.0

### Chat

- **The profile picker and informative-lock popovers portal out of the composer strip (#233).** Both rendered their panels as inline absolute elements; standalone in a composer control strip — the profile pill's new home — that strip is an `overflow-auto` scroll container, so the panel was clipped to the strip's row and lost hit-testing to overlapping siblings: visually missing and unclickable. `AnchoredPopover` now portals the panel to `document.body` with viewport-fixed coordinates tracked from the trigger on scroll/resize, outside-click handling covers portaled nodes via `useClickOutside` extras, the informative-lock hover timers re-arm from the portaled panel, and pointer events are re-enabled inline because an open Radix layer disables them on `document.body`.

## 0.96.0

### Workflows

- **A trigger node says WHICH of a provider's things it fires on, not only what event wakes it.** A `provider_event` trigger carried its sub-actions and its `repo` into the node's description, so a trigger scoped to two repositories drew identically to one that fires on every repository in the org — the narrowing was invisible on the one node whose whole job is to say what starts a run. The node now reads a `scope` alongside `repo` and states it: `repository: all but acme/noisy` for a denylist, `channel: C123, C456` when few enough entries to be worth naming, `repository: 3 selected` past that, and `repository: none` for an allowlist that names nothing — which fires on nothing, where drawing blank would have read as the exact opposite.
- **The same scope renders the same string for every reader.** `Object.entries` follows insertion order, so a two-dimension scope described itself differently depending on the order its YAML happened to be typed in; dimensions are now ordered by key. That order is a code-unit comparison rather than `localeCompare`, because a dimension id is a machine identifier and locale-aware collation would have made the label depend on the viewer's runtime locale.

Additive: a trigger with no `scope` is described exactly as before, and no other node changes. A malformed `scope` — a primitive, an array, a null — degrades to no scope rather than throwing, so a half-typed definition still draws.

### Also in this release

Two changes reached `main` without a version bump of their own, so they publish here for the first time: the chat-capable model catalog and primary model pill (#227) and the curated-picker duplication fix (#228). Neither is described above because neither carried a changelog entry; see their pull requests.

## 0.95.1

### Dashboard

- **Backend status no longer invents a restart action.** `BackendConfig` now renders Restart only when the host supplies a real `onRestart` operation, so command-based providers can show status and MCP controls without exposing a dead server-era button.

## 0.95.0

### Workflows

- **A node's card is now shaped by what the node IS, so an agent's answer is on it rather than behind a click.** Every node used to reserve the same bands — a metrics line, a three-line output well and a footer — whether or not its kind could ever fill them. Because a graph is laid out once from the definition, before any run state exists, that single reservation had to be the worst case and every other node paid for it: a `parallel` books no cost and emits no output, a queued node has neither yet, and both were given a ~238px box to hold one line. Each kind now reserves what it can actually use. An agent is answer-first — its output IS the card's body, five lines in the foreground with no caption or frame, because the answer is not an attribute of the step, it is what the step produced. Control flow is a chip with a single line for the only thing it can report, a failure. Every other action keeps a framed response well. The result is a card that shows more of the answer in less room: an agent's went from three clamped lines in 238px to the whole of what the host sends in 165px, and a `parallel` from 198px to 104px.
- **A run's graph opens as cards, and a definition's opens as tiles.** The density default now follows whether there is a run to read, rather than always starting collapsed. A definition is structure — the tiles are what make its shape legible, and there are no results to show — while a run is opened for its results, and starting it as tiles put every answer behind a toggle the reader had to find first. Passing `defaultCompact` still pins the density either way, and the toggle is unchanged.
  **Behavioural change for callers that omit `defaultCompact`:** the prop's default was `true` and is now `nodeState === undefined`, so a `WorkflowGraph` given run state opens expanded where it previously opened collapsed. A caller that wants the old behaviour passes `defaultCompact` explicitly; one that never passes it and never passes `nodeState` is unaffected.
- **A parked decision keeps the question it is asking.** A `decision` carries the same `structural` tone as `parallel` and `foreach`, so shaping the card off tone alone collapsed it to a chip and dropped its description — which for a decision is the question the run is waiting on, on the one node the reader has to act on. The split is on `kind` for exactly this reason.
- **Nothing that was visible had to be given up to shorten the card.** The run's cost and token counts move into the footer's caption, which already had the room, instead of costing a band of their own.
- **An agent still says what it is going to do before it has done it.** Trading the prompt for the answer is only right once there is an answer: a queued fan-out branch that showed neither rendered as an anonymous card, and three branches of one model produced three identical ones. The body now falls back to the prompt while the node is still going to produce something — and a node that has FINISHED without producing anything says so, rather than showing its prompt where its result belongs. The card's strip names the agent as well as the model for the same reason.
- **A parked decision no longer truncates the question it is asking.** "Waiting on you" is the widest status pill there is, and on one row beside the type mark it left about 120px of a 292px card for the title — so the one node the reader has to act on cut off both its question and its options. The decision's header stacks instead: the question takes the full width, and the options share the line below it with the pill.
- **A node the host sent no run state for renders as part of the run.** The layout reserves the run bands for every action the moment a graph has any run state, so a node with no entry of its own — one the run has not reached — was drawing its definition card into a run-sized box and leaving over a hundred pixels of blank beneath it. It now renders as the not-yet-reached step it is, which is how the edge pointing at it was already drawn.
- **The output well fills the space its kind reserved** rather than hugging a one-line body and leaving an orphan gap above the footer, and control flow's card centres what little it has to say. A reservation sized for the worst case cannot shrink to the actual one, so the space is spent rather than left looking unfinished.
- **The output body honours every row budget a card can reserve.** It mapped only one, two and three lines and silently fell back to two for anything else, so a card that reserved more showed a short body in a tall well with nothing failing. It now covers the full range, and `rows="none"` renders unclamped for a container that scrolls or is sized by its content.

## 0.94.3

### Fixes

- **Chat now fails visibly and preserves messages that were not admitted.**
  The session stream rejects disconnected sends, decodes nested server errors, reconnects closed streams with the last event id, and reconciles local echoes with server history.
- **Assistant output is no longer lost when part events arrive before message metadata.**
  Each part now uses its own message and part identifiers, including chunked CRLF event streams and overlapping assistant messages.

## 0.94.2

### Dependencies

- **Sandbox UI accepts Agent Interface 0.43.**
  Its shared profile and model imports remain compatible with 0.43.0, and the packed-consumer check now installs that exact release while retaining the 0.36.0 lower-bound check.

## 0.94.1

### Dependencies

- **Sandbox UI now accepts every Agent Interface release it actually supports, from 0.36 through 0.42.**
  The package had continued to declare `^0.36.0` even though its shared profile and model helpers remain compatible with 0.42.1, forcing current applications into a false peer-dependency conflict.
  Clean packed-consumer tests now exercise both 0.36.0 and 0.42.1, and the development build uses 0.42.1.

## 0.94.0

### Workflows

- **A node's output preview reads three lines instead of two.** The card was never short of SPACE so much as it was throwing away text it already held: the preview was bounded twice — once at 200 characters, then again at a two-line clamp — and two lines of a 292px card hold roughly half of what the host had already handed it, so a reader saw about half the answer. The body now clamps to three lines, and the character bound is raised to sit comfortably above what those lines can show, so the clamp decides what is visible and the bound does nothing but keep an oversized payload out of the DOM. The JSON branch gains the most: its budget is rows MINUS the truncation marker, so at two rows a seven-field object rendered a single field and an ellipsis, where it now renders two fields. A growing or content-sized card was not on the table and the reason is worth stating — the graph is laid out from the definition before any run state exists, so a card sized to its own output would re-lay-out the whole graph on every stream tick.

- **The line budget and the height reserved for it are now one pair, not two literals.** `OUTPUT_ROWS` and the layout's reservation (72 → 89) live together and reference each other, because they are one decision written twice: raise the clamp without the reservation and the card claims a line it has no room to draw, and the extra line is silently clipped. The reservation records the measurement it was set from — prose runs 3 × 15.125px to an 85px well, JSON 3 × 14.4375px plus its `space-y-0.5` gaps to 86px — so the taller branch is stated rather than assumed, and a font change that invalidates it can be checked against the numbers. A story fixture renders both branches at full budget, which is the case every previous fixture's one-liner left untested.

## 0.93.1

### Workflows

- **A node opens from the keyboard.** React Flow makes a node tabbable but gives it no activation key, so a keyboard user could reach every node in the graph and open none of them — the detail panel was mouse-only, on every consumer of this component. Enter and Space on a focused node now fire `onNodeClick` exactly as a click does, and consume the key both ways — `preventDefault` so Space doesn't scroll the page out from under the press, and `stopPropagation` so a key already spent on opening a node doesn't also reach the host around the graph (a form that submits on Enter shouldn't fire when the user meant "open this node"). Both only once a node actually resolves: a press on canvas chrome, or on nothing, is not the graph's to swallow. Armed only when the host supplies `onNodeClick`: a graph with nothing to activate into must not swallow Enter/Space from the page.

## 0.93.0

### Workflows

- **The graph can draw a topology it is told, instead of only the one it infers.** `buildWorkflowGraph` derived edges from `do`-list position — a linear spine — which is exactly right for a workflow that runs as one and wrong for any workflow whose definition declares its own (`needs`, guards, cycles). A new `edges` option (`WfEdgeSpec[]`) replaces the inferred spine with the declared one: guarded edges carry a `whenLabel` chip, cycle-closing edges are detected and rendered dashed with the run's visit budget (`maxNodeVisits`), and the layout is **re-ranked by longest path** so a diamond reads as a diamond rather than declared edges drawn over a chain's positions. Fan-out edges survive a declared topology (a branch leaf is the graph's own node, which no declared spec addresses); the positional join does not, because what follows a fan-out is then declared rather than inferred. An edge naming a step the definition has no slot for is a loud `error`, never a quiet fall back to the spine — drawing edges the run will not take is worse than refusing to draw. Guards arrive pre-summarized, so this package never acquires a second, drifting interpretation of a condition schema it does not own.

- **Node ids are now exported instead of re-derived.** `a${index}`, `a${i}-b${j}` and `"trigger"` were internals that consumers had to reconstruct to key a run overlay or address a node — and `WfNode.id` is a bare `string`, so a rename here type-checked cleanly at every call site and simply lost their edges. `TRIGGER_NODE_ID`, `triggerNodeId`, `triggerNodeIndex`, `actionNodeId` and `branchNodeId` are the format's only spelling, asserted against a real build so a drift fails in this package rather than silently in a consumer.

- **A list-form `on:` draws one node per subscription.** `on:` accepts one trigger or a list of them with OR semantics; modelled as a single node, a three-subscription workflow rendered one unlabelled "Trigger" and hid two of the three ways it could start. Each entry is now its own node in the trigger's layer, and every one of them edges into the body. Entry 0 keeps the plain `trigger` id, so a single-trigger graph — and any host that persisted that id — is unchanged. `on: []` is now "Empty workflow" rather than a zero-node layout whose min/max over an empty set produced NaN positions.

- **`script.run`, `sandbox.snapshot`, `trace.analyze` and `webhook` are named steps.** All four fell to the generic branch and read as their humanized identifier with no subtitle. They now carry a title, a subtitle that says what distinguishes one from another (a script's granted connections, the sandbox a snapshot captures, the analysts a trace runs), a description, and their own glyph.

- **The canvas can edit the topology it draws.** `onEdgeConnect` turns the graph from a diagram into an editor: node handles become visible and draggable, an edge takes focus and answers Delete/Backspace, and `onEdgeClick` asks to edit a guard. Every callback speaks node ids and the canvas holds no pending state — an accepted edit returns as new `yaml` + `edges`, a rejected one simply never arrives — so this package reports gestures and never has to know what a `needs` row is. Fan-out and trigger edges fire none of them: neither is a row in anyone's declared topology, so offering the gesture would invite an edit with nowhere to land. Omit the callbacks and the graph stays exactly the read-only visualisation it has always been; nodes remain undeletable and unconnectable either way, because a node is a `do` entry and removing one is a list edit, not a canvas gesture.

- **`selectedNodeId` reflects the host's selection.** A consumer that opened a node's detail panel had no way to show which node it belonged to. Carried by context rather than merged into node data, so a selection change does not rebuild the node objects the run-state merge works to keep stable.

- **Edge labels get a corridor they fit in.** A chip sits between two layers, and at the ordinary separations (72 expanded, 20 compact) it was several times the gap it occupied and spilled across the nodes either side. A graph with labelled edges now pitches its layers at `EDGE_LABEL_LANE`, and a guarded cycle's two chips stack rather than sit side by side — the same reservation principle the node heights already follow. Graphs without labelled edges are unaffected.

## 0.92.0

### Dashboard

- **Every section is reachable on a phone.** `hideBelow` set `display:none` on the whole rail and nothing replaced it, so below the breakpoint an app's destinations had no entry point at all — measured across the four Tangle agent products at 390x844: 0 menu buttons, 0 of 5 destinations reachable, against 5 of 5 on desktop. `SidebarLayout` now renders a mobile bar (menu + brand/switcher + account) and a left drawer built from the SAME nav-item renderer the rail uses, so a product that adds a destination gets it on both surfaces. The drawer also absorbs the docked panel's content, since a phone has no room to dock a panel beside a rail. `SIDEBAR_MOBILE_WIDTH` already existed and was documented as the mobile drawer's width; this is the drawer it was waiting for. Consumers that hand-rolled their own mobile bar should delete it or two bars will stack.

### Chat

- **The composer no longer clips its own send button.** The pickers sat in a `shrink-0` box, so on a narrow viewport they kept their full intrinsic width (measured 347px) and pushed send to `right: 470` against a 390px viewport — outside the card, where `overflow-hidden` clipped it, and with `scrollWidth === clientWidth` it could not even be scrolled to. Attach and send are now pinned and everything between them shares one shrinkable, horizontally scrollable strip; `ml-auto` on the trailing group preserves the previous right-alignment, so a desktop composer is unchanged. Measured on gtm at 390x844: clipped nodes 10 to 0, send button right edge 470 to 359, visible false to true.

## 0.91.5

### Integrations

- **The loading skeleton now reserves exactly the space it becomes.** It was smaller than the panel it turned into, so the page dropped every time the catalog landed — measured in Chromium at the same 12 tiles on both sides, 332.69px vs 386.69px on desktop (+54px) and 436px vs 588px on mobile (+152px). Two causes, both the skeleton guessing geometry rather than rendering it: it omitted the search and sort row entirely, and its tile was a bare `aspect-square` while a real tile's content (48px logo, an 8px gap, a fixed 32px label, 12px padding each side = 112px) beats the square once the column is narrower than that. The toolbar is now one component rendered by both states, and the skeleton tile carries the same box class and the same logo/label blocks as a provider tile, so all three read one shared constant. Both states now measure identically at both breakpoints. Adds `skeletonCount` (default 12) for consumers that know their catalog size.

## 0.91.4

## 0.91.3

### Workspace

- **The rail, list, record, and mobile drawer headers now share one 56 px row.** Workspace panes consume a single exported header component, including the session sidebar, so their dividers cannot drift into the stepped edge that appeared when local padding produced 36–41 px headers.

## 0.91.2

### Fixes

- **A message you send now appears in the transcript immediately.** `useSessionStream` recorded nothing locally on send, and the session bus carries `message.updated` only for the assistant's reply — so a user message first arrived in the `session.idle` refetch, after the agent had finished answering it. The wait scaled with the model's response time. `send` now echoes the message into `messages`/`partMap` before the request and flips `isStreaming`, so the transcript updates on submit and composers gate a second send. Echoes are retired when the turn ends, when the send is rejected, or when the hook is pointed at another session, so the backend's history stays authoritative.

## 0.91.1

### Fixes

- **The harness menu no longer keeps its search filter across openings.** Searching for a harness, selecting it, and reopening the menu later left every other harness hidden with nothing on screen explaining why. The filter now resets when the menu closes, matching the model menu.

## 0.90.3

### Integrations

- **Integration cards now stay inside narrow app panels.**
  Provider labels and connection metadata shrink and truncate while status and actions remain visible, including the 320 px mobile layout.
- **Products can distinguish OAuth readiness from inbound-event readiness.**
  `ProviderReadiness.eventIngressConfigured` is an optional shared field, so email, Slack, and Teams receivers can report missing event delivery setup without inventing a product-local type.

## 0.90.2

### Fixes

- **The terminal's REST fallback now sends a JSON body when creating a PTY.** It declared `Content-Type: application/json` and sent nothing, so the sidecar rejected the request as malformed before the handler ran. The request now carries the current geometry — the same fields the WebSocket `init` frame uses — which also spares the new PTY a resize round-trip. The fallback runs only when the direct WebSocket dial fails, so this surfaced solely on stacks without that path, where the terminal could not open at all.

## 0.90.1

### Agent interface

- **Sandbox UI now requires `@tangle-network/agent-interface ^0.36.0`.** Package metadata, workspace pins, documentation, and the packed-consumer check use the same current contract.

## 0.90.0

### Agent interface

- **Sandbox UI now requires `@tangle-network/agent-interface ^0.35.0`.** Picker and chat APIs continue to accept only canonical `HarnessType` values such as `claude-code` and `kimi-code`; the removed `claude`, `claudish`, and `kimi` aliases remain rejected rather than normalized.

### Maintenance

- **The development toolchain has no known audited vulnerabilities.** Storybook moves to `10.5.4`, and patched transitive releases replace vulnerable `ws`, `brace-expansion`, and `esbuild` versions.

## 0.89.0

### Chat

- **Sandbox UI now uses the current canonical agent-interface contract.** Chat controls consume canonical harness values directly and require `@tangle-network/agent-interface ^0.34.0`; that version intentionally removed deprecated alias names, so the package no longer advertises support for an incompatible older contract.

## 0.88.1

### Terminal

- **The terminal WebSocket offers the `tangle.terminal.v1` echo subprotocol.** `usePtySession` previously offered only the `bearer.<…>` credential. A server must never echo that back — it would put the live terminal token in a response header — so both backends select no subprotocol, and Chrome then fails the handshake with "Sent non-empty 'Sec-WebSocket-Protocol' header but no response was received". The non-credential marker is now offered alongside the credential so the server has something safe to select, which is what the sandbox-api and sidecar edges already look for.

## 0.88.0

### Chat

- **The model picker defaults to the compact pill.** `ModelPicker`'s default `variant` is now `pill` — the inline, cost-showing trigger every current consumer already opts into — instead of the full-width `field`. The labelled form-field layout is still available via `variant="field"`.

## 0.87.1

### Packaging

- **Published imports now install every declared runtime dependency.** Version `0.87.0` externalized the mention editor's five TipTap modules but listed them only as development dependencies, so a clean consumer importing `./chat` failed its production build with `Could not resolve "@tiptap/core"`; the package now owns those private implementation dependencies, repeats the optional peer contract for the UI editor and session-store surfaces it re-exports, and proves every public JS/CSS export from the packed tarball in a clean Vite consumer before release.
- **Releases now publish the artifact CI actually tested.** The workflow packs once, verifies the tarball in a blank consumer, compares its SHA-1 with npm and GitHub Packages, publishes only missing identical versions, verifies both registries, and creates the GitHub Release last so partial runs are safely resumable.
- **Package maintenance is current and single-sourced.** The stale npm lockfile, unused collaboration and rendering packages, manually duplicated bundler exclusions, and obsolete Storybook 8 packages are gone; pnpm, Node, Storybook, the shared Tangle UI packages, and direct dependencies now use their current supported releases.
- **TypeScript remains on `5.9.3` intentionally.** TypeScript 7 typechecks the source, but tsup's declaration bundler currently rejects it; moving to a pre-1.0 replacement bundler only for that version bump would add release risk without changing the published API.

### Chat

- **Reasoning controls follow the current agent-interface capability contract.** Codex exposes its supported `xhigh` and `ultracode` levels, Kimi's off state uses canonical `none`, and switching agents can only preserve or reduce an explicit effort rather than silently increasing it.

## 0.87.0

### Chat

- **The `@`-mention suggestion popover floats on the popover surface.** It shipped filled with `bg-surface-container-high` — a token a host can legitimately rescope for its composer area, where it resolved to effectively transparent and left the popover bleeding into the conversation behind it. It now takes `bg-popover` / `text-popover-foreground` with the standard border, the same surface family the library's other floating panels use, so it reads as an overlay in any host without one having to correct it.
- **New API:** `MENTION_PILL_CLASS` (exported from `./chat`) — the mention pill's class contract. It was private to the editor, so a host rendering a pill anywhere else (a sent message's transcript row being the obvious case) could only copy the string, leaving one visual contract living as two unlinked copies that silently desync the moment the composer is restyled. It now lives in a leaf module with no editor import, so re-exporting it does not pull the lazily-loaded TipTap chunk into a consumer's bundle.
- **New API:** `AgentComposerMention.popoverClassName` — a supported hook for retheming the suggestion popover. Without it a host has to reach in through the popover's ARIA attributes from app CSS, which an `aria-label` copy-edit here would silently break. Merged onto the popover root after the component's own classes, so the consumer's win.

## 0.86.0

### Chat

- **`AgentComposer` learns `@`-mentions (opt-in).** A new optional `mention` prop swaps the plain `<textarea>` for a TipTap-based rich input: typing the trigger (default `@`) opens a caret-anchored suggestion popover fed by the host's async `fetchItems(query)`, keyboard-navigable (↑/↓, Enter/Tab selects, Esc closes — a popover-open Enter selects and never submits), with loading/empty/error states. A picked item becomes an **atomic inline pill** (`@label`, full id on hover): not enterable, skipped over by arrow keys, deleted whole by a single backspace. `value` stays a plain string — pills serialize as `@<id>` and restore from a programmatic value set for ids the editor has seen — so the controlled contract, Enter/Shift+Enter, autosize, placeholder/disabled/autoFocus, Cmd/Ctrl+L, clipboard file paste → `onAttach`, drag-and-drop, and IME composition guards all behave exactly as the textarea path does. Suggestion fetches are debounced (100 ms) with stale-response protection, and the popover re-anchors on scroll/resize instead of detaching from the caret.
- **Without the `mention` prop, nothing changes.** The textarea path is untouched and behavior-identical, and the TipTap stack (including the two new deps `@tiptap/extension-mention` and `@tiptap/suggestion`) lives in a lazily-loaded chunk — `./chat` consumers that never pass `mention` download none of it.
- **New API** (exported from `./chat`): `MentionItem` (`{ id, label, detail?, kind? }`) and `AgentComposerMention` (`{ trigger?, fetchItems, onMentionsChange?, renderItem?, emptyText? }`). `onMentionsChange` reports the pills currently in the document — including after a programmatic restore — so a host can mirror the mentioned items into its send body. Designed to plug directly into `@tangle-network/agent-app`'s `useFileMentions` hook for sandbox file mentions.

## 0.85.1

### Chat

- **Workspace chat send now base64-encodes text parts on the wire (fixes #183).** `useSessionStream`'s `send()` posted `{ type: "text", text }` as raw UTF-8, but the sidecar's send-message route base64-decodes every text part at the request boundary (its universal wire format — readable prompt bodies false-positive on ingress WAF shell-injection rules). Any message with a character outside the base64 alphabet (a space, punctuation) was rejected with `400 INVALID_REQUEST`; a message that happened to be valid base64 (a bare word) was silently mis-decoded to garbage. Chat was non-functional for real input. The text part is now encoded via a new internal `encodeTextForWire` helper that mirrors the sandbox SDK and the server decoder byte-for-byte; the receive path is unchanged (the sidecar persists decoded UTF-8, so history and streamed parts already arrive as plain text).

## 0.85.0

### Connectors

- **New `./connectors` module** — building blocks for a browsable Tangle-hub integration/connector library, a sibling of the existing `./integrations` module. Not framework-generic UI: it encodes Tangle-product concepts (the `provider.action` path model, `integration.invoke` workflow steps, the hub action/risk shape), so it's authored here rather than in `@tangle-network/ui`. Host-**app**-agnostic within Tangle, though — any Tangle app (not just the platform) can render the same catalog over its own hub data, since the components take their data as props and leave fetching, navigation, and connect flows to the host:
  - **`ConnectorCatalogList`** — a searchable, category/auth-filterable browse list. The host supplies `entries`, a `getConnectorHref` resolver, an optional `onOpenConnector` for SPA navigation (a modifier/middle-click still falls through to the real href for open-in-new-tab), an optional `renderIcon` for brand marks, and an optional `onRequestIntegration`. Rows show a category · auth · N actions · M trigger events detail line and a connected indicator.
  - **`ConnectorActionList`** — a searchable list of a connector's invokable actions; each row expands to its `provider.action` path (copyable), a readable input/output schema table, a ready-to-paste `integration.invoke` step (Copy step YAML), and an optional Build-with-assistant callback. Risk renders as a Badge (`read`/`write`/`destructive`/`unclassified`).
  - **`SchemaTable`** — a readable field table for a JSON input/output schema (required marks, nested objects, array item types, enum values) with a raw-JSON toggle; falls back to raw JSON for shapes it can't tabulate.
  - **`integrationStepYaml(path, inputSchema)`** — a pure helper that stubs a workflow `integration.invoke` step block from an action's input schema.

## 0.84.0

### Chat

- **`AgentComposer` leads its bottom row with the attach buttons.** The paperclip (and folder) buttons sat after the `flex-1` control strip, so they landed mid-row between the model picker and the send button. Attachment is the composer's primary left-side affordance, so the row now runs attach · folder · controls · trailing · send — the attach buttons come first and the control strip keeps its `flex-1` growth, so `trailing` + send stay pinned to the far right. Pure reorder: no change to the attach handlers, drag-and-drop overlay, or clipboard-paste ingress.

## 0.81.0

### Workflows

- **An agent node says WHO runs it.** A node whose profile is a minted catalog id (`ap_` + 16 random characters) was titled by humanising that id — "Ap nro qux n7d c7 ll30", which names nothing and cannot be resolved without the host's catalog. It is now the generic **"AI Agent"**, carrying the brand mark of the model it runs, resolved from the model slug alone. A model with no published mark keeps its kind glyph rather than getting an invented logo. A human-authored slug is untouched — the minted-id shape is pinned to its exact length, so `ap_code_review` stays "Ap code review".
- **The mark names the model the run ACTUALLY used.** The subtitle already yields to `state.model` once a run is live (a router can fall back to another lab); the mark now agrees with it, so a fallback run can't show one lab's logo beside another lab's name.
- **The graph reframes itself when density changes.** Node ids and count are unchanged across a compact/expanded flip, so React Flow won't auto-fit and the graph was left mis-zoomed. It now refits — and *glides* to the new framing rather than jumping, because the reader is watching it happen. Motion is opt-out: a reader who asked for `prefers-reduced-motion`, or an environment that cannot report the preference, gets the framing without the movement.

### Dashboard

- **New API:** `modelBrandFor(model: string)` and `ModelBrandStack` (exported from `./dashboard`) — the mark for a model, resolved from the id alone, so any surface holding a model string shows the same glyph the picker does instead of deriving one of its own. Returns `null` for a model with no published mark.

### Internal

- The brand table, its resolution, and the marks move to a leaf module. Rendering a mark previously meant importing from the model picker, and a bundler cannot split a source module — so the `./workflows` entry pulled in the entire picker (`@radix-ui/react-dropdown-menu`, the `ModelPicker` component and its rows). A consumer rendering a workflow graph downloaded a dropdown it never shows. The picker re-exports the leaf, so nothing about the public API changes.

## 0.80.0

### Chat

- **`AgentComposer` handles clipboard paste.** Pasting files onto the textarea funnels them through the existing `onAttach(FileList)` contract — no new callback, so every consumer that already wires `onAttach` gets paste for free. A clipboard bitmap arrives named `image.png` in every browser; it is auto-renamed `pasted-image-<n>.<ext>` (per-mount counter) so two screenshots don't collide. Plain-text paste is untouched, and paste is inert when `onAttach` isn't set — same gate as drag-and-drop.
- **Attachment chips can carry an image thumbnail and a retryable error.** `ComposerFile` gains `previewUrl` (object URL, rendered in place of the paperclip icon — the app owns creation and revocation) and `errorMessage` (shown truncated on an error chip, full text in the tooltip). New `onRetryFile` prop renders a retry button on error chips, so a failed upload is recoverable without re-selecting the file. A `pending` chip is now visually distinct from a `ready` one (dimmed).
- **Two opt-in send gates.** `canSubmitWhileBusy` lets Enter keep submitting while a turn streams — for composers that queue the next turn instead of blocking on the current one (the Stop button rule is unchanged). `canSubmitAttachmentsOnly` allows submitting with empty text when at least one attachment is staged — a screenshot IS the message. Both default off; no existing consumer changes behavior.
- **`accept` is enforced, not decorative.** It previously reached only the native picker dialog — a type the picker refused to offer arrived unchecked via drop (and would have via paste). Every ingress path now runs through one funnel that filters against `accept` before `onAttach` sees anything; the new `onRejectFiles` callback receives the filtered-out files with human-readable reasons (without it, rejection is silent — the same feedback the picker gives). Folder attach is exempt (directory selection has no native accept semantics).
- **New pure validation module** (exported from `./chat`): `validateComposerFiles(files, { maxSizeBytes, maxCount, currentCount, accept })` returns `{ accepted, rejected }` with human-readable rejection reasons, and `isAcceptedType` matches the native `<input accept>` grammar (`.png`, exact MIME, `image/*`). The composer uses it for its own `accept` enforcement; apps use it in `onAttach` for the policy the composer can't know — size and count limits — before any network call.

## 0.77.0

### Workflows

- **New `waiting` node status — a run blocked on a human is not a run that is working.** `0.76.0` models the `decision` step but has no status for the state it puts the run INTO: a host had to map it onto `running`, so the step the run was *stuck* on rendered as the live one — pulsing bar, primary accent, "Running" pill — while it went nowhere without the viewer. `waiting` is now first-class: the warning-amber accent (status colour, pill, border ring, inbound edge, and a soft glow), a **"Waiting on you"** label, and a progress bar that sits where the run stopped **without animating** — a moving bar would say otherwise. It reads as prominently as the running node, because it is the one node the viewer has to act on.
- New API: `WfNodeStatus` (exported from `./workflows`) gains `"waiting"`. Additive for a host that renders the graph — pass `{ status: "waiting" }` in `nodeState` and the node styles itself. A consumer holding an exhaustive `Record<WfNodeStatus, T>` of its own must add the new key. Everything the status drives (colour, pill, border, edge) is internal to the package.

## 0.76.0

### Workflows

- **The compact node is now an n8n-style icon tile, and it is the DEFAULT density.** A workflow graph is read structure-first, and a row of branded tiles — the provider's logo (or the step's glyph) with the node's name underneath — is what makes the shape of a run legible at a glance. The detail is one density toggle (or one node click) away. `defaultCompact` now defaults to `true`.
- **Nodes are named the way a person would name them.** An `integration.invoke` is titled for its provider and captioned with its operation (`GitHub` / `create: pulls.reviews`, not `Integration` / `github.pulls.reviews.create`); a `provider_event` trigger is its provider (`GitHub` / `On pull request`); an `agent.run` is its profile and its model (`PR reviewer` / `claude-sonnet-5`); a `schedule` says its cron in English (`Weekdays at 09:00`); an action kind the model doesn't know yet is humanized rather than printed raw.
- **A `decision` (human-in-the-loop) step is modelled.** It previously fell through to the default branch and rendered a node titled `decision`; it now carries the title its author wrote, its options, and its own glyph.
- **Fixed: an `if`-guarded action rendered as a node titled `if`.** A `do` entry may carry control-flow siblings (`if`/`retry`/`onError`) alongside its action key, and YAML preserves the author's key order — so a guard written first was picked as the entry's "kind", producing a node that showed none of the action it guarded (and whose `config` was the guard's condition, not the action's). The kind is now selected by membership, not by position.
- **Contrast, in both themes.** Status colors (node border, badge, edge, progress) now resolve through the semantic surface tokens (`--surface-success-text`, `--surface-danger-text`, …), which carry a light AND a dark value, replacing literal hexes and stock palette shades (`#22c55e`, `text-red-400`) that could only ever read well in one theme. The smallest type is up (9px→11px for content) and the opacity-dimmed muted text (`/70`, `/80`) is gone.
- **The expanded card is reorganized**: identity (mark + title + subtitle), then what the step says (a two-line description — the agent's prompt, the notify URL, the trigger's events), then what it did (run metrics as one quiet line — `$0.03 · 8240/1409 tok` — rather than a row of boxes), then its output, over the pinned status footer. A node the run hasn't reached says "Not run yet" instead of showing an empty card.
- **Output reads as prose, not as a word dump.** An agent's markdown answer is condensed for the preview (headings, bullets, emphasis, fences and links unwrapped to their words, list items separated) so the two visible lines are two lines of WORDS. The full text is unchanged in the node's detail view.
- **The graph no longer shrinks itself past legibility.** `fitView` gains a zoom floor: a long pipeline in a short panel stops shrinking and becomes pannable instead.
- **Layout:** every card band is a `shrink-0` row inside an `overflow-hidden` region, and the reserved row heights are the measured rendered ones — so a band can no longer be flex-squeezed into a half-cut line of text (which is what clipped the agent prompt), and the pinned footer can never be pushed off the card.
- **The graph's TB (top-to-bottom) direction is laid out for its own geometry.** A compact node's name sits UNDER its tile in LR but BESIDE it in TB — because an edge leaves the tile's trailing edge, which in TB is the bottom, i.e. exactly where a name below it would be. Every outgoing edge was being drawn straight through the node's own label. Handles are now anchored to the tile's edge midpoints in one explicit coordinate system, rather than relying on React Flow's per-side offsets (which put the bottom one half a handle past the tile).
- **Fixed: an error message could be silently rewritten.** The markdown condenser was applied to every text output — including a failure's error. It turned a traceback's `__init__.py` into `init.py` and deleted both halves of a shell glob (`src/**/*.ts` → `src//.ts`). Condensing is now opt-in and used ONLY for an agent's own markdown answer; an error, and any non-agent node's output, reaches the reader exactly as it arrived.
- **Fixed: `describeCron` could confirm a broken cron as correct.** `*/90 * * * *` was translated as "Every 90 minutes"; cron steps within a field, so it actually fires hourly. A step is now only translated when it divides its field evenly (60 / 24), and falls back to the raw expression otherwise. `0,7` no longer reads "Sun, Sun".
- **The action kind is selected by EXCLUDING control flow**, not by matching a list of known kinds — so a guarded action of a kind this library doesn't know yet (`agent.review`) still renders as that action instead of as a node titled "if". The `if`/`retry`/`onError` envelope now rides along in the node's `config`, so the detail view can show that a step is conditional or retried.
- **A connector is named, not slugged:** `google-sheets` → "Google Sheets" (was "Google-sheets"), and an initialism survives humanization (`listAPIKeys` → "list API keys", not "list api keys").
- **Breaking (minor):** `WfNodeData` drops `detail` (superseded by the full `config`, which every consumer already reads) and gains `description`. `BuildWorkflowGraphOptions` replaces `measure` with `compact`. `COMPACT_NODE_SIZE` is joined by `COMPACT_NODE_SIZE_RUN`, `COMPACT_NODE_SIZE_TB`, `COMPACT_TILE`, `COMPACT_GAP`, and `COMPACT_LABEL_W`. `classifyOutput` takes a second `condenseMarkdown` argument (default `false` — the safe one).

## 0.75.0

### Workflows

- The workflow node's run **progress bar is now a bottom-pinned status footer** instead of an inline strip. Previously the strip was laid out in the middle of the card's flex column, so its vertical position drifted with however much content sat above it and it landed at a different height on every node. The footer (`mt-auto`, a top border + the progress bar over a rounds/elapsed caption) always sits flush at the card's base, so the bar reads as one consistent line across the whole graph.
- Node output is now **content-aware**. A node's `outputPreview` was rendered as a single plain paragraph even when it was JSON (`{"status":200}`). Output is now classified and rendered under an `OUTPUT`/`ERROR` micro-label: a shallow JSON object renders as `key value` rows, a JSON array or a host-clamped fragment renders in monospace, and prose renders as prose.
- No public API change: `WfNodeState`/`WfNodeData` are unchanged and the graph is a drop-in. The status footer + output renderer share new internal `node-ui`/`node-output` modules (not part of the package's export surface).

## 0.74.0

### Workflows

- `WorkflowGraph` is redesigned as a left-to-right layered flow. The trigger→action spine advances horizontally and `parallel`/`foreach` branches now fan out and **reconverge** onto the next step via fork/join edges (previously they dangled and dead-ended). Node positions are computed from authoritative fixed dimensions, so cards can never overlap — the old height-estimate collision is gone.
- Run state is far more legible: edges are colored by the status of the node they point at and the active hop animates, the running node gets a soft glow, and each node carries a redesigned card — a type icon (schedule/agent/integration/notify/parallel/foreach…), type-aware metric chips (an agent shows model · cost · tokens; a trigger shows only what applies), an output/error preview, and a **progress strip** surfacing agent **rounds** and elapsed time.
- New **compact/expanded density** with a toggle on the full graph: the `defaultCompact` prop starts collapsed, and the preview variant is always compact. Compact nodes are uniform icon tiles for scanning large graphs.
- New API: `WfNodeState.rounds`, a `direction` prop (`"LR"` default / `"TB"`) with orientation-driven handles, and `buildWorkflowGraph`/`buildFlowGraph` gain `direction`, `compact`, and `measure` (caller-supplied node sizing) options plus an exported `COMPACT_NODE_SIZE`.
- The workflow node/edge components now use the library's own canonical tokens (`foreground`, `muted-foreground`, `surface-container-high`, …) instead of utility names only the platform app registered, so they render correctly in any consumer (and in Storybook), not just under the platform's Tailwind config.
- **Breaking (minor):** `WfEdge` replaces `sourceHandle: "out" | "branch"` with `kind: "spine" | "fork" | "join"`. `WfNode` gains authoritative `width`/`height`. `WfNodeData` drops `hasBranches` (it fed the removed right-side branch handle) — infer a fan-out from the `kind: "fork"` edges sourced from a node instead. A consumer that read `edge.sourceHandle` from `buildWorkflowGraph` should switch to `edge.kind`; the rendered graph is unaffected.

## 0.73.0

### Styles

- `globals.css` gains a self-contained, token-driven `.tangle-prose` ruleset
  (headings, lists, links, blockquote, `hr`, inline code, `pre`, and
  hairline-divider tables that scroll horizontally on narrow viewports).
  `@tangle-network/ui`'s `Markdown` renderer (re-exported from this library's
  `/markdown`, `/chat`, and `/run` entries) emits a `tangle-prose` surface, but
  ui ships no `@tailwindcss/typography`, so structured markdown was unstyled in
  consumers that source prose CSS solely from `@tangle-network/sandbox-ui/styles`. Mirrors `@tangle-network/brand`'s
  `globals.css` so prose styling ships from a single sandbox-ui import; brand's
  `@layer base`/`utilities` are intentionally not imported wholesale (they carry
  glow chrome this library flattens for Tangle Quiet) (#169).

### CI

- Pin npm to `11.18.0` in `release.yml`. npm `12.0.0` broke
  `npm publish --provenance` with `Cannot find module 'sigstore'`; `11.18.0` is
  the last known-good (>= 11.5.1 for OIDC) (#169).

## 0.72.0

### Dependencies

- Bump `@tangle-network/ui` to `^11.0.0` and `@tangle-network/brand` to `^1.0.0`:
  transcript spacing, markdown tables, remaining WCAG AA (#168).

## 0.71.0

### Chat

- `AgentSessionControls` gains a third `layout` variant, `"combined"`: a single
  labeled trigger that collapses the harness / model / effort pickers behind one
  container-less control (Codex-style), summarizing the current selection as
  icon-prefixed `harness · model · effort`. Each segment carries its picker's own
  glyph — harness logo, model brand stack, and the reasoning glyph (Sparkles for
  Auto, bar-meter for a level). The nested Harness / Model / Effort sections reuse
  the same picker nodes as the other layouts, so the harness→model snap and
  effort re-clamp coherence is inherited. Exports `ReasoningGlyph`,
  `ModelBrandStack`, and `stripBrandPrefix` for building the summary (#166).

## 0.70.0

### Dependencies

- Bump `@tangle-network/ui` to `^9.0.0`: `RunGroup` renders as separated spine
  rows with collapse (no single box) and `AgentTimeline` reverts to its flat
  separated rendering (#165).

## 0.69.0

### Dependencies

- Bump `@tangle-network/ui` to `^8.1.0`: `AgentTimeline` now folds consecutive
  tool activity into the shared `AssistantRunShell` collapsible run shell that
  `RunGroup` uses (additive, default on) (#164).

## 0.68.0

### Dependencies

- **Breaking:** adopt `@tangle-network/ui@8` + `@tangle-network/brand@0.8`. ui@8
  removes `ChatInput`/`ChatInputProps`/`PendingFile` (`ChatContainer` is
  transcript-only; `AgentComposer` is the one composer), so `src/chat` stops
  re-exporting them (#163).

## 0.67.0

### Dependencies

- Bump `@tangle-network/ui` to `^6.0.0` and `@tangle-network/brand` to `^0.7.0`;
  widen `peerDependencies` to accept them (ui `^5.1.0 || ^6.0.0`, brand
  `^0.6.0 || ^0.7.0`) so consumers can move to the ui@6 set without a lockstep
  upgrade. Dependency-only major, no API changes (#162).

## 0.66.0

### Dashboard

- `RailExpandableSubItem` gains an optional `unread` flag: an unread row renders
  a leading dot and a bolded, un-muted label. Suppressed while `isLoading` (the
  shimmer stays the sole "responding" cue) and on the active row you're already
  viewing. Covers both the labeled accordion and the collapsed-rail flyout via
  the shared sub-item row (#160).

## 0.65.0

### Chat

- Reasoning-effort options are now reconciled per harness. A new
  `HARNESS_REASONING_OPTIONS` export overrides the generic depth ladder for
  harnesses whose real control isn't a gradient — `kimi-code`'s binary thinking
  toggle reads Auto / No thinking / Thinking instead of a misleading five-step
  scale. The picker still intersects options with the harness/model `available`
  set, so only supported values render (#158).
- The default `xhigh`/`ultracode` descriptions drop their tool-specific
  parentheticals (#158).

## 0.64.0

### Dashboard

- `RailExpandableSubItem` gains an optional `actions` array that renders a
  hover-revealed kebab menu on labeled-rail rows (e.g. rename/delete); the
  collapsed-rail flyout keeps plain links and is unaffected (#156).
- The `emphasis` "view all" sub-item is now a quiet padded accent link
  (underline on hover) instead of a filled pill, sitting inline with the other
  rows (#156).
- The `isLoading` indicator drops the trailing three-dot ellipsis; the
  gradient-shimmer label is strengthened and is now the sole "responding" cue,
  still respecting `prefers-reduced-motion` (#156).

## 0.63.0

### Dashboard

- Expandable rail rows keep their own icon at rest (open or collapsed); the
  chevron now reveals only on hover, rotated down when open (#152).
- `RailExpandableSubItem` gains an optional `emphasis` flag (bold + accent) for a
  stand-out trailing action (e.g. a "view all" row), and sub-item rows are
  tighter — height `h-8` → `h-7` (#152).
- `RailExpandable` and `SidebarLayoutNavItem` gain an opt-in `defaultOpen` to
  start an expandable item expanded on mount (#154).

### Chat

- A locked harness now shows an informative popover explaining the lock, with a
  fork-to-switch action (#153).

## 0.61.0

### Dashboard

- `RailExpandableSubItem` gains an optional `isLoading` flag that renders a live
  "responding" indicator on the row — a gradient-shimmer label plus a trailing
  three-dot ellipsis, both respecting `prefers-reduced-motion` (#146).

## 0.58.0

### Harness↔model policy sourced from `@tangle-network/agent-interface`

- The chat pickers' harness↔model compatibility and snapping now delegate to
  `@tangle-network/agent-interface` — the single source of truth shared with the
  cli-bridge backends — instead of a local copy. Requires
  `@tangle-network/agent-interface >=0.15.0`.
- `isModelCompatibleWithHarness`, `modelProvider`, `snapHarnessToModel`, and
  `snapModelToHarness` are unchanged in name and signature. The internal
  `HARNESS_MODEL_POLICIES` table is no longer exported (it had no consumers).
- `nanoclaw` is now treated as router-backed (runs any model), matching the
  canonical policy.

### Fixes

- Dashboard: show the full wordmark in the expanded rail (#141).

## 0.57.0

### `AgentSessionControls`: control inline menu placement

- **`AgentSessionControls` gains `menuPlacement?: "auto" | "down"`** (default
  `"auto"`). `"auto"` keeps Radix's collision-aware behavior — the inline
  pickers open downward but flip up when the composer is docked at the bottom of
  the viewport. `"down"` pins them open downward, for a composer floating in open
  space (e.g. a centered new-chat surface) where flipping up would cover the
  heading. Only affects the `"inline"` layout; the gear menu is unchanged.
- **`ModelPicker` and `ReasoningLevelPicker` gain `side` + `avoidCollisions`**
  props, forwarded to their Radix content, so callers can pin menu direction.
  `HarnessDropdown` (internal) likewise honors `avoidCollisions`.
- **Picker menus now cap to the available viewport height and scroll** (via
  Radix's `--radix-dropdown-menu-content-available-height`), so a tall list
  pinned downward from a floating composer never runs off the bottom edge.
- Backward compatible: omitting the new props reproduces the prior behavior
  exactly.

## 0.56.0

### Workflows: raw node config for the full-detail view

- **`WfNodeData.config`** — workflow graph nodes (actions and triggers) now carry
  the raw, untruncated config alongside the compact `detail` map, so a full-detail
  drawer can render every field without the card-sized clamp `detail` applies. It
  is a JSON-safe deep copy of the config (cycles and non-JSON values normalized,
  so it is always serializable) and is omitted when a node has no config.

## 0.55.0

### Assistant panel: composer model picker + full-panel conversation history

- **Model picker in the composer** — the assistant's `ModelPicker` now sits
  directly above the `ChatInput`, so the model the next turn will use reads as
  part of the composer instead of in a separate header toolbar. The text-size
  control moves to the header action row.
- **Full-panel conversation history** — a new `AssistantHistory` view replaces the
  header dropdown with a searchable, recency-sorted list showing each
  conversation's title and relative last-active time, with inline delete. The
  header's history button toggles the view; selecting a thread, sending a message,
  or pressing Escape returns to the conversation. Transcript zoom and live-log
  semantics apply to the chat view only.

## 0.53.0

### Sidebar redesign: unified rail header, expandable/primary nav items, account-menu appearance

A ground-up rework of the dashboard rail, shared by both `SidebarLayout` and
`DashboardLayout` so the two app shells render the same redesigned sidebar.

- **New `RailHeader`** — a three-slot header: brand mark (left), optional middle
  content (e.g. a project switcher), and a dedicated panel-toggle button (right).
  When the rail is collapsed it shows only the brand mark, which morphs into the
  expand button on hover, so the collapse affordance is discoverable without
  spending rail width. Replaces the old "logo doubles as the collapse control"
  interaction in `DashboardLayout` and the footer/​header `RailCollapseToggle` in
  `SidebarLayout`.
- **Primary nav items** — `RailButton` gains `variant="primary"` (and
  `SidebarLayoutNavItem.variant`) for an emphasized pill that stands out from the
  rest of the nav, e.g. a "New" action.
- **New `RailExpandable`** — a nav item that reveals sub-items: an inline
  accordion on the labeled rail (the leading icon morphs into a chevron on hover;
  the row label still navigates via `href`) and a hover flyout on the icon-only
  rail. Sub-items can be fixed (`subItems`) or lazy-loaded (`loadSubItems`, with a
  loading skeleton). `SidebarLayoutNavItem` gains `expandable`, `subItems`,
  `loadSubItems`, `subActiveIds`, and `emptyLabel`.
- **Appearance in the account menu** — `ProfileAvatar` (and both layouts) accept an
  `appearance` controller (`{ value, onChange, modes? }`). It renders a single
  "Appearance" row showing the current theme (e.g. "System (Light)"); hovering it
  opens a submenu with Light / Dark / System and a check on the active mode (à la
  Claude / ChatGPT). The control is theme-engine-agnostic — each host wires it to
  its own theme hook. The standalone rail theme toggle is no longer rendered.
- **`SidebarLayout`** — removed the `showThemeToggle` and `railCollapseToggle`
  props (superseded by `appearance` and the always-in-header toggle). Added
  `appearance`.
- **`DashboardLayout`** — `onLogoClick`/`logoAriaLabel` are deprecated and inert
  (the header now has a dedicated toggle). Added `appearance`.
- New exports from `./dashboard`: `RailHeader`, `RailExpandable`,
  `RailExpandableSubItem`, `RailHeaderProps`, `RailExpandableProps`, `ThemeMode`,
  `AppearanceController`.
- **Deprecations** (still exported, no longer used by the layouts): `RailThemeToggle`
  (superseded by the account-menu `appearance` control) and `SidebarRailHeader`
  (superseded by `RailHeader`).
- **Active item = primary.** The nav item whose route matches the current page
  now renders with the emphasized "primary" look (accent fill + accent ring), so
  the current destination clearly stands out; items are otherwise the default
  style. `RailButton variant="primary"` still forces the look for non-route items.
- **Collapsed-rail tooltips and expandable flyouts are portaled** to `<body>`, so
  they're no longer clipped by the rail's scroll-overflow. The collapsed flyout
  opens on hover with a small close-delay across the trigger→flyout gap, is capped
  to the available viewport space (anchoring upward when the item is near the
  bottom, e.g. a History entry), and scrolls internally so a long list never runs
  off-screen.
- **Click-to-expand:** clicking the empty body of a collapsed rail expands it
  (`SidebarRailNav` gained an `onClick` passthrough; layouts guard on
  `target === currentTarget`).
- The header panel toggle uses the **same panel glyph** in both states.
- `DashboardLayout` no longer renders a Settings nav item in the rail footer —
  Settings lives in the account menu; the footer is just the account avatar.

## 0.51.0

### Assistant panel: searchable model picker, working text-size control, floating history

- The assistant's model selector is now the searchable, brand-aware `ModelPicker`
  (the same component used on the dashboard) instead of a native `<select>`. The
  assistant catalog (`slug` + `label`, optional context window) is mapped onto the
  picker's wire shape; the slug doubles as the canonical value. Searching,
  grouping by lab, recommended models, and provider logos come for free.
- The A−/A+ text-size control now actually scales the transcript. It applies a CSS
  `zoom` on the conversation container, which scales every descendant uniformly
  regardless of the renderer or its font-size utilities — the previous inline
  `font-size` had no effect because the transcript's text utilities set their own
  absolute `rem` sizes and ignored the inherited value.
- Chat history is now an elevated dropdown that floats over the conversation
  (rounded, shadowed, on `surface-container-highest`) and is dismissed by an
  outside press, instead of an inline block that pushed the conversation down with
  little contrast.
- Header/toolbar polish: a dedicated toolbar row groups the model picker and a
  segmented text-size control; the title bar keeps the conversation-level actions
  (history, new chat, close) with consistent hover affordances.

## 0.47.0

### Integrations panel: account identity, disconnect dialog, uniform tiles, platform logos

- **Breaking — `IntegrationConnection.account` removed.** The aspirational
  nested `account?: { identity?; displayName? }` field is replaced with the real
  platform-hub wire field `accountDisplay?: string | null`. The old shape was
  never populated in production. Migration: read `connection.accountDisplay`
  instead of `connection.account?.displayName`.
- Connected tiles now show which account is linked (`accountDisplay`) under the
  provider name.
- The disconnect control is an always-visible, labelled button that opens a
  confirmation dialog with a loading state and inline error; it is always
  dismissable, so a hung `onDisconnect` can no longer trap the user.
- Uniform tile sizing across breakpoints (fixed two-line label height, unified
  logo size).
- Provider logos resolve from the platform's ActivePieces source
  (`cdn.activepieces.com/pieces/<id>.png` plus pinned overrides), with a
  simpleicons slug and a monogram as fallbacks. Consumers under a strict CSP
  should allowlist `cdn.activepieces.com` (and `cdn.simpleicons.org`) under
  `img-src`; logos otherwise degrade to the monogram.

## 0.42.0

### Dashboard labeled rail: collapsible + polished expanded state

- `DashboardLayout`: the labeled rail (`labeledRail`) gains a discoverable
  collapse control (`RailCollapseToggle`) in the rail footer — a labeled
  "Collapse" row when expanded, an "Expand" chevron when collapsed. Shown only
  on the desktop rail; the mobile drawer is always labeled and does not collapse.
- New `defaultRailCollapsed` prop, forwarded to `SidebarProvider`, so a consumer
  can start on the compact icon rail (the choice then persists to localStorage).
  Defaults to expanded, so existing consumers are unaffected.
- Expanded-rail styling now matches `SidebarLayout`: a `px-2` nav gutter (no more
  edge-to-edge rows), an `items-stretch px-2` footer, a labeled profile row
  (`showDetails`), full-width separators, and a left-aligned logo.

## 0.37.1

### Dashboard labeled-rail nav alignment

- `DashboardLayout`: nav link items and the settings link on the labeled rail
  now render as full-width rows on the anchor (`RailButton asChild`), matching
  `SidebarLayout`. Previously they wrapped `<Link><RailButton/></Link>`, which
  left the anchor width-less inside the `items-center` rail nav — every item
  shrank to its label width and centered, so active and inactive items sat at
  different widths/offsets (visible misalignment / active-item offset). Removes
  the nested `<button>` inside the anchor at the same time. Fixes the sidebar
  misalignment reported on narrow/tall and standard desktop rails.

## 0.23.2

### Sidebar rail scroll + shared theme toggle

- `SidebarLayout` / rail: the rail nav now scrolls when there are more items
  than fit the viewport height, instead of compressing the items or pushing the
  profile footer off-screen. `SidebarRailNav` is `overflow-y-auto min-h-0`,
  `RailButton` is `shrink-0`, and the header/footer are pinned (`shrink-0`) — so
  the logo stays on top and the profile (settings / sign-out) stays reachable at
  the bottom on short screens.
- `SidebarLayout`: new `showThemeToggle` prop renders a compact light/dark
  switch (`RailThemeToggle`) in the rail footer beside the profile avatar,
  driven by the shared `useTheme` hook — so apps get one consistent theme
  control instead of hand-rolling their own. The footer shows the user's name
  only (the email stays in the profile dropdown) to leave room for the toggle.
  The toggle is SSR-safe (a `mounted` guard avoids a theme-dependent hydration
  mismatch).

## 0.23.1

### `assets` module

- `assets`: restores the asset-studio component set under the
  `@tangle-network/sandbox-ui/assets` entry point — `ApprovalQueue`,
  `AssetCard`, `AssetEditor`, `VariantCompare`, and the `EmailPreview` /
  `ImagePreview` / `VideoPreview` / `CopyPreview` previews — with the same API
  as 0.22.0. The marketing-asset domain types the components use are vendored
  into the module (`assets/types`), so the package takes no new runtime
  dependency.

## 0.23.0

### `SidebarLayout` (dashboard) + SSR-safe sidebar core

- `dashboard`: new `SidebarLayout` — a top-nav-less app shell built on the
  sidebar rail + slide-out panel, configured by data (nav items, panel
  content, profile/branding) so consumer apps don't hand-roll or re-style
  their own rail. Options: `railLabels` (labeled rail vs. 64px icon-only),
  `closePanelOnNavigate` (close a section-contextual panel on link nav),
  `hideBelow` (responsive hide), plus an account-section divider.
- `SidebarProvider`: optional controlled `panelOpen` / `onPanelOpenChange`.
  When provided the provider never touches `localStorage`, so SSR apps can
  seed the panel from a cookie and avoid the React 19 hydration mismatch that
  left a persisted-open panel stuck closed after reload. The uncontrolled
  `localStorage` path is unchanged.
- `SidebarProvider`: `switchMode` no longer nests `setState` inside the
  `setModeState` updater — fixes the same-mode double-toggle where React's
  eager-bailout ran the nested toggle twice and cancelled it.
- `RailButton`: new `asChild` (via `cloneElement`) renders the rail-button
  styling onto a child link, so nav items stay real anchors without copying
  the class recipe or nesting `<a><button>`. New configurable `railWidth`
  (default 64) backs the labeled rail.
- `ProfileAvatar`: new `showDetails` renders the name/email beside the avatar
  for a labeled rail footer.
- All new props are optional and default to existing behavior; `DashboardLayout`
  and the icon-only rail are unchanged.

## 0.22.1

The `0.22.0` version number was already taken on the registry, so the release
workflow could not publish it. This release ships the same dashboard additions
under a clean version.

### Dashboard

- `ResourceSnapshot` (`./dashboard`): compact panel stacking `ResourceMeter`
  rows for an at-a-glance CPU / memory / disk read, with loading and error
  states and an optional header action slot.
- `ActivityFeed` (`./dashboard`): newest-first list of timestamped activity
  items (commits, snapshots, lifecycle events) with relative times.
- `ResourceMeter` (`./dashboard`): new `valueLabel` override for readouts the
  `value{unit}/max{unit}` template can't express (e.g. byte sizes); bar fill
  clamped to `[0, 100]`. `ResourceSnapshotItem` carries optional `id` and
  `unit`, forwarded to the meter.

## 0.21.1

### Harness ↔ model compatibility + session locking (chat)

- `harness-model-compat` (`./chat`): policy table + pure helpers
  (`isModelCompatibleWithHarness`, `snapModelToHarness`,
  `snapHarnessToModel`, `modelProvider`). Native harnesses are
  vendor-locked (claude-code → Anthropic, codex → OpenAI); opencode is
  router-backed and runs anything.
- `AgentSessionControls` keeps the harness/model pair coherent:
  switching harness snaps an incompatible model to the harness's best
  catalog option (latest standard-frontier first); picking a model the
  harness can't run switches to the model's native harness.
- `AgentSessionHarnessControl.locked` + `lockReason`: a harness bound
  to an active chat session renders an inert lock trigger and filters
  the model catalog to compatible entries.

### Wizard design-system alignment

- ProvisioningWizard restyled to the shared dashboard idiom (standard
  cards, Input/Switch/Button primitives, compact sliders and step
  indicator). No prop or behavior changes.


## 0.21.0

### ProvisioningWizard: AI Agent step removed (breaking)

- The wizard is now Environment → Resources (→ Access). Agent harness,
  model, and system prompt are runtime concerns configured in the
  session chat, not at provisioning.
- `ProvisioningConfig` no longer has `modelTier` / `systemPrompt`.
- `ProvisioningWizardProps` no longer accepts `models`, `popular`,
  `defaultModel`, `onSetDefault`.
- The Advanced Options block (workspace name, driver, git URL, env
  vars, startup scripts, bare mode) moved into the Resources step.
- `TemplatePreset` no longer carries `systemPrompt`.

### Agent chat session controls (new)

- `AgentSessionControls` (`./chat`) — compact composer strip combining
  an agent-harness dropdown (canonical `HARNESS_OPTIONS`), the
  `ModelPicker` pill, and `ReasoningLevelPicker`. Sections render only
  when their control object is provided; `trailing` slot for token/cost
  meters.
- `SandboxWorkbench` `session.composerControls` — renders any node as a
  strip attached beneath the chat composer.
- `useSessionStream().send(text, options?)` — per-turn overrides
  (`agent`, `model {providerID, modelID}`, `system`,
  `reasoningEffort`) forwarded to the sidecar send-message endpoint.


## 0.17.0

### `TangleLoginButton` (auth) + `IntegrationsPanel` / `useIntegrations` (new `./integrations` subpath)

- `auth`: `TangleLoginButton` mirrors the GitHub button — redirects to a
  consumer-side endpoint (default `/auth/tangle`) that wraps
  `PlatformAuthClient.authorizeUrl` from
  `@tangle-network/agent-runtime/platform`. The existing GitHub /
  AuthHeader / UserMenu re-exports from `@tangle-network/ui/auth` are
  unchanged.
- `./integrations` (new subpath):
  - `IntegrationsPanel` — presentational. Catalog, connections,
    optional health map, `onConnect` / `onDisconnect` callbacks. One
    Card per provider; revoked connections fall back to the Connect
    button rather than masquerading as live; EmptyState handles "no
    providers" and "cold-load" states.
  - `useIntegrations({ apiBaseUrl })` — data hook against a thin REST
    shim the consumer mounts over `PlatformHubClient`: `GET catalog`,
    `GET connections`, `GET healthchecks`, `POST auth/start`, `DELETE
    connections/:id`. Healthchecks are best-effort; a 404 there does
    not fail the panel load. `connect()` redirects via
    `window.location.href`; `disconnect()` refreshes the connection
    list.
  - `types` mirror the platform's `/v1/integrations/*` response so the
    UI package has zero dependency on the server-side client.

## 0.16.2

### `SandboxTable` — action parity with `SandboxCard`

- The row's overflow button is now a real dropdown menu. Previously it
  was a plain click handler drawn with the `Code2` icon, which made it
  visually indistinguishable from the IDE quick-action button next to
  it (consumer-side bug, tangle-network/agent-dev-container#1190). The
  trigger now uses `MoreVertical`, opens a `DropdownMenu`, and exposes
  the same action set the cards view already had.
- Adds five new optional props mirroring `SandboxCard`: `onStop`,
  `onKeepAlive`, `onUsage`, `onHealth`, `onFork`. On running rows the
  menu renders Stop / Keep Alive → ─── → View Usage / Health Check
  → ─── → Fork → ─── → View Details. On resumable rows
  (`stopped`/`failed`/`hibernating`/`archived`) it renders Fork →
  ─── → View Details. On transitioning rows (`provisioning`/`creating`)
  it renders View Details only. Each item is gated on its callback
  being passed, and the trigger itself is hidden when no item would
  render.
- `onMore` is preserved as the "View Details" item inside the menu, so
  consumers that already pass it (e.g. for navigating to the sandbox
  detail page) keep working without any code change — the click just
  comes from a menu item instead of the (visually-broken) icon button.
- Quick-action icons (IDE / Terminal / SSH on running rows, the
  Resume / Wake Up pill on resumable rows) are unchanged.
- The Delete trash icon is unchanged. The component fires `onDelete`
  on the user's first click; consumers remain responsible for
  surfacing a confirmation step before invoking the destructive API.
- This is an additive change. No props were removed, renamed, or had
  their types narrowed.

## 0.16.1

### `SandboxTable` — surface a resume path for non-running rows

- The table now renders a dedicated Resume / "Wake Up" button for every
  non-running, non-transitioning row (`stopped`, `failed`, `hibernating`,
  `archived`). Previously only `hibernating` rows got a Wake action, so a
  sandbox auto-stopped by an idle timer had no visible affordance to
  start it again from the dashboard list.
- The `<tr>` body is now a keyboard-accessible button when there is a
  primary action to take. Running rows route the click to `onOpenIDE`;
  resumable rows route it to `onResume`. Action buttons stop event
  propagation so clicking the trash icon never doubles as a resume.
- Adds `onResume?: (id: string) => void` prop. `onWake` is kept for
  back-compat: when `onResume` is absent, a hibernating row still wires
  up its button to `onWake`. Non-hibernating statuses do **not** fall
  back to `onWake` — they were never part of `onWake`'s contract, so
  callers opt in to the new behavior by passing `onResume`.

## 0.16.0

### Breaking — root barrel narrows

- `@tangle-network/sandbox-ui` no longer re-exports the editor surface
  (`TiptapEditor`, `EditorToolbar`, `DocumentEditorPane`, `EditorProvider`,
  `CollaboratorsList`, the editor hooks `useEditorConnection` / `useYjsState`
  / `useAwareness` / `useCollaborators` / `useCollaboratorPresence` /
  `useDocumentChanges`, and their types) from the package root. The editor
  surface drags `@tiptap/*`, `yjs`, and `@hocuspocus/provider` type chains
  into the root entrypoint — specialized collaboration tooling, not generic
  primitives, and not paid for by consumers who don't use them.
- The `@tangle-network/sandbox-ui/editor` subpath is unchanged and is the
  canonical entrypoint for editor consumers.
- Migration:

  ```diff
  - import { TiptapEditor } from "@tangle-network/sandbox-ui";
  + import { TiptapEditor } from "@tangle-network/sandbox-ui/editor";
  ```

  `sed` recipe across a consumer tree:

  ```bash
  grep -rl '"@tangle-network/sandbox-ui"' src/ \
    | xargs sed -i '' -E \
        '/Tiptap|Editor|Collaborat|useYjs|useAwareness|DocumentEditor|ConnectionState/s|"@tangle-network/sandbox-ui"|"@tangle-network/sandbox-ui/editor"|g'
  ```

- No internal consumer in the tangle-ai monorepo is affected — verified that
  no file imports from the `@tangle-network/sandbox-ui` root barrel for any
  editor symbol.

## 0.15.4

### Breaking — `ModelPicker`
- The `presets` prop, the `ModelPreset` interface, and the built-in
  `Fast`/`Balanced`/`Best` defaults are removed. The previous matchers were
  OpenAI-biased (every chain started with a `gpt-5*` regex) and presented a
  fixed taxonomy that never reflected what users actually wanted.
- New `popular?: ReadonlyArray<string>` prop replaces it. Pass canonical
  model ids (`<provider>/<model>`); the picker resolves them against the
  loaded `models` list and renders them in a "Popular" section above the
  full provider-grouped list. Ids absent from the catalog are silently
  skipped, so a stable curation list is safe across catalog rotations.
- Migration: drop the `presets` prop and pass `popular={[...]}` with the
  ids you actually want surfaced. Curation is now the consumer's job.

### Added — `ProvisioningWizard`
- `popular?: ReadonlyArray<string>` — forwarded straight to `ModelPicker`.
- `defaultModel?: string | null` — the user's saved preferred model. Used
  as the initial `modelTier` when `defaultConfig.modelTier` isn't set, and
  as the next-best fallback when the current selection drops out of the
  loaded list. Resolution order: `defaultConfig.modelTier` → `defaultModel`
  → first available `popular` id → `models[0]`.
- `onSetDefault?: (modelId: string) => void` — when provided, the wizard
  renders a "Save as default" link beneath the picker. Persistence is the
  consumer's responsibility; the wizard only invokes the callback.

## 0.15.3

Fix: `ModelPicker`'s search input no longer loses focus after the first matching keystroke. `@radix-ui/react-dropdown-menu`'s Content runs WAI-ARIA menu typeahead on every character keydown that bubbles up — when the typed text matched a model's name, Radix called `setTimeout(() => match.focus())` and yanked focus off the search input. Printable keydowns now stop at the input; Escape (document-level capture listener), Tab, and arrow keys are unaffected.

## 0.15.2

`ProvisioningWizard` model selection now uses `ModelPicker` — search, provider grouping, presets, pricing, and context-length display in one component instead of a flat HTML `<select>`. The wizard's prop is `models: ModelInfo[]` (the wire-format payload from Tangle Router's `/v1/models`); the prior `modelOptions: ModelOption[]` API and the `ModelOption` export are removed. Adds a `triggerClassName` prop on `ModelPicker` so callers can size the trigger to match surrounding form fields.

## 0.15.1

Republish of 0.15.0 — the 0.15.0 release pipeline silently skipped publish due to `HEAD~1`-diff fragility when the merge commit's parent already carried the bumped version. Contents identical to 0.15.0; this version exists so npm consumers can install the re-export bridge work from PR #36.

## 0.15.0

### Changed
- Source tree slimmed: ~104 files moved to `@tangle-network/ui@^1.0.1`. Public exports unchanged — every name still resolves; types forward transitively. New peer dep: `@tangle-network/ui@^1.0.1`. `@tangle-network/brand` peer bumped to `^0.3.0`.

### Re-exports kept indefinitely
No deprecation timeline. Migration is opt-in.

### Migration recipe (optional)
Consumers wishing to flip imports to the more truthful path:

    pnpm add @tangle-network/ui

    sed -i '' \
      -e 's|@tangle-network/sandbox-ui/primitives|@tangle-network/ui/primitives|g' \
      -e 's|@tangle-network/sandbox-ui/chat|@tangle-network/ui/chat|g' \
      -e 's|@tangle-network/sandbox-ui/run|@tangle-network/ui/run|g' \
      -e 's|@tangle-network/sandbox-ui/files|@tangle-network/ui/files|g' \
      -e 's|@tangle-network/sandbox-ui/editor|@tangle-network/ui/editor|g' \
      -e 's|@tangle-network/sandbox-ui/markdown|@tangle-network/ui/markdown|g' \
      -e 's|@tangle-network/sandbox-ui/auth|@tangle-network/ui/auth|g' \
      -e 's|@tangle-network/sandbox-ui/openui|@tangle-network/ui/openui|g' \
      -e 's|@tangle-network/sandbox-ui/utils|@tangle-network/ui/utils|g' \
      $(grep -rl '@tangle-network/sandbox-ui/' src/ 2>/dev/null)

DO NOT migrate: `dashboard`, `workspace`, `pages`, `terminal`, `hooks` (partial), `stores` (partial), `types` (partial). Those remain genuinely sandbox-ui surfaces.

## 0.14.0

### New: WebSocket transport for `usePtySession` (with HTTP+SSE fallback)

`usePtySession` (the hook that powers `<TerminalView>`) now opens a WebSocket against `${apiUrl}/terminals/:id/ws` for terminal I/O. Keystrokes flow as binary frames, server output as text frames, and resize as a small JSON control frame. The HTTP+SSE path (`POST /input` + `GET /stream`) is preserved as a fallback so the hook keeps working against backends that don't yet ship the WS endpoint, and against environments where `WebSocket` is unavailable.

- **Why**: the previous HTTP+SSE flow paid a per-keystroke round-trip from browser → edge → orchestrator → sidecar → back. Through Cloudflare that's typically 150–400 ms each direction; users reported "seconds of typing latency" against busy backends. WS collapses the chain onto a single persistent socket.
- **No `apiUrl`/`token` API changes.** Consumers don't need to do anything to opt in; the hook tries WS first and falls back transparently if the upgrade doesn't open within 1.5 s.
- **The HTTP+SSE input-coalescing contract is preserved on the WS path.** `sendCommand`'s drain loop still serializes one dispatch at a time and coalesces keystrokes that arrive while a send is in flight — same ordering guarantees, fewer round-trips.

### Bearer auth migrates from URL query to `Sec-WebSocket-Protocol` (security)

The hook used to put the bearer token in the WebSocket URL query string (`wss://…?token=…`). That value shows up in edge-proxy access logs, browser DevTools network panels, referrer headers on internal links, and log-aggregation systems. The token now rides in the `Sec-WebSocket-Protocol` request header instead, base64url-encoded into a `bearer.<encoded>` value (RFC 7230's `token` grammar excludes `+`/`/`/`=`).

- **Non-disruptive against backends that don't consume the subprotocol.** Per RFC 6455 §4.2.2, an unrecognized offered subprotocol is silently dropped from the response and the connection still establishes. Same-origin browser users continue to authenticate via session cookie at the edge.
- **Backends opting in** to read the bearer subprotocol should: strip `bearer.` prefix → pad to base64 length and swap `-`/`_` for `+`/`/` → `atob` → validate as the bearer value. The matching decoder lives in the agent-dev-container CF Worker / orchestrator chain.
- **`Authorization: Bearer …`** is unchanged on REST calls (POST /terminals, PATCH, DELETE).

### New: GPU rendering via `@xterm/addon-webgl` (optional peer)

`<TerminalView>` now loads `@xterm/addon-webgl` to render glyphs on the GPU. xterm's DOM/canvas renderer is the fallback in three cases: the addon throws on construction (no WebGL context, headless test env), context loss fires later (the addon disposes itself, xterm reverts), or the package is not installed at all.

- **New optional peerDependency: `@xterm/addon-webgl: ^0.19.0`.** Listed under `peerDependenciesMeta.optional`; the `<TerminalView>` module loads it via dynamic `import()` so a consumer who doesn't install it gets a working terminal with the default renderer instead of a module-load crash.
- **Build externalization**: the addon is in tsup's `external` list alongside the other xterm peers. Without that fix the build was bundling the full WebGL addon (~50 KB) into `dist/terminal.js`. After the fix, `dist/terminal.js` dropped from ~162 KB to ~6 KB.
- **`@xterm/addon-fit`, `@xterm/addon-web-links`, `@xterm/xterm`** stay required peers — the terminal can't function without them.

### New: per-frame output coalescing in `<TerminalView>`

PTY output chunks accumulate into a per-frame buffer and flush in a single `xterm.write` per `requestAnimationFrame`. Bursty streams (`ls /usr/bin`, `tail -f`, log dumps) drive the xterm parser once per frame instead of N times, and the renderer schedules one paint aligned to the display refresh.

### Why this whole shape

The latency-driver was the per-keystroke HTTP RTT — that's why the WS transport is the headline change. The WebGL addon and RAF coalescing are paint-side wins that round out the experience under heavy output. The auth-channel move was a related concern surfaced during review of the WS work and is shipped together so the security posture lands with the new transport, not after.

## 0.13.0

### Breaking (build / install)

- **Design tokens now consumed from `@tangle-network/brand`** — single source of truth across every Tangle app. `src/styles/tokens.css` (492 LOC, byte-identical to brand's) is deleted; `src/styles/globals.css` now does `@import "@tangle-network/brand/styles/tokens.css"`. The build pipeline (`scripts/copy-styles.mjs`) resolves brand's `tokens.css` via Node package-exports and copies it to `dist/tokens.css`, so consumers that hit `@tangle-network/sandbox-ui/tokens.css` directly (e.g. the blueprint-agent SCSS bridge) keep working unchanged.
- **New required peerDependency: `@tangle-network/brand: ^0.2.0`.** Consumers must add it to their direct deps. pnpm auto-installs peers; npm/yarn users may need to install it explicitly.
- **`postcss-import` added as a devDep** to resolve the bare-specifier `@import` for brand's tokens; runs before Tailwind v4's plugin (`filter` skips `@import "tailwindcss"` so Tailwind still owns its own resolution).

### Why

`@tangle-network/brand` was extracted from sandbox-ui as the single source of truth for design tokens. Until now sandbox-ui still kept a local copy and diverged by chance only — any drift would have silently broken downstream apps that pull tokens from either package. This release closes the loop: brand changes propagate via npm bumps; sandbox-ui re-ships brand's bytes verbatim.

## 0.10.9

### Breaking (behavior)

- **Stopped bundling Google Fonts via CSS `@import url(...)`**: `src/styles/globals.css` no longer emits `@import url("https://fonts.googleapis.com/css2?family=Geist...")`. Consumers must load the font families sandbox-ui references (Geist, Geist Mono, Outfit, Manrope, Inter) themselves — either via `@fontsource/*` packages or an HTML `<link>`. See README "Fonts".
- **Why this changed**: a URL `@import` inside a library CSS file is only spec-valid when the file is loaded as a top-level stylesheet. If a consumer does `@import "@tangle-network/sandbox-ui/globals.css"` from their own CSS (a CSS chain import), PostCSS inlines our file verbatim at that position; any `@import url(...)` in our file then lands after the consumer's preceding rules, which the CSS spec disallows, and PostCSS rejects the build with "@import must precede all other statements". The failure surfaces in the consumer's Vite/webpack output as a blank page. The 0.10.6 validator enforced correct ordering *within* our single built file — it could not and did not protect consumers who chain-imported the file.
- **Migration**: If your app relied on sandbox-ui to fetch these fonts for you, add them yourself. Example:
  ```html
  <!-- index.html -->
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@300;400;500;600;700&family=Geist+Mono:wght@400;500;600&family=Outfit:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700&display=swap" />
  ```
  Or, for self-hosted: `npm install @fontsource/geist-sans @fontsource/geist-mono @fontsource/outfit @fontsource/manrope @fontsource/inter` and import the weights you need from your app entry.

### Fixes

- **Validator inverted**: `scripts/validate-built-css.mjs` now *forbids* any URL `@import` in the built output, catching at the library's build boundary the exact pattern that failed for downstream consumers. Tests updated.

## 0.10.7

### Fixes

- **Provisioning wizard sliders — labelled max is now reachable (#738)**: HTML range inputs snap the thumb to `min + k*step`, so the labelled `max` is only selectable when `(max − min)` is a whole multiple of `step`. When team/plan limits trimmed the max off the step grid (e.g. `STORAGE_MIN=20`, plan `storageMaxGB=50`, `STORAGE_STEP=8` → thumb capped at 44 instead of 50), users could not select the exact limit the UI advertised. Added `alignSliderStep(min, max, desiredStep)` that shrinks the step to the largest divisor of `(max − min)` not exceeding `desiredStep`, preserving the caller's granularity — integer steps stay integer (RAM, storage), and CPU's 0.5 step stays on one-decimal values via a ×10 scaling pass to avoid float-modulo quirks. CPU, RAM, and storage sliders now route their min/max through the helper, so the thumb can reach both endpoints. The min side was never blocked (HTML anchors the grid to `min`); this fix closes the max side.
- **Seeded values now land on the new step grid**: When a saved `defaultConfig`, a preset, or the template-reset button seeds the sliders with a number that was on-grid under a different plan's step (e.g. `storageGB=28` on the old step-8 grid, loaded under a tighter plan whose aligned step is 6), React state held the off-grid value while the browser painted the thumb at the nearest stop — the on-screen reading and the state disagreed until the user dragged. Added `snapSliderValue(value, min, max, step)` and ran every seed site through it (initial `useState`, the limit-change effect, `applyPreset`, reset button), so state and paint stay in lock-step.
- **Regression coverage**: Added unit tests for `alignSliderStep` (identity when already aligned, divisor search, equal-bounds, zero/negative guards) and for `snapSliderValue` (on-grid pass-through, nearest-stop rounding, clamp-before-snap, 0.5-step float stability, non-finite/zero-step fallbacks), plus an integration test that mounts the wizard with the original #738 plan limits and asserts the rendered `step` attribute divides `(max − min)`.

## 0.10.6

### Fixes

- **`dist/globals.css` CSS spec compliance**: moved the Google Fonts `@import url("https://fonts.googleapis.com/...")` to the top of `src/styles/globals.css`, ahead of `@import "./tokens.css"` and `@import "tailwindcss"`. PostCSS inlines both of those during build, which previously pushed the Google Fonts `@import` to ~line 406 of the built CSS — after real rules — and the CSS spec mandates `@import` must precede all statements except `@charset`/empty `@layer`. Downstream bundlers (Vite, webpack) were emitting a warning and dropping the `@import`, so Geist/Geist Mono/Outfit/Manrope/Inter were not actually being fetched in consumers that relied on this library to load them.
- **Build-time regression guard**: `scripts/copy-styles.mjs` now fails the build if the built `globals.css` doesn't have the Google Fonts `@import` at the top, preventing the ordering from silently regressing in future edits.

> Versions 0.10.0–0.10.5 were published without changelog entries.

## 0.9.0

> Versions 0.5.0–0.8.4 were published without changelog entries.

### Breaking Changes

- **Themes removed**: `ocean`, `ember`, `forest`, `dawn`, `operator`, `builder`, and `consumer` themes have been removed. Only the default dark theme and `vault` (light) remain. The `theme` prop on `WorkspaceLayout` now accepts `"vault"` only.
- **`ProvisioningConfig.startupScriptIds`**: New optional field added to the exported interface. Existing code is unaffected since the field is optional.

### New Components

| Component | Subpath | Purpose |
|---|---|---|
| `StartupScriptsPage` | `/pages` | Full CRUD page for managing sandbox startup scripts |
| `PromoBanner` | `/dashboard` | Themed promotional banner with CTA button |
| `InfoPanel` | `/dashboard` | Themed info card for stats rows |



### Improvements

- **Pricing page**: Added eyebrow prop, FAQ section, billing period toggle.
- **Provisioning wizard**: Startup scripts integration, deploy error feedback, load error surfacing, `maxLength` on name/prompt inputs, runtime driver validation.
- **Secrets page**: Redesigned with stats row, `InfoPanel` integration, race-safe data loading via generation counter, `showSpinner` parameter to avoid flash on mutation refresh.
- **Design tokens**: Added `--btn-primary-text`, `--brand-strong-text`, `--brand-strong-text-muted`, `--brand-strong-text-dim` tokens for WCAG-compliant text on themed backgrounds.
- **Card variants**: Restored visual distinctions for `elevated`, `glass`, and `sandbox` card variants.
- **Accessibility**: `aria-label` on script action buttons, `aria-hidden` on decorative SVGs, touch-visible action buttons on mobile.
- **Consistent styling**: All primary buttons use `--btn-primary-bg`/`--btn-primary-hover`/`--btn-primary-text` tokens. `font-display` Tailwind utility used consistently instead of `font-[var(--font-display)]`.
- **Test coverage**: Added test suites for `StartupScriptsPage`, `SecretsPage`, `PromoBanner`, `InfoPanel`, `ProvisioningWizard`, and `WorkspaceLayout` (59 tests total).

## 0.4.0

### Breaking Changes

- **Sidebar rewrite**: `AppSidebar` and its types (`SidebarNavItem`, `SidebarSandbox`) are removed. Replaced with composable Rail + Panel primitives (see [docs/sidebar.md](./docs/sidebar.md)).
- **DashboardLayout**: Props `sandboxName`, `sandboxLabel` removed. New props: `modeItems`, `panels`, `defaultPanelOpen`, `defaultMode`, `railFooter`, `profileMenuItems`.
- **User avatar** moved from top nav bar to the sidebar rail footer.

### New Components

| Component | Subpath | Purpose |
|---|---|---|
| `Sidebar` | `/dashboard` | Root sidebar container (width animation, hide support) |
| `SidebarRail` | `/dashboard` | 64px always-visible icon strip |
| `SidebarRailHeader` | `/dashboard` | Top of rail (logo slot) |
| `SidebarRailNav` | `/dashboard` | Middle of rail (flex-1 nav area) |
| `SidebarRailFooter` | `/dashboard` | Bottom of rail (settings, theme, profile) |
| `SidebarPanel` | `/dashboard` | 260px slide-out content panel |
| `SidebarPanelHeader` | `/dashboard` | Panel title bar |
| `SidebarPanelContent` | `/dashboard` | Scrollable panel body |
| `SidebarContent` | `/dashboard` | Main content area with auto margin-left |
| `RailButton` | `/dashboard` | Icon button with badge and tooltip |
| `RailModeButton` | `/dashboard` | RailButton wired to `switchMode()` |
| `RailSeparator` | `/dashboard` | Horizontal divider in the rail |
| `ProfileAvatar` | `/dashboard` | Avatar button + dropdown menu |
| `SidebarProvider` | `/dashboard` | Context provider for sidebar state |
| `useSidebar` | `/dashboard` | Hook: `panelOpen`, `mode`, `switchMode`, `hidden`, `contentMargin` |

### New Constants

- `SIDEBAR_RAIL_WIDTH` (64px)
- `SIDEBAR_PANEL_WIDTH` (260px)
- `SIDEBAR_TOTAL_WIDTH` (324px)

### Migration

Replace `<AppSidebar navItems={...} />` with composable primitives:

```tsx
<SidebarProvider>
  <Sidebar>
    <SidebarRail>
      <SidebarRailHeader>{/* logo */}</SidebarRailHeader>
      <SidebarRailNav>{/* RailButton / RailModeButton */}</SidebarRailNav>
      <SidebarRailFooter>{/* settings, profile */}</SidebarRailFooter>
    </SidebarRail>
    <SidebarPanel>{/* panel content */}</SidebarPanel>
  </Sidebar>
  <SidebarContent>{/* page content */}</SidebarContent>
</SidebarProvider>
```

Or use `DashboardLayout` as a convenience wrapper with the new `modeItems` and `panels` props.
