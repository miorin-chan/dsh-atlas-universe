import { workflowIds } from './workflow-ids.js'

export type WorkflowId = typeof workflowIds[number]

// Details and Profile can ask before the page or its translations have loaded.
const packages = new Map<string, WorkflowId>(workflowIds.map(id => [`@miorin/dsh-${id}`, id]))

export function workflowId(name: string): WorkflowId | undefined {
  return packages.get(name)
}
