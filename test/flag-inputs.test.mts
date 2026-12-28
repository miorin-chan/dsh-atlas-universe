import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import test, { type TestContext } from 'node:test'
import { readPluginFlags } from '../scripts/discovery-inputs.mts'

const text = { en: 'Change', zh: '变化', ja: '変更', de: 'Änderung', es: 'Cambio', fr: 'Changement', pt: 'Mudança', ru: 'Изменение' }
const flags = { workflowImpact: text }

function workspace(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'atlas-flags-'))
  t.after(() => {
    assert.equal(dirname(root), resolve(tmpdir()))
    assert.match(basename(root), /^atlas-flags-\w{6}$/)
    rmSync(root, { recursive: true })
  })
  function plugin(dir: string, name = `@miorin/${dir}`) {
    mkdirSync(join(root, dir, 'atlas'), { recursive: true })
    writeFileSync(join(root, dir, 'package.json'), JSON.stringify({ name }))
    const items = [{ id: 'detail', control: 'detail', title: text }]
    return (fields: object) => writeFileSync(join(root, dir, 'atlas/settings.json'), JSON.stringify({
      version: 1, owner: name, items, ...fields,
    }))
  }
  return { root, plugin }
}

test('collect only package flags from settings, independent of catalog membership and in stable order', t => {
  const { root, plugin } = workspace(t)
  plugin('dsh-zulu')({ flags, preferences: [{ id: 'mode', scope: 'device', values: [true, false] }] })
  plugin('dsh-silent')
  plugin('dsh-ordinary')({})
  plugin('dsh-empty')({ flags: {} })
  const other = { workflowImpact: { ...text, zh: '另一条说明' }, experimental: true }
  plugin('dsh-alpha')({ flags: other })
  plugin('dsh-beta')({ flags: { experimental: true, platforms: ['mobile', 'linux'] } })
  assert.deepEqual([...readPluginFlags(root)], [['alpha', other], ['beta', { experimental: true, platforms: ['mobile', 'linux'] }], ['zulu', flags]])
})

test('reject flags under the wrong package identity', t => {
  const { root, plugin } = workspace(t)
  plugin('dsh-sample', '@other/dsh-sample')({ flags })
  assert.throws(() => readPluginFlags(root), /Wrong package.*dsh-sample/)
})

test('report the source file and the invalid field instead of falling back to another language', t => {
  const { root, plugin } = workspace(t)
  const save = plugin('dsh-sample')
  for (const [field, data] of [
    ['version', { flags, version: 2 }],
    ['owner', { flags, owner: '@miorin/dsh-another' }],
    ['flags', { flags: true }],
    ['unknown', { flags: { unknown: text } }],
    ['experimental', { flags: { experimental: false } }],
    ['experimental', { flags: { ...flags, experimental: 'true' } }],
    ['platforms', { flags: { platforms: 'mobile' } }],
    ['platforms', { flags: { platforms: [] } }],
    ['platforms', { flags: { platforms: ['ios'] } }],
    ['platforms', { flags: { platforms: ['macos', 'macos'] } }],
    ['platforms', { flags: { platforms: ['windows', 'macos'] } }],
    ['workflowImpact', { flags: { workflowImpact: true } }],
    ['fr', { flags: { workflowImpact: { ...text, fr: undefined } } }],
    ['zh', { flags: { workflowImpact: { ...text, zh: ' \n' } } }],
    ['ja', { flags: { workflowImpact: { ...text, ja: 1 } } }],
    ['ru', { flags: { workflowImpact: { ...text, ru: text.en } } }],
    ['it', { flags: { workflowImpact: { ...text, it: 'Cambio' } } }],
  ] as const) {
    save(data)
    assert.throws(() => readPluginFlags(root), (error: Error) => {
      assert.ok(error.message.includes(join(root, 'dsh-sample/atlas/settings.json')))
      assert.match(error.message, new RegExp(`\\b${field}\\b`))
      return true
    })
  }
})
