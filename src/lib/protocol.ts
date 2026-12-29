export const ROUTE = '/api/dsh-atlas-universe'
export const TAB = 'dsh-atlas-universe'
export type Skip = 'local' | 'pinned' | 'service' | 'unverified' | 'bundled' | 'self'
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
  /** The package that brought this member along, when it was not installed on its own. */
  via?: string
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
  detail?: string
}
export interface Step {
  name: string
  from: string
  to: string
  direction: Direction
  outcome: Outcome
  detail?: string
}
export interface InstallSources {
  registry: string
  fallbacks: string[]
}
export type InstallOutcome = 'done' | 'restart' | 'verify' | 'scripts' | 'failed' | 'stale'
export type InstallState = { name: string } & (
  | { status: 'checking', id: string }
  | { status: 'installing' }
  | { status: 'unavailable' | 'registryError' | InstallOutcome, detail?: string }
  | ({ status: 'ready', id: string, ticket: string, version: string } & InstallSources)
)
export type BulkKind = 'install' | 'remove'
export type BulkOutcome = InstallOutcome | 'pending' | 'running' | 'registryError'
export interface BulkTarget {
  name: string
  version: string
  /** Profile, Universe, or their single Atlas carrier. */
  management?: true
}
export interface BulkSkip {
  name: string
  reason: 'installed' | 'flagged' | 'unavailable' | 'registryError' | 'recovery' | 'blocked'
  detail?: string
}
export interface BulkStep extends BulkTarget { outcome: BulkOutcome, detail?: string }
export type BulkState = { id: string, kind: BulkKind } & (
  | { status: 'checking' }
  | { status: 'ready', ticket: string, targets: BulkTarget[], skipped: BulkSkip[], sources?: InstallSources }
  | { status: 'applying' | 'results', steps: BulkStep[], skipped: BulkSkip[] }
)
export interface Snapshot {
  runtime: string
  members: Member[]
  phase: 'idle' | 'checking' | 'applying'
  progress?: { completed: number, total: number, stopping: boolean }
  install?: InstallState
  bulk?: BulkState
  steps: Step[]
  error?: 'busy' | 'stale' | 'invalid' | 'storage' | 'unavailable'
}
export type Action = { action: 'snapshot' | 'stop' | 'dismiss' }
  | { action: 'previewBulk', kind: BulkKind }
  | { action: 'applyBulk', ticket: string, includeManagement: boolean }
  | { action: 'dismissBulk', id: string }
  | { action: 'check', name?: string }
  | { action: 'previewInstall', name: string }
  | { action: 'install' | 'cancelInstall', ticket: string }
  | { action: 'apply', tickets: string[], confirmRollback: boolean }
