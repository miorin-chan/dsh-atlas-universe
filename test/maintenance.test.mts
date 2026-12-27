import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { Maintenance } from '../lib/maintenance.js'

const runtime = '0.3.0-rc.4'
const names = ['session-list-toggle', 'session-title-history', 'session-draft', 'sidebar-brand', 'activity-hub', 'background-jobs-sidebar']
  .map(id => `@miorin/dsh-${id}`)
const snapshot = { action: 'snapshot' }
const check = { action: 'check' }
const apply = (tickets, confirmRollback = false) => ({ action: 'apply', tickets, confirmRollback })
const release = version => ({ version, tag: 'dsh-0.3.0' })

function setup() {
  let data = { checks: [], interrupted: [], remaining: [] }
  const store = { get: () => structuredClone(data), set: async value => { data = structuredClone(value) } }
  const queries = [], writes = []
  const catalog = ['0.2.3','0.4.0','0.1.2','0.2.1','0.5.0','0.3.2'].map((version, i) => ({
    name: names[i], version, source: i === 4 ? 'local' : `${names[i]}@^${version}`, enabled: i !== 2,
    compatibility: i < 2 ? 'incompatible' : 'compatible', fingerprint: `original-${i}`,
    skip: i === 3 ? 'pinned' : i === 4 ? 'local' : undefined,
  }))
  const driver = {
    inventory: async () => structuredClone(catalog.filter(Boolean)),
    registry: async () => 'https://registry.npmjs.org/',
    async replace(item, version, registry, recovery, tag) {
      const i = names.indexOf(item.name)
      assert.equal(tag, 'dsh-0.3.0')
      assert.equal(registry, await driver.registry())
      assert.equal(!catalog[i], recovery)
      assert.equal(data.interrupted.at(-1).before.name, item.name, 'write-ahead record exists')
      writes.push(i)
      catalog[i] = { ...item, version, fingerprint: `new-${i}`, compatibility: 'compatible' }
      return 'done'
    },
  }
  const versions = ['0.2.5', '0.3.8', '0.1.3', null, null, '0.3.2']
  async function lookup(name) {
    const i = names.indexOf(name)
    if (i === 5 && !queries.includes(5)) { queries.push(i); throw new Error('timeout') }
    queries.push(i)
    return release(versions[i])
  }
  const create = (resolver = lookup) => new Maintenance(runtime, driver, store, resolver)
  return { driver, store, writes, queries, catalog, versions, create, host: create() }
}

async function finish(host, action) {
  let state = await host.handle(action)
  for (let i = 0; state.phase !== 'idle' && i < 100; i++) {
    await setImmediate()
    state = await host.handle(snapshot)
  }
  assert.equal(state.phase, 'idle')
  return state
}

test('six member journey, optional update, explicit rollback, skipped sources and one failed lookup', async () => {
  const { host, catalog, queries, writes, store } = setup()
  const initial = await host.handle(snapshot)
  assert.equal(initial.members.length, 6)
  assert.equal(initial.members.some(row => row.fingerprint), false)
  assert.equal(queries.length, 0)
  assert.equal((await host.handle(check)).progress.total, 4)
  const { members } = await finish(host, snapshot)
  assert.deepEqual(members.map(row => row.direction ?? row.skip ?? row.check), ['upgrade', 'rollback', 'upgrade', 'pinned', 'local', 'error'])
  assert.deepEqual(queries, [0, 1, 2, 5])
  const tickets = members.slice(0, 3).map(row => row.ticket)
  assert.equal((await host.handle(apply(tickets))).error, 'invalid')
  assert.equal((await host.handle(apply([...tickets, tickets[0]], true))).error, 'stale')
  assert.equal((await host.handle({ action: 'check', name: names[3] })).error, 'invalid')
  assert.equal(writes.length, 0)
  const result = await finish(host, apply(tickets, true))
  assert.deepEqual(writes, [0, 2, 1])
  assert.deepEqual(result.steps.map(step => step.outcome), ['done', 'done', 'done'])
  assert.equal(catalog[2].enabled, false)
  assert.equal((await host.handle(apply(tickets, true))).error, 'stale')
  const count = queries.length
  const retried = await finish(host, { ...check, name: names[5] })
  assert.equal(retried.members.filter(row => row.check === 'aligned').length, 4)
  assert.deepEqual(queries.slice(count), [5])
  assert.deepEqual(writes, [0, 2, 1])
  assert.deepEqual(store.get().remaining, [])
  assert.deepEqual(store.get().interrupted, [])
  assert.equal((await host.handle({ action: 'dismiss' })).steps.length, 0)
})

