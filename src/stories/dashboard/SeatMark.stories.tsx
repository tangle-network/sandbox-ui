import type { Meta, StoryObj } from '@storybook/react'
import { SeatMark } from '../../dashboard/seat-mark'

const meta = {
  title: 'Dashboard/SeatMark',
  component: SeatMark,
  args: { harness: 'opencode', model: 'zai/glm-5.3', effort: 'xhigh' },
  parameters: { layout: 'centered' },
} satisfies Meta<typeof SeatMark>

export default meta
type Story = StoryObj<typeof meta>

export const StandaloneAndInPill: Story = {
  render: (args) => (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-border bg-card p-4">
      <SeatMark {...args} />
      <SeatMark harness="claude-code" model="anthropic/claude-sonnet-4-5" size="md" />
      <div className="w-28"><SeatMark harness="codex" marks="model" model="openai/gpt-6.1" effort="ultracode" /></div>
      <span className="inline-flex rounded-full border border-border bg-background py-1"><SeatMark {...args} /></span>
    </div>
  ),
}

export const AgentIdentity: Story = {
  render: () => (
    <div className="flex flex-col items-start gap-3 rounded-lg bg-card p-4">
      <SeatMark harness="opencode" harnessLabel="OpenCode" model="GLM-5.4" size="md" />
      <SeatMark harness="claude-code" harnessLabel="Claude Code" model="" size="md" />
      <SeatMark harness="" model="zai/glm-5.4" marks="model" size="md" />
    </div>
  ),
}
