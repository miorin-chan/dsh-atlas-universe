import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'

type Entries = Parameters<SlotRegistry['entriesOfSlot']>[0]

/**
 * HACK: find how to select a contributed tab on the Plugins page. In DSH 0.3.0-rc.4 every `pluginNavigation`
 * method switches to Installed, and a tab can only be selected from inside the page.
 *
 * Read the page's own store instead: `ui-plugin-manager/src/client/index.ts`, `main` registration with key
 * `plugins`. Its `create` returns one shared instance, and `setTab(id)` is what the native tab strip calls.
 * Two calls returning different instances mean the visible page is not listening, so return nothing.
 * Callers need another destination for that case. See docs/IMPLEMENTATION.md before upgrading DSH.
 */
export function tabSelector(slots: SlotRegistry): ((id: string) => void) | undefined {
  try {
    const store = slots.entriesOfSlot('main' as Entries).find(entry => entry.options.key === 'plugins')?.store
    if (!store || !('create' in store) || typeof store.create !== 'function') return
    const page = store.create()
    const select: unknown = page?.actions?.setTab
    if (typeof select === 'function' && store.create() === page) return id => { select(id) }
  } catch { /* A changed store shape is the same as no store. */ }
}
