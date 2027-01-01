import type { Meta, StoryObj } from '@storybook/react'
import { SANDBOX_STATUS, SandboxStatusPill, type SandboxStatus } from '../../dashboard/sandbox-status'

const meta: Meta<typeof SandboxStatusPill> = {
  title: 'Dashboard/SandboxStatusPill',
  component: SandboxStatusPill,
  parameters: { layout: 'padded' },
}

export default meta
type Story = StoryObj<typeof SandboxStatusPill>

export const EveryStatus: Story = {
  render: () => (
    <ul className="flex flex-wrap gap-3 rounded-lg bg-background p-4" aria-label="Sandbox statuses">
      {(Object.keys(SANDBOX_STATUS) as SandboxStatus[]).map((status) => (
        <li key={status}><SandboxStatusPill status={status} bare /></li>
      ))}
    </ul>
  ),
}
