import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { Maintenance } from '../lib/maintenance.js'
import { members } from '../lib/catalog.js'
import { isFlagged } from '../lib/package-flags.js'

const pkg = id => `@miorin/dsh-${id}`
const [draft, history, profile, self, carrier, flagged] = ['session-draft', 'session-title-history', 'atlas-profile', 'atlas-universe', 'atlas', 'auto-pin-session'].map(pkg)
const registry = 'https://registry.example.test/'
const preview = kind => ({ action: 'previewBulk', kind })
const confirm = (plan, includeManagement = false) => ({ action: 'applyBulk', ticket: plan.ticket, includeManagement })
function removal(name, extra = {}) {
  return { name, version: '1.0.0', blocked: false, fingerprint: `internal-${name}`, ...extra }
}
const manager = name => removal(name, { management: true })

function setup(owned = []) {
  const writes = [], queries = [], inventory = [], interrupted = []
  const sources = { registry, fallbacks: [] }
  const releases = new Map([draft, history].map(name => [name, { version: '1.2.0', tag: 'latest' }]))
  const driver = {
    inventory: async () => structuredClone(inventory), removals: async () => structuredClone(owned),
    installable: async names => new Set(names.filter(name => !inventory.some(i => i.name === name))),
    installSources: async () => structuredClone(sources),
    async install(name, version, tag, source) {
      writes.push([name, version, tag, source.registry])
      inventory.push({ name, version, enabled: true, fingerprint: 'new', compatibility: 'compatible' })
      return { outcome: name === draft ? 'restart' : 'done' }
    },
    async remove(before) {
      writes.push(before.name)
      owned.splice(owned.findIndex(r => r.name === before.name), 1)
      return { outcome: 'done' }
    },
  }
  const store = { get: () => ({ checks: [], remaining: [], interrupted }), set: async () => assert.fail('do not persist bulk approvals') }
  const create = () => new Maintenance('0.4.0', driver, store, async (name, _runtime, url) => {
    queries.push([name, url])
    const release = releases.get(name)
    if (release instanceof Error) throw release
    return release
  })
  return { host: create(), create, driver, owned, inventory, interrupted, sources, releases, queries, writes }
}
async function settle(host, action = { action: 'snapshot' }) {
  let state = await host.handle(action)
  for (let i = 0; state.phase !== 'idle' && i < 100; i++) {
    await setImmediate()
    state = await host.handle({ action: 'snapshot' })
  }
  assert.equal(state.phase, 'idle')
  assert.equal(state.error, undefined)
  return state.bulk
}

test('bulk installation considers only missing unflagged members and preserves disabled and interrupted ones', async () => {
  const { create, interrupted, inventory, queries, writes, releases } = setup()
  const repair = pkg('session-rewind'), broken = pkg('activity-hub')
  interrupted.push({ before: removal(repair), target: '2.0.0', registry })
  inventory.push({ ...removal(profile), enabled: false })
  releases.set(broken, new Error('registry failure'))
  const host = create()
  const review = await settle(host, preview('install'))
  assert.deepEqual(new Set(queries.map(([name]) => name)), new Set([...members].filter(name => !isFlagged(name) && ![profile, repair].includes(name))))
  assert.deepEqual(review.targets, [draft, history].map(name => ({ name, version: '1.2.0' })))
  assert.equal(review.targets.length + review.skipped.length, members.size)
  const reasons = new Map(review.skipped.map(row => [row.name, row.reason]))
  assert.deepEqual([flagged, pkg('mobile-full-sidebar'), profile, repair, broken].map(name => reasons.get(name)),
    ['flagged', 'flagged', 'installed', 'recovery', 'registryError'])
  assert.equal((await host.handle(confirm(review, true))).error, 'invalid')
  assert.deepEqual(writes, [])
  const result = await settle(host, confirm(review))
  assert.equal(result.id, review.id)
  assert.deepEqual(result.steps.map(s => s.outcome), ['restart', 'done'])
  assert.deepEqual(writes, [draft, history].map(name => [name, '1.2.0', 'latest', registry]))
  assert.equal(inventory[0].enabled, false)
  assert.equal((await host.handle(confirm(review))).error, 'stale')
  assert.equal((await settle(host, preview('install'))).targets.length, 0)
})

