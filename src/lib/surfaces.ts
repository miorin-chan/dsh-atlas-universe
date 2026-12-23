/** DSH map surfaces and starter routes for Atlas Universe (aligned with Atlas Profile). */

import { locales, type Language } from './discovery-data.js'

const SURFACES = [
  'sidebar-list', 'sidebar-bottom', 'titlebar', 'chat', 'composer', 'menu', 'right', 'pages', 'mobile', 'none',
] as const
export type SurfaceId = typeof SURFACES[number]
export const NON_CANVAS_SURFACES: readonly SurfaceId[] = ['pages', 'mobile', 'none']

type Labels = Record<Language, string>

export const SURFACE_LABELS: Readonly<Record<SurfaceId, Labels>> = {
  'sidebar-list': {
    en: 'Sidebar list', zh: '侧栏列表', ja: 'サイドバー一覧', de: 'Seitenleiste',
    es: 'Lista lateral', fr: 'Liste latérale', pt: 'Lista lateral', ru: 'Список панели',
  },
  'sidebar-bottom': {
    en: 'Sidebar bottom', zh: '侧栏底部', ja: 'サイドバー下部', de: 'Seitenleiste unten',
    es: 'Pie lateral', fr: 'Bas du volet', pt: 'Rodapé lateral', ru: 'Низ панели',
  },
  titlebar: {
    en: 'Title bar', zh: '标题栏', ja: 'タイトルバー', de: 'Titelleiste',
    es: 'Barra de título', fr: 'Barre de titre', pt: 'Barra de título', ru: 'Заголовок',
  },
  chat: {
    en: 'Conversation', zh: '对话', ja: '会話', de: 'Unterhaltung',
    es: 'Conversación', fr: 'Conversation', pt: 'Conversa', ru: 'Диалог',
  },
  composer: {
    en: 'Message box', zh: '输入框', ja: '入力欄', de: 'Eingabefeld',
    es: 'Campo de mensaje', fr: 'Zone de saisie', pt: 'Campo de mensagem', ru: 'Поле ввода',
  },
  menu: {
    en: 'Session menu', zh: '会话菜单', ja: 'セッションメニュー', de: 'Sitzungsmenü',
    es: 'Menú de sesión', fr: 'Menu de session', pt: 'Menu da sessão', ru: 'Меню сеанса',
  },
  right: {
    en: 'Right panel', zh: '右栏', ja: '右パネル', de: 'Rechtes Panel',
    es: 'Panel derecho', fr: 'Panneau droit', pt: 'Painel direito', ru: 'Правая панель',
  },
  pages: {
    en: 'Settings & Plugins', zh: '设置与插件页', ja: '設定・プラグイン', de: 'Einstellungen & Plugins',
    es: 'Ajustes y complementos', fr: 'Paramètres et plugins', pt: 'Configurações e plug-ins', ru: 'Настройки и плагины',
  },
  mobile: {
    en: 'Phone', zh: '手机', ja: 'スマートフォン', de: 'Smartphone',
    es: 'Móvil', fr: 'Téléphone', pt: 'Celular', ru: 'Телефон',
  },
  none: {
    en: 'No fixed spot', zh: '不占位置', ja: '特定位置なし', de: 'Ohne festen Platz',
    es: 'Sin ubicación fija', fr: 'Sans emplacement fixe', pt: 'Sem local fixo', ru: 'Без места на экране',
  },
}

const langOf = (locale: string): Language => {
  const base = locale.toLowerCase().split(/[-_]/, 1)[0]
  return locales.find(code => code === base) ?? 'en'
}

export function surfaceLabels(locale: string): Record<SurfaceId, string> {
  const lang = langOf(locale)
  return Object.fromEntries(SURFACES.map(id => [id, SURFACE_LABELS[id][lang]])) as Record<SurfaceId, string>
}