for (const change of ['target', 'source', 'switch', 'registry', 'removed', 'pinned', 'fingerprint']) {
  test(`outdated ${change} of last member stops the whole batch`, async () => {
    const { host, catalog, versions, driver, writes } = setup()
    const { members } = await finish(host, check)
    if (change === 'target') versions[1] = '0.3.7'
    if (change === 'source') catalog[1].source = 'local'
    if (change === 'switch') catalog[1].enabled = false
    if (change === 'registry') driver.registry = async () => 'https://other.example/'
    if (change === 'removed') catalog[1] = undefined
    if (change === 'pinned') catalog[1].skip = 'pinned'
    if (change === 'fingerprint') catalog[1].fingerprint = 'component-changed'
    const result = await finish(host, apply([members[0].ticket, members[1].ticket], true))
    assert.equal(result.error, 'stale')
    assert.deepEqual(writes, [])
    assert.equal(result.members.some(row => row.recovery), false)
  })
}

test('an incompatible installation is never aligned merely because the registry repeats its version', async () => {
  const { host, versions, catalog } = setup()
  versions[0] = catalog[0].version
  const { members } = await finish(host, check)
  assert.equal(members[0].check, 'unavailable')
  assert.equal(members[0].ticket, undefined)
})

test('cache survives reopening, approvals do not, and expiration only allows a new review', async () => {
  const { host, create, store, queries } = setup()
  const { members } = await finish(host, check)
  const reopened = create()
  const current = (await reopened.handle(snapshot)).members[0]
  assert.equal(current.target, '0.2.5')
  assert.notEqual(current.ticket, members[0].ticket)
  assert.equal((await reopened.handle(apply([members[0].ticket]))).error, 'stale')
  const data = store.get()
  data.checks[0].checkedAt -= 86400000
  await store.set(data)
  assert.equal((await create().handle(snapshot)).members[0].ticket, undefined)
  assert.deepEqual(queries, [0, 1, 2, 5])
})

test('restart-required stays visible after dismiss and rechecking until a new Host starts', async () => {
  const { host, create, driver } = setup()
  const { members } = await finish(host, check)
  const replace = driver.replace
  driver.replace = async (...args) => { await replace(...args); return 'restart' }
  assert.equal((await finish(host, apply([members[0].ticket]))).steps[0].outcome, 'restart')
  assert.equal((await host.handle({ action: 'dismiss' })).members[0].restart, true)
  assert.equal((await finish(host, check)).members[0].restart, true)
  assert.equal((await create().handle(snapshot)).members[0].restart, undefined)
})

test('only the retried member is checking and a timeout surfaces sanitized error detail', async () => {
  const { create, store } = setup()
  const host = create(async () => {
    throw new DOMException(
      'request timed out at https://user:secret@registry.example/pkg?token=leaked#frag from /home/alice/My Documents/pkg dir',
      'TimeoutError',
    )
  })
  const state = await host.handle({ ...check, name: names[0] })
  assert.deepEqual(state.members.filter(m => m.check === 'checking').map(m => m.name), [names[0]])
  const done = await finish(host, snapshot)
  assert.equal(done.members[0].failure, 'timeout')
  assert.equal(done.members[0].detail, 'request timed out at https://registry.example/pkg from <local-path>')
  const serialized = JSON.stringify(done) + JSON.stringify(store.get())
  assert.ok(!serialized.includes('secret'))
  assert.ok(!serialized.includes('leaked'))
  assert.ok(!serialized.includes('/home/alice'))
  assert.ok(!serialized.includes('My Documents'))
})

