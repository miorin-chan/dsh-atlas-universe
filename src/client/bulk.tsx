import { Button, Checkbox, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { BulkKind, BulkSkip, BulkState, BulkStep, BulkTarget, Snapshot } from '../lib/protocol.js'
import { langOf } from '../lib/surfaces.js'
import { installMessages } from './install.js'
import type { Text } from './labels.js'
import type { Props as PageProps } from './maintenance.js'
import { versions } from './members.js'
import { Facts, Group, Message } from './parts.js'
import type { Store } from './store.js'

type Props = Pick<PageProps, 'store' | 't' | 'locale' | 'about'> & { canInstall: boolean; canRemove: boolean }
type Ready = Extract<BulkState, { status: 'ready' }>

async function preview(store: Store, kind: BulkKind) {
  const current = store.read()
  if (current.sending || current.snapshot?.phase !== 'idle') return
  await store.request({ action: 'previewBulk', kind })
  const next = store.read().snapshot
  if (!next?.error && next?.bulk?.kind === kind) store.showBulk(next.bulk.id)
}

/** Only the full series list offers bulk changes. Folding the group does not query the registry. */
export function BulkActions({ store, canInstall, canRemove, t }: Props) {
  const [open, setOpen] = useState(false)
  const group = useRef<HTMLDivElement>(null)
  // At the end of a long list both actions would otherwise open below the viewport.
  useLayoutEffect(() => {
    const node = group.current
    if (!open || !node) return
    let current = true
    const motion = node.getAnimations?.({ subtree: true }) ?? []
    void Promise.allSettled(motion.map(animation => animation.finished)).then(() => {
      if (current) node.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
    return () => { current = false }
  }, [open])
  const { snapshot, sending } = useSyncExternalStore(store.subscribe, store.read)
  if (!canInstall && !canRemove) return null
  const disabled = sending || snapshot?.phase !== 'idle' || !!snapshot.steps.length
  function row(kind: BulkKind) {
    const install = kind === 'install'
    const title = t(install ? 'bulkInstall' : 'bulkRemove')
    return <div className="uv-bulk-row">
      <div className="uv-copy"><span className="uv-title">{title}</span>
        <p className="uv-note">{t(install ? 'bulkInstallHint' : 'bulkRemoveHint')}</p>
      </div>
      <Button variant="outline" size="sm" data-uv-bulk={kind} disabled={disabled} aria-label={title}
        onClick={() => void preview(store, kind)}>{t(install ? 'install' : 'uninstall')}</Button>
    </div>
  }
  return <div data-uv-bulk="actions" ref={group}>
    <Group quiet title={t('bulk')} open={open} toggle={() => setOpen(!open)}>
      {canInstall && row('install')}
      {canRemove && row('remove')}
      {snapshot?.error && <Message state="error" role="alert">{t(snapshot.error === 'unavailable' ? 'offline' : snapshot.error)}</Message>}
    </Group>
  </div>
}

function Rows({ title, rows, expanded = false, t, about, locale }: Pick<Props, 't' | 'about' | 'locale'> & {
  title: string; rows: readonly (BulkTarget | BulkStep | BulkSkip)[]; expanded?: boolean
}) {
  const [open, setOpen] = useState(expanded)
  if (!rows.length) return null
  return <Group title={title} count={rows.length} open={open} toggle={() => setOpen(!open)}>
    <ul className="uv-changes">{rows.map(row => {
      const { name } = row
      const label = name === '@miorin/dsh-atlas' ? t('series') : name === '@miorin/dsh-atlas-universe' ? t('title') : about.get(name)?.title
      const outcome = 'outcome' in row ? row.outcome : undefined
      const status = outcome === 'scripts' ? installMessages[langOf(locale)].scripts : outcome && t(outcome)
      return <li key={name} data-uv-bulk-item={name}>
        <span className="uv-title">{label ?? name}</span>{'version' in row && versions(row.version)}
        {label && <small>{name}</small>}
        {status && <span className="uv-bulk-status" data-outcome={outcome}>{status}</span>}
        {'detail' in row && row.detail && <pre className="uv-diagnostic" data-uv-diagnostic="">{row.detail}</pre>}
      </li>
    })}</ul>
  </Group>
}

const reasons = {
  installed: 'bulkInstalled', flagged: 'bulkFlagged', blocked: 'bulkNotRemovable', recovery: 'recovery',
  registryError: 'registryError', unavailable: 'unavailable',
} as const satisfies Record<BulkSkip['reason'], Parameters<Text>[0]>

function Skipped({ rows, kind, ...props }: Pick<Props, 't' | 'about' | 'locale'> & { rows: BulkSkip[]; kind: BulkKind }) {
  const { t } = props
  return <>{(Object.keys(reasons) as BulkSkip['reason'][]).map(reason =>
    <Rows {...props} key={reason} title={t(kind === 'install' && reason === 'blocked' ? 'offline' : reasons[reason])}
      rows={rows.filter(row => row.reason === reason)} />)}</>
}

function Review({ plan, targets, include, toggle, busy, ...props }: Pick<Props, 't' | 'about' | 'locale'> & {
  plan: Ready; targets: BulkTarget[]; include: boolean; toggle: (value: boolean) => void; busy: boolean
}) {
  const { t, locale } = props
  const installing = plan.kind === 'install'
  const { sources } = plan
  const manage = !installing && plan.targets.some(target => target.management)
  const both = plan.targets.some(target => target.name === '@miorin/dsh-atlas-profile' || target.name === '@miorin/dsh-atlas')
  return <>
    <Message>{t(installing ? 'bulkNew' : 'bulkRemovingHint')}</Message>
    {sources && !!targets.length && <Facts rows={[
      [t('registry'), <bdi>{sources.registry}</bdi>],
      !!sources.fallbacks.length && [installMessages[langOf(locale)].fallbacks, <bdi>{sources.fallbacks.join(' · ')}</bdi>],
    ]} />}
    {targets.length ? <Rows {...props} title={t(installing ? 'bulkToInstall' : 'bulkToRemove')} rows={targets} />
      : <p className="uv-note">{t('bulkNone')}</p>}
    <Skipped {...props} kind={plan.kind} rows={plan.skipped} />
    {!installing && plan.skipped.some(row => row.reason === 'blocked') && <Message state="warning">{t('bulkBlocked')}</Message>}
    {manage && <div data-uv-bulk="management">
      <Checkbox checked={include} disabled={busy} onChange={toggle} label={t(both ? 'bulkManage' : 'bulkSelf')} />
      {include && <Message state="warning" role="status">{t('bulkExit')}</Message>}
    </div>}
  </>
}

export function bulkProgress(bulk: BulkState, t: Text) {
  if (bulk.status === 'checking') return t(bulk.kind === 'install' ? 'checking' : 'loading')
  return t(bulk.kind === 'install' ? 'bulkAdding' : 'bulkRemoving')
}

export function completed(step: BulkStep) { return step.outcome === 'done' || step.outcome === 'restart' }

/** The page owns the dialog so installing or removing the search provider cannot unmount it with the list. */
export function BulkDialog(props: Props) {
  const { snapshot, bulkDialog } = useSyncExternalStore(props.store.subscribe, props.store.read)
  const bulk = snapshot?.bulk
  if (!snapshot || !bulk || bulk.id !== bulkDialog) return null
  return <Dialog key={bulk.id} {...props} snapshot={snapshot} bulk={bulk} />
}

function Dialog({ store, canInstall, canRemove, t, locale, about, bulk, snapshot }: Props & { snapshot: Snapshot; bulk: BulkState }) {
  const [include, toggle] = useState(false)
  const { kind, id, status } = bulk
  const installing = kind === 'install'
  const allowed = installing ? canInstall : canRemove
  const busy = store.read().sending || snapshot.phase !== 'idle'
  const { progress } = snapshot
  const props = { t, locale, about }
  function close() {
    if (status === 'ready' && (busy || store.read().sending)) return
    store.showBulk(undefined)
    if (store.read().snapshot?.bulk?.id !== id) return
    if (status === 'checking') void store.request({ action: 'stop' })
    else if (!busy) void store.request({ action: 'dismissBulk', id })
  }
  let body: ReactNode, footer: ReactNode
  if (status === 'ready') {
    const includeManagement = !installing && include && bulk.targets.some(item => item.management)
    const targets = bulk.targets.filter(item => includeManagement || !item.management)
    const disabled = !allowed || busy || !targets.length || !!snapshot.error
    const confirm = () => {
      const latest = store.read()
      const current = latest.snapshot?.bulk
      if (disabled || latest.sending || latest.snapshot?.phase !== 'idle' || current?.status !== 'ready' || current.ticket !== bulk.ticket) return
      void store.request({ action: 'applyBulk', ticket: bulk.ticket, includeManagement })
    }
    body = <Review {...props} plan={bulk} targets={targets} include={includeManagement} toggle={toggle} busy={busy} />
    footer = <>
      <Button variant="outline" data-uv-bulk="cancel" disabled={busy} onClick={close}>{t('cancel')}</Button>
      <Button variant="primary" data-uv-bulk="confirm" className={installing ? undefined : 'uv-bulk-danger'} disabled={disabled}
        onClick={confirm}>{t(installing ? 'bulkInstallCount' : 'bulkRemoveCount', { n: targets.length })}</Button>
    </>
  } else if (status === 'results') {
    const done = bulk.steps.filter(completed), left = bulk.steps.filter(step => !completed(step))
    const restart = done.some(step => step.outcome === 'restart')
    const retry = !!left.length || bulk.skipped.some(row => row.reason === 'registryError' || row.reason === 'blocked')
    body = <>
      <Message state={retry || restart ? 'warning' : 'done'} role="status">{t('completed', { n: done.length })} / {bulk.steps.length}</Message>
      {restart && <Message state="warning">{t('restart')}</Message>}
      <Rows {...props} title={t('bulkIncomplete')} rows={left} expanded />
      <Rows {...props} title={t('bulkFinish')} rows={done} />
      <Skipped {...props} kind={kind} rows={bulk.skipped} />
    </>
    footer = <>
      {retry && allowed && <Button variant="outline" data-uv-bulk="retry" disabled={busy} onClick={() => void preview(store, kind)}>{t('recheck')}</Button>}
      <Button variant="primary" data-uv-bulk="finish" disabled={busy} onClick={close}>{t('finish')}</Button>
    </>
  } else {
    const running = status === 'applying' && bulk.steps.find(step => step.outcome === 'running')
    const label = bulkProgress(bulk, t)
    body = <>
      <Message state="ongoing" role="status">{label}{progress && ` ${progress.completed} / ${progress.total}`}</Message>
      {progress && <progress className="uv-progress" aria-label={label} max={progress.total || 1} value={progress.completed} />}
      {running && <p className="uv-note">{about.get(running.name)?.title ?? running.name}</p>}
    </>
    footer = <>
      {status === 'applying' && <Button variant="outline" onClick={close}>{t('close')}</Button>}
      <Button variant="outline" disabled={store.read().sending || progress?.stopping} data-uv-bulk="stop"
        onClick={() => status === 'checking' ? close() : void store.request({ action: 'stop' })}>
        {t(progress?.stopping ? 'stopping' : status === 'checking' ? 'stopCheck' : 'stop')}
      </Button>
    </>
  }
  return <Modal open title={t(status === 'results' ? 'bulkResults' : installing ? 'bulkInstall' : 'bulkRemove')}
    closeLabel={t(status === 'ready' ? 'cancel' : 'close')} onClose={close} className="uv-dialog uv-bulk-dialog" contentClassName="uv-scroll"
    tone={!installing && status === 'ready' ? 'warning' : undefined} footer={<div className="uv-bulk-footer">{footer}</div>}>
    {snapshot.error && <Message state="error" role="alert">{t(snapshot.error === 'unavailable' ? 'offline' : snapshot.error)}</Message>}
    {body}
  </Modal>
}
