/** A wireframe of DSH, in the style of the map in Atlas Profile. */

import { useSyncExternalStore } from 'react'
import type { SurfaceId } from '../lib/surfaces.js'

/** Low and wide, so that the list still begins on the first screen. */
const WIDTH = 360, HEIGHT = 132
/** Later regions lie on top of earlier ones. */
const REGIONS: readonly (readonly [id: SurfaceId, x: number, y: number, width: number, height: number])[] = [
  ['sidebar-list', 5, 21, 68, 62], ['sidebar-bottom', 5, 90, 68, 36], ['titlebar', 83, 4, 194, 16],
  ['chat', 83, 24, 194, 66], ['menu', 207, 21, 66, 36], ['composer', 100, 96, 160, 30], ['right', 287, 4, 68, 122],
]
const share = (part: number, whole: number) => `${part / whole * 100}%`
const lines = (x: number, width: number, ...rows: number[]) =>
  rows.map((y, index) => <rect key={y} className="uv-map-bar" x={x} y={y} width={width - index % 3 * 8} height="4" rx="2" />)

/** The places of the entry under the pointer. Only the map listens, so moving over the list renders nothing else. */
export function createPointer() {
  let places: readonly SurfaceId[] = []
  const listeners = new Set<() => void>()
  return {
    read: () => places,
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => { listeners.delete(notify) }
    },
    point(next: readonly SurfaceId[]) {
      if (next === places) return
      places = next
      for (const notify of listeners) notify()
    },
  }
}
export type Pointer = ReturnType<typeof createPointer>

export function DshMap({ labels, label, counts, selected, lit = [], pointer, onSelect }: {
  labels: Readonly<Record<SurfaceId, string>>; label: string
  /** Entries that a click would leave in the list. */
  counts: Partial<Record<SurfaceId, number>>
  selected?: SurfaceId
  /** Places that the chosen route touches. */
  lit?: readonly SurfaceId[]
  pointer: Pointer
  onSelect: (surface: SurfaceId) => void
}) {
  const near = useSyncExternalStore(pointer.subscribe, pointer.read)
  return <div className="uv-map" role="group" aria-label={label} data-atlas-map="">
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
      <rect className="uv-map-frame" x=".5" y=".5" width={WIDTH - 1} height={HEIGHT - 1} rx="10" />
      <path className="uv-map-pane" d="M10.5 1H78v130H10.5A9.5 9.5 0 0 1 1 121.5v-111A9.5 9.5 0 0 1 10.5 1z" />
      <path className="uv-map-pane" d="M282 1h67.5a9.5 9.5 0 0 1 9.5 9.5v111a9.5 9.5 0 0 1-9.5 9.5H282z" />
      <rect className="uv-map-strong" x="10" y="9" width="30" height="5" rx="2.5" />
      {lines(10, 54, 27, 37, 47, 57, 67, 77)}{lines(10, 54, 96, 106, 116)}
      <rect className="uv-map-strong" x="90" y="9" width="46" height="5" rx="2.5" />
      {[258, 264, 270].map(x => <circle key={x} className="uv-map-strong" cx={x} cy="12" r="1.5" />)}
      {lines(92, 100, 31, 41, 51)}{lines(92, 128, 67, 77)}
      <rect className="uv-map-box" x="207" y="21" width="66" height="36" rx="5" />
      {lines(214, 48, 28, 37, 46)}
      <rect className="uv-map-box" x="100" y="96" width="160" height="30" rx="9" />
      {lines(108, 70, 103)}
      <circle className="uv-map-strong" cx="249" cy="115" r="4.5" />
      <rect className="uv-map-strong" x="292" y="9" width="30" height="5" rx="2.5" />
      {lines(292, 56, 27, 37, 47, 57)}{lines(292, 56, 77, 87, 97)}
    </svg>
    {REGIONS.map(([id, x, y, width, height]) => <button key={id} type="button" className="uv-region" data-map-region={id}
      aria-pressed={selected === id} aria-label={`${labels[id]} (${counts[id] ?? 0})`} disabled={!counts[id] && selected !== id}
      data-lit={selected === id || lit.includes(id) ? '' : undefined} data-near={near.includes(id) ? '' : undefined}
      style={{ left: share(x, WIDTH), top: share(y, HEIGHT), width: share(width, WIDTH), height: share(height, HEIGHT) }}
      onClick={() => onSelect(id)}><span>{labels[id]}</span></button>)}
  </div>
}
