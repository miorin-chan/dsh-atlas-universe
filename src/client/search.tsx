import type { BundleInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { FC, KeyboardEvent, ReactNode, RefObject } from 'react'
import { matches, type DiscoveryEntry } from '../lib/discovery.js'
import type { Text } from './labels.js'
import { Group, type Unfolding } from './parts.js'

export type Status = 'on' | 'off' | 'missing' | 'notInstalled' | 'unknown'
export const SEARCH_GROUPS = ['series', 'official', 'others'] as const
export type SearchGroup = typeof SEARCH_GROUPS[number]
export type Entry = DiscoveryEntry & { installed: boolean; status: Status; icon?: string }

/** The page owns what was asked. A search only answers it. */
export interface SearchRequest {
  query: string
  /** A status from the last answer. Leaving it out shows every status. */
  state?: string
  /** Limit the answer to series members of this category. */
  topic?: string
  children: (answer: SearchAnswer) => ReactNode
}
export interface SearchAnswer {
  /** Present while a query or a status applies. It stands in for the list. */
  results?: ReactNode
  /** Jump destinations in the order they appear in the results. */
  groups?: readonly SearchGroup[]
  /** The first status shows everything. */
  states?: readonly { id: string; label: string }[]
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
  /** The switch for an installed package, `null` while it is still being read, or nothing when it has none. */
  control?: (name: string, title: string) => ReactNode
}
/** Contributed by the search plugin as the `atlasPluginSearch` service. */
export interface SearchExtension {
  supportsBundleFilter: true
  Engine: FC<SearchRequest & {
    catalog: readonly Entry[]
    includeBundle: (bundle: BundleInfo) => boolean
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
export function BasicSearch({ query, topic, catalog, official, others, feedback, rows, open, t, children }: SearchRequest & {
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
  const groups = SEARCH_GROUPS.filter(key => found[key].length)
  const first = groups.length ? found[groups[0]][0] : undefined
  const pending = topic === undefined && feedback
  return children({
    groups,
    onKeyDown(event) {
      if (event.key !== 'Enter' || !first) return
      event.preventDefault()
      open(first)
    },
    results: !first && !pending ? <p className="uv-note" role="status">{t('noMatches')}</p> : <>
      {groups.map(key => <Group key={key} title={t(key)} count={found[key].length}>{rows(found[key])}</Group>)}
      {pending}
    </>,
  })
}
