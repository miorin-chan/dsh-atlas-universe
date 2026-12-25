/** DSH map surfaces and starter routes for Atlas Universe (aligned with Atlas Profile). */

import { locales, prefix, routes, type Language } from './discovery-data.js'

const SURFACES = [
  'sidebar-list', 'sidebar-bottom', 'titlebar', 'chat', 'composer', 'menu', 'right', 'pages', 'mobile', 'none',
] as const
export type SurfaceId = typeof SURFACES[number]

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
  'session-last-interaction': ['sidebar-list'],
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
  'workspace-switcher': ['none'],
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

/** Presets of Profile that greet a first visit. The map shows every place where their plugins appear. */
export function starterRoutes(locale: string): readonly StarterRoute[] {
  const lang = langOf(locale)
  return routes.map(({ presetId, members, text: { [lang]: [title, description] } }) => ({
    presetId, title, description, members,
    surfaces: [...new Set(members.flatMap(name => surfacesOf(name.slice(prefix.length))))].filter(id => id !== 'none'),
  }))
}
