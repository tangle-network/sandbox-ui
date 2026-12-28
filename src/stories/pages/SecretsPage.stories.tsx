import * as React from 'react'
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
/** Names of deleted secrets that sandboxes still have, and what the page asks for when one is saved again. */
function EarlierNamesPage() {
  const [asked, setAsked] = React.useState<string[]>([])
  const [apiClient] = React.useState<SecretsApiClient>(() => {
    const client = makeApiClient()
    return {
      ...client,
      async createSecret(name, value, options) {
        await client.createSecret(name, value)
        setAsked((all) => [...all, `${name}: ${options?.earlierSandboxes ?? 'only new'}`])
      },
      async earlierSandboxes() {
        return [
          { name: 'STRIPE_API_KEY', sandboxes: 3, hosts: ['api.stripe.com'] },
          { name: 'MAPS_KEY', sandboxes: 1, hosts: ['maps.example.com', 'tiles.example.com', 'routes.example.com', 'places.example.com'] },
        ]
      },
    }
  })
  return (
    <>
      <SecretsPage apiClient={apiClient} className="p-6" />
      <ul aria-label="Asked for" className="p-6 font-mono text-sm">{asked.map((each) => <li key={each}>{each}</li>)}</ul>
    </>
  )
}
export const EarlierNames: Story = { render: () => <EarlierNamesPage /> }
export const Empty: Story ={ render: () => <SecretsPage apiClient={makeApiClient([])} className="p-6" /> }
