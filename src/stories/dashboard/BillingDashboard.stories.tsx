import type { Meta, StoryObj } from '@storybook/react'
import { BillingDashboard } from '../../dashboard/billing-dashboard'

const meta = {
  title: 'Dashboard/BillingDashboard',
  component: BillingDashboard,
  args: {
    subscription: { status: 'active', tierName: 'Pro', renewsAt: '2026-10-01T00:00:00Z' },
    balance: { available: 34.25, used: 15.75 },
    usage: { period: 'September 2026', total: 15.75, byModel: { 'Claude Sonnet': 9.2, 'GPT-5': 4.1, Compute: 2.45 } },
    onManageSubscription: () => {}, onAddCredits: () => {}, className: 'w-full max-w-[1050px]',
  },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof BillingDashboard>

export default meta
type Story = StoryObj<typeof meta>

export const ActivePlan: Story = {}
export const LowBalance: Story = { args: { balance: { available: 0.72, used: 49.28 } } }
