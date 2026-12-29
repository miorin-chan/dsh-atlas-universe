import { metadata, prefix, type Language } from './discovery-data.js'
import { isExperimental, platformsOf } from './package-flags.js'
import { langOf, SURFACE_LABELS, surfacesOf, type SurfaceId } from './surfaces.js'
import { experimentalLabel, platformLabel } from './workflow-notes.js'

export interface DiscoveryEntry {
  name: string
  title: string
  description: string
  category: string
  surfaces: readonly SurfaceId[]
  keywords: readonly string[]
  tagLabels?: readonly string[]
  suggestion?: string
}

type Id = keyof typeof metadata
type Labels = Record<Language, string>

const categories: readonly { title: Labels, ids: readonly Id[] }[] = [
  {
    title: {
      en: 'Sessions', zh: '会话整理', ja: 'セッションの整理', de: 'Sitzungen',
      es: 'Sesiones', fr: 'Sessions', pt: 'Sessões', ru: 'Сеансы',
    },
    ids: [
      'session-title-history', 'session-draft', 'session-unread', 'session-last-interaction', 'session-list-toggle',
      'auto-pin-session', 'watched-sessions', 'archived-session-viewer', 'session-caesura',
      'session-distill', 'session-rewind', 'session-workspace-label', 'file-based-context-continuation',
      'relative-turn-time',
    ],
  },
  {
    title: {
      en: 'Writing', zh: '输入与写作', ja: '入力と執筆', de: 'Eingabe und Schreiben',
      es: 'Escritura', fr: 'Saisie et rédaction', pt: 'Escrita', ru: 'Ввод и письмо',
    },
    ids: [
      'quick-phrases', 'session-mention', 'composer-queue-indicator', 'composer-scroll-contain',
      'message-translate', 'next-actions',
    ],
  },
  {
    title: {
      en: 'Voice and text processing', zh: '语音与文字处理', ja: '音声とテキスト処理', de: 'Sprache und Textverarbeitung',
      es: 'Voz y procesamiento de texto', fr: 'Voix et traitement du texte', pt: 'Voz e processamento de texto',
      ru: 'Голос и обработка текста',
    },
    ids: [
      'qwen3-asr', 'dictation-refine', 'draft-glossary', 'desktop-input',
    ],
  },
  {
    title: {
      en: 'Workspaces and files', zh: '工作区与文件', ja: 'ワークスペースとファイル', de: 'Arbeitsbereiche und Dateien',
      es: 'Espacios de trabajo y archivos', fr: 'Espaces de travail et fichiers',
      pt: 'Espaços de trabalho e arquivos', ru: 'Рабочие области и файлы',
    },
    ids: [
      'preview-file-navigation', 'workspace-switcher', 'workspace-title-badge', 'workspace-after-archive', 'workspace-commands',
      'sideby-note', 'resonance', 'mermaid-render', 'iceberg', 'repo-atelier', 'macos-window-projection',
    ],
  },
  {
    title: {
      en: 'Activity and alerts', zh: '动态与提醒', ja: 'アクティビティと通知', de: 'Aktivität und Hinweise',
      es: 'Actividad y avisos', fr: 'Activité et alertes', pt: 'Atividade e alertas', ru: 'Активность и уведомления',
    },
    ids: [
      'activity-hub', 'collapsed-sidebar-status',
      'session-sounds', 'whale-post', 'peak-clock',
    ],
  },
  {
    title: {
      en: 'Layout and appearance', zh: '布局与外观', ja: 'レイアウトと外観', de: 'Layout und Darstellung',
      es: 'Diseño y aspecto', fr: 'Disposition et apparence', pt: 'Layout e aparência', ru: 'Интерфейс и оформление',
    },
    ids: [
      'aggressive-sidebar', 'compact-topbar', 'subtle-sidebar', 'sidebar-brand', 'hide-signed-in-card', 'claudelike-ui',
      'first-message-motion', 'reduce-motion', 'session-fade',
    ],
  },
  {
    title: {
      en: 'Shortcuts and touch', zh: '快捷键与触控', ja: 'ショートカットとタッチ操作', de: 'Tastenkürzel und Gesten',
      es: 'Atajos y gestos', fr: 'Raccourcis et gestes', pt: 'Atalhos e gestos', ru: 'Сочетания клавиш и жесты',
    },
    ids: [
      'close-shortcuts', 'sidebar-shortcut-swap', 'quiet-context-menu', 'mobile-swipe-back', 'mobile-composer-collapse',
      'mobile-composer-focus', 'mobile-full-sidebar', 'ios-top-clearance',
    ],
  },
  {
    title: {
      en: 'Models and agents', zh: '模型与智能体', ja: 'モデルとエージェント', de: 'Modelle und Agenten',
      es: 'Modelos y agentes', fr: 'Modèles et agents', pt: 'Modelos e agentes', ru: 'Модели и агенты',
    },
    ids: [
      'model-presets', 'agent-preset-switch', 'workspace-default-preset', 'acp-agents', 'byo-service-hosts',
    ],
  },
  {
    title: {
      en: 'Plugin management', zh: '插件管理', ja: 'プラグイン管理', de: 'Plugin-Verwaltung',
      es: 'Gestión de plugins', fr: 'Gestion des extensions', pt: 'Gestão de plugins', ru: 'Управление плагинами',
    },
    ids: [
      'atlas-profile', 'plugin-search', 'plugin-entry', 'plugin-panel-toggle', 'plugin-tab-order',
      'plugin-security-audit',
    ],
  },
]

