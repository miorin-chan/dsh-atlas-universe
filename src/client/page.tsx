import {
  Button, Checkbox, IconCheckCircleOutlineRegular, IconDownloadOutlineRegular, IconLayersOutlineRegular,
  IconRightUpOutlineRegular, IconWarningOutlineRegular, Modal, StateDot, Tag, type TagTone,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { DiscoveryEntry } from '../lib/discovery.js'
import type { Member, Outcome, Skip, Snapshot } from '../lib/protocol.js'
import type { Key, Text } from './labels.js'
import { Artwork, artwork, Chevron, Facts, Group, Unfold } from './parts.js'
import { selectable, type Store } from './store.js'

export interface Props {
  store: Store
  t: Text
  detail: boolean
  locale: string
  canApply: boolean
  openPackage: (name: string) => void
  /** Localized purposes from the offline catalog. The inventory itself only carries titles. */
  about: ReadonlyMap<string, DiscoveryEntry>
}

const notable = ['recovery', 'attention', 'updates', 'error'] as const
const groups = [
  ...notable, 'other', 'aligned', 'checking', 'skipped:local', 'skipped:pinned', 'skipped:service', 'skipped:unverified',
] as const
type GroupKey = typeof groups[number]
function groupOf(m: Member): GroupKey | undefined {
  if (m.skip) return m.skip === 'self' ? undefined : `skipped:${m.skip}`
  if (m.check === 'checking') return 'checking'
  if (m.recovery) return 'recovery'
  if (m.restart || m.compatibility === 'incompatible') return 'attention'
  if (m.check === 'error') return 'error'
  if (m.check === 'unavailable') return 'attention'
  if (selectable(m)) return 'updates'
  return m.check === 'aligned' ? 'aligned' : 'other'
}
const skipOf = (key: GroupKey) => key.startsWith('skipped:') ? key.slice(8) as Skip : undefined
function groupTitle(key: GroupKey, t: Text) {
  const skip = skipOf(key)
  return skip ? `${t('skipped')} · ${t(skip)}` : t(key as Exclude<GroupKey, `skipped:${string}`>)
}

function title(m: Member, locale: string) {
  const localized = typeof m.title === 'string' ? m.title : m.title?.[locale] ?? m.title?.[locale.split('-')[0]] ?? m.title?.en
  return typeof localized === 'string' && localized ? localized : m.name
}
function versions(from: string, to?: string) {
  return <bdi className="uv-version" data-change={to && to !== from ? '' : undefined}>{from || '—'}{to && to !== from ? ` → ${to}` : ''}</bdi>
}
function source(m: Member, t: Text) {
  return m.source === 'local' || m.source === 'unknown' ? t(m.source) : m.source
}
function condition(m: Member, t: Text) {
  return [t(m.enabled ? 'on' : 'off'), t(m.compatibility)].join(' · ')
}

/** Healthy members stay quiet. Every exception keeps its own words, never color alone. */
function exceptions(m: Member): [TagTone, Key][] {
  const tags: ([TagTone, Key] | false | undefined)[] = [
    m.recovery && ['danger', 'missing'],
    !m.recovery && m.compatibility === 'incompatible' && ['warning', 'incompatible'],
    m.failure ? ['danger', m.failure] : m.check === 'unavailable' && ['neutral', 'unavailable'],
    m.check === 'change' && m.direction && [m.direction === 'upgrade' ? 'info' : 'warning', m.direction],
    m.restart && ['warning', 'restart'],
    !m.enabled && !m.recovery && ['neutral', 'off'],
  ]
  return tags.filter(tag => !!tag)
}

function MemberRow({ member: m, store, t, locale, about, openPackage, canApply, focus, readOnly }: Props & {
  member: Member; focus?: object; readOnly: boolean
}) {
  const [expanded, expand] = useState(false)
  const head = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!focus) return
    expand(true)
    head.current?.focus({ preventScroll: true })
    head.current?.scrollIntoView({ block: 'center' })
  }, [focus])
  const label = title(m, locale)
  const { selection, sending, snapshot } = store.read()
  const allowed = canApply && !readOnly && selectable(m)
  const checked = !!m.ticket && selection.has(m.ticket)
  function toggle() {
    if (!allowed || !m.ticket) return
    const next = new Set(selection)
    if (checked) next.delete(m.ticket)
    else next.add(m.ticket)
    store.select(next)
  }
  const check = () => void store.request({ action: 'check', name: m.name })
  const inlineCheck = snapshot?.phase === 'idle' && !m.skip && (m.check === 'error' || (!readOnly && m.recovery && !m.ticket))
  const description = about.get(m.name)?.description
  return <li className="uv-row" data-member={m.name}>
    <div className="uv-card">
      {allowed && <Checkbox className="uv-check" label={`${t('select')} ${label}`}
        disabled={sending} checked={checked} onChange={toggle} />}
      <button type="button" className="uv-open" ref={head} aria-expanded={expanded} onClick={() => expand(!expanded)}>
        <Artwork src={artwork(m.name, m.icon)} />
        <span className="uv-copy">
          <span className="uv-heading">
            <span className="uv-title">{label}</span>
            {versions(m.recovery ? '' : m.version, m.target)}
            {exceptions(m).map(([tone, key]) => <Tag key={key} tone={tone}>{t(key)}</Tag>)}
          </span>
          {description && <span className="uv-description">{description}</span>}
        </span>
      </button>
      {inlineCheck && <Button variant="outline" size="sm" className="uv-action" disabled={sending} onClick={check}>
        {t(m.recovery ? 'recover' : 'retry')}</Button>}
      <Chevron open={expanded} />
    </div>
    <Unfold open={expanded}><div className="uv-detail">
      <Facts rows={[
        [t('package'), <code>{m.name}</code>],
        !m.recovery && [t('state'), condition(m, t)],
        [t('source'), source(m, t)],
        m.registry && [t('registry'), m.registry],
        m.requirements && [t('requirements'), m.requirements],
      ]} />
      {m.direction === 'rollback' && <p className="uv-message"><StateDot state="warning" /><span>{t('caution')}</span></p>}
      <div className="uv-actions">
        {!m.recovery && <Button variant="outline" size="sm" onClick={() => openPackage(m.name)}>
          {t('details')}<IconRightUpOutlineRegular size={14} /></Button>}
        {!readOnly && !m.skip && !inlineCheck && <Button variant="outline" size="sm" disabled={sending} onClick={check}>
          {t(m.recovery ? 'recover' : 'one')}</Button>}
        {allowed && <Button variant="outline" size="sm" disabled={sending} onClick={toggle}>
          {t(checked ? 'deselect' : 'select')} · {t(m.direction!)}</Button>}
      </div>
    </div></Unfold>
  </li>
}

