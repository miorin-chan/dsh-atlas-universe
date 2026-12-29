import { randomUUID } from 'node:crypto'
import { compare, valid } from 'semver'
import { members } from './catalog.js'
import { executeBulk, planInstall, planRemoval, type BulkDriver, type BulkPlan, type Lookup } from './bulk.js'
import { formatErrorDetail, sanitizeDiagnostic } from '@miorin/dsh-plugin-manager-ui/diagnostic'
import { sameSources, type DriverStepResult, type DshDriver, type Installed } from './driver.js'
import type { Action, BulkKind, BulkState, BulkStep, Direction, InstallOutcome, InstallState, Member, Outcome, Snapshot, Step } from './protocol.js'

type Driver = BulkDriver & Pick<DshDriver, 'inventory' | 'registry' | 'canInstall'> & {
  replace(...args: Parameters<DshDriver['replace']>): Promise<Outcome | DriverStepResult<Outcome>>
}
function unpack<T extends string>(value: T | DriverStepResult<T>): DriverStepResult<T> {
  return typeof value === 'string' ? { outcome: value } : value
}

export interface Check {
  name: string
  runtime: string
  fingerprint: string
  checkedAt: number
  registry: string
  target?: string
  tag?: string
  failed?: boolean
  failure?: Member['failure']
  detail?: string
}

/** Only a step that reached the replacement boundary can justify recovering an absent package. */
export interface Interrupted {
  before: Installed
  registry: string
  runtime: string
  target: string
}

export interface Records {
  checks: Check[]
  interrupted: Interrupted[]
  remaining: Step[]
}

export interface Store {
  get(): Records
  set(value: Records): Promise<void>
}

interface Candidate extends Interrupted {
  direction: Direction
  tag: string
  ticket: string
  checkedAt: number
}

const freshFor = 24 * 60 * 60 * 1000
const installLifetime = 5 * 60 * 1000
type InstallPlan = { preview: Extract<InstallState, { status: 'ready' }>, tag: string, issued: number }
function expired(plan: { issued: number }) {
  const age = Date.now() - plan.issued
  return age < 0 || age >= installLifetime
}
const sameInstallation = (a: Installed, b: Installed) => a.fingerprint === b.fingerprint
  && a.name === b.name && a.source === b.source && a.version === b.version && a.enabled === b.enabled
  && a.compatibility === b.compatibility && !a.skip && !b.skip

function summary(item: Installed): Installed {
  const { name, version, source, enabled, fingerprint, compatibility } = item
  return { name, version, source, enabled, fingerprint, compatibility }
}

/** One controller per mounted profile. Browser requests can only redeem plans issued here. */
export class Maintenance {
  private readonly checks = new Map<string, Check>()
  private readonly interrupted = new Map<string, Interrupted>()
  private readonly plans = new Map<string, Candidate>()
  private inventory: Installed[] = []
  private readonly checking = new Set<string>()
  private readonly restarts = new Map<string, string>()
  private install?: InstallState
  private installPlan?: InstallPlan
  private bulk?: BulkState
  private bulkPlan?: BulkPlan
  private unloading = false
  private installedFingerprint?: string
  private steps: Step[]
  private error?: Snapshot['error']
  private phase: Snapshot['phase'] = 'idle'
  private progress?: Snapshot['progress']
  private abort?: AbortController
  private job?: Promise<void>
  private closed = false
  private queue: Promise<void> = Promise.resolve()

  constructor(private readonly runtime: string, private readonly driver: Driver,
    private readonly store: Store, private readonly lookup: Lookup) {
    const saved = store.get()
    for (const entry of saved.interrupted) if (members.has(entry.before.name)) this.interrupted.set(entry.before.name, entry)
    for (const entry of saved.checks) {
      if (members.has(entry.name) && entry.runtime === runtime && !this.interrupted.has(entry.name)) {
        const cleanDetail = entry.detail ? sanitizeDiagnostic(entry.detail) : undefined
        const { detail: _drop, ...rest } = entry
        this.checks.set(entry.name, cleanDetail ? { ...rest, detail: cleanDetail } : rest)
      }
    }
    this.steps = saved.remaining.filter(step => members.has(step.name)).map(step => {
      const cleanDetail = step.detail ? sanitizeDiagnostic(step.detail) : undefined
      const { detail: _drop, ...rest } = step
      return {
        ...rest,
        ...(step.outcome === 'running' ? { outcome: 'verify' as const } : {}),
        ...(cleanDetail ? { detail: cleanDetail } : {}),
      }
    })
  }

