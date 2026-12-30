import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-connection'
import type {} from '@deepseek-ai/dsh-plugin-manager'
import type {} from '@deepseek-ai/dsh-storage-domain'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { jsonResponse, readJsonObjectBody, registerFetchRoute } from '@miorin/dsh-http-bridge/host'
import { z } from 'zod'
import { members } from '../lib/catalog.js'
import { DshDriver } from '../lib/driver.js'
import { Maintenance, type Records } from '../lib/maintenance.js'
import { ROUTE, type Action } from '../lib/protocol.js'
import { resolveRelease } from '../lib/registry.js'

declare module '@deepseek-ai/cordis' {
  interface Context {
    profileContext: { readonly dir: string, readonly installAnchor?: string }
  }
}

const name = z.string().check(z.refine(value => members.has(value)))
const text = z.string().check(z.minLength(1), z.maxLength(1024))
const actionSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.enum(['snapshot', 'stop', 'dismiss']) }),
  z.strictObject({ action: z.literal('check'), name: z.optional(name) }),
  z.strictObject({ action: z.literal('previewInstall'), name }),
  z.strictObject({ action: z.literal('previewBulk'), kind: z.enum(['install', 'remove']) }),
  z.strictObject({ action: z.literal('applyBulk'), ticket: z.uuid(), includeManagement: z.boolean() }),
  z.strictObject({ action: z.literal('dismissBulk'), id: z.uuid() }),
  z.strictObject({ action: z.enum(['install', 'cancelInstall']), ticket: z.uuid() }),
  z.strictObject({
    action: z.literal('apply'), tickets: z.array(z.uuid()).check(z.minLength(1), z.maxLength(members.size)),
    confirmRollback: z.boolean(),
  }),
])
// The catalog can shrink between releases. Existing records must still be readable
// so the controller can discard retired members without losing unrelated repairs.
const recordedName = z.string().regex(/^@miorin\/dsh-[a-z0-9-]+$/)
const records = z.strictObject({
  checks: z.array(z.strictObject({
    name: recordedName, runtime: text, fingerprint: text, checkedAt: z.int().check(z.nonnegative()),
    registry: z.string(), target: z.optional(text), tag: z.optional(text), failed: z.optional(z.boolean()),
    failure: z.optional(z.enum(['timeout', 'registryError'])),
    detail: z.optional(text),
  })),
  interrupted: z.array(z.strictObject({
    before: z.strictObject({ name: recordedName, version: text, source: text, enabled: z.boolean(), fingerprint: text,
      compatibility: z.enum(['compatible', 'incompatible', 'unknown']) }),
    registry: text, runtime: text, target: text,
  })),
  remaining: z.array(z.strictObject({
    name: recordedName, from: text, to: text, direction: z.enum(['upgrade', 'rollback', 'restore']),
    outcome: z.enum(['done', 'restart', 'failed', 'stale', 'pending', 'running', 'missing', 'verify']),
    detail: z.optional(text),
  })),
})

type MaintenanceContext = Pick<Context, 'connection' | 'pluginManager' | 'profileContext' | 'storageDomain' | 'effect'>

async function open(ctx: MaintenanceContext) {
  const { dir, installAnchor } = ctx.profileContext
  if (!installAnchor) throw new Error('Missing DSH installation anchor')
  const path = installAnchor.endsWith('.json') ? installAnchor : join(installAnchor, 'package.json')
  const manifest: unknown = JSON.parse(await readFile(path, 'utf8'))
  const { version } = z.object({ name: z.literal('@deepseek-ai/dsh'), version: text }).parse(manifest)
  const domain = await ctx.storageDomain.open({
    name: 'atlas_universe', version: 1, tables: {},
    global: { schema: records, initial: { checks: [], interrupted: [], remaining: [] } as Records },
  })
  const host = new Maintenance(version, new DshDriver(ctx.pluginManager, dir, version), domain.global, resolveRelease)
  return { host, close: async () => { await host.close(); await domain.close() } }
}

export function apply(ctx: Pick<Context, 'inject'>) {
  ctx.inject(['connection', 'pluginManager', 'profileContext', 'storageDomain'], (scope: MaintenanceContext) => {
    const ready = open(scope).catch((error: unknown) => {
      console.warn('[dsh-atlas-universe] Could not open maintenance storage', error instanceof Error ? error.message : '')
      return undefined
    })
    scope.effect(() => async () => { await (await ready)?.close() }, 'Universe storage')
    registerFetchRoute(scope, {
      path: ROUTE,
      methods: ['POST'],
      requestBody: 'buffered',
      description: 'Universe maintenance requests',
      async handle(request) {
        const body = await readJsonObjectBody(request, {
          maxBytes: 8192,
          formatError: failure => jsonResponse({ error: 'invalid' }, failure.status),
        })
        if (!body.ok) return body.response
        let message: Action
        try {
          message = actionSchema.parse(body.value)
        } catch {
          return jsonResponse({ error: 'invalid' }, 400)
        }
        const service = await ready
        if (!service) return jsonResponse({ error: 'storage' }, 503)
        try {
          return jsonResponse(await service.host.handle(message))
        } catch {
          return jsonResponse({ error: 'unavailable' }, 503)
        }
      },
    })
  })
}