// Only opt in everyday actions that can be described without an installation or service caveat.
const suggestions: Partial<Record<Id, Labels>> = {
  'session-title-history': {
    en: 'Restore a previous session title', zh: '一键恢复会话的旧标题', ja: 'セッションの以前のタイトルに戻す',
    de: 'Einen früheren Sitzungstitel wiederherstellen', es: 'Recupera un título anterior de la sesión',
    fr: 'Rétablir un ancien titre de session', pt: 'Restaurar um título anterior da sessão', ru: 'Вернуть прежнее название сеанса',
  },
  'session-draft': {
    en: 'Spot unsent drafts in the session list', zh: '在会话列表里一眼看到未发送的草稿', ja: '一覧で未送信の下書きを見つける',
    de: 'Ungesendete Entwürfe in der Sitzungsliste erkennen', es: 'Detecta borradores sin enviar en la lista de sesiones',
    fr: 'Repérer les brouillons dans la liste des sessions', pt: 'Ver rascunhos não enviados na lista de sessões',
    ru: 'Заметить неотправленные черновики в списке сеансов',
  },
  'session-unread': {
    en: 'Keep unread markers after a restart', zh: '重启后保留会话未读标记', ja: '再起動後も未読マークを残す',
    de: 'Ungelesen-Markierungen nach dem Neustart behalten', es: 'Conserva las marcas de no leído al reiniciar',
    fr: 'Conserver les marques de non-lecture au redémarrage', pt: 'Manter as marcas de não lido após reiniciar',
    ru: 'Сохранить отметки о непрочитанном после перезапуска',
  },
  'session-list-toggle': {
    en: 'Show only sessions that need attention', zh: '只看需要关注的会话', ja: '確認が必要なセッションだけを表示する',
    de: 'Nur Sitzungen mit Handlungsbedarf anzeigen', es: 'Muestra solo las sesiones que requieren atención',
    fr: 'Afficher uniquement les sessions à surveiller', pt: 'Mostrar só as sessões que precisam de atenção',
    ru: 'Показать только сеансы, требующие внимания',
  },
  'archived-session-viewer': {
    en: 'Read a session without taking it out of the archive', zh: '直接阅读已归档的会话', ja: 'アーカイブしたままセッションを読む',
    de: 'Sitzungen direkt im Archiv lesen', es: 'Lee una sesión sin sacarla del archivo',
    fr: 'Lire une session sans la désarchiver', pt: 'Ler uma sessão sem desarquivá-la', ru: 'Прочитать сеанс прямо в архиве',
  },
  'quick-phrases': {
    en: 'Insert a favorite phrase in one click', zh: '一键插入常用语', ja: 'よく使うフレーズをワンクリックで挿入する',
    de: 'Häufige Formulierungen per Klick einfügen', es: 'Inserta una frase habitual con un clic',
    fr: 'Insérer une phrase fréquente en un clic', pt: 'Inserir uma frase frequente com um clique',
    ru: 'Вставить частую фразу одним нажатием',
  },
  'composer-scroll-contain': {
    en: 'Scroll a long draft without moving the chat', zh: '滚动长草稿时让对话停在原处', ja: '会話を動かさずに長い下書きをスクロールする',
    de: 'Durch lange Entwürfe scrollen, ohne den Chat zu bewegen', es: 'Desplázate por un borrador largo sin mover el chat',
    fr: 'Faire défiler un long brouillon sans déplacer la discussion', pt: 'Rolar um rascunho longo sem mover a conversa',
    ru: 'Прокрутить длинный черновик, не сдвигая чат',
  },
  'preview-file-navigation': {
    en: 'Open files from the workspace in the sidebar', zh: '从侧栏的工作区打开文件预览', ja: 'サイドバーから作業中のファイルを開く',
    de: 'Dateien im Arbeitsbereich über die Seitenleiste öffnen', es: 'Abre archivos del espacio de trabajo desde la barra lateral',
    fr: 'Ouvrir un fichier de l’espace de travail depuis la barre latérale', pt: 'Abrir arquivos do espaço de trabalho pela barra lateral',
    ru: 'Открыть файлы рабочей области из боковой панели',
  },
  'workspace-title-badge': {
    en: 'Show the workspace next to the session title', zh: '在会话标题旁显示工作区', ja: 'セッション名の横にワークスペースを表示する',
    de: 'Arbeitsbereich neben dem Sitzungstitel anzeigen', es: 'Muestra el espacio de trabajo junto al título de la sesión',
    fr: 'Afficher l’espace de travail à côté du titre de session', pt: 'Mostrar o espaço de trabalho ao lado do título da sessão',
    ru: 'Показать рабочую область рядом с названием сеанса',
  },
  'sideby-note': {
    en: 'Take notes while the agent works', zh: '趁智能体工作时随手记笔记', ja: 'エージェントの作業中にメモを取る',
    de: 'Während der Agent arbeitet, Notizen machen', es: 'Toma notas mientras trabaja el agente',
    fr: 'Prendre des notes pendant que l’agent travaille', pt: 'Fazer anotações enquanto o agente trabalha',
    ru: 'Делать заметки, пока агент работает',
  },
  'collapsed-sidebar-status': {
    en: 'Check session activity with the sidebar closed', zh: '收起侧栏也能查看会话动态', ja: 'サイドバーを閉じたままセッションの状態を確認する',
    de: 'Sitzungsstatus bei geschlossener Seitenleiste sehen', es: 'Consulta la actividad con la barra lateral cerrada',
    fr: 'Suivre les sessions même avec la barre latérale fermée', pt: 'Ver a atividade das sessões com a barra lateral fechada',
    ru: 'Проверить состояние сеансов при скрытой боковой панели',
  },
  'reduce-motion': {
    en: 'Keep progress visible without looping animations', zh: '停掉循环动画，保留进度提示', ja: '進捗表示を残して繰り返しアニメーションを止める',
    de: 'Fortschritt ohne Endlosanimationen anzeigen', es: 'Sigue el progreso sin animaciones en bucle',
    fr: 'Suivre la progression sans animations en boucle', pt: 'Ver o progresso sem animações repetitivas',
    ru: 'Следить за ходом работы без повторяющейся анимации',
  },
  'model-presets': {
    en: 'Switch model and reasoning level together', zh: '一起切换模型和推理等级', ja: 'モデルと推論レベルをまとめて切り替える',
    de: 'Modell und Denkstufe zusammen wechseln', es: 'Cambia a la vez el modelo y el nivel de razonamiento',
    fr: 'Changer à la fois de modèle et de niveau de raisonnement', pt: 'Trocar o modelo e o nível de raciocínio juntos',
    ru: 'Сменить модель и уровень рассуждений одновременно',
  },
}