const BY_ID: Readonly<Record<string, readonly SurfaceId[]>> = {
  'session-title-history': ['menu'],
  'session-draft': ['sidebar-list'],
  'session-unread': ['sidebar-list'],
  'session-list-toggle': ['sidebar-list'],
  'auto-pin-session': ['sidebar-list'],
  'watched-sessions': ['sidebar-list'],
  'archived-session-viewer': ['menu', 'sidebar-list'],
  'session-caesura': ['chat'],
  'session-distill': ['chat'],
  'session-rewind': ['chat', 'composer'],
  'session-workspace-label': ['sidebar-list'],
  'quick-phrases': ['composer'],
  'session-mention': ['chat', 'composer'],
  'draft-glossary': ['composer'],
  'composer-queue-indicator': ['composer'],
  'composer-scroll-contain': ['composer'],
  'qwen3-asr': ['composer'],
  'dictation-refine': ['composer'],
  'local-instruct-models': ['pages', 'composer'],
  'message-translate': ['chat'],
  'next-actions': ['chat', 'composer'],
  'preview-file-navigation': ['sidebar-list', 'right'],
  'workspace-switcher': ['titlebar', 'sidebar-list'],
  'workspace-title-badge': ['titlebar'],
  'workspace-after-archive': ['none'],
  'sideby-note': ['right', 'titlebar'],
  resonance: ['right'],
  'mermaid-render': ['chat', 'right'],
  iceberg: ['right'],
  'repo-atelier': ['right'],
  'macos-window-projection': ['right'],
  'activity-hub': ['sidebar-bottom'],
  'approval-inbox': ['sidebar-bottom'],
  'question-inbox': ['sidebar-bottom', 'composer'],
  'background-jobs-sidebar': ['sidebar-bottom'],
  'collapsed-sidebar-status': ['titlebar'],
  'session-sounds': ['none'],
  'whale-post': ['sidebar-bottom', 'chat'],
  'peak-clock': ['sidebar-bottom'],
  'aggressive-sidebar': ['right'],
  'subtle-sidebar': ['sidebar-list'],
  'sidebar-brand': ['sidebar-list'],
  'hide-signed-in-card': ['sidebar-bottom', 'pages'],
  'claudelike-ui': ['none'],
  'first-message-motion': ['none'],
  'reduce-motion': ['none'],
  'close-shortcuts': ['none'],
  'sidebar-shortcut-swap': ['pages', 'none'],
  'quiet-context-menu': ['none'],
  'swipe-back': ['mobile'],
  'mobile-composer-collapse': ['composer'],
  'mobile-composer-focus': ['composer'],
  'mobile-full-sidebar': ['mobile'],
  'ios-top-clearance': ['mobile'],
  'model-presets': ['composer'],
  'agent-preset-switch': ['titlebar', 'composer'],
  'workspace-default-preset': ['pages', 'titlebar'],
  'acp-agents': ['composer', 'chat'],
  'byo-service-hosts': ['chat', 'pages'],
  'behavior-tree': ['none'],
  'the-harness': ['right', 'chat'],
  'atlas-profile': ['pages'],
  'plugin-search': ['pages'],
  'plugin-entry': ['pages'],
  'plugin-panel-toggle': ['none'],
  'plugin-tab-order': ['pages'],
  'plugin-security-audit': ['pages'],
  'atlas-dev': ['pages'],
}

export const surfacesOf = (id: string): readonly SurfaceId[] => BY_ID[id] ?? ['none']

export interface StarterRoute {
  presetId: string
  title: string
  description: string
  members: readonly string[]
  surfaces: readonly SurfaceId[]
}

