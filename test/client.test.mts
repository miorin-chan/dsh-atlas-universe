import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { act, create } from 'react-test-renderer'

let registration
globalThis.IS_REACT_ACT_ENVIRONMENT = true
globalThis.window = { __ModuleLoader__: { load(entry) { registration = entry } } }
await import('../client.js')
const plugin = registration.factory(createRequire(import.meta.url))
const pkg = '@miorin/dsh-atlas-universe'
const row = (name, extra = {}) => ({ name, title: { en: name, zh: name }, source: 'npm', version: '1.0.0', enabled: true, compatibility: 'compatible', ...extra })
const base = {
  runtime: '0.3.0-rc.4', phase: 'idle', steps: [], members: [
    row('list', { compatibility: 'incompatible', icon: 'data:image/svg+xml;base64,AQ==' }),
    row('history', { compatibility: 'incompatible', icon: 'https://example.invalid/image.svg' }),
    row('draft', { enabled: false }), row('brand', { skip: 'pinned' }), row('hub', { skip: 'local' }), row('jobs'),
    row(pkg, { skip: 'self' }),
  ],
}
const checked = { ...base, members: base.members.map((m, index) => index < 3 ? {
  ...m, check: 'change', ticket: m.name + '-plan', target: index === 1 ? '0.9.1' : '1.1.0', direction: index === 1 ? 'rollback' : 'upgrade', checkedAt: 1600000000000,
} : index === 5 ? { ...m, check: 'error' } : m) }
const active = (phase, snapshot = base) => ({ ...snapshot, phase, progress: { total: 4, completed: 1, stopping: false } })
function text(node) { return typeof node === 'string' ? node : node.children?.map(text).join('') ?? '' }

function mount(context, initial = base) {
  const requests = [], replies = [], effects = [], slots = new Map(), events = new Map(), opened = []
  let labels, api, tree
  const language = { active: 'zh' }
  const ctx = {
    effect(fn) { effects.push(fn()) },
    on(event, fn) { events.set(event, fn) },
    inject(_deps, fn) { fn(ctx) },
    provide(key, value) { assert.equal(key, 'atlasUniverse'); api = value },
    remote: { $on(event, fn) { events.set(event, fn); return () => events.delete(event) } },
    locale: {
      register(_key, value) { labels = value; return () => { labels = undefined } },
      bind() { return (key, args = {}) => labels[language.active][key].replace(/\{(\w+)\}/g, (_, name) => args[name]) },
      getSnapshot: () => language, subscribe: () => () => {},
    },
    slots: {
      inject(_name, fn) { return fn() },
      register(options, component) { slots.set(options.name, { options, component }); return () => slots.delete(options.name) },
    },
    pluginNavigation: { openBundle: name => opened.push(name) },
  }
  const transport = globalThis.__DSH_TRANSPORT__
  globalThis.__DSH_TRANSPORT__ = { async fetch(route, options) {
    requests.push({ route, ...JSON.parse(options.body) })
    const response = replies.length ? replies.shift() : initial
    if (response instanceof Error) throw response
    return Response.json(await response)
  } }
  plugin.apply(ctx)
  const all = type => tree.root.findAllByType(type)
  const button = label => {
    const match = all('button').find(item => text(item).includes(label))
    assert.ok(match, `Missing button: ${label}`)
    return match
  }
  const click = async label => {
    const target = button(label)
    assert.ok(!target.props.disabled, label)
    await act(async () => { target.props.onClick() })
  }
  const toggle = async index => {
    const input = all('input')[index]
    await act(async () => input.props.onChange({ target: { checked: !input.props.checked } }))
  }
  async function render(mode = 'plugins.tab', allow = () => true) {
    const Panel = slots.get(mode).component
    await act(async () => { tree = create(h(Panel, { ...(mode === 'plugins.tab' ? { openPackage: ctx.pluginNavigation.openBundle } : { view: 'page' }), useRemoteAccess: allow })) })
  }
  const dispose = async () => {
    await act(async () => { tree?.unmount() })
    while (effects.length) effects.pop()?.()
    globalThis.__DSH_TRANSPORT__ = transport
  }
  context.after(dispose)
  return { render, dispose, requests, replies, api, all, click, toggle, button, slots, events, opened, language,
    labels: () => labels, content: () => text(tree.root) }
}

