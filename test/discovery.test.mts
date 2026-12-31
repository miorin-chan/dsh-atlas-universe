import assert from 'node:assert/strict'
import test from 'node:test'
import { members, protectedServices } from '../lib/catalog.js'
import { discover, matches } from '../lib/discovery.js'
import { workflowText } from '../lib/discovery-data.js'
import { isExperimental, isFlagged, workflowId } from '../lib/package-flags.js'
import { experimentalIds, platformIds, workflowIds } from '../lib/flag-ids.js'
import { experimentalLabel, platformLabel, workflowNotice } from '../lib/workflow-notes.js'

const languages = ['en', 'zh', 'ja', 'de', 'es', 'fr', 'pt', 'ru']
const get = (language: string, id: string) => {
  const entry = discover(language).find(row => row.name === `@miorin/dsh-${id}`)
  assert.ok(entry, `${language}: ${id}`)
  return entry
}

test('each language covers the exact reviewed catalog once with localized category names', () => {
  for (const language of languages) {
    const entries = discover(language)
    assert.equal(entries.length, members.size)
    assert.deepEqual(new Set(entries.map(row => row.name)), members)
    assert.equal(new Set(entries.map(row => row.category)).size, 9)
    for (const row of entries) {
      assert.ok(row.title.trim() && row.description.trim() && row.category.trim(), row.name)
      assert.ok(row.surfaces.length >= 1, row.name)
      assert.ok(row.keywords.includes(row.title) && row.keywords.includes(row.description), row.name)
      assert.ok(row.keywords.includes(row.category), row.name)
    }
    assert.doesNotMatch(get(language, 'preview-file-navigation').description, /0\.2\.2-rc\.5/)
    assert.doesNotMatch(get(language, 'atlas-profile').description, /55/)
  }
  assert.equal(get('zh-Hans-CN', 'session-title-history').title, '会话标题历史')
  assert.equal(get('PT_br', 'session-title-history').title, 'Histórico de títulos da sessão')
  assert.equal(get('ja', 'claudelike-ui').title, 'Claude 風 UI スキン')
  assert.match(get('ja', 'claudelike-ui').description, /配色/)
  assert.deepEqual(discover('unknown'), discover('en'))
})

test('tinyasr is discoverable in voice and text processing at the composer', () => {
  const entry = get('zh', 'tinyasr')
  assert.equal(entry.category, '语音与文字处理')
  assert.deepEqual(entry.surfaces, ['composer'])
  assert.ok(matches(entry, '轻量语音'))
})

test('workspace commands is discoverable by task and location with a workflow notice', () => {
  const entry = get('zh', 'workspace-commands')
  assert.equal(entry.category, '工作区与文件')
  assert.deepEqual(entry.surfaces, ['titlebar', 'right'])
  assert.ok(matches(entry, '项目脚本 pnpm'))
  assert.equal(workflowId(entry.name), 'workspace-commands')
  assert.match(workflowNotice('workspace-commands', 'zh').text, /沙箱外/)
})

test('utility bundles cover their component locations without promoting opt-in notices', () => {
  const mobile = get('zh', 'mobile-utilities'), plugins = get('zh', 'plugin-utilities')
  assert.equal(mobile.category, '快捷键与触控')
  assert.deepEqual(mobile.surfaces, ['mobile', 'composer'])
  assert.equal(workflowId(mobile.name), undefined, 'opt-in composer notices apply only to their rows')
  assert.equal(plugins.category, '插件管理')
  assert.deepEqual(plugins.surfaces, ['pages', 'none'])
})

test('workflow notices follow exact package names independently of version management in every locale', () => {
  const fbcc = '@miorin/dsh-file-based-context-continuation'
  assert.ok(members.has(fbcc))
  assert.equal(workflowId(fbcc), 'file-based-context-continuation')
  assert.equal(workflowId('@miorin/dsh-subtle-sidebar'), 'subtle-sidebar')
  assert.equal(workflowId('@miorin/dsh-claudelike-ui'), 'claudelike-ui')
  assert.equal(workflowId('@miorin/dsh-watched-sessions'), 'watched-sessions')
  assert.equal(workflowId('@miorin/dsh-reduce-motion'), 'reduce-motion')
  for (const name of ['@other/dsh-subtle-sidebar', '@miorin/dsh-constructor', `${fbcc}@latest`,
    '@miorin/dsh-compact-topbar', '@miorin/dsh-shortcut-swap', '@miorin/dsh-workspace-default-preset']) {
    assert.equal(workflowId(name), undefined)
  }
  assert.deepEqual(Object.keys(workflowText).sort(), workflowIds)
  for (const id of workflowIds) {
    const name = `@miorin/dsh-${id}`
    assert.equal(workflowId(name), id)
    for (const locale of languages) {
      const { label, text } = workflowNotice(id, locale)
      assert.ok(label.trim() && text.trim(), `${name} ${locale}`)
      assert.equal(text, workflowText[id][locale])
    }
    assert.deepEqual(workflowNotice(id, 'ZH_Hant'), workflowNotice(id, 'zh'))
    assert.deepEqual(workflowNotice(id, 'unknown'), workflowNotice(id, 'en'))
  }
})

