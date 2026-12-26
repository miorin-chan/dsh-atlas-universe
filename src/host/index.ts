import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-connection'
import type {} from '@deepseek-ai/dsh-plugin-manager'
import type {} from '@deepseek-ai/dsh-storage-domain'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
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
  z.strictObject({ action: z.enum(['install', 'cancelInstall']), ticket: z.uuid() }),
  z.strictObject({
    action: z.literal('apply'), tickets: z.array(z.uuid()).check(z.minLength(1), z.maxLength(members.size)),
    confirmRollback: z.boolean(),
  }),
])
const records = z.strictObject({
  checks: z.array(z.strictObject({
    name, runtime: text, fingerprint: text, checkedAt: z.int().check(z.nonnegative()),
    registry: z.string(), target: z.optional(text), tag: z.optional(text), failed: z.optional(z.boolean()),
    failure: z.optional(z.enum(['timeout', 'registryError'])),
    detail: z.optional(text),
  })),
  interrupted: z.array(z.strictObject({
    before: z.strictObject({ name, version: text, source: text, enabled: z.boolean(), fingerprint: text,
      compatibility: z.enum(['compatible', 'incompatible', 'unknown']) }),
    registry: text, runtime: text, target: text,
  })),
  remaining: z.array(z.strictObject({
    name, from: text, to: text, direction: z.enum(['upgrade', 'rollback', 'restore']),
    outcome: z.enum(['done', 'restart', 'failed', 'stale', 'pending', 'running', 'missing', 'verify']),
    detail: z.optional(text),
  })),
})

async function open(ctx: Context) {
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

function reply(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } })
}

export function apply(ctx: Context) {
  ctx.inject(['connection', 'pluginManager', 'profileContext', 'storageDomain'], scope => {
    const ready = open(scope).catch((error: unknown) => {
      console.warn('[dsh-atlas-universe] Could not open maintenance storage', error instanceof Error ? error.message : '')
      return undefined
    })
    scope.effect(() => async () => { await (await ready)?.close() }, 'Universe storage')
    scope.effect(() => scope.connection.fetch.register({
      path: ROUTE, methods: ['POST'], requestBody: 'buffered',
      async fetch(request) {
        if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
          return reply({ error: 'invalid' }, 415)
        }
        const body = await request.text()
        if (Buffer.byteLength(body) > 8192) return reply({ error: 'invalid' }, 413)
        let message: Action
        try {
          message = actionSchema.parse(JSON.parse(body))
        } catch {
          return reply({ error: 'invalid' }, 400)
        }
        const service = await ready
        if (!service) return reply({ error: 'storage' }, 503)
        try {
          return reply(await service.host.handle(message))
        } catch {
          return reply({ error: 'unavailable' }, 503)
        }
      },
    }), 'Universe maintenance requests')
  })
}
