import { Button, IconWarningOutlineRegular, Tag, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import { workflowId, type WorkflowId } from '../lib/workflow.js'
import { workflowNotice } from '../lib/workflow-notes.js'

/** Keep the button independent of the row action and usable outside the Universe stylesheet. */
export function WorkflowBadge({ id, title, locale }: { id: WorkflowId; title?: string; locale: string }) {
  const { label, text } = workflowNotice(id, locale)
  return <Tooltip label={`${label} · ${text}`} side="top" portal openOnClick maxWidth={320} delayMs={200}>
    <Button size="sm" variant="ghost" data-workflow={id} aria-label={title ? `${label} · ${title}` : label}
      style={{ position: 'relative', zIndex: 1, flex: 'none', padding: 0, width: title ? 28 : undefined,
        color: 'var(--dsw-alias-state-warn-primary)' }}>
      {title ? <IconWarningOutlineRegular size={16} aria-hidden="true" />
        : <Tag tone="warning">{label}</Tag>}
    </Button>
  </Tooltip>
}

export function workflowBadge(name: string, title: string, locale: string) {
  const id = workflowId(name)
  return id ? <WorkflowBadge id={id} title={title} locale={locale} /> : null
}
