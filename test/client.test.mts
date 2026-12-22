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
  Menu: ({ open, anchor, items, footer = [], selectedIds, onSelect }) => h('div', {}, anchor, open && h('div', { role: 'menu' },
    [...items, ...footer].map(({ id, type, label, text }) => type ? h('span', { key: id }, text)
      : h('button', { key: id, role: 'menuitemradio', 'aria-checked': selectedIds.includes(id), onClick: () => onSelect(id) }, label)))),
}, { get: (known, name) => known[name] ?? 'svg' })
const plugin = registration.factory(id => {
  if (id === '@deepseek-ai/dsh-client-ui-primitives') return primitives
  assert.ok(['react', 'react/jsx-runtime'].includes(id), `unexpected external module ${id}`)
  return load(id)
})
const pkg = '@miorin/dsh-atlas-universe'
const history = '@miorin/dsh-session-title-history'
const draft = '@miorin/dsh-session-draft'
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
  const views = () => all('button').filter(node => node.props['data-view'])
  const show = view => act(async () => { views().find(node => node.props['data-view'] === view).props.onClick() })
  const view = () => views().find(node => node.props['aria-pressed'])?.props['data-view']
  /** Rows on screen. Results cover the list, which stays mounted underneath. */
  const cards = () => {
    const covering = all('div').filter(node => node.props['data-results'] !== undefined)
    return (covering.length ? covering : [tree.root]).flatMap(node =>
      node.findAll(item => typeof item.type === 'string' && item.props['data-package']))
  }
  const names = () => cards().map(node => node.props['data-package'])
  const open = name => act(async () => { cards().find(node => node.props['data-package'] === name).props.onClick() })
  const choose = async label => {
    await act(async () => { all('button').find(node => node.props['aria-haspopup'] === 'menu').props.onClick() })
    await act(async () => { all('button').find(node => node.props.role === 'menuitemradio' && text(node) === label).props.onClick() })
  }
  const dispose = async () => {
    await act(async () => { tree?.unmount() })
    while (effects.length) effects.pop()?.()
    globalThis.__DSH_TRANSPORT__ = transport
  }
  context.after(dispose)
  return { views, show, view, cards, names, open, choose, render, dispose, requests, replies, api, all, click, toggle, button, slots, events, opened, language, bundles, services, sections, pages, unmount,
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
  assert.equal(ui.cards().filter(node => node.props.tabIndex === -1).length, 0)
  await ui.open('draft')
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
  assert.match(ui.content(), /已安装 6 个系列插件 · DSH 0\.3\.0-rc\.4/)
  assert.equal(ui.all('img').length, 1)
  assert.deepEqual(ui.requests, [{ route: '/api/dsh-atlas-universe', action: 'snapshot' }])
  assert.deepEqual(ui.names(), ['list', 'history'], 'only what needs a decision is unfolded')
  assert.match(ui.content(), /不检查版本 · 本地链接1/)
  await ui.click('不检查版本 · 已固定版本')
  assert.ok(ui.names().includes('brand'))
  assert.ok(!ui.content().includes('检查此插件'))
  await ui.click('尚未检查')
  assert.equal(ui.all('button').filter(node => text(node) === '检查此插件').length, 2, 'draft and jobs, but no skipped member')
  ui.replies.push(active('checking'), active('checking'), { ...active('checking'), progress: { total: 4, completed: 3, stopping: true } }, checked)
  await ui.click('检查版本')
  assert.equal(ui.all('progress').length, 1)
  assert.match(ui.content(), /正在检查版本… · 1 \/ 4/)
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
  await ui.click('尚未检查')
  assert.equal(folds().filter(fold => fold['data-opening'] === '').length, 1)
  await opened()
  assert.ok(folds().every(fold => fold['data-opening'] === undefined), 'returning from search must not replay the motion')

  const closed = start()
  await ui.click('尚未检查')
  assert.equal(folds().filter(fold => fold.inert).length, 1)
  assert.ok(ui.names().includes('draft'))
  await closed()
  assert.equal(folds().length, initial)
  assert.ok(!ui.names().includes('draft'))

  start()
  await ui.click('尚未检查')
  await ui.click('尚未检查')
  assert.equal(folds().length, initial, 'reversing an unfinished opening leaves nothing behind')

  await ui.unmount()
  await ui.render('plugins.bundle.config', undefined, { node: element => element.props.className === 'uv-unfold' ? { getAnimations: () => motions } : null })
  start()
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

test('members that are never checked explain why, and one that no longer fits this DSH still needs its owner', async context => {
  const linked = mount(context, { ...base, members: [row(draft, { skip: 'local' })] })
  await linked.render()
  assert.equal(linked.view(), 'series')
  assert.match(linked.content(), /均不检查版本（本地链接）/)
  assert.ok(!linked.all('button').some(node => text(node) === '检查版本'))
  assert.ok(!linked.views().some(node => node.props['data-view'] === 'waiting'))
  assert.equal(linked.requests.length, 1)

  const outdated = mount(context, { ...base, members: [row(draft, { skip: 'local', compatibility: 'incompatible', requirements: '>=0.4.0' })] })
  await outdated.render()
  assert.equal(outdated.view(), 'waiting')
  assert.match(outdated.content(), /需要关注.*与当前 DSH 不兼容.*需要的 DSH 版本 >=0\.4\.0 · 本地链接/)
  assert.equal(outdated.all('checkbox').length, 0)
  assert.ok(!outdated.all('button').some(node => /^(检查|重试)/.test(text(node))))
})

test('retry a failed lookup beside retained results and focus an already processed plugin from Profile', async context => {
  const steps = [{ name: 'list', from: '1.0.0', to: '1.1.0', direction: 'upgrade', outcome: 'restart' }]
  const ui = mount(context, { ...checked, steps })
  ui.api.open('list')
  await ui.render('plugins.bundle.config')
  assert.match(ui.content(), /重启 DSH 后生效/)
  assert.equal(ui.names().filter(name => name === 'list').length, 2, 'its result and its current state')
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

const search = async (ui, value) => {
  const field = ui.all('input').find(node => node.props.type === 'search')
  await act(async () => field.props.onChange({ currentTarget: { value } }))
}

test('one list carries installed and missing members alike, and search or a purpose only narrows it', async context => {
  const ui = mount(context, { ...base, members: [row(draft)] })
  const other = '@other/dsh-session-draft'
  ui.bundles.push(...[draft, other, pkg].map(name => ({ name, installed: true, enabled: true, meta: { title: { zh: '草稿' } } })))
  await ui.render()
  assert.equal(ui.view(), 'series')
  assert.equal(new Set(ui.names()).size, 68)
  assert.equal(ui.names().length, 68, 'no member is listed twice')
  assert.ok(ui.all('img').every(node => node.props.src.startsWith('data:image/svg+xml,')), 'offline icons only')
  assert.equal(ui.all('button').filter(node => text(node) === '安装').length, 67)

  await search(ui, '旧标题')
  assert.deepEqual(ui.names(), [history])
  await ui.open(history)
  assert.match(text(ui.all('dialog')[0]), /未安装.*@miorin\/dsh-session-title-history.*查询安装版本/)
  await act(async () => ui.all('dialog')[0].props.onCancel())
  assert.equal(ui.all('dialog').length, 0)
  await search(ui, '草稿')
  assert.equal(ui.names().filter(name => name === draft).length, 1)
  assert.equal(ui.names().at(-1), other, 'the group of the current view comes first')
  await ui.open(other)
  assert.deepEqual(ui.opened.splice(0), [other])
  await ui.show('others')
  assert.equal(ui.names()[0], other)
  assert.ok(ui.names().includes(draft), 'every view searches everything')
  assert.equal(ui.api.getSnapshot().members.length, 1)
  await search(ui, 'unknown-nonexistent-plugin')
  assert.match(ui.content(), /没有找到匹配/)
  await search(ui, '')
  assert.equal(ui.view(), 'others')
  assert.deepEqual(ui.names(), [other])

  await ui.choose('输入与听写')
  assert.equal(ui.view(), 'series', 'only series members have a purpose')
  assert.equal(ui.names().length, 10)
  await search(ui, '草稿')
  assert.ok(ui.names().length && !ui.names().includes(draft) && !ui.names().includes(other), 'a purpose narrows the results as well')
  await search(ui, '')
  await ui.unmount()
  await ui.render()
  assert.equal(ui.names().length, 10, 'returning from native details keeps the view and its filter')
  await ui.choose('清除筛选')
  assert.equal(ui.names().length, 68)
  assert.ok(ui.requests.every(r => r.action === 'snapshot'))
})

test('the trailing slot offers an installation only where it can be reviewed, and otherwise says how things stand', async context => {
  const missing = row('@miorin/dsh-session-unread', { recovery: true })
  const ui = mount(context, { ...base, members: [row(draft, { enabled: false }), missing] })
  await ui.render()
  assert.equal(ui.view(), 'waiting')
  await ui.show('series')
  const slot = name => ui.all('div').find(node => node.props.className === 'uv-card' && node.findAll(item => item.props['data-package'] === name).length)
    .findByProps({ className: 'uv-action' })
  assert.equal(text(slot(draft)), '已停用')
  assert.equal(text(slot(missing.name)), '安装中断')
  ui.replies.push({ ...active('checking'), install: { name: history, status: 'checking', id: 'one' } })
  await act(async () => slot(history).findByType('button').props.onClick())
  assert.equal(ui.all('dialog').length, 1)
  assert.deepEqual(ui.requests.slice(1).map(r => [r.action, r.name]), [['previewInstall', history]], 'a lookup, never an installation')
  await ui.unmount()

  const denied = mount(context, { ...base, members: [row(draft)] })
  await denied.render('plugins.tab', key => key === 'pluginManager/listBundles')
  assert.ok(!denied.all('button').some(node => text(node) === '安装'))
  assert.match(denied.content(), /未安装/)

  const offline = mount(context, new Error('offline'))
  await offline.render()
  assert.equal(offline.names().length, 68, 'purposes stay readable')
  assert.ok(!offline.all('button').some(node => text(node) === '安装'))
  assert.match(offline.content(), /无法核实当前状态/)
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

test('the search service answers the one field with its own results, statuses and switches', async context => {
  const ui = mount(context, { ...base, members: [row(draft), row(history, { enabled: false })] })
  await ui.render()
  let detach, props
  const states = [{ id: 'all', label: '全部' }, { id: 'local', label: '本地' }]
  function Engine(value) {
    props = value
    const applies = value.query.trim() || value.state
    return value.children({ states, control: name => name === draft ? h('i', { role: 'switch' }) : name === history ? null : undefined,
      ...applies && { results: h('main', {}, value.offer('@miorin/dsh-session-unread')) } })
  }
  const fields = () => ui.all('input').filter(node => node.props.type === 'search')
  await act(async () => { detach = ui.services.get('atlasPluginSearch')({ Panel: Engine }) })
  assert.equal(props, undefined, 'an earlier search plugin leaves basic search in place')
  await act(async () => { detach = ui.services.get('atlasPluginSearch')({ Engine }) })
  assert.equal(fields().length, 1)
  assert.equal(ui.all('i').length, 1)
  assert.ok(!ui.content().includes('已停用'), 'a switch that is still loading leaves its place empty')
  const entry = name => props.catalog.find(item => item.name === name)
  assert.ok(entry(history).installed && entry(history).keywords.includes('会话整理') && entry(history).category)
  assert.equal(entry(pkg).installed, true)

  await ui.choose('本地')
  assert.equal(props.state, 'local')
  assert.equal(ui.all('main').length, 1)
  assert.equal(text(ui.all('main')[0]), '安装', 'a result offers the same action as the list')
  assert.equal(ui.all('i').length, 1, 'the list stays mounted under the results')
  await ui.show('others')
  assert.deepEqual([props.lead, props.state], ['others', 'local'], 'switching views keeps what was asked')
  await ui.choose('输入与听写')
  assert.deepEqual([props.lead, props.state, props.topic], ['series', 'local', '输入与听写'])
  await ui.choose('清除筛选')
  assert.deepEqual([props.state, props.topic], [undefined, undefined])
  assert.equal(ui.all('main').length, 0)

  await act(async () => props.openDiscovery('@miorin/dsh-session-unread'))
  assert.match(text(ui.all('dialog')[0]), /查询安装版本/)
  await act(async () => ui.all('dialog')[0].props.onCancel())
  await search(ui, '草稿')
  await act(async () => detach())
  assert.equal(fields()[0].props.value, '草稿', 'basic search takes over the same question')
  assert.ok(ui.names().includes(draft))
  assert.deepEqual(ui.requests.map(r => r.action), ['snapshot'])
})

for (const mode of ['plugins.bundle.config', 'plugins.tab']) test(`only confirm this preview in ${mode}`, async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const ui = mount(context, checked)
  const open = async () => {
    if (mode === 'plugins.bundle.config') return act(async () => ui.api.openDiscovery(history))
    await search(ui, '旧标题')
    await ui.open(history)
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
  assert.ok(!ui.views().some(node => node.props['data-view'] === 'settings'))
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

test('the Profile column leaves the way it came, and the list widens only after it is gone', async context => {
  const store = withBrowser(context)
  const ui = mount(context, checked)
  let motions = []
  const start = () => { let end; motions = [{ finished: new Promise(resolve => { end = resolve }) }]; return () => act(async () => end()) }
  const node = element => profileNode(900)(element)
    ?? (element.type === 'aside' ? { getAnimations: () => motions, closest: () => null } : null)
  const split = () => ui.all('div').some(item => item.props.className === 'dsh-universe' && item.props['data-beside'] === '')
  ui.sections.push('atlas-profile')
  await ui.render('plugins.tab', undefined, { node, factory: settingsPage([]) })
  assert.equal(ui.all('aside')[0].props.inert, false)

  const closed = start()
  await ui.click('对照配置')
  assert.equal(ui.button('对照配置').props['aria-pressed'], false)
  assert.deepEqual(store, { 'dsh.atlas-universe.compare.v1': 'off' }, 'the choice does not wait for the motion')
  assert.deepEqual([ui.all('aside')[0].props.inert, split()], [true, true])
  await closed()
  assert.deepEqual([ui.all('aside').length, split()], [0, false])

  const opened = start()
  await ui.click('对照配置')
  assert.deepEqual([ui.all('aside')[0].props.inert, split()], [false, true])
  await opened()

  const reversed = start()
  await ui.click('对照配置')
  await ui.click('对照配置')
  await reversed()
  assert.deepEqual([ui.all('aside').length, ui.all('aside')[0].props.inert], [1, false], 'reopening keeps the column')

  start()
  await ui.click('对照配置')
  ui.sections.pop()
  await act(async () => ui.events.get('slot:settings.section')())
  assert.deepEqual([ui.all('aside').length, split()], [0, false], 'a disabled Profile does not linger')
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
  assert.ok(!ui.cards().some(node => node.props.tabIndex === -1), 'the earlier target is gone')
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

test('linked columns lead to each other, take turns between several matches and keep the focus where the click was', async context => {
  withBrowser(context)
  const ui = mount(context, { ...checked, members: [...checked.members, row(draft)] })
  const scrolled = [], focused = [], asked = []
  const node = element => profileNode(900)(element) ?? (element.props['data-package'] ? {
    focus: () => focused.push(element.props['data-package']),
    closest: () => ({ scrollIntoView: options => scrolled.push([element.props['data-package'], options.block]), animate() {} }),
  } : null)
  const status = () => text(ui.all('p').find(item => item.props.className === 'uv-linked'))
  const linked = () => ui.all('button').find(item => text(item) === '双向定位')?.props['aria-pressed']
  ui.sections.push('atlas-profile')
  ui.bundles.push({ name: '@other/tool', installed: true, enabled: true })
  await ui.render('plugins.tab', undefined, { node, factory: settingsPage([]) })
  assert.equal(linked(), undefined, 'an earlier Profile cannot take part')
  let detach
  await act(async () => { detach = ui.api.follow((name, turn) => {
    asked.push([name, turn])
    return name === draft ? { title: ['开关', '预设'][turn % 2], index: turn % 2, total: 2 } : undefined
  }) })
  assert.deepEqual([linked(), ui.api.linked()], [false, false])
  await act(async () => ui.api.locate('preset', [draft]))
  assert.deepEqual(scrolled, [], 'nothing moves before the mode is on')

  await ui.show('series')
  await ui.click('双向定位')
  assert.deepEqual([linked(), ui.api.linked()], [true, true])
  assert.match(status(), /点任一侧的条目/)
  await ui.open(draft)
  assert.equal(status(), '已定位到「开关」，第 1 / 2 处。再点一次看下一处。')
  await ui.open(draft)
  assert.match(status(), /「预设」，第 2 \/ 2 处/)
  await ui.open(history)
  assert.equal(status(), '「会话标题历史」在配置中没有对应的设置。')
  await ui.open(draft)
  assert.deepEqual(asked, [[draft, 0], [draft, 1], [history, 0], [draft, 0]], 'another entry starts over')
  assert.deepEqual([ui.opened, ui.all('dialog').length], [[], 0], 'neither details nor an installation opens')

  await search(ui, '草稿')
  const from = (entry, names) => act(async () => ui.api.locate(entry, names))
  await from('preset', [history, draft])
  assert.equal(ui.all('input').find(item => item.props.type === 'search').props.value, '')
  assert.equal(status(), '已定位到「会话标题历史」，第 1 / 2 处。再点一次看下一处。')
  await from('preset', [history, draft])
  await from('preset', [history, draft])
  await from('setting', [draft])
  assert.match(status(), /^已定位到「[^」]+」$/, 'a single match needs no count')
  await from('setting', [draft])
  assert.deepEqual(scrolled.splice(0), [history, draft, history, draft, draft].map(name => [name, 'center']))
  await from('empty', [])
  assert.deepEqual([scrolled, focused], [[], []])

  await ui.choose('输入与听写')
  await ui.choose('清除筛选')
  assert.deepEqual(scrolled, [], 'rows that come back do not answer an earlier click')
  await from('tool', ['@other/tool'])
  assert.deepEqual([ui.view(), scrolled.splice(0)], ['others', [['@other/tool', 'center']]])
  await ui.show('waiting')
  await from('list', ['list'])
  assert.deepEqual([ui.view(), scrolled.splice(0).length], ['waiting', 1], 'a match in the current view stays there')
  await from('setting', [draft])
  assert.deepEqual([ui.view(), scrolled.splice(0).length], ['series', 1])

  await ui.click('双向定位')
  assert.equal(ui.api.linked(), false)
  await ui.open(draft)
  assert.deepEqual([ui.opened, asked.length], [[draft], 4], 'rows open their details again')

  for (const end of [() => ui.click('对照配置'), () => act(async () => detach())]) {
    await ui.click('双向定位')
    assert.equal(ui.api.linked(), true)
    await end()
    assert.deepEqual([linked(), ui.api.linked()], [undefined, false], 'the mode ends with either side')
    if (!ui.all('aside').length) await ui.click('对照配置')
  }
})

test('a narrow page turns Profile into one more view and drops it with the plugin', async context => {
  withBrowser(context)
  const ui = mount(context, checked)
  ui.sections.push('atlas-profile')
  await ui.render('plugins.tab', undefined, { node: profileNode(500), factory: settingsPage([]) })
  assert.equal(ui.all('form').length, 0)
  assert.ok(!ui.content().includes('对照配置'))
  await ui.show('settings')
  assert.equal(ui.all('form').length, 1)
  assert.equal(ui.all('checkbox').length, 0)
  await act(async () => ui.api.open('list'))
  assert.deepEqual(ui.opened, [], 'maintenance links from the embedded page stay in the tab')
  assert.equal(ui.all('form').length, 0)
  assert.equal(ui.view(), 'waiting')
  assert.ok(ui.names().includes('list'))
  await ui.show('settings')
  ui.sections.pop()
  await act(async () => ui.events.get('slot:settings.section')())
  assert.equal(ui.all('form').length, 0)
  assert.equal(ui.view(), 'series')
})

test('Profile stays out of reach without its section, the native renderer or a tab', async context => {
  withBrowser(context)
  const factory = () => assert.fail('nothing to render')
  const absent = ui => assert.ok(!/对照配置/.test(ui.content()) && !ui.views().some(node => node.props['data-view'] === 'settings') && !ui.all('form').length && !ui.all('aside').length)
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

test('an open tab answers Profile links in place, whatever covers the list', async context => {
  withBrowser(context)
  const focused = []
  const node = element => element.props['data-package']
    ? { focus: () => focused.push(element.props['data-package']), scrollIntoView() {} } : null
  const ui = mount(context, { ...checked, members: [...checked.members, row(draft)] })
  await ui.render('plugins.tab', undefined, { node })
  await act(async () => ui.api.openDiscovery(history))
  assert.equal(ui.all('dialog').length, 1)
  await ui.show('series')
  await search(ui, '草稿')
  await act(async () => ui.api.open('list'))
  assert.equal(ui.all('dialog').length, 0)
  assert.equal(ui.all('input').find(item => item.props.type === 'search').props.value, '')
  assert.equal(ui.view(), 'waiting')
  assert.deepEqual(focused.splice(0), ['list'])
  await ui.choose('输入与听写')
  await act(async () => ui.api.open(draft))
  assert.equal(ui.view(), 'series', 'a healthy member is shown where it is used every day')
  assert.equal(ui.names().length, 68)
  assert.deepEqual(focused.splice(0), [draft])
  assert.deepEqual(ui.opened, [])
  await ui.unmount()
  await ui.render('plugins.tab', undefined, { node })
  assert.deepEqual(focused, [], 'a visited target does not come back')
  const Engine = ({ query, children }) => children(query ? { results: h('main') } : {})
  await act(async () => { ui.services.get('atlasPluginSearch')({ Engine }) })
  await search(ui, '草稿')
  await act(async () => ui.api.open('list'))
  assert.equal(ui.all('main').length, 0)
  assert.deepEqual(focused, ['list'])
  assert.deepEqual(ui.opened, [])
})

test('the page starts where a decision waits, then moves only on request', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const refresh = (ui, snapshot) => { ui.replies.push(snapshot); return act(async () => ui.api.refresh()) }
  const update = { ...base, members: [row(draft, { check: 'change', direction: 'upgrade', ticket: 'up', target: '1.1.0', checkedAt: 1 })] }
  const healthy = { ...base, members: [row(draft)] }

  const empty = mount(context, { ...base, members: [row(pkg, { skip: 'self' })] })
  await empty.render()
  assert.equal(empty.view(), 'series')
  assert.match(empty.content(), /尚未发现其他系列插件/)

  const ui = mount(context, healthy)
  await ui.render()
  assert.ok(!ui.views().some(node => node.props['data-view'] === 'waiting'))
  await refresh(ui, { ...base, members: [row(draft, { enabled: false, restart: true })] })
  assert.equal(ui.view(), 'series', 'a switch that needs a restart does not take the list away')
  assert.match(text(ui.views()[0]), /需要处理1/)
  await refresh(ui, healthy)
  ui.replies.push(active('checking', healthy), update)
  await ui.click('检查版本')
  assert.equal(ui.view(), 'series')
  await act(async () => context.mock.timers.tick(500))
  assert.equal(ui.view(), 'waiting', 'the check was asked for, so its findings follow')
  await ui.show('series')
  await refresh(ui, update)
  assert.equal(ui.view(), 'series', 'an explicit choice wins')
  for (const busy of [() => search(ui, '草稿'), () => ui.show('others')]) {
    await search(ui, '')
    ui.replies.push(active('checking', healthy), update)
    await ui.click('重新检查')
    await busy()
    await act(async () => context.mock.timers.tick(500))
    assert.notEqual(ui.view(), 'waiting', 'findings do not interrupt a search or another view')
    assert.match(text(ui.views()[0]), /需要处理1/)
  }
  await ui.show('waiting')
  await refresh(ui, { ...base, members: [row(draft, { check: 'aligned', checkedAt: 1 })] })
  assert.equal(ui.view(), 'series', 'nothing is left to handle')
  assert.match(ui.content(), /未发现需要处理的版本问题/)

  const pending = mount(context, update)
  await pending.render()
  assert.equal(pending.view(), 'series', 'an available upgrade can wait')
  const interrupted = mount(context, { ...base, members: [row(draft, { recovery: true })] })
  await interrupted.render()
  assert.equal(interrupted.view(), 'waiting')
})
