import * as React from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { ChatComposer } from '@tangle-network/ui/chat'
import '@tangle-network/ui/styles/presentation.css'
import { ContinuedLine, ContinueMenu, ContinueWith, type ContinueControl, type ContinueRow } from '../../dashboard/continue-with'

const rows: ContinueRow[] = [
  { id: 'kimi', mark: 'kimi-code', name: 'Kimi Code', company: 'Moonshot', pays: 'plan', state: { is: 'answered', at: '2026-09-23T09:52:00Z' } },
  { id: 'minimax', mark: 'minimax', name: 'MiniMax', company: 'MiniMax', pays: 'plan', state: { is: 'untried' } },
  { id: 'mistral', mark: 'mistral', name: 'Mistral', company: 'Mistral AI', pays: 'key', state: { is: 'answered', at: '2026-09-21T07:20:00Z' } },
  { id: 'deepseek', mark: 'deepseek', name: 'DeepSeek', company: 'DeepSeek', pays: 'balance', state: { is: 'untried' }, usd: 184 },
  { id: 'glm', mark: 'zai', name: 'GLM', company: 'Z.ai', pays: 'plan', state: { is: 'limit', until: '2026-09-23T16:00:00Z' } },
]
const counts = {
  messages: { whole: 14, changed: 0, leftOut: 0 },
  toolCalls: { whole: 0, changed: 0, leftOut: 12 },
  toolResults: { whole: 0, changed: 0, leftOut: 12 },
  reasoning: { whole: 0, changed: 0, leftOut: 0 },
  images: { whole: 0, changed: 0, leftOut: 2 },
  attachments: { whole: 1, changed: 0, leftOut: 0 },
}

interface DemoProps {
  /** These rows reach their limit when they are pressed. */
  fails?: string[]
  files?: string[]
  /** What stays behind in the computer, by row. */
  leaves?: Record<string, string[]>
  /** The only row that isn't at its limit, or none. */
  left?: string
  /** Who receives the conversation, where it isn't the plan's own company. */
  through?: Record<string, string>
  /** The balance row says "Only this question". */
  once?: boolean
  /** The key's row says "Also later messages". */
  stays?: boolean
  along?: string[]
  /** A plan at its limit opens its connection. */
  opens?: boolean
  width?: number
}

/** A chat that goes on by itself once a plan was pressed: about half a second of waiting, then the first words. */
function Demo({ fails = [], files: missing, leaves = {}, left, through = {}, once, stays, along, opens, width = 720 }: DemoProps) {
  const [order, setOrder] = React.useState<ContinueRow[]>(() => left === undefined ? rows
    : [...rows.filter((row) => row.id === left), ...rows.filter((row) => row.id !== left).map((row) => ({ ...row, state: { is: 'limit' as const } }))])
  const [stopped, setStopped] = React.useState<ContinueControl['stopped']>({ mark: 'zai', name: 'GLM', because: 'limit', until: '2026-09-23T16:00:00Z' })
  const [files, setFiles] = React.useState(missing)
  const [busy, setBusy] = React.useState<string>()
  const [answer, setAnswer] = React.useState<ContinueRow>()
  const [presses, setPresses] = React.useState(0)
  const [opened, setOpened] = React.useState<string>()
  const [draft, setDraft] = React.useState('')
  const conversation = React.useRef<HTMLDivElement>(null)

  React.useLayoutEffect(() => { conversation.current?.scrollTo(0, 9999) }, [answer])

  React.useEffect(() => {
    const row = order.find((item) => item.id === busy)
    if (!row) return
    const timer = setTimeout(() => {
      setBusy(undefined)
      if (!fails.includes(row.id)) return setAnswer(row)
      setStopped({ mark: row.mark, name: row.name, because: 'limit' })
      setOrder([...order.filter((item) => item !== row), { ...row, state: { is: 'limit' } }])
    }, 600)
    return () => clearTimeout(timer)
  }, [busy])

  return (
    <div className="mx-auto flex h-[560px] flex-col font-sans text-[16px] leading-6 text-foreground" style={{ maxWidth: width }} data-presses={presses} data-opened={opened}>
      <div ref={conversation} data-testid="conversation" className="min-h-0 flex-1 overflow-y-auto px-2 pb-6">
        <div className="grid min-h-[900px] content-end gap-6">
          <p className="ml-auto max-w-[80%] rounded-2xl bg-secondary px-4 py-2">Make the tide clock stop at low water.</p>
          <p>The hand now rests for eleven minutes at low water. The bell</p>
          {answer && <ContinuedLine from={{ mark: 'zai', name: 'GLM' }} to={answer} counts={counts} files="stayed" />}
          {answer && <p>rings once when the tide turns.</p>}
        </div>
      </div>
      <ContinueWith control={answer ? null : {
        rows: order.map((row) => ({ ...row, company: through[row.id] ?? row.company, listOnly: row.id in through, once: once && row.pays === 'balance', stays: stays && row.pays === 'key', leaves: leaves[row.id] })),
        stopped, files, along, busy,
        onContinue: (id) => { setPresses((count) => count + 1); setBusy(id) },
        onConnect: () => {},
        onOpen: opens ? setOpened : undefined,
        onAddFiles: () => setFiles(undefined),
        onWithoutFiles: () => setFiles(undefined),
      }}>
        <ChatComposer value={draft} onValueChange={setDraft} onSend={() => setDraft('')} placeholder="Message" />
      </ContinueWith>
    </div>
  )
}