for (const reason of ['source', 'release', 'installed', 'expired']) {
  test(`bulk install rechecks ${reason} before writing the first package`, async t => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 })
    const { host, sources, inventory, releases, writes } = setup()
    const plan = await settle(host, preview('install'))
    if (reason === 'source') sources.fallbacks.push('https://other.example/')
    if (reason === 'release') releases.get(history).version = '1.3.0'
    if (reason === 'installed') inventory.push(removal(history))
    if (reason === 'expired') {
      t.mock.timers.tick(300_000)
      assert.equal((await host.handle(confirm(plan))).error, 'stale')
    } else assert.ok((await settle(host, confirm(plan))).steps.some(step => step.outcome === 'stale'))
    assert.deepEqual(writes, [])
  })
}

test('a dismissed review cannot be replayed, and the default removal keeps both management entries', async () => {
  const { host, writes, owned, create } = setup([removal(flagged), manager(profile), manager(self)])
  const first = await settle(host, preview('remove'))
  assert.doesNotMatch(JSON.stringify(first), /internal-/)
  assert.equal(await settle(host, { action: 'dismissBulk', id: first.id }), undefined)
  assert.equal((await host.handle(confirm(first, true))).error, 'stale')
  const review = await settle(host, preview('remove'))
  assert.equal((await create().handle(confirm(review, true))).error, 'stale')
  const result = await settle(host, confirm(review))
  assert.deepEqual(writes, [flagged])
  assert.deepEqual(result.steps.map(s => s.outcome), ['done'])
  assert.deepEqual(owned.map(r => r.name), [profile, self])
  const last = await settle(host, preview('remove'))
  assert.equal((await host.handle(confirm(last))).error, 'invalid')
  await settle(host, confirm(last, true))
  assert.deepEqual(writes, [flagged, profile, self])
})

test('new or changed items invalidate removal without taking out the first plugin', async () => {
  const { host, owned, writes } = setup([removal(draft), manager(carrier)])
  const plan = await settle(host, preview('remove'))
  owned[1].fingerprint = 'changed'
  assert.equal((await settle(host, confirm(plan, true))).steps[0].outcome, 'stale')
  assert.deepEqual(writes, [])
})

test('a blocked feature prevents removal of the carrier, and a failed feature preserves both management entries', async () => {
  const { host, driver, writes, owned } = setup([removal(draft), removal(history, { blocked: true }), manager(carrier)])
  const plan = await settle(host, preview('remove'))
  assert.deepEqual(plan.skipped.map(row => row.name), [history, carrier])
  assert.equal((await host.handle(confirm(plan, true))).error, 'invalid')
  owned.splice(1, 2, manager(profile), manager(self))
  driver.remove = async item => { writes.push(item.name); return { outcome: 'failed' } }
  const next = await settle(host, preview('remove'))
  const result = await settle(host, confirm(next, true))
  assert.deepEqual(result.steps.map(s => s.outcome), ['failed', 'pending', 'pending'])
  assert.deepEqual(writes, [draft])
})

test('Stop and a concurrent request cannot start a second removal or interrupt the current native operation', async () => {
  const { host, driver, writes } = setup([removal(draft), removal(history), manager(self)])
  const started = Promise.withResolvers(), wait = Promise.withResolvers()
  driver.remove = async item => { writes.push(item.name); started.resolve(); await wait.promise; return { outcome: 'done' } }
  await host.handle(confirm(await settle(host, preview('remove')), true))
  await started.promise
  assert.equal((await host.handle(preview('install'))).error, 'busy')
  assert.equal((await host.handle({ action: 'stop' })).progress.stopping, true)
  wait.resolve()
  assert.deepEqual((await settle(host)).steps.map(s => s.outcome), ['done', 'pending', 'pending'])
  assert.deepEqual(writes, [draft])
})

test('removing a carrier can dispose Universe from inside removeBundle without waiting on its own job', { timeout: 1500 }, async () => {
  const { host, driver, writes } = setup([removal(draft), manager(carrier)])
  const complete = Promise.withResolvers(), remove = driver.remove
  driver.remove = async item => {
    const result = await remove(item)
    if (item.name === carrier) { await host.close(); complete.resolve() }
    return result
  }
  await host.handle(confirm(await settle(host, preview('remove')), true))
  await complete.promise
  assert.deepEqual(writes, [draft, carrier])
})
