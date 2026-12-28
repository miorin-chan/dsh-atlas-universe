import { experimentalIds, platformIds, workflowIds } from './flag-ids.js'
import type { Platform } from './platform.js'

export type WorkflowId = typeof workflowIds[number]

// Details and Profile can ask before the page or its translations have loaded.
const packageName = (id: string) => `@miorin/dsh-${id}`
const workflows = new Map<string, WorkflowId>(workflowIds.map(id => [packageName(id), id]))
const experimental = new Set<string>(experimentalIds.map(packageName))
const platforms = new Map<string, readonly Platform[]>(Object.entries(platformIds).map(([id, list]) => [packageName(id), list]))

export function workflowId(name: string): WorkflowId | undefined {
  return workflows.get(name)
}

export function isExperimental(name: string): boolean {
  return experimental.has(name)
}

/** The devices or operating systems a plugin is made for. Empty when it suits them all. */
export function platformsOf(name: string): readonly Platform[] {
  return platforms.get(name) ?? []
}

/** Whether a plugin has an effect on phones only. */
export function isForPhones(name: string): boolean {
  const list = platformsOf(name)
  return list.length > 0 && list.every(platform => platform === 'mobile')
}

export function isFlagged(name: string): boolean {
  return workflows.has(name) || experimental.has(name) || platforms.has(name)
}
