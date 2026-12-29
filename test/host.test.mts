import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { apply } from '../index.js'

test('the private route accepts a bounded set of actions and never accepts arbitrary package, version or registry input', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'universe-route-'))
  t.after(async () => {
    assert.equal(dirname(dir), tmpdir().replace(/\/$/, ''))
    await rm(dir, { recursive: true })
  })
  const anchor = join(dir, 'host')
  await mkdir(anchor)
  await writeFile(join(anchor, 'package.json'), JSON.stringify({ name: '@deepseek-ai/dsh', version: '0.3.0-rc.4' }))
  await writeFile(join(dir, 'package.json'), '{}')
  const disposers = [], events = []
  let route, config
  const scope = {
    effect: create => disposers.push(create()),
    storageDomain: { async open({ global }) {
      config = global
      // Old profiles may still hold checks and a recovery step for a former member.
      const name = '@miorin/dsh-atlas-dev'
      const before = { name, version: '1.0.0', source: 'local', enabled: true, fingerprint: 'old', compatibility: 'unknown' }
      const state = global.schema.parse({
        checks: [{ name, runtime: '0.3.0-rc.4', fingerprint: 'old', checkedAt: Date.now(), registry: 'https://example.test/' }],
        interrupted: [{ before, registry: 'https://example.test/', runtime: '0.3.0-rc.4', target: '1.1.0' }],
        remaining: [{ name, from: '1.0.0', to: '1.1.0', direction: 'upgrade', outcome: 'running' }],
      })
      return { global: { get: () => state, set: () => assert.fail('unexpected write') }, close: () => events.push('closed') }
    } },
    connection: { fetch: { register(value) { route = value; return () => events.push('unregistered') } } },
    profileContext: { installAnchor: anchor, dir },
    pluginManager: { listBundles: () => [], listPlugins: () => [] },
  }
  apply({ inject: (_, start) => start(scope) })
  assert.equal(route.path, '/api/dsh-atlas-universe')
  assert.deepEqual(route.methods, ['POST'])
  const send = (value, contentType = 'application/json; charset=utf-8') => route.fetch(new Request(`https://example.test${route.path}`, {
    method: 'POST', body: typeof value === 'string' ? value : JSON.stringify(value), headers: { 'content-type': contentType },
  }))
  const snapshot = { action: 'snapshot' }
  assert.equal((await send(snapshot, 'text/plain')).status, 415)
  assert.equal((await send('字'.repeat(3000))).status, 413)
  const candidate = { action: 'apply', tickets: [crypto.randomUUID()], confirmRollback: true }
  const install = { action: 'install', ticket: crypto.randomUUID() }
  const bulk = { action: 'applyBulk', ticket: crypto.randomUUID(), includeManagement: false }
  const preview = { action: 'previewInstall', name: '@miorin/dsh-session-draft' }
  for (const value of ['{', [], null, { ...snapshot, write: true }, { action: 'check', name: '@miorin/dsh-unlisted' },
    { action: 'check', registry: 'https://example.test' }, { ...candidate, version: '0.0.1' },
    { action: 'check', name: '@miorin/dsh-atlas-dev' }, { ...preview, name: '@miorin/dsh-atlas-dev' },
    { ...preview, name: '@miorin/dsh-unlisted' }, { ...preview, registry: 'https://example.test' }, { ...preview, version: '1.0.0' },
    { ...install, name: preview.name }, { ...install, enabled: false }, { ...install, approvedBuilds: ['evil'] },
    { ...install, ticket: '' }, { ...install, version: '0.0.1' }, { ...install, registry: 'https://example.test' },
    { ...install, action: 'cancelInstall', name: preview.name },
    { action: 'previewBulk', kind: 'all' }, { action: 'previewBulk', kind: 'remove', names: [preview.name] },
    { ...bulk, includeManagement: 'yes' }, { ...bulk, names: [preview.name] }, { ...bulk, ticket: 'unknown' },
    { ...candidate, tickets: [] }, { ...candidate, tickets: ['bad'] }, { ...candidate, confirmRollback: 1 }]) {
    assert.equal((await send(value)).status, 400)
  }
  const response = await send(snapshot)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(await response.json(), { runtime: '0.3.0-rc.4', phase: 'idle', members: [], steps: [] })
  assert.equal((await (await send(candidate)).json()).error, 'stale')
  assert.equal((await (await send(install)).json()).error, 'stale')
  assert.equal((await (await send(bulk)).json()).error, 'stale')
  assert.equal((await (await send(preview)).json()).install.status, 'checking')
  assert.equal(config.schema.safeParse({ ...config.initial, interrupted: [{ arbitrary: true }] }).success, false)
  for (const dispose of disposers.reverse()) await dispose()
  assert.deepEqual(events, ['unregistered', 'closed'])
})
