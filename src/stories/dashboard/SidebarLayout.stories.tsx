import type { Meta, StoryObj } from "@storybook/react"
import { useState } from "react"
import {
  CheckCircle,
  ChevronsUpDown,
  CirclePlus,
  FolderOpen,
  History,
  LayoutGrid,
  MoreHorizontal,
  Plug,
  Sparkles,
  Terminal,
  Wallet,
} from "lucide-react"
import { RailButton } from "../../dashboard/app-sidebar"
import { useSidebar } from "../../dashboard/sidebar-context"
import { SidebarLayout, type SidebarLayoutNavItem } from "../../dashboard/sidebar-layout"
import { ShellHeader } from "../../workspace/shell-header"
import { WorkspaceLayout } from "../../workspace/workspace-layout"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "../../primitives"

/**
 * The app shell four Tangle agent products render. Stories exist mainly to pin
 * the RESPONSIVE contract: below `hideBelow` the rail is `display:none`, and
 * the mobile bar + section drawer are what stand in for it. Before the drawer,
 * that breakpoint simply deleted every destination on a phone.
 */
const NAV: SidebarLayoutNavItem[] = [
  { id: "new", icon: CirclePlus, label: "New", href: "/chat/new", variant: "primary" },
  { id: "vault", icon: FolderOpen, label: "Vault", description: "Files, evidence and deliverables saved by your agents. Open a document to review what was produced.", href: "/vault" },
  { id: "board", icon: LayoutGrid, label: "Board", href: "/board" },
  { id: "approvals", icon: CheckCircle, label: "Approvals", href: "/approvals", badge: 3 },
  { id: "integrations", icon: Plug, label: "Integrations", href: "/integrations" },
  { id: "terminal", icon: Terminal, label: "Terminal", href: "/terminal" },
  {
    id: "history",
    icon: History,
    label: "History",
    href: "/history",
    expandable: true,
    defaultOpen: true,
    subItems: [
      { id: "t1", label: "Q3 competitor teardown", href: "/chat/t1" },
      { id: "t2", label: "Pricing page rewrite", href: "/chat/t2", unread: true },
      { id: "t3", label: "Lifecycle email sequence", href: "/chat/t3" },
    ],
    emptyLabel: "No chats yet",
  },
]