  private async persist() {
    try {
      const checks = [...this.checks.values()].map(check => {
        if (!check.detail) return check
        const clean = sanitizeDiagnostic(check.detail)
        if (clean) return clean === check.detail ? check : { ...check, detail: clean }
        const { detail: _drop, ...rest } = check
        return rest
      })
      const remaining = this.steps
        .filter(step => step.outcome !== 'done' && step.outcome !== 'restart')
        .map(step => {
          if (!step.detail) return { ...step }
          const clean = sanitizeDiagnostic(step.detail)
          if (clean) return { ...step, detail: clean }
          const { detail: _drop, ...rest } = step
          return rest
        })
      await this.store.set({
        checks, interrupted: [...this.interrupted.values()],
        remaining,
      })
    } catch (error) {
      this.error = 'storage'
      throw error
    }
  }

  /** Reconcile a crashed replacement before exposing results. Never re-run any step on startup. */
  private async refresh() {
    const current = await this.driver.inventory()
    const live = new Map(current.map(item => [item.name, item]))
    let dirty = false
    for (const name of this.interrupted.keys()) {
      const actual = live.get(name)
      if (!actual) continue
      this.interrupted.delete(name)
      this.checks.delete(name)
      this.plans.delete(name)
      dirty = true
      const step = this.steps.find(item => item.name === name)
      if (step) step.outcome = 'verify'
    }
    this.inventory = current
    if (this.installPlan && (expired(this.installPlan) || !this.uninstalled(this.installPlan.preview.name))) {
      this.install = { name: this.installPlan.preview.name, status: 'stale' }
      this.installPlan = undefined
    }
    if (this.install && (this.install.status === 'done' || this.install.status === 'restart')
      && this.installedFingerprint !== live.get(this.install.name)?.fingerprint) {
      this.install = undefined
    }
    for (const [name, result] of this.checks) {
      const installed = live.get(name) ?? this.interrupted.get(name)?.before
      const age = Date.now() - result.checkedAt
      if (age < 0 || age >= freshFor || installed?.skip || installed?.fingerprint !== result.fingerprint) {
        this.checks.delete(name)
        this.plans.delete(name)
        dirty = true
      }
    }
    for (const [name, plan] of this.plans) {
      const actual = live.get(name) ?? this.interrupted.get(name)?.before
      if (!actual || !sameInstallation(plan.before, actual)) this.plans.delete(name)
    }
    if (dirty) await this.persist()
  }

  private row(item: Installed, recovery = false): Member {
    const { fingerprint, ...member } = item
    if (!recovery && this.restarts.get(item.name) === item.version) member.restart = true
    if (recovery) {
      member.recovery = true
      member.compatibility = 'unknown'
    }
    if (this.checking.has(item.name)) return { ...member, check: 'checking' }
    if (item.skip || (this.phase === 'applying' && !this.install)) return member
    const check = this.checks.get(item.name)
    if (!check || check.fingerprint !== fingerprint) return member
    member.checkedAt = check.checkedAt
    if (check.failed) return { ...member, check: 'error', failure: check.failure, ...(check.detail && { detail: check.detail }) }
    const { target, registry, checkedAt, tag } = check
    member.registry = registry
    if (!target) return { ...member, check: 'unavailable' }
    if (!recovery && target === item.version) {
      return { ...member, check: item.compatibility === 'compatible' ? 'aligned' : 'unavailable' }
    }
    if (!tag || !valid(target)) return { ...member, check: 'error' }
    const direction = recovery ? 'restore' : compare(target, item.version) > 0 ? 'upgrade' : 'rollback'
    let plan = this.plans.get(item.name)
    if (!plan || plan.checkedAt !== checkedAt || plan.direction !== direction || plan.target !== target
      || plan.registry !== registry || !sameInstallation(plan.before, item)) {
      plan = { before: summary(item), runtime: this.runtime, registry, target, tag, direction, checkedAt, ticket: randomUUID() }
      this.plans.set(item.name, plan)
    }
    return { ...member, check: 'change', target, direction, ticket: plan.ticket }
  }

  private view(error = this.error): Snapshot {
    const rows = this.inventory.map(item => this.row(item))
    if (this.phase !== 'applying' || this.install) {
      for (const { before } of this.interrupted.values()) {
        if (!rows.some(row => row.name === before.name)) rows.push(this.row(before, true))
      }
    }
    return {
      runtime: this.runtime, members: rows, phase: this.phase, error,
      install: this.install && structuredClone(this.install),
      bulk: this.bulk && structuredClone(this.bulk),
      progress: this.progress && { ...this.progress }, steps: this.steps.map(step => ({ ...step })),
    }
  }