const aliases: Partial<Record<Id, readonly string[]>> = {
  'session-title-history': ['旧标题', '历史标题', '找回标题', 'old title', 'previous title', '旧タイトル'],
  'session-draft': ['草稿', '未发送', '没发完', 'unsent draft'],
  'preview-file-navigation': ['打开文件', '文件浏览器', '查找文件', 'open file', 'file explorer', 'ファイルを開く'],
  'workspace-commands': [
    '项目脚本', '运行命令', '执行任务', '构建', '测试', 'project scripts', 'task runner', 'build', 'test',
    'タスク実行', 'Projektskripte', 'ejecutar tareas', 'exécuter des tâches', 'executar tarefas', 'запуск задач',
    'npm', 'pnpm', 'Cargo', 'Makefile', 'Just', 'Taskfile',
  ],
  'aggressive-sidebar': ['打开文件时保留左栏', '保留左侧栏', 'keep sidebar visible'],
  'compact-topbar': ['紧凑顶栏', '单行顶栏', '标题栏托盘', 'single-row header', 'header tray'],
  'quick-phrases': ['快捷短语', '常用语', 'snippets'],
  'qwen3-asr': ['语音输入', '语音转文字', 'speech to text'],
  'desktop-input': ['桌面输入法', '语音输入法', '悬浮输入框', '全局输入', 'floating editor', 'desktop dictation'],
  'sideby-note': ['便签', '笔记', 'sticky notes'],
  'session-unread': ['未读消息', 'unread messages'],
  'session-last-interaction': ['交互时间', '回复时间', '最后回复', 'last reply', 'recency'],
  'reduce-motion': ['减少动画', '关闭动画', 'disable animations'],
  'plugin-search': ['搜索插件', '查找插件', 'find plugins'],
  'file-based-context-continuation': ['tasks', '上下文接续', '任务记录', 'context continuation'],
  'relative-turn-time': ['相对时间', '多久以前', 'relative time'],
  'session-fade': ['切换淡入', '切会话闪烁', 'fade'],
}

