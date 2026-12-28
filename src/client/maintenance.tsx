import { Button, Checkbox, Modal, StateDot, Tag, type TagTone } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { DiscoveryEntry } from '../lib/discovery.js'
import type { Member, Outcome, Snapshot } from '../lib/protocol.js'
import type { Text } from './labels.js'
import { Exceptions, exceptions, groupOf, groups, groupTitle, isNotable, memberTitle, versions, type GroupKey } from './members.js'
import { artwork, Card, Facts, Group, Message } from './parts.js'
import { selectable, type Store } from './store.js'
import { packageTag, workflowBadge } from './workflow-badge.js'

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

/** Say why a member is listed. Its purpose fills in when there is nothing to decide. */
function reasonFor(m: Member, t: Text) {
  return [
    !m.recovery && m.compatibility === 'unknown' && t('unknown'),
    m.compatibility !== 'compatible' && m.requirements && `${t('requirements')} ${m.requirements}`,
    m.direction === 'rollback' && t('caution'),
    m.skip && isNotable(groupOf(m)) && t(m.skip),
  ].filter(Boolean).join(' · ')
}

function MemberCard({ member: m, store, t, locale, about, openPackage, canApply, focus, readOnly }: Props & {
  member: Member; focus?: { linked?: boolean }; readOnly: boolean
}) {
  const label = memberTitle(m, locale)
  const { selection, sending, snapshot, link } = store.read()
  const allowed = canApply && !readOnly && selectable(m)
  const checked = !!m.ticket && selection.has(m.ticket)
  function toggle() {
    if (!allowed || !m.ticket) return
    const next = new Set(selection)
    if (checked) next.delete(m.ticket)
    else next.add(m.ticket)
    store.select(next)
  }
  const key = groupOf(m)
  // A failed lookup can be repeated beside retained results. Every other lookup waits for the list to settle.
  const lookup = snapshot?.phase !== 'idle' || m.skip ? undefined : key === 'error' ? 'retry'
    : readOnly ? undefined : key === 'recovery' && !m.ticket ? 'recover' : key === 'other' ? 'one' : undefined
  return <Card name={m.name} locale={locale} icon={artwork(m.name, m.icon)} title={label} focus={focus}
    note={versions(m.recovery ? '' : m.version, m.target)} description={reasonFor(m, t) || about.get(m.name)?.description}
    tags={<><Exceptions member={m} t={t} />{!m.enabled && !m.recovery && <Tag tone="neutral">{t('off')}</Tag>}</>}
    open={m.recovery && !link ? undefined : () => openPackage(m.name)}
    unfolding={m.detail ? { toggle: () => {}, body: <pre className="uv-diagnostic" data-uv-diagnostic="">{m.detail}</pre> } : undefined}
    lead={allowed && <Checkbox className="uv-check" label={`${t('select')} ${label}`} disabled={sending} checked={checked} onChange={toggle} />}
    badge={workflowBadge(m.name, label, locale)}
    action={lookup && <Button variant="outline" size="sm" disabled={sending} aria-label={`${t(lookup)} ${label}`}
      onClick={() => void store.request({ action: 'check', name: m.name })}>{t(lookup)}</Button>} />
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
  const heading = (m: Member) => <span className="uv-heading">
    <span className="uv-title">{memberTitle(m, locale)}</span>{packageTag(m.name, locale)}
  </span>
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
          {heading(m)}{versions(m.recovery ? '' : m.version, m.target)}
          <small>{m.name} · {t(m.enabled ? 'on' : 'off')}{!registry && m.registry && ` · ${m.registry}`}</small>
        </li>)}</ul>
        {direction === 'rollback' && <>
          <Message state="warning">{t('caution')}</Message>
          <Checkbox checked={rolled} onChange={setRolled} label={t('consent')} />
        </>}
        {direction === 'restore' && <Checkbox checked={restored} onChange={setRestored} label={t('consentRestore')} />}
      </Group>
    })}
    <p className="uv-note">{t('preserve')}</p>
    {!!others.length && <Group title={t('unchanged')} count={others.length} open={listing} toggle={() => setListing(!listing)}>
      <ul className="uv-changes">{others.map(m => <li key={m.name}>{heading(m)}<small>{
        [...m.skip ? [t(m.skip)] : [], ...exceptions(m).map(([, key]) => t(key)), ...m.enabled ? [] : [t('off')]].join(' · ') || t(m.check === 'aligned' ? 'aligned' : 'other')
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
      return <Card key={s.name} name={s.name} locale={locale} icon={artwork(s.name, member?.icon)} title={member ? memberTitle(member, locale) : s.name}
        note={versions(s.from, s.to)} action={<Tag tone={outcomes[s.outcome]}>{t(s.outcome)}</Tag>}
        unfolding={s.detail && s.outcome !== 'done' && s.outcome !== 'restart' ? { toggle: () => {}, body: <pre className="uv-diagnostic" data-uv-diagnostic="">{s.detail}</pre> } : undefined}
        description={[t(s.direction), member && s.outcome === 'done' && t(member.enabled ? 'on' : 'off')].filter(Boolean).join(' · ')} />
    })}</ul>
  </Group>
}

