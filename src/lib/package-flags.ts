import { experimentalIds, workflowIds } from './flag-ids.js'

export type WorkflowId = typeof workflowIds[number]

// Details and Profile can ask before the page or its translations have loaded.
const packageName = (id: string) => `@miorin/dsh-${id}`
const workflows = new Map<string, WorkflowId>(workflowIds.map(id => [packageName(id), id]))
const experimental = new Set<string>(experimentalIds.map(packageName))

export function workflowId(name: string): WorkflowId | undefined {
  return workflows.get(name)
}

export function isExperimental(name: string): boolean {
  return experimental.has(name)
}
