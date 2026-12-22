import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remote-access/client'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type {} from '@deepseek-ai/dsh-client-connection/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { createElement, useSyncExternalStore } from 'react'
import { TAB } from '../lib/protocol.js'
import { LABELS, type Key } from './labels.js'
import { createStore, type Store } from './store.js'
import { Browser, type Session } from './browser.js'
import { tabSelector } from './open-tab.js'
import { createPanels } from './panels.js'
import { registerPluginTab } from './plugin-tab.js'
import { createProfileSection, type RenderFactory } from './profile.js'
import type { SearchExtension } from './search.js'

declare module '@deepseek-ai/cordis' {
  interface Context { atlasUniverse: Store['service'] }
}
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap { 'dsh-atlas-universe': Key }
}

const PACKAGE = '@miorin/dsh-atlas-universe'
export const inject = ['locale', 'slots', 'pluginNavigation', 'remote', 'remote.pluginManager']

export function apply(ctx: Context) {
  ctx.effect(() => ctx.locale.register(TAB, LABELS))
  const t = ctx.locale.bind(TAB)
  const openPackagePage = () => ctx.pluginNavigation.openBundle(PACKAGE)
  const store = createStore(openPackagePage, () => {
    const select = tabSelector(ctx.slots)
    if (!select) return openPackagePage()
    ctx.pluginNavigation.openList()
    select(TAB)
  })
  const session: Session = { query: '' }
  const useProfileSection = createProfileSection(ctx)
  const usePanels = createPanels(ctx, PACKAGE)
  let extension: SearchExtension | undefined
  const listeners = new Set<() => void>()
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }
  function update(value?: SearchExtension) {
    extension = value
    for (const notify of listeners) notify()
  }
  ctx.inject(['atlasPluginSearch'], scope => {
    const value = scope.get('atlasPluginSearch') as SearchExtension | undefined
    if (typeof value?.Engine !== 'function') return
    update(value)
    return () => { if (extension === value) update() }
  })
  ctx.effect(() => () => store.dispose())
  ctx.provide('atlasUniverse', store.service)
  function refresh() {
    if (store.read().snapshot?.phase === 'idle' || store.read().disconnected) void store.refresh()
  }
  ctx.on('connection/reset', refresh)
  ctx.effect(() => ctx.remote.$on('plugin-manager/changed', refresh))

  type Props = (PropsRuntime<'plugins.tab'> | PropsRuntime<'plugins.bundle.config'>) & { renderFactorySlot?: RenderFactory }
  const subscribeLocale = (notify: () => void) => ctx.locale.subscribe(notify)
  const getLocale = () => ctx.locale.getSnapshot()
  function Panel(props: Props) {
    const locale = useSyncExternalStore(subscribeLocale, getLocale)
    const search = useSyncExternalStore(subscribe, () => extension)
    const list = props.useRemoteAccess('pluginManager/listBundles')
    const install = props.useRemoteAccess('pluginManager/installBundle')
    const remove = props.useRemoteAccess('pluginManager/removeBundle')
    const profile = useProfileSection()
    const panels = usePanels()
    const detail = 'view' in props
    if (!list || (detail && props.view !== 'page')) return null
    return createElement(Browser, {
      ctx, search, session, useRemoteAccess: props.useRemoteAccess, canInstall: install,
      profile: detail || !profile ? undefined : props.renderFactorySlot, panels, render: props.renderFactorySlot,
      t, store, detail, locale: locale.active, canApply: install && remove,
      openPackage: detail ? (name: string) => ctx.pluginNavigation.openBundle(name) : props.openPackage,
    })
  }
  registerPluginTab(ctx, { id: TAB, label: () => t('tab'), Panel })
  // Profile deep links to one plugin use the public package navigation. Show the same store and panel there.
  ctx.effect(() => ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
    name: 'plugins.bundle.config', key: PACKAGE,
  }, Panel)))
}