/** Everything about versions: what needs a decision first, then a folded account of the rest. */
export function Maintenance(props: Props & { focus?: { name: string; linked?: boolean } }) {
  const { store, t, detail, locale, canApply, focus: target } = props
  const { snapshot, sending, selection } = useSyncExternalStore(store.subscribe, store.read)
  const [review, setReview] = useState<Review>()
  const [invalidated, setInvalidated] = useState(false)
  const [folded, setFolded] = useState<Partial<Record<GroupKey, boolean>>>({})
  useEffect(() => {
    if (review && (!validReview(review, snapshot) || !canApply)) {
      setReview(undefined)
      setInvalidated(true)
    }
  }, [snapshot, review, canApply])
  if (!snapshot) return null

  const { phase, steps, error } = snapshot
  const active = phase !== 'idle'
  const results = steps.length > 0 && phase !== 'checking'
  const candidates = snapshot.members.filter(selectable)
  const chosen = candidates.filter(m => selection.has(m.ticket!))
  const upgrades = candidates.filter(m => m.direction === 'upgrade')
  const showAll = upgrades.some(m => !selection.has(m.ticket!))
  const byGroup = groups.map(key => ({ key, rows: snapshot.members.filter(m => groupOf(m) === key) })).filter(g => g.rows.length)
  const alone = byGroup.length === 1
  return <>
    {!error && invalidated && <div className="uv-alert" role="alert"><StateDot state="warning" /><span>{t('stale')}</span>
      <Button variant="ghost" size="sm" onClick={() => setInvalidated(false)}>{t('close')}</Button></div>}
    {results && <Results snapshot={snapshot} t={t} locale={locale} />}
    {byGroup.map(({ key, rows }) => {
      const visible = results ? rows.filter(m => target?.name === m.name || !steps.some(s => s.name === m.name)) : rows
      if (!visible.length) return null
      const focus = target && visible.some(m => m.name === target.name) ? target : undefined
      // The package page is the full account, so members that can still be checked stay open there.
      const collapsed = !focus && (folded[key] ?? !(isNotable(key) || alone || key === 'checking' || (detail && key === 'other')))
      return <Group key={key} title={groupTitle(key, t)} count={visible.length} open={!collapsed} still={!!focus} toggle={() => {
        if (focus) store.closeDestination()
        setFolded({ ...folded, [key]: !collapsed })
      }}>
        <ul className="uv-list">{visible.map(m =>
          <MemberCard key={m.name} {...props} member={m} focus={focus?.name === m.name ? focus : undefined} readOnly={active || results} />)}</ul>
      </Group>
    })}
    {!active && !results && !error && canApply && (showAll || !!chosen.length) && <div className="uv-bar">
      <span className="uv-selected">{t('selected', { n: chosen.length })}</span>
      {showAll && <Button variant="ghost" size="sm" disabled={sending} onClick={() => store.select(new Set([...selection, ...upgrades.map(m => m.ticket!)]))}>{t('all')}</Button>}
      {!!chosen.length && <><Button variant="ghost" size="sm" disabled={sending} onClick={() => store.select(new Set())}>{t('clear')}</Button>
        <Button variant="primary" size="sm" disabled={sending} onClick={() => { setInvalidated(false); setReview({ snapshot, members: chosen }) }}>{t('review')}</Button></>}
    </div>}
    {review && validReview(review, snapshot) && canApply && <Confirm review={review} t={t} locale={locale} store={store} close={() => setReview(undefined)} />}
  </>
}
