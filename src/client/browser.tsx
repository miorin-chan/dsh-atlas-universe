import type { Context } from '@deepseek-ai/cordis'
import type { BundleInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-plugin-manager/remote'
import { DESKTOP_ONLY_BUNDLES, HIDDEN_BUNDLES } from '@deepseek-ai/dsh-official-bundles'
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type FC, type ReactNode } from 'react'
import { discover, matches, type DiscoveryEntry } from '../lib/discovery.js'
import { members } from '../lib/catalog.js'
import type { Member } from '../lib/protocol.js'
import { Page, type Props } from './page.js'
import { Install } from './install.js'
import { styles } from './styles.js'

const self = '@miorin/dsh-atlas-universe'
type Access = PropsRuntime<'plugins.tab'>['useRemoteAccess']
type Entry = DiscoveryEntry & { installed: boolean; status: string }
export interface SearchExtension {
  Panel: FC<{
    openPackage: Props['openPackage']; useRemoteAccess: Access; catalog: readonly Entry[]
    openDiscovery: (name: string) => void; busy: boolean; children: ReactNode
  }>
}
interface BrowserProps extends Props {
  ctx: Context
  search?: SearchExtension
  view: { query: string }
  useRemoteAccess: Access
  canInstall: boolean
}

// Only link to visible bundles that have a destination in the native plugin manager.
function otherBundles(ctx: Context, bundles: readonly BundleInfo[], t: Props['t']): Entry[] {
  return bundles.flatMap(bundle => {
    const { name, installed, enabled, meta } = bundle
    if (name === self || members.has(name) || HIDDEN_BUNDLES.has(name) ||
        (DESKTOP_ONLY_BUNDLES.has(name) && !('dshDesktop' in globalThis)) ||
        (!installed && !bundle.official && !bundle.error) ||
        (bundle.listedByDefault === false && !installed && !enabled)) return []
    const title = meta?.title && ctx.locale.resolveText(meta.title) || name
    const description = meta?.description && ctx.locale.resolveText(meta.description) || bundle.description || ''
    const status = bundle.availability === 'missing' ? t(installed ? 'unknown' : 'notInstalled')
      : enabled === undefined ? t('unknown') : t(enabled ? 'on' : 'off')
    return [{ name, title, description, category: '', keywords: [], status, installed }]
  })
}

function useBundles(ctx: Context, needed: boolean) {
  const [list, setList] = useState<readonly BundleInfo[] | null>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!needed) return
    let version = 0
    const read = async () => {
      const current = ++version
      try {
        const result = await ctx.remote.pluginManager.listBundles({})
        if (current === version) setList(result.ok ? result.value : null)
      } catch { if (current === version) setList(null) }
    }
    const changed = ctx.remote.$on('plugin-manager/changed', read)
    const reset = ctx.on('connection/reset', read)
    void read()
    return () => { version++; changed(); reset() }
  }, [ctx, attempt, needed])
  return { list, retry: () => setAttempt(n => n + 1) }
}

function Rows({ entries, open }: { entries: readonly Entry[]; open: (entry: Entry) => void }) {
  return <div className="uv-catalog">{entries.map(entry =>
    <button type="button" className="uv-head" data-package={entry.name} key={entry.name} onClick={() => open(entry)}>
      <span className="uv-line"><span className="uv-grow">{entry.title}<small>{entry.description}</small></span>
        <span className="uv-version">{entry.status}</span></span><span aria-hidden="true">›</span>
    </button>)}
  </div>
}

function Preview({ entry, member, close, props }: {
  entry: Entry; member?: Member; close: () => void; props: BrowserProps
}) {
  const { store, t, canInstall, locale, openPackage } = props
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  const { snapshot, disconnected, sending } = store.read()
  const failure = disconnected ? 'offline' : snapshot?.error
  useEffect(() => {
    const el = dialog.current
    el?.showModal()
    return () => el?.close()
  }, [])
  return <div className="dsh-universe"><dialog className="uv-preview" aria-labelledby={id} ref={dialog} onCancel={close}>
    <div className="uv-row"><h3 className="uv-grow" id={id}>{entry.title}</h3>
      <button type="button" aria-label={t('close')} onClick={close}>×</button></div>
    <div>{entry.description}<small>{entry.category} · {entry.status}</small></div>
    <code>{entry.name}</code>
    {member && !member.recovery && <button onClick={() => { close(); openPackage(entry.name) }}>{t('details')} ↗</button>}
    {member?.recovery && <button onClick={() => { close(); store.service.open(entry.name) }}>{t('recovery')}</button>}
    {failure ? <div className="uv-row uv-warning" role="alert">
      {t(failure === 'unavailable' ? 'offline' : failure)}
      <button type="button" disabled={sending} onClick={store.refresh}>{t('retry')}</button>
    </div> : !snapshot ? <div role="status">{t('loading')}</div>
      : (!member || snapshot.install?.name === entry.name) &&
      <Install name={entry.name} title={entry.title} store={store} locale={locale} canInstall={canInstall} />}
  </dialog></div>
}

