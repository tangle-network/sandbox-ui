import type { Meta, StoryObj } from '@storybook/react'
import { useState } from 'react'
import type { ResearchDocument } from '@drewstone/agent-record/report'
import { KnowledgeBrowser, type DocumentSelection } from '../../record/KnowledgeBrowser'
import { Prose } from '../../record/RecordEpisodes'

// Worst-case Markdown an agent writes: a long unbreakable identifier, a long note, an unknown value, and more than twenty rows.
const rows = Array.from({ length: 22 }, (_, i) => {
  const run = i === 0 ? 'procedure-census-matrix-m54-team-web-20261127b-a-very-long-run-name-with-no-breaks' : `run-${String(27 - i).padStart(2, '0')}${'ab'[i % 2]}`
  const ending = ['passed', 'failed', 'cancelled', 'running', 'queued'][i % 5]
  const hours = i === 3 ? 'unknown' : ((i * 7.3) % 9.7 + 0.1).toFixed(1)
  const note = i % 3 === 0 ? 'reached evidence v1 rc2 with a long qualifying note that has to wrap inside its cell' : 'one check, no release'
  return `| ${run} | ${ending} | ${hours} | $${(i * 1.37 + 0.42).toFixed(2)} | ${note} |`
})
const table = ['| Run | Ending | Hours | API-equiv. | Best check |', '| --- | --- | ---: | ---: | --- |', ...rows].join('\n')
const prose = `The census pressed every procedure against the same twelve seats. Each run below kept its own ledger.\n\n${table}\n\nThe failed runs share one cause: the seat refused the second model call.`

const documents: ResearchDocument[] = [
  { id: 'census', path: 'knowledge/procedure-census.md', title: 'Procedure census', kind: 'knowledge', content: `# Procedure census\n\n${prose}` },
]

function Document() {
  const [selection, setSelection] = useState<DocumentSelection>({ path: 'knowledge/procedure-census.md' })
  return <div className="agent-record"><KnowledgeBrowser documents={documents} selection={selection} onSelect={setSelection} /></div>
}

const meta = {
  title: 'Record/Tables',
  parameters: { layout: 'padded' },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

/** A table in an agent's own words: it scrolls inside its card and keeps the paragraph rhythm around it. */
export const AgentProse: Story = { render: () => <div className="agent-record" style={{ maxWidth: 960 }}><Prose text={prose} /></div> }
/** The same table in a retained knowledge document. */
export const KnowledgeDocument: Story = { render: () => <Document /> }
