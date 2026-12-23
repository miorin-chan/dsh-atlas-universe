import {
  Button, IconChevronDownOutlineRegular, IconCloseFillRegular, IconSearchOutlineRegular, Input,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { NON_CANVAS_SURFACES, type SurfaceId } from '../lib/surfaces.js'
import { DshMap } from './dsh-map.js'
import type { Text } from './labels.js'

export interface Choice { id: string; label: string; count?: number; urgent?: boolean }

/**
 * Narrowing the list can send the search box onto its own line, and widening brings it back.
 * While the column slides, take the list below along instead of letting it jump.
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
      element.querySelector('.uv-find')?.animate({ opacity: [0, 0, 1] }, pace)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return tools
}

/** Views, search and filters share one row that stays put while the list below changes. */
export function Toolbar({
  t, views, view, onView, query, onQuery, onKeyDown, field,
  states, state, onState, topics, topic, onTopic,
  surface, onSurface, surfaceCounts, surfaceLabels,
}: {
  t: Text
  views: readonly Choice[]; view: string; onView: (id: string) => void
  query: string; onQuery: (value: string) => void; onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
  field: RefObject<HTMLInputElement | null>
  /** Offered by the search plugin. The first one shows everything. */
  states?: readonly Choice[]; state?: string; onState: (id?: string) => void
  topics: readonly string[]; topic?: number; onTopic: (index?: number) => void
  surface?: SurfaceId; onSurface: (id?: SurfaceId) => void
  surfaceCounts: Partial<Record<SurfaceId, number>>
  surfaceLabels: Readonly<Record<SurfaceId, string>>
}) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'topic' | 'surface'>('topic')
  const tools = useGlide()
  const popRef = useRef<HTMLDivElement>(null)
  const clear = () => { onQuery(''); field.current?.focus() }
  const current = states?.find(item => item.id === state) ?? states?.[0]
  const active = [
    current !== states?.[0] && current?.label,
    topic !== undefined && topics[topic],
    surface && `${t('location')}：${surfaceLabels[surface]}`,
  ].filter(Boolean).join(' · ')

  useEffect(() => {
    if (!open || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return
    const onPointer = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onPointer); document.removeEventListener('keydown', onKey) }
  }, [open])

  const clearAll = () => { setOpen(false); onState(undefined); onTopic(undefined); onSurface(undefined) }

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
      <div className="uv-filter-wrap" ref={popRef}>
        <Button variant="outline" className="uv-filter" data-active={active ? '' : undefined} aria-haspopup="menu" aria-expanded={open}
          aria-label={active ? `${t('filter')} · ${active}` : undefined} onClick={() => setOpen(o => !o)}>
          <span>{active || t('filter')}</span><IconChevronDownOutlineRegular size={12} aria-hidden="true" />
        </Button>
        {open && <div className="uv-filter-pop" role="menu" data-uv-filter-popover="">
          <div className="uv-filter-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'topic'} data-uv-filter-tab="topic" onClick={() => setTab('topic')}>{t('topics')}</button>
            <button type="button" role="tab" aria-selected={tab === 'surface'} data-uv-filter-tab="surface" onClick={() => setTab('surface')}>{t('location')}</button>
          </div>
          {tab === 'topic' ? <div className="uv-filter-list">
            {states && <>
              <div className="uv-filter-sec">{t('state')}</div>
              {states.map(({ id, label }) => <button key={id} type="button" role="menuitemradio" aria-checked={current?.id === id}
                onClick={() => { setOpen(false); onState(id !== states[0]?.id ? id : undefined) }}>{label}</button>)}
              <hr className="uv-filter-sep" />
            </>}
            <div className="uv-filter-sec">{t('topics')}</div>
            <button type="button" role="menuitemradio" aria-checked={topic === undefined} onClick={() => { setOpen(false); onTopic(undefined) }}>{t('every')}</button>
            {topics.map((label, index) => <button key={label} type="button" role="menuitemradio" aria-checked={topic === index}
              onClick={() => { setOpen(false); onTopic(index) }}>{label}</button>)}
          </div> : <div className="uv-filter-map">
            <DshMap counts={surfaceCounts} selected={surface} labels={surfaceLabels} size="md" ariaLabel={t('location')}
              onSelect={s => { setOpen(false); onSurface(surface === s ? undefined : s) }} />
            <p className="uv-filter-hint">{t('locationHint')}</p>
            <div className="uv-filter-chips">
              {(['menu', ...NON_CANVAS_SURFACES] as const).map(s => <button key={s} type="button" data-uv-surface={s}
                className={`uv-chip${surface === s ? ' on' : ''}`}
                onClick={() => { setOpen(false); onSurface(surface === s ? undefined : s) }}>
                {surfaceLabels[s]}{surfaceCounts[s] ? ` ${surfaceCounts[s]}` : ''}
              </button>)}
            </div>
          </div>}
          {active && <div className="uv-filter-foot">
            <button type="button" role="menuitemradio" aria-checked={false} onClick={clearAll}>{t('clearFilter')}</button>
          </div>}
        </div>}
      </div>
    </div>
    <div className="uv-views" role="group" aria-label={t('views')}>
      {views.map(({ id, label, count, urgent }) => <Button key={id} variant="ghost" size="sm" className="uv-choice" data-view={id}
        aria-pressed={view === id} onClick={() => onView(id)}>
        {urgent && <span className="uv-dot" aria-hidden="true" />}{label}{count !== undefined && <span className="uv-count">{count}</span>}</Button>)}
    </div>
  </div>
}
