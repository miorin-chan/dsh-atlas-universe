import { createPreferenceField, type PreferenceCodec } from '@miorin/dsh-client-preferences'
import { fetchBridge } from '@miorin/dsh-http-bridge/client'
import { ROUTE, type Action, type Member, type Snapshot } from '../lib/protocol.js'
import type { DiscoveryEntry } from '../lib/discovery.js'
import { members, visibleInUniverse } from '../lib/catalog.js'

/**
 * `here` marks a target the open tab shows itself. The package page handles every other one.
 * `linked` marks the counterpart of a click beside the list, which keeps the focus.
 * `unfold` also opens the settings beneath the row.
 */
export type Destination = { name: string; back?: () => void; here?: boolean; linked?: boolean; unfold?: boolean }
/** One of the entries that belong to a package. */
export interface Place { title: string; index: number; total: number }
/** Show the entry of a package that comes up on this turn. Turns count from zero and never wrap by themselves. */
export type Follow = (name: string, turn: number) => Place | undefined
interface State {
  snapshot?: Snapshot
  bulkDialog?: string
  destination?: Destination
  /** The open preview. `lookup` asks for an installable version right away. */
  discovery?: { name: string; lookup?: boolean }
  sending?: boolean
  disconnected?: boolean
  selection: ReadonlySet<string>
  /** Whether a wide page shows Profile beside the list. */
  compare: boolean
  /** Contributed by a Profile page that can show the settings of one package. */
  follow?: Follow
  /** Whether a click on either side scrolls the other one to its counterpart. */
  link: boolean
  /** What the last such click led to. A `total` of zero means that nothing matched. */
  located?: Omit<Place, 'title'> & { name: string; title?: string }
}

const COMPARE = 'dsh.atlas-universe.compare.v1'
const compareCodec: PreferenceCodec<boolean> = {
  parse: raw => raw !== 'off',
  format: open => open ? null : 'off',
  validate: (value): value is boolean => typeof value === 'boolean',
  equals: Object.is,
}

export function selectable(m: Member): boolean {
  return !m.skip && !!m.ticket && !!m.target && m.check === 'change' &&
    (m.recovery ? m.direction === 'restore' : m.direction === 'upgrade' || m.direction === 'rollback')
}

// Keep explicit choices (including deselection) only for the same Host-issued plan.
function reconcile(before: State, next: Snapshot) {
  const previous = new Set(before.snapshot?.members.filter(selectable).map(m => m.ticket))
  const selected = new Set<string>()
  for (const m of next.members) {
    if (!selectable(m) || !m.ticket) continue
    if (previous.has(m.ticket) ? before.selection.has(m.ticket) :
      (!before.destination || before.destination.name === m.name) &&
      m.compatibility === 'incompatible' && m.direction === 'upgrade' && !m.recovery) selected.add(m.ticket)
  }
  return selected
}

async function post(action: Action, signal: AbortSignal): Promise<Snapshot> {
  const response = await fetchBridge(ROUTE, { method: 'POST', json: action, signal })
  if (!response.ok) throw new Error('HTTP')
  const data: Snapshot = await response.json()
  if (typeof data.runtime !== 'string' || !['checking', 'applying', 'idle'].includes(data.phase) ||
    !Array.isArray(data.members) || !Array.isArray(data.steps) ||
    !data.members.every(m => m && typeof m.name === 'string' && typeof m.version === 'string' &&
      typeof m.source === 'string' && typeof m.enabled === 'boolean') ||
    !data.steps.every(s => s && typeof s.name === 'string' && typeof s.outcome === 'string')) throw new Error('snapshot')
  return data
}

/** The offline catalog. It loads with the page, or when another plugin needs its suggestions. */
export interface Catalog {
  /** Resolves once it is there or could not be loaded. */
  load(): Promise<void>
  /** Empty until then. */
  discover(locale: string): readonly DiscoveryEntry[]
}

/** Leaving Settings has no meaning inside this page. The function also identifies the embedded copy. */
export const stay = () => {}

