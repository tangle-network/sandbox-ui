import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { RetainedFiles } from '../../run/retained-files'

const before = 'pub fn prove(poly: &Poly, rounds: usize) -> Proof {\n    let mut transcript = Transcript::new();\n    for round in 0..rounds {\n        let g = poly.round_poly(round);\n        transcript.absorb(&g);\n    }\n    transcript.finish()\n}\n'
const contents: Record<string, string> = {
  'src/sumcheck/prover.rs': 'pub fn prove(poly: &Poly, rounds: usize) -> Proof {\n    let mut transcript = Transcript::new();\n    let mut table = poly.evaluations().to_vec();\n    for round in 0..rounds {\n        let g = round_poly_in_place(&mut table, round);\n        transcript.absorb(&g);\n        fold(&mut table, transcript.challenge());\n    }\n    transcript.finish()\n}\n',
  'src/field/kernel.rs': 'pub fn mul(a: u64, b: u64) -> u64 {\n    montgomery_reduce(a as u128 * b as u128)\n}\n',
  'README.md': '# Prover\n\nSum-check prover with in-place folding.\n',
  'results.json': '{ "rounds": 24, "proof_ms": 118, "verified": true }\n',
}
const entries = Object.entries(contents).map(([path, content], index) => ({ path, sha256: String(index + 1).repeat(64), byteLength: content.length }))

/** Answers as a run's own API does: one file at a time, with what it was before the run where it changed. */
const serve: typeof fetch = async input => {
  const path = new URL(String(input), location.href).searchParams.get('path')
  const entry = entries.find(item => item.path === path)
  if (!entry) return Response.json({ reason: 'No such file' }, { status: 404 })
  return Response.json({ file: {
    ...entry, content: contents[entry.path],
    ...(entry.path.endsWith('prover.rs') && { before: { content: before, sha256: '9'.repeat(64), byteLength: before.length, source: { kind: 'git-diff', ref: 'main' } } }),
  } })
}
const refuse: typeof fetch = async () => Response.json({ reason: 'This run belongs to another workspace' }, { status: 403 })

function Run({ fetcher }: { fetcher: typeof fetch }) {
  const [path, setPath] = useState('src/sumcheck/prover.rs')
  return (
    <div className="h-[70vh] w-full overflow-hidden rounded-xl border border-border bg-card">
      <div className="wr-root wr-inspector">
        <RetainedFiles url="/run" fetcher={fetcher} live={false} entries={entries} path={path} onOpen={setPath} scope="workspace" complete />
      </div>
    </div>
  )
}

const meta = {
  title: 'Run/RetainedFiles',
  component: Run,
  args: { fetcher: serve },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Run>

export default meta
type Story = StoryObj<typeof meta>

/** The files an agent left, with the one it changed open. */
export const Files: Story = {}
/** The host has stopped serving them to this person. */
export const Refused: Story = { args: { fetcher: refuse } }
