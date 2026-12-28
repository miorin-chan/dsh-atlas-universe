/**
 * What runs when Universe is first shown: the page, its dictionaries, and the offline catalog,
 * which also holds the suggestions that Profile asks for. The build writes this module, and what
 * only it needs, to `client.panel.js`.
 */

export { discover } from '../lib/discovery.js'
export { Browser } from './browser.js'
export { WorkflowBadge } from './workflow-badge.js'
export { LABELS } from './labels.js'
