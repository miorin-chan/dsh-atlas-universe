import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { DshDriver } from '../lib/driver.js'

const registry = 'https://registry.npmjs.org/'
const runtime = '0.3.0-rc.4'
const tag = 'dsh-0.3.0'
const name = '@miorin/dsh-session-draft'
const profile = '@miorin/dsh-atlas-profile'
const universe = '@miorin/dsh-atlas-universe'
const atlas = '@miorin/dsh-atlas'
const dev = '@miorin/dsh-atlas-dev'

async function fixture(t, enabled = true) {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-driver-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const manifest = join(dir, 'package.json')
  const patch = join(dir, 'cordis.patch.yml')
  const bundles = new Map()
  const entries = new Map()
  const deps = {}
  const calls = []
  const sync = async () => writeFile(manifest, JSON.stringify({ dependencies: deps }))
  async function add(pkg, version, selected, source = `^${version}`, requirements = '>=0.3.0-rc.4') {
    deps[pkg] = source
    await sync()
    const base = join(dir, 'node_modules', pkg)
    await mkdir(base, { recursive: true })
    await writeFile(join(base, 'package.json'), JSON.stringify({
      name: pkg, version, engines: { dsh: requirements }, dsh: { bundle: { patch: './patch.yml' } },
    }))
    const rows = [true, false].map((on, i) => {
      const rowId = `${pkg}-${i}`
      const entryId = selected ? `include:${rowId}` : undefined
      if (entryId) entries.set(entryId, { entryId, moduleName: pkg, patchId: rowId, enabled: on, fiberPhase: on ? 'active' : null })
      return { rowId, moduleName: pkg, entryId }
    })
    const bundle = {
      name: pkg, installed: true, enabled: selected, availability: 'profile', version, update: 'registry',
      removable: true, source: `${pkg}@${source}`, rows, overrides: [],
    }
    bundles.set(pkg, bundle)
    return bundle
  }
  await add(name, '0.2.0', enabled)
  const manager = {
    listBundles: async () => [...bundles.values()],
    listPlugins: async () => [...entries.values()],
    registries: async () => ({ registry: null, resolved: registry, fallbackRegistries: [] }),
    async removeBundle(pkg) {
      calls.push(['remove', pkg])
      for (const row of bundles.get(pkg).rows) entries.delete(row.entryId)
      bundles.delete(pkg)
      delete deps[pkg]
      await sync()
      assert.equal(pkg, name)
      await rm(join(dir, 'node_modules', name), { recursive: true })
      return { stage: 'remove', application: 'applied', changed: true }
    },
    async installBundle(spec, options) {
      calls.push(['install', spec, options])
      const { expected, enabled, registry, saveExact } = options
      await add(expected.name, expected.version, enabled, saveExact ? expected.version : `^${expected.version}`)
      return { stage: 'enable', application: 'applied', bundle: expected.name, version: expected.version, registries: [registry] }
    },
  }
  const driver = new DshDriver(manager, dir, runtime)
  const current = async () => (await driver.inventory()).find(item => item.name === name)
  const item = await current()
  const replace = (saved = item, recovery = false) => driver.replace(saved, '0.2.1', registry, recovery, tag)
  return { add, bundles, entries, deps, sync, manager, driver, current, item, calls, patch, dir, replace }
}

test('offline inventory includes guarded members without exposing paths, credentials or unrelated dependencies', async t => {
  const { driver, add, manager, bundles, calls } = await fixture(t)
  manager.registries = async () => assert.fail('offline')
  const base = '@miorin/dsh-'
  const local = await add(`${base}sidebar-brand`, '0.1.0', true, 'link:secret')
  local.source = 'link:/private/secret'
  const git = await add(`${base}session-sounds`, '0.1.0', true)
  git.source = 'https://user:secret@git.example/a?token=secret'
  await add(`${base}session-title-history`, '0.1.0', true, '=0.1.0')
  await add(`${base}dictation-refine`, '0.1.0', true)
  await add(`${base}acp-agents`, '0.1.0', false)
  await add(`${base}atlas-universe`, '0.1.0', true)
  const unknown = await add(`${base}unlisted`, '0.1.0', true)
  unknown.rows.push({ rowId: 'attached', moduleName: `${base}atlas-profile` })
  await add(`${base}activity-hub`, '0.1.0', false)
  bundles.delete(`${base}activity-hub`)
  const list = await driver.inventory()
  assert.deepEqual(Object.fromEntries(list.map(item => [item.name.slice(base.length), item.skip])), {
    'session-draft': undefined, 'sidebar-brand': 'local', 'session-sounds': 'unverified',
    'session-title-history': 'pinned', 'dictation-refine': 'service', 'acp-agents': undefined,
    'atlas-profile': 'bundled', 'activity-hub': 'unverified',
  })
  assert.doesNotMatch(JSON.stringify(list), /secret/)
  assert.deepEqual(calls, [])
})

