import type { PluginContext } from './index.js'
import type { BundleInfo } from '@deepseek-ai/dsh-api-remotes/client'
import { Button, IconCompareSplitOutlineRegular, IconLinkOutlineRegular, IconRightUpOutlineRegular, IconWindowOutlineRegular, Modal, StateDot, Tag, type TagTone } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-plugin-manager/remote'
import { CONNECTOR_BUNDLES, DESKTOP_ONLY_BUNDLES, EXTENSION_BUNDLES, HIDDEN_BUNDLES, MORE_BUNDLES, ON_DEMAND_BUNDLES, OPTIONAL_BUNDLES } from '@deepseek-ai/dsh-official-bundles'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { discover } from '../lib/discovery.js'
import { members, visibleInUniverse } from '../lib/catalog.js'
import { platformsOf, workflowId } from '../lib/package-flags.js'
import { devicePlatform, PLATFORMS, suits } from '../lib/platform.js'
import { createPreferenceField, watchStorageKeys, type PreferenceCodec } from '@miorin/dsh-client-preferences'
import { platformLabel, workflowNotice } from '../lib/workflow-notes.js'
import type { Member } from '../lib/protocol.js'
import { langOf, surfaceLabels, type SurfaceId } from '../lib/surfaces.js'
import { createPointer, DshMap } from './dsh-map.js'
import { BulkActions, BulkDialog } from './bulk.js'
import { Inside } from './inside.js'
import { useInstall } from './install.js'
import { Maintenance, type Props } from './maintenance.js'
import { Exceptions, groupOf, isNotable, pressing, waiting } from './members.js'
import type { Panels } from './panels.js'
import { Artwork, artwork, Card, Facts, Group, Message, Unfold, useSettled, type Unfolding } from './parts.js'
import { ProfileSettings, type RenderFactory } from './profile.js'
import { BasicSearch, SEARCH_GROUPS, type Entry, type SearchAnswer, type SearchExtension, type SearchGroup, type Status as PluginStatus } from './search.js'
import { Status } from './status.js'
import type { Destination } from './store.js'
import { styles } from './styles.js'
import { Toolbar, type Choice } from './toolbar.js'
import { PackageTags, packageTag, workflowBadge, WorkflowTag } from './workflow-badge.js'

const self = '@miorin/dsh-atlas-universe'
const isSeries = (name: string) => name === self || members.has(name)
const PROFILE = '@miorin/dsh-atlas-profile'
/** Remembers a folded map. A new name would lose the choices people already made. */
const START_KEY = 'dsh.atlas-universe.routes.v1'
const startOpenCodec: PreferenceCodec<boolean> = {
  parse: raw => raw !== 'folded',
  format: open => open ? null : 'folded',
  validate: (value): value is boolean => typeof value === 'boolean',
  equals: Object.is,
}
const NOWHERE: readonly SurfaceId[] = []
/** Each column stays comfortable for native cards and for the Profile form at this width. */
const WIDE = 760
type View = 'waiting' | SearchGroup | 'settings'
const KNOWN_OFFICIAL: ReadonlySet<string> = new Set([...OPTIONAL_BUNDLES, ...ON_DEMAND_BUNDLES, ...CONNECTOR_BUNDLES])
const isOfficialBundle = (bundle: Pick<BundleInfo, 'name' | 'official'>) => Boolean(bundle.official) || KNOWN_OFFICIAL.has(bundle.name)
function officialRank(name: string): number {
  const ranked = EXTENSION_BUNDLES.indexOf(name)
  if (ranked >= 0) return ranked
  const heldBack = MORE_BUNDLES.indexOf(name)
  return heldBack < 0 ? EXTENSION_BUNDLES.length : EXTENSION_BUNDLES.length + 1 + heldBack
}
/** Native details unmount the tab. Keep its place for the way back. */
export interface Session {
  query: string; view?: View; topic?: number; surface?: SurfaceId; state?: string
  /** Rows that are open in the list, and in the results that cover it. */
  unfolded?: readonly string[]; found?: readonly string[]
  /** Manual fold overrides for incompatible-platform groups. Default is unfolded. */
  platformFolds?: Readonly<Record<string, boolean>>
}
const platformKeyOf = (name: string) => {
  const platforms = platformsOf(name)
  return platforms.length ? platforms.join(' ') : undefined
}
const suitsHere = (name: string, device: ReturnType<typeof devicePlatform>) => {
  const platforms = platformsOf(name)
  return !platforms.length || suits(platforms, device)
}
interface BrowserProps extends Omit<Props, 'about'> {
  ctx: PluginContext
  search?: SearchExtension
  session: Session
  useRemoteAccess: PropsRuntime<'plugins.tab'>['useRemoteAccess']
  canInstall: boolean
  canRemove: boolean
  /** Present only while Profile contributes a settings page that this DSH can render elsewhere. */
  profile?: RenderFactory
  /** Settings that rows can show beneath themselves. Missing when this DSH does not allow it. */
  panels?: Panels
  render?: RenderFactory
}
type TabProps = BrowserProps & Pick<Props, 'about'>

