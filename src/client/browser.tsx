import type { Context } from '@deepseek-ai/cordis'
import type { BundleInfo } from '@deepseek-ai/dsh-api-remotes/client'
import {
  Button, IconCloseFillRegular, IconCompareSplitOutlineRegular, IconRightUpOutlineRegular, IconSearchOutlineRegular,
  Input, Modal, SegmentedControl, StateDot, Tag, type TagTone,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-plugin-manager/remote'
import { DESKTOP_ONLY_BUNDLES, HIDDEN_BUNDLES } from '@deepseek-ai/dsh-official-bundles'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FC, type ReactNode, type RefObject } from 'react'
import { discover, matches, type DiscoveryEntry } from '../lib/discovery.js'
import { members } from '../lib/catalog.js'
import type { Member } from '../lib/protocol.js'
import type { Key } from './labels.js'
import { Page, type Props } from './page.js'
import { Artwork, artwork, Chevron, Facts, Group } from './parts.js'
import { ProfileSettings, type RenderFactory } from './profile.js'
import { useInstall } from './install.js'
import { styles } from './styles.js'

const self = '@miorin/dsh-atlas-universe'
/** Each column stays comfortable for native cards and for the Profile form at this width. */
const WIDE = 760
const COMPARE = 'dsh.atlas-universe.compare.v1'
type Access = PropsRuntime<'plugins.tab'>['useRemoteAccess']
type Status = 'on' | 'off' | 'missing' | 'notInstalled' | 'unknown'
type Entry = DiscoveryEntry & { installed: boolean; status: Status; icon?: string }
type View = 'installed' | 'discover' | 'more' | 'settings'
/** Native details unmount the tab. Keep its place for the way back. */
export interface Session { query: string; view?: View; topic?: number }
export interface SearchExtension {
  Panel: FC<{
    openPackage: Props['openPackage']; useRemoteAccess: Access; catalog: readonly Entry[]
    openDiscovery: (name: string) => void; busy: boolean; children: ReactNode
  }>
}
interface BrowserProps extends Omit<Props, 'about'> {
  ctx: Context
  search?: SearchExtension
  session: Session
  useRemoteAccess: Access
  canInstall: boolean
  /** Present only while Profile contributes a settings page that this DSH can render elsewhere. */
  profile?: RenderFactory
}
type TabProps = BrowserProps & Pick<Props, 'about'>

