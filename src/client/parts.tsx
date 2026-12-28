import { IconChevronDownOutlineRegular, IconChevronRightOutlineRegular, PluginArtworkDefault, StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { icons } from './discovery-icons.js'
import { packageTag } from './workflow-badge.js'

/** Prefer the installed icon. Uninstalled series members use the offline copy. Remote images are never loaded. */
export function artwork(name: string, installed?: string): string | undefined {
  if (installed?.startsWith('data:image/')) return installed
  const icon = icons[name]
  return icon && `data:image/svg+xml,${encodeURIComponent(icon)}`
}

export function Artwork({ src }: { src?: string }) {
  const [failed, setFailed] = useState<string>()
  return <span className="uv-art" aria-hidden="true">
    {src && src !== failed ? <img src={src} alt="" width={30} height={30} onError={() => setFailed(src)} /> : <PluginArtworkDefault size={30} />}
  </span>
}

let lit: Animation | undefined
/** Bring a row into view and light it up. */
function point(row: Element | null | undefined, block: ScrollLogicalPosition) {
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  row?.scrollIntoView({ block, behavior: still ? 'instant' : 'smooth' })
  const color = 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 18%, transparent)'
  // Only the latest match is lit, however fast the clicks come.
  lit?.cancel()
  lit = row?.animate?.([{ backgroundColor: color }, { backgroundColor: color, offset: .6 }, {}], 1800)
}

/** What a row holds beneath its card. `expanded` is missing while a click means something else. */
export interface Unfolding { expanded?: boolean; toggle: () => void; body: ReactNode }

/**
 * One card for every list. The whole row unfolds or opens details, and the trailing slot holds the one action that fits.
 * A card without `open` has nowhere to go, but can still be the target of a jump.
 */
export function Card({ name, locale, icon, title, note, tags, description, lead, badge, action, open, unfolding, focus }: {
  name: string; locale: string; icon?: string; title: string; note?: ReactNode; tags?: ReactNode; description?: string
  lead?: ReactNode; badge?: ReactNode; action?: ReactNode; open?: () => void; unfolding?: Unfolding; focus?: { linked?: boolean; unfold?: boolean }
}) {
  const head = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!focus) return
    const card = () => head.current?.closest('.uv-card')
    // The focus stays on the entry that was clicked, ready for its next match.
    if (focus.linked) return point(card(), 'center')
    head.current?.focus({ preventScroll: true })
    // Leave room for the settings beneath the row.
    if (focus.unfold) return point(card(), 'start')
    head.current?.scrollIntoView({ block: 'center' })
  }, [focus])
  const content = <>
    <Artwork src={icon} />
    <span className="uv-copy">
      <span className="uv-heading"><span className="uv-title">{title}</span>
        {unfolding?.expanded !== undefined && <span className="uv-chevron" aria-hidden="true">
          <IconChevronRightOutlineRegular size={12} className={unfolding.expanded ? 'uv-lowered' : undefined} /></span>}
        {packageTag(name, locale)}{note}{tags}</span>
      {description && <span className="uv-description">{description}</span>}
    </span>
  </>
  return <li className="uv-row"><div className="uv-card">
    {lead}
    {open ? <button type="button" className="uv-open" data-package={name} ref={head as RefObject<HTMLButtonElement | null>}
      aria-expanded={unfolding?.expanded} onClick={open}>{content}</button>
      : <span className="uv-static" data-package={name} ref={head} tabIndex={focus && -1}>{content}</span>}
    {(badge || action) && <span className="uv-action">{badge}{action}</span>}
  </div>{unfolding?.body}</li>
}


/** Follow `open` once the motion it starts on this element has ended. Keep closing content mounted until then. */
export function useSettled(open: boolean, body: RefObject<Element | null>) {
  const [settled, settle] = useState(open)
  useLayoutEffect(() => {
    if (open === settled) return
    const motions = body.current?.getAnimations?.() ?? []
    if (!motions.length) return settle(open)
    let current = true
    void Promise.allSettled(motions.map(motion => motion.finished)).then(() => { if (current) settle(open) })
    return () => { current = false }
  }, [open, settled])
  return settled
}

/**
 * Fold content. The stylesheet owns the motion. Closed content is unmounted, unless `keep` holds on to what was typed there.
 * Content that is open from the start, or opened with `still` for a jump, takes its full height at once.
 */
export function Unfold({ open, still, keep, children }: { open: boolean; still?: boolean; keep?: boolean; children: ReactNode }) {
  const body = useRef<HTMLDivElement>(null)
  const settled = useSettled(open, body)
  const seen = useRef(open)
  if (open) seen.current = true
  const shown = open || settled
  return (shown || (keep && seen.current)) && <div className="uv-unfold" ref={body} hidden={!shown} inert={!open}
    data-opening={open && !settled && !still ? '' : undefined}>{children}</div>
}

export function Group({ title, count, open, still, keep, quiet, toggle, children }: {
  title: string; count?: ReactNode; open?: boolean; still?: boolean; keep?: boolean; toggle?: () => void; children?: ReactNode
  /** Of little use here. It steps back behind the other groups. */
  quiet?: boolean
}) {
  const label = <>{title}{count !== undefined && <span className="uv-count">{count}</span>}</>
  return <section className="uv-group" data-quiet={quiet ? '' : undefined}>
    <h3 className="uv-group-title">{toggle
      ? <button type="button" className="uv-fold" aria-expanded={open} onClick={toggle}>{label}
        <span className="uv-chevron" aria-hidden="true"><IconChevronDownOutlineRegular size={14} className={open ? 'uv-turned' : undefined} /></span></button>
      : label}</h3>
    {toggle ? <Unfold open={!!open} still={still} keep={keep}>{children}</Unfold> : children}
  </section>
}

export function Facts({ rows }: { rows: readonly (readonly [label: string, value: ReactNode] | false | undefined | '')[] }) {
  return <dl className="uv-facts">{rows.map(row => row && <div key={row[0]}><dt>{row[0]}</dt><dd>{row[1]}</dd></div>)}</dl>
}

/** One line of text with the state it stands for. */
export function Message({ state, role, children }: {
  state?: 'ongoing' | 'done' | 'warning' | 'error'; role?: 'status' | 'alert'; children: ReactNode
}) {
  return <p className="uv-message" role={role}>{state && <StateDot state={state} />}<span>{children}</span></p>
}