const ROUTES: readonly {
  presetId: string
  title: Labels
  description: Labels
  members: readonly string[]
  surfaces: readonly SurfaceId[]
}[] = [
  {
    presetId: 'focus',
    title: {
      en: 'Find sessions quickly', zh: '快速找回会话', ja: 'セッションをすばやく見つける', de: 'Sitzungen schnell wiederfinden',
      es: 'Encontrar sesiones rápidamente', fr: 'Retrouver rapidement une session', pt: 'Encontrar sessões rapidamente', ru: 'Быстро находить сеансы',
    },
    description: {
      en: 'Search sessions by past titles and check session counts when the sidebar is collapsed.',
      zh: '用旧标题搜会话，收起侧栏也能看到各状态的会话数。',
      ja: '過去のタイトルからセッションを探し、折りたたみ時も件数を確認できます。',
      de: 'Sitzungen über frühere Titel finden und Statuszahlen bei eingeklappter Leiste sehen.',
      es: 'Busque sesiones por títulos anteriores y vea los recuentos con la barra plegada.',
      fr: 'Retrouvez vos sessions par anciens titres et suivez les compteurs volet replié.',
      pt: 'Encontre sessões por títulos antigos e veja as contagens com a barra recolhida.',
      ru: 'Ищите сеансы по прежним заголовкам и смотрите счётчики при свёрнутой панели.',
    },
    members: ['@miorin/dsh-workspace-switcher', '@miorin/dsh-session-title-history', '@miorin/dsh-collapsed-sidebar-status'],
    surfaces: ['menu', 'titlebar'],
  },
  {
    presetId: 'sidebar-inbox',
    title: {
      en: 'Handle pending tasks in the sidebar', zh: '在侧栏集中处理待办', ja: 'サイドバーで未処理のタスクに対応', de: 'Offene Aufgaben in der Seitenleiste',
      es: 'Gestionar pendientes en la barra lateral', fr: 'Traiter les tâches dans le volet gauche', pt: 'Resolver pendências na barra lateral', ru: 'Все текущие задачи на боковой панели',
    },
    description: {
      en: 'Gather pending approvals, questions and background jobs in one list at the bottom of the sidebar.',
      zh: '待审批、待答复和后台任务汇总到侧栏底部的一栏，原地处理。',
      ja: '承認待ち・回答待ち・バックグラウンドタスクをサイドバー下部に集約します。',
      de: 'Freigaben, Rückfragen und Hintergrundaufgaben gesammelt unten in der Seitenleiste.',
      es: 'Reúna aprobaciones, preguntas pendientes y tareas en segundo plano al pie lateral.',
      fr: 'Regroupez approbations, questions et tâches en arrière-plan en bas du volet.',
      pt: 'Reúna aprovações, perguntas e tarefas em segundo plano na base da barra lateral.',
      ru: 'Соберите одобрения, вопросы и фоновые задачи в одном списке внизу боковой панели.',
    },
    members: ['@miorin/dsh-activity-hub', '@miorin/dsh-approval-inbox', '@miorin/dsh-question-inbox', '@miorin/dsh-background-jobs-sidebar'],
    surfaces: ['sidebar-bottom'],
  },
  {
    presetId: 'projects',
    title: {
      en: 'Switch between projects', zh: '在多个项目间切换', ja: '複数のプロジェクトを行き来する', de: 'Zwischen Projekten wechseln',
      es: 'Cambiar de proyecto', fr: 'Passer d’un projet à l’autre', pt: 'Alternar entre projetos', ru: 'Переключаться между проектами',
    },
    description: {
      en: 'Show workspaces beside titles and in the list, and switch session list modes anytime.',
      zh: '在标题和列表中辨认工作区，按需切换列表视图。',
      ja: 'タイトルや一覧でワークスペースを見分け、表示モードを切り替えられます。',
      de: 'Arbeitsbereiche an Titel und Liste erkennen und Listenansichten jederzeit wechseln.',
      es: 'Distinga cada espacio de trabajo en el título y la lista, y cambie de vista.',
      fr: 'Repérez chaque espace de travail dans le titre et la liste et changez de vue.',
      pt: 'Identifique o espaço de trabalho no título e na lista e alterne as visualizações.',
      ru: 'Узнавайте рабочую область в заголовке и списке и меняйте вид списка сеансов.',
    },
    members: ['@miorin/dsh-workspace-title-badge', '@miorin/dsh-session-workspace-label', '@miorin/dsh-session-list-toggle'],
    surfaces: ['titlebar', 'sidebar-list'],
  },
]

export function starterRoutes(locale: string): readonly StarterRoute[] {
  const lang = langOf(locale)
  return ROUTES.map(r => ({
    presetId: r.presetId, title: r.title[lang], description: r.description[lang],
    members: r.members, surfaces: r.surfaces,
  }))
}
