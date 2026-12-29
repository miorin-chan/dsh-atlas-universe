import { Button, StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import { useSyncExternalStore, type ReactNode } from 'react'
import { bulkProgress, completed } from './bulk.js'
import type { Text } from './labels.js'
import { waiting } from './members.js'
import type { Store } from './store.js'

type Line = {
  tone?: 'ongoing' | 'warning' | 'error'
  text: readonly (string | false | undefined)[]
  action?: ReactNode
  progress?: { completed: number; total: number }
}

/** The page heading, one quiet line of facts, and the next step. Progress stays inside it, so the list below never moves. */
export function Status({ store, t, locale, canApply, title, check, running, tools }: {
  store: Store; t: Text; locale: string; canApply: boolean; title?: string
  check: () => void
  /** An installation that continues after its dialog was closed. */
  running?: ReactNode
  /** Keep their place at the end of the heading while the action before them comes and goes. */
  tools?: ReactNode
}) {
  const { snapshot, sending, disconnected } = useSyncExternalStore(store.subscribe, store.read)
  function line(): Line {
    const retry = <Button variant="outline" size="sm" disabled={sending} onClick={store.refresh}>{t('retry')}</Button>
    if (!snapshot) return disconnected ? { tone: 'error', text: [t('offline')], action: retry } : { tone: 'ongoing', text: [t('loading')] }
    const { phase, progress, steps, error, bulk } = snapshot
    if (error) return { tone: 'error', text: [t(error === 'unavailable' ? 'offline' : error)], action: retry }
    if (bulk && bulk.status !== 'ready' && title) {
      const details = <Button variant="outline" size="sm" data-uv-bulk="details" onClick={() => store.showBulk(bulk.id)}>{t('bulkDetails')}</Button>
      if (bulk.status === 'results') {
        const done = bulk.steps.filter(completed).length
        return { text: [t('bulkResults'), t('completed', { n: done }), done < bulk.steps.length && t('remaining')],
          tone: done < bulk.steps.length ? 'warning' : undefined, action: details }
      }
      return { tone: 'ongoing', text: [bulkProgress(bulk, t), progress && `${progress.completed} / ${progress.total}`], progress, action: details }
    }
    if (phase !== 'idle' && !snapshot.install) return {
      tone: 'ongoing', text: [bulk ? bulkProgress(bulk, t) : t(phase), progress && `${progress.completed} / ${progress.total}`],
      progress: progress ?? { completed: 0, total: 1 },
      action: <Button variant="outline" size="sm" disabled={sending || progress?.stopping} onClick={() => void store.request({ action: 'stop' })}>
        {t(progress?.stopping ? 'stopping' : phase === 'checking' ? 'stopCheck' : 'stop')}</Button>,
    }
    const complete = steps.filter(s => s.outcome === 'done' || s.outcome === 'restart').length
    if (steps.length) return {
      ...(complete < steps.length && { tone: 'warning' as const }),
      text: [`${t('results')} · ${t('completed', { n: complete })}`, complete < steps.length && t('remaining')],
      action: phase === 'idle' && <Button variant="primary" size="sm" disabled={sending} onClick={() => void store.request({ action: 'dismiss' })}>
        {t(complete === steps.length ? 'finish' : 'reviewRemaining')}</Button>,
    }
    const members = snapshot.members.filter(m => m.skip !== 'self')
    const installed = members.filter(m => !m.recovery)
    const checkable = installed.some(m => !m.skip)
    const last = Math.max(0, ...members.map(m => m.checkedAt ?? 0))
    const settled = checkable && !waiting(snapshot) && members.every(m => m.skip || m.check === 'aligned')
    const reasons = [...new Set(installed.flatMap(m => m.skip ? [t(m.skip)] : []))]
    return {
      text: [
        members.length ? t('count', { n: installed.length }) : t('empty'), `DSH ${snapshot.runtime}`,
        settled && t('healthy'),
        !!last && t('last', { time: new Date(last).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) }),
        !!installed.length && !checkable && t('exempt', { reason: new Intl.ListFormat(locale, { type: 'unit' }).format(reasons) }),
        !canApply && !!members.length && t('denied'),
      ],
      action: checkable && phase === 'idle' && <Button variant="outline" size="sm" disabled={sending} onClick={check}>
        {t(last || members.some(m => m.check) ? 'recheck' : 'check')}</Button>,
    }
  }
  const { tone, text, action, progress } = line()
  return <header className="uv-header">
    <div className="uv-headline">
      {title && <h2>{title}</h2>}
      {running ?? <p className="uv-sub" role={tone === 'error' ? 'alert' : 'status'}>
        {tone && <StateDot state={tone} />}<span>{text.filter(Boolean).join(' · ')}</span></p>}
    </div>
    {(action || tools) && <div className="uv-actions">{action}{tools}</div>}
    {progress && <progress className="uv-progress" aria-label={String(text[0])} max={progress.total || 1} value={progress.completed} />}
  </header>
}