test('native tab, package navigation and all eight complete dictionaries dispose cleanly', async context => {
  assert.equal(registration.id, pkg)
  const ui = mount(context)
  const { options } = ui.slots.get('plugins.tab')
  assert.equal(options.id, 'dsh-atlas-universe')
  assert.equal(ui.slots.get('plugins.bundle.config').options.key, pkg)
  assert.equal(options.label(), '万物')
  ui.language.active = 'en'
  assert.equal(options.label(), 'Universe')
  assert.equal(Object.keys(ui.labels()).length, 8)
  for (const dict of Object.values(ui.labels())) {
    assert.deepEqual(Object.keys(dict).sort(), Object.keys(ui.labels().en).sort())
    for (const [key, label] of Object.entries(dict)) {
      assert.ok(label.trim())
      assert.deepEqual(label.match(/\{\w+\}/g), ui.labels().en[key].match(/\{\w+\}/g))
    }
  }
  assert.deepEqual(ui.requests, [])
  ui.api.open('draft')
  assert.deepEqual(ui.opened, [pkg])
  await ui.render('plugins.bundle.config')
  assert.match(ui.content(), /View plugin details/)
  await ui.click('View plugin details')
  assert.deepEqual(ui.opened, [pkg, 'draft'])
  assert.equal(ui.requests.length, 1)
  assert.equal(ui.api.getSnapshot().members.length, 7)
  await ui.dispose()
  assert.equal(ui.slots.size, 0)
  assert.ok(!ui.labels())
  assert.equal(ui.api.getSnapshot(), undefined)
  await ui.api.refresh()
  assert.equal(ui.requests.length, 1)
})

test('idle, check, stop and polling only until idle, no remote icon loads or skipped actions', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const ui = mount(context)
  await ui.render()
  assert.match(ui.content(), /已安装 6 个系列插件/)
  assert.equal(ui.all('img').length, 1)
  assert.deepEqual(ui.requests, [{ route: '/api/dsh-atlas-universe', action: 'snapshot' }])
  await ui.click('已跳过')
  assert.match(ui.content(), /已固定版本/)
  assert.match(ui.content(), /本地链接/)
  await ui.click('brand')
  assert.ok(!ui.content().includes('检查此插件'))
  ui.replies.push(active('checking'), active('checking'), { ...active('checking'), progress: { total: 4, completed: 3, stopping: true } }, checked)
  await ui.click('检查版本')
  assert.equal(ui.all('progress').length, 1)
  await act(async () => context.mock.timers.tick(500))
  await ui.click('停止检查')
  assert.ok(ui.button('正在停止').props.disabled)
  await act(async () => context.mock.timers.tick(500))
  assert.equal(ui.all('progress').length, 0)
  assert.match(ui.content(), /查询失败/)
  await act(async () => context.mock.timers.tick(5000))
  assert.deepEqual(ui.requests.map(r => r.action), ['snapshot', 'check', 'snapshot', 'stop', 'snapshot'])
})

test('review preserves choices, upgrades exclude rollback, consent resets on cancel and apply polls to a partial result', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const ui = mount(context, checked)
  await ui.render()
  const selection = () => ui.all('input').map(node => node.props.checked)
  assert.deepEqual(selection(), [true, false, false])
  await ui.click('选择全部升级')
  assert.deepEqual(selection(), [true, false, true])
  await ui.toggle(1)
  await ui.click('查看更改')
  assert.ok(ui.button('应用 3 项').props.disabled)
  await act(async () => ui.button('应用 3 项').props.onClick())
  assert.equal(ui.requests.length, 1)
  await ui.toggle(3)
  await ui.click('取消')
  assert.deepEqual(selection(), [true, true, true])
  await ui.click('查看更改')
  assert.ok(ui.button('应用 3 项').props.disabled)
  await ui.toggle(3)
  const steps = ['done', 'failed', 'pending'].map((outcome, i) => ({ ...checked.members[i], from: '1.0.0', to: checked.members[i].target, outcome }))
  ui.replies.push(active('applying', { ...base, steps }), { ...base, steps }, base)
  await ui.click('应用 3 项')
  assert.deepEqual(ui.requests.at(-1).tickets, ['list-plan', 'history-plan', 'draft-plan'])
  assert.ok(ui.requests.at(-1).confirmRollback)
  assert.ok(ui.button('停止后续操作'))
  await act(async () => context.mock.timers.tick(500))
  assert.match(ui.content(), /已完成 1 项/)
  assert.match(ui.content(), /执行失败/)
  assert.match(ui.content(), /尚未执行/)
  assert.match(ui.content(), /请重新检查/)
  await ui.click('返回列表核对未完成项')
  assert.equal(ui.requests.at(-1).action, 'dismiss')
  assert.ok(!ui.content().includes('本次变更'))
})

