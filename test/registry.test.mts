import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { compatibility, resolveRelease, resolveTarget } from '../lib/registry.js'

const name = '@miorin/dsh-session-draft'
const runtime = '0.3.0-rc.4'
const registry = 'https://packages.example.test/npm'
const signal = new AbortController().signal
const line = 'dsh-0.3.0'
const peer = '@deepseek-ai/dsh-client-ui'

test('own engines.dsh takes precedence over peers and checks the full prerelease version', () => {
  const manifest = { engines: { dsh: '>=0.3.0-rc.2 <0.3.1-0' }, peerDependencies: { [peer]: 42 } }
  assert.deepEqual(compatibility(manifest, runtime), { compatibility: 'compatible', requirements: manifest.engines.dsh })
  assert.equal(compatibility(manifest, '0.3.0-alpha.1').compatibility, 'incompatible')
  for (const dsh of ['>=0.3.0', '', ' ', 'invalid', 'workspace:*', 'workspace:~', 'workspace:^']) {
    assert.equal(compatibility({ engines: { dsh } }, runtime).compatibility, 'incompatible', dsh)
  }
  assert.equal(compatibility({ engines: { dsh: '>=0.2.0 <0.4.0' } }, runtime).compatibility, 'compatible')
  assert.deepEqual(compatibility(Object.create({ engines: { dsh: '>=9' } }), runtime), { compatibility: 'compatible' })
})

test('all DSH peers must match, workspace shorthand applies only to peers', () => {
  for (const range of ['workspace:^', 'workspace:~', 'workspace:*']) {
    const peerDependencies = { [peer]: range, '@deepseek-ai/dsh': '>=0.2.0', react: 'invalid' }
    const result = compatibility({ engines: { node: '>=22' }, peerDependencies }, runtime)
    assert.equal(result.compatibility, 'compatible')
    assert.ok(result.requirements.includes(peer))
    assert.equal(compatibility({ peerDependencies: { ...peerDependencies, [peer]: 'workspace:9' } }, runtime).compatibility, 'incompatible')
    assert.equal(compatibility({ peerDependencies: { ...peerDependencies, '@deepseek-ai/dsh': '' } }, runtime).compatibility, 'incompatible')
  }
  assert.deepEqual(compatibility({ peerDependencies: { '@deepseek-ai/dshx': '>=9' } }, runtime), { compatibility: 'compatible' })
})

test('malformed manifests and invalid runtime cannot establish compatibility', () => {
  for (const manifest of [null, [], { engines: null }, { engines: { dsh: 1 } }, { peerDependencies: [] }, { peerDependencies: { react: 42 } }]) {
    assert.deepEqual(compatibility(manifest, runtime), { compatibility: 'unknown' })
  }
  assert.deepEqual(compatibility({}, 'bad'), { compatibility: 'unknown' })
})

function entry(version: string, fields: object = {}) {
  return { name, version, dsh: { bundle: { patch: './cordis.patch.yml' } }, ...fields }
}

function lookup(t: TestContext, versions: object, tags: object, host = runtime) {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ name, versions, 'dist-tags': tags }))
  return resolveTarget(name, host, registry, signal)
}

test('prioritize a valid DSH release tag over a higher latest, including rollback candidates', async t => {
  const versions = { '0.1.0': entry('0.1.0'), '0.2.0': entry('0.2.0', { engines: { dsh: '*' } }) }
  assert.equal(await lookup(t, versions, { [line]: '0.1.0', latest: '0.2.0' }), '0.1.0')
  assert.equal(await lookup(t, versions, { 'dsh-1.5': '0.1.0', latest: '0.2.0' }, '1.5.2'), '0.1.0')
  assert.equal(await lookup(t, versions, { 'dsh-0.3': '0.1.0', latest: '0.2.0' }), '0.2.0')
})

test('preserve the release selector when latest shares its version, regardless of tag order', async t => {
  const version = '0.1.0'
  const versions = { [version]: entry(version, { engines: { dsh: '>=0.2.0' } }) }
  const tags: Record<string, string> = {}
  t.mock.method(globalThis, 'fetch', async () => Response.json({ name, versions, 'dist-tags': tags }))
  assert.equal(await resolveRelease(name, runtime, registry, signal), undefined)
  tags.latest = version
  assert.deepEqual(await resolveRelease(name, runtime, registry, signal), { version, tag: 'latest' })
  tags['dsh-0.2.3'] = version
  assert.deepEqual(await resolveRelease(name, runtime, registry, signal), { version, tag: 'dsh-0.2.3' })
  delete tags.latest
  tags.latest = version
  assert.deepEqual(await resolveRelease(name, runtime, registry, signal), { version, tag: 'dsh-0.2.3' })
  tags[line] = version
  assert.deepEqual(await resolveRelease(name, runtime, registry, signal), { version, tag: line })
})