test('a member that another bundle brings along reports its own switch and version, and is never replaced', async t => {
  const { driver, add, bundles, entries, calls, dir, deps, sync } = await fixture(t)
  const parent = atlas
  const read = async () => {
    const { enabled, version, compatibility, skip, via, title } = (await driver.inventory()).find(item => item.name === profile)
    return { enabled, version, compatibility, skip, via, title }
  }
  const carrier = await add(parent, '0.1.0', true)
  const entry = { entryId: 'include:profile', moduleName: profile, patchId: 'dsh-atlas-profile', enabled: true, fiberPhase: 'active' }
  entries.set(entry.entryId, entry)
  carrier.rows = [{ rowId: 'dsh-atlas-profile', moduleName: profile, entryId: entry.entryId, meta: { title: { zh: '配置' } } }]
  // The store keeps a component beside its carrier, where the profile itself cannot see it.
  const beside = join(dir, 'node_modules', parent, 'node_modules', profile)
  await mkdir(beside, { recursive: true })
  await writeFile(join(beside, 'package.json'), JSON.stringify({ name: profile, version: '0.2.0', engines: { dsh: '>=0.3.0-rc.4' }, dsh: { bundle: { patch: './patch.yml' } } }))
  const carried = { enabled: true, version: '0.2.0', compatibility: 'compatible', skip: 'bundled', via: parent, title: { zh: '配置' } }
  assert.deepEqual(await read(), carried)
  const [item] = (await driver.inventory()).filter(item => item.name === profile)
  assert.equal(await driver.canInstall(profile), false)
  assert.equal((await driver.replace(item, '0.2.1', registry, false, tag)).outcome, 'stale')

  entry.enabled = false
  assert.deepEqual(await read(), { ...carried, enabled: false })
  entries.delete(entry.entryId)
  carrier.enabled = false
  assert.deepEqual(await read(), { ...carried, enabled: false })

  // A copy of its own keeps its own record, even while only the other one runs.
  const own = await add(profile, '0.1.5', false)
  assert.deepEqual(await read(), { enabled: false, version: '0.1.5', compatibility: 'compatible', skip: 'unverified', via: undefined, title: undefined })
  carrier.enabled = true
  entries.set(entry.entryId, { ...entry, enabled: true })
  assert.equal(own.enabled, false)
  assert.deepEqual(await read(), { enabled: true, version: '0.1.5', compatibility: 'compatible', skip: 'unverified', via: undefined, title: undefined })

  // Nothing is made up when the files cannot be read.
  bundles.delete(profile)
  delete deps[profile]
  await sync()
  await rm(join(dir, 'node_modules', profile), { recursive: true })
  await rm(beside, { recursive: true })
  assert.deepEqual(await read(), { ...carried, version: '', compatibility: 'unknown' })
  assert.deepEqual(calls, [])
})

test('installable checks the whole batch in one inventory pass, excluding occupied and nonmember names', async t => {
  const { driver, manager, add, entries, deps, sync, dir } = await fixture(t)
  const carrier = await add(atlas, '0.1.0', true)
  // An incompatible carrier may have no rows, but still owns Profile.
  carrier.rows = []
  entries.set('elsewhere', { moduleName: '@miorin/dsh-session-sounds' })
  deps['@miorin/dsh-session-fade'] = 'link:/elsewhere'
  await sync()
  await mkdir(join(dir, 'node_modules', '@miorin/dsh-activity-hub'))
  const lists = [t.mock.method(manager, 'listBundles'), t.mock.method(manager, 'listPlugins')]
  const free = '@miorin/dsh-sidebar-brand'
  assert.deepEqual(await driver.installable([name, dev, atlas, profile, universe, '@miorin/dsh-session-sounds',
    '@miorin/dsh-session-fade', '@miorin/dsh-activity-hub', free, free]), new Set([free]))
  assert.deepEqual(lists.map(fn => fn.mock.callCount()), [1, 1])
})

