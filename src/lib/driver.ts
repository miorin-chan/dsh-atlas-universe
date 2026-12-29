import { createHash } from 'node:crypto'
import { lstat, readFile, realpath } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { BundleInfo, ChangeResult, PluginInfo } from '@deepseek-ai/dsh-plugin-manager'
import semver from 'semver'
import { members, protectedServices, visibleInUniverse } from './catalog.js'
import { formatChangeFailure, formatManagementError } from '@miorin/dsh-plugin-manager-ui/diagnostic'
import type { BulkTarget, InstallOutcome, InstallSources, Member, Outcome, Skip } from './protocol.js'
import { compatibility } from './registry.js'

export interface Installed extends Member { fingerprint: string }
export interface Removal extends BulkTarget { fingerprint: string; blocked: boolean; linked: boolean }
export type DriverStepResult<T extends string> = { outcome: T; detail?: string }

const profile = '@miorin/dsh-atlas-profile'
const universe = '@miorin/dsh-atlas-universe'
const atlas = '@miorin/dsh-atlas'
const features = [...members].filter(name => name !== profile)

function digest(value: string): string {
  return createHash('sha256').update(value).digest('base64url')
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function readObject(path: string) {
  const data: unknown = JSON.parse(await readFile(path, 'utf8'))
  if (!record(data)) throw new Error('Invalid manifest')
  return data
}

// A component lives where its carrier would import it from: inside that package or beside it in the store.
async function componentManifest(carrier: string, name: string) {
  const from = createRequire(join(await realpath(carrier), 'package.json'))
  for (const modules of from.resolve.paths(name) ?? []) {
    const manifest = await readObject(join(modules, name, 'package.json')).catch(() => undefined)
    if (manifest?.name === name && semver.valid(String(manifest.version))) return manifest
  }
}

// On an incompatible-version error DSH may omit the entire display metadata.
// Use only the fixed, package-local, passive resources shipped by Atlas members.
async function offlineDetails(directory: string): Promise<Pick<Member, 'title' | 'icon'>> {
  const root = await realpath(directory)
  const resource = async (path: string) => {
    const file = join(root, path)
    if (await realpath(file) !== file) return
    const info = await lstat(file)
    if (info.isFile() && info.size <= 65536) return readFile(file)
  }
  const title: Record<string, string> = {}
  await Promise.all(['en', 'zh', 'ja', 'de', 'es', 'fr', 'pt', 'ru'].map(async locale => {
    try {
      const value = await resource(`locale/${locale}.json`)
      if (!value) return
      const data: unknown = JSON.parse(value.toString())
      if (record(data) && record(data.meta) && typeof data.meta.title === 'string') title[locale] = data.meta.title
    } catch { /* Incomplete locales fall back to English or the canonical package name. */ }
  }))
  const svg = await resource('icon.svg').catch(() => undefined)
  return { title, icon: svg && `data:image/svg+xml;base64,${svg.toString('base64')}` }
}

async function patchDigest(dir: string): Promise<string> {
  try { return digest(await readFile(join(dir, 'cordis.patch.yml'), 'utf8')) }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return digest('')
    throw error
  }
}

// Never return arbitrary dependency specs. Git, URL, alias and local path specs
// can carry credentials or private filesystem information.
function sourceOf(name: string, spec: unknown): string {
  if (typeof spec !== 'string') return 'unknown'
  if (/^(link|file):/.test(spec)) return 'local'
  if (!spec.startsWith(`${name}@`)) return 'unknown'
  const range = spec.slice(name.length + 1)
  return range && (range === 'latest' || semver.validRange(range) !== null) ? spec : 'unknown'
}

function protectedReason(name: string, source: string, enabled: boolean): Skip | undefined {
  if (!members.has(name)) return 'unverified'
  if (source === 'local') return 'local'
  if (source === 'unknown' || sourceOf(name, source) !== source) return 'unverified'
  const range = source.slice(name.length + 1)
  if (range.startsWith('~') || range.startsWith('=')) return 'pinned'
  const exact = semver.valid(range) === range
  const caret = range.startsWith('^') && semver.valid(range.slice(1)) === range.slice(1)
  if (range !== 'latest' && !exact && !caret) return 'unverified'
  if (enabled && protectedServices.has(name)) return 'service'
}

// The journal needs to compare selection after a version change and the patch
// while the bundle is absent. Keep their digests separate from package identity.
function fingerprint(item: Pick<Member, 'name' | 'version' | 'enabled' | 'source'>, runtime: string,
  patch: string, switches: string): string {
  const identity = [runtime, item.name, item.version, item.enabled, item.source, patch, switches]
  return `${patch}.${switches}.${digest(JSON.stringify(identity))}`
}