const experimentalLabels = [...new Set(Object.values(experimentalLabel))]
const items = categories.flatMap(({ title, ids }) => ids.map(id => {
  const labels = suggestions[id], surfaces = surfacesOf(id)
  const keywords = Array.from(new Set([
    ...(aliases[id] ?? []), ...Object.values(metadata[id]).flat(), ...Object.values(labels ?? {}), ...Object.values(title),
    ...surfaces.flatMap(s => Object.values(SURFACE_LABELS[s])),
    // Rows show platforms as icons, so a match by name still needs its reason in words. Tag labels would drop it.
    ...platformsOf(prefix + id).flatMap(platform => Object.values(platformLabel[platform])),
  ]))
  return { id, category: title, surfaces, keywords, labels }
}))

export function discover(locale: string): readonly DiscoveryEntry[] {
  const language = langOf(locale)
  return items.map(({ id, category, surfaces, keywords, labels }) => {
    const [title, description] = metadata[id][language]
    return {
      name: prefix + id, title, description, category: category[language], surfaces, keywords,
      ...(isExperimental(prefix + id) && { tagLabels: experimentalLabels }),
      ...(labels && { suggestion: labels[language] }),
    }
  })
}

const normalize = (text: string) => text.normalize('NFKC').toLowerCase()

export function matches(entry: DiscoveryEntry, query: string): boolean {
  const search = normalize(query).trim()
  if (!search) return true
  const text = normalize([
    entry.name, entry.title, entry.description, entry.category, entry.suggestion, ...entry.keywords,
    ...(entry.tagLabels ?? []),
  ].join('\n'))
  return search.split(/\s+/).every(term => text.includes(term))
}