const meta = {
  title: "Dashboard/SidebarLayout",
  component: SidebarLayout,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof SidebarLayout>

export default meta
type Story = StoryObj<typeof meta>

const Body = () => (
  <div className="flex min-h-0 flex-1 flex-col items-center justify-center p-6">
    <h1 className="text-2xl font-medium text-foreground">What do you want to work on?</h1>
  </div>
)

const base = {
  navItems: NAV,
  activeId: "vault",
  railLabels: true,
  hideBelow: "lg",
  logo: <span className="text-sm font-semibold text-foreground">Agent</span>,
  logoHref: "/",
  user: { name: "Demo User", email: "demo@example.com" },
  onLogout: () => {},
  appearance: { value: "system", onChange: () => {} },
  contentClassName: "flex h-screen flex-col overflow-hidden",
  children: <Body />,
} satisfies Partial<React.ComponentProps<typeof SidebarLayout>>

/** A footer picker row; collapsed, it is an icon whose tooltip carries the label. */
function FooterPicker() {
  const { railCollapsed } = useSidebar()
  return (
    <DropdownMenu modal={false}>
      <RailButton icon={Wallet} label="Northwind Research Collective" description={railCollapsed ? "$11.36" : undefined} showLabel={!railCollapsed} trailing={<>$11.36<ChevronsUpDown className="size-4" /></>} asChild>
        <DropdownMenuTrigger />
      </RailButton>
      <DropdownMenuContent side="top" align="start">
        <DropdownMenuRadioGroup value="team">
          <DropdownMenuRadioItem value="personal">Personal</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="team">Northwind Research Collective</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        {/* A router link: it navigates in place, so it prevents the document navigation. */}
        <DropdownMenuItem asChild>
          <a href="#billing" onClick={(event) => event.preventDefault()}>Billing</a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Close History in the phone drawer, dismiss it and reopen. The choice follows the reader to desktop. */
export const ControlledDisclosure: Story = {
  args: base,
  render: function Controlled(args) {
    const [open, onOpenChange] = useState(true)
    const navItems = NAV.map(item => item.id === "history" ? { ...item, open, onOpenChange } : item)
    return <SidebarLayout {...args} navItems={navItems} />
  },
}

/**
 * Desktop: the labeled rail. Its footer row is a `RailButton` menu trigger whose
 * `trailing` holds a value and a chevron, so a picker reads as one more rail row.
 */
export const Desktop: Story = {
  args: { ...base, railFooter: <FooterPicker /> },
  parameters: { viewport: { defaultViewport: "responsive" } },
}

/** Expanded app and history groups share the same child-row sizing. */
export const ExpandableGroups: Story = {
  args: {
    ...base,
    activeId: "apps",
    navItems: [
      {
        id: "apps",
        icon: LayoutGrid,
        label: "Apps",
        href: "/apps",
        expandable: true,
        defaultOpen: true,
        subActiveIds: ["app"],
        subItems: [{ id: "app", label: "Sample app", href: "/apps/sample" }],
      },
      {
        id: "history",
        icon: History,
        label: "History",
        href: "/history",
        expandable: true,
        defaultOpen: true,
        subItems: [
          { id: "chat", label: "Recent chat", href: "/chat/recent", isLoading: true },
          { id: "audit2", label: "Review quarterly retention estimates", detail: "12 Dec · 14:20 UTC", href: "/chat/audit2", unread: true },
          { id: "audit1", label: "Review quarterly retention estimates", detail: "11 Dec · 09:35 UTC", href: "/chat/audit1" },
          { id: "all", label: "View all chats", href: "/history", emphasis: true },
        ],
      },
    ],
  },
}

/**
 * Recent chats as a flush group: a plain heading, each row's state in the nav icons' column (an ink dot when something
 * waits on the person, with its reason below; a turning ring while work runs; a bold title for a result not yet
 * opened), neutral selection, and the light-tint primary action.
 */
export const RecentGroup: Story = {
  args: {
    ...base,
    activeId: undefined,
    navItems: [
      { id: "new", icon: CirclePlus, label: "New chat", href: "/chat/new", variant: "primary" },
      { id: "board", icon: LayoutGrid, label: "Board", href: "/board" },
      { id: "approvals", icon: CheckCircle, label: "Approvals", href: "/approvals" },
      {
        id: "recent",
        icon: History,
        label: "Recent",
        href: "/history",
        expandable: true,
        presentation: "group",
        subActiveIds: ["c3"],
        subItems: [
          { id: "c1", label: "Replicate the heat-transfer benchmark", detail: "Stopped at its $1 cap", status: "attention", href: "/chat/c1" },
          { id: "c2", label: "Chips as money in small groups", status: "running", href: "/chat/c2" },
          { id: "c3", label: "A walk through the lab", href: "/chat/c3" },
          { id: "c4", label: "Pricing page rewrite", unread: true, href: "/chat/c4" },
          { id: "all", label: "All chats", href: "/history", emphasis: true },
        ],
      },
    ],
  },
}

/**
 * Phone. The rail is hidden by `hideBelow`, so the bar's menu button is the
 * ONLY way into Vault / Board / Approvals / History / Terminal.
 */
export const Mobile: Story = {
  args: base,
  globals: { viewport: { value: "mobile2", isRotated: false } },
}

/** Phone with a docked panel — on a phone it stacks into the same drawer. */
export const MobileWithPanel: Story = {
  args: {
    ...base,
    panel: (
      <div className="p-2 text-sm text-muted-foreground">Thread list panel content</div>
    ),
  },
  globals: { viewport: { value: "mobile2", isRotated: false } },
}

const WORKFLOWS = Array.from({ length: 24 }, (_, i) => `Weekly digest ${i + 1}`)

/**
 * Phone with an assistant button in `mobileBarActions`: it sits in the bar
 * before the account avatar and scrolls away with the bar, so it never floats
 * over a row's controls the way a fixed button does.
 */
export const MobileWithBarActions: Story = {
  args: {
    ...base,
    contentClassName: "h-screen overflow-y-auto",
    mobileBarActions: (
      <button
        type="button"
        aria-label="Open assistant"
        className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-[var(--accent-surface-soft)] hover:text-foreground"
      >
        <Sparkles className="size-5" />
      </button>
    ),
    children: (
      <ul className="divide-y divide-[var(--md3-outline-variant)] px-4">
        {WORKFLOWS.map((name) => (
          <li key={name} className="flex h-14 items-center gap-3 text-sm text-foreground">
            <span className="min-w-0 flex-1 truncate">{name}</span>
            <span className="text-xs text-muted-foreground">On</span>
            <button type="button" aria-label={`More for ${name}`} className="flex size-9 items-center justify-center rounded-lg text-muted-foreground">
              <MoreHorizontal className="size-4" />
            </button>
          </li>
        ))}
      </ul>
    ),
  },
  globals: { viewport: { value: "mobile2", isRotated: false } },
}

/**
 * A workspace menu whose `open` the product owns, as Hospitality's switcher
 * does. The shell must mount it once, or one click opens one menu per copy.
 */
function ControlledHeaderMenu() {
  const [open, setOpen] = useState(false)
  const header = (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button type="button" className="min-w-0 truncate rounded-lg px-2 py-1 text-sm font-semibold text-foreground">
          ReCenter
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem>ReCenter</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setOpen(false)}>Create workspace</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
  return <SidebarLayout {...base} railHeaderContent={header} />
}

export const ControlledHeaderMenuStory: Story = {
  name: "Controlled header menu",
  args: base,
  render: () => <ControlledHeaderMenu />,
}

/**
 * The shell with an inset conversation pane and a flat page header beside the
 * rail: every header row is a `ShellHeader`, so each bottom divider lands on the
 * rail's first divider. `tests/visual/shell-header-alignment.spec.mjs` measures it.
 */
export const ShellHeaderAlignment: Story = {
  args: {
    ...base,
    children: (
      <WorkspaceLayout
        surface="inset"
        className="min-h-0 flex-1"
        center={<div className="p-6 text-sm text-muted-foreground">Conversation</div>}
        centerHeader={<span className="px-2 text-sm font-medium text-foreground">Luz confirms the 3 pm massage for Villa 4, long title that must truncate inside the row</span>}
        right={<div className="p-4 text-sm">Files</div>}
        rightHeader={<span className="px-2 text-sm font-medium">Files</span>}
        rightOpenLabel="Open workspace tools"
        rightCloseLabel="Close workspace tools"
        defaultRightOpen
      />
    ),
  },
}

/** A flat page beside the rail: the page header is a `ShellHeader`, never a local height. */
export const ShellHeaderAlignmentPage: Story = {
  args: {
    ...base,
    children: (
      <div className="flex min-h-0 flex-1 flex-col">
        <ShellHeader as="header" data-testid="page-header" className="h-24 min-h-24 px-6" style={{ height: 96 }}>
          <h1 className="text-base font-semibold text-foreground">Messages</h1>
        </ShellHeader>
        <Body />
      </div>
    ),
  },
}