// Only link to visible bundles that have a destination in the native plugin manager.
function otherBundles(ctx: Context, bundles: readonly BundleInfo[]): Entry[] {
  return bundles.flatMap(bundle => {
    const { name, installed, enabled, meta } = bundle
    if (name === self || members.has(name) || HIDDEN_BUNDLES.has(name) ||
        (DESKTOP_ONLY_BUNDLES.has(name) && !('dshDesktop' in globalThis)) ||
        (!installed && !bundle.official && !bundle.error) ||
        (bundle.listedByDefault === false && !installed && !enabled)) return []
    const title = meta?.title && ctx.locale.resolveText(meta.title) || name
    const description = meta?.description && ctx.locale.resolveText(meta.description) || bundle.description || ''
    const status = bundle.availability === 'missing' ? installed ? 'unknown' : 'notInstalled'
      : enabled === undefined ? 'unknown' : enabled ? 'on' : 'off'
    return [{ name, title, description, category: '', keywords: [], status, installed, icon: artwork(name, meta?.icon) }]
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

/** Follow the column rather than the window: the sidebar and side panels change it independently. */
function useWide(root: RefObject<HTMLElement | null>) {
  const [wide, setWide] = useState(false)
  useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    const measure = () => setWide(element.clientWidth >= WIDE)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [root])
  return wide
}

// Storage can be blocked. The choice then lasts for this visit only.
function readCompare() {
  try { return localStorage.getItem(COMPARE) !== 'off' } catch { return true }
}
function useCompare() {
  const [compare, setCompare] = useState(readCompare)
  return [compare, () => {
    setCompare(!compare)
    try {
      if (compare) localStorage.setItem(COMPARE, 'off')
      else localStorage.removeItem(COMPARE)
    } catch { /* Keep the choice in memory. */ }
  }] as const
}

const tones: Record<Status, TagTone> = { on: 'quiet', off: 'neutral', missing: 'danger', notInstalled: 'outline', unknown: 'quiet' }
function Rows({ entries, open, t }: { entries: readonly Entry[]; open: (entry: Entry) => void; t: Props['t'] }) {
  return <ul className="uv-list">{entries.map(entry => <li className="uv-row" key={entry.name}><div className="uv-card">
    <button type="button" className="uv-open" data-package={entry.name} onClick={() => open(entry)}>
      <Artwork src={entry.icon} />
      <span className="uv-copy">
        <span className="uv-title">{entry.title}</span>
        {entry.description && <span className="uv-description">{entry.description}</span>}
      </span>
      <Tag tone={tones[entry.status]}>{t(entry.status)}</Tag>
    </button>
    <Chevron />
  </div></li>)}</ul>
}

function Preview({ entry, member, close, props }: {
  entry: Entry; member?: Member; close: () => void; props: BrowserProps
}) {
  const { store, t, canInstall, locale, openPackage } = props
  const { snapshot, disconnected, sending } = store.read()
  const failure = disconnected ? 'offline' : snapshot?.error
  const install = useInstall({ name: entry.name, store, locale, canInstall })
  const ready = !failure && snapshot && (!member || snapshot.install?.name === entry.name)
  const actions = <>
    {member && !member.recovery && <Button variant="outline" onClick={() => { close(); openPackage(entry.name) }}>
      {t('details')}<IconRightUpOutlineRegular size={14} /></Button>}
    {member?.recovery && <Button variant="outline" onClick={() => { close(); store.service.open(entry.name) }}>{t('recovery')}</Button>}
    {failure && <Button variant="outline" disabled={sending} onClick={store.refresh}>{t('retry')}</Button>}
    {ready && install.actions}
  </>
  return <Modal open title={entry.title} closeLabel={t('close')} onClose={close} className="uv-dialog" contentClassName="uv-scroll" footer={actions}>
    <div className="uv-intro"><Artwork src={entry.icon} /><div>
      <p>{entry.description}</p><Tag>{entry.category}</Tag><Tag tone="neutral">{t(entry.status)}</Tag>
    </div></div>
    <Facts rows={[[t('package'), <code>{entry.name}</code>]]} />
    {failure ? <p className="uv-message" role="alert"><StateDot state="warning" /><span>{t(failure === 'unavailable' ? 'offline' : failure)}</span></p>
      : !snapshot ? <p className="uv-message" role="status"><StateDot state="ongoing" /><span>{t('loading')}</span></p>
      : ready && install.body}
  </Modal>
}

function Running({ entry, props }: { entry: Entry; props: BrowserProps }) {
  const { body } = useInstall({ name: entry.name, store: props.store, locale: props.locale, canInstall: props.canInstall })
  return <section className="uv-summary"><div className="uv-summary-row">
    <Artwork src={entry.icon} />
    <span className="uv-copy"><span className="uv-title">{entry.title}</span>{body}</span>
  </div></section>
}

function Discover({ catalog, session, open, t }: {
  catalog: readonly Entry[]; session: Session; open: (entry: Entry) => void; t: Props['t']
}) {
  const [topic, setTopic] = useState(session.topic)
  const topics = useMemo(() => [...new Set(catalog.map(entry => entry.category))], [catalog])
  function select(value?: number) {
    session.topic = value
    setTopic(value)
  }
  return <>
    <div className="uv-topics" role="group" aria-label={t('topics')}>
      {[undefined, ...topics.keys()].map(value => <Button key={value ?? 'every'} variant="ghost" size="sm" className="uv-topic"
        aria-pressed={topic === value} onClick={() => select(value)}>{value === undefined ? t('every') : topics[value]}</Button>)}
    </div>
    {topics.map((category, index) => {
      if (topic !== undefined && topic !== index) return null
      const entries = catalog.filter(entry => entry.category === category)
      return <Group key={category} title={category} count={entries.length}><Rows entries={entries} open={open} t={t} /></Group>
    })}
  </>
}

function Home({ props, catalog, wide }: { props: TabProps; catalog: readonly Entry[]; wide: boolean }) {
  const { ctx, locale, t, search, session, openPackage, store, useRemoteAccess, profile } = props
  const { snapshot, sending, destination } = useSyncExternalStore(store.subscribe, store.read)
  const [query, setQuery] = useState(session.query)
  const [chosen, setView] = useState(session.view)
  const id = useId()
  const field = useRef<HTMLInputElement>(null)
  const home = useRef<HTMLDivElement>(null)
  // Profile has its own column on a wide page and becomes one more view on a narrow one.
  const views: View[] = ['installed', 'discover', 'more', ...!wide && profile ? ['settings' as const] : []]
  // With nothing to maintain yet, start from what can be added.
  const landing = snapshot && !snapshot.error && snapshot.members.every(member => member.name === self) ? 'discover' : 'installed'
  const view = chosen && views.includes(chosen) ? chosen : landing
  const filtering = !search && !!query.trim()
  const { list, retry } = useBundles(ctx, filtering || view === 'more')
  const others = useMemo(() => otherBundles(ctx, list ?? []), [ctx, list, locale])
  const show = (value: View) => { session.view = value; setView(value) }
  const change = (value: string) => { session.query = value; setQuery(value) }
  const clear = () => { change(''); field.current?.focus() }
  useEffect(() => store.attach(() => {
    // Only the search plugin can leave its own results. Fall back to the package page while they cover the list.
    if (home.current?.closest('[hidden]') && search) return false
    change('')
    return true
  }), [store, search])
  useEffect(() => { if (destination?.here) show('installed') }, [destination])

  const openEntry = (entry: Entry) => entry.installed || !members.has(entry.name) ? openPackage(entry.name) : store.preview(entry.name)
  const feedback = list === null ? <div className="uv-alert" role="alert"><StateDot state="warning" /><span>{t('offline')}</span>
    <Button variant="outline" size="sm" onClick={retry}>{t('retry')}</Button></div>
    : !list && <p className="uv-message" role="status"><StateDot state="ongoing" /><span>{t('loading')}</span></p>
  const labels: Record<View, Key> = { installed: 'installed', discover: 'discover', more: 'more', settings: 'settings' }
  const content = <div ref={home}><Page {...props} arrange={groups => <>
    <div className="uv-views"><SegmentedControl id={id} label={t('views')} value={view} onChange={show}
      options={views.map(value => ({ value, label: t(labels[value]) }))} /></div>
    <div className="uv-view" role="tabpanel" id={`${id}-${view}-panel`} aria-labelledby={`${id}-${view}`}>
      {view === 'installed' ? groups
        : view === 'discover' ? <Discover catalog={catalog} session={session} open={openEntry} t={t} />
        : view === 'more' ? feedback || (others.length ? <Group title={t('others')} count={others.length}><Rows entries={others} open={openEntry} t={t} /></Group>
          : <p className="uv-note">{t('noMatches')}</p>)
        : profile && <ProfileSettings render={profile} />}
    </div>
  </>} /></div>

  const enhanced = useMemo<readonly Entry[]>(() => [...catalog, { name: self, title: t('title'), description: t('maintenance'),
    status: 'on', installed: true, category: t('series'), keywords: [], icon: artwork(self) }], [catalog, t])
  if (search) return <search.Panel catalog={enhanced} openDiscovery={store.preview} useRemoteAccess={useRemoteAccess}
    busy={!!sending || snapshot?.phase !== 'idle'} openPackage={openPackage}>{content}</search.Panel>

  const series = filtering ? enhanced.filter(entry => matches(entry, query)) : []
  const external = filtering ? others.filter(entry => matches(entry, query)) : []
  return <>
    <div className="uv-search" role="search">
      <Input ref={field} type="search" autoComplete="off" spellCheck={false} placeholder={t('search')} aria-label={t('search')}
        className="uv-input" icon={<IconSearchOutlineRegular size={14} />}
        value={query} onChange={event => change(event.currentTarget.value)} onKeyDown={event => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return
          if (event.key === 'Escape' && query) { event.preventDefault(); event.stopPropagation(); clear() }
          const first = series[0] ?? external[0]
          if (event.key === 'Enter' && first) { event.preventDefault(); openEntry(first) }
        }} />
      {query && <Button size="sm" className="uv-clear" aria-label={t('clearSearch')} onClick={clear} icon={<IconCloseFillRegular size={16} />} />}
    </div>
    {filtering && <div className="uv-results">
      {!!series.length && <Group title={t('series')} count={series.length}><Rows entries={series} open={openEntry} t={t} /></Group>}
      {feedback || (!!external.length && <Group title={t('others')} count={external.length}><Rows entries={external} open={openEntry} t={t} /></Group>)}
      {list && !series.length && !external.length && <p className="uv-note" role="status">{t('noMatches')}</p>}
    </div>}
    <div hidden={filtering}>{content}</div>
  </>
}

/** The pane starts below the page header. End it inside the window so that Profile's apply bar stays in view. */
function Aside({ label, children }: { label: string; children: ReactNode }) {
  const pane = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const element = pane.current
    const body = element?.closest('[data-plugin-body]')
    if (!element || !body) return
    const fit = () => element.style.setProperty('--uv-fill',
      `${Math.round(body.getBoundingClientRect().bottom - element.getBoundingClientRect().top)}px`)
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(body)
    body.addEventListener('scroll', fit, { passive: true })
    return () => { observer.disconnect(); body.removeEventListener('scroll', fit) }
  }, [])
  return <aside className="uv-aside" aria-label={label} ref={pane}><div>{children}</div></aside>
}

