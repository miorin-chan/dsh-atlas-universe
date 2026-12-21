import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { act, create } from 'react-test-renderer'

let registration
globalThis.IS_REACT_ACT_ENVIRONMENT = true
globalThis.window = { __ModuleLoader__: { load(entry) { registration = entry } } }
await import('../client.js')
const load = createRequire(import.meta.url)
// Keep each native primitive's contract (labels, roles, callbacks) and drop only its styling.
const primitives = new Proxy({
  Button: ({ variant, size, icon, ...props }) => h('button', props),
  Input: ({ icon, className, ...props }) => h('input', props),
  Tag: ({ tone, ...props }) => h('span', props),
  StateDot: () => null,
  Checkbox: ({ checked, disabled, label, onChange }) => h('label', {},
    h('input', { type: 'checkbox', checked, disabled, onChange: event => onChange(event.target.checked) }), label),
  Modal: ({ title, children, footer, onClose }) => h('dialog', { onCancel: onClose }, title, children, footer),
  SegmentedControl: ({ id, value, options, onChange }) => h('div', { role: 'tablist' }, options.map(option =>
    h('button', { key: option.value, id: `${id}-${option.value}`, role: 'tab', 'aria-selected': option.value === value,
      onClick: () => onChange(option.value) }, option.label))),
}, { get: (known, name) => known[name] ?? 'svg' })
const plugin = registration.factory(id => {
  if (id === '@deepseek-ai/dsh-client-ui-primitives') return primitives
  assert.ok(['react', 'react/jsx-runtime'].includes(id), `unexpected external module ${id}`)
  return load(id)
})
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
  const requests = [], replies = [], effects = [], slots = new Map(), events = new Map(), opened = [], bundles = [], sections = [], pages = []
  const services = new Map()
  function listen(event, fn) {
    const previous = events.get(event)
    events.set(event, () => { previous?.(); fn() })
    return () => previous ? events.set(event, previous) : events.delete(event)
  }
  let labels, api, tree
  const language = { active: 'zh' }
  const ctx = {
    effect(fn) { effects.push(fn()) },
    on: listen,
    inject([key], fn) { services.set(key, value => fn({ get: () => value })) },
    provide(key, value) { assert.equal(key, 'atlasUniverse'); api = value },
    remote: { $on: listen, pluginManager: { async listBundles() { return { ok: true, value: bundles } } } },
    locale: {
      register(_key, value) { labels = value; return () => { labels = undefined } },
      bind() { return (key, args = {}) => labels[language.active][key].replace(/\{(\w+)\}/g, (_, name) => args[name]) },
      getSnapshot: () => language, subscribe: () => () => {},
      resolveText: value => typeof value === 'string' ? value : value[language.active],
    },
    slots: {
      inject(_name, fn) { return fn() },
      register(options, component) { slots.set(options.name, { options, component }); return () => slots.delete(options.name) },
      subscribe: (name, fn) => listen(`slot:${name}`, fn),
      entriesOfSlot: name => name === 'main' ? pages : [],
      entries: name => name === 'settings.section' ? sections.map(id => ({ options: { id } })) : [],
    },
    pluginNavigation: { openBundle: name => opened.push(name), openList: () => opened.push('list') },
  }
  const transport = globalThis.__DSH_TRANSPORT__
  globalThis.__DSH_TRANSPORT__ = { async fetch(route, options) {
    requests.push({ route, ...JSON.parse(options.body) })
    const response = replies.length ? replies.shift() : initial
    if (response instanceof Error) throw response
    return Response.json(await response)
  } }
  plugin.apply(ctx)
  const all = type => type === 'checkbox' ? all('input').filter(node => node.props.type === 'checkbox') : tree.root.findAllByType(type)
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
    const input = all('checkbox')[index]
    await act(async () => input.props.onChange({ target: { checked: !input.props.checked } }))
  }
  async function render(mode = 'plugins.tab', allow = () => true, { node = () => null, factory } = {}) {
    const Panel = slots.get(mode).component
    await act(async () => { tree = create(h(Panel, {
      ...(mode === 'plugins.tab' ? { openPackage: ctx.pluginNavigation.openBundle } : { view: 'page' }),
      ...(factory && { renderFactorySlot: factory }), useRemoteAccess: allow,
    }), { createNodeMock: node }) })
  }
  const unmount = () => act(async () => { tree.unmount() })
  const dispose = async () => {
    await act(async () => { tree?.unmount() })
    while (effects.length) effects.pop()?.()
    globalThis.__DSH_TRANSPORT__ = transport
  }
  context.after(dispose)
  return { render, dispose, requests, replies, api, all, click, toggle, button, slots, events, opened, language, bundles, services, sections, pages, unmount,
    labels: () => labels, content: () => text(tree.root) }
}