interface Review {
  snapshot: Snapshot
  members: Member[]
}
// Unrelated native changes must not dismiss the dialog or add new proposals to it.
function validReview(review: Review, snapshot?: Snapshot) {
  return snapshot?.phase === 'idle' && !snapshot.steps.length && !snapshot.error &&
    snapshot.runtime === review.snapshot.runtime && review.members.every(m => snapshot.members.some(current =>
      selectable(current) && current.name === m.name && current.ticket === m.ticket && current.enabled === m.enabled &&
      current.version === m.version && current.target === m.target && current.source === m.source &&
      current.registry === m.registry && current.direction === m.direction))
}
function Confirm({ review, close, t, locale, store }: Pick<Props, 'store' | 't' | 'locale'> & { review: Review; close: () => void }) {
  const { snapshot, members } = review
  const others = snapshot.members.filter(m => !members.includes(m) && m.skip !== 'self')
  const rollback = members.some(m => m.direction === 'rollback')
  const restore = members.some(m => m.direction === 'restore')
  const registry = members.every(m => m.registry === members[0]?.registry) ? members[0]?.registry : undefined
  const [rolled, setRolled] = useState(false)
  const [restored, setRestored] = useState(false)
  const [listing, setListing] = useState(false)
  const permitted = (!rollback || rolled) && (!restore || restored)
  function apply() {
    if (!permitted || store.read().sending || !validReview(review, store.read().snapshot)) return
    close()
    void store.request({ action: 'apply', tickets: members.map(m => m.ticket!), confirmRollback: rolled || restored })
  }
  return <Modal open title={t('confirm')} closeLabel={t('cancel')} onClose={close} className="uv-dialog" contentClassName="uv-scroll"
    {...(rollback && { tone: 'warning' as const })}
    footer={<>
      <Button variant="outline" onClick={close}>{t('cancel')}</Button>
      <Button variant="primary" disabled={!permitted} onClick={apply}>{t('apply', { n: members.length })}</Button>
    </>}>
    <Facts rows={[['DSH', snapshot.runtime], registry && [t('registry'), registry]]} />
    {(['upgrade', 'rollback', 'restore'] as const).map(direction => {
      const list = members.filter(m => m.direction === direction)
      return !!list.length && <Group key={direction} title={t(direction)} count={list.length}>
        <ul className="uv-changes">{list.map(m => <li key={m.name}>
          <span className="uv-title">{title(m, locale)}</span>{versions(m.recovery ? '' : m.version, m.target)}
          <small>{m.name} · {t(m.enabled ? 'on' : 'off')}{!registry && m.registry && ` · ${m.registry}`}</small>
        </li>)}</ul>
        {direction === 'rollback' && <>
          <p className="uv-message"><StateDot state="warning" /><span>{t('caution')}</span></p>
          <Checkbox checked={rolled} onChange={setRolled} label={t('consent')} />
        </>}
        {direction === 'restore' && <Checkbox checked={restored} onChange={setRestored} label={t('consentRestore')} />}
      </Group>
    })}
    <p className="uv-note">{t('preserve')}</p>
    {!!others.length && <Group title={t('unchanged')} count={others.length} open={listing} toggle={() => setListing(!listing)}>
      <ul className="uv-changes">{others.map(m => <li key={m.name}><span className="uv-title">{title(m, locale)}</span><small>{
        [...m.skip ? [t(m.skip)] : [], ...exceptions(m).map(([, key]) => t(key))].join(' · ') || t(m.check === 'aligned' ? 'aligned' : 'other')
      }</small></li>)}</ul>
    </Group>}
  </Modal>
}

