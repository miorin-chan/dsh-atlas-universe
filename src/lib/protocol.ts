export const ROUTE = '/api/dsh-atlas-universe'
export const TAB = 'dsh-atlas-universe'
export type Skip = 'local' | 'pinned' | 'service' | 'unverified' | 'self'
export type Compatibility = 'compatible' | 'incompatible' | 'unknown'
export type Direction = 'upgrade' | 'rollback' | 'restore'
export type Outcome = 'done' | 'restart' | 'failed' | 'stale' | 'pending' | 'running' | 'missing' | 'verify'
export interface Member {
  name: string
  version: string
  title?: string | Record<string, string>
  icon?: string
  enabled: boolean
  source: string
  compatibility: Compatibility
  requirements?: string
  skip?: Skip
  checkedAt?: number
  check?: 'aligned' | 'change' | 'unavailable' | 'error' | 'checking'
  target?: string
  direction?: Direction
  registry?: string
  /** Opaque, ephemeral identity of a Host-approved candidate. */
  ticket?: string
  recovery?: boolean
  restart?: boolean
  failure?: 'timeout' | 'registryError'
}
export interface Step {
  name: string
  from: string
  to: string
  direction: Direction
  outcome: Outcome
}
export interface Snapshot {
  runtime: string
  members: Member[]
  phase: 'idle' | 'checking' | 'applying'
  progress?: { completed: number, total: number, stopping: boolean }
  steps: Step[]
  error?: 'busy' | 'stale' | 'invalid' | 'storage' | 'unavailable'
}
export type Action = { action: 'snapshot' | 'stop' | 'dismiss' }
  | { action: 'check', name?: string }
  | { action: 'apply', tickets: string[], confirmRollback: boolean }
