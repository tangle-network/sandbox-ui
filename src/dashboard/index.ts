export {
  Sidebar,
  SidebarRail,
  SidebarRailNav,
  SidebarRailFooter,
  SidebarPanel,
  SidebarPanelHeader,
  SidebarPanelContent,
  SidebarContent,
  RailHeader,
  RailButton,
  RailFlyout,
  RailExpandable,
  RailModeButton,
  RailSeparator,
  ProfileAvatar,
  type SidebarProps,
  type SidebarRailProps,
  type SidebarRailNavProps,
  type SidebarRailFooterProps,
  type SidebarPanelProps,
  type SidebarPanelHeaderProps,
  type SidebarPanelContentProps,
  type SidebarContentProps,
  type RailHeaderProps,
  type RailButtonProps,
  type RailFlyoutProps,
  type RailExpandableProps,
  type RailExpandableSubItem,
  type RailModeButtonProps,
  type RailSeparatorProps,
  type ProfileAvatarProps,
  type SidebarUser,
  type ThemeMode,
  type AppearanceController,
} from "./app-sidebar";
export type { GitCommitData, GitStatusData, McpServer, ProcessInfo } from "./sandbox-readings";
export { RailTooltip, type RailTooltipProps } from "./rail-tooltip";
export {
  SidebarProvider,
  useSidebar,
  SIDEBAR_RAIL_WIDTH,
  SIDEBAR_RAIL_LABELED_WIDTH,
  SIDEBAR_PANEL_WIDTH,
  SIDEBAR_TOTAL_WIDTH,
  SIDEBAR_MOBILE_WIDTH,
  type SidebarProviderProps,
} from "./sidebar-context";
export {
  OutOfCreditsModal,
  type OutOfCreditsModalProps,
  parseInsufficientBalance,
  type InsufficientBalance,
  INSUFFICIENT_BALANCE_CODE,
} from "./out-of-credits";
export {
  SANDBOX_STATUS,
  sandboxStatus,
  SandboxStatusPill,
  type SandboxStatus,
  type SandboxStatusPillProps,
} from "./sandbox-status";
export {
  BackendSelector,
  type BackendSelectorProps,
  type Backend,
} from "./backend-selector";
export {
  HarnessPicker,
  HARNESS_OPTIONS,
  chatCapableHarnesses,
  type HarnessPickerProps,
  type HarnessType,
} from "./harness-picker";
export {
  HarnessLogo,
  HARNESS_BRAND,
  type HarnessBrand,
  type HarnessLogoProps,
} from "./harness-logo";
export { SeatMark, type SeatMarkProps } from "./seat-mark";
export {
  canonicalModelId,
  type ModelInfo,
  // The model's brand mark, so any surface that knows a model id — a workflow
  // node, a run header — shows the same glyph the model picker does instead of
  // re-deriving one. A caller holds a model STRING, so `modelBrandFor` is the
  // whole surface; the brand table, its keys, and the ModelInfo-shaped resolver
  // behind it stay internal.
  ModelBrandStack,
  modelBrandFor,
  ProviderMark,
  type ModelBrandIdentity,
} from "../lib/model-brand";
export {
  BillingDashboard,
  type BillingDashboardProps,
  type BillingSubscription,
  type BillingBalance,
  type BillingUsage,
} from "./billing-dashboard";
export {
  DashboardLayout,
  type DashboardLayoutProps,
  type DashboardUser,
  type NavItem,
  type ProductVariant,
} from "./dashboard-layout";
export {
  SidebarLayout,
  type SidebarLayoutProps,
  type SidebarLayoutNavItem,
  type SidebarLayoutFlyoutItem,
} from "./sidebar-layout";
export {
  MetricAreaChart,
  type MetricAreaChartProps,
  type MetricChartPoint,
  type MetricChartTone,
} from "./metric-area-chart";
export {
  UsageChart,
  type UsageChartProps,
  type UsageDataPoint,
} from "./usage-chart";
export {
  SnapshotList,
  type SnapshotListProps,
  type SnapshotInfo as DashboardSnapshotInfo,
} from "./snapshot-list";
export {
  SandboxPageShell,
  DashboardPageHeader,
  type SandboxPageShellProps,
  type DashboardPageHeaderProps,
} from "./page-layout";