  // Serialize admission only. Long operations run separately so Stop and progress stay responsive.
  handle(action: Action): Promise<Snapshot> {
    const response = this.queue.then(() => this.admit(action))
    this.queue = response.then(() => {}, () => {})
    return response
  }

  private async admit(action: Action): Promise<Snapshot> {
    if (this.closed) throw new Error('disposed')
    if (action.action === 'stop') {
      if (this.progress) this.progress.stopping = true
      this.abort?.abort()
      return this.view()
    }
    if (this.job) return this.view(action.action === 'snapshot' ? this.error : 'busy')
    await this.refresh()
    if (action.action === 'snapshot') return this.view()
    this.error = undefined
    if (action.action === 'dismissBulk') {
      if (this.bulk?.id !== action.id) return this.view('stale')
      this.bulkPlan = this.bulk = undefined
      return this.view()
    }
    if (action.action === 'applyBulk') {
      const plan = this.bulkPlan
      if (!plan || plan.review.ticket !== action.ticket) return this.view('stale')
      const { id, kind, skipped, targets } = plan.review
      if (action.includeManagement && (kind !== 'remove' || !targets.some(item => item.management))) return this.view('invalid')
      const steps: BulkStep[] = targets.filter(item => !item.management || action.includeManagement)
        .map(item => ({ ...item, outcome: 'pending' }))
      if (!steps.length) return this.view('invalid')
      this.bulkPlan = undefined
      if (expired(plan)) {
        this.bulk = undefined
        return this.view('stale')
      }
      this.bulk = { id, kind, skipped, status: 'applying', steps }
      this.start('applying', steps.length, signal => this.applyBulk(plan, steps, signal))
      return this.view()
    }
    this.bulkPlan = this.bulk = undefined
    if (action.action === 'install' || action.action === 'cancelInstall') {
      const plan = this.installPlan
      if (!plan || plan.preview.ticket !== action.ticket) return this.view('stale')
      this.installPlan = undefined
      this.install = undefined
      if (action.action === 'install') {
        this.install = { name: plan.preview.name, status: 'installing' }
        this.start('applying', 1, signal => this.confirmInstall(plan, signal))
      }
      return this.view()
    }
    this.install = undefined
    this.installPlan = undefined
    if (action.action === 'previewBulk') {
      const id = randomUUID(), { kind } = action
      this.bulk = { id, kind, status: 'checking' }
      this.start('checking', kind === 'install' ? members.size : 1, signal => this.previewBulk(id, kind, signal))
      return this.view()
    }
    if (action.action === 'previewInstall') {
      const { name } = action
      if (!this.uninstalled(name)) return this.view('invalid')
      const id = randomUUID()
      this.install = { name, status: 'checking', id }
      this.start('checking', 1, signal => this.previewInstall(name, id, signal))
      return this.view()
    }
    if (action.action === 'dismiss') {
      this.steps = []
      await this.persist()
    } else if (action.action === 'check') {
      const recovery = action.name ? this.interrupted.get(action.name) : undefined
      const selected = recovery ? [recovery.before] : this.inventory.filter(item => !item.skip && (!action.name || item.name === action.name))
      if (action.name && !selected.length) return this.view('invalid')
      for (const item of selected) {
        this.checking.add(item.name)
        this.plans.delete(item.name)
        this.checks.delete(item.name)
      }
      if (selected.length) this.start('checking', selected.length, signal => this.check(selected, signal, recovery))
    } else if (action.action === 'apply') {
      const issued = new Map([...this.plans.values()].map(plan => [plan.ticket, plan]))
      const selected: Candidate[] = []
      for (const ticket of action.tickets) {
        const plan = issued.get(ticket)
        if (!plan) return this.view('stale')
        if (plan.direction !== 'upgrade' && !action.confirmRollback) return this.view('invalid')
        issued.delete(ticket)
        selected.push(plan)
      }
      if (!selected.length) return this.view('invalid')
      selected.sort((a, b) => Number(a.direction !== 'upgrade') - Number(b.direction !== 'upgrade'))
      this.steps = selected.map(({ before, target, direction }) => ({
        name: before.name, from: before.version, to: target, direction, outcome: 'pending',
      }))
      this.plans.clear()
      this.start('applying', selected.length, signal => this.apply(selected, signal))
    }
    return this.view()
  }