test('removal targets use installed package ownership, keeping the recovery tool and foreign carriers outside', async t => {
  const { driver, add, calls } = await fixture(t)
  await add(dev, '0.1.0', true)
  const other = await add('@other/dsh-atlas', '0.1.0', true)
  const carried = '@miorin/dsh-session-fade'
  other.rows.push({ rowId: 'fade', moduleName: carried })
  const parent = await add(atlas, '0.1.0', true)
  parent.rows = [universe, profile].map(moduleName => ({ rowId: moduleName, moduleName }))
  const flagged = '@miorin/dsh-auto-pin-session'
  await add(flagged, '0.1.0', false)
  const targets = await driver.removals()
  assert.deepEqual(targets.map(row => row.name).sort(), [name, carried, atlas, flagged].sort())
  assert.deepEqual(targets.filter(row => row.management).map(row => row.name), [atlas])
  assert.equal(targets.at(-1).name, atlas)
  assert.deepEqual(targets.filter(row => row.blocked).map(row => row.name), [carried])
  for (const pkg of [carried, other.name, dev, profile, universe]) {
    const forged = { ...targets.find(row => row.name === carried), name: pkg, blocked: false }
    assert.equal((await driver.remove(forged, new AbortController().signal)).outcome, 'stale')
  }
  assert.deepEqual(calls, [])
})

test('a foreign package installed under an Atlas alias cannot be removed by the series', async t => {
  const { driver, calls, dir } = await fixture(t)
  const [before] = await driver.removals()
  await writeFile(join(dir, 'node_modules', name, 'package.json'), JSON.stringify({
    name: dev, version: before.version, dsh: { bundle: { patch: './patch.yml' } },
  }))
  assert.equal((await driver.removals())[0].blocked, true)
  assert.equal((await driver.remove(before, new AbortController().signal)).outcome, 'stale')
  assert.deepEqual(calls, [])
})

test('a disabled local link is removable, but an alternate checkout, changed owner or native protection invalidates it', async t => {
  const { driver, add, calls, patch, deps, sync } = await fixture(t, false)
  await add(universe, '0.1.0', true)
  await add(profile, '0.2.0', false)
  const bundle = await add(name, '0.2.0', false, 'link:/private/secret')
  bundle.source = deps[name]
  const targets = await driver.removals()
  assert.deepEqual(targets.map(row => row.name), [name, profile, universe])
  assert.deepEqual(targets.filter(row => row.management).map(row => row.name), [profile, universe])
  assert.equal((await driver.remove(targets[1], new AbortController().signal)).outcome, 'stale')
  assert.doesNotMatch(JSON.stringify(targets), /secret/)
  const [item] = targets
  const remove = (signal = new AbortController().signal) => driver.remove(item, signal)
  assert.equal((await remove(AbortSignal.abort())).outcome, 'stale')
  for (const [key, value] of Object.entries({ official: true, readOnlyReason: 'management-required', removable: false,
    availability: 'installation', source: 'link:/other', enabled: true, version: '0.3.0' })) {
    const previous = bundle[key]
    bundle[key] = value
    assert.equal((await remove()).outcome, 'stale', key)
    bundle[key] = previous
  }
  deps[name] = 'link:/renamed'
  await sync()
  assert.equal((await remove()).outcome, 'stale')
  deps[name] = bundle.source
  await sync()
  await writeFile(patch, 'another plugin changed')
  assert.equal((await remove()).outcome, 'done')
  assert.deepEqual(calls, [['remove', name]])
  assert.deepEqual(await driver.removals(), targets.slice(1))
})

