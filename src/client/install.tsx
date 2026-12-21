import { useState, useSyncExternalStore } from 'react'
import { LABELS } from './labels.js'
import type { Store } from './store.js'

const en = {
  query: 'Check install version', confirm: 'Confirm installation', installing: 'Installing…', done: 'Installed and enabled',
  fallbacks: 'Possible fallback registries', notice: 'DSH will enable this plugin. Save drafts before restarting.',
  scripts: 'Build scripts need approval. Review them in Plugins → Add plugin.', denied: 'Installation is unavailable here.',
}
const messages: Record<keyof typeof LABELS, typeof en> = {
  en,
  zh: {
    query: '查询安装版本', confirm: '确认安装', installing: '正在安装…', done: '已安装并启用', fallbacks: '可能使用的备用源',
    notice: '安装后将启用此插件。如需重启，请先保存草稿。', scripts: '构建脚本需要授权，请前往「插件 → 添加插件」核对。', denied: '当前无权安装插件。',
  },
  ja: {
    query: 'インストール可能なバージョンを確認', confirm: 'インストールを確定', installing: 'インストール中…', done: 'インストールして有効にしました',
    fallbacks: '使用する可能性のある予備レジストリ', notice: 'インストール後に有効になります。再起動の前に下書きを保存してください。',
    scripts: 'ビルドスクリプトの承認が必要です。「プラグイン → プラグインを追加」で確認してください。', denied: 'ここではインストールできません。',
  },
  de: {
    query: 'Installierbare Version prüfen', confirm: 'Installation bestätigen', installing: 'Installation läuft…', done: 'Installiert und aktiviert',
    fallbacks: 'Mögliche Ersatzregistrys', notice: 'DSH aktiviert dieses Plugin. Entwürfe vor dem Neustart speichern.',
    scripts: 'Build-Skripte erfordern eine Freigabe unter Plugins → Plugin hinzufügen.', denied: 'Installation hier nicht möglich.',
  },
  es: {
    query: 'Consultar versión disponible', confirm: 'Confirmar instalación', installing: 'Instalando…', done: 'Instalado y activado',
    fallbacks: 'Posibles registros alternativos', notice: 'DSH activará el complemento. Guarda los borradores antes de reiniciar.',
    scripts: 'Los scripts de compilación requieren autorización. Revísalos en Complementos → Añadir complemento.', denied: 'No se puede instalar aquí.',
  },
  fr: {
    query: 'Vérifier la version disponible', confirm: 'Confirmer l’installation', installing: 'Installation…', done: 'Installé et activé',
    fallbacks: 'Registres de secours possibles', notice: 'DSH activera cette extension. Enregistrez les brouillons avant de redémarrer.',
    scripts: 'Les scripts de compilation nécessitent une autorisation. Vérifiez-les dans Extensions → Ajouter une extension.', denied: 'Installation impossible ici.',
  },
  pt: {
    query: 'Verificar versão disponível', confirm: 'Confirmar instalação', installing: 'Instalando…', done: 'Instalado e ativado',
    fallbacks: 'Possíveis registros alternativos', notice: 'O DSH ativará o plugin. Salve os rascunhos antes de reiniciar.',
    scripts: 'Os scripts de compilação exigem autorização. Confira em Plugins → Adicionar plugin.', denied: 'Não é possível instalar aqui.',
  },
  ru: {
    query: 'Проверить доступную версию', confirm: 'Подтвердить установку', installing: 'Установка…', done: 'Установлено и включено',
    fallbacks: 'Возможные резервные реестры', notice: 'DSH включит этот плагин. Перед перезапуском сохраните черновики.',
    scripts: 'Скрипты сборки требуют разрешения. Проверьте их в разделе «Плагины → Добавить плагин».', denied: 'Установка здесь недоступна.',
  },
}

interface Props { name: string, title: string, store: Store, locale: string, canInstall: boolean }

/** Review lives in this detail only. Reopening the detail requires a new query. */
export function Install({ name, title, store, locale, canInstall }: Props) {
  const { snapshot, sending } = useSyncExternalStore(store.subscribe, store.read)
  const [reviewing, review] = useState<string>()
  const language = locale.split('-')[0] as keyof typeof LABELS
  const text = messages[language] ?? en
  const common = LABELS[language] ?? LABELS.en
  if (!snapshot) return null
  const installed = snapshot.members.some(item => item.name === name)
  const state = snapshot.install?.name === name ? snapshot.install : undefined
  const disabled = sending || snapshot.phase !== 'idle'
  if (state?.status === 'installing' || state?.status === 'checking') {
    const label = state.status === 'installing' ? text.installing : common.checking
    return <div className="uv-row" role="status">{label}<progress className="uv-grow" aria-label={`${label} ${title}`} /></div>
  }
  if (state?.status === 'done') return <div className="uv-success" role="status">{text.done}</div>
  if (state?.status === 'restart') return <div className="uv-warning" role="status">{common.restart}</div>
  if (installed && state?.status !== 'verify') return null
  if (!canInstall) return <small>{text.denied}</small>
  if (state?.status === 'ready' && reviewing === state.id) {
    function respond(action: 'install' | 'cancelInstall', ticket: string) {
      const current = store.read()
      const latest = current.snapshot?.install
      if (current.sending || current.snapshot?.phase !== 'idle' || latest?.status !== 'ready' || latest.ticket !== ticket) return
      review(undefined)
      void store.request({ action, ticket })
    }
    return <div className="uv-change">
      <bdi>{name}@{state.version}</bdi>
      <small>DSH {snapshot.runtime} · {common.compatible}</small>
      <small>{common.registry} · <bdi>{state.registry}</bdi></small>
      {!!state.fallbacks.length && <small>{text.fallbacks} · <bdi>{state.fallbacks.join(' · ')}</bdi></small>}
      <p>{text.notice}</p>
      <div className="uv-row uv-end">
        <button type="button" disabled={disabled} onClick={() => respond('cancelInstall', state.ticket)}>{common.cancel}</button>
        <button type="button" disabled={disabled} className="uv-primary" onClick={() => respond('install', state.ticket)}>{text.confirm}</button>
      </div>
    </div>
  }
  return <div className="uv-row">
    {state && state.status !== 'ready' && <span className="uv-warning" role="alert">
      {state.status === 'scripts' ? text.scripts : common[state.status]}
    </span>}
    {!installed && <button type="button" disabled={disabled} onClick={async () => {
      review(undefined)
      await store.request({ action: 'previewInstall', name })
      const current = store.read().snapshot
      const preview = current?.install
      if (!current?.error && preview?.name === name && (preview.status === 'checking' || preview.status === 'ready')) review(preview.id)
    }}>{text.query}</button>}
  </div>
}
