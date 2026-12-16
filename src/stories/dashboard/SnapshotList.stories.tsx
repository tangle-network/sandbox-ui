import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { SnapshotList, type SnapshotInfo } from '../../dashboard/snapshot-list'

function LiveSnapshots() {
  const [snapshots, setSnapshots] = useState<SnapshotInfo[]>([
    { id: 'snap-8c29f0-a8e4', createdAt: '2026-09-20T15:10:00Z', sizeBytes: 2_880_000_000, tags: ['pre-migration', 'stable'], remoteSync: 'synced' },
    { id: 'snap-4a11b7', createdAt: '2026-09-15T09:45:00Z', sizeBytes: 1_760_000_000, tags: ['release'], remoteSync: 'failed' },
    { id: 'snap-5f144e', createdAt: '2026-09-13T11:00:00Z' },
  ])
  const [request, setRequest] = useState('')
  return (
    <div className="w-full max-w-[700px]">
      <SnapshotList
        snapshots={snapshots}
        onCreate={(tags) => setSnapshots((current) => [{
          id: `snap-${current.length + 1}`, createdAt: new Date().toISOString(), tags, remoteSync: 'pending',
        }, ...current])}
        onRestore={(id) => setRequest(`Restore requested for ${id}`)}
        onSaveAsTemplate={(id) => setRequest(`Template requested for ${id}`)}
      />
      {request && <output>{request}</output>}
    </div>
  )
}

const meta = {
  title: 'Dashboard/SnapshotList',
  component: SnapshotList,
  args: { snapshots: [], onCreate: () => {}, onRestore: () => {} },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof SnapshotList>

export default meta
type Story = StoryObj<typeof meta>

export const RestorePointHistory: Story = { render: () => <LiveSnapshots /> }
export const Empty: Story = { args: { className: 'w-full max-w-[700px]' } }