test('a leftover local link does not block removal once DSH and the profile both drop it', async t => {
  for (const source of ['link:../checkout', '^0.2.0']) {
    const { add, driver, manager, bundles, deps, sync } = await fixture(t, false)
    await add(name, '0.2.0', false, source)
    const [before] = await driver.removals()
    manager.removeBundle = async () => {
      bundles.delete(name)
      delete deps[name]
      await sync()
      return { changed: true, application: 'applied', stage: 'remove' }
    }
    const result = await driver.remove(before, new AbortController().signal)
    assert.equal(result.outcome, source.startsWith('link:') ? 'done' : 'verify')
    assert.equal(await driver.canInstall(name), false)
  }
})

test('a member carrying the independent recovery tool is never replaced or removed', async t => {
  const { driver, current, bundles } = await fixture(t, false)
  bundles.get(name).rows.push({ rowId: 'recovery', moduleName: dev })
  assert.equal((await driver.removals())[0].blocked, true)
  assert.equal((await current()).skip, 'unverified')
})

test('component changes invalidate removal while row order is immaterial, and a claimed removal needs readback', async t => {
  const { driver, manager, entries, bundles, calls } = await fixture(t)
  const [before] = await driver.removals()
  const remove = () => driver.remove(before, new AbortController().signal)
  const entry = entries.values().next().value
  entry.enabled = false
  assert.equal((await remove()).outcome, 'stale')
  assert.deepEqual(calls, [])
  entry.enabled = true
  bundles.get(name).rows.reverse()
  const original = manager.removeBundle
  manager.removeBundle = async () => ({ changed: false, application: 'failed', error: { code: 'stop-profile' } })
  assert.equal((await remove()).outcome, 'failed')
  manager.removeBundle = async () => ({ changed: true, application: 'applied', stage: 'remove' })
  assert.equal((await remove()).outcome, 'verify')
  manager.removeBundle = async pkg => ({ ...await original(pkg), application: 'restart-required' })
  assert.equal((await remove()).outcome, 'restart')
})

test('the last removal of Universe or its carrier does not call the disposed manager again', async t => {
  for (const self of [atlas, universe]) {
    const { driver, add, manager } = await fixture(t)
    await manager.removeBundle(name)
    const bundle = await add(self, '0.1.0', true)
    if (self === atlas) bundle.rows = [profile, universe].map(moduleName => ({ rowId: moduleName, moduleName }))
    const [before] = await driver.removals()
    const used = []
    manager.removeBundle = async pkg => {
      used.push(pkg)
      manager.listBundles = manager.listPlugins = () => { used.push('read after disposal'); throw Error('disposed') }
      return { changed: true, application: 'applied', stage: 'remove', target: self }
    }
    assert.equal((await driver.remove(before, new AbortController().signal)).outcome, 'done')
    assert.deepEqual(used, [self])
  }
})

test('a disabled carrier left from an earlier setup is ordered before the active Universe', async t => {
  const { driver, add } = await fixture(t)
  await add(universe, '0.1.0', true)
  await add(atlas, '0.1.0', false)
  assert.deepEqual((await driver.removals()).map(item => item.name), [name, atlas, universe])
})

test('registry rejects unsafe or ambiguous sources without falling through to public mirrors', async t => {
  const { driver, manager } = await fixture(t)
  assert.equal(await driver.registry(), registry)
  for (const source of [null, 'invalid', 'http://example.org', 'https://x:y@registry.org', 'https://registry.org/?key=secret']) {
    manager.registries = async () => ({ registry: source, resolved: null, fallbackRegistries: [registry] })
    await assert.rejects(driver.registry(), /^Error: Unverified registry$/)
  }
  manager.registries = async () => ({ registry: 'http://127.0.0.1:1111/npm', resolved: registry })
  assert.equal(await driver.registry(), 'http://127.0.0.1:1111/npm/')
})

