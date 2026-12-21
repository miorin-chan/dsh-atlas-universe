import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import type { Member, Snapshot } from '../lib/protocol.js'
import type { Text } from './labels.js'
import { selectable, type Store } from './store.js'
import { styles } from './styles.js'

interface Props {
  store: Store
  t: Text
  detail: boolean
  locale: string
  canApply: boolean
  openPackage: (name: string) => void
}
const groups = ['recovery', 'attention', 'updates', 'error', 'other', 'aligned', 'checking', 'skipped'] as const
type Group = typeof groups[number]
function groupOf(m: Member): Group {
  if (m.skip) return 'skipped'
  if (m.check === 'checking') return 'checking'
  if (m.recovery) return 'recovery'
  if (m.restart || m.compatibility === 'incompatible') return 'attention'
  if (m.check === 'error') return 'error'
  if (m.check === 'unavailable') return 'attention'
  if (selectable(m)) return 'updates'
  return m.check === 'aligned' ? 'aligned' : 'other'
}
function title(m: Member, locale: string) {
  const localized = typeof m.title === 'string' ? m.title : m.title?.[locale] ?? m.title?.[locale.split('-')[0]] ?? m.title?.en
  return typeof localized === 'string' && localized ? localized : m.name
}
function versions(from: string, to?: string) {
  return <bdi className="uv-version">{from || '—'}{to && to !== from ? ` → ${to}` : ''}</bdi>
}
function source(m: Member, t: Text) {
  return m.source === 'local' || m.source === 'unknown' ? t(m.source) : m.source
}
function status(m: Member, t: Text) {
  const primary = m.skip ?? m.failure ?? (m.check === 'change' ? m.direction : m.check) ?? (m.recovery ? 'missing' : undefined)
  return [primary && t(primary), !m.recovery && (!primary || m.compatibility !== 'compatible') && t(m.compatibility),
    m.restart && t('restart'), !m.enabled && !m.recovery && t('off')].filter(Boolean).join(' · ')
}
function MemberRow({ member: m, store, t, locale, openPackage, canApply, focus, readOnly }: Props & {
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
  const warning = m.direction === 'rollback' || m.compatibility === 'incompatible' || m.restart || !!m.recovery
  return <div className="uv-member">
    <div className="uv-row">
      {allowed && <input type="checkbox" aria-label={`${t(checked ? 'deselect' : 'select')} ${label}`} disabled={sending} checked={checked} onChange={toggle} />}
      <button type="button" className="uv-head" ref={head} aria-expanded={expanded} onClick={() => expand(!expanded)}>
        {m.icon?.startsWith('data:image/') && <img width="32" height="32" alt="" src={m.icon} />}
        <span className="uv-line">
          <span className="uv-grow">{label}<small className={warning ? 'uv-warning' : undefined}>{status(m, t)}</small></span>
          {versions(m.recovery ? '' : m.version, m.target)}
        </span>
        <span aria-hidden="true">{expanded ? '⌄' : '›'}</span>
      </button>
      {inlineCheck && <button disabled={sending} onClick={check}>{t(m.recovery ? 'recover' : 'retry')}</button>}
    </div>
    {expanded && <div className="uv-detail">
      <code>{m.name}</code>
      <div>{t('source')} · {source(m, t)}</div>
      {m.registry && <div>{t('registry')} · {m.registry}</div>}
      {m.requirements && <div>{t('requirements')} · {m.requirements}</div>}
      {!m.recovery && <div>{t(m.enabled ? 'on' : 'off')} · {t(m.compatibility)}</div>}
      {m.direction === 'rollback' && <div className="uv-warning">{t('caution')}</div>}
      <div className="uv-row">
        {!m.recovery && <button onClick={() => openPackage(m.name)}>{t('details')} ↗</button>}
        {!readOnly && !m.skip && !inlineCheck && <button disabled={sending} onClick={check}>{t(m.recovery ? 'recover' : 'one')}</button>}
        {allowed && <button disabled={sending} onClick={toggle}>{t(checked ? 'deselect' : 'select')} · {t(m.direction!)}</button>}
      </div>
    </div>}
  </div>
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
  const permitted = (!rollback || rolled) && (!restore || restored)
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  function apply() {
    if (!permitted || store.read().sending || !validReview(review, store.read().snapshot)) return
    close()
    void store.request({ action: 'apply', tickets: members.map(m => m.ticket!), confirmRollback: rolled || restored })
  }
  return <dialog ref={dialog} aria-labelledby={id} onCancel={close}>
    <div className="uv-row"><h3 id={id} className="uv-grow">{t('confirm')}</h3>
      <button aria-label={t('cancel')} onClick={close}>×</button></div>
    <div className="uv-scroll">
      <small>DSH {snapshot.runtime}</small>
      {registry && <small>{t('registry')} · {registry}</small>}
      {(['upgrade', 'rollback', 'restore'] as const).map(direction => {
        const list = members.filter(m => m.direction === direction)
        return list.length ? <section key={direction}>
          <h4>{t(direction)} · {list.length}</h4>
          {list.map(m => <div key={m.name} className="uv-change">
            <div className="uv-line"><span>{title(m, locale)}</span>{versions(m.recovery ? '' : m.version, m.target)}</div>
            <small>{m.name} · {t(m.enabled ? 'on' : 'off')}</small>
            {!registry && m.registry && <small>{t('registry')} · {m.registry}</small>}
          </div>)}
          {direction === 'rollback' && <><p className="uv-warning">{t('caution')}</p>
            <label><input type="checkbox" checked={rolled} onChange={e => setRolled(e.target.checked)} />{t('consent')}</label></>}
          {direction === 'restore' && <label><input type="checkbox" checked={restored} onChange={e => setRestored(e.target.checked)} />{t('consentRestore')}</label>}
        </section> : null
      })}
      <p>{t('preserve')}</p>
      {!!others.length && <details><summary>{t('unchanged')} · {others.length}</summary>
        {others.map(m => <small key={m.name}>{title(m, locale)} · {status(m, t)}</small>)}
      </details>}
    </div>
    <div className="uv-row uv-end"><button onClick={close}>{t('cancel')}</button>
      <button className="uv-primary" disabled={!permitted} onClick={apply}>{t('apply', { n: members.length })}</button></div>
  </dialog>
}

function Results({ snapshot, locale, t }: Pick<Props, 'locale' | 't'> & { snapshot: Snapshot }) {
  const complete = snapshot.steps.filter(s => s.outcome === 'done' || s.outcome === 'restart').length
  return <section>
    <h3>{t('results')} · {t('completed', { n: complete })}</h3>
    {snapshot.steps.map(s => {
      const member = snapshot.members.find(m => m.name === s.name)
      return <div key={s.name} className="uv-change">
        <div className="uv-line"><span>{member ? title(member, locale) : s.name}</span>{versions(s.from, s.to)}</div>
        <small className={s.outcome === 'done' ? 'uv-success' : ['failed', 'stale', 'missing', 'verify'].includes(s.outcome) ? 'uv-error' : ''}>
          {t(s.direction)} · {t(s.outcome)}{member && s.outcome === 'done' && ` · ${t(member.enabled ? 'on' : 'off')}`}
        </small>
      </div>
    })}
    {snapshot.phase === 'idle' && complete < snapshot.steps.length && <p role="status">{t('remaining')}</p>}
  </section>
}

export function Page(props: Props) {
  const { store, t, detail, locale, canApply } = props
  const { snapshot, sending, disconnected, destination, selection } = useSyncExternalStore(store.subscribe, store.read)
  const [review, setReview] = useState<Review>()
  const [invalidated, setInvalidated] = useState(false)
  const [folded, setFolded] = useState<Partial<Record<Group, boolean>>>({})
  useEffect(() => { void store.refresh() }, [store])
  useEffect(() => {
    if (review && (!validReview(review, snapshot) || !canApply)) {
      setReview(undefined)
      setInvalidated(true)
    }
  }, [snapshot, review, canApply])
  if (!snapshot) return <div className="dsh-universe"><style>{styles}</style>
    {disconnected ? <div role="alert">{t('offline')} <button onClick={store.refresh}>{t('retry')}</button></div>
      : <div role="status">{t('loading')}</div>}
  </div>
  const { phase, progress, steps, error } = snapshot
  const active = phase !== 'idle'
  const results = steps.length > 0 && phase !== 'checking'
  const members = snapshot.members.filter(m => m.skip !== 'self')
  const installed = members.filter(m => !m.recovery)
  const last = Math.max(0, ...members.map(m => m.checkedAt ?? 0))
  const target = detail ? destination : undefined
  const candidates = members.filter(selectable)
  const chosen = candidates.filter(m => selection.has(m.ticket!))
  const upgrades = candidates.filter(m => m.direction === 'upgrade')
  const showAll = upgrades.some(m => !selection.has(m.ticket!))
  const checkable = installed.some(m => !m.skip)
  const healthy = checkable && members.every(m => !m.restart && !m.recovery && m.compatibility !== 'incompatible' && (m.skip || m.check === 'aligned'))
  const byGroup = groups.map(key => ({ key, rows: members.filter(m => groupOf(m) === key) })).filter(g => g.rows.length)
  const statusLine = byGroup.map(({ key, rows }) => `${t(key)} ${rows.length}`).join(' · ')
  return <div className="dsh-universe">
    <style>{styles}</style>
    {target?.back && <button onClick={() => { store.closeDestination(); target.back?.() }}>‹ {t('back')}</button>}
    {!detail && <h2>{t('title')}</h2>}
    <div className="uv-row">
      <h3 className="uv-grow">{t(active ? phase : 'maintenance')}</h3>
      {active ? <button disabled={sending || progress?.stopping} onClick={() => void store.request({ action: 'stop' })}>
        {t(progress?.stopping ? 'stopping' : phase === 'checking' ? 'stopCheck' : 'stop')}
      </button> : !results && checkable && <button disabled={sending} className="uv-primary" onClick={() => void store.request({ action: 'check' })}>
        {t(last || members.some(m => m.check) ? 'recheck' : 'check')}</button>}
    </div>
    <small>DSH {snapshot.runtime} · {t('count', { n: installed.length })} · {last ? t('last', { time: new Date(last).toLocaleString(locale) }) : t('unchecked')}</small>
    {active && <div className="uv-row" role="status"><progress aria-label={t(phase)} className="uv-grow" max={progress?.total || 1} value={progress?.completed} />
      {progress && `${progress.completed} / ${progress.total}`}</div>}
    {error && <div className="uv-error" role="alert">{t(error === 'unavailable' ? 'offline' : error)} <button onClick={store.refresh}>{t('retry')}</button></div>}
    {!error && invalidated && <div className="uv-warning" role="alert">{t('stale')} <button onClick={() => setInvalidated(false)}>{t('finish')}</button></div>}
    {!members.length && !error && <p>{t('empty')}</p>}
    {!canApply && !!members.length && <p>{t('denied')}</p>}
    {results ? <Results snapshot={snapshot} t={t} locale={locale} /> : !active && <div role="status">
      {healthy && !error && <p className="uv-success">{t('healthy')}</p>}
      <small>{statusLine}</small>
    </div>}
    {byGroup.map(({ key, rows }) => {
      const visible = results ? rows.filter(m => target?.name === m.name || !steps.some(s => s.name === m.name)) : rows
      if (!visible.length) return null
      const focus = target && visible.some(m => m.name === target.name) ? target : undefined
      const collapsed = !focus && (folded[key] ?? ((key === 'skipped' && checkable) || (key === 'aligned' && visible.length > 5)))
      return <section key={key}>
        <h4><button className="uv-group" aria-expanded={!collapsed} onClick={() => {
          if (focus) store.closeDestination()
          setFolded({ ...folded, [key]: !collapsed })
        }}><span aria-hidden="true">{collapsed ? '›' : '⌄'}</span> {t(key)} <span>{visible.length}</span></button></h4>
        {!collapsed && visible.map(m => <MemberRow key={m.name} {...props} member={m} focus={focus?.name === m.name ? focus : undefined} readOnly={active || results} />)}
      </section>
    })}
    {!active && results && <div className="uv-footer uv-end">
      <button className="uv-primary" disabled={sending} onClick={() => void store.request({ action: 'dismiss' })}>
        {t(steps.every(step => step.outcome === 'done' || step.outcome === 'restart') ? 'finish' : 'reviewRemaining')}
      </button>
    </div>}
    {!active && !results && !error && canApply && (showAll || !!chosen.length) && <div className="uv-footer">
      <span className="uv-grow">{t('selected', { n: chosen.length })}</span>
      {showAll && <button disabled={sending} onClick={() => store.select(new Set([...selection, ...upgrades.map(m => m.ticket!)]))}>{t('all')}</button>}
      {!!chosen.length && <><button disabled={sending} onClick={() => store.select(new Set())}>{t('clear')}</button>
        <button className="uv-primary" disabled={sending} onClick={() => { setInvalidated(false); setReview({ snapshot, members: chosen }) }}>{t('review')}</button></>}
    </div>}
    {review && validReview(review, snapshot) && canApply && <Confirm review={review} t={t} locale={locale} store={store} close={() => setReview(undefined)} />}
  </div>
}