function rowsOf(bundle: BundleInfo, plugins: Map<string, PluginInfo>) {
  const rows: string[] = []
  const ids = new Set<string>()
  for (const row of bundle.rows) {
    if (ids.has(row.rowId)) return undefined
    ids.add(row.rowId)
    const plugin = row.entryId && plugins.get(row.entryId)
    if (bundle.enabled) {
      if (!plugin || plugin.moduleName !== row.moduleName || plugin.patchId !== row.rowId
        || plugin.fiberPhase === 'loading' || plugin.fiberPhase === 'unloading' || plugin.fiberPhase === 'failed') return undefined
    } else if (row.entryId) return undefined
    rows.push(JSON.stringify([row.rowId, row.moduleName, plugin ? plugin.enabled : null]))
  }
  return rows.length ? digest(JSON.stringify(rows.sort())) : '-'
}

function normalizedRegistry(raw: string | null): string {
  const invalid = new Error('Unverified registry')
  if (!raw || /[?#\s\\]/.test(raw)) throw invalid
  let url: URL
  try { url = new URL(raw) } catch { throw invalid }
  const loopback = ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname)
  if (url.username || url.password || (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:'))) throw invalid
  if (!url.pathname.endsWith('/')) url.pathname += '/'
  return url.href
}

function accepted(result: ChangeResult) {
  return result.application === 'applied' || result.application === 'restart-required'
}

const releaseTag = /^(?:latest|dsh-(?:0\.\d+\.\d+|[1-9]\d*\.\d+))$/

export function sameSources(a: InstallSources, b: InstallSources): boolean {
  return a.registry === b.registry && a.fallbacks.length === b.fallbacks.length && a.fallbacks.every((r, i) => r === b.fallbacks[i])
}

export class DshDriver {
  constructor(private readonly manager: Context['pluginManager'], private readonly profileDir: string,
    private readonly runtime: string) {}

  async registry(): Promise<string> {
    const { registry, resolved } = await this.manager.registries()
    return normalizedRegistry(registry ?? resolved)
  }

  // DSH may try configured mirrors on network or publication failures. Include
  // them in the consent even when pnpm might only ask the primary registry.
  async installSources(): Promise<InstallSources> {
    const { registry, resolved, fallbackRegistries } = await this.manager.registries()
    const primary = normalizedRegistry(registry ?? resolved)
    const fallbacks = [...new Set(fallbackRegistries.map(normalizedRegistry))].filter(url => url !== primary)
    return { registry: primary, fallbacks }
  }

  private async dependencies() {
    const data = await readObject(join(this.profileDir, 'package.json'))
    if (data.dependencies === undefined) return {}
    if (!record(data.dependencies)) throw new Error('Invalid dependencies')
    return data.dependencies
  }

  async inventory(): Promise<Installed[]> {
    return this.readInstalled(members)
  }

  private async readInstalled(names: ReadonlySet<string>): Promise<Installed[]> {
    const [bundles, entries, dependencies, patch] = await Promise.all([
      this.manager.listBundles(), this.manager.listPlugins(), this.dependencies(), patchDigest(this.profileDir),
    ])
    const plugins = new Map<string, PluginInfo>(entries.map(entry => [entry.entryId, entry]))
    const byName = new Map(bundles.map(bundle => [bundle.name, bundle]))
    // Another bundle can bring a member along. The native manager then has no record under the member's own name.
    const carriers = new Map<string, BundleInfo>()
    for (const bundle of bundles) {
      for (const { moduleName } of bundle.rows) {
        if (moduleName !== bundle.name && (bundle.enabled || !carriers.has(moduleName))) carriers.set(moduleName, bundle)
      }
    }
    const running = new Set(entries.filter(entry => entry.enabled).map(entry => entry.moduleName))
    const present = [...names].filter(name => Object.hasOwn(dependencies, name) || carriers.has(name)
      || byName.get(name)?.installed || byName.get(name)?.enabled)
    return Promise.all(present.map(async name => {
      const bundle = byName.get(name)
      const carrier = carriers.get(name)
      const via = bundle || Object.hasOwn(dependencies, name) ? undefined : carrier
      const source = sourceOf(name, bundle?.source)
      const enabled = bundle?.enabled || (!!carrier && running.has(name))
      const directory = join(this.profileDir, 'node_modules', name)
      const manifest = await (via ? componentManifest(join(this.profileDir, 'node_modules', via.name), name)
        : readObject(join(directory, 'package.json'))).catch(() => undefined)
      const version = via ? String(manifest?.version ?? '') : bundle?.version ?? ''
      const known = manifest && manifest.name === name && manifest.version === version && semver.valid(version)
        && record(manifest.dsh) && record(manifest.dsh.bundle)
      const status = known ? compatibility(manifest, this.runtime) : { compatibility: 'unknown' as const }
      const switches = bundle && rowsOf(bundle, plugins)
      const denied = bundle?.error?.code === 'incompatible-version' && status.compatibility === 'incompatible'
      const independent = bundle?.installed && bundle.availability === 'profile' && !bundle.official && !bundle.readOnlyReason
        && bundle.removable && !carrier && bundle.update === 'registry' && bundle.overrides.length === 0
        && bundle.rows.every(row => visibleInUniverse(row.moduleName))
        && (bundle.error === undefined || denied) && source === `${name}@${dependencies[name]}`
        && switches && (switches !== '-' || denied) && status.compatibility !== 'unknown'
      const skip = via ? 'bundled' : protectedReason(name, source, enabled) ?? (independent ? undefined : 'unverified')
      const meta = bundle?.meta ?? via?.rows.find(row => row.moduleName === name)?.meta
      const fallback: Pick<Member, 'title' | 'icon'> = denied && !meta?.title
        ? await offlineDetails(directory).catch(() => ({})) : {}
      const icon = meta?.icon ?? fallback.icon
      const detail = bundle?.error ? formatManagementError(bundle.error) : undefined
      return {
        name, version, enabled, source, ...status, skip, ...via && { via: via.name }, title: meta?.title ?? fallback.title,
        icon: icon?.startsWith('data:image/') ? icon : undefined,
        ...detail && { detail },
        fingerprint: fingerprint({ name, version, enabled, source }, this.runtime, patch, switches ?? '?'),
      }
    }))
  }

  // listBundles can omit a disabled, unreadable or non-bundle dependency. Only
  // an absent dependency AND absent package directory permit a recovery install.
  private async absent(name: string, dependencies?: Record<string, unknown>): Promise<boolean> {
    if (Object.hasOwn(dependencies ?? await this.dependencies(), name)) return false
    try {
      await lstat(join(this.profileDir, 'node_modules', name))
      return false
    }
    catch (error) { return (error as NodeJS.ErrnoException).code === 'ENOENT' }
  }

  async canInstall(name: string): Promise<boolean> {
    return (await this.installable([name])).has(name)
  }

  async installable(names: readonly string[]): Promise<ReadonlySet<string>> {
    const candidates = new Set(names.filter(name => members.has(name)))
    if (!candidates.size) return candidates
    const [bundles, plugins, dependencies] = await Promise.all([
      this.manager.listBundles(), this.manager.listPlugins(), this.dependencies(),
    ])
    // An incompatible Atlas carrier can have no declared rows in the native inventory.
    if (Object.hasOwn(dependencies, atlas)) candidates.delete(profile)
    for (const bundle of bundles) {
      candidates.delete(bundle.name)
      for (const row of bundle.rows) candidates.delete(row.moduleName)
    }
    for (const plugin of plugins) candidates.delete(plugin.moduleName)
    await Promise.all([...candidates].map(async name => {
      if (!await this.absent(name, dependencies)) candidates.delete(name)
    }))
    return candidates
  }

  /** Remove only the profile dependency that owns the reviewed package. A foreign
   * carrier is never a proxy for removing the Atlas component it provides. */
  async removals(): Promise<Removal[]> {
    const [bundles, entries, dependencies] = await Promise.all([
      this.manager.listBundles(), this.manager.listPlugins(), this.dependencies(),
    ])
    const byName = new Map(bundles.filter(bundle => bundle.installed).map(bundle => [bundle.name, bundle]))
    const switches = new Map<string, boolean>(entries.map(entry => [entry.entryId, entry.enabled]))
    const foreign = new Set<string>()
    for (const bundle of bundles) {
      if ((!bundle.installed && !bundle.enabled) || members.has(bundle.name) || bundle.name === atlas || bundle.name === universe) continue
      for (const row of bundle.rows) foreign.add(row.moduleName)
    }
    // A disabled copy from a previous setup must go before the active owner.
    const owners = byName.get(universe)?.enabled ? [atlas, universe] : [universe, atlas]
    const present = [...features, profile, ...owners].filter(name => byName.has(name) || Object.hasOwn(dependencies, name) || foreign.has(name))
    return Promise.all(present.map(async (name): Promise<Removal> => {
      const bundle = byName.get(name)
      const version = bundle?.version && semver.valid(bundle.version) ? bundle.version : ''
      const management = name === profile || name === universe || name === atlas
      // A dependency key alone can be an alias. Inspect the installed manifest
      // without importing it, including when an incompatible bundle has no rows.
      const manifest = bundle && await readObject(join(this.profileDir, 'node_modules', name, 'package.json')).catch(() => undefined)
      const dependency = dependencies[name]
      const linked = typeof dependency === 'string' && dependency.startsWith('link:')
      const blocked = foreign.has(name) || !version || !bundle?.removable || bundle.official || !!bundle.readOnlyReason
        || bundle.availability !== 'profile' || typeof dependency !== 'string'
        || bundle.rows.some(row => !visibleInUniverse(row.moduleName))
        || manifest?.name !== name || manifest.version !== version || !record(manifest.dsh) || !record(manifest.dsh.bundle)
      // Only this dependency and its switches participate. Removing an earlier
      // package may change the profile patch without altering this approval.
      const rows = bundle?.rows.map(row => JSON.stringify([row.rowId, row.moduleName,
        row.entryId ? switches.get(row.entryId) : null])).sort()
      const fingerprint = digest(JSON.stringify([name, version, bundle?.source, dependency, bundle?.enabled, rows]))
      return { name, version, fingerprint, blocked, linked, ...(management && { management: true }) }
    }))
  }

  async remove(before: Removal, signal: AbortSignal): Promise<DriverStepResult<'done' | 'restart' | 'stale' | 'failed' | 'verify'>> {
    const { name } = before
    const remaining = await this.removals()
    const current = remaining.find(item => item.name === name)
    if (!current || current.blocked || before.blocked || current.fingerprint !== before.fingerprint
      || current.version !== before.version || current.management !== before.management || signal.aborted) return { outcome: 'stale' }
    // If a feature appeared while confirming this step, keep both management entries.
    if (current.management && (remaining[0] !== current || remaining.some(item => item.blocked))) return { outcome: 'stale' }
    const result = await this.manager.removeBundle(name)
    const ok = accepted(result) && !result.error && result.stage === 'remove' && (!result.target || result.target === name)
    const detail = !ok && formatChangeFailure(result)
    // Removing the active manager disposes this plugin during the native call.
    // No subsequent call through its context is valid in that case.
    if (name !== universe && name !== atlas) {
      const after = (await this.removals()).find(item => item.name === name)
      // pnpm can leave a link: symlink behind. For these packages the native
      // inventory and profile dependency are authoritative. Never delete the link or its source.
      if (after || !ok || (!current.linked && !await this.absent(name))) {
        const unchanged = after?.fingerprint === current.fingerprint
        return { outcome: !ok && unchanged ? 'failed' : 'verify', ...(detail && { detail }) }
      }
    }
    if (!ok) return { outcome: result.changed ? 'verify' : 'failed', ...(detail && { detail }) }
    return { outcome: result.application === 'restart-required' ? 'restart' : 'done' }
  }

  async install(name: string, version: string, tag: string, sources: InstallSources, signal: AbortSignal): Promise<DriverStepResult<InstallOutcome>> {
    if (!members.has(name) || semver.valid(version) !== version || !releaseTag.test(tag)
      || !sameSources(sources, await this.installSources()) || !await this.canInstall(name) || signal.aborted) return { outcome: 'stale' }
    // Install the reviewed exact version so pnpm's minimumReleaseAge cannot rewrite a dist-tag to an older line.
    // Keep the manager's script policy intact. An approval must be given in the native Plugins UI.
    const result = await this.manager.installBundle(`${name}@${version}`, {
      expected: { name, version }, registry: sources.registry, enabled: true, saveExact: true,
    })
    const [after] = await this.readInstalled(new Set([name]))
    if (!accepted(result)) {
      const detail = formatChangeFailure(result)
      if (after || result.changed || !await this.absent(name)) return { outcome: 'verify', ...(detail && { detail }) }
      if (result.pendingBuilds?.length || result.packageResult?.kind === 'build-blocked') return { outcome: 'scripts', ...(detail && { detail }) }
      return { outcome: result.error?.code === 'unexpected-package' ? 'stale' : 'failed', ...(detail && { detail }) }
    }
    const approved = [sources.registry, ...sources.fallbacks]
    if (!result.registries?.length || result.registries.some((source, i) => source !== approved[i])
      || result.bundle !== name || result.version !== version || after?.version !== version || !after.enabled
      || after.compatibility !== 'compatible' || (after.skip && after.skip !== 'service')) return { outcome: 'verify' }
    return { outcome: result.application === 'restart-required' ? 'restart' : 'done' }
  }

  async replace(before: Installed, target: string, registry: string, recovery: boolean, tag: string): Promise<DriverStepResult<Outcome>> {
    const { name, enabled } = before
    if (before.skip || protectedReason(name, before.source, enabled) || !semver.valid(before.version)
      || semver.valid(target) !== target || semver.eq(before.version, target)
      || !releaseTag.test(tag)) return { outcome: 'stale' }
    const [patch, switches] = before.fingerprint.split('.')
    if (fingerprint(before, this.runtime, patch, switches) !== before.fingerprint) return { outcome: 'stale' }
    const read = async () => (await this.readInstalled(new Set([name])))[0]
    const install = (spec: string, version: string) => this.manager.installBundle(spec, {
      enabled, expected: { name, version }, registry, saveExact: true,
    })
    let changing = false
    let restart = false
    try {
      if (registry !== await this.registry() || patch !== await patchDigest(this.profileDir)) return { outcome: 'stale' }
      const current = await read()
      if (recovery) {
        if (current || !await this.absent(name)) return { outcome: 'stale' }
      } else {
        if (!current || current.skip || current.fingerprint !== before.fingerprint) return { outcome: 'stale' }
        changing = true
        const removal = await this.manager.removeBundle(name)
        const remaining = await read()
        if (removal.error?.code === 'stop-profile' && !removal.changed && remaining?.fingerprint === before.fingerprint
          && !remaining.skip) {
          // Startup-only profiles cannot remove live bundles but can install
          // the target over the running version. Activation waits for restart.
          restart = true
        } else {
          const detail = accepted(removal) ? undefined : formatChangeFailure(removal)
          if (remaining) return remaining.fingerprint === before.fingerprint && !accepted(removal) ? { outcome: 'failed', ...(detail && { detail }) } : { outcome: 'verify', ...(detail && { detail }) }
          if (!await this.absent(name)) return { outcome: 'verify', ...(detail && { detail }) }
          if (!accepted(removal)) return { outcome: 'missing', ...(detail && { detail }) }
          restart = removal.application === 'restart-required'
        }
      }
      if (patch !== await patchDigest(this.profileDir)) return { outcome: changing ? 'verify' : 'stale' }
      changing = true
      // Pin the reviewed exact version so pnpm resolves it directly instead of downgrading a dist-tag.
      const result = await install(`${name}@${target}`, target)
      const after = await read()
      if (!after) {
        if (!await this.absent(name)) return { outcome: 'verify' }
        const detail = accepted(result) ? undefined : formatChangeFailure(result)
        // Only a definite failure following our own removal permits a single
        // repair attempt. A lost response or a new selection never does.
        if (recovery || (result.application !== 'failed' && result.application !== 'cancelled')
          || result.stage !== 'install' || result.changed
          || patch !== await patchDigest(this.profileDir)) return { outcome: 'missing', ...(detail && { detail }) }
        const restored = await install(`${name}@${before.version}`, before.version)
        const original = await read()
        if (!original) return await this.absent(name) ? { outcome: 'missing', ...(detail && { detail }) } : { outcome: 'verify', ...(detail && { detail }) }
        const [origPatch, origSwitches] = original.fingerprint.split('.')
        const matchesBefore = fingerprint({ ...original, source: before.source }, this.runtime, origPatch, origSwitches) === before.fingerprint
        if (restored.application === 'applied' && restored.registries?.at(-1) === registry && matchesBefore) {
          return { outcome: 'failed', ...(detail && { detail }) }
        }
        return { outcome: 'verify', ...(detail && { detail }) }
      }
      if (!accepted(result)) {
        const detail = formatChangeFailure(result)
        return { outcome: after.fingerprint === before.fingerprint ? 'failed' : 'verify', ...(detail && { detail }) }
      }
      const [nextPatch, nextSwitches] = after.fingerprint.split('.')
      const used = result.registries?.at(-1)
      if (result.bundle !== name || result.version !== target || after.version !== target || after.enabled !== enabled
        || after.skip || after.compatibility !== 'compatible' || nextPatch !== patch
        || after.source !== `${name}@${target}`
        || (switches !== '-' && nextSwitches !== switches) || used !== registry) return { outcome: 'verify' }
      return { outcome: restart || result.application === 'restart-required' ? 'restart' : 'done' }
    } catch {
      if (!changing) return { outcome: 'verify' }
      try {
        if (!await read() && await this.absent(name)) return { outcome: 'missing' }
      } catch { /* A lost reply cannot establish that the package is absent. */ }
      return { outcome: 'verify' }
    }
  }
}
