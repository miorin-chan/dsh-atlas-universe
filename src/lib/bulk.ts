import { randomUUID } from 'node:crypto'
import { valid } from 'semver'
import { formatErrorDetail, sanitizeDiagnostic } from '@miorin/dsh-plugin-manager-ui/diagnostic'
import { members } from './catalog.js'
import { sameSources, type DshDriver, type Removal } from './driver.js'
import { isFlagged } from './package-flags.js'
import type { BulkSkip, BulkState, BulkStep, BulkTarget, InstallSources } from './protocol.js'
import type { resolveRelease } from './registry.js'

export type Lookup = typeof resolveRelease
export type BulkDriver = Pick<DshDriver, 'removals' | 'remove' | 'installable' | 'installSources' | 'install'>
type Release = BulkTarget & { tag: string }
type Review = Extract<BulkState, { status: 'ready' }>
export type BulkPlan = { review: Review, issued: number } & (
  | { kind: 'install', releases: Release[], sources?: InstallSources }
  | { kind: 'remove', inventory: Removal[] }
)

/** Bound registry concurrency while preserving catalog order in the preview. */
async function parallel<T>(items: T[], signal: AbortSignal, run: (item: T) => Promise<void>) {
  const queue = items.values()
  async function worker() {
    for (const item of queue) {
      if (signal.aborted) return
      await run(item)
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, items.length) }, worker))
}

function target({ name, version, management }: BulkTarget): BulkTarget {
  return { name, version, ...(management && { management }) }
}

export async function planInstall(id: string, driver: BulkDriver, runtime: string, lookup: Lookup,
  installed: ReadonlySet<string>, recovery: ReadonlySet<string>, signal: AbortSignal, advance: () => void): Promise<BulkPlan> {
  const skipped: BulkSkip[] = []
  const missing: string[] = []
  for (const name of members) {
    const reason = isFlagged(name) ? 'flagged' : installed.has(name) ? 'installed' : recovery.has(name) ? 'recovery' : undefined
    if (reason) {
      skipped.push({ name, reason })
      advance()
    } else missing.push(name)
  }
  const eligible = missing.length ? await driver.installable(missing) : new Set<string>()
  const sources = eligible.size ? await driver.installSources() : undefined
  const releases = new Map<string, Release>()
  await parallel(missing, signal, async name => {
    try {
      if (!eligible.has(name) || !sources) {
        skipped.push({ name, reason: 'blocked' })
        return
      }
      const release = await lookup(name, runtime, sources.registry, signal)
      if (release && valid(release.version) === release.version) releases.set(name, { name, ...release })
      else skipped.push({ name, reason: 'unavailable' })
    } catch (error) {
      skipped.push({ name, reason: 'registryError', detail: formatErrorDetail(error) })
    } finally { advance() }
  })
  const ordered = missing.flatMap(name => releases.get(name) ?? [])
  return { kind: 'install', releases: ordered, sources, issued: Date.now(),
    review: { id, kind: 'install', status: 'ready', ticket: randomUUID(), targets: ordered.map(target), sources, skipped } }
}

export async function planRemoval(id: string, driver: BulkDriver): Promise<BulkPlan> {
  const inventory = await driver.removals()
  const incomplete = inventory.some(item => item.blocked)
  const skipped: BulkSkip[] = [], targets: BulkTarget[] = []
  for (const item of inventory) {
    if (item.blocked || (incomplete && item.management)) skipped.push({ name: item.name, reason: 'blocked' })
    else targets.push(target(item))
  }
  return { kind: 'remove', inventory, issued: Date.now(),
    review: { id, kind: 'remove', status: 'ready', ticket: randomUUID(), targets, skipped } }
}

function sameRemovals(expected: Removal[], actual: Removal[]) {
  const current = new Map(actual.map(item => [item.name, item]))
  return expected.length === current.size && expected.every(item => {
    const now = current.get(item.name)
    return now && now.fingerprint === item.fingerprint && now.blocked === item.blocked && now.management === item.management
  })
}

async function validate(plan: BulkPlan, driver: BulkDriver, runtime: string, lookup: Lookup,
  signal: AbortSignal, steps: BulkStep[]) {
  if (plan.kind === 'remove') return sameRemovals(plan.inventory, await driver.removals())
  const { sources } = plan
  if (!sources || !sameSources(sources, await driver.installSources())) return false
  await parallel(plan.releases, signal, async item => {
    const step = steps.find(s => s.name === item.name)!
    try {
      const release = await lookup(item.name, runtime, sources.registry, signal)
      if (release?.tag !== item.tag || release.version !== item.version) step.outcome = 'stale'
    } catch (error) {
      if (signal.aborted) return
      step.outcome = 'registryError'
      step.detail = formatErrorDetail(error)
    }
  })
  if (signal.aborted || steps.some(s => s.outcome !== 'pending')) return false
  const eligible = await driver.installable(plan.releases.map(r => r.name))
  return plan.releases.every(item => eligible.has(item.name))
}

/** The review is consumed before this call. A stopped batch is never replayed. */
export async function executeBulk(plan: BulkPlan, steps: BulkStep[], driver: BulkDriver, runtime: string, lookup: Lookup,
  signal: AbortSignal, expired: () => boolean, advance: (step: BulkStep) => void, unloading: () => void) {
  const valid = await validate(plan, driver, runtime, lookup, signal, steps)
  if (signal.aborted) return
  if (!valid || expired()) {
    if (steps.every(step => step.outcome === 'pending')) steps[0].outcome = 'stale'
    return
  }
  let failed = false
  for (const [i, step] of steps.entries()) {
    if (signal.aborted || (step.management && failed)) break
    step.outcome = 'running'
    try {
      let result
      if (plan.kind === 'install') {
        const { name, version, tag } = plan.releases[i]
        result = await driver.install(name, version, tag, plan.sources!, signal)
      } else {
        const before = plan.inventory.find(item => item.name === step.name)!
        if (step.management) {
          // Never take away the UI while a feature is still present or a package changed in another window.
          const remaining = plan.inventory.filter(item => steps.slice(i).some(next => next.name === item.name))
          if (!sameRemovals(remaining, await driver.removals())) { step.outcome = 'stale'; break }
          if (signal.aborted) { step.outcome = 'pending'; break }
          if (step.name !== '@miorin/dsh-atlas-profile') unloading()
        }
        result = await driver.remove(before, signal)
      }
      step.outcome = result.outcome
      if (result.detail) step.detail = sanitizeDiagnostic(result.detail)
    } catch (error) {
      step.outcome = 'verify'
      step.detail = formatErrorDetail(error)
    }
    advance(step)
    if (step.outcome !== 'done' && step.outcome !== 'restart') failed = true
    if (step.outcome === 'stale') break
  }
}
