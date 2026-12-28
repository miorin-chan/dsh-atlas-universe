import type { metadata } from './discovery-data.js'

// Review each new member. A notice can also belong to a package outside the
// version catalog, without making it eligible for installation or updates.
type Member = keyof typeof metadata
type Other = 'atlas' | 'atlas-universe' | 'desktop-input' | 'file-based-context-continuation' | 'relative-turn-time'

// Use the existing eight translations where the summary already spells out the
// change. A separate note can explain a default, a trigger or how to undo it.
const review = {
  'acp-agents': 'note',
  'activity-hub': null,
  'agent-preset-switch': null,
  'aggressive-sidebar': 'note',
  'approval-inbox': 'note',
  'archived-session-viewer': null,
  'atlas': null,
  'atlas-dev': null,
  'atlas-profile': null,
  'atlas-universe': null,
  'auto-pin-session': 'summary',
  'background-jobs-sidebar': null,
  'behavior-tree': null,
  'byo-service-hosts': 'note',
  'claudelike-ui': null,
  'close-shortcuts': 'summary',
  'collapsed-sidebar-status': null,
  'compact-topbar': null,
  'composer-queue-indicator': null,
  'composer-scroll-contain': null,
  'desktop-input': 'note',
  'dictation-refine': 'note',
  'draft-glossary': null,
  'file-based-context-continuation': 'note',
  'first-message-motion': null,
  'hide-signed-in-card': 'summary',
  'iceberg': null,
  'ios-top-clearance': null,
  'local-instruct-models': null,
  'macos-window-projection': null,
  'mermaid-render': null,
  'message-translate': null,
  'mobile-composer-collapse': 'summary',
  'mobile-composer-focus': 'summary',
  'mobile-full-sidebar': null,
  'model-presets': null,
  'next-actions': 'note',
  'peak-clock': null,
  'plugin-entry': null,
  'plugin-panel-toggle': null,
  'plugin-search': null,
  'plugin-security-audit': null,
  'plugin-tab-order': null,
  'preview-file-navigation': null,
  'question-inbox': 'note',
  'quick-phrases': null,
  'quiet-context-menu': null,
  'qwen3-asr': null,
  'reduce-motion': null,
  'relative-turn-time': null,
  'repo-atelier': null,
  'resonance': null,
  'session-caesura': null,
  'session-distill': null,
  'session-draft': null,
  'session-last-interaction': 'summary',
  'session-list-toggle': 'note',
  'session-mention': null,
  'session-rewind': 'note',
  'session-sounds': 'summary',
  'session-title-history': null,
  'session-unread': 'note',
  'session-workspace-label': null,
  'sidebar-brand': null,
  'sidebar-shortcut-swap': 'note',
  'sideby-note': null,
  'subtle-sidebar': 'summary',
  'swipe-back': 'summary',
  'the-harness': 'note',
  'watched-sessions': null,
  'whale-post': null,
  'workspace-after-archive': 'summary',
  'workspace-default-preset': 'note',
  'workspace-switcher': null,
  'workspace-title-badge': null,
} as const satisfies Record<Member, 'summary' | 'note' | null> & Record<Other, 'note' | null>

type WithSource<S> = { [K in keyof typeof review]: typeof review[K] extends S ? K : never }[keyof typeof review]
export type NoteId = WithSource<'note'>
export type WorkflowId = NoteId | WithSource<'summary'>

export function workflowId(name: string): WorkflowId | undefined {
  const prefix = '@miorin/dsh-'
  if (!name.startsWith(prefix)) return
  const id = name.slice(prefix.length) as keyof typeof review
  if (Object.hasOwn(review, id) && review[id]) return id as WorkflowId
}

export function usesSummary(id: WorkflowId): id is WithSource<'summary'> {
  return review[id] === 'summary'
}
