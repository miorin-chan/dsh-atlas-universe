import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { Maintenance } from '../lib/maintenance.js'

const runtime = '0.3.0-rc.4'
const name = '@miorin/dsh-session-title-history'
const version = '0.3.8'
const tag = 'dsh-0.3.0'
const registry = 'https://registry.npmjs.org/'
const snapshot = { action: 'snapshot' }
const preview = { action: 'previewInstall', name }
const confirm = ticket => ({ action: 'install', ticket })
const item = { name, version, source: `${name}@^${version}`, compatibility: 'compatible', enabled: true, fingerprint: 'new' }

function setup(interrupted = []) {
  const requests = [], writes = [], inventory = []
  const sources = { registry, fallbacks: ['https://mirror.example/'] }
  const remote = { release: { tag, version }, outcome: 'done' }
  const driver = {
    inventory: async () => structuredClone(inventory), canInstall: async () => !inventory.some(row => row.name === name),
    installSources: async () => structuredClone(sources),
    async install(pkg, target, label, source, signal) {
      writes.push({ pkg, target, label, registry: source.registry, aborted: signal.aborted })
      if (remote.outcome === 'done' || remote.outcome === 'restart') inventory.push({ ...item })
      return remote.outcome
    },
  }
  const store = { get: () => ({ checks: [], interrupted, remaining: [] }), set: async () => assert.fail('no persisted install plans') }
  const create = () => new Maintenance(runtime, driver, store, async (pkg, host, url, signal) => {
    requests.push([pkg, host, url])
    signal.throwIfAborted()
    return remote.release
  })
  return { host: create(), create, driver, requests, writes, inventory, remote, sources }
}

async function settle(host, action = snapshot) {
  let state = await host.handle(action)
  for (let i = 0; state.phase !== 'idle' && i < 50; i++) {
    await setImmediate()
    state = await host.handle(snapshot)
  }
  assert.equal(state.phase, 'idle')
  return state
}

test('only an explicit preview looks up a member, and an installation needs its own single-use ticket', async () => {
  const { host, create, requests, writes, inventory } = setup()
  assert.deepEqual((await host.handle(snapshot)).members, [])
  assert.deepEqual(requests, [])
  const checking = (await host.handle(preview)).install
  assert.equal(checking.status, 'checking')
  assert.equal(checking.ticket, undefined)
  const ready = (await settle(host)).install
  assert.equal(ready.status, 'ready')
  assert.equal(ready.id, checking.id)
  assert.notEqual(ready.ticket, checking.id)
  assert.equal(ready.version, version)
  assert.equal(ready.registry, registry)
  assert.deepEqual(ready.fallbacks, ['https://mirror.example/'])
  assert.deepEqual(requests, [[name, runtime, registry]])
  assert.deepEqual(writes, [])
  assert.equal((await create().handle(confirm(ready.ticket))).error, 'stale')
  assert.equal((await host.handle({ action: 'cancelInstall', ticket: ready.ticket })).install, undefined)
  assert.equal((await host.handle(confirm(ready.ticket))).error, 'stale')
  const again = (await settle(host, preview)).install
  const last = (await settle(host, preview)).install
  assert.notEqual(again.id, last.id)
  assert.notEqual(again.ticket, last.ticket)
  assert.equal((await host.handle(confirm(again.ticket))).error, 'stale')
  assert.equal((await host.handle(confirm(last.id))).error, 'stale')
  assert.equal(writes.length, 0)
  const result = await settle(host, confirm(last.ticket))
  assert.equal(result.install.status, 'done')
  assert.equal(result.members[0].version, version)
  assert.deepEqual(result.steps, [])
  assert.equal(requests.length, 4)
  assert.equal((await host.handle(confirm(last.ticket))).error, 'stale')
  inventory[0] = { ...item, enabled: false, fingerprint: 'disabled' }
  assert.equal((await host.handle(snapshot)).install, undefined)
  assert.equal((await host.handle(preview)).error, 'invalid')
  assert.deepEqual(writes, [{ pkg: name, target: version, label: tag, registry, aborted: false }])
})

