import type { Context } from '@deepseek-ai/cordis'
import type { BundleInfo } from '@deepseek-ai/dsh-api-remotes/client'
import { Button, DetailDocument, detailDocumentState, IconRightUpOutlineRegular, useDetailDocumentLabels, type DetailDocumentRead } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-plugin-manager/remote'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Text } from './labels.js'
import { PANEL, type Panels } from './panels.js'
import { Facts } from './parts.js'
import type { RenderFactory } from './profile.js'
import { stay } from './store.js'

interface InsideProps {
  name: string
  ctx: Pick<Context, 'locale' | 'remote'>
  t: Text
  locale: string
  panels: Panels
  render: RenderFactory
  useRemoteAccess: PropsRuntime<'plugins.tab'>['useRemoteAccess']
  /** Unknown while the inventory is being read. */
  enabled?: boolean
  /** The native record of a plugin outside the series. The offline catalog already introduces the members. */
  bundle?: BundleInfo
  /** Stands in for settings that already have a place on this page. */
  elsewhere?: ReactNode
  openDetails: () => void
}

/** What a row unfolds: the plugin's own settings, and an introduction for plugins that the catalog does not know. */
export function Inside({ name, ctx, t, locale, panels, render, useRemoteAccess, enabled, bundle, elsewhere, openDetails }: InsideProps) {
  const readable = useRemoteAccess('pluginManager/readBundleDetail')
  const native = ctx.locale.bind('pluginManager')
  const modules = new Set([name, ...bundle?.rows.map(row => row.moduleName) ?? []])
  const pages = [...modules].flatMap(module => panels.sections.get(module) ?? [])
  const own = panels.shown.has(name)
  const note = (text: string) => <p className="uv-note">{text}</p>
  return <div className="uv-inside"><div>
    {/* The attribute asks panels of the series for their nested look, without a second heading. */}
    {elsewhere ?? (own ? <div data-dsh-aggregate-member={name}>{render(PANEL, { plugin: name })}</div>
      : pages.length ? pages.map(id => <div key={id}>{render('settings.section.view', { id, close: stay })}</div>)
      : enabled === false ? note(t('asleep'))
      : !panels.parts.has(name) && note(t('noSettings')))}
    {panels.parts.has(name) && note(t('partSettings'))}
    {bundle && <>
      <Facts rows={[
        bundle.version && [native('sourceVersion'), bundle.version],
        [native('sourceSpec'), bundle.source ? <code>{bundle.source}</code> : native('sourceBuiltIn')],
      ]} />
      {readable && <Introduction key={`${locale} ${bundle.version}`} name={name} ctx={ctx} locale={locale} />}
    </>}
    <Button variant="outline" size="sm" className="uv-leave" onClick={openDetails}>{t('details')}<IconRightUpOutlineRegular size={14} /></Button>
  </div></div>
}

/** The document that the native details show, read from the installed files. */
function Introduction({ name, ctx, locale }: { name: string; ctx: Pick<Context, 'locale' | 'remote'>; locale: string }) {
  const t = ctx.locale.bind('pluginManager')
  const [read, settle] = useState<DetailDocumentRead>()
  const [path, setPath] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let current = true
    async function load() {
      // The host refuses a request without its last argument, although the type makes it optional.
      const result = await ctx.remote.pluginManager.readBundleDetail(name, locale, { npmFileSources: [] }).catch(() => ({ ok: false as const }))
      if (!current) return
      if (!result.ok) return settle({ status: 'error', message: t('detailFailed') })
      const found = result.value.status === 'found' ? result.value : undefined
      setPath(found?.path)
      settle({ status: 'ready', markdown: found?.markdown })
    }
    settle({ status: 'loading' })
    void load()
    return () => { current = false }
  }, [attempt])
  const labels = useDetailDocumentLabels({
    title: t('detailTitle'), loading: t('detailLoading'), retry: t('retry'), copy: t('copy'), copied: t('copied'),
    codeBlock: t('codeBlock.title'), wrap: t('codeBlock.wrap'), unwrap: t('codeBlock.unwrap'), footnotes: t('detailFootnotes'),
  })
  // The Host serves images that lie beside the document. Other relative links stay text.
  const images = useMemo(() => path === undefined ? undefined : { resolve(image: string) {
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/iu.test(image)) return
    return new URL(`api/plugin-manager/detail-file?${new URLSearchParams({ bundle: name, document: path, path: image })}`, document.baseURI).href
  } }, [name, path])
  return <DetailDocument state={detailDocumentState(read)} labels={labels} images={images} onRetry={useCallback(() => setAttempt(n => n + 1), [])} />
}