test('fresh install rejects unresolved sources and bundled, linked, stale or concurrently installed members', async t => {
  const { driver, manager, calls, entries, bundles, dir, deps, sync } = await fixture(t)
  const signal = new AbortController().signal
  const sources = await driver.installSources()
  const install = (pkg = name, version = '0.2.1', label = tag, source = sources, stop = signal) =>
    driver.install(pkg, version, label, source, stop)
  assert.equal((await install()).outcome, 'stale')
  await manager.removeBundle(name)
  calls.length = 0
  assert.equal(await driver.canInstall(name), true)
  assert.equal((await install('@miorin/dsh-unlisted')).outcome, 'stale')
  assert.equal((await install(name, '^1.0.0')).outcome, 'stale')
  assert.equal((await install(name, '1.0.0', 'file:pkg')).outcome, 'stale')
  assert.equal((await install(name, '1.0.0', tag, { ...sources, fallbacks: ['https://other.example/'] })).outcome, 'stale')
  assert.equal((await install(name, '1.0.0', tag, sources, AbortSignal.abort())).outcome, 'stale')
  deps[name] = 'link:/somewhere'
  await sync()
  assert.equal((await install()).outcome, 'stale')
  delete deps[name]
  await sync()
  entries.set('standalone', { moduleName: name })
  assert.equal((await install()).outcome, 'stale')
  entries.clear()
  bundles.set('parent', { name: 'parent', rows: [{ moduleName: name }] })
  assert.equal((await install()).outcome, 'stale')
  bundles.clear()
  await mkdir(join(dir, 'node_modules', name))
  assert.equal((await install()).outcome, 'stale')
  manager.registries = async () => ({ registry, fallbackRegistries: ['https://secret@invalid.example/'] })
  await assert.rejects(driver.installSources(), /Unverified registry/)
  assert.deepEqual(calls, [])
})

for (const outcome of ['done', 'restart', 'wrongRegistry', 'wrongIdentity', 'scripts', 'failed', 'fallback']) {
  test(`fresh install checks the manager outcome, sources and identity without script approvals: ${outcome}`, async t => {
    const { driver, manager, calls } = await fixture(t)
    await manager.removeBundle(name)
    calls.length = 0
    const mirror = 'https://mirror.example/'
    manager.registries = async () => ({ registry, fallbackRegistries: [registry, mirror, mirror] })
    const sources = await driver.installSources()
    assert.deepEqual(sources, { registry, fallbacks: [mirror] })
    const install = manager.installBundle
    manager.installBundle = async (...args) => {
      if (outcome === 'scripts' || outcome === 'failed') {
        calls.push(['install', ...args])
        return { changed: false, application: 'failed', pendingBuilds: outcome === 'scripts' ? ['example'] : [] }
      }
      const result = await install(...args)
      if (outcome === 'restart') result.application = 'restart-required'
      if (outcome === 'wrongRegistry') result.registries.push('https://unreviewed.example/')
      if (outcome === 'fallback') result.registries.push(mirror)
      if (outcome === 'wrongIdentity') result.bundle = '@miorin/dsh-other'
      return result
    }
    const result = await driver.install(name, '0.2.1', tag, sources, new AbortController().signal)
    assert.equal(result.outcome, outcome.startsWith('wrong') ? 'verify' : outcome === 'fallback' ? 'done' : outcome)
    if (outcome === 'scripts') assert.equal(result.detail, 'allowBuilds: example')
    assert.deepEqual(calls, [['install', `${name}@0.2.1`, {
      expected: { name, version: '0.2.1' }, enabled: true, registry, saveExact: true,
    }]])
  })
}

test('exact versions and caret/latest participate in checks while explicit = and ~ stay pinned', async t => {
  const { add, current, replace, calls } = await fixture(t)
  for (const source of ['0.2.0', '^0.2.0', 'latest']) {
    await add(name, '0.2.0', true, source)
    const item = await current()
    assert.equal(item.skip, undefined, source)
  }
  for (const source of ['=0.2.0', '~0.2.0', '~0.2']) {
    await add(name, '0.2.0', true, source)
    const item = await current()
    assert.equal(item.skip, 'pinned', source)
    assert.equal((await replace(item)).outcome, 'stale')
    assert.equal((await replace({ ...item, skip: undefined }, true)).outcome, 'stale')
  }
  for (const source of ['v0.2.0', '>=0.1.0 <0.3.0']) {
    await add(name, '0.2.0', true, source)
    const item = await current()
    assert.equal(item.skip, 'unverified', source)
  }
  assert.deepEqual(calls, [])
})