const outcomes: Record<Outcome, TagTone> = {
  done: 'success', restart: 'warning', failed: 'danger', stale: 'danger', missing: 'danger', verify: 'warning', pending: 'outline', running: 'info',
}
function Results({ snapshot, locale, t }: Pick<Props, 'locale' | 't'> & { snapshot: Snapshot }) {
  return <Group title={t('results')} count={snapshot.steps.length}>
    <ul className="uv-list">{snapshot.steps.map(s => {
      const member = snapshot.members.find(m => m.name === s.name)
      return <li key={s.name} className="uv-row"><div className="uv-card">
        <span className="uv-static">
          <Artwork src={artwork(s.name, member?.icon)} />
          <span className="uv-copy">
            <span className="uv-heading"><span className="uv-title">{member ? title(member, locale) : s.name}</span>{versions(s.from, s.to)}</span>
            <span className="uv-description">{t(s.direction)}{member && s.outcome === 'done' && ` · ${t(member.enabled ? 'on' : 'off')}`}</span>
          </span>
        </span>
        <Tag tone={outcomes[s.outcome]}>{t(s.outcome)}</Tag>
      </div></li>
    })}</ul>
  </Group>
}

type Tone = 'neutral' | 'info' | 'success' | 'warn' | 'error'
const glyphs: Record<Tone, typeof IconLayersOutlineRegular> = {
  neutral: IconLayersOutlineRegular, info: IconDownloadOutlineRegular, success: IconCheckCircleOutlineRegular,
  warn: IconWarningOutlineRegular, error: IconWarningOutlineRegular,
}
/** The same card the native Versions panel uses: one glyph, one conclusion, one next step. */
function Summary({ tone, busy, headline, notes, action, progress, label, children }: {
  tone: Tone; busy?: boolean; headline: string; notes: readonly (string | false | undefined)[]; action?: ReactNode
  progress?: { completed: number; total: number }; label: string; children?: ReactNode
}) {
  const Glyph = glyphs[tone]
  const sub = notes.filter(Boolean).join(' · ')
  return <section className="uv-summary" aria-label={label}>
    <div className="uv-summary-row">
      <span className="uv-glyph" data-tone={tone}>{busy ? <StateDot state="ongoing" size={16} /> : <Glyph size={16} aria-hidden="true" />}</span>
      <span className="uv-copy" role={tone === 'error' ? 'alert' : 'status'}>
        <span className="uv-title">{headline}</span>
        {sub && <span className="uv-sub">{sub}</span>}
      </span>
      {action}
    </div>
    {progress && <progress className="uv-progress" aria-label={headline} max={progress.total || 1} value={progress.completed} />}
    {children}
  </section>
}