/** One request at a time. Only active operations schedule another read, even after leaving the tab. */
export function createStore(navigate: () => void, home: () => void, catalog: Catalog, stillEnabled: () => Promise<boolean>) {
  const comparePref = createPreferenceField({
    key: COMPARE,
    codec: compareCodec,
    onWriteFailure: 'temporary',
  })
  let state: State = { selection: new Set(), compare: comparePref.getSnapshot(), link: false }
  const listeners = new Set<() => void>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let current: AbortController | undefined
  let disposed = false
  let stopRequested = false
  let retries = 0
  let reveal: (() => void) | undefined
  let turn: { from: string; count: number } | undefined
  /** Clicking the same entry again moves on to its next counterpart. */
  function next(from: string) {
    turn = { from, count: turn?.from === from ? turn.count + 1 : 0 }
    return turn.count
  }
  function publish(patch: Partial<State>) {
    if (disposed) return
    state = { ...state, ...patch }
    for (const notify of listeners) notify()
  }
  function approachingSelfRemoval() {
    const bulk = state.snapshot?.bulk
    // The last feature and the owner can both go away between consecutive snapshots.
    return bulk?.kind === 'remove' && bulk.status === 'applying' && bulk.steps.at(-1)?.management &&
      bulk.steps.filter(step => !step.management && (step.outcome === 'pending' || step.outcome === 'running')).length <= 1
  }
  async function request(action: Action): Promise<void> {
    if (disposed) return
    if (current) {
      if (action.action === 'stop') stopRequested = true
      if (action.action === 'snapshot' || state.sending || state.snapshot?.phase !== 'idle') return
      // User actions take priority over an unrelated background refresh. The Host
      // checks every reviewed ticket against the current inventory before a write.
      current.abort()
    }
    clearTimeout(timer)
    const controller = current = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 30000)
    if (action.action !== 'snapshot') publish({ sending: true })
    let polling = state.snapshot?.phase === 'checking' || state.snapshot?.phase === 'applying' ||
      action.action === 'check' || action.action === 'apply' || action.action === 'previewInstall' || action.action === 'install' ||
      action.action === 'previewBulk' || action.action === 'applyBulk'
    try {
      // The Host route disappears before the tab does. While DSH detaches the
      // owner, only query the native inventory. A failed removal can re-enable it.
      if (action.action === 'snapshot' && approachingSelfRemoval()) {
        if (!await stillEnabled() || disposed || current !== controller) return
      }
      const snapshot = await post(action, controller.signal)
      if (disposed || current !== controller) return
      retries = 0
      polling = snapshot.phase !== 'idle'
      const selection = action.action === 'apply' || (snapshot.phase === 'applying' && !snapshot.install) || snapshot.error === 'stale'
        ? new Set<string>() : reconcile(state, snapshot)
      publish({ snapshot, disconnected: false, sending: false, selection })
    } catch {
      if (disposed || current !== controller) return
      // Never retry a write on transport loss. Ask the Host for the actual result instead.
      publish({ snapshot: undefined, disconnected: true, sending: false, selection: new Set() })
      polling = (polling || retries > 0) && ++retries <= 3
    } finally {
      clearTimeout(timeout)
      if (!disposed && current === controller) {
        current = undefined
        const stop = stopRequested && !!state.snapshot && polling
        stopRequested = false
        if (stop) void request({ action: 'stop' })
        else if (polling) timer = setTimeout(refresh, retries ? 1000 * retries : approachingSelfRemoval() ? 1500 : 450)
      }
    }
  }
  const refresh = () => request({ action: 'snapshot' })
  const subscribe = (notify: () => void) => {
    listeners.add(notify)
    return () => { listeners.delete(notify) }
  }
  const stopCompareSync = comparePref.subscribe(() => {
    const nextCompare = comparePref.getSnapshot()
    if (!disposed && state.compare !== nextCompare) publish({ compare: nextCompare })
  })
  return {
    read: () => state, subscribe, refresh, request,
    showBulk(id?: string) { publish({ bulkDialog: id }) },
    select(selection: ReadonlySet<string>) { publish({ selection }) },
    compare(compare: boolean) {
      comparePref.set(compare)
      if (!disposed && state.compare !== compare) publish({ compare })
    },
    link(link: boolean) {
      if (link === state.link) return
      turn = undefined
      publish({ link, ...(link && { located: undefined }) })
    },
    /** A linked click in the list. */
    pick(name: string) {
      publish({ located: { index: 0, total: 0, ...state.follow?.(name, next(`list ${name}`)), name } })
    },
    closeDestination() { publish({ destination: undefined }) },
    closeDiscovery() { publish({ discovery: undefined }) },
    preview(name: string, lookup = false) { publish({ discovery: { name, lookup } }) },
    /** An open tab shows previews and targets without leaving the page. `show` clears whatever covers the list. */
    attach(show: () => void) {
      reveal = show
      return () => {
        if (reveal !== show) return
        reveal = undefined
        publish({ discovery: undefined, ...(state.destination?.here && { destination: undefined }) })
      }
    },
    service: {
      getSnapshot: () => state.snapshot,
      subscribe,
      /** Afterwards both the snapshot and the suggestions are current. */
      async refresh() { await Promise.all([refresh(), catalog.load()]) },
      suggestions(locale: string) {
        const snapshot = state.snapshot
        if (!snapshot || snapshot.error || snapshot.phase !== 'idle') return []
        const present = new Set(snapshot.members.map(member => member.name))
        return catalog.discover(locale).flatMap(({ name, suggestion }) =>
          suggestion && !present.has(name) ? [{ name, text: suggestion }] : [])
      },
      /** Show the whole page with Profile beside the list. A column folded by hand stays folded after a reload. */
      openHome() {
        if (disposed) return
        publish({ destination: undefined, discovery: undefined, compare: true })
        home()
      },
      /** A settings page knows its surroundings only by the `close` it receives. Tell whether that one is ours. */
      embeds: (close: () => void) => close === stay,
      linked: () => state.link,
      /** The settings page beside the list tells how to show the settings of one package. */
      follow(show: Follow) {
        publish({ follow: show })
        return () => { if (state.follow === show) publish({ follow: undefined }) }
      },
      /** A linked click on a settings entry that stands for these packages. */
      locate(entry: string, packages: readonly string[]) {
        const names = packages.filter(visibleInUniverse)
        if (disposed || !state.link || !names.length) return
        const total = names.length, index = next(`settings ${entry}`) % total, name = names[index]
        reveal?.()
        publish({ destination: { name, here: true, linked: true }, discovery: undefined, located: { name, index, total } })
      },
      /** Unfold the settings of an installed package in the list. Only an open tab can, and tells whether it does. */
      unfold(name: string) {
        if (disposed || !reveal || !visibleInUniverse(name)) return false
        reveal()
        publish({ destination: { name, here: true, unfold: true }, discovery: undefined })
        return true
      },
      openDiscovery(name: string) {
        if (disposed || !members.has(name)) return
        publish({ discovery: { name }, destination: undefined })
        if (!reveal) navigate()
      },
      open(name: string, back?: () => void) {
        if (disposed || !visibleInUniverse(name)) return
        const m = state.snapshot?.members.find(row => row.name === name)
        const select = m && selectable(m) && m.compatibility === 'incompatible' && m.direction === 'upgrade'
        const here = !!reveal
        reveal?.()
        publish({ destination: { name, back, here }, discovery: undefined, selection: new Set(select ? [m.ticket!] : []) })
        if (!here) navigate()
      },
    },
    dispose() {
      disposed = true
      stopCompareSync()
      comparePref.dispose()
      clearTimeout(timer)
      current?.abort()
      reveal = undefined
      state = { selection: new Set(), compare: state.compare, link: false }
      listeners.clear()
    },
  }
}
export type Store = ReturnType<typeof createStore>
