import { IconChevronDownOutlineRegular, IconChevronRightOutlineRegular, PluginArtworkDefault } from '@deepseek-ai/dsh-client-ui-primitives'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { icons } from './discovery-icons.js'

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

export function Chevron({ open }: { open?: boolean }) {
  return <span className="uv-chevron" aria-hidden="true">
    {open === undefined ? <IconChevronRightOutlineRegular size={14} />
      : <IconChevronDownOutlineRegular size={14} className={open ? 'uv-turned' : undefined} />}
  </span>
}

/**
 * Fold content without keeping it mounted. The stylesheet owns the motion, and closing content stays until it ends.
 * Content that is open from the start, or opened with `still` for a jump, takes its full height at once.
 */
export function Unfold({ open, still, children }: { open: boolean; still?: boolean; children: ReactNode }) {
  const body = useRef<HTMLDivElement>(null)
  const [settled, settle] = useState(open)
  useLayoutEffect(() => {
    if (open === settled) return
    const motions = body.current?.getAnimations() ?? []
    if (!motions.length) return settle(open)
    let current = true
    void Promise.allSettled(motions.map(motion => motion.finished)).then(() => { if (current) settle(open) })
    return () => { current = false }
  }, [open, settled])
  return (open || settled) && <div className="uv-unfold" ref={body} inert={!open}
    data-opening={open && !settled && !still ? '' : undefined}>{children}</div>
}

export function Group({ title, count, open, still, toggle, children }: {
  title: string; count?: number; open?: boolean; still?: boolean; toggle?: () => void; children?: ReactNode
}) {
  const label = <>{title}{count !== undefined && <span className="uv-count">{count}</span>}</>
  return <section className="uv-group">
    <h3 className="uv-group-title">{toggle
      ? <button type="button" className="uv-fold" aria-expanded={open} onClick={toggle}>{label}<Chevron open={!!open} /></button>
      : label}</h3>
    {toggle ? <Unfold open={!!open} still={still}>{children}</Unfold> : children}
  </section>
}

export function Facts({ rows }: { rows: readonly (readonly [label: string, value: ReactNode] | false | undefined | '')[] }) {
  return <dl className="uv-facts">{rows.map(row => row && <div key={row[0]}><dt>{row[0]}</dt><dd>{row[1]}</dd></div>)}</dl>
}