test('unlisted, interrupted or unverified members cannot trigger a fresh install query', async () => {
  const { host, requests } = setup([{ before: item, target: version, registry, runtime }])
  assert.equal((await host.handle(preview)).error, 'invalid')
  assert.equal((await host.handle({ ...preview, name: '@miorin/dsh-unlisted' })).error, 'invalid')
  assert.equal((await host.handle(snapshot)).members[0].recovery, true)
  assert.equal(requests.length, 0)
  const other = setup()
  other.driver.canInstall = async () => false
  assert.equal((await settle(other.host, preview)).install.status, 'stale')
  assert.equal(other.requests.length, 0)
})

for (const reason of ['registry', 'fallbacks', 'target', 'tag', 'disappeared', 'installed', 'expired', 'clock']) {
  test(`a changed ${reason} invalidates consent before the first write`, async t => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 })
    const { host, remote, sources, writes, inventory } = setup()
    const { ticket } = (await settle(host, preview)).install
    if (reason === 'installed') inventory.push(item)
    if (reason === 'registry') sources.registry = 'https://other.example/'
    if (reason === 'fallbacks') sources.fallbacks = []
    if (reason === 'target') remote.release.version = '0.3.9'
    if (reason === 'tag') remote.release.tag = 'latest'
    if (reason === 'disappeared') remote.release = undefined
    if (reason === 'expired') t.mock.timers.tick(300_000)
    if (reason === 'clock') t.mock.timers.setTime(0)
    assert.equal((await settle(host, confirm(ticket))).install.status, 'stale')
    assert.equal((await host.handle(confirm(ticket))).error, 'stale')
    assert.deepEqual(writes, [])
  })
}

test('missing compatible versions or failed lookups offer no confirmation', async () => {
  const { host, remote, driver, writes } = setup()
  remote.release = undefined
  assert.deepEqual((await settle(host, preview)).install, { name, status: 'unavailable' })
  driver.installSources = async () => { throw new Error('untrusted source') }
  assert.deepEqual((await settle(host, preview)).install, { name, status: 'registryError', detail: 'untrusted source' })
  assert.deepEqual(writes, [])
})

test('confirmation shares the maintenance queue and stops before a delayed registry response can write', async () => {
  const { host, remote, writes } = setup()
  const { ticket } = (await settle(host, preview)).install
  const pending = Promise.withResolvers()
  remote.release = pending.promise
  assert.equal((await host.handle(confirm(ticket))).install.status, 'installing')
  assert.equal((await host.handle(confirm(ticket))).error, 'busy')
  assert.equal((await host.handle({ action: 'check' })).error, 'busy')
  assert.equal((await host.handle(preview)).error, 'busy')
  await host.handle({ action: 'stop' })
  pending.resolve({ version, tag })
  assert.equal((await settle(host)).install, undefined)
  assert.deepEqual(writes, [])
})

for (const outcome of ['restart', 'verify', 'scripts', 'failed', 'lost']) {
  test(`installation reports ${outcome} with no automatic retry or recovery`, async () => {
    const { host, driver, remote, writes } = setup()
    const { ticket } = (await settle(host, preview)).install
    remote.outcome = outcome
    if (outcome === 'lost') driver.install = async () => { writes.push(name); throw new Error('lost reply') }
    const result = await settle(host, confirm(ticket))
    assert.equal(result.install.status, outcome === 'lost' ? 'verify' : outcome)
    if (outcome === 'lost') assert.equal(result.install.detail, 'lost reply')
    if (outcome === 'restart') assert.equal(result.members[0].restart, true)
    else assert.deepEqual(result.members, [])
    assert.equal((await host.handle(confirm(ticket))).error, 'stale')
    assert.equal(writes.length, 1)
  })
}