// Only link to visible bundles that have a destination in the native plugin manager.
function externalBundles(ctx: PluginContext, bundles: readonly BundleInfo[]): { official: Entry[]; others: Entry[] } {
  const official: Entry[] = []
  const others: Entry[] = []
  for (const bundle of bundles) {
    const { name, installed, enabled, meta } = bundle
    if (isSeries(name) || HIDDEN_BUNDLES.has(name) ||
        (DESKTOP_ONLY_BUNDLES.has(name) && !('dshDesktop' in globalThis)) ||
        (!installed && !bundle.official && !bundle.error) ||
        (bundle.listedByDefault === false && !installed && !enabled)) continue
    const title = meta?.title && ctx.locale.resolveText(meta.title) || name
    const description = meta?.description && ctx.locale.resolveText(meta.description) || bundle.description || ''
    const status = bundle.availability === 'missing' ? installed ? 'unknown' : 'notInstalled'
      : enabled === undefined ? 'unknown' : enabled ? 'on' : 'off'
    const entry: Entry = { name, title, description, category: '', surfaces: ['none'], keywords: [], status, installed, icon: artwork(name, meta?.icon) }
    if (isOfficialBundle(bundle)) official.push(entry)
    else others.push(entry)
  }
  official.sort((a, b) => officialRank(a.name) - officialRank(b.name))
  return { official, others }
}

// A package switch also controls every module carried by that package.
function includeBundle(bundle: BundleInfo) {
  return visibleInUniverse(bundle.name) && !bundle.rows?.some(row => !visibleInUniverse(row.moduleName))
}

