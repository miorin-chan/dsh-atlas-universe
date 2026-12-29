import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { LABELS } from './labels.js'
import { Facts, Message } from './parts.js'
import type { Store } from './store.js'

const en = {
  query: 'Check install version', version: 'Version', confirm: 'Confirm installation', installing: 'Installing…', done: 'Installed and enabled',
  fallbacks: 'Possible fallback registries', notice: 'DSH will enable this plugin. Save drafts before restarting.',
  scripts: 'Build scripts need approval. Review them in Plugins → Add plugin.', denied: 'Installation is unavailable here.',
}
export const installMessages: Record<keyof typeof LABELS, typeof en> = {
  en,
  zh: {
    query: '查询安装版本', version: '安装版本', confirm: '确认安装', installing: '正在安装…', done: '已安装并启用', fallbacks: '可能使用的备用源',
    notice: '安装后将启用此插件。如需重启，请先保存草稿。', scripts: '构建脚本需要授权，请前往「插件 → 添加插件」核对。', denied: '当前无权安装插件。',
  },
  ja: {
    query: 'インストール可能なバージョンを確認', version: 'バージョン', confirm: 'インストールを確定', installing: 'インストール中…', done: 'インストールして有効にしました',
    fallbacks: '使用する可能性のある予備レジストリ', notice: 'インストール後に有効になります。再起動の前に下書きを保存してください。',
    scripts: 'ビルドスクリプトの承認が必要です。「プラグイン → プラグインを追加」で確認してください。', denied: 'ここではインストールできません。',
  },
  de: {
    query: 'Installierbare Version prüfen', version: 'Version', confirm: 'Installation bestätigen', installing: 'Installation läuft…', done: 'Installiert und aktiviert',
    fallbacks: 'Mögliche Ersatzregistrys', notice: 'DSH aktiviert dieses Plugin. Entwürfe vor dem Neustart speichern.',
    scripts: 'Build-Skripte erfordern eine Freigabe unter Plugins → Plugin hinzufügen.', denied: 'Installation hier nicht möglich.',
  },
  es: {
    query: 'Consultar versión disponible', version: 'Versión', confirm: 'Confirmar instalación', installing: 'Instalando…', done: 'Instalado y activado',
    fallbacks: 'Posibles registros alternativos', notice: 'DSH activará el complemento. Guarde los borradores antes de reiniciar.',
    scripts: 'Los scripts de compilación requieren autorización. Revíselos en Complementos → Añadir complemento.', denied: 'No se puede instalar aquí.',
  },
  fr: {
    query: 'Vérifier la version disponible', version: 'Version', confirm: 'Confirmer l’installation', installing: 'Installation…', done: 'Installé et activé',
    fallbacks: 'Registres de secours possibles', notice: 'DSH activera ce plugin. Enregistrez les brouillons avant de redémarrer.',
    scripts: 'Les scripts de compilation nécessitent une autorisation. Vérifiez-les dans Plugins → Ajouter un plugin.', denied: 'Installation impossible ici.',
  },
  pt: {
    query: 'Verificar versão disponível', version: 'Versão', confirm: 'Confirmar instalação', installing: 'Instalando…', done: 'Instalado e ativado',
    fallbacks: 'Possíveis registros alternativos', notice: 'O DSH ativará o plug-in. Salve os rascunhos antes de reiniciar.',
    scripts: 'Os scripts de compilação exigem autorização. Confira em Plug-ins → Adicionar plug-in.', denied: 'Não é possível instalar aqui.',
  },
  ru: {
    query: 'Проверить доступную версию', version: 'Версия', confirm: 'Подтвердить установку', installing: 'Установка…', done: 'Установлено и включено',
    fallbacks: 'Возможные резервные реестры', notice: 'DSH включит этот плагин. Перед перезапуском сохраните черновики.',
    scripts: 'Скрипты сборки требуют разрешения. Проверьте их в разделе «Плагины → Добавить плагин».', denied: 'Установка здесь недоступна.',
  },
}

interface Props {
  name: string, store: Store, locale: string, canInstall: boolean
  /** The user already asked to install, so look for a version without another click. Installing still needs a confirmation. */
  lookup?: boolean
}
interface View { body?: ReactNode, actions?: ReactNode }

function message(state: 'ongoing' | 'done' | 'warning' | undefined, text: string, role: 'status' | 'alert' = 'status') {
  return <Message state={state} role={role}>{text}</Message>
}

/** Review lives in this detail only. Reopening the detail requires a new query. */
export function useInstall({ name, store, locale, canInstall, lookup }: Props): View {
  const { snapshot, sending } = useSyncExternalStore(store.subscribe, store.read)
  const [reviewing, review] = useState<string>()
  async function query() {
    review(undefined)
    await store.request({ action: 'previewInstall', name })
    const current = store.read().snapshot
    const preview = current?.install
    if (!current?.error && preview?.name === name && (preview.status === 'checking' || preview.status === 'ready')) review(preview.id)
  }
  useEffect(() => { if (lookup) void query() }, [])
  const language = locale.split('-')[0] as keyof typeof LABELS
  const text = installMessages[language] ?? en
  const common = LABELS[language] ?? LABELS.en
  if (!snapshot) return {}
  const installed = snapshot.members.some(item => item.name === name)
  const state = snapshot.install?.name === name ? snapshot.install : undefined
  const disabled = sending || snapshot.phase !== 'idle'
  if (state?.status === 'installing') return { body: message('ongoing', text.installing) }
  if (state?.status === 'checking') return { body: message('ongoing', common.checking) }
  if (state?.status === 'done') return { body: message('done', text.done) }
  if (state?.status === 'restart') return { body: message('warning', common.restart) }
  if (installed && state?.status !== 'verify') return {}
  if (!canInstall) return { body: message(undefined, text.denied) }
  if (state?.status === 'ready' && reviewing === state.id) {
    function respond(action: 'install' | 'cancelInstall', ticket: string) {
      const current = store.read()
      const latest = current.snapshot?.install
      if (current.sending || current.snapshot?.phase !== 'idle' || latest?.status !== 'ready' || latest.ticket !== ticket) return
      review(undefined)
      void store.request({ action, ticket })
    }
    return {
      body: <>
        <Facts rows={[
          [text.version, <bdi>{state.version}</bdi>],
          ['DSH', `${snapshot.runtime} · ${common.compatible}`],
          [common.registry, <bdi>{state.registry}</bdi>],
          !!state.fallbacks.length && [text.fallbacks, <bdi>{state.fallbacks.join(' · ')}</bdi>],
        ]} />
        {message(undefined, text.notice)}
      </>,
      actions: <>
        <Button variant="outline" disabled={disabled} onClick={() => respond('cancelInstall', state.ticket)}>{common.cancel}</Button>
        <Button variant="primary" disabled={disabled} onClick={() => respond('install', state.ticket)}>{text.confirm}</Button>
      </>,
    }
  }
  return {
    body: state && state.status !== 'ready' && <>
      {message('warning', state.status === 'scripts' ? text.scripts : common[state.status], 'alert')}
      {'detail' in state && state.detail && <pre className="uv-diagnostic" data-uv-diagnostic="">{state.detail}</pre>}
    </>,
    actions: !installed && <Button variant="primary" disabled={disabled} onClick={query}>{text.query}</Button>,
  }
}
