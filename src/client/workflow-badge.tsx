import { Button, IconPluginPinwheelOutlineRegular, Tag, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import { isExperimental, workflowId, type WorkflowId } from '../lib/package-flags.js'
import { langOf } from '../lib/surfaces.js'
import { experimentalLabel, workflowNotice } from '../lib/workflow-notes.js'

/** Static tags belong with the title, inside the row's open button. */
export function packageTag(name: string, locale: string) {
  if (!isExperimental(name)) return null
  return <Tag tone="neutral">
    <span style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{experimentalLabel[langOf(locale)]}</span>
  </Tag>
}

/** Pair the row glyph with its meaning in both details and the install preview. */
export function WorkflowTag({ label }: { label: string }) {
  return <Tag tone="info">
    <IconPluginPinwheelOutlineRegular size={13} aria-hidden="true" />
    <span style={{ marginInlineStart: 4, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{label}</span>
  </Tag>
}

/** Keep the button independent of the row action and usable outside the Universe stylesheet. */
function WorkflowBadge({ id, title, locale }: { id: WorkflowId; title?: string; locale: string }) {
  const { label, text } = workflowNotice(id, locale)
  return <Tooltip label={`${label} · ${text}`} side="top" portal openOnClick maxWidth={320} delayMs={200}>
    <Button size="sm" variant="ghost" data-workflow={id} aria-label={title ? `${label} · ${title}` : label}
      style={{ position: 'relative', zIndex: 1, flex: 'none', padding: 0, width: title ? 28 : undefined,
        maxWidth: '100%', minHeight: 28, height: 'auto', color: 'var(--dsw-alias-state-business-primary)' }}>
      {title ? <IconPluginPinwheelOutlineRegular size={16} aria-hidden="true" /> : <WorkflowTag label={label} />}
    </Button>
  </Tooltip>
}

export function workflowBadge(name: string, title: string | undefined, locale: string) {
  const id = workflowId(name)
  return id ? <WorkflowBadge id={id} title={title} locale={locale} /> : null
}

/** Native details and Profile have one place for both kinds of badge. */
export function PackageBadges({ name, title, locale }: { name: string; title?: string; locale: string }) {
  return <>{packageTag(name, locale)}{workflowBadge(name, title, locale)}</>
}