const meta = {
  title: 'Dashboard/ContinueWith',
  component: Demo,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Demo>

export default meta
type Story = StoryObj<typeof meta>

export const AtItsLimit: Story = {}
/** The next plan is used up too: the control moves on to the one after it. */
export const TheNextFailsToo: Story = { args: { fails: ['kimi'] } }
export const AFileStaysBehind: Story = { args: { files: ['tides.csv'] } }
/** The next plan works on another computer, and a file that was made there doesn't come along. */
export const LeavesFilesBehind: Story = {
  args: { leaves: { kimi: ['tide-clock-drawings-second-version-with-measurements.pdf'], mistral: ['tide-clock-drawings-second-version-with-measurements.pdf'], deepseek: ['plan.pdf', 'bell.wav', 'tides.csv'] } },
}
export const OnlyTheBalance: Story = { args: { left: 'deepseek' } }
/** What goes along, and "Only this question" beside the amount, with a long company name. */
export const OnlyThisQuestion: Story = {
  args: {
    left: 'deepseek', once: true, along: ['4 messages', 'The stopped answer', '3 steps', '3 results', 'tides.csv'],
    through: { deepseek: 'DeepSeek through Example Router', glm: 'Z.ai through Example Router' },
  },
}
export const AlsoLaterMessages: Story = {
  args: {
    left: 'mistral', stays: true, along: ['4 messages', 'The stopped answer', '3 steps', '3 results', 'tides.csv'],
    through: { mistral: 'Mistral AI through Example Router' },
  },
}
export const SaysWhatGoesAlong: Story = {
  args: {
    once: true, stays: true, opens: true, along: ['4 messages', 'The stopped answer', '3 steps', '3 results', 'tides.csv'],
    through: { kimi: 'Moonshot through Example Router', mistral: 'Mistral AI through Example Router', deepseek: 'DeepSeek through Example Router' },
    leaves: { kimi: ['bell.wav'], mistral: ['bell.wav'] },
  },
}
export const NothingLeft: Story = { args: { left: 'none' } }
/** A conversation beside other panes. */
export const NarrowColumn: Story = { args: { width: 340 } }

/** In a card there is no message box, only the control. */
export const InACard: Story = {
  render: () => (
    <div className="mx-auto max-w-[720px] rounded-3xl bg-card p-3 font-sans text-foreground">
      <h3 className="px-3 py-2 text-xl font-semibold">Build a tide clock</h3>
      <ContinueWith control={{ rows, stopped: { mark: 'claude-code', name: 'Claude', because: 'limit' }, onContinue: () => {}, onConnect: () => {} }} />
    </div>
  ),
}

/** Under a message: fork the conversation from there, or continue it with another plan. */
export const UnderAMessage: Story = {
  render: () => {
    const [picked, setPicked] = React.useState('')
    return (
      <div className="mx-auto flex max-w-[720px] items-center gap-1 font-sans text-foreground">
        <ContinueMenu verb="continue" rows={rows} onPick={(id) => setPicked(`continue ${id}`)} onConnect={() => {}} />
        <ContinueMenu verb="fork" rows={rows} onPick={(id) => setPicked(`fork ${id}`)} onConnect={() => {}} />
        <output className="ml-4">{picked}</output>
      </div>
    )
  },
}
