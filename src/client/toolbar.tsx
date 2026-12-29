import {
  Button, IconChevronDownOutlineRegular, IconCloseFillRegular, IconSearchOutlineRegular, Input,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { isApplePlatform, isComposingEvent, isExclusiveModifier, isPrimaryModifier } from '@miorin/dsh-client-micro-ui/keyboard'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import type { SurfaceId } from '../lib/surfaces.js'
import type { Text } from './labels.js'

const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit'])

function isEditableTarget(target: EventTarget | null): boolean {
  const el = (target ?? (typeof document !== 'undefined' ? document.activeElement : null)) as {
    tagName?: string; type?: string; disabled?: boolean; isContentEditable?: boolean
    closest?: (selector: string) => unknown
  } | null
  if (!el) return false
  if (el.isContentEditable === true || (typeof el.closest === 'function' && el.closest('[contenteditable]:not([contenteditable="false"])') !== null)) {
    return true
  }
  const tag = el.tagName?.toUpperCase()
  if (tag === 'TEXTAREA' || tag === 'SELECT') return !el.disabled
  if (tag === 'INPUT') return !el.disabled && !NON_TEXT_INPUTS.has((el.type ?? 'text').toLowerCase())
  return false
}

export interface Choice { id: string; label: string; count?: number; urgent?: boolean }

/**
 * Narrowing the list can send the search box onto its own line, and widening brings it back.
 * While the column slides, let it fade in at its new place. The height around it belongs to `useSlide`.
 */
function useReturning() {
  const find = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = find.current, page = element?.closest('.dsh-universe')
    if (!element || !page) return
    const line = () => element.offsetTop
    let last = line()
    const observer = new ResizeObserver(() => {
      const moved = line() !== last
      last = line()
      if (moved && page.getAnimations().length) element.animate({ opacity: [0, 0, 1] }, { duration: 200, easing: 'cubic-bezier(.4, 0, .2, 1)' })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return find
}

/** Between the tools and what follows them, and beneath the jumps. */
const GAP = 8
/** The height of the jumps before they are on screen. */
const JUMPS = 35

/**
 * Tell which section stands right below the tools once the list has moved under them.
 * A new `subject` starts at its first row instead of wherever the last one was left.
 */
function usePlace(tools: RefObject<HTMLElement | null>, find: RefObject<HTMLElement | null>, subject: string) {
  const [place, setPlace] = useState<{ under: boolean; index: number }>({ under: false, index: 0 })
  /** The last sections cannot reach the top. A jump there still counts, until the user scrolls on. */
  const jumped = useRef<number>(undefined)
  const parts = () => {
    const bar = tools.current, main = bar?.parentElement, body = bar?.closest('[data-plugin-body]')
    const list = main?.querySelector('.uv-view:not([hidden])')
    return bar && body && list ? { bar, body, list, groups: [...list.querySelectorAll(':scope > .uv-group')] } : undefined
  }
  const edge = (bar: Element) => bar.getBoundingClientRect().bottom + (bar.querySelector<HTMLElement>('.uv-places')?.offsetHeight ?? JUMPS)
  useLayoutEffect(() => {
    const bar = tools.current, page = bar?.closest<HTMLElement>('.dsh-universe'), body = bar?.closest('[data-plugin-body]')
    if (!bar || !page || !body) return
    const measure = () => {
      const now = parts()
      if (!now) return
      const under = now.list.getBoundingClientRect().top < now.bar.getBoundingClientRect().bottom, line = edge(now.bar) + 2 * GAP
      const passed = now.groups.filter(group => group.getBoundingClientRect().top <= line).length
      const index = jumped.current ?? Math.max(0, passed - 1)
      setPlace(last => last.under === under && last.index === index ? last : { under, index })
    }
    const fit = () => {
      // The views have their own line on a narrow page. It scrolls away, and the search box stays.
      const lead = Math.max(0, (find.current?.offsetTop ?? GAP) - GAP)
      page.style.setProperty('--uv-lead', `${lead}px`)
      page.style.setProperty('--uv-tools', `${bar.offsetHeight - lead}px`)
      measure()
    }
    const moved = () => { jumped.current = undefined }
    const observer = new ResizeObserver(fit)
    observer.observe(bar)
    fit()
    body.addEventListener('scroll', measure, { passive: true })
    for (const event of ['wheel', 'touchmove', 'pointerdown', 'keydown']) body.addEventListener(event, moved, { passive: true })
    return () => {
      observer.disconnect()
      body.removeEventListener('scroll', measure)
      for (const event of ['wheel', 'touchmove', 'pointerdown', 'keydown']) body.removeEventListener(event, moved)
    }
  }, [])
  const shown = useRef(subject)
  useLayoutEffect(() => {
    if (shown.current === subject) return
    shown.current = subject
    jumped.current = undefined
    const now = parts()
    if (!now) return
    const over = now.bar.getBoundingClientRect().bottom + GAP - now.list.getBoundingClientRect().top
    if (over > GAP) now.body.scrollTop -= over
  }, [subject])
  function jump(index: number) {
    const now = parts(), group = now?.groups[index]
    if (!now || !group) return
    jumped.current = index
    setPlace({ under: true, index })
    const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    now.body.scrollBy({ top: group.getBoundingClientRect().top - edge(now.bar) - GAP, behavior: still ? 'instant' : 'smooth' })
  }
  return { ...place, jump }
}

/** The purposes of a long list. It lies over the list, so that coming and going moves nothing. */
function Places({ label, places, index, jump }: { label: string; places: readonly string[]; index: number; jump: (index: number) => void }) {
  const row = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const nav = row.current, item = nav?.children[index] as HTMLElement | undefined
    if (nav && item) nav.scrollLeft = item.offsetLeft - (nav.clientWidth - item.offsetWidth) / 2
  }, [index])
  return <nav className="uv-places" aria-label={label} ref={row}>{places.map((place, at) => <button key={place} type="button"
    aria-current={at === index ? 'true' : undefined} onClick={() => jump(at)}>{place}</button>)}</nav>
}

/** Views, search and filters share one row. It stays put while the list below changes, and in reach while the list scrolls. */
export function Toolbar({
  t, views, view, onView, query, onQuery, onKeyDown, field,
  states, state, onState, topics, topic, onTopic,
  surface, onSurface, surfaceCounts, surfaceLabels, places, subject,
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
  /** Headings of the list below, when it is long enough to jump around in. */
  places?: readonly string[]
  /** What the list below shows. */
  subject: string
}) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'topic' | 'surface'>('topic')
  const tools = useRef<HTMLDivElement>(null), find = useReturning()
  const place = usePlace(tools, find, subject)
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

  useEffect(() => {
    if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || isComposingEvent(event)) return
      const input = field.current as (HTMLInputElement & {
        closest?: (selector: string) => unknown
        getClientRects?: () => { length: number }
      }) | null
      if (!input || input.disabled) return
      if (typeof input.closest === 'function' && input.closest('[hidden], [inert]') !== null) return
      if (typeof input.getClientRects === 'function' && input.getClientRects().length === 0) return
      if (typeof document.querySelector === 'function' && document.querySelector('[aria-modal="true"], dialog[open], [role="dialog"]') !== null) return
      const editable = isEditableTarget(event.target)
      const key = typeof event.key === 'string' ? event.key : ''
      const modF = key.toLowerCase() === 'f' && (editable ? isPrimaryModifier(event) : isExclusiveModifier(event))
      const slash = !editable && key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !event.getModifierState?.('AltGraph')
      if (!modF && !slash) return
      event.preventDefault()
      setOpen(false)
      input.focus()
      input.select?.()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [field])

  const clearAll = () => { setOpen(false); onState(undefined); onTopic(undefined); onSurface(undefined) }

  return <div className="uv-tools" ref={tools} data-under={place.under ? '' : undefined}>
    {/* The views stand first, but the keyboard reaches search before them. */}
    <div className="uv-find" ref={find}>
      <div className="uv-search" role="search">
        <Input ref={field} type="search" autoComplete="off" spellCheck={false} placeholder={t('search')} aria-label={t('search')}
          aria-keyshortcuts={isApplePlatform() ? 'Meta+F /' : 'Control+F /'}
          className="uv-input" icon={<IconSearchOutlineRegular size={14} />}
          value={query} onChange={event => onQuery(event.currentTarget.value)} onKeyDown={event => {
            if (isComposingEvent(event)) return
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
          </div> : <div className="uv-filter-chips">
            {(Object.keys(surfaceLabels) as SurfaceId[]).map(s => <button key={s} type="button" role="menuitemradio" aria-checked={surface === s} data-uv-surface={s}
              className="uv-chip" onClick={() => { setOpen(false); onSurface(surface === s ? undefined : s) }}>
              {surfaceLabels[s]}<span className="uv-count">{surfaceCounts[s] ?? 0}</span>
            </button>)}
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
    {place.under && places && places.length > 1 && <Places label={t('topics')} places={places} index={place.index} jump={place.jump} />}
  </div>
}