function Home({ props, catalog, open }: { props: BrowserProps; catalog: readonly Entry[]; open: (name: string) => void }) {
  const { ctx, locale, t, search, view, openPackage, store, useRemoteAccess } = props
  const [query, setQuery] = useState(view.query)
  const [expanded, setExpanded] = useState(false)
  const [browsing, setBrowsing] = useState(false)
  const { list, retry } = useBundles(ctx, !search || expanded)
  const others = useMemo(() => otherBundles(ctx, list ?? [], t), [ctx, list, t, locale])
  const field = useRef<HTMLInputElement>(null)
  const categories = useMemo(() => [...new Set(catalog.map(e => e.category))], [catalog])
  const openEntry = (entry: Entry) => entry.installed || !members.has(entry.name) ? openPackage(entry.name) : open(entry.name)
  const feedback = list === null ? <p role="alert">{t('offline')} <button onClick={retry}>{t('retry')}</button></p>
    : !list && <p role="status">{t('loading')}</p>
  const home = <>
    <div className="dsh-universe uv-folds">
      <details className="uv-discover" onToggle={event => setBrowsing(event.currentTarget.open)}>
        <summary>{t('discover')} · {t('series')} <span>{catalog.length}</span></summary>
        {browsing && categories.map(category => <details key={category} className="uv-topic">
          <summary>{category}</summary>
          <Rows entries={catalog.filter(entry => entry.category === category)} open={openEntry} />
        </details>)}
      </details>
      <details className="uv-others" onToggle={event => setExpanded(event.currentTarget.open)}>
        <summary>{t('others')} {list && <span>{others.length}</span>}</summary>
        {expanded && (feedback || (others.length ? <Rows entries={others} open={openEntry} /> : <p>{t('noMatches')}</p>))}
      </details>
    </div>
    <Page {...props} />
  </>
  const { snapshot, sending } = store.read()
  const enhanced = useMemo(() => [...catalog, { name: self, title: t('title'), description: t('maintenance'),
    status: t('on'), installed: true, category: t('series'), keywords: [] }], [catalog, t])
  if (search) return <search.Panel catalog={enhanced} openDiscovery={open} useRemoteAccess={useRemoteAccess}
    busy={!!sending || snapshot?.phase !== 'idle'} openPackage={openPackage}>{home}</search.Panel>

  const change = (value: string) => { view.query = value; setQuery(value) }
  const clear = () => { change(''); field.current?.focus() }
  const filtering = !!query.trim()
  const series = filtering ? enhanced.filter(entry => matches(entry, query)) : []
  const external = filtering ? others.filter(entry => matches(entry, query)) : []
  return <>
    <div className="dsh-universe">
      <div className="uv-search" role="search">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" fill="none">
          <circle cx="6.75" cy="6.75" r="5"/><path d="M10.5 10.5L14 14" strokeLinecap="round"/>
        </svg>
        <input ref={field} type="search" autoComplete="off" spellCheck={false} placeholder={t('search')} aria-label={t('search')}
          value={query} onChange={event => change(event.currentTarget.value)} onKeyDown={event => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === 'Escape' && query) { event.preventDefault(); event.stopPropagation(); clear() }
            const first = series[0] ?? external[0]
            if (event.key === 'Enter' && first) { event.preventDefault(); openEntry(first) }
          }} />
        {query && <button type="button" aria-label={t('clearSearch')} onClick={clear}>×</button>}
      </div>
      {filtering && <div className="uv-results">
        {!!series.length && <section><h4>{t('series')}</h4><Rows entries={series} open={openEntry} /></section>}
        {feedback || (!!external.length && <section><h4>{t('others')}</h4><Rows entries={external} open={openEntry} /></section>)}
        {list && !series.length && !external.length && <p role="status">{t('noMatches')}</p>}
      </div>}
    </div>
    <div hidden={filtering}>{home}</div>
  </>
}

export function Browser(props: BrowserProps) {
  const { store, detail, t, locale } = props
  const { snapshot, discovery } = useSyncExternalStore(store.subscribe, store.read)
  const [selected, select] = useState<string>()
  useEffect(() => { void store.refresh() }, [store])
  const entries = useMemo(() => discover(locale), [locale])
  const catalog = useMemo(() => {
    const installed = new Map(snapshot?.members.map(member => [member.name, member]))
    return entries.map(entry => {
      const member = installed.get(entry.name)
      const status = !snapshot || snapshot.error ? t('unknown') : member?.recovery ? t('missing')
        : member ? t(member.enabled ? 'on' : 'off') : t('notInstalled')
      return { ...entry, status, installed: !!member && !member.recovery }
    })
  }, [entries, snapshot, t])
  const preview = catalog.find(entry => entry.name === (detail ? discovery : selected))
  const pending = snapshot?.install
  const running = !preview && (pending?.status === 'checking' || pending?.status === 'installing')
    ? catalog.find(entry => entry.name === pending.name) : undefined
  return <div className="uv-browser">
    <style>{styles}</style>
    {running && <div className="dsh-universe">
      <small>{running.title}</small>
      <Install name={running.name} title={running.title} store={store} locale={locale} canInstall={props.canInstall} />
    </div>}
    {detail ? <Page {...props} /> : <>
      <div className="dsh-universe"><h2>{t('title')}</h2></div>
      <Home props={props} catalog={catalog} open={select} />
    </>}
    {preview && <Preview key={preview.name} entry={preview} member={snapshot?.members.find(m => m.name === preview.name)}
      props={props} close={() => detail ? store.closeDiscovery() : select(undefined)} />}
  </div>
}
