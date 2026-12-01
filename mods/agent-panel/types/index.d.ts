export type AgentStatus = 'running' | 'idle' | 'done' | 'failed' | 'aborted'

export type AgentRow = {
  /** 'main' for the main loop, the agent id otherwise. */
  id: string
  label: string
  type: string
  parentId?: string
  model?: string
  effort?: string
  status: AgentStatus
  steps: number
  toolCalls: number
  /** The tool running now, if any. */
  tool?: string
  /** Input tokens of the loop's last request: its context now. */
  contextTokens: number
  /** Output tokens summed over the loop's requests. */
  outputTokens: number
  startedAt: number
  endedAt?: number
}

export type TaskStatus = 'pending' | 'in_progress' | 'completed'

export type TaskItem = {
  id: string
  subject: string
  status: TaskStatus
  activeForm?: string
  agentId: string
}

/** One used /context category, scaled later to the live token figure. */
export type ContentSlice = { name: string; tokens: number }

export type ContextView = {
  /** Live input tokens of the main loop's last response, when known. */
  tokens: number
  /** The model's window. */
  window: number
  percent: number
  /** Used categories from the /context estimate, in its order. */
  slices: ContentSlice[]
}

export type UsageView = {
  costUsd?: number
  limits: { kind: string; percentUsed: number }[]
}

declare module 'claude-code' {
  interface PluginState {
    'agent-panel': {
      agents: Record<string, AgentRow>
      tasks: TaskItem[]
      context: ContextView | null
      usage: UsageView
      isDetailed: boolean
      now: number
      warnedAt: number
    }
  }
}