test('component order is immaterial, but switches, profile patches, tags or a changed source invalidate approval', async t => {
  const { current, bundles, driver, calls, entries, item, patch, replace } = await fixture(t)
  const bundle = bundles.get(name)
  bundle.rows.reverse()
  assert.equal((await current()).fingerprint, item.fingerprint)
  for (const invalid of ['file:local', 'dsh-other', 'latest extra', '1.0.0', 'dsh-0.3.0&x']) {
    assert.equal((await driver.replace(item, '0.3.0', registry, false, invalid)).outcome, 'stale')
  }
  const entry = entries.get(bundle.rows[0].entryId)
  entry.enabled = true
  assert.equal((await replace()).outcome, 'stale')
  entry.enabled = false
  bundle.source = 'link:local'
  assert.equal((await replace()).outcome, 'stale')
  bundle.source = item.source
  await writeFile(patch, 'changed: true')
  assert.equal((await replace()).outcome, 'stale')
  assert.deepEqual(calls, [])
})

for (const enabled of [true, false]) {
  test(`upgrade and rollback keep the ${enabled ? 'selected' : 'disabled'} bundle and its component switches`, async t => {
    const { driver, item, calls, current, replace } = await fixture(t, enabled)
    assert.equal((await replace()).outcome, 'done')
    const newer = await current()
    assert.equal(newer.enabled, enabled)
    assert.equal(newer.source, `${name}@0.2.1`)
    assert.equal((await driver.replace(newer, item.version, registry, false, 'latest')).outcome, 'done')
    const back = await current()
    assert.equal(back.version, item.version)
    assert.equal(back.source, `${name}@${item.version}`)
    assert.equal(back.enabled, enabled)
    assert.deepEqual(calls, [
      ['remove', name], ['install', `${name}@0.2.1`, { enabled, expected: { name, version: '0.2.1' }, registry, saveExact: true }],
      ['remove', name], ['install', `${name}@0.2.0`, { enabled, expected: { name, version: '0.2.0' }, registry, saveExact: true }],
    ])
  })
}

test('incompatible packages retain their localized title without loading code or following asset links', async t => {
  const { add, current, dir } = await fixture(t)
  const { symlink } = await import('node:fs/promises')
  const entry = await add(name, '0.1.0', true, '^0.1.0', '<0.2.0')
  entry.error = { code: 'incompatible-version' }
  entry.rows = []
  const root = join(dir, 'node_modules', name)
  await mkdir(join(root, 'locale'))
  await writeFile(join(root, 'locale/zh.json'), JSON.stringify({ meta: { title: '会话草稿' } }))
  await symlink(join(dir, 'package.json'), join(root, 'icon.svg'))
  assert.deepEqual((await current()).title, { zh: '会话草稿' })
  assert.equal((await current()).icon, undefined)
})

test('a known incompatible bundle can be repaired without live entries', async t => {
  const { add, current, replace } = await fixture(t)
  const broken = await add(name, '0.1.0', true, '^0.1.0', '<0.2.0')
  broken.error = { code: 'incompatible-version' }
  broken.rows = []
  const old = await current()
  assert.equal(old.compatibility, 'incompatible')
  assert.equal((await replace(old)).outcome, 'done')
  assert.equal((await current()).compatibility, 'compatible')
})

test('recovery refuses existing dependencies, hidden packages, directory remnants and changed preferences', async t => {
  const { replace, item, manager, bundles, deps, dir, sync, patch, calls } = await fixture(t)
  assert.equal((await replace(item, true)).outcome, 'stale')
  await manager.removeBundle(name)
  deps[name] = '^0.2.0'
  await sync()
  assert.equal((await replace(item, true)).outcome, 'stale')
  delete deps[name]
  await sync()
  assert.equal(bundles.size, 0)
  const remnant = join(dir, 'node_modules', name)
  await mkdir(remnant)
  assert.equal((await replace(item, true)).outcome, 'stale')
  await rm(remnant, { recursive: true })
  await writeFile(patch, 'new: true')
  assert.equal((await replace(item, true)).outcome, 'stale')
  assert.deepEqual(calls, [['remove', name]])
})