export function Browser(props: BrowserProps) {
  const { store, detail, t, locale, profile } = props
  const { snapshot, discovery } = useSyncExternalStore(store.subscribe, store.read)
  const root = useRef<HTMLDivElement>(null)
  const wide = useWide(root)
  const [compare, toggleCompare] = useCompare()
  useEffect(() => { void store.refresh() }, [store])
  const entries = useMemo(() => discover(locale), [locale])
  const about = useMemo(() => new Map(entries.map(entry => [entry.name, entry])), [entries])
  const catalog = useMemo(() => {
    const installed = new Map(snapshot?.members.map(member => [member.name, member]))
    return entries.map((entry): Entry => {
      const member = installed.get(entry.name)
      const status = !snapshot || snapshot.error ? 'unknown' : member?.recovery ? 'missing'
        : member ? member.enabled ? 'on' : 'off' : 'notInstalled'
      return { ...entry, status, installed: !!member && !member.recovery, icon: artwork(entry.name, member?.icon) }
    })
  }, [entries, snapshot])
  const preview = catalog.find(entry => entry.name === discovery)
  const pending = snapshot?.install
  const running = !preview && (pending?.status === 'checking' || pending?.status === 'installing')
    ? catalog.find(entry => entry.name === pending.name) : undefined
  const beside = !detail && wide && !!profile
  const shared = { ...props, about }
  return <div className="dsh-universe" ref={root}>
    <style>{styles}</style>
    {!detail && <header className="uv-header"><h2>{t('title')}</h2></header>}
    <div className="uv-columns" data-beside={beside && compare ? '' : undefined}>
      <div className="uv-main">
        {running && <Running entry={running} props={props} />}
        {detail ? <Page {...shared} /> : <Home props={shared} catalog={catalog} wide={wide} />}
      </div>
      {/* Shown beside the title, but reached after the list: Tab from the page tabs goes straight to search. */}
      {beside && <Button variant="outline" size="sm" className="uv-compare" aria-pressed={compare} onClick={toggleCompare}
        icon={<IconCompareSplitOutlineRegular size={14} />}>{t('compare')}</Button>}
      {beside && compare && <Aside label={t('settings')}><ProfileSettings render={profile} /></Aside>}
    </div>
    {preview && <Preview key={preview.name} entry={preview} member={snapshot?.members.find(m => m.name === preview.name)}
      props={props} close={store.closeDiscovery} />}
  </div>
}
