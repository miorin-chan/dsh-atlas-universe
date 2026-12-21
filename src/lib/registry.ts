import semver from 'semver'
import type { Compatibility } from './protocol.js'

type Fields = Record<string, unknown>

function record(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function matches(runtime: string, range: string): boolean {
  return range.trim() !== '' && semver.satisfies(runtime, range, { includePrerelease: true })
}

/** Match DSH's declared requirements, independent of local version exemptions. */
export function compatibility(manifest: unknown, runtime: string): { compatibility: Compatibility, requirements?: string } {
  if (!record(manifest) || !semver.valid(runtime)) return { compatibility: 'unknown' }
  if (Object.hasOwn(manifest, 'engines')) {
    const engines = manifest.engines
    if (!record(engines)) return { compatibility: 'unknown' }
    if (Object.hasOwn(engines, 'dsh')) {
      const range = engines.dsh
      if (typeof range !== 'string') return { compatibility: 'unknown' }
      return { compatibility: matches(runtime, range) ? 'compatible' : 'incompatible', requirements: range }
    }
  }

  if (!Object.hasOwn(manifest, 'peerDependencies')) return { compatibility: 'compatible' }
  if (!record(manifest.peerDependencies)) return { compatibility: 'unknown' }
  const requirements: string[] = []
  let compatible = true
  for (const [name, range] of Object.entries(manifest.peerDependencies)) {
    if (typeof range !== 'string') return { compatibility: 'unknown' }
    if (name !== '@deepseek-ai/dsh' && !name.startsWith('@deepseek-ai/dsh-')) continue
    requirements.push(`${name} ${range}`)
    if (!['workspace:^', 'workspace:~', 'workspace:*'].includes(range) && !matches(runtime, range)) compatible = false
  }
  if (!requirements.length) return { compatibility: 'compatible' }
  return { compatibility: compatible ? 'compatible' : 'incompatible', requirements: requirements.join(', ') }
}

const maxBytes = 4 * 1024 * 1024

// Check the decoded stream as well as Content-Length (compressed or chunked bodies).
async function metadata(response: Response): Promise<unknown> {
  if (response.status !== 200 || response.redirected || !response.body || Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel()
    throw new Error('Invalid registry response')
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let text = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) throw new Error('Registry response too large')
      text += decoder.decode(value, { stream: true })
    }
    return JSON.parse(text + decoder.decode())
  } finally {
    await reader.cancel().catch(() => {})
  }
}

function candidate(name: string, runtime: string, versions: Fields, version: unknown, onLine: boolean): version is string {
  if (typeof version !== 'string' || semver.valid(version) !== version || !Object.hasOwn(versions, version)) return false
  const manifest = versions[version]
  if (!record(manifest) || manifest.name !== name || manifest.version !== version) return false
  if (!record(manifest.dsh) || !record(manifest.dsh.bundle)) return false
  if (manifest.deprecated !== undefined && manifest.deprecated !== false && manifest.deprecated !== '') return false
  const result = compatibility(manifest, runtime)
  // A matching release-line tag can cover an older, unconstrained manifest.
  // Other tags must have affirmative evidence for this runtime.
  return result.compatibility === 'compatible' && (onLine || result.requirements !== undefined)
}

export async function resolveRelease(name: string, runtime: string, registry: string, signal: AbortSignal): Promise<{ version: string, tag: string } | undefined> {
  signal.throwIfAborted()
  const host = semver.parse(runtime)
  const url = new URL(registry)
  if (!host || !/^@miorin\/dsh-[a-z0-9-]+$/.test(name) || !['https:', 'http:'].includes(url.protocol)
      || url.username || url.password || url.search || url.hash) throw new Error('Invalid registry request')
  url.pathname = `${url.pathname.replace(/\/$/, '')}/${name.replace('/', '%2f')}`
  const abort = AbortSignal.any([signal, AbortSignal.timeout(10_000)])
  const response = await fetch(url, {
    signal: abort, redirect: 'error', credentials: 'omit', headers: { accept: 'application/json' },
  })
  const data = await metadata(response)
  abort.throwIfAborted()
  if (!record(data) || data.name !== name || !record(data.versions) || !record(data['dist-tags'])) {
    throw new Error('Invalid registry metadata')
  }
  const tags = data['dist-tags']
  const line = `dsh-${host.major}.${host.minor}${host.major === 0 ? `.${host.patch}` : ''}`
  const recommended = tags[line]
  if (candidate(name, runtime, data.versions, recommended, true)) return { version: recommended, tag: line }

  // Only consider active release tags. Superseded historical manifests can lack upper bounds.
  const tagged = new Map<string, string>()
  for (const [tag, version] of Object.entries(tags)) {
    if (tag !== 'latest' && !/^dsh-(?:0\.\d+\.\d+|[1-9]\d*\.\d+)$/.test(tag)) continue
    if (typeof version !== 'string' || version === recommended) continue
    // Preserve a release-line selector when latest points at the same package.
    const previous = tagged.get(version)
    if (previous === undefined || previous === 'latest' || (tag !== 'latest' && tag < previous)) tagged.set(version, tag)
  }
  const { versions } = data
  const sorted = [...tagged].filter(([version]) => candidate(name, runtime, versions, version, false))
    .map(([version, tag]) => ({ version, tag }))
    .sort((a, b) => semver.rcompare(a.version, b.version))
  if (!host.prerelease.length) return sorted.find(item => !semver.prerelease(item.version)) ?? sorted[0]
  return sorted[0]
}

export async function resolveTarget(name: string, runtime: string, registry: string, signal: AbortSignal): Promise<string | undefined> {
  return (await resolveRelease(name, runtime, registry, signal))?.version
}
