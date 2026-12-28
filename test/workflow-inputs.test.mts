import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import test, { type TestContext } from 'node:test'
import { readWorkflows } from '../scripts/discovery-inputs.mts'

const text = { en: 'Change', zh: '变化', ja: '変更', de: 'Änderung', es: 'Cambio', fr: 'Changement', pt: 'Mudança', ru: 'Изменение' }
const declaration = { version: 1, text }

function workspace(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'atlas-workflow-'))
  t.after(() => {
    assert.equal(dirname(root), resolve(tmpdir()))
    assert.match(basename(root), /^atlas-workflow-\w{6}$/)
    rmSync(root, { recursive: true })
  })
  function plugin(dir: string, name = `@miorin/${dir}`) {
    mkdirSync(join(root, dir, 'atlas'), { recursive: true })
    writeFileSync(join(root, dir, 'package.json'), JSON.stringify({ name }))
    return (value: unknown) => writeFileSync(join(root, dir, 'atlas/workflow.json'), JSON.stringify(value))
  }
  return { root, plugin }
}

test('collect only declared notices in stable order, including plugins without settings or membership', t => {
  const { root, plugin } = workspace(t)
  plugin('dsh-zulu')(declaration)
  plugin('dsh-silent')
  plugin('dsh-alpha')({ version: 1, text: { ...text, zh: '另一条说明' } })
  assert.deepEqual([...readWorkflows(root)], [['alpha', { ...text, zh: '另一条说明' }], ['zulu', text]])
})

test('reject a notice under the wrong package identity', t => {
  const { root, plugin } = workspace(t)
  plugin('dsh-sample', '@other/dsh-sample')(declaration)
  assert.throws(() => readWorkflows(root), /Wrong package.*dsh-sample/)
})

test('report the source file and the invalid field instead of falling back to another language', t => {
  const { root, plugin } = workspace(t)
  const save = plugin('dsh-sample')
  for (const [field, data] of [
    ['version', { ...declaration, version: 2 }],
    ['owner', { ...declaration, owner: 'another' }],
    ['fr', { ...declaration, text: { ...text, fr: undefined } }],
    ['zh', { ...declaration, text: { ...text, zh: ' \n' } }],
    ['ja', { ...declaration, text: { ...text, ja: 1 } }],
    ['ru', { ...declaration, text: { ...text, ru: text.en } }],
    ['it', { ...declaration, text: { ...text, it: 'Cambio' } }],
  ] as const) {
    save(data)
    assert.throws(() => readWorkflows(root), (error: Error) => {
      assert.ok(error.message.includes(join(root, 'dsh-sample/atlas/workflow.json')))
      assert.match(error.message, new RegExp(`\\b${field}\\b`))
      return true
    })
  }
})