test('recovery requires a named check, deliberate selection and explicit reinstall approval', async context => {
  const m = row('missing', { recovery: true, compatibility: 'unknown' })
  const ui = mount(context, { ...base, members: [m] })
  await ui.render()
  assert.equal(ui.all('input').length, 0)
  ui.replies.push({ ...base, members: [{ ...m, check: 'change', direction: 'restore', ticket: 'restore-me', target: '1.2.3' }] })
  await ui.click('核对恢复版本')
  assert.equal(ui.requests.at(-1).name, 'missing')
  assert.equal(ui.all('input')[0].props.checked, false)
  await ui.toggle(0)
  await ui.click('查看更改')
  assert.ok(ui.button('应用 1 项').props.disabled)
  await ui.toggle(1)
  await ui.click('应用 1 项')
  assert.deepEqual(ui.requests.at(-1).tickets, ['restore-me'])
  assert.equal(ui.requests.at(-1).confirmRollback, true)
})

test('single check, invalidation and transport errors never send a stale or repeated write', async context => {
  const ui = mount(context, checked)
  await ui.render()
  await ui.click('重试')
  assert.equal(ui.requests.at(-1).name, 'jobs')
  await ui.click('查看更改')
  ui.replies.push({ ...checked, members: [...checked.members, row('another')] })
  await act(async () => ui.events.get('plugin-manager/changed')())
  assert.equal(ui.all('dialog').length, 1)
  assert.equal(ui.button('应用 1 项').props.disabled, false)
  ui.replies.push({ ...base, error: 'stale' })
  await act(async () => ui.events.get('plugin-manager/changed')())
  assert.equal(ui.all('dialog').length, 0)
  assert.match(ui.content(), /插件状态已变化/)
  ui.replies.push(new Error('offline'))
  await act(async () => ui.api.refresh())
  assert.equal(ui.api.getSnapshot(), undefined)
  assert.match(ui.content(), /无法核实当前状态/)
  assert.ok(!ui.requests.some(r => r.action === 'apply'))
})

test('read-only access never exposes a version write or bulk selection', async context => {
  const ui = mount(context, checked)
  await ui.render('plugins.tab', key => key === 'pluginManager/listBundles')
  assert.equal(ui.all('input').length, 0)
  assert.match(ui.content(), /当前无法调整版本/)
  assert.ok(!ui.content().includes('查看更改'))
})

test('all linked members are visible without expanding a group or offering a useless check', async context => {
  const ui = mount(context, { ...base, members: [row('linked', { skip: 'local' })] })
  await ui.render()
  assert.match(ui.content(), /本地链接/)
  assert.ok(!ui.content().includes('检查版本'))
  assert.equal(ui.requests.length, 1)
})

test('retry a failed lookup beside retained results and focus an already processed plugin from Profile', async context => {
  const steps = [{ name: 'list', from: '1.0.0', to: '1.1.0', direction: 'upgrade', outcome: 'restart' }]
  const ui = mount(context, { ...checked, steps })
  ui.api.open('list')
  await ui.render('plugins.bundle.config')
  assert.match(ui.content(), /重启 DSH 后生效/)
  assert.match(ui.content(), /查看插件详情/)
  ui.replies.push({ ...checked, steps, members: checked.members.map(m => m.name === 'jobs' ? { ...m, check: 'aligned' } : m) })
  await ui.click('重试')
  assert.equal(ui.requests.at(-1).name, 'jobs')
  assert.match(ui.content(), /已完成 1 项/)
  assert.ok(!ui.content().includes('查询失败'))
  assert.equal(ui.all('input').length, 0)
})

test('a lost apply response triggers a read only and disposal stops the active poll', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const ui = mount(context, checked)
  await ui.render()
  await ui.click('查看更改')
  ui.replies.push(new Error('lost'), active('applying'))
  await ui.click('应用 1 项')
  assert.deepEqual(ui.requests.at(-1).tickets, ['list-plan'])
  assert.equal(ui.requests.at(-1).confirmRollback, false)
  await act(async () => context.mock.timers.tick(1001))
  assert.deepEqual(ui.requests.map(r => r.action), ['snapshot', 'apply', 'snapshot'])
  await ui.dispose()
  await act(async () => context.mock.timers.tick(10000))
  assert.equal(ui.requests.length, 3)
})
