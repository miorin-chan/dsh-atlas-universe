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
import { Page } from './page.js'

declare module '@deepseek-ai/cordis' {
  interface Context { atlasUniverse: Store['service'] }
}
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap { 'dsh-atlas-universe': Key }
}

const PACKAGE = '@miorin/dsh-atlas-universe'
export const inject = ['locale', 'slots', 'pluginNavigation']

export function apply(ctx: Context) {
  ctx.effect(() => ctx.locale.register(TAB, LABELS))
  const t = ctx.locale.bind(TAB)
  const store = createStore(() => ctx.pluginNavigation.openBundle(PACKAGE))
  ctx.effect(() => () => store.dispose())
  ctx.provide('atlasUniverse', store.service)
  function refresh() {
    if (store.read().snapshot?.phase === 'idle' || store.read().disconnected) void store.refresh()
  }
  ctx.on('connection/reset', refresh)
  ctx.inject(['remote'], scope => scope.effect(() => scope.remote.$on('plugin-manager/changed', refresh)))

  type Props = PropsRuntime<'plugins.tab'> | PropsRuntime<'plugins.bundle.config'>
  const subscribeLocale = (notify: () => void) => ctx.locale.subscribe(notify)
  const getLocale = () => ctx.locale.getSnapshot()
  function Panel(props: Props) {
    const locale = useSyncExternalStore(subscribeLocale, getLocale)
    const list = props.useRemoteAccess('pluginManager/listBundles')
    const install = props.useRemoteAccess('pluginManager/installBundle')
    const remove = props.useRemoteAccess('pluginManager/removeBundle')
    const detail = 'view' in props
    if (!list || (detail && props.view !== 'page')) return null
    return createElement(Page, {
      t, store, detail, locale: locale.active, canApply: install && remove,
      openPackage: detail ? (name: string) => ctx.pluginNavigation.openBundle(name) : props.openPackage,
    })
  }
  ctx.effect(() => ctx.slots.inject('plugins.tab', () => ctx.slots.register({
    name: 'plugins.tab', id: TAB, label: () => t('tab'), order: -850,
  }, Panel)))
  // Cross-plugin navigation can open a package but cannot select a contributed tab.
  // Reuse the same store and panel on our own package page for Profile deep links.
  ctx.effect(() => ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
    name: 'plugins.bundle.config', key: PACKAGE,
  }, Panel)))
}
