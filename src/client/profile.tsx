import type { Context } from '@deepseek-ai/cordis'
import type { PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots'
import { useSyncExternalStore } from 'react'

// DSH 0.3.0-rc.4, dsh-client-ui-settings. The native Plugins page shows settings pages through this Factory.
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap {
    'settings.section': { kind: 'list'; scope: 'root'; owner: { close: () => void } }
  }
  interface SlotFactoryMap {
    'settings.section.view': { scope: 'root'; props: { id: string; close: () => void } }
  }
}

const SECTION = 'atlas-profile'
const stay = () => {}
export type RenderFactory = PropsRenderFactories['renderFactorySlot']

/** Follow whether Profile currently contributes its settings page. It can be disabled at any time. */
export function createProfileSection(ctx: Pick<Context, 'slots'>) {
  const subscribe = (notify: () => void) => ctx.slots.subscribe('settings.section', notify)
  const present = () => ctx.slots.entries('settings.section').some(entry => entry.options.id === SECTION)
  return () => useSyncExternalStore(subscribe, present)
}

/** Profile keeps its own drafts, permissions and apply bar. Leaving Settings has no meaning inside this page. */
export function ProfileSettings({ render }: { render: RenderFactory }) {
  return <>{render('settings.section.view', { id: SECTION, close: stay })}</>
}
