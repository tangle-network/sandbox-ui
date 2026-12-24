export { SandboxArtifactPane } from "./sandbox-artifact-pane"
export { ChangesPane } from "./changes-pane"
export type {
  ArtifactView,
  SandboxArtifact,
  SandboxArtifactTerminal,
  SandboxArtifactPaneProps,
  ChangedFile,
  ChangesPaneProps,
} from "./types"

// Composable building blocks — exported for hosts that want to assemble a
// custom workbench from the same parts.
export { PillTabs, type PillTabItem, type PillTabsProps } from "./pill-tabs"
export { PanelHeader, GitStatusBadge, DiffStatsBadge, type PanelHeaderProps } from "./panel-header"
export { FileBreadcrumb, type FileBreadcrumbProps } from "./file-breadcrumb"
export { CodeView, type CodeViewProps, type CodeViewState } from "./code-view"
export { JsonView, type JsonViewProps } from "./json-view"
export { DiffView, type DiffViewProps } from "./diff-view"
export { PreviewView, type PreviewViewProps } from "./preview-view"
export { EmbeddedAppView, type EmbeddedApp, type EmbeddedAppViewProps } from "./embedded-app-view"
export type { PreviewReadiness, PreviewAccess } from "./preview-policy"
export { CodeSurface, CODE_THEME, type CodeSurfaceProps } from "./syntax"
export { computeDiffStats, buildUnifiedPatch, type DiffStats } from "./diff-utils"
export { NetworkWall, NetworkWallMini, type NetworkWallMiniProps, type NetworkWallProps } from "./network-wall"
export {
  DEVELOPER_HOSTS,
  describeNetworkPolicy,
  networkPolicyPatch,
  reachesHost,
  sameNetworkPolicy,
  type NetworkCheck,
  type NetworkPolicy,
  type NetworkRequest,
  type NetworkRow,
} from "./network-rules"
