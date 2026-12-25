import type { Meta, StoryObj } from '@storybook/react'
import { CodeView } from '../../workbench/code-view'

const meta = {
  title: 'Workbench/CodeView',
  component: CodeView,
  args: {
    path: 'src/runtime/retry.ts',
    filename: 'retry.ts',
    content: 'export function retryDelay(attempt: number) {\n  return Math.min(1000 * 2 ** attempt, 30_000)\n}\n',
  },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof CodeView>

export default meta
type Story = StoryObj<typeof meta>

export const SingleFileEmbed: Story = { render: (args) => <div className="h-80 w-full max-w-[650px] overflow-hidden rounded-lg border border-border"><CodeView {...args} /></div> }
