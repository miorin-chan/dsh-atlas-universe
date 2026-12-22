import {
  Button, IconChevronDownOutlineRegular, IconCloseFillRegular, IconSearchOutlineRegular, Input, Menu, type MenuEntry,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import type { Text } from './labels.js'

export interface Choice { id: string; label: string; count?: number; urgent?: boolean }

/**
 * The search changes lines when the side column leaves too little room, or gives it back. While the column slides, take the
 * list below along instead of letting it jump. Shifts add up, so that turning around halfway stays smooth.
 */
function useGlide() {
  const tools = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = tools.current, page = element?.closest('.dsh-universe')
    if (!element || !page) return
    let height = element.offsetHeight
    const observer = new ResizeObserver(() => {
      const shift = height - element.offsetHeight
      height = element.offsetHeight
      if (!shift || !page.getAnimations().length) return
      const pace = { duration: 200, easing: 'cubic-bezier(.4, 0, .2, 1)' }
      for (const view of element.parentElement?.querySelectorAll(':scope > .uv-view') ?? []) {
        view.animate({ transform: [`translateY(${shift}px)`, 'none'] }, { ...pace, composite: 'add' })
      }
      // The list still covers the new line at first.
      element.querySelector('.uv-find')?.animate({ opacity: [0, 0, 1] }, pace)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return tools
}

/** Views, search and filters share one row that stays put while the list below changes. */
export function Toolbar({ t, views, view, onView, query, onQuery, onKeyDown, field, states, state, onState, topics, topic, onTopic }: {
  t: Text
  views: readonly Choice[]; view: string; onView: (id: string) => void
  query: string; onQuery: (value: string) => void; onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
  field: RefObject<HTMLInputElement | null>
  /** Offered by the search plugin. The first one shows everything. */
  states?: readonly Choice[]; state?: string; onState: (id?: string) => void
  topics: readonly string[]; topic?: number; onTopic: (index?: number) => void
}) {
  const [open, setOpen] = useState(false)
  const tools = useGlide()
  const clear = () => { onQuery(''); field.current?.focus() }
  const current = states?.find(item => item.id === state) ?? states?.[0]
  const active = [current !== states?.[0] && current?.label, topic !== undefined && topics[topic]].filter(Boolean).join(' · ')
  const items: MenuEntry[] = [
    ...states ? [
      { type: 'label' as const, id: 'states', text: t('state') },
      ...states.map(({ id, label }) => ({ id: `state:${id}`, label })),
      { type: 'separator' as const, id: 'between' },
    ] : [],
    { type: 'label', id: 'topics', text: t('topics') },
    { id: 'topic:', label: t('every') },
    ...topics.map((label, index) => ({ id: `topic:${index}`, label })),
  ]
  function choose(id: string) {
    setOpen(false)
    const [kind, value] = id.split(':')
    if (kind !== 'topic') onState(kind === 'state' && value !== states?.[0]?.id ? value : undefined)
    if (kind !== 'state') onTopic(value ? Number(value) : undefined)
  }
  return <div className="uv-tools" ref={tools}>
    {/* The views stand first, but the keyboard reaches search before them. */}
    <div className="uv-find">
      <div className="uv-search" role="search">
        <Input ref={field} type="search" autoComplete="off" spellCheck={false} placeholder={t('search')} aria-label={t('search')}
          className="uv-input" icon={<IconSearchOutlineRegular size={14} />}
          value={query} onChange={event => onQuery(event.currentTarget.value)} onKeyDown={event => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === 'Escape' && query) {
              event.preventDefault()
              event.stopPropagation()
              clear()
            } else onKeyDown?.(event)
          }} />
        {query && <Button size="sm" className="uv-clear" aria-label={t('clearSearch')} onClick={clear} icon={<IconCloseFillRegular size={16} />} />}
      </div>
      <Menu open={open} onClose={() => setOpen(false)} align="end" portal dense items={items} onSelect={choose}
        selectedIds={[`state:${current?.id}`, `topic:${topic ?? ''}`]}
        footer={active ? [{ id: 'clear', label: t('clearFilter') }] : undefined}
        anchor={<Button variant="outline" className="uv-filter" data-active={active ? '' : undefined} aria-haspopup="menu" aria-expanded={open}
          aria-label={active ? `${t('filter')} · ${active}` : undefined} onClick={() => setOpen(!open)}>
          <span>{active || t('filter')}</span><IconChevronDownOutlineRegular size={12} aria-hidden="true" /></Button>} />
    </div>
    <div className="uv-views" role="group" aria-label={t('views')}>
      {views.map(({ id, label, count, urgent }) => <Button key={id} variant="ghost" size="sm" className="uv-choice" data-view={id}
        aria-pressed={view === id} onClick={() => onView(id)}>
        {urgent && <span className="uv-dot" aria-hidden="true" />}{label}{count !== undefined && <span className="uv-count">{count}</span>}</Button>)}
    </div>
  </div>
}
