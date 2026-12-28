import { Button, IconPluginPinwheelOutlineRegular, Tag, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import { isExperimental, platformsOf, workflowId, type WorkflowId } from '../lib/package-flags.js'
import { langOf } from '../lib/surfaces.js'
import { experimentalLabel, platformLabel, platformNote, workflowNotice } from '../lib/workflow-notes.js'
import { PlatformIcon } from '@miorin/dsh-client-micro-ui/platform-icon'

const experimentalTag = (name: string, locale: string) => isExperimental(name) && <Tag tone="neutral">
  <span style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{experimentalLabel[langOf(locale)]}</span>
</Tag>

/** Static marks belong with the title, inside the row's open button. Platforms are icons there to save room. */
export function packageTag(name: string, locale: string) {
  const platforms = platformsOf(name)
  if (!platforms.length && !isExperimental(name)) return null
  const note = platformNote(platforms, locale)
  return <>
    {platforms.length > 0 && <Tooltip label={note} side="top" portal delayMs={200}>
      {/* Above the click area that covers the whole row. Clicks still reach the open button around it. */}
      <span role="img" aria-label={note} data-platforms={platforms.join(' ')}
        style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: 4, flex: 'none', color: 'var(--dsw-alias-label-secondary)' }}>
        {platforms.map(id => <PlatformIcon key={id} platform={id} size={14} />)}
      </span>
    </Tooltip>}
    {experimentalTag(name, locale)}
  </>
}

/** Details and the install preview have room to name what the icons of a row stand for. */
export function PackageTags({ name, locale }: { name: string; locale: string }) {
  return <>
    {platformsOf(name).map(id => <Tag key={id} tone="neutral">
      <PlatformIcon platform={id} size={13} />
      <span style={{ marginInlineStart: 4 }}>{platformLabel[id][langOf(locale)]}</span>
    </Tag>)}
    {experimentalTag(name, locale)}
  </>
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

/** Native details and Profile have one place for every badge. A `title` marks the row of a list, where the badges stay small. */
export function PackageBadges({ name, title, locale }: { name: string; title?: string; locale: string }) {
  return <>{title ? packageTag(name, locale) : <PackageTags name={name} locale={locale} />}{workflowBadge(name, title, locale)}</>
}
