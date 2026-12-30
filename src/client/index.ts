/**
 * The Client entry: the tab, the settings of Universe's own package, and the service for other plugins.
 *
 * Every page loads this module, so what the page itself shows stays out of it: `panel-chunk.ts`
 * brings the page, its dictionaries and the offline catalog when they are first needed.
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remote-access/client'
import type { BundleInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { PluginDetailProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type {} from '@deepseek-ai/dsh-client-connection/client'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { createElement, useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { TAB } from '../lib/protocol.js'
import { isFlagged } from '../lib/package-flags.js'
import type { Session } from './browser.js'
import type { Key } from './labels.js'
import { createLazyPart, LazyPanel, type PanelFile } from '@miorin/dsh-client-micro-ui/lazy-panel'
import { tabSelector } from './open-tab.js'
import { createPanels } from './panels.js'
import { registerPluginTab } from '@miorin/dsh-plugin-manager-ui/plugin-tab'
import { createProfileSection, type RenderFactory } from './profile.js'
import type { SearchExtension } from './search.js'
import { createStore, type Store } from './store.js'
import { TAB_LABEL } from './tab-label.js'

declare module '@deepseek-ai/cordis' {
  interface Context { atlasUniverse: Store['service'] & { workflowBadge(name: string, title: string): ReactNode } }
}
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    'dsh-atlas-universe': 'tab'
    'dsh-atlas-universe.panel': Key
  }
}
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap {
    'shell.overlay': { kind: 'list'; scope: 'root' }
  }
}

type PanelChunk = typeof import('./panel-chunk.js')
/** `panel-chunk.ts`, which the build writes to `client.panel.js`. */
declare const __DSH_LOAD_PANEL__: PanelFile<PanelChunk>

const PACKAGE = '@miorin/dsh-atlas-universe'
/** Dictionaries of the page. They are registered when it loads. */
const PANEL_NS = 'dsh-atlas-universe.panel'
export const inject = ['locale', 'slots', 'pluginNavigation', 'remote', 'remote.pluginManager'] satisfies
  (keyof Context | 'remote.pluginManager')[]
export type PluginContext = Pick<Context,
  Extract<(typeof inject)[number], keyof Context> | 'effect' | 'get' | 'inject' | 'on' | 'provide'
>

export function apply(ctx: PluginContext) {
  ctx.effect(() => ctx.locale.register(TAB, TAB_LABEL))
  const tabText = ctx.locale.bind(TAB)
  const t = ctx.locale.bind(PANEL_NS)
  const panel = createLazyPart(__DSH_LOAD_PANEL__, page => [page, ctx.locale.register(PANEL_NS, page.LABELS)])
  ctx.effect(() => () => panel.dispose())
  const openPackagePage = () => ctx.pluginNavigation.openBundle(PACKAGE)
  const store = createStore(openPackagePage, () => {
    const select = tabSelector(ctx.slots)
    if (!select) return openPackagePage()
    ctx.pluginNavigation.openList()
    select(TAB)
  }, {
    load: panel.load,
    discover(locale) {
      const state = panel.getSnapshot()
      return state.status === 'ready' ? state.part.discover(locale) : []
    },
  }, async () => {
    const result = await ctx.remote.pluginManager.listBundles({})
    return !result.ok || result.value.some((bundle: BundleInfo) => bundle.enabled &&
      (bundle.name === PACKAGE || bundle.rows?.some(row => row.moduleName === PACKAGE)))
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
  ctx.inject(['atlasPluginSearch'], (scope: Pick<Context, 'get'>) => {
    const value = scope.get('atlasPluginSearch') as SearchExtension | undefined
    if (typeof value?.Engine !== 'function' || value.supportsBundleFilter !== true) return
    update(value)
    return () => { if (extension === value) update() }
  })
  ctx.effect(() => () => store.dispose())
  function refresh() {
    if (store.read().snapshot?.phase === 'idle' || store.read().disconnected) void store.refresh()
  }
  ctx.on('connection/reset', refresh)
  ctx.effect(() => ctx.remote.$on('plugin-manager/changed', refresh))

  type Props = (PropsRuntime<'plugins.tab'> | PropsRuntime<'plugins.bundle.config'>) & { renderFactorySlot?: RenderFactory }
  const subscribeLocale = (notify: () => void) => ctx.locale.subscribe(notify)
  const getLocale = () => ctx.locale.getSnapshot()
  // Native details and Profile can open before the tab. Only matching packages need the dictionaries.
  function Notice({ name, title }: { name: string; title?: string }) {
    const locale = useSyncExternalStore(subscribeLocale, getLocale)
    const state = useSyncExternalStore(panel.subscribe, panel.getSnapshot)
    useEffect(() => { void panel.load() }, [])
    return state.status === 'ready' ? createElement(state.part.PackageBadges, { name, title, locale: locale.active }) : null
  }
  function workflowBadge(name: string, title?: string) {
    return isFlagged(name) ? createElement(Notice, { name, title }) : null
  }
  ctx.provide('atlasUniverse', { ...store.service, workflowBadge })
  ctx.effect(() => ctx.slots.inject('plugins.detail.badge', () => ctx.slots.register({
    name: 'plugins.detail.badge', id: PACKAGE,
  }, ({ subject }: PluginDetailProps) => subject.kind === 'bundle' ? workflowBadge(subject.pkg.name) : null)))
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
    return createElement(LazyPanel<PanelChunk>, { part: panel, t, Button, children: ({ Browser }) => createElement(Browser, {
      ctx, search, session, useRemoteAccess: props.useRemoteAccess, canInstall: install, canRemove: remove,
      profile: detail || !profile ? undefined : props.renderFactorySlot, panels, render: props.renderFactorySlot,
      t, store, detail, locale: locale.active, canApply: install && remove,
      openPackage: detail ? (name: string) => ctx.pluginNavigation.openBundle(name) : props.openPackage,
    }) })
  }
  registerPluginTab(ctx, { id: TAB, label: () => tabText('tab'), Panel })
  // Profile deep links to one plugin use the public package navigation. Show the same store and panel there.
  ctx.effect(() => ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
    name: 'plugins.bundle.config', key: PACKAGE,
  }, Panel)))
}
