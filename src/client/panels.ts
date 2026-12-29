import type { Context } from '@deepseek-ai/cordis'
import type { PluginConfigViewProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type { StoredEntry } from '@deepseek-ai/dsh-client-ui-slots/client'
import { useSyncExternalStore, type ReactNode } from 'react'
import { SECTION } from './profile.js'
import { visibleInUniverse } from '../lib/catalog.js'

const CONFIG = 'plugins.bundle.config'
const ROWS = 'plugins.row.config'
const SECTIONS = 'settings.section'
const COPY = 'dsh-atlas-universe.plugin-config'
/** Render it with the package name of a plugin in `Panels.shown`. */
export const PANEL = 'dsh-atlas-universe.plugin-panel'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotFactoryMap {
    [PANEL]: { scope: 'root'; props: { plugin: string } }
  }
}

/** Where each running plugin keeps its settings. */
export interface Panels {
  /** Packages whose own panel can be rendered here. */
  shown: ReadonlySet<string>
  /** Packages whose panel only works on the native page. */
  stuck: ReadonlySet<string>
  /** Packages that configure single components on a page of their own. */
  parts: ReadonlySet<string>
  /** Settings pages by the module that registered them. */
  sections: ReadonlyMap<string, readonly string[]>
}

/** The slot of the copies is private to this module, so its registrations are typed here rather than in the slot map. */
interface Registry {
  register(options: { name: typeof COPY; key: string } & Pick<StoredEntry, 'locale' | 'inject' | 'store'>, component: StoredEntry['component']): () => void
  registerFactory(options: { name: typeof PANEL; scope: 'root'; children: Record<typeof COPY, { kind: 'keyed'; scope: 'root' }> },
    component: (props: { plugin: string; renderSlot(slot: typeof COPY, props: PluginConfigViewProps, options: { entryKey: string }): ReactNode }) => ReactNode): () => void
}

/**
 * HACK: only the native Plugins page may render `plugins.bundle.config`. Register every panel once more in a slot of
 * our own, so that DSH still binds its translations, stores and error boundary. docs/IMPLEMENTATION.md lists what this
 * relies on. Without it there are no panels, and rows open the native details.
 */
export function createPanels(ctx: Pick<Context, 'slots' | 'effect'>, own: string) {
  const { slots } = ctx
  const registry = slots as unknown as Registry
  const listeners = new Set<() => void>()
  let current: Panels | undefined
  function publish(value?: Panels) {
    current = value
    for (const notify of listeners) notify()
  }

  function start() {
    const copies = new Map<string, { entry: StoredEntry; remove: () => void }>()
    const stuck = new Set<string>()
    const stop = registry.registerFactory({ name: PANEL, scope: 'root', children: { [COPY]: { kind: 'keyed', scope: 'root' } } },
      ({ plugin, renderSlot }) => renderSlot(COPY, { view: 'page' }, { entryKey: plugin }))
    function update() {
      const panels = new Map(slots.entriesOfSlot(CONFIG).flatMap(entry =>
        entry.options.key && entry.options.key !== own && visibleInUniverse(entry.options.key) ? [[entry.options.key, entry] as const] : []))
      for (const [name, { entry, remove }] of copies) {
        if (panels.get(name) === entry) continue
        remove()
        copies.delete(name)
      }
      stuck.clear()
      for (const [name, entry] of panels) {
        if (copies.has(name)) continue
        // A slot has one declaring entry, so a panel with slots of its own cannot exist twice.
        if (entry.children) { stuck.add(name); continue }
        const { component, locale, inject, store } = entry
        try {
          copies.set(name, { entry, remove: registry.register({ name: COPY, key: name, locale, inject, store }, component) })
        } catch (error) {
          console.warn(`[${own}] cannot show the settings of ${name} here:`, error)
          stuck.add(name)
        }
      }
      const sections = new Map<string, string[]>()
      for (const { module, options: { id } } of slots.entries(SECTIONS)) {
        if (module && id && id !== SECTION) sections.set(module, [...sections.get(module) ?? [], id])
      }
      publish({
        shown: new Set(copies.keys()), stuck: new Set(stuck), sections,
        parts: new Set(slots.entries(ROWS).flatMap(({ options: { key } }) => key?.includes('#') ? [key.slice(0, key.indexOf('#'))] : [])),
      })
    }
    const unsubscribe = ([CONFIG, ROWS, SECTIONS] as const).map(name => slots.subscribe(name, update))
    update()
    return () => {
      for (const end of unsubscribe) end()
      // The factory takes its slot and every copy with it.
      stop()
      publish()
    }
  }

  ctx.effect(() => slots.inject(CONFIG, () => {
    try { return start() } catch (error) {
      console.warn(`[${own}] settings open on the native page:`, error)
      return () => {}
    }
  }))
  const subscribe = (notify: () => void) => {
    listeners.add(notify)
    return () => { listeners.delete(notify) }
  }
  return () => useSyncExternalStore(subscribe, () => current)
}