test('a lost install response with a missing package waits for explicit recovery without a second removal', async t => {
  const { item, manager, calls, replace } = await fixture(t, false)
  const install = manager.installBundle
  manager.installBundle = async () => { throw new Error('lost') }
  assert.equal((await replace()).outcome, 'missing')
  manager.installBundle = install
  assert.equal((await replace(item, true)).outcome, 'done')
  assert.equal((await replace(item, true)).outcome, 'stale')
  assert.deepEqual(calls.map(call => call[0]), ['remove', 'install'])
})

test('a declined target attempts only the previous exact version without script approval', async t => {
  const { item, manager, replace, calls } = await fixture(t)
  manager.installBundle = async (spec, options) => {
    calls.push(['attempt', spec, options])
    return { stage: 'install', application: 'failed', changed: false, pendingBuilds: ['example'] }
  }
  const res = await replace()
  assert.equal(res.outcome, 'missing')
  assert.equal(res.detail, 'allowBuilds: example')
  assert.deepEqual(calls[2], ['attempt', `${name}@${item.version}`, {
    expected: { name, version: item.version }, enabled: true, registry, saveExact: true,
  }])
  assert.equal(calls.length, 3)
})

test('a failed replacement with an intact restored entry reports failure, never success, and preserves sanitized diagnostics', async t => {
  const { item, manager, replace, current } = await fixture(t)
  const install = manager.installBundle
  manager.installBundle = async (spec, options) => spec === `${name}@${item.version}`
    ? install(spec, options)
    : {
      stage: 'install', changed: false, application: 'failed',
      error: { code: 'incompatible-version' },
      packageResult: {
        output: [
          '✓ Lockfile passes supply-chain policies (verified 1s ago)',
          'Progress: resolved 1, reused 0, downloaded 0, added 0',
          'Packages: +1',
          '+',
          'Done in 255ms using pnpm v11.28.5',
          'dsh: installation rejected: @miorin/dsh-session-draft@0.2.0 is installed where @miorin/dsh-session-draft@0.2.1 was expected',
          'Plugin @miorin/dsh-session-draft@0.2.0 is incompatible with dsh 0.4.0-alpha.1 at /Users/alice/tmp/x from https://user:secret@registry.example/',
          'dsh: restored package.json, pnpm-lock.yaml, and node_modules.',
        ].join('\n'),
      },
    }
  const res = await replace()
  assert.equal(res.outcome, 'failed')
  assert.match(res.detail, /installation rejected/)
  assert.match(res.detail, /incompatible/)
  assert.doesNotMatch(res.detail, /Lockfile passes|Progress:|Done in|restored package\.json|\/Users\/alice|secret/)
  assert.match(res.detail, /<local-path>/)
  assert.match(res.detail, /https:\/\/registry\.example\//)
  const restored = await current()
  assert.equal(restored.version, item.version)
  assert.equal(restored.source, `${name}@${item.version}`)
})

test('no-HMR refusal allows an in-place install and reports the required restart', async t => {
  const { manager, replace } = await fixture(t)
  manager.removeBundle = async () => ({ changed: false, application: 'failed', error: { code: 'stop-profile' } })
  const install = manager.installBundle
  manager.installBundle = async (...args) => ({ ...await install(...args), application: 'restart-required' })
  assert.equal((await replace()).outcome, 'restart')
})

for (const changed of ['component', 'bundle', 'registry', 'version', 'preferences', 'response']) {
  test(`installation success needs readback when ${changed} changes`, async t => {
    const { manager, replace, entries, bundles, patch } = await fixture(t)
    const install = manager.installBundle
    manager.installBundle = async (...args) => {
      const result = await install(...args)
      if (changed === 'component') entries.values().next().value.enabled = false
      if (changed === 'bundle') bundles.get(name).enabled = false
      if (changed === 'registry') result.registries.push('https://mirror.example/')
      if (changed === 'version') bundles.get(name).version = '0.2.2'
      if (changed === 'preferences') await writeFile(patch, 'new: true')
      if (changed === 'response') throw new Error('lost reply after install')
      return result
    }
    assert.equal((await replace()).outcome, 'verify')
  })
}