test('maintenance sanitizes persisted details when saving and reloading records', async () => {
  const { create, store } = setup()
  const dirtyStore = {
    get: () => ({
      ...store.get(),
      checks: [{
        name: names[0], runtime: '0.3.0-rc.4', fingerprint: 'fp-0', checkedAt: Date.now(),
        registry: 'https://registry.example/', failed: true, failure: 'registryError' as const,
        detail: 'failed reading C:\\Users\\Alice Smith\\AppData\\Local\\pkg and https://registry.example/a?auth=tok',
      }],
      remaining: [{
        name: names[1], from: '0.1.0', to: '0.2.0', direction: 'upgrade' as const, outcome: 'failed' as const,
        detail: '/home/bob/My Workspace/secret',
      }],
    }),
    set: value => store.set(value),
  }
  const host = create(async () => ({ version: '0.2.0', tag: 'latest' }))
  await host.close()
  const reloaded = new (await import('../lib/maintenance.js')).Maintenance('0.3.0-rc.4', {
    inventory: async () => [],
    registry: async () => 'https://registry.example/',
    installSources: async () => ({ registry: 'https://registry.example/', fallbacks: [] }),
    canInstall: async () => false,
    install: async () => 'failed',
    replace: async () => 'failed',
  }, dirtyStore, async () => undefined)
  try {
    const view = await reloaded.handle({ action: 'dismiss' })
    assert.deepEqual(view.steps, [])
    const saved = JSON.stringify(store.get())
    assert.ok(!saved.includes('Alice Smith'))
    assert.ok(!saved.includes('auth=tok'))
    assert.ok(!saved.includes('/home/bob'))
  } finally {
    await reloaded.close()
  }
})

test('stopping during replacement lets that member settle and does not repeat it', async () => {
  const { host, driver, writes, create } = setup()
  const { members } = await finish(host, check)
  const started = Promise.withResolvers(), next = Promise.withResolvers()
  const replace = driver.replace
  driver.replace = async (...args) => { started.resolve(); await next.promise; return replace(...args) }
  await host.handle(apply([members[0].ticket, members[2].ticket]))
  await started.promise
  assert.equal((await host.handle(check)).error, 'busy')
  assert.equal((await host.handle({ action: 'stop' })).progress.stopping, true)
  next.resolve()
  const stopped = await finish(host, snapshot)
  assert.deepEqual(stopped.steps.map(step => step.outcome), ['done', 'pending'])
  const reopened = create()
  const todo = await reopened.handle(snapshot)
  assert.deepEqual(todo.steps.map(step => step.name), [names[2]])
  assert.deepEqual(writes, [0])
  await finish(reopened, apply([todo.members[2].ticket]))
  assert.deepEqual(writes, [0, 2])
})

test('an interrupted removal is recovered only after rechecking the exact member and confirming', async () => {
  const { host, create, driver, catalog, writes, queries, store } = setup()
  const { members } = await finish(host, check)
  const original = driver.replace
  driver.replace = async () => { catalog[1] = undefined; throw new Error('lost response') }
  const broken = await finish(host, apply([members[1].ticket], true))
  assert.equal(broken.steps[0].outcome, 'missing')
  const reopened = create()
  driver.replace = original
  const count = queries.length
  const snapshot2 = await reopened.handle({ action: 'dismiss' })
  const absent = snapshot2.members.find(row => row.recovery)
  assert.equal(absent.name, names[1])
  assert.equal(absent.ticket, undefined)
  assert.equal(queries.length, count)
  await finish(reopened, check)
  assert.ok(!queries.slice(count).includes(1), 'normal checks never reinstall missing members')
  const review = await finish(reopened, { ...check, name: absent.name })
  const plan = review.members.find(row => row.recovery)
  assert.equal(plan.direction, 'restore')
  assert.equal((await reopened.handle(apply([plan.ticket]))).error, 'invalid')
  assert.equal(writes.length, 0)
  assert.equal((await finish(reopened, apply([plan.ticket], true))).steps[0].outcome, 'done')
  assert.deepEqual(writes, [1])
  assert.deepEqual(store.get().interrupted, [])
})

test('refuse replacement without a durable record and never start on a cancelled lookup', async () => {
  const { host, create, store, writes } = setup()
  const { members } = await finish(host, check)
  store.set = async () => { throw new Error('disk full') }
  await host.handle(apply([members[0].ticket]))
  await setImmediate()
  assert.deepEqual(writes, [])
  const pending = create(async (_name, _runtime, _registry, signal) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  }))
  await pending.handle(check)
  await pending.close()
  await assert.rejects(pending.handle(snapshot), /disposed/)
  assert.deepEqual(writes, [])
})