test('native tab, package navigation and all eight complete dictionaries dispose cleanly', async context => {
  assert.equal(registration.id, pkg)
  const ui = mount(context)
  const { options } = ui.slots.get('plugins.tab')
  assert.equal(options.id, 'dsh-atlas-universe')
  assert.ok(options.order < -900, 'Universe precedes Modules')
  const overlay = ui.slots.get('shell.overlay').options
  assert.equal(overlay.id, 'miorin.plugin-tab-order')
  assert.equal(overlay.priority, options.order)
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
  assert.match(ui.content(), /已跳过 · 本地链接1/)
  assert.ok(!ui.content().includes('brand'))
  await ui.click('已跳过 · 已固定版本')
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

test('folding keeps content out of reach until its motion ends, and a jump opens without any', async context => {
  const ui = mount(context)
  let motions = []
  const folds = () => ui.all('div').filter(node => node.props.className === 'uv-unfold').map(node => node.props)
  const start = () => { let end; motions = [{ finished: new Promise(resolve => { end = resolve }) }]; return () => act(async () => end()) }
  await ui.render('plugins.tab', undefined, { node: element => element.props.className === 'uv-unfold' ? { getAnimations: () => motions } : null })
  const initial = folds().length
  assert.ok(folds().every(fold => !fold.inert && fold['data-opening'] === undefined), 'the first view is already unfolded')

  const opened = start()
  await ui.click('list')
  assert.equal(folds().filter(fold => fold['data-opening'] === '').length, 1)
  await opened()
  assert.ok(folds().every(fold => fold['data-opening'] === undefined), 'returning from search must not replay the motion')

  const closed = start()
  await ui.click('list')
  assert.equal(folds().filter(fold => fold.inert).length, 1)
  assert.match(ui.content(), /查看插件详情/)
  await closed()
  assert.equal(folds().length, initial)
  assert.ok(!ui.content().includes('查看插件详情'))

  start()
  await ui.click('list')
  await ui.click('list')
  assert.equal(folds().length, initial, 'reversing an unfinished opening leaves nothing behind')

  await act(async () => ui.api.open('brand'))
  const group = ui.all('section').find(node => node.props.className === 'uv-group' && text(node).includes('brand'))
  assert.equal(group.findAllByType('div').find(node => node.props.className === 'uv-unfold').props['data-opening'], undefined,
    'scrolling to a target needs the final height')
})

test('review preserves choices, upgrades exclude rollback, consent resets on cancel and apply polls to a partial result', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const ui = mount(context, checked)
  await ui.render()
  const selection = () => ui.all('checkbox').map(node => node.props.checked)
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
  assert.equal(ui.all('checkbox').length, 0)
  ui.replies.push({ ...base, members: [{ ...m, check: 'change', direction: 'restore', ticket: 'restore-me', target: '1.2.3' }] })
  await ui.click('核对恢复版本')
  assert.equal(ui.requests.at(-1).name, 'missing')
  assert.equal(ui.all('checkbox')[0].props.checked, false)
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
  assert.equal(ui.all('checkbox').length, 0)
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
  assert.equal(ui.all('checkbox').length, 0)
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

const history = '@miorin/dsh-session-title-history'
const draft = '@miorin/dsh-session-draft'
const search = async (ui, value) => {
  const field = ui.all('input').find(node => node.props.type === 'search')
  await act(async () => field.props.onChange({ currentTarget: { value } }))
}

test('offline search finds uninstalled experiences while folded and keeps other DSH plugins outside maintenance', async context => {
  const ui = mount(context, { ...base, members: [row(draft)] })
  ui.bundles.push(...[draft, '@other/dsh-session-draft', pkg].map(name => ({
    name, installed: true, enabled: true, meta: { title: { zh: '草稿' } },
  })))
  await ui.render()
  const visiblePackages = () => ui.all('button').map(node => node.props['data-package']).filter(Boolean)
  assert.deepEqual(visiblePackages(), [])
  await search(ui, '旧标题')
  assert.deepEqual(visiblePackages(), [history])
  await act(async () => ui.all('button').find(node => node.props['data-package'] === history).props.onClick())
  assert.match(text(ui.all('dialog')[0]), /未安装.*@miorin\/dsh-session-title-history.*查询安装版本/)
  await act(async () => ui.all('dialog')[0].props.onCancel())
  assert.equal(ui.all('dialog').length, 0)
  await search(ui, '草稿')
  assert.equal(visiblePackages().filter(name => name === draft).length, 1)
  assert.ok(visiblePackages().includes('@other/dsh-session-draft'))
  await act(async () => ui.all('button').find(node => node.props['data-package'] === '@other/dsh-session-draft').props.onClick())
  assert.deepEqual(ui.opened, ['@other/dsh-session-draft'])
  assert.equal(ui.api.getSnapshot().members.length, 1)
  await search(ui, 'unknown-nonexistent-plugin')
  assert.match(ui.content(), /没有找到匹配/)
  await search(ui, '')
  await ui.click('发现')
  assert.equal(new Set(visiblePackages()).size, 68)
  assert.ok(ui.all('img').every(node => node.props.src.startsWith('data:image/svg+xml,')), 'offline icons only')
  await ui.click('输入与听写')
  assert.equal(visiblePackages().length, 10)
  await ui.unmount()
  await ui.render()
  assert.equal(visiblePackages().length, 10, 'returning from native details keeps the view and its filter')
  await ui.click('全部')
  assert.equal(visiblePackages().length, 68)
  await ui.click('其他插件')
  assert.deepEqual(visiblePackages(), ['@other/dsh-session-draft'])
  assert.ok(ui.requests.every(r => r.action === 'snapshot'))
})

test('Profile offers only missing experiences and opens a read-only preview without mutating the maintenance selection', async context => {
  const ui = mount(context, { ...checked, members: [...checked.members, row(draft, { enabled: false })] })
  assert.deepEqual(ui.api.suggestions('zh'), [])
  await ui.api.refresh()
  const offers = ui.api.suggestions('zh')
  assert.ok(offers.some(item => item.name === history && item.text.includes('旧标题')))
  assert.ok(!offers.some(item => item.name === draft))
  ui.api.openDiscovery('@other/unknown')
  assert.deepEqual(ui.opened, [])
  ui.api.openDiscovery(history)
  assert.deepEqual(ui.opened, [pkg])
  await ui.render('plugins.bundle.config', key => key === 'pluginManager/listBundles')
  assert.match(text(ui.all('dialog')[0]), /当前无权安装插件/)
  assert.ok(!ui.content().includes('查询安装版本'))
  assert.ok(ui.requests.every(r => r.action === 'snapshot'))
  ui.replies.push({ ...base, error: 'unavailable' })
  await act(async () => ui.api.refresh())
  assert.deepEqual(ui.api.suggestions('zh'), [])
})

test('optional search integration swaps a single field in place and can be removed without another tab', async context => {
  const ui = mount(context, checked)
  await ui.render()
  let detach, props
  function Panel(value) { props = value; return h('div', {}, h('input', { type: 'search', placeholder: 'enhanced' }), value.children) }
  await act(async () => { detach = ui.services.get('atlasPluginSearch')({ Panel }) })
  assert.deepEqual(ui.all('input').filter(node => node.props.type === 'search').map(node => node.props.placeholder), ['enhanced'])
  assert.equal(props.catalog.find(entry => entry.name === history).installed, false)
  assert.ok(props.catalog.find(entry => entry.name === history).keywords.includes('会话整理'))
  assert.equal(props.catalog.find(entry => entry.name === pkg).installed, true)
  await act(async () => props.openDiscovery(history))
  assert.match(text(ui.all('dialog')[0]), /查询安装版本/)
  await act(async () => ui.all('dialog')[0].props.onCancel())
  await act(async () => detach())
  assert.deepEqual(ui.all('input').filter(node => node.props.type === 'search').map(node => node.props.placeholder), ['搜索插件或功能'])
  assert.deepEqual(ui.all('checkbox').map(node => node.props.checked), [true, false, false])
  assert.deepEqual(ui.requests.map(r => r.action), ['snapshot'])
})

for (const mode of ['plugins.bundle.config', 'plugins.tab']) test(`only confirm this preview in ${mode}`, async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const ui = mount(context, checked)
  const open = async () => {
    if (mode === 'plugins.bundle.config') return act(async () => ui.api.openDiscovery(history))
    await search(ui, '旧标题')
    await act(async () => ui.all('button').find(node => node.props['data-package'] === history).props.onClick())
  }
  await ui.render(mode)
  await open()
  const ready = id => ({ ...checked, install: { name: history, id, ticket: `install-${id}`, status: 'ready',
    version: '0.3.8', registry: 'https://example.test/', fallbacks: ['https://mirror.test/'] } })
  const lookup = async id => {
    ui.replies.push({ ...active('checking', checked), install: { name: history, status: 'checking', id } }, ready(id))
    await ui.click('查询安装版本')
    assert.match(text(ui.all('dialog')[0]), /正在检查/)
    await act(async () => context.mock.timers.tick(500))
    assert.match(text(ui.all('dialog')[0]), /@miorin\/dsh-session-title-history.*0.3.8.*example.test.*mirror.test.*确认安装/)
  }
  await lookup('first')
  ui.replies.push(ready('another-window'))
  await act(async () => ui.api.refresh())
  assert.ok(!ui.content().includes('确认安装'))
  await lookup('second')
  await act(async () => ui.all('dialog')[0].props.onCancel())
  await open()
  assert.ok(!ui.content().includes('确认安装'))
  await lookup('cancel')
  await ui.click('取消')
  assert.equal(ui.requests.at(-1).action, 'cancelInstall')
  assert.equal(ui.requests.at(-1).ticket, 'install-cancel')
  await lookup('expired')
  ui.replies.push({ ...checked, error: 'stale' })
  await ui.click('确认安装')
  const dialog = ui.all('dialog')[0]
  assert.match(text(dialog), /插件状态已变化/)
  const retry = dialog.findAllByType('button').find(button => text(button) === '重试')
  await act(async () => retry.props.onClick())
  assert.equal(ui.requests.at(-1).action, 'snapshot')
  await lookup('final')
  ui.replies.push({ ...active('applying', checked), install: { name: history, status: 'installing' } },
    { ...checked, members: [...checked.members, row(history)], install: { name: history, status: 'done' } })
  await ui.click('确认安装')
  assert.equal(ui.requests.at(-1).ticket, 'install-final')
  if (mode === 'plugins.tab') {
    await act(async () => ui.all('dialog')[0].props.onCancel())
    assert.equal(ui.all('dialog').length, 0)
    assert.match(ui.content(), /正在安装/)
  }
  await act(async () => context.mock.timers.tick(500))
  if (mode === 'plugins.tab') assert.doesNotMatch(ui.content(), /正在安装/)
  else assert.match(text(ui.all('dialog')[0]), /已安装并启用/)
  assert.deepEqual(ui.requests.filter(r => r.action === 'install').map(r => r.ticket), ['install-expired', 'install-final'])
})

const profileNode = width => element => element.props.className === 'dsh-universe' ? { clientWidth: width } : null
const settingsPage = calls => (name, props) => { calls.push([name, props.id]); return h('form', { id: props.id, onReset: props.close }) }
function withBrowser(context, store = {}) {
  const previous = { ResizeObserver: globalThis.ResizeObserver, localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage') }
  globalThis.ResizeObserver = class { observe() {} disconnect() {} }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: {
    getItem: key => store[key] ?? null, setItem(key, value) { store[key] = value }, removeItem(key) { delete store[key] },
  } })
  context.after(() => {
    globalThis.ResizeObserver = previous.ResizeObserver
    if (previous.localStorage) Object.defineProperty(globalThis, 'localStorage', previous.localStorage)
    else delete globalThis.localStorage
  })
  return store
}

test('a wide page shows Profile beside the list, remembers the choice and follows Profile leaving', async context => {
  const store = withBrowser(context)
  const ui = mount(context, checked)
  const calls = []
  ui.sections.push('general', 'atlas-profile')
  await ui.render('plugins.tab', undefined, { node: profileNode(900), factory: settingsPage(calls) })
  assert.deepEqual(ui.all('aside').map(node => node.findByType('form').props.id), ['atlas-profile'])
  assert.ok(calls.every(call => call[0] === 'settings.section.view'))
  assert.ok(!ui.all('button').some(node => node.props.role === 'tab' && text(node) === '配置'))
  assert.equal(ui.all('checkbox').length, 3, 'the maintenance list stays usable next to it')
  await act(async () => ui.all('form')[0].props.onReset())
  assert.equal(ui.all('aside').length, 1)
  await ui.click('对照配置')
  assert.equal(ui.all('aside').length, 0)
  assert.deepEqual(store, { 'dsh.atlas-universe.compare.v1': 'off' })
  await ui.unmount()
  await ui.render('plugins.tab', undefined, { node: profileNode(900), factory: settingsPage(calls) })
  assert.equal(ui.all('aside').length, 0)
  await ui.click('对照配置')
  assert.equal(ui.all('aside').length, 1)
  assert.deepEqual(store, {})
  ui.sections.pop()
  await act(async () => ui.events.get('slot:settings.section')())
  assert.equal(ui.all('aside').length, 0)
  assert.ok(!ui.content().includes('对照配置'))
})

test('opening Universe from Profile unfolds the column without replacing the saved choice', async context => {
  const store = withBrowser(context, { 'dsh.atlas-universe.compare.v1': 'off' })
  const ui = mount(context, checked)
  const page = { actions: { setTab() {} } }
  ui.pages.push({ options: { key: 'plugins' }, store: { create: () => page } })
  ui.sections.push('atlas-profile')
  await ui.render('plugins.tab', undefined, { node: profileNode(900), factory: settingsPage([]) })
  assert.equal(ui.all('aside').length, 0)
  await act(async () => ui.api.openHome())
  assert.equal(ui.all('aside').length, 1)
  assert.equal(ui.button('对照配置').props['aria-pressed'], true)
  assert.deepEqual(store, { 'dsh.atlas-universe.compare.v1': 'off' })
  await ui.click('对照配置')
  assert.equal(ui.all('aside').length, 0)
})

test('Universe recognizes only the settings page it embeds', async context => {
  withBrowser(context)
  const ui = mount(context, checked)
  const closes = []
  ui.sections.push('atlas-profile')
  await ui.render('plugins.tab', undefined, { node: profileNode(900), factory(_name, props) { closes.push(props.close); return null } })
  assert.ok(closes.length && closes.every(close => ui.api.embeds(close)))
  assert.equal(ui.api.embeds(() => {}), false)
})

test('opening Universe selects its tab and drops an earlier target, or shows its package page', async context => {
  withBrowser(context)
  const ui = mount(context, checked)
  const page = { actions: { setTab: id => ui.opened.push(`tab:${id}`) } }
  ui.pages.push({ options: { key: 'files' }, store: { create: () => assert.fail('another page') } },
    { options: { key: 'plugins' }, store: { create: () => page } })
  ui.api.open('list')
  ui.api.openHome()
  assert.deepEqual(ui.opened.splice(0), [pkg, 'list', 'tab:dsh-atlas-universe'])
  await ui.render('plugins.bundle.config')
  assert.ok(!ui.content().includes('查看插件详情'), 'the earlier target is gone')
  for (const store of [undefined, {}, { create: () => ({ actions: {} }) }, { create: () => ({ actions: { setTab() {} } }) },
    { create() { throw new Error('changed') } }]) {
    ui.pages[1] = { options: { key: 'plugins' }, store }
    ui.api.openHome()
    assert.deepEqual(ui.opened.splice(0), [pkg])
  }
  ui.pages.length = 0
  ui.api.openHome()
  assert.deepEqual(ui.opened.splice(0), [pkg])
  await ui.dispose()
  ui.api.openHome()
  assert.deepEqual(ui.opened, [], 'a disposed service does not navigate')
})

test('a narrow page turns Profile into one more view and drops it with the plugin', async context => {
  withBrowser(context)
  const ui = mount(context, checked)
  ui.sections.push('atlas-profile')
  await ui.render('plugins.tab', undefined, { node: profileNode(500), factory: settingsPage([]) })
  assert.equal(ui.all('form').length, 0)
  assert.ok(!ui.content().includes('对照配置'))
  await ui.click('配置')
  assert.equal(ui.all('form').length, 1)
  assert.equal(ui.all('checkbox').length, 0)
  await act(async () => ui.api.open('list'))
  assert.deepEqual(ui.opened, [], 'maintenance links from the embedded page stay in the tab')
  assert.equal(ui.all('form').length, 0)
  assert.match(ui.content(), /查看插件详情/)
  await ui.click('配置')
  ui.sections.pop()
  await act(async () => ui.events.get('slot:settings.section')())
  assert.equal(ui.all('form').length, 0)
  assert.equal(ui.all('checkbox').length, 3)
})

test('Profile stays out of reach without its section, the native renderer or a tab', async context => {
  withBrowser(context)
  const factory = () => assert.fail('nothing to render')
  const absent = ui => assert.ok(!/对照配置|^配置$/.test(ui.content()) && !ui.all('form').length && !ui.all('aside').length)
  const other = mount(context, checked)
  other.sections.push('general')
  await other.render('plugins.tab', undefined, { node: profileNode(900), factory })
  absent(other)
  const old = mount(context, checked)
  old.sections.push('atlas-profile')
  await old.render('plugins.tab', undefined, { node: profileNode(900) })
  absent(old)
  const detail = mount(context, checked)
  detail.sections.push('atlas-profile')
  await detail.render('plugins.bundle.config', undefined, { node: profileNode(900), factory })
  absent(detail)
})

test('an open tab answers Profile links in place unless search results cover the list', async context => {
  withBrowser(context)
  const ui = mount(context, checked)
  await ui.render()
  await act(async () => ui.api.openDiscovery(history))
  assert.equal(ui.all('dialog').length, 1)
  await search(ui, '草稿')
  await act(async () => ui.api.open('list'))
  assert.equal(ui.all('dialog').length, 0)
  assert.equal(ui.all('input').find(node => node.props.type === 'search').props.value, '')
  assert.match(ui.content(), /查看插件详情/)
  assert.deepEqual(ui.opened, [])
  await ui.unmount()
  await ui.render()
  assert.ok(!ui.content().includes('查看插件详情'), 'a visited target does not come back')
  await ui.unmount()
  const Panel = ({ children }) => h('div', {}, children)
  await act(async () => { ui.services.get('atlasPluginSearch')({ Panel }) })
  await ui.render('plugins.tab', undefined, { node: () => ({ closest: () => ({}), focus() {}, scrollIntoView() {} }) })
  await act(async () => ui.api.open('list'))
  assert.deepEqual(ui.opened, [pkg])
  await ui.unmount()
  await ui.render('plugins.bundle.config')
  assert.match(ui.content(), /查看插件详情/)
})

test('a profile without series plugins starts from discovery, and any other state from maintenance', async context => {
  const selected = ui => text(ui.all('button').find(node => node.props['aria-selected']))
  const empty = mount(context, { ...base, members: [row(pkg, { skip: 'self' })] })
  await empty.render()
  assert.equal(selected(empty), '发现')
  assert.match(empty.content(), /尚未发现其他系列插件/)
  await empty.click('系列插件')
  await empty.unmount()
  await empty.render()
  assert.equal(selected(empty), '系列插件', 'an explicit choice wins')
  for (const snapshot of [base, { ...base, members: [], error: 'busy' }]) {
    const ui = mount(context, snapshot)
    await ui.render()
    assert.equal(selected(ui), '系列插件')
  }
})