test('no experimental flags remain after removing the two behavior tree packages from Atlas', () => {
  assert.deepEqual(experimentalIds, [])
  for (const id of ['behavior-tree', 'the-harness']) {
    assert.ok(!members.has(`@miorin/dsh-${id}`))
    assert.ok(!isExperimental(`@miorin/dsh-${id}`))
  }
  assert.ok(!isExperimental('@miorin/dsh-acp-agents'))
})

test('the experimental label matches no member once the experimental behavior tree packages are removed', () => {
  const entries = discover('en')
  for (const language of languages) {
    const label = experimentalLabel[language]
    assert.ok(label.trim())
    assert.deepEqual(entries.filter(row => matches(row, label)).map(row => row.name), [])
  }
})

test('the name of a platform finds the plugins made for it in every language', () => {
  const entries = discover('en')
  for (const platform of ['mobile', 'macos', 'windows', 'linux'] as const) {
    // Flags also cover plugins outside the catalog, which only show up once installed.
    const made = Object.entries(platformIds).filter(([, list]) => (list as readonly string[]).includes(platform))
      .map(([id]) => `@miorin/dsh-${id}`).filter(name => entries.some(row => row.name === name))
    assert.ok(made.length, platform)
    for (const language of languages) {
      const found = entries.filter(row => matches(row, platformLabel[platform][language])).map(row => row.name)
      assert.deepEqual(made.filter(name => !found.includes(name)), [], `${platform} ${language}`)
    }
  }
})

test('the search enhancement points to Universe in every locale', () => {
  for (const language of languages) assert.doesNotMatch(get(language, 'plugin-search').description, /→/)
  assert.match(get('zh', 'plugin-search').description, /万物/)
  assert.match(get('en', 'plugin-search').description, /Universe/)
})

test('every suggestion describes an everyday action, translated and searchable in all languages', () => {
  const selected = discover('en').filter(row => row.suggestion).map(row => row.name)
  assert.ok(selected.length >= 10)
  for (const language of languages) {
    const suggestions = discover(language).filter(row => row.suggestion)
    assert.deepEqual(suggestions.map(row => row.name), selected)
    for (const row of suggestions) {
      assert.ok(row.suggestion.trim())
      assert.notEqual(row.title, row.suggestion)
      assert.doesNotMatch(row.name, /dsh-(?:atlas|plugin)-/)
      assert.ok(!protectedServices.has(row.name))
      assert.ok(!isFlagged(row.name), row.name)
      assert.ok(matches(row, row.suggestion))
    }
  }
  assert.match(get('zh', 'session-draft').suggestion, /未发送/)
  assert.doesNotMatch(get('zh', 'session-draft').suggestion, /保存|恢复/)
})

test('queries match intent, cross-language aliases, descriptions, categories and package identities', () => {
  const entries = discover('en')
  const names = (query: string) => entries.filter(row => matches(row, query)).map(row => row.name)
  assert.deepEqual(names('旧标题'), ['@miorin/dsh-session-title-history'])
  assert.equal(names('草稿')[0], '@miorin/dsh-session-draft')
  assert.equal(names('打开文件')[0], '@miorin/dsh-preview-file-navigation')
  assert.equal(names('打开文件时保留左栏')[0], '@miorin/dsh-aggressive-sidebar')
  assert.equal(names('  ＯＬＤ　Title ')[0], '@miorin/dsh-session-title-history')
  assert.equal(names('セッションのタイトル履歴')[0], '@miorin/dsh-session-title-history')
  assert.equal(names('草稿   pencil')[0], '@miorin/dsh-session-draft')
  assert.deepEqual(names('@MIORIN/dsh-session-draft'), ['@miorin/dsh-session-draft'])
  assert.ok(matches(get('zh', 'sideby-note'), '工作区与文件'))
  assert.equal(names('  ').length, members.size)
  assert.deepEqual(names('草稿 no-such-feature'), [])
  assert.deepEqual(names('[.*]'), [])
})
