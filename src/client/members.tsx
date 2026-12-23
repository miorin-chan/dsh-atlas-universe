import { Tag, type TagTone } from '@deepseek-ai/dsh-client-ui-primitives'
import type { Member, Skip, Snapshot } from '../lib/protocol.js'
import type { Key, Text } from './labels.js'
import { selectable } from './store.js'

/** Matters that wait for a decision. Everything else is only an account of what was checked. */
const notable = ['recovery', 'attention', 'updates', 'error'] as const
export const groups = [
  ...notable, 'other', 'aligned', 'checking', 'skipped:local', 'skipped:pinned', 'skipped:service', 'skipped:bundled', 'skipped:unverified',
] as const
export type GroupKey = typeof groups[number]

export function groupOf(m: Member): GroupKey | undefined {
  if (m.skip === 'self') return
  const pressing = m.restart || m.compatibility === 'incompatible'
  // Universe cannot replace a skipped plugin, but its owner still has to know that it no longer fits this DSH.
  if (m.skip) return pressing ? 'attention' : `skipped:${m.skip}`
  if (m.check === 'checking') return 'checking'
  if (m.recovery) return 'recovery'
  if (pressing) return 'attention'
  if (m.check === 'error') return 'error'
  if (m.check === 'unavailable') return 'attention'
  if (selectable(m)) return 'updates'
  return m.check === 'aligned' ? 'aligned' : 'other'
}
export const isNotable = (key?: GroupKey) => notable.some(item => item === key)
export const waiting = (snapshot?: Snapshot) => snapshot?.members.filter(m => isNotable(groupOf(m))).length ?? 0
/** Worth opening first. Available upgrades and failed lookups can wait. */
export const pressing = (snapshot: Snapshot) => snapshot.members.some(m => {
  const key = groupOf(m)
  return key === 'recovery' || (key === 'attention' && m.check !== 'unavailable')
})

const skipOf = (key: GroupKey) => key.startsWith('skipped:') ? key.slice(8) as Skip : undefined
export function groupTitle(key: GroupKey, t: Text) {
  const skip = skipOf(key)
  return skip ? `${t('skipped')} · ${t(skip)}` : t(key as Exclude<GroupKey, `skipped:${string}`>)
}

export function memberTitle(m: Member, locale: string) {
  const localized = typeof m.title === 'string' ? m.title : m.title?.[locale] ?? m.title?.[locale.split('-')[0]] ?? m.title?.en
  return typeof localized === 'string' && localized ? localized : m.name
}
export function versions(from: string, to?: string) {
  return <bdi className="uv-version" data-change={to && to !== from ? '' : undefined}>{from || '—'}{to && to !== from ? ` → ${to}` : ''}</bdi>
}

/** Healthy members stay quiet. Every exception keeps its own words, never color alone. */
export function exceptions(m: Member): [TagTone, Key][] {
  const tags: ([TagTone, Key] | false | undefined)[] = [
    m.recovery && ['danger', 'missing'],
    !m.recovery && m.compatibility === 'incompatible' && ['warning', 'incompatible'],
    m.failure ? ['danger', m.failure] : m.check === 'unavailable' && ['neutral', 'unavailable'],
    m.check === 'change' && m.direction && [m.direction === 'upgrade' ? 'info' : 'warning', m.direction],
    m.restart && ['warning', 'restart'],
  ]
  return tags.filter(tag => !!tag)
}
export function Exceptions({ member, t }: { member: Member; t: Text }) {
  return exceptions(member).map(([tone, key]) => <Tag key={key} tone={tone}>{t(key)}</Tag>)
}
