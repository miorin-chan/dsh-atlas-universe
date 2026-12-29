import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { FC, KeyboardEvent, ReactNode, RefObject } from 'react'
import { matches, type DiscoveryEntry } from '../lib/discovery.js'
import type { Text } from './labels.js'
import { Group, type Unfolding } from './parts.js'

export type Status = 'on' | 'off' | 'missing' | 'notInstalled' | 'unknown'
export type SearchGroup = 'series' | 'official' | 'others'
export type Entry = DiscoveryEntry & { installed: boolean; status: Status; icon?: string }

const GROUP_ORDER: Record<SearchGroup, readonly [SearchGroup, SearchGroup, SearchGroup]> = {
  series: ['series', 'official', 'others'],
  official: ['official', 'series', 'others'],
  others: ['others', 'series', 'official'],
}

/** The page owns what was asked. A search only answers it. */
export interface SearchRequest {
  query: string
  /** A status from the last answer. Leaving it out shows every status. */
  state?: string
  /** Limit the answer to series members of this category. */
  topic?: string
  /** Which group the current view belongs to. Its results come first. */
  lead: SearchGroup
  children: (answer: SearchAnswer) => ReactNode
}
export interface SearchAnswer {
  /** Present while a query or a status applies. It stands in for the list. */
  results?: ReactNode
  /** The first status shows everything. */
  states?: readonly { id: string; label: string }[]
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
  /** The switch for an installed package, `null` while it is still being read, or nothing when it has none. */
  control?: (name: string, title: string) => ReactNode
}
/** Contributed by the search plugin as the `atlasPluginSearch` service. */
export interface SearchExtension {
  Engine: FC<SearchRequest & {
    catalog: readonly Entry[]
    field: RefObject<HTMLInputElement | null>
    clear: () => void
    openPackage: (name: string) => void
    /** What a result unfolds beneath itself. Without it, the row opens the native details. */
    unfold: (name: string) => Unfolding | undefined
    openDiscovery: (name: string) => void
    /** The end of a row for a series member that is not installed. */
    offer: (name: string) => ReactNode
    packageTag: (name: string) => ReactNode
    workflowBadge: (name: string, title: string) => ReactNode
    useRemoteAccess: PropsRuntime<'plugins.tab'>['useRemoteAccess']
    busy: boolean
  }>
}

/** Search without the plugin: names and purposes only, over the offline catalog and the native list. */
export function BasicSearch({ query, topic, lead, catalog, official, others, feedback, rows, open, t, children }: SearchRequest & {
  catalog: readonly Entry[]; official: readonly Entry[]; others: readonly Entry[]
  /** Why the other plugins are not listed yet. */
  feedback: ReactNode
  rows: (entries: readonly Entry[]) => ReactNode; open: (entry: Entry) => void; t: Text
}) {
  if (!query.trim()) return children({})
  const found: Record<SearchGroup, readonly Entry[]> = {
    series: catalog.filter(entry => matches(entry, query) && (topic === undefined || entry.category === topic)),
    official: topic === undefined ? official.filter(entry => matches(entry, query)) : [],
    others: topic === undefined ? others.filter(entry => matches(entry, query)) : [],
  }
  const order = GROUP_ORDER[lead]
  const first = order.map(key => found[key][0]).find(Boolean)
  const firstExternal = order.find(key => key !== 'series')
  return children({
    onKeyDown(event) {
      if (event.key !== 'Enter' || !first) return
      event.preventDefault()
      open(first)
    },
    results: !first && !(topic === undefined && feedback) ? <p className="uv-note" role="status">{t('noMatches')}</p>
      : topic !== undefined ? <Group key="series" title={t('series')} count={found.series.length}>{rows(found.series)}</Group>
      : <div className="uv-results-grid" data-uv-results-grid="">
        {order.map(key => {
          const items = found[key]
          const pendingExternal = key !== 'series' && Boolean(feedback)
          return <div key={key} className="uv-results-col" data-search-group={key}
            data-empty={!items.length && !pendingExternal ? '' : undefined}>
            <Group title={t(key)} count={pendingExternal ? undefined : items.length}>
              {pendingExternal ? (key === firstExternal ? feedback : null)
                : items.length ? rows(items) : <p className="uv-note">{t('noColumnMatches')}</p>}
            </Group>
          </div>
        })}
      </div>,
  })
}