  private start(phase: 'checking' | 'applying', total: number, run: (signal: AbortSignal) => Promise<void>) {
    this.phase = phase
    this.progress = { total, completed: 0, stopping: false }
    const controller = this.abort = new AbortController()
    this.job = run(controller.signal).catch(() => {
      if (!controller.signal.aborted) this.error ??= 'unavailable'
      for (const step of this.steps) if (step.outcome === 'running') step.outcome = 'verify'
    }).finally(() => {
      this.checking.clear()
      this.progress = undefined
      this.phase = 'idle'
      this.job = undefined
      this.abort = undefined
    })
  }

  private async previewBulk(id: string, kind: BulkKind, signal: AbortSignal) {
    try {
      const plan = kind === 'remove' ? await planRemoval(id, this.driver)
        : await planInstall(id, this.driver, this.runtime, this.lookup, new Set(this.inventory.map(item => item.name)),
          new Set(this.interrupted.keys()), signal, () => this.progress!.completed++)
      if (!signal.aborted) {
        this.bulkPlan = plan
        this.bulk = plan.review
      }
    } finally {
      if (!this.bulkPlan) this.bulk = undefined
    }
  }

  private async applyBulk(plan: BulkPlan, steps: BulkStep[], signal: AbortSignal) {
    const { id, kind, skipped } = plan.review
    try {
      await executeBulk(plan, steps, this.driver, this.runtime, this.lookup, signal, () => expired(plan), step => {
        this.progress!.completed++
        this.checks.delete(step.name)
        this.plans.delete(step.name)
        if (step.outcome === 'restart' && kind === 'install') this.restarts.set(step.name, step.version)
        else this.restarts.delete(step.name)
      }, () => { this.unloading = true })
    } finally {
      this.unloading = false
      if (!this.closed) {
        this.bulk = { id, kind, status: 'results', steps, skipped }
        await this.refresh()
      }
    }
  }

  private uninstalled(name: string) {
    return members.has(name) && !this.interrupted.has(name) && !this.inventory.some(item => item.name === name)
  }

  private async previewInstall(name: string, id: string, signal: AbortSignal) {
    try {
      if (!await this.driver.canInstall(name)) {
        this.install = { name, status: 'stale' }
        return
      }
      const sources = await this.driver.installSources()
      const release = await this.lookup(name, this.runtime, sources.registry, signal)
      if (!release || valid(release.version) !== release.version) {
        this.install = { name, status: 'unavailable' }
      } else if (!await this.driver.canInstall(name)) {
        this.install = { name, status: 'stale' }
      } else {
        const preview = { name, id, status: 'ready' as const, version: release.version, ticket: randomUUID(), ...sources }
        this.installPlan = { preview, tag: release.tag, issued: Date.now() }
        this.install = preview
      }
    } catch (error) {
      const detail = formatErrorDetail(error)
      this.install = { name, status: 'registryError', ...(detail && { detail }) }
    } finally {
      if (signal.aborted) {
        this.install = undefined
        this.installPlan = undefined
      }
    }
  }

  private async confirmInstall(plan: InstallPlan, signal: AbortSignal) {
    const { name, version, registry } = plan.preview
    let started = false
    try {
      if (expired(plan) || !sameSources(plan.preview, await this.driver.installSources())) {
        this.install = { name, status: 'stale' }
        return
      }
      const release = await this.lookup(name, this.runtime, registry, signal)
      if (release?.version !== version || release.tag !== plan.tag || expired(plan) || !this.uninstalled(name)) {
        this.install = { name, status: 'stale' }
        return
      }
      if (signal.aborted) return
      started = true
      const { outcome: rawStatus, detail: rawDetail } = unpack<InstallOutcome>(await this.driver.install(name, version, plan.tag, plan.preview, signal))
      const status = rawStatus
      const detail = rawDetail ? sanitizeDiagnostic(rawDetail) : undefined
      await this.refresh()
      const after = this.inventory.find(item => item.name === name)
      if ((status === 'restart' || status === 'done') && (after?.version !== version || !after.enabled)) {
        this.install = { name, status: 'verify', ...(detail && { detail }) }
        return
      }
      if (status === 'restart') this.restarts.set(name, version)
      this.installedFingerprint = after?.fingerprint
      this.install = { name, status, ...(detail && { detail }) }
    } catch (error) {
      const detail = formatErrorDetail(error)
      this.install = { name, status: started ? 'verify' : 'registryError', ...(detail && { detail }) }
    } finally {
      if (signal.aborted && !started) this.install = undefined
    }
  }

