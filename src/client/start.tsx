import { Button, IconCloseOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ComponentProps } from 'react'
import type { StarterRoute } from '../lib/surfaces.js'
import { DshMap } from './dsh-map.js'
import type { Text } from './labels.js'

/** Two ways into the list: a place in DSH, or a ready-made combination. */
export function Start({ t, map, routes, route, leaving, onRoute }: {
  t: Text; map: Omit<ComponentProps<typeof DshMap>, 'label' | 'lit'>
  /** Left out while the Profile column stands in their place with the same presets. */
  routes?: readonly StarterRoute[]; route?: StarterRoute
  /** The column is on its way in. */
  leaving: boolean
  onRoute: (id: string) => void
}) {
  return <section className="uv-start" id="uv-start" aria-label={t('map')}>
    <DshMap {...map} label={t('locationHint')} lit={route?.surfaces} />
    {routes && <div className="uv-routes" role="group" aria-label={t('routesHeading')} inert={leaving}>
      <span className="uv-routes-title" aria-hidden="true">{t('routesHeading')}</span>
      {/* Only names here. The description waits on the pointer and in the line above the list. */}
      {routes.map(({ presetId, title, description }) => <button key={presetId} type="button" className="uv-route" data-atlas-route={presetId}
        title={description} aria-pressed={presetId === route?.presetId} onClick={() => onRoute(presetId)}>{title}</button>)}
    </div>}
  </section>
}

/** What the chosen route holds, and its next step in Profile. */
export function Chosen({ t, route, installed, profile, close }: {
  t: Text; route: StarterRoute; installed: number
  /** Missing when Profile is there but switched off. */
  profile?: { offered: boolean; busy?: boolean; denied?: boolean; disabled?: boolean; choose: () => void }
  close: () => void
}) {
  return <div className="uv-chosen" data-atlas-route-chosen={route.presetId}>
    <p><strong>{route.title}</strong> <span>{t(installed ? 'routeMetaInstalled' : 'routeMeta', { total: route.members.length, installed })}</span>
      <small>{route.description}</small>{profile?.offered && <small>{t('profileBannerDesc')}</small>}</p>
    {profile && <Button variant={profile.offered ? 'primary' : 'outline'} size="sm" data-atlas-route-action={route.presetId}
      data-atlas-companion-install={profile.offered ? 'profile' : undefined} disabled={profile.disabled}
      title={profile.denied ? t('denied') : undefined} onClick={profile.choose}>
      {t(!profile.offered ? 'routeUse' : profile.busy ? 'running' : 'routeInstallProfile')}</Button>}
    <Button variant="ghost" size="sm" className="uv-chosen-close" aria-label={t('close')} onClick={close} icon={<IconCloseOutlineRegular size={14} />} />
  </div>
}
