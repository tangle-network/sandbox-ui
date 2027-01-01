/** What a sandbox's status API reports, for a product that draws its own panes. */

export interface ProcessInfo {
  pid: number
  command: string
  running: boolean
  exitCode?: number
  startedAt?: string
  cwd?: string
}

export interface GitStatusData {
  branch: string
  isDirty: boolean
  ahead: number
  behind: number
  staged: string[]
  modified: string[]
  untracked: string[]
}

export interface GitCommitData {
  shortSha: string
  message: string
  author: string
  date: string
}

/** An MCP server attached to a sandbox backend. */
export interface McpServer {
  name: string
  command: string
  args?: string[]
  status?: "running" | "stopped" | "error"
}