  private async check(items: Installed[], signal: AbortSignal, recovery?: Interrupted) {
    const queue = items.values()
    const registry = await this.driver.registry().catch(() => '')
    const worker = async () => {
      for (const item of queue) {
        if (signal.aborted) break
        const result: Check = { runtime: this.runtime, name: item.name, registry, fingerprint: item.fingerprint, checkedAt: Date.now() }
        try {
          if (!registry) throw new Error('registry')
          const release = await this.lookup(item.name, this.runtime, registry, signal)
          if (!recovery || (release?.version === recovery.target && recovery.registry === registry && recovery.runtime === this.runtime)) {
            result.target = release?.version
            result.tag = release?.tag
          }
        } catch (error) {
          result.failed = true
          result.failure = error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'registryError'
          const detail = formatErrorDetail(error)
          if (detail) result.detail = detail
        }
        if (signal.aborted) break
        this.checks.set(item.name, result)
        this.checking.delete(item.name)
        this.progress!.completed++
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, items.length) }, worker))
    await this.persist()
  }

  private async current(plan: Candidate, inventory: Installed[], signal: AbortSignal): Promise<boolean> {
    const { before, registry, target } = plan
    const item = inventory.find(entry => entry.name === before.name)
    if (plan.direction === 'restore' ? item || !this.interrupted.has(before.name) : !item || !sameInstallation(item, before)) return false
    if (signal.aborted || !valid(target) || await this.driver.registry() !== registry) return false
    const release = await this.lookup(before.name, this.runtime, registry, signal)
    return release?.version === target && release.tag === plan.tag
  }

  private async apply(plans: Candidate[], signal: AbortSignal) {
    // Validate the whole selection before the first write, and each remaining item again after an earlier change.
    const stale = async (index: number) => {
      if (signal.aborted) return
      this.error = 'stale'
      this.steps[index].outcome = 'stale'
      this.checks.delete(this.steps[index].name)
      await this.persist()
    }
    for (const [index, plan] of plans.entries()) {
      if (signal.aborted) return
      if (!await this.current(plan, this.inventory, signal)) return stale(index)
    }
    const latest = new Map((await this.driver.inventory()).map(item => [item.name, item]))
    for (const [index, plan] of plans.entries()) {
      const actual = latest.get(plan.before.name)
      if (plan.direction === 'restore' ? actual : !actual || !sameInstallation(plan.before, actual)) return stale(index)
    }
    for (const [index, plan] of plans.entries()) {
      if (signal.aborted) break
      const { before, target, registry, direction } = plan
      const step = this.steps[index]
      if (index > 0 && !await this.current(plan, await this.driver.inventory(), signal)) {
        return stale(index)
      }
      if (signal.aborted) break
      step.outcome = 'running'
      this.checks.delete(before.name)
      this.interrupted.set(before.name, { before, target, registry, runtime: this.runtime })
      await this.persist()
      // Once replacement starts, let the native manager finish its current operation, even after Stop.
      const stepResult = signal.aborted
        ? { outcome: 'pending' as const }
        : unpack<Outcome>(await this.driver.replace(before, target, registry, direction === 'restore', plan.tag)
          .catch(error => ({ outcome: 'verify' as const, detail: formatErrorDetail(error) })))
      step.outcome = stepResult.outcome
      const cleanDetail = stepResult.detail ? sanitizeDiagnostic(stepResult.detail) : undefined
      if (cleanDetail) step.detail = cleanDetail
      else delete step.detail
      const actual = await this.driver.inventory()
      const after = actual.find(item => item.name === before.name)
      if (after) {
        this.interrupted.delete(before.name)
        if (step.outcome === 'done' || step.outcome === 'restart') {
          if (after.version !== target || after.enabled !== before.enabled || after.skip) step.outcome = 'verify'
          else this.checks.set(before.name, { name: before.name, runtime: this.runtime, fingerprint: after.fingerprint,
            target, registry, checkedAt: Date.now() })
        }
      } else if (step.outcome === 'stale' && direction !== 'restore') {
        // A user removed the package between review and the driver's final guard.
        this.interrupted.delete(before.name)
      } else step.outcome = 'missing'
      this.inventory = actual
      if (step.outcome === 'restart') this.restarts.set(before.name, target)
      this.progress!.completed++
      await this.persist()
      if (step.outcome === 'stale') this.error = 'stale'
      if (step.outcome !== 'done' && step.outcome !== 'restart') break
    }
  }

  async close() {
    this.closed = true
    await this.queue
    this.abort?.abort()
    // removeBundle waits for the plugin's disposer before it can finish removing its files.
    if (!this.unloading) await this.job
  }
}