export function Page(props: Props & { arrange?: (groups: ReactNode) => ReactNode }) {
  const { store, t, detail, locale, canApply, arrange = groups => groups } = props
  const { snapshot, sending, disconnected, destination, selection } = useSyncExternalStore(store.subscribe, store.read)
  const [review, setReview] = useState<Review>()
  const [invalidated, setInvalidated] = useState(false)
  const [folded, setFolded] = useState<Partial<Record<GroupKey, boolean>>>({})
  useEffect(() => {
    if (review && (!validReview(review, snapshot) || !canApply)) {
      setReview(undefined)
      setInvalidated(true)
    }
  }, [snapshot, review, canApply])
  const label = t('maintenance')
  const retry = <Button variant="outline" size="sm" disabled={sending} onClick={store.refresh}>{t('retry')}</Button>
  if (!snapshot) return <div className="uv-page">
    {disconnected ? <Summary label={label} tone="error" headline={t('offline')} notes={[]} action={retry} />
      : <Summary label={label} tone="neutral" busy headline={t('loading')} notes={[]} />}
    {arrange(null)}
  </div>

  const { phase, progress, steps, error } = snapshot
  const active = phase !== 'idle'
  const maintaining = active && !snapshot.install
  const results = steps.length > 0 && phase !== 'checking'
  const members = snapshot.members.filter(m => m.skip !== 'self')
  const installed = members.filter(m => !m.recovery)
  const last = Math.max(0, ...members.map(m => m.checkedAt ?? 0))
  const target = detail || destination?.here ? destination : undefined
  const candidates = members.filter(selectable)
  const chosen = candidates.filter(m => selection.has(m.ticket!))
  const upgrades = candidates.filter(m => m.direction === 'upgrade')
  const showAll = upgrades.some(m => !selection.has(m.ticket!))
  const checkable = installed.some(m => !m.skip)
  const healthy = checkable && members.every(m => !m.restart && !m.recovery && m.compatibility !== 'incompatible' && (m.skip || m.check === 'aligned'))
  const byGroup = groups.map(key => ({ key, rows: members.filter(m => groupOf(m) === key) })).filter(g => g.rows.length)
  const urgent = notable.flatMap(key => {
    const count = byGroup.find(group => group.key === key)?.rows.length
    return count ? [{ key, text: `${t(key)} ${count}` }] : []
  })
  const complete = steps.filter(s => s.outcome === 'done' || s.outcome === 'restart').length
  const finished = complete === steps.length
  const count = t('count', { n: installed.length })
  const checked = last ? t('last', { time: new Date(last).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) }) : ''
  const [tone, headline]: [Tone, string] = error ? ['error', t(error === 'unavailable' ? 'offline' : error)]
    : maintaining ? ['neutral', t(phase)]
    : results ? [finished ? 'success' : 'warn', `${t('results')} · ${t('completed', { n: complete })}`]
    : !members.length ? ['neutral', t('empty')]
    : healthy ? ['success', t('healthy')]
    : urgent.length ? [{ recovery: 'warn', attention: 'warn', updates: 'info', error: 'error' }[urgent[0].key] as Tone, urgent.map(g => g.text).join(' · ')]
    : checkable && !last ? ['neutral', t('unchecked')] : ['neutral', count]
  const action = error ? retry
    : maintaining ? <Button variant="outline" size="sm" disabled={sending || progress?.stopping} onClick={() => void store.request({ action: 'stop' })}>
      {t(progress?.stopping ? 'stopping' : phase === 'checking' ? 'stopCheck' : 'stop')}</Button>
    : active ? undefined
    : results ? <Button variant="primary" size="sm" disabled={sending} onClick={() => void store.request({ action: 'dismiss' })}>
      {t(finished ? 'finish' : 'reviewRemaining')}</Button>
    : checkable && <Button variant="outline" size="sm" disabled={sending} onClick={() => void store.request({ action: 'check' })}>
      {t(last || members.some(m => m.check) ? 'recheck' : 'check')}</Button>

  const list = <>
    {results && <Results snapshot={snapshot} t={t} locale={locale} />}
    {byGroup.map(({ key, rows }) => {
      const visible = results ? rows.filter(m => target?.name === m.name || !steps.some(s => s.name === m.name)) : rows
      if (!visible.length) return null
      const focus = target && visible.some(m => m.name === target.name) ? target : undefined
      const collapsed = !focus && (folded[key] ?? ((!!skipOf(key) && checkable) || (key === 'aligned' && visible.length > 5)))
      return <Group key={key} title={groupTitle(key, t)} count={visible.length} open={!collapsed} still={!!focus} toggle={() => {
        if (focus) store.closeDestination()
        setFolded({ ...folded, [key]: !collapsed })
      }}>
        <ul className="uv-list">{visible.map(m =>
          <MemberRow key={m.name} {...props} member={m} focus={focus?.name === m.name ? focus : undefined} readOnly={active || results} />)}</ul>
      </Group>
    })}
    {!active && !results && !error && canApply && (showAll || !!chosen.length) && <div className="uv-bar">
      <span className="uv-selected">{t('selected', { n: chosen.length })}</span>
      {showAll && <Button variant="ghost" size="sm" disabled={sending} onClick={() => store.select(new Set([...selection, ...upgrades.map(m => m.ticket!)]))}>{t('all')}</Button>}
      {!!chosen.length && <><Button variant="ghost" size="sm" disabled={sending} onClick={() => store.select(new Set())}>{t('clear')}</Button>
        <Button variant="primary" size="sm" disabled={sending} onClick={() => { setInvalidated(false); setReview({ snapshot, members: chosen }) }}>{t('review')}</Button></>}
    </div>}
  </>
  return <div className="uv-page">
    {target?.back && <div><Button variant="ghost" size="sm" onClick={() => { store.closeDestination(); target.back?.() }}>‹ {t('back')}</Button></div>}
    <Summary label={label} tone={tone} busy={maintaining && !error} headline={headline} action={action}
      progress={maintaining ? progress ?? { completed: 0, total: 1 } : undefined}
      notes={[
        `DSH ${snapshot.runtime}`, !results && headline !== count && !!members.length && count,
        maintaining ? progress && `${progress.completed} / ${progress.total}` : results ? !finished && t('remaining') : checked, !canApply && !!members.length && t('denied'),
      ]}>
      {!error && invalidated && <div className="uv-alert" role="alert"><StateDot state="warning" /><span>{t('stale')}</span>
        <Button variant="ghost" size="sm" onClick={() => setInvalidated(false)}>{t('close')}</Button></div>}
    </Summary>
    {arrange(list)}
    {review && validReview(review, snapshot) && canApply && <Confirm review={review} t={t} locale={locale} store={store} close={() => setReview(undefined)} />}
  </div>
}
