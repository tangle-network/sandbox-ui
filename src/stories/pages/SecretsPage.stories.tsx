import type { Meta, StoryObj } from '@storybook/react'
import { SecretsPage, type Secret, type SecretsApiClient } from '../../pages/secrets-page'

function makeApiClient(initial: Secret[] = [
  { name: 'OPENAI_API_KEY', createdAt: '2026-09-14T12:00:00Z' },
  { name: 'DATABASE_URL', createdAt: '2026-09-20T10:00:00Z' },
]): SecretsApiClient {
  let secrets = [...initial]
  return {
    async listSecrets() { return [...secrets] },
    async createSecret(name) {
      if (secrets.some((secret) => secret.name === name)) throw new Error(`Secret "${name}" already exists`)
      secrets = [...secrets, { name, createdAt: new Date().toISOString() }]
    },
    async updateSecret(name) { secrets = secrets.map((secret) => secret.name === name ? { ...secret, updatedAt: new Date().toISOString() } : secret) },
    async deleteSecret(name) { secrets = secrets.filter((secret) => secret.name !== name) },
  }
}

const meta = {
  title: 'Pages/SecretsPage',
  component: SecretsPage,
  args: { apiClient: makeApiClient(), className: 'p-6' },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof SecretsPage>

export default meta
type Story = StoryObj<typeof meta>

export const ManageSecrets: Story = { render: () => <SecretsPage apiClient={makeApiClient()} className="p-6" teamSecretsHint={{ onNavigate: () => {} }} /> }
export const DeleteWarnings: Story = {
  render: () => (
    <SecretsPage
      apiClient={makeApiClient()}
      className="p-6"
      deleteConsequence={'If this key leaked, revoke it at its provider: a running sandbox can keep a copy.\n\nA stopped sandbox that uses it may not start again.'}
    />
  ),
}
export const Empty: Story ={ render: () => <SecretsPage apiClient={makeApiClient([])} className="p-6" /> }