function useBundles(ctx: PluginContext, needed: boolean) {
  const [list, setList] = useState<readonly BundleInfo[] | null>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!needed) return
    let version = 0
    const read = async () => {
      const current = ++version
      try {
        const result = await ctx.remote.pluginManager.listBundles({})
        if (current === version) setList(result.ok ? result.value.filter(includeBundle) : null)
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
function useWidth(root: RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    const measure = () => {
      setWidth(element.clientWidth)
      // What the side column will measure once it is open. Its content is laid out for that from the start.
      element.style?.setProperty('--uv-half', `${element.clientWidth / 2 - 16}px`)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [root])
  return width
}

/**
 * The map and the tools above the list can need more lines in half the width, and pass through other layouts on the way there.
 * Measure them at both ends when the column starts to slide. Their height then follows the column, and so does the list below.
 * Tells whether the column is still on its way, even when it turned around before it was open.
 */
function useSlide(root: RefObject<HTMLElement | null>, beside: boolean, open: boolean) {
  const [sliding, slide] = useState(false)
  useLayoutEffect(() => {
    const page = root.current, motions = beside && page?.getAnimations?.() || []
    if (!page || !motions.length) return slide(false)
    slide(true)
    const parts = [...page.querySelectorAll<HTMLElement>('.uv-main > :not(.uv-view)')]
    const { width } = page.getBoundingClientRect()
    const heights = (width: number) => {
      for (const part of parts) part.style.width = `${width}px`
      return parts.map(part => part.getBoundingClientRect().height)
    }
    const folded = heights(width), halved = heights(width / 2 - 16)
    for (const [index, part] of parts.entries()) {
      part.style.width = ''
      part.style.setProperty('--uv-folded', `${folded[index]}px`)
      part.style.setProperty('--uv-halved', `${halved[index]}px`)
      part.dataset.sliding = ''
    }
    let current = true
    const release = () => {
      for (const part of parts) delete part.dataset.sliding
      current = false
    }
    void Promise.allSettled(motions.map(motion => motion.finished)).then(() => {
      if (!current) return
      release()
      slide(false)
    })
    // Turning around on the way starts another motion, which is measured anew before the next frame.
    return release
  }, [beside, open, root])
  return sliding
}

const tones: Record<PluginStatus, TagTone> = { on: 'quiet', off: 'neutral', missing: 'danger', notInstalled: 'outline', unknown: 'quiet' }

function Preview({ entry, member, lookup, close, props }: {
  entry: Entry; member?: Member; lookup: boolean; close: () => void; props: BrowserProps
}) {
  const { store, t, canInstall, locale, openPackage } = props
  const { snapshot, disconnected, sending } = store.read()
  const failure = disconnected ? 'offline' : snapshot?.error
  const install = useInstall({ name: entry.name, store, locale, canInstall, lookup })
  const id = workflowId(entry.name)
  const notice = id && workflowNotice(id, locale)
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
      <PackageTags name={entry.name} locale={locale} />
      {notice && <WorkflowTag label={notice.label} />}
    </div></div>
    {notice && notice.text !== entry.description && <Message>{notice.text}</Message>}
    <Facts rows={[[t('package'), <code>{entry.name}</code>]]} />
    {failure ? <Message state="warning" role="alert">{t(failure === 'unavailable' ? 'offline' : failure)}</Message>
      : !snapshot ? <Message state="ongoing" role="status">{t('loading')}</Message>
      : ready && install.body}
  </Modal>
}

/** The heading keeps reporting an installation whose dialog was closed. */
function Running({ entry, props }: { entry: Entry; props: BrowserProps }) {
  const { body } = useInstall({ name: entry.name, store: props.store, locale: props.locale, canInstall: props.canInstall })
  return <div className="uv-sub uv-running"><span>{entry.title}</span>{body}</div>
}

function Home({ props, catalog, wide, start, startable: tell, asked, answered }: {
  props: TabProps; catalog: readonly Entry[]; wide: boolean
  /** Whether the map is open, and a way to tell the heading whether it has a place right now. */
  start: boolean; startable: (possible: boolean) => void
  /** The user has just asked for a version check and expects to see what it finds. */
  asked: boolean; answered: () => void
}) {
  const { ctx, locale, t, search, session, store, useRemoteAccess, profile, canInstall, panels, render } = props
  const { snapshot, sending, disconnected, destination, link, compare } = useSyncExternalStore(store.subscribe, store.read)
  const device = devicePlatform(typeof navigator === 'undefined' ? undefined : navigator)
  // The session outlives this page. State only mirrors it, so that every change goes through one place.
  const [{ query, view: chosen, topic, surface, state, unfolded = [], found = [], platformFolds = {} }, mirror] = useState<Session>(() => ({ ...session }))
  const asking = (request: Session) => !!request.query.trim() || !!request.state
  function update(patch: Partial<Session>) {
    Object.assign(session, patch)
    // The next question starts with folded results.
    if (!asking(session)) session.found = undefined
    mirror({ ...session })
  }
  // While both sides are linked, every row leads to its settings instead of its details.
  const openPackage = link ? store.pick : props.openPackage
  const field = useRef<HTMLInputElement>(null)
  const topics = useMemo(() => [...new Set(catalog.map(entry => entry.category))], [catalog])
  const sLabels = useMemo(() => surfaceLabels(locale), [locale])
  const installed = useMemo(() => new Map(snapshot?.members.map(member => [member.name, member])), [snapshot])

  const count = waiting(snapshot)
  const maintaining = !!snapshot && !snapshot.install && !snapshot.bulk &&
    (snapshot.phase === 'applying' || (snapshot.phase === 'checking' && chosen === 'waiting'))
  const views: View[] = [
    ...count || maintaining || snapshot?.steps.length ? ['waiting' as const] : [], ...SEARCH_GROUPS,
    // Profile has its own column on a wide page and becomes one more view on a narrow one.
    ...!wide && profile ? ['settings' as const] : [],
  ]
  const view = chosen && views.includes(chosen) ? chosen : 'series'
  const startable = !!snapshot && !snapshot.error && view !== 'settings'
  useLayoutEffect(() => {
    tell(startable)
    return () => tell(false)
  }, [startable])
  const category = topic === undefined ? undefined : topics[topic]
  const { list, retry } = useBundles(ctx, !search || view === 'official' || view === 'others' || asking(session) || unfolded.some(name => !members.has(name)))
  const { official, others } = useMemo(() => externalBundles(ctx, list ?? []), [ctx, list, locale])
  const isOfficialName = (name: string) => KNOWN_OFFICIAL.has(name) || Boolean(list?.find(item => item.name === name)?.official)

  // Decide where to start only once. Later changes must not move the page under the user.
  useLayoutEffect(() => {
    if (!session.view && snapshot && !snapshot.error) update({ view: pressing(snapshot) || snapshot.steps.length ? 'waiting' : 'series' })
  }, [snapshot])
  useEffect(() => {
    if (!asked || sending || snapshot?.phase === 'checking') return
    answered()
    // Someone who is searching stays there. The new view announces itself in the toolbar.
    if (count && !query.trim() && !state) leave({ view: 'waiting' })
  }, [asked, sending, snapshot])
  /** Go to a view that search results would otherwise cover. */
  const leave = (patch: Partial<Session>) => update({ query: '', state: undefined, topic: undefined, surface: undefined, ...patch })
  useEffect(() => store.attach(() => leave({})), [store])
  /** The view that shows the target of a jump. A linked click keeps the current one if the target is in it. */
  function landing({ name, linked, unfold }: Destination): View {
    if (unfold) return members.has(name) ? 'series' : isOfficialName(name) ? 'official' : 'others'
    const target = installed.get(name)
    if (target && isNotable(groupOf(target)) && (!linked || view === 'waiting')) return 'waiting'
    return linked && !members.has(name) ? (isOfficialName(name) ? 'official' : 'others') : 'series'
  }
  useEffect(() => {
    if (!destination?.here) return
    const { name } = destination, open = session.unfolded ?? []
    if (destination.unfold && !unfold(name)) {
      store.closeDestination()
      props.openPackage(name)
      return
    }
    const pKey = !suitsHere(name, device) ? platformKeyOf(name) : undefined
    leave({ view: landing(destination),
      ...(pKey && { platformFolds: { ...session.platformFolds, [pKey]: true } }),
      ...destination.unfold && !open.includes(name) && { unfolded: [...open, name] } })
  }, [destination])
  // The view on its way out must not answer.
  const target = destination?.here && view === landing(destination) ? destination : undefined
  function show(next: View) {
    store.closeDestination()
    answered()
    if (next === 'series') update({ view: next })
    // Only series members have a purpose and a place to filter by.
    else if (next === 'official' || next === 'others') update({ view: next, topic: undefined, surface: undefined })
    else leave({ view: next })
  }

  /** Installed plugins unfold in place. A row that cannot leads to the native details instead. */
  function unfold(name: string, where: 'unfolded' | 'found' = 'unfolded'): Unfolding | undefined {
    const member = installed.get(name), bundle = list?.find(item => item.name === name)
    if (!panels || !render || name === self || panels.stuck.has(name)) return
    if (members.has(name) ? !member || member.recovery : list && (!bundle || bundle.availability === 'missing')) return
    const names = where === 'found' ? found : unfolded, open = names.includes(name)
    return {
      expanded: link ? undefined : open,
      toggle() {
        if (link) return store.pick(name)
        // From here on the row follows its own clicks.
        if (target) store.closeDestination()
        update({ [where]: open ? names.filter(item => item !== name) : [...names, name] })
      },
      body: <Unfold open={open} still={target?.unfold && target.name === name} keep><Inside {...{ name, ctx, t, locale, panels, render, useRemoteAccess }} enabled={(member ?? bundle)?.enabled}
        bundle={member ? undefined : bundle} elsewhere={name === PROFILE && profile ? beside() : undefined} openDetails={() => props.openPackage(name)} /></Unfold>,
    }
  }
  /** Profile already has a place here, so its own row only leads there. */
  const beside = () => <>
    <p className="uv-note">{t('profileSettings')}</p>
    {!(wide && compare) && <Button variant="outline" size="sm" className="uv-leave" onClick={() => wide ? store.compare(true) : show('settings')}>
      {t(wide ? 'compare' : 'settings')}</Button>}
  </>
  function openEntry(entry: Entry, unfolding?: Unfolding) {
    if (link) store.pick(entry.name)
    else if (entry.status === 'missing') store.service.open(entry.name)
    else if (unfolding) unfolding.toggle()
    else if (entry.installed || !members.has(entry.name)) openPackage(entry.name)
    else store.preview(entry.name)
  }
  function trailing(entry: Entry, control: SearchAnswer['control']) {
    if (entry.status === 'notInstalled' && members.has(entry.name) && canInstall && snapshot && !snapshot.error) {
      return <Button variant="outline" size="sm" className="uv-install" disabled={sending || snapshot.phase !== 'idle'} aria-label={`${t('install')} ${entry.title}`}
        onClick={() => store.preview(entry.name, true)}>{t('install')}</Button>
    }
    const own = entry.status === 'missing' || entry.status === 'notInstalled' ? undefined : control?.(entry.name, entry.title)
    return own === undefined ? <Tag tone={tones[entry.status]}>{t(entry.status)}</Tag> : own
  }
  function locate(value?: SurfaceId) {
    store.closeDestination()
    update({ surface: value, ...value !== undefined && { view: 'series' } })
  }
  const [pointer] = useState(createPointer)
  /** The search plugin draws its own rows and marks them with the package as well. */
  function pointAt({ target, pointerType }: PointerEvent) {
    if (pointerType !== 'mouse') return
    const { package: name, pluginSearchResult } = (target as Element).closest<HTMLElement>('[data-package], [data-plugin-search-result]')?.dataset ?? {}
    pointer.point(catalog.find(entry => entry.name === (name ?? pluginSearchResult))?.surfaces ?? NOWHERE)
  }
  const rows = (entries: readonly Entry[], control?: SearchAnswer['control'], where?: 'found') => <ul className="uv-list">{entries.map(entry => {
    const member = installed.get(entry.name), unfolding = unfold(entry.name, where)
    const places = members.has(entry.name) ? entry.surfaces : NOWHERE
    const primary = surface && surface !== 'none' && places.includes(surface) ? surface : places.find(s => s !== 'none')
    return <Card key={entry.name} name={entry.name} locale={locale} icon={entry.icon} title={entry.title} description={entry.description}
      // A shortcut for the mouse, inside the button that opens the row. The map and the filter offer the same to the keyboard.
      note={primary && <span className="uv-where" onClick={link ? undefined : event => { event.stopPropagation(); locate(primary) }}>{sLabels[primary]}</span>}
      tags={member && !member.recovery && <Exceptions member={member} t={t} />} open={() => openEntry(entry, unfolding)} unfolding={unfolding}
      badge={workflowBadge(entry.name, entry.title, locale)} action={trailing(entry, control)}
      focus={target?.name === entry.name ? target : undefined} />
  })}</ul>
  const feedback = list === null ? <div className="uv-alert" role="alert"><StateDot state="warning" /><span>{t('offline')}</span>
    <Button variant="outline" size="sm" onClick={retry}>{t('retry')}</Button></div>
    : !list && <Message state="ongoing" role="status">{t('loading')}</Message>

  const surfaceCounts = useMemo(() => {
    const counts: Partial<Record<SurfaceId, number>> = {}
    for (const entry of catalog) {
      if (category !== undefined && entry.category !== category) continue
      for (const s of entry.surfaces) counts[s] = (counts[s] ?? 0) + 1
    }
    return counts
  }, [catalog, category])

  function content(control: SearchAnswer['control']) {
    if (view === 'waiting') return <Maintenance {...props} openPackage={openPackage} focus={target} />
    if (view === 'settings') return profile && <ProfileSettings render={profile} />
    if (view === 'official') return feedback || (official.length ? rows(official, control) : <p className="uv-note">{t('noMatches')}</p>)
    if (view === 'others') return feedback || (others.length ? rows(others, control) : <p className="uv-note">{t('noMatches')}</p>)
    // The heading already says that the inventory is being read.
    if (!snapshot && !disconnected) return null
    if (!shown.length) return <p className="uv-note">{t('noMatches')}</p>
    const count = (entries: readonly Entry[]) => t('groupInstalled', { installed: entries.filter(entry => entry.installed).length, total: entries.length })
    const lang = langOf(locale)
    return <>
      {groups.map(([name, entries]) => <Group key={name} title={name} count={count(entries)}>{rows(entries, control)}</Group>)}
      {!!incompatibleGroups.length && <section className="uv-incompatible" data-uv-incompatible="">
        <p className="uv-incompatible-heading">{t('mayNotSuitPlatform')}</p>
        {incompatibleGroups.map(({ key, platforms, entries }) => {
          const open = platformFolds[key] ?? true
          const title = platforms.map(p => platformLabel[p][lang]).join(' · ')
          return <Group key={key} quiet keep title={title} count={count(entries)}
            open={open} still={!!target} toggle={() => update({ platformFolds: { ...platformFolds, [key]: !open } })}>
            {rows(entries, control)}
          </Group>
        })}
      </section>}
      {!query.trim() && !state && topic === undefined && !surface && <BulkActions {...props} />}
    </>
  }
  const shown = catalog.filter(entry => (category === undefined || entry.category === category) && (!surface || entry.surfaces.includes(surface)))
  const elsewhere = shown.filter(entry => !suitsHere(entry.name, device))
  const elsewhereSet = new Set(elsewhere)
  const groups = topics.flatMap((name): [string, readonly Entry[]][] => {
    const entries = shown.filter(entry => entry.category === name && !elsewhereSet.has(entry))
    return entries.length ? [[name, entries]] : []
  })
  const incompatibleBuckets = new Map<string, { platforms: ReturnType<typeof platformsOf>; entries: Entry[] }>()
  for (const entry of elsewhere) {
    const platforms = platformsOf(entry.name)
    const key = platforms.join(' ')
    const bucket = incompatibleBuckets.get(key)
    if (bucket) bucket.entries.push(entry)
    else incompatibleBuckets.set(key, { platforms, entries: [entry] })
  }
  const orderOf = (platforms: ReturnType<typeof platformsOf>) => platforms.map(p => PLATFORMS.indexOf(p)).join(',')
  const incompatibleGroups = [...incompatibleBuckets.entries()]
    .map(([key, { platforms, entries }]) => ({ key, platforms, entries }))
    .sort((a, b) => orderOf(a.platforms).localeCompare(orderOf(b.platforms)))
  function page({ results, groups: destinations = [], states, onKeyDown, control }: SearchAnswer) {
    const answering = results !== undefined
    // Only the number of open decisions is worth a place here. Hit counts would push the field around while typing.
    const choices: Record<View, Omit<Choice, 'id'>> = {
      waiting: { label: t('waiting'), count: count || undefined, urgent: true },
      series: { label: t('series') }, official: { label: t('official') }, others: { label: t('others') }, settings: { label: t('settings') },
    }
    return <>
      <Toolbar ctx={ctx} t={t} field={field} query={query} onQuery={value => update({ query: value })} onKeyDown={onKeyDown}
        views={views.map(id => ({ id, ...choices[id] }))} view={answering ? destinations : view} onView={id => show(id as View)}
        states={states} state={state} onState={value => { store.closeDestination(); update({ state: value }) }}
        topics={topics} topic={topic} onTopic={value => {
          // Rows that come back later must not answer an earlier jump again.
          store.closeDestination()
          update({ topic: value, ...value !== undefined && { view: 'series' } })
        }}
        surface={surface} surfaceCounts={surfaceCounts} surfaceLabels={sLabels} onSurface={locate}
        places={!answering && view === 'series' ? groups.map(([name]) => name) : undefined}
        subject={[view, topic, surface, answering && `${state} ${query.trim()}`].join()} />
      {/* Shown above the toolbar via CSS order, while Tab from the tab strip still reaches search first. */}
      {startable && start && <section className="uv-start" id="uv-start" aria-label={t('map')}>
        <DshMap label={t('locationHint')} labels={sLabels} counts={surfaceCounts} selected={surface} pointer={pointer}
          onSelect={id => locate(surface === id ? undefined : id)} />
      </section>}
      {/* Results cover the list without unmounting it: folds and drafts are still there afterwards. */}
      {answering && <div className="uv-view" data-results="" {...pointing}>{results}</div>}
      <div className="uv-view" hidden={answering} {...pointing}>{content(control)}</div>
    </>
  }
  const pointing = { onPointerOver: pointAt, onPointerLeave: () => pointer.point(NOWHERE) }
  const filteredCatalog = useMemo(() => surface ? catalog.filter(e => e.surfaces.includes(surface)) : catalog, [catalog, surface])
  // The search engine treats native bundles missing from its catalog as non-series results.
  const includeSearchBundle = useMemo(() => {
    if (!surface) return includeBundle
    const selected = new Set(filteredCatalog.map(entry => entry.name))
    return (bundle: BundleInfo) => includeBundle(bundle) && (!isSeries(bundle.name) || selected.has(bundle.name))
  }, [filteredCatalog, surface])
  const enhanced = useMemo<readonly Entry[]>(() => [...filteredCatalog, ...(!surface ? [{ name: self, title: t('title'), description: t('maintenance'),
    status: 'on' as const, installed: true, category: t('series'), surfaces: ['pages' as const], keywords: [], icon: artwork(self) }] : [])], [filteredCatalog, surface, t])
  const request = { query, state, topic: category, catalog: enhanced, children: page } as const
  return search
    ? <search.Engine {...request} includeBundle={includeSearchBundle} field={field} clear={() => { update({ query: '' }); field.current?.focus() }} openDiscovery={link ? store.pick : store.preview}
      packageTag={name => packageTag(name, locale)} workflowBadge={(name, title) => workflowBadge(name, title, locale)}
      offer={name => { const entry = catalog.find(item => item.name === name); return entry && trailing(entry, undefined) }}
      openPackage={openPackage} unfold={name => unfold(name, 'found')} useRemoteAccess={useRemoteAccess} busy={!!sending || snapshot?.phase !== 'idle'} />
    : <BasicSearch {...request} official={official} others={others} feedback={feedback} rows={entries => rows(entries, undefined, 'found')}
        open={entry => openEntry(entry, unfold(entry.name, 'found'))} t={t} />
}

/** The pane starts below the page header. End it inside the window so that Profile's apply bar stays in view. */
function Aside({ label, pane, open, settled, note, children }: {
  label: string; pane: RefObject<HTMLElement | null>; open: boolean; settled: boolean
  /** Shown above the page while both sides are linked. */
  note?: string; children: ReactNode
}) {
  const linked = note !== undefined
  // Keep the last words while they fold away.
  const words = useRef(note)
  if (linked) words.current = note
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
  // A linked column holds its place while the list scrolls, so that the next click still finds the same entry.
  useLayoutEffect(() => {
    const page = pane.current?.parentElement, main = page?.querySelector('.uv-main'), body = page?.closest('[data-plugin-body]')
    if (!linked || !page || !main || !body) return
    const origin = body.getBoundingClientRect().top - body.scrollTop + parseFloat(getComputedStyle(body).paddingTop)
    page.style.setProperty('--uv-hold', `${page.getBoundingClientRect().top - origin}px`)
    page.style.setProperty('--uv-hold-column', `${main.getBoundingClientRect().top - origin}px`)
  }, [linked])
  return <aside className="uv-aside" aria-label={label} ref={pane} inert={!open} data-settled={settled ? '' : undefined}>
    <Unfold open={linked}><p className="uv-linked" role="status"><IconLinkOutlineRegular size={14} aria-hidden="true" /><span>{words.current}</span></p></Unfold>
    <div className="uv-pane">{children}</div>
  </aside>
}

export function Browser({ openPackage: openNative, ...rest }: BrowserProps) {
  const { store, detail, t, locale, profile, canApply } = rest
  const { snapshot, discovery, compare, destination, follow, link, located } = useSyncExternalStore(store.subscribe, store.read)
  // A member that came with another plugin has no native page of its own. Its switch is on that plugin's page.
  const props: BrowserProps = { ...rest, openPackage: name => openNative(snapshot?.members.find(m => m.name === name)?.via ?? name) }
  const root = useRef<HTMLDivElement>(null)
  const wide = useWidth(root) >= WIDE
  const [asked, ask] = useState(false)
  const [startPref] = useState(() => createPreferenceField({
    key: START_KEY,
    codec: startOpenCodec,
    onWriteFailure: 'temporary',
    listenStorage: false,
  }))
  const start = useSyncExternalStore(startPref.subscribe, startPref.getSnapshot)
  useEffect(() => {
    startPref.sync()
    return watchStorageKeys([START_KEY], () => startPref.sync())
  }, [startPref])
  const [startable, tellStartable] = useState(false)
  const toggleStart = () => {
    startPref.set(!start)
  }
  useEffect(() => { void store.refresh() }, [store])
  const entries = useMemo(() => {
    const device = devicePlatform(typeof navigator === 'undefined' ? undefined : navigator)
    const all = discover(locale)
    // Results of equal rank keep this order.
    return [...all.filter(entry => suitsHere(entry.name, device)), ...all.filter(entry => !suitsHere(entry.name, device))]
  }, [locale])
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
  const preview = catalog.find(entry => entry.name === discovery?.name)
  const pending = snapshot?.install
  const running = !preview && (pending?.status === 'checking' || pending?.status === 'installing')
    ? catalog.find(entry => entry.name === pending.name) : undefined
  const beside = !detail && wide && !!profile
  const pane = useRef<HTMLElement>(null)
  const settled = useSettled(compare, root)
  const sliding = useSlide(root, beside, compare)
  // The column stays until the list has taken its place.
  const split = beside && (compare || settled || sliding)
  // Both sides have to be there. The mode ends with either of them.
  const linkable = beside && compare && !!follow
  const linked = linkable && link
  useEffect(() => { if (!linkable) store.link(false) }, [linkable, store])
  useEffect(() => () => store.link(false), [store])
  function describe() {
    if (!located) return t('linkHint')
    const { name, index, total, title = catalog.find(entry => entry.name === name)?.title ?? name } = located
    return total > 1 ? t('linkedTurn', { title, n: index + 1, total }) : t(total ? 'linkedTo' : 'linkedNone', { title })
  }
  // A column on its way out keeps what it shows and where it stands.
  const note = useRef<string>(undefined)
  if (compare) note.current = linked ? describe() : undefined
  const held = split && note.current !== undefined
  const shared = { ...props, about }
  const back = destination?.back
  return <div className="dsh-universe" ref={root} data-wide={wide ? '' : undefined} data-compare={compare ? '' : undefined} data-beside={split ? '' : undefined} data-linked={held ? '' : undefined}>
    <style>{styles}</style>
    <Status store={store} t={t} locale={locale} canApply={canApply} title={detail ? undefined : t('title')}
      check={() => { ask(true); void store.request({ action: 'check' }) }} running={running && <Running entry={running} props={props} />}
      tools={startable && <Button variant="outline" size="sm" className="uv-start-switch"
        aria-expanded={start} aria-controls={start ? 'uv-start' : undefined} onClick={toggleStart} icon={<IconWindowOutlineRegular size={14} />}>
        <span className="uv-start-word">{t('map')}</span></Button>} />
    <div className="uv-main">
      {detail ? <div className="uv-view">
        {back && <div><Button variant="ghost" size="sm" onClick={() => { store.closeDestination(); back() }}>‹ {t('back')}</Button></div>}
        <Maintenance {...shared} focus={destination} />
      </div> : <Home props={shared} catalog={catalog} wide={wide} start={start} startable={tellStartable} asked={asked} answered={() => ask(false)} />}
    </div>
    {/* Shown beside the title, but the keyboard reaches it after the list, just before the column it opens. */}
    {beside && <div className="uv-beside">
      {split && follow && <Button variant="outline" size="sm" className="uv-link" inert={!compare} aria-pressed={held} onClick={() => store.link(!linked)}
        icon={<IconLinkOutlineRegular size={14} />}>{t('link')}</Button>}
      <Button variant="outline" size="sm" className="uv-compare" aria-pressed={compare} onClick={() => store.compare(!compare)}
        icon={<IconCompareSplitOutlineRegular size={14} />}>{t('compare')}</Button>
    </div>}
    {split && <Aside label={t('settings')} pane={pane} open={compare} settled={settled} note={held ? note.current : undefined}><ProfileSettings render={profile} /></Aside>}
    {!detail && <BulkDialog {...shared} />}
    {preview && <Preview key={preview.name} entry={preview} member={snapshot?.members.find(m => m.name === preview.name)}
      lookup={!!discovery?.lookup} props={props} close={store.closeDiscovery} />}
  </div>
}