test('fallback requires an active release tag and explicit compatible requirements', async t => {
  const versions = {
    '0.1.0': entry('0.1.0', { peerDependencies: { [peer]: '>=0.2.0' } }),
    '0.2.0': entry('0.2.0', { engines: { dsh: '>=0.4.0' } }),
    '0.3.0': entry('0.3.0', { engines: { dsh: '*' } }),
    '0.4.0': entry('0.4.0'),
  }
  const tags = { [line]: '0.2.0', beta: '0.3.0', latest: '0.4.0' }
  assert.equal(await lookup(t, versions, tags), undefined)
  assert.equal(await lookup(t, versions, { ...tags, 'dsh-0.2.3': '0.1.0' }), '0.1.0')
  assert.equal(await lookup(t, versions, { latest: '0.2.0' }), undefined)
})

test('stable DSH prefers stable fallback releases and compares versions numerically', async t => {
  const versions = Object.fromEntries(['0.2.0', '0.10.0', '0.11.0-beta.1'].map(v => [v, entry(v, { engines: { dsh: '*' } })]))
  const tags = { latest: '0.11.0-beta.1', 'dsh-0.2.3': '0.10.0', 'dsh-0.2.2': '0.2.0' }
  assert.equal(await lookup(t, versions, tags, '0.3.0'), '0.10.0')
  assert.equal(await lookup(t, versions, tags), '0.11.0-beta.1')
})

test('never offer an unverified, malformed, non-bundle or deprecated target even on the right line', async t => {
  for (const fields of [{ name: '@other/pkg' }, { version: '1.0.1' }, { deprecated: 'retired' }, { deprecated: true },
    { engines: { dsh: 123 } }, { dsh: {} }, { dsh: { bundle: [] } }, { dsh: null }]) {
    assert.equal(await lookup(t, { '1.0.0': entry('1.0.0', fields) }, { [line]: '1.0.0' }), undefined)
  }
  assert.equal(await lookup(t, { 'v1.0.0': entry('v1.0.0') }, { [line]: 'v1.0.0' }), undefined)
  assert.equal(await lookup(t, {}, { [line]: '9.0.0' }), undefined)
})

test('only the authorized registry path is queried, with no redirects, credentials or fallback', async t => {
  const request = t.mock.method(globalThis, 'fetch', async (url: URL, options: RequestInit) => {
    assert.equal(String(url), `${registry}/@miorin%2fdsh-session-draft`)
    assert.equal(options.redirect, 'error')
    assert.equal(options.credentials, 'omit')
    assert.ok(options.signal instanceof AbortSignal)
    throw new Error('network failure')
  })
  for (const base of ['file:///path', 'https://a:b@host.test/', `${registry}?other`, `${registry}#fragment`]) {
    await assert.rejects(resolveTarget(name, runtime, base, signal), /Invalid registry request/)
  }
  await assert.rejects(resolveTarget('../other', runtime, registry, signal), /Invalid registry request/)
  await assert.rejects(resolveTarget(name, runtime, registry, AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(request.mock.callCount(), 0)
  await assert.rejects(resolveTarget(name, runtime, `${registry}/`, signal), /network failure/)
  assert.equal(request.mock.callCount(), 1)
})

test('HTTP failures, redirects and malformed responses remain query errors', async t => {
  for (const [response, expected] of [
    [new Response('', { status: 404 }), /Invalid registry response/],
    [Response.redirect('https://other.test/'), /Invalid registry response/],
    [new Response('{'), SyntaxError],
    [Response.json({ name, versions: [] }), /Invalid registry metadata/],
    [Response.json({ name: '@other/pkg', versions: {}, 'dist-tags': {} }), /Invalid registry metadata/],
    [new Response('x', { headers: { 'content-length': '100000000' } }), /Invalid registry response/],
  ] as const) {
    t.mock.method(globalThis, 'fetch', async () => response)
    await assert.rejects(resolveTarget(name, runtime, registry, signal), expected)
  }
})

test('limit bytes on a streamed body even without Content-Length and cancel the stream', async t => {
  let cancelled = false
  const response = new Response(new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(1024 * 1024)) },
    cancel() { cancelled = true },
  }))
  t.mock.method(globalThis, 'fetch', async () => response)
  await assert.rejects(resolveTarget(name, runtime, registry, signal), /Registry response too large/)
  assert.equal(cancelled, true)
})

test('caller cancellation and the request deadline both terminate a running query', async t => {
  const timeout = new AbortController()
  t.mock.method(AbortSignal, 'timeout', (duration: number) => {
    assert.ok(duration > 0 && duration <= 15000)
    return timeout.signal
  })
  t.mock.method(globalThis, 'fetch', (_url: URL, options: RequestInit) => new Promise((_resolve, reject) => {
    options.signal!.addEventListener('abort', () => reject(options.signal!.reason), { once: true })
  }))
  for (const controller of [new AbortController(), timeout]) {
    const pending = resolveTarget(name, runtime, registry, controller === timeout ? signal : controller.signal)
    controller.abort(new Error('stopped'))
    await assert.rejects(pending, /stopped/)
  }
})
