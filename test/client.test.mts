import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { test } from 'node:test'
import { setImmediate as settle } from 'node:timers/promises'
import { createElement as h } from 'react'
import { act, create } from 'react-test-renderer'
import { members as catalog } from '../lib/catalog.js'
import {
  assertEightLocaleParity,
  createMemoryStorage,
  createTestContext,
  loadClientBundle,
} from '@miorin/dsh-plugin-test-kit'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
globalThis.document ??= { baseURI: 'http://dsh.test/' }
// Keep each native primitive's contract (labels, roles, callbacks) and drop only its styling.
const primitives = new Proxy({
  Button: ({ variant, size, icon, ...props }) => h('button', props),
  IconPluginPinwheelOutlineRegular: () => h('svg'),
  Input: ({ icon, className, ...props }) => h('input', props),
  Tag: ({ tone, ...props }) => h('span', props),
  Tooltip: ({ label, openOnClick, children }) => h('span', { 'data-tooltip': label, 'data-pin': openOnClick }, children),
  StateDot: () => null,
  Checkbox: ({ checked, disabled, label, onChange }) => h('label', {},
    h('input', { type: 'checkbox', checked, disabled, onChange: event => onChange(event.target.checked) }), label),
  Modal: ({ title, children, footer, onClose }) => h('dialog', { onCancel: onClose }, title, children, footer),
  Menu: ({ open, anchor, items, footer = [], selectedIds, onSelect }) => h('div', {}, anchor, open && h('div', { role: 'menu' },
    [...items, ...footer].map(({ id, type, label, text }) => type ? h('span', { key: id }, text)
      : h('button', { key: id, role: 'menuitemradio', 'aria-checked': selectedIds.includes(id), onClick: () => onSelect(id) }, label)))),
  DetailDocument: ({ state, images, onRetry }) => h('article', { onReset: onRetry, 'data-image': images?.resolve('a b.png'), 'data-remote': images?.resolve('https://x.test/a.png') },
    state.status, state.status === 'ready' ? state.markdown : state.message),
  detailDocumentState: read => read ?? { status: 'loading' },
  useDetailDocumentLabels: labels => labels,
}, { get: (known, name) => known[name] ?? 'svg' })
const pkg = '@miorin/dsh-atlas-universe'
const developer = '@miorin/dsh-atlas-dev'
const load = () => loadClientBundle(new URL('../client.js', import.meta.url), {
  expectedId: pkg,
  primitives,
})
const shared = load()
const history = '@miorin/dsh-session-title-history'
const draft = '@miorin/dsh-session-draft'
const mobile = '@miorin/dsh-mobile-utilities'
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

const PANEL = 'dsh-atlas-universe.plugin-panel', COPY = 'dsh-atlas-universe.plugin-config'
function mount(context, initial = base, { factoryless = false, plugin = shared.plugin } = {}) {
  const requests = [], replies = [], opened = [], bundles = [], sections = [], pages = [], documents = []
  const panels = [], parts = [], factories = new Map(), copies = new Map()
  let api, tree, disposed = false
  const ctx = createTestContext({
    activeLocale: 'zh',
    services: {
      pluginNavigation: { openBundle: name => opened.push(name), openList: () => opened.push('list') },
    },
  })
  const baseProvide = ctx.provide.bind(ctx)
  ctx.provide = (key, value) => {
    assert.equal(key, 'atlasUniverse')
    api = value
    baseProvide(key, value)
  }
  ctx.remote = {
    $on: (event, fn) => ctx.on(event, fn),
    pluginManager: {
      async listBundles() { return { ok: true, value: bundles } },
      async readBundleDetail(name, _locale, options) {
        assert.deepEqual(options, { npmFileSources: [] }, 'the host refuses a request without this argument')
        return documents.shift() ?? { ok: true, value: { status: 'found', path: 'docs/README.md', markdown: `关于 ${name}` } }
      },
    },
  }
  const baseSlots = ctx.slots
  const slotsAdapter = Object.assign(Object.create(baseSlots), {
    register(options, component) {
      if (options.name === COPY) {
        assert.ok(factories.has(PANEL), 'the slot exists only while its factory does')
        assert.ok(!copies.has(options.key))
        if (component === 'refused') throw new Error('refused')
        copies.set(options.key, { options, component })
        return () => copies.delete(options.key)
      }
      return baseSlots.register(options, component)
    },
    ...(factoryless ? {} : {
      registerFactory(options, component) {
        assert.deepEqual(options, { name: PANEL, scope: 'root', children: { [COPY]: { kind: 'keyed', scope: 'root' } } })
        factories.set(PANEL, component)
        return ctx.effect(() => () => { factories.delete(PANEL); copies.clear() })
      },
    }),
    subscribe: (name, fn) => ctx.on(`slot:${name}`, fn),
    entriesOfSlot: name => name === 'main' ? pages : name === 'plugins.bundle.config' ? panels : [],
    entries: name => name === 'settings.section' ? sections.map(item => typeof item === 'string' ? { options: { id: item } } : item)
      : name === 'plugins.row.config' ? parts.map(key => ({ options: { key } })) : [],
  })
  Object.defineProperty(ctx, 'slots', { get: () => slotsAdapter, enumerable: true, configurable: true })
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
    const Panel = baseSlots.get(mode).component
    await act(async () => { tree = create(h(Panel, {
      ...(mode === 'plugins.tab' ? { openPackage: ctx.pluginNavigation.openBundle } : { view: 'page' }),
      ...(factory && { renderFactorySlot: factory }), useRemoteAccess: allow,
    }), { createNodeMock: node }) })
    // Only the first appearance waits for `client.panel.js`.
    await act(async () => { await settle() })
  }
  const unmount = () => act(async () => { tree.unmount() })
  const views = () => all('button').filter(node => node.props['data-view'])
  const show = view => act(async () => { views().find(node => node.props['data-view'] === view).props.onClick() })
  const view = () => views().find(node => node.props['aria-pressed'])?.props['data-view']
  /** Rows on screen. Results cover the list, which stays mounted underneath. */
  const front = () => {
    const covering = all('div').filter(node => node.props['data-results'] !== undefined)
    return covering.length ? covering : [tree.root]
  }
  const cards = () => front().flatMap(node => node.findAll(item => typeof item.type === 'string' && item.props['data-package']))
  const names = () => cards().map(node => node.props['data-package'])
  const open = name => act(async () => { cards().find(node => node.props['data-package'] === name).props.onClick() })
  const choose = async label => {
    await act(async () => { all('button').find(node => node.props['aria-haspopup'] === 'menu').props.onClick() })
    await act(async () => { all('button').find(node => node.props.role === 'menuitemradio' && text(node) === label).props.onClick() })
  }
  const dispose = async () => {
    if (disposed) return
    disposed = true
    await act(async () => { tree?.unmount() })
    await ctx.dispose()
    ctx.assertClean()
    globalThis.__DSH_TRANSPORT__ = transport
  }
  context.after(dispose)
  /** What DSH draws for a factory slot: a copied panel, or a settings page by its id. */
  const factory = (name, props) => {
    if (name !== PANEL) return h('form', { id: props.id, onReset: props.close })
    return h(factories.get(PANEL), { ...props, renderSlot(slot, owner, { entryKey }) {
      assert.equal(slot, COPY)
      return h(copies.get(entryKey).component, owner)
    } })
  }
  /** Other plugins register before or after Universe. */
  const contribute = (...entries) => { panels.push(...entries); return changed('plugins.bundle.config') }
  const changed = slot => act(async () => ctx.emit(slot === 'bundles' ? 'plugin-manager/changed' : `slot:${slot}`))
  /** The part beneath a row, and whether the row says that it is open. */
  const inside = name => {
    const item = front().flatMap(node => node.findAllByProps({ className: 'uv-row' })).find(node => node.findAll(part => part.type === 'button' && part.props['data-package'] === name).length)
    const [body] = item.findAllByProps({ className: 'uv-unfold' })
    return { body, open: item.findAll(part => part.props['data-package'] === name && typeof part.type === 'string')[0].props['aria-expanded'], text: body && text(body) }
  }
  const ui = { ctx, factory, changed, contribute, inside, panels, parts, copies, factories, documents, views, show, view, cards, names, open, choose, render, dispose, requests, replies, api, all, click, toggle, button, slots: baseSlots, emit: (...args) => ctx.emit(...args), opened, bundles, sections, pages, unmount,
    labels: () => ctx.locale.getNamespace('dsh-atlas-universe.panel'), content: () => text(tree.root) }
  return ui
}

test('native tab, package navigation and all eight complete dictionaries dispose cleanly', async context => {
  const ui = mount(context)
  const { options } = ui.slots.get('plugins.tab')
  assert.equal(options.id, 'dsh-atlas-universe')
  assert.ok(options.order < -900, 'Universe precedes Modules')
  const overlay = ui.slots.get('shell.overlay').options
  assert.equal(overlay.id, 'miorin.plugin-tab-order')
  assert.equal(overlay.priority, options.order)
  assert.equal(ui.slots.get('plugins.bundle.config').options.key, pkg)
  assert.equal(options.label(), '万物')
  ui.ctx.locale.setLocale('en')
  assert.equal(options.label(), 'Universe')
  assert.deepEqual(ui.requests, [])
  ui.api.open('draft')
  assert.deepEqual(ui.opened, [pkg])
  await ui.render('plugins.bundle.config')
  assertEightLocaleParity(ui.labels())
  // The tab shows its name before these dictionaries load, so the entry repeats it.
  assert.deepEqual(
    ui.ctx.locale.getNamespace('dsh-atlas-universe'),
    Object.fromEntries(Object.entries(ui.labels()).map(([locale, { tab }]) => [locale, { tab }])),
  )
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

test('neither startup nor a link to a plugin loads the page and the offline catalog, but a request for suggestions does', async context => {
  const { size } = statSync(new URL('../client.js', import.meta.url))
  assert.ok(size < 48 * 1024, `client.js should hold only the entry (<48 KiB), got ${size} bytes`)
  const { plugin, loadedChunks } = load(), ui = mount(context, base, { plugin })
  ui.api.open('draft')
  await settle()
  assert.deepEqual(loadedChunks, [])
  await ui.api.refresh()
  assert.deepEqual(loadedChunks, ['client.panel.js'])
  assert.ok(ui.api.suggestions('zh').length)
})

const fbcc = '@miorin/dsh-file-based-context-continuation'
const behaviorTree = '@miorin/dsh-behavior-tree'
const harness = '@miorin/dsh-the-harness'

test('workflow notices in native details and Profile are package-level, offline and reactive before opening Universe', async context => {
  let tree
  context.after(() => act(async () => tree?.unmount()))
  const { plugin, loadedChunks } = load(), ui = mount(context, base, { plugin })
  const Detail = ui.slots.get('plugins.detail.badge').component
  const subject = (kind, name) => h(Detail, { subject: { kind, pkg: { name } } })
  await act(async () => { tree = create(h('section', {}, subject('item', fbcc), subject('row', fbcc), subject('bundle', draft))) })
  assert.ok(!tree.root.findAllByType('button').length)
  assert.deepEqual(loadedChunks, [])
  assert.equal(ui.api.workflowBadge('@other/dsh-file-based-context-continuation', 'FBCC'), null)
  await act(async () => { tree.update(h('section', {}, subject('bundle', fbcc), ui.api.workflowBadge(fbcc, 'FBCC'))) })
  await act(async () => { await settle() })
  const buttons = () => tree.root.findAllByType('button')
  assert.equal(text(buttons()[0]), '留意')
  assert.equal(buttons()[0].findByType(primitives.Tag).props.tone, 'info')
  assert.equal(buttons()[1].props['aria-label'], '留意 · FBCC')
  for (const button of buttons()) assert.ok(button.findByType(primitives.IconPluginPinwheelOutlineRegular))
  const tips = tree.root.findAllByProps({ 'data-pin': true })
  assert.equal(tips.length, 2)
  for (const node of tips) {
    assert.match(node.props['data-tooltip'], /^留意 · .*简单问答.*智能体.*tasks\/.*设置/)
  }
  await act(async () => ui.ctx.locale.setLocale('en'))
  assert.equal(text(buttons()[0]), 'Heads up')
  assert.equal(buttons()[1].props['aria-label'], 'Heads up · FBCC')
  assert.deepEqual(loadedChunks, ['client.panel.js'])
  assert.deepEqual(ui.requests, [])
})

test('experimental tags in native details and Profile render only for flagged packages (none in the current catalog)', async context => {
  let tree
  context.after(() => act(async () => tree?.unmount()))
  const { plugin, loadedChunks } = load(), ui = mount(context, base, { plugin })
  const Detail = ui.slots.get('plugins.detail.badge').component
  const subject = (kind, name) => h(Detail, { subject: { kind, pkg: { name } } })
  await act(async () => { tree = create(h('section', {}, subject('row', harness), subject('bundle', '@other/dsh-behavior-tree'), subject('bundle', behaviorTree))) })
  assert.deepEqual(loadedChunks, [])
  assert.equal(tree.root.findAllByType(primitives.Tag).length, 0)
  assert.equal(ui.api.workflowBadge(behaviorTree, 'Tree'), null)
  assert.equal(ui.api.workflowBadge(harness, 'Harness'), null)
  assert.deepEqual(ui.requests, [])
})

test('removed behavior tree packages are no longer shown as experimental catalog members', async context => {
  const ui = mount(context, { ...base, members: [row(draft)] })
  await ui.render()
  assert.ok(!ui.names().includes(behaviorTree))
  assert.ok(!ui.names().includes(harness))
  const marked = ui.cards().filter(card => card.findByProps({ className: 'uv-heading' })
    .findAllByType(primitives.Tag).some(tag => text(tag) === '实验性'))
  assert.deepEqual(marked, [])
})

test('platforms are named icons in rows, and words in native details and the install preview', async context => {
  let tree
  context.after(() => act(async () => tree?.unmount()))
  const desktop = '@miorin/dsh-desktop-input', projection = '@miorin/dsh-macos-window-projection'
  const ui = mount(context, { ...base, members: [row(mobile), row(draft)] })
  await ui.render()
  await ui.click('移动端')
  const icons = () => new Map(ui.cards().flatMap(card => card.findAll(node => node.type === 'span' && node.props['data-platforms'])
    .map(node => [card.props['data-package'], node])))
  assert.equal(icons().get(mobile).props['aria-label'], '面向平台：移动端')
  assert.equal(text(icons().get(mobile)), '', 'the words stay in the name and the tooltip')
  assert.equal(icons().get(desktop).props['aria-label'], '面向平台：macOS、Windows、Linux')
  assert.equal(icons().get(desktop).findAllByType('svg').length, 3)
  assert.ok(!icons().has(draft))

  await ui.open(projection)
  const tags = root => root.findAllByType(primitives.Tag).filter(tag => tag.findAllByType('svg').length).map(text)
  const projectionTags = tags(ui.all('dialog')[0])
  assert.ok(projectionTags.includes('留意'))
  assert.deepEqual(projectionTags.filter(label => label !== '留意'), ['macOS'])
  await act(async () => ui.all('dialog')[0].props.onCancel())
  await ui.open(desktop)
  const desktopTags = tags(ui.all('dialog')[0])
  assert.ok(desktopTags.includes('留意'))
  assert.deepEqual(desktopTags.filter(label => label !== '留意'), ['macOS', 'Windows', 'Linux'])
  await act(async () => ui.all('dialog')[0].props.onCancel())

  const Detail = ui.slots.get('plugins.detail.badge').component
  await act(async () => { tree = create(h('section', {},
    h(Detail, { subject: { kind: 'bundle', pkg: { name: desktop } } }), ui.api.workflowBadge(mobile, 'Mobile utilities'))) })
  await act(async () => { await settle() })
  assert.deepEqual(tags(tree.root).filter(label => label !== '留意'), ['macOS', 'Windows', 'Linux'], 'a row elsewhere, such as in Profile, keeps the icon alone')
  assert.equal(tree.root.findAll(node => node.type === 'span' && node.props['data-platforms']).length, 1)
})

test('workflow notices stay separate from switch and row, with full impact visible before install', async context => {
  const ui = mount(context, { ...base, members: [row(draft)] })
  ui.bundles.push({ name: fbcc, installed: true, enabled: false, meta: { title: { zh: 'FBCC' } } })
  await ui.render()
  const badges = () => ui.all('button').filter(node => node.props['data-workflow'])
  assert.ok(badges().some(node => node.props['data-workflow'] === 'auto-pin-session'))
  assert.ok(!badges().some(node => node.props['data-workflow'] === 'session-rewind'))
  assert.equal(ui.all('span').filter(node => node.props.className === 'uv-action')
    .flatMap(node => node.findAllByType('button')).filter(node => node.props['data-workflow']).length, badges().length)
  await ui.open('@miorin/dsh-auto-pin-session')
  const dialog = ui.all('dialog')[0]
  assert.match(text(dialog), /留意.*首条消息后会自动置顶.*手动取消.*查询安装版本/)
  assert.equal(dialog.findAllByType(primitives.Tag).find(tag => text(tag) === '留意')?.props.tone, 'info')
  assert.ok(!dialog.findAllByType(primitives.StateDot).some(dot => dot.props.state === 'warning'))
  await act(async () => ui.all('dialog')[0].props.onCancel())
  await ui.show('others')
  assert.deepEqual(badges().map(node => node.props['aria-label']), [], 'FBCC is now a series member, not in others')
  await ui.show('series')
  assert.ok(badges().some(node => node.props['data-workflow'] === 'file-based-context-continuation'))
  assert.ok(ui.requests.every(r => r.action === 'snapshot'))
})

test('idle, check, stop and polling only until idle, no remote icon loads or skipped actions', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const ui = mount(context)
  await ui.render()
  assert.match(ui.content(), /已安装 6 个系列插件 · DSH 0\.3\.0-rc\.4/)
  assert.equal(ui.cards().flatMap(c => c.findAllByType('img')).length, 1, 'only the data-URI member icon loads')
  assert.ok(ui.all('img').every(node => node.props.src.startsWith('data:image/')), 'no remote icon loads')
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
  await act(async () => ui.emit('plugin-manager/changed'))
  assert.equal(ui.all('dialog').length, 1)
  assert.equal(ui.button('应用 1 项').props.disabled, false)
  ui.replies.push({ ...base, error: 'stale' })
  await act(async () => ui.emit('plugin-manager/changed'))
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
  await ui.show('series')
  assert.ok(!ui.content().includes('批量操作'))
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

test('a member that came with another plugin is on, is not checked, and leads to the page with its switch', async context => {
  const parent = '@miorin/dsh-atlas'
  const ui = mount(context, { ...base, members: [row(draft, { skip: 'bundled', via: parent })] })
  await ui.render()
  assert.match(ui.content(), /均不检查版本（随其他插件一起更新）/)
  assert.ok(!ui.all('button').some(node => text(node) === '检查版本'))
  await ui.open(draft)
  assert.deepEqual(ui.opened.splice(0), [parent])

  const alone = mount(context, { ...base, members: [row(draft, { skip: 'local' })] })
  await alone.render()
  await alone.open(draft)
  assert.deepEqual(alone.opened.splice(0), [draft])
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
  const officialBundle = { name: '@deepseek-ai/dsh-experimental-session-titles-bundle', official: true, installed: false, enabled: false, availability: 'installation', meta: { title: { zh: '官方草稿实验' } } }
  ui.bundles.push(...[draft, other, pkg].map(name => ({ name, installed: true, enabled: true, meta: { title: { zh: '草稿' } } })), officialBundle)
  await ui.render()
  assert.equal(ui.view(), 'series')
  assert.deepEqual(ui.views().map(text), ['模块化改良计划', 'DSH 官方插件', '其他插件'])
  assert.deepEqual(new Set(ui.names()), catalog)
  assert.equal(ui.names().length, catalog.size, 'no member is listed twice, and incompatible platforms stay unfolded at the bottom')
  assert.ok(ui.all('img').every(node => node.props.src.startsWith('data:image/svg+xml,')), 'offline icons only')
  assert.equal(ui.all('button').filter(node => text(node) === '安装').length, catalog.size - 1)

  const headings = () => ui.all('div').find(node => node.props['data-results'] !== undefined).findAllByType('h3').map(node => node.children[0])
  await search(ui, '旧标题')
  assert.deepEqual(headings(), ['模块化改良计划'])
  assert.deepEqual(ui.views().map(button => button.props.disabled), [false, true, true])
  assert.deepEqual(ui.names(), [history])
  await ui.open(history)
  assert.match(text(ui.all('dialog')[0]), /未安装.*@miorin\/dsh-session-title-history.*查询安装版本/)
  await act(async () => ui.all('dialog')[0].props.onCancel())
  assert.equal(ui.all('dialog').length, 0)
  await search(ui, '草稿')
  assert.deepEqual(headings(), ['模块化改良计划', 'DSH 官方插件', '其他插件'])
  assert.equal(ui.names().filter(name => name === draft).length, 1)
  assert.equal(ui.names().at(-1), other)
  assert.equal(ui.names().at(-2), officialBundle.name)
  await ui.open(other)
  assert.deepEqual(ui.opened.splice(0), [other])
  await ui.show('official')
  await ui.show('others')
  assert.deepEqual(headings(), ['模块化改良计划', 'DSH 官方插件', '其他插件'], 'jumps keep the order')
  assert.ok(ui.names().includes(draft), 'every view searches everything')
  assert.equal(ui.api.getSnapshot().members.length, 1)
  await search(ui, 'unknown-nonexistent-plugin')
  assert.match(ui.content(), /没有找到匹配/)
  await search(ui, '')
  assert.equal(ui.view(), 'series', 'jumps leave the underlying view alone')
  await ui.show('others')
  assert.deepEqual(ui.names(), [other])
  await ui.show('official')
  assert.deepEqual(ui.names(), [officialBundle.name])

  await ui.choose('输入与写作')
  assert.equal(ui.view(), 'series', 'only series members have a purpose')
  assert.equal(ui.names().length, 6)
  await search(ui, '草稿')
  assert.deepEqual(headings(), ['模块化改良计划'])
  assert.ok(ui.names().length && !ui.names().includes(draft) && !ui.names().includes(other) && !ui.names().includes(officialBundle.name), 'a purpose narrows the results as well')
  await search(ui, '')
  await ui.unmount()
  await ui.render()
  assert.equal(ui.names().length, 6, 'returning from native details keeps the view and its filter')
  await ui.choose('语音与文字处理')
  assert.equal(ui.names().length, 5)
  await ui.choose('清除筛选')
  assert.equal(ui.names().length, catalog.size)
  assert.ok(ui.requests.every(r => r.action === 'snapshot'))
})

const tool = '@other/tool'
function panel(name, key = name, extra = {}) {
  return { component: () => h('fieldset', { name }), options: { key }, locale: `${name}-locale`, inject: { from: name }, store: `${name}-store`, ...extra }
}

test('bulk controls only appear at the end of the full series, and closing a preview resets removal consent', async context => {
  const initial = { ...base, members: [row(draft)] }
  const ui = mount(context, initial)
  await ui.render()
  const button = action => ui.all('button').find(node => node.props['data-uv-bulk'] === action)
  const fold = () => ui.all('button').find(node => text(node).includes('批量操作'))
  assert.ok(fold() && !button('install'))
  await search(ui, '旧标题')
  assert.ok(!fold())
  await search(ui, '')
  await ui.choose('输入与写作')
  assert.ok(!fold())
  await ui.choose('清除筛选')
  await ui.click('批量操作')
  assert.ok(button('install') && button('remove'))
  const review = { id: 'first', kind: 'remove', status: 'ready', ticket: 'ticket', skipped: [],
    targets: [{ name: draft, version: '1' }, { name: '@miorin/dsh-atlas', management: true, version: '1' }] }
  const pending = Promise.withResolvers()
  ui.replies.push({ ...initial, bulk: review }, initial, { ...initial, bulk: { ...review, id: 'second', ticket: 'another' } }, pending.promise)
  const press = action => act(async () => { button(action).props.onClick() })
  await press('remove')
  assert.equal(ui.requests.at(-1).kind, 'remove')
  assert.equal(text(button('confirm')), '卸载 1 个插件')
  await ui.toggle(0)
  assert.equal(text(button('confirm')), '卸载 2 个插件')
  assert.match(text(ui.all('dialog')[0]), /万物页面将关闭/)
  await press('cancel')
  assert.equal(ui.requests.at(-1).action, 'dismissBulk')
  await press('remove')
  assert.equal(ui.all('checkbox')[0].props.checked, false)
  await press('confirm')
  assert.deepEqual(ui.requests.at(-1), { route: '/api/dsh-atlas-universe', action: 'applyBulk', ticket: 'another', includeManagement: false })
  assert.equal(button('cancel').props.disabled, true)
  assert.equal(ui.all('checkbox')[0].props.disabled, true)
  await act(async () => ui.all('dialog')[0].props.onCancel())
  assert.ok(button('confirm').props.disabled)
  await act(async () => pending.resolve(initial))
  assert.equal(ui.all('dialog').length, 0)
})

test('remove-only access can review Universe alone and must opt in before confirming', async context => {
  const initial = { ...base, members: [] }
  const ui = mount(context, initial)
  await ui.render('plugins.tab', key => key === 'pluginManager/listBundles' || key === 'pluginManager/removeBundle')
  await ui.click('批量操作')
  const button = action => ui.all('button').find(node => node.props['data-uv-bulk'] === action)
  assert.ok(!button('install'))
  ui.replies.push({ ...initial, bulk: { id: 'last', kind: 'remove', status: 'ready', ticket: 'self', skipped: [],
    targets: [{ name: '@miorin/dsh-atlas-universe', management: true, version: '1' }] } })
  await act(async () => { button('remove').props.onClick() })
  assert.ok(button('confirm').props.disabled)
  assert.match(text(ui.all('dialog')[0]), /同时卸载万物/)
  assert.doesNotMatch(text(ui.all('dialog')[0]), /和配置/)
  await ui.toggle(0)
  assert.equal(button('confirm').props.disabled, false)
  await act(async () => { button('confirm').props.onClick() })
  assert.equal(ui.requests.at(-1).includeManagement, true)
})

test('self-removal polls only while the native manager still has an active Universe owner', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const bulk = { id: 'closing', kind: 'remove', status: 'applying', skipped: [],
    steps: [{ name: pkg, version: '1', management: true, outcome: 'running' }] }
  const ui = mount(context, active('applying', { ...base, bulk }))
  await ui.render()
  ui.bundles.push({ name: pkg, enabled: false, rows: [] })
  await act(async () => context.mock.timers.tick(3000))
  assert.equal(ui.requests.length, 1, 'the host route has already closed')
  ui.bundles.push({ name: '@miorin/dsh-atlas', enabled: true, rows: [{ moduleName: pkg }] })
  ui.replies.push({ ...base, bulk: { ...bulk, status: 'results', steps: [{ ...bulk.steps[0], outcome: 'failed' }] } })
  await act(async () => context.mock.timers.tick(3000))
  assert.equal(ui.requests.length, 2)
  await ui.click('查看明细')
  assert.match(text(ui.all('dialog')[0]), /未完成/)
})

test('the recovery tool stays outside native inventory views, basic search, panels and deep links', async context => {
  const ui = mount(context, { ...base, members: [] })
  const other = '@other/dsh-atlas-dev'
  ui.bundles.push(...[developer, other].map(name => ({ name, installed: true, enabled: true, rows: [] })))
  await ui.contribute(panel(developer), panel(other))
  await ui.render('plugins.tab', undefined, { factory: ui.factory })
  assert.deepEqual([...ui.copies.keys()], [other])
  await ui.show('others')
  assert.deepEqual(ui.names(), [other])
  await search(ui, developer)
  assert.deepEqual(ui.names(), [])
  assert.ok(ui.views().every(button => button.props.disabled))
  assert.equal(ui.api.unfold(developer), false)
  await act(async () => ui.api.open(developer))
  assert.deepEqual(ui.opened, [])
  assert.equal(ui.all('input').find(node => node.props.type === 'search').props.value, developer)
})

test('rows unfold the panel that each plugin registered, several at a time, and keep it while folded', async context => {
  const ui = mount(context, { ...base, members: [row(draft), row(history), row('@miorin/dsh-atlas-profile')] })
  await ui.contribute(panel(draft), panel(pkg))
  await ui.render('plugins.tab', undefined, { factory: ui.factory })
  assert.deepEqual([...ui.copies.keys()], [draft], 'Universe does not copy itself')
  assert.deepEqual(ui.copies.get(draft).options, { name: COPY, key: draft, locale: `${draft}-locale`, inject: { from: draft }, store: `${draft}-store` })
  assert.deepEqual([ui.inside(draft).open, ui.inside(draft).body], [false, undefined])
  await ui.open(draft)
  await ui.open(history)
  assert.deepEqual([ui.inside(draft).open, ui.inside(history).open, ui.opened], [true, true, []])
  assert.equal(ui.inside(draft).body.findByType('fieldset').props.name, draft)
  assert.equal(ui.inside(draft).body.findAllByProps({ 'data-dsh-aggregate-member': draft }).length, 1)
  assert.equal(ui.inside(draft).body.findAllByType('article').length, 0, 'the card already introduces a series member')
  assert.match(ui.inside(history).text, /^没有可以在这里调整的设置/)
  assert.equal(ui.inside('@miorin/dsh-session-unread').open, undefined, 'nothing to unfold before it is installed')

  await ui.open(draft)
  const folded = ui.inside(draft)
  assert.deepEqual([folded.open, folded.body.props.hidden, folded.body.props.inert], [false, true, true])
  assert.equal(folded.body.findAllByType('fieldset').length, 1, 'unsaved input survives')
  await ui.open(draft)
  await act(async () => ui.inside(draft).body.findAllByType('button').at(-1).props.onClick())
  assert.deepEqual(ui.opened, [draft])
  await ui.unmount()
  await ui.render('plugins.tab', undefined, { factory: ui.factory })
  assert.deepEqual([ui.inside(draft).open, ui.inside(history).open], [true, true], 'returning from the details finds them open')

  await ui.open('@miorin/dsh-atlas-profile')
  assert.match(ui.inside('@miorin/dsh-atlas-profile').text, /没有可以在这里调整的设置/)
  ui.sections.push({ options: { id: 'atlas-profile' }, module: '@miorin/dsh-atlas-profile' })
  await ui.changed('settings.section')
  const profile = ui.inside('@miorin/dsh-atlas-profile')
  assert.match(profile.text, /它的设置就在「配置」中/)
  assert.equal(profile.body.findAllByType('form').length, 0, 'its page has one place only')
  await act(async () => profile.body.findAllByType('button')[0].props.onClick())
  assert.equal(ui.view(), 'settings')
})

test('an open row follows its plugin through disabling, enabling, replacing and removing the panel', async context => {
  const ui = mount(context, { ...base, members: [row(draft, { enabled: false })] })
  await ui.render('plugins.tab', undefined, { factory: ui.factory })
  await ui.show('series')
  await ui.open(draft)
  assert.match(ui.inside(draft).text, /停用期间不加载设置/)
  await ui.contribute(panel(draft))
  assert.equal(ui.inside(draft).body.findAllByType('fieldset').length, 1)
  const [, first] = [...ui.copies.entries()][0]
  await ui.changed('plugins.bundle.config')
  assert.equal(ui.copies.get(draft), first, 'an unrelated change keeps the panel in place')
  ui.panels[0] = panel('replaced', draft)
  await ui.changed('plugins.bundle.config')
  assert.equal(ui.inside(draft).body.findByType('fieldset').props.name, 'replaced')
  ui.panels.pop()
  await ui.changed('plugins.bundle.config')
  assert.equal(ui.copies.size, 0)
  assert.match(ui.inside(draft).text, /停用期间不加载设置/)
  await ui.contribute(panel(draft))
  await ui.dispose()
  assert.deepEqual([ui.copies.size, ui.factories.size], [0, 0])
})

test('Profile asks an open tab to unfold a plugin in the list, whatever covers it, without ever folding it', async context => {
  context.mock.method(console, 'warn', () => {})
  const scrolled = [], focused = []
  const node = element => element.props['data-package'] ? {
    focus: () => focused.push(element.props['data-package']),
    closest: () => ({ scrollIntoView: options => scrolled.push([element.props['data-package'], options.block]), animate() {} }),
  } : null
  const ui = mount(context, { ...checked, members: [...checked.members, row(draft), row(history, { compatibility: 'incompatible' })] })
  ui.bundles.push({ name: tool, installed: true, enabled: true, source: 'npm:tool', rows: [] })
  await ui.contribute(panel(draft), panel(history, history, { children: { 'history.parts': { kind: 'list' } } }))
  assert.equal(ui.api.unfold(draft), false, 'without the tab the caller has to open the details')
  await ui.render('plugins.tab', undefined, { factory: ui.factory, node })
  assert.equal(ui.view(), 'waiting')
  await search(ui, '旧标题')
  const ask = name => act(async () => assert.equal(ui.api.unfold(name), true))
  await ask(draft)
  assert.deepEqual([ui.view(), ui.all('input').find(item => item.props.type === 'search').props.value], ['series', ''])
  assert.equal(ui.inside(draft).open, true)
  assert.deepEqual([scrolled.splice(0), focused.splice(0)], [[[draft, 'start']], [draft]])
  await ask(draft)
  assert.equal(ui.inside(draft).open, true, 'asking again only leads there again')
  assert.equal(scrolled.splice(0).length, 1)
  await ui.open(draft)
  assert.equal(ui.inside(draft).open, false, 'its own click still folds it')
  await ask(tool)
  assert.deepEqual([ui.view(), ui.inside(tool).open, ui.opened, scrolled.length], ['others', true, [], 1])

  await ask(history)
  assert.deepEqual(ui.opened.splice(0), [history], 'a panel with slots of its own opens the details')
  await ask(pkg)
  assert.deepEqual(ui.opened.splice(0), [pkg])
  await ui.unmount()
  assert.equal(ui.api.unfold(draft), false)
  await ui.dispose()
  assert.equal(ui.api.unfold(draft), false)
  assert.deepEqual(ui.opened, [])
})

test('a panel that cannot be shown here leads to the native details', async context => {
  const warned = context.mock.method(console, 'warn', () => {})
  const nested = panel(draft, draft, { children: { 'draft.parts': { kind: 'list' } } })
  const refused = panel(history, history, { component: 'refused' })
  for (const [entry, warnings] of [[nested, 0], [refused, 1]]) {
    const name = entry.options.key, ui = mount(context, { ...base, members: [row(name), row('@miorin/dsh-session-unread')] })
    await ui.contribute(entry, panel('@miorin/dsh-session-unread'))
    await ui.render('plugins.tab', undefined, { factory: ui.factory })
    assert.equal(warned.mock.callCount() > 0, warnings > 0)
    assert.equal(ui.inside(name).open, undefined)
    await ui.open(name)
    assert.deepEqual(ui.opened, [name])
    await ui.open('@miorin/dsh-session-unread')
    assert.deepEqual([ui.opened.length, ui.inside('@miorin/dsh-session-unread').open], [1, true], 'the others still unfold')
    await ui.dispose()
    warned.mock.resetCalls()
  }
  const old = mount(context, { ...base, members: [row(draft)] }, { factoryless: true })
  assert.equal(warned.mock.callCount(), 1)
  await old.render('plugins.tab', undefined, { factory: old.factory })
  assert.equal(old.inside(draft).open, undefined)
  await old.open(draft)
  assert.deepEqual(old.opened, [draft])
})

test('other plugins add their version, source and document, wherever they are found', async context => {
  const ui = mount(context, { ...base, members: [row(draft)] })
  const bundle = { name: tool, installed: true, enabled: true, version: '2.0.0', source: 'npm:tool', meta: { title: { zh: '工具' } }, rows: [{ rowId: 'one', moduleName: '@other/tool-page' }] }
  ui.bundles.push(bundle, { ...bundle, name: '@other/absent', availability: 'missing', meta: { title: { zh: '缺失' } } })
  ui.parts.push(`${tool}#one`)
  ui.sections.push({ options: { id: 'tool-page' }, module: '@other/tool-page' }, { options: { id: 'unrelated' }, module: '@other/elsewhere' })
  await ui.changed('plugins.row.config')
  ui.documents.push({ ok: false })
  await ui.render('plugins.tab', undefined, { factory: ui.factory })
  await ui.show('others')
  await ui.open(tool)
  const seen = ui.inside(tool)
  assert.deepEqual(seen.body.findAllByType('form').map(node => node.props.id), ['tool-page'], 'a settings page of one of its modules')
  assert.match(seen.text, /部分组件的设置在插件详情中.*2\.0\.0.*npm:tool.*error/s)
  assert.doesNotMatch(seen.text, /没有可以在这里调整/)
  await act(async () => seen.body.findByType('article').props.onReset())
  const article = ui.inside(tool).body.findByType('article')
  assert.equal(text(article), `ready关于 ${tool}`)
  const image = new URL(article.props['data-image'])
  assert.deepEqual([image.origin, Object.fromEntries(image.searchParams)], ['http://dsh.test', { bundle: tool, document: 'docs/README.md', path: 'a b.png' }])
  assert.equal(article.props['data-remote'], undefined)

  await search(ui, '工具')
  assert.equal(ui.inside(tool).open, false, 'results start folded')
  await ui.open(tool)
  assert.equal(ui.inside(tool).open, true)
  await search(ui, '')
  await search(ui, '工具')
  assert.equal(ui.inside(tool).open, false)
  await search(ui, '')
  assert.equal(ui.inside(tool).open, true, 'the list is as it was left')
  assert.deepEqual(ui.opened, [])
  await ui.unmount()

  await ui.render('plugins.tab', key => key !== 'pluginManager/readBundleDetail', { factory: ui.factory })
  assert.equal(ui.inside(tool).body.findAllByType('article').length, 0, 'no document without access')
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
  ui.replies.push({ ...base, install: { name: history, status: 'failed', detail: 'dsh: installation rejected: incompatible' } })
  await act(async () => ui.api.refresh())
  const diag = ui.all('pre').find(node => 'data-uv-diagnostic' in node.props)
  assert.ok(diag)
  assert.equal(text(diag), 'dsh: installation rejected: incompatible')
  await ui.unmount()

  const denied = mount(context, { ...base, members: [row(draft)] })
  await denied.render('plugins.tab', key => key === 'pluginManager/listBundles')
  assert.ok(!denied.all('button').some(node => text(node) === '安装'))
  assert.match(denied.content(), /未安装/)

  const offline = mount(context, new Error('offline'))
  await offline.render()
  assert.equal(offline.names().length, catalog.size, 'purposes stay readable')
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
  let props
  const states = [{ id: 'all', label: '全部' }, { id: 'local', label: '本地' }]
  function Engine(value) {
    props = value
    const applies = value.query.trim() || value.state
    return value.children({ states, control: name => name === draft ? h('i', { role: 'switch' }) : name === history ? null : undefined,
      ...applies && { groups: ['others'], results: h('main', {}, value.offer('@miorin/dsh-session-unread')) } })
  }
  const fields = () => ui.all('input').filter(node => node.props.type === 'search')
  await act(async () => { ui.ctx.setService('atlasPluginSearch', { Engine }) })
  assert.equal(props, undefined, 'an earlier search plugin leaves basic search in place')
  await act(async () => { ui.ctx.setService('atlasPluginSearch', { Engine, supportsBundleFilter: true }) })
  assert.equal(props.includeBundle({ name: developer }), false)
  assert.equal(props.includeBundle({ name: tool, rows: [{ moduleName: developer }] }), false)
  assert.equal(props.includeBundle({ name: tool }), true)
  assert.equal(fields().length, 1)
  assert.equal(ui.all('i').length, 1)
  assert.ok(!ui.content().includes('已停用'), 'a switch that is still loading leaves its place empty')
  const entry = name => props.catalog.find(item => item.name === name)
  assert.ok(entry(history).installed && entry(history).keywords.includes('会话整理') && entry(history).category)
  assert.equal(entry(pkg).installed, true)
  assert.ok(props.workflowBadge(fbcc, 'FBCC'))
  assert.equal(props.workflowBadge(draft, 'Draft'), null)
  assert.equal(props.workflowBadge(harness, 'Harness'), null)
  assert.equal(props.packageTag(harness), null)
  assert.ok(props.packageTag('@miorin/dsh-macos-window-projection'))
  assert.equal(props.packageTag(draft), null)

  await ui.choose('本地')
  assert.equal(props.state, 'local')
  assert.equal(ui.all('main').length, 1)
  assert.equal(text(ui.all('main')[0]), '安装', 'a result offers the same action as the list')
  assert.equal(ui.all('i').length, 1, 'the list stays mounted under the results')
  assert.equal(ui.views().find(node => node.props['aria-current'])?.props['data-view'], 'others')
  await ui.show('others')
  assert.equal(props.state, 'local', 'jumping keeps the filter')
  await ui.choose('输入与写作')
  assert.deepEqual([props.state, props.topic], ['local', '输入与写作'])
  await ui.choose('清除筛选')
  assert.deepEqual([props.state, props.topic], [undefined, undefined])
  assert.equal(ui.all('main').length, 0)

  await act(async () => props.openDiscovery('@miorin/dsh-session-unread'))
  assert.match(text(ui.all('dialog')[0]), /查询安装版本/)
  await act(async () => ui.all('dialog')[0].props.onCancel())
  await search(ui, '草稿')
  await act(async () => ui.ctx.removeService('atlasPluginSearch'))
  assert.equal(fields()[0].props.value, '草稿', 'basic search takes over the same question')
  assert.ok(ui.names().includes(draft))
  assert.deepEqual(ui.requests.map(r => r.action), ['snapshot'])
})

test('a location filters the same series members out of the catalog and the search inventory', async context => {
  withBrowser(context)
  const unread = '@miorin/dsh-session-unread'
  const ui = mount(context, { ...base, members: [row(unread)] })
  const bundle = { name: unread, installed: true, enabled: true, meta: { title: { zh: '未读别急' } } }
  ui.bundles.push(bundle)
  await ui.render()
  const locate = id => act(async () => ui.all('button').find(n => n.props['data-map-region'] === id).props.onClick())
  await locate('composer')
  await search(ui, '未读别急')
  assert.deepEqual(ui.names(), [])

  let request
  function Engine(props) {
    request = props
    return props.children({})
  }
  await act(async () => ui.ctx.setService('atlasPluginSearch', { Engine, supportsBundleFilter: true }))
  const entries = name => request.catalog.filter(entry => entry.name === name).map(entry => entry.installed)
  assert.equal(request.topic, undefined)
  assert.deepEqual(entries(unread), [])
  assert.deepEqual(entries(history), [])
  assert.equal(request.includeBundle(bundle), false, 'the installed copy must not resurface as a third-party plugin')
  assert.equal(request.includeBundle({ name: pkg }), false)
  assert.equal(request.includeBundle({ name: tool }), true)
  assert.equal(request.includeBundle({ name: tool, rows: [{ moduleName: developer }] }), false)
  await locate('sidebar-list')
  assert.equal(request.includeBundle(bundle), true)
  assert.deepEqual(entries(unread), [true])
  assert.deepEqual(entries(history), [false])
  await search(ui, unread)
  await act(async () => ui.ctx.removeService('atlasPluginSearch'))
  assert.deepEqual(ui.names(), [unread])
})

test('the search service unfolds a result, and follows clicks to Profile while both sides are linked', async context => {
  withBrowser(context)
  const ui = mount(context, { ...base, members: [row(draft), row(pkg)] })
  let props
  const Engine = value => {
    props = value
    const unfolding = value.unfold(draft)
    return value.children({ results: value.query && h('main', { 'aria-expanded': unfolding.expanded }, unfolding.body) })
  }
  await ui.contribute(panel(draft))
  ui.sections.push('atlas-profile')
  await ui.render('plugins.tab', undefined, { node: profileNode(900), factory: ui.factory })
  await act(async () => { ui.ctx.setService('atlasPluginSearch', { Engine, supportsBundleFilter: true }) })
  await ui.show('series')
  await search(ui, '草稿')
  const main = () => ui.all('main')[0]
  assert.deepEqual([props.unfold(pkg), props.unfold(history)], [undefined, undefined], 'neither Universe nor a missing plugin')
  await act(async () => props.unfold(draft).toggle())
  assert.deepEqual([main().props['aria-expanded'], main().findAllByType('fieldset').length], [true, 1])
  props.openPackage(draft)
  assert.deepEqual(ui.opened.splice(0), [draft], 'components still open the details')

  await act(async () => { ui.api.follow(() => undefined) })
  await ui.click('双向定位')
  assert.equal(main().props['aria-expanded'], undefined)
  await act(async () => props.unfold(draft).toggle())
  assert.match(ui.content(), /在配置中没有对应的设置/)
  assert.equal(main().findAllByType('fieldset').length, 1, 'locating leaves open settings alone')
  assert.deepEqual(ui.opened, [])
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
/** Node counts as a computer. */
function onDevice(context, userAgent) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value: { userAgent } })
  context.after(() => Object.defineProperty(globalThis, 'navigator', previous))
}

function withBrowser(context, initial = {}) {
  const store = createMemoryStorage(initial)
  const previous = { ResizeObserver: globalThis.ResizeObserver, localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage') }
  globalThis.ResizeObserver = class { observe() {} disconnect() {} }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: store })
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
  assert.deepEqual(store.snapshot(), { 'dsh.atlas-universe.compare.v1': 'off' })
  await ui.unmount()
  await ui.render('plugins.tab', undefined, { node: profileNode(900), factory: settingsPage(calls) })
  assert.equal(ui.all('aside').length, 0)
  await ui.click('对照配置')
  assert.equal(ui.all('aside').length, 1)
  assert.deepEqual(store.snapshot(), {})
  ui.sections.pop()
  await act(async () => ui.emit('slot:settings.section'))
  assert.equal(ui.all('aside').length, 0)
  assert.ok(!ui.content().includes('对照配置'))
})

test('the list and the Profile column move as one, both ways', async context => {
  const store = withBrowser(context)
  const ui = mount(context, checked)
  let motions = []
  const start = () => { let end; motions = [{ finished: new Promise(resolve => { end = resolve }) }]; return () => act(async () => end()) }
  // Here the map needs more room beside the column than on the whole page. The tools always fit on one line.
  const part = lines => {
    const style = { setProperty(name, value) { style[name] = value } }
    return { style, dataset: {}, getBoundingClientRect: () => ({ height: lines(parseFloat(style.width)) }) }
  }
  const map = part(width => width < 600 ? 450 : 170), tools = part(() => 36), above = [tools, map]
  const ends = () => above.map(({ style, dataset }) => dataset.sliding === '' ? [style['--uv-folded'], style['--uv-halved'], style.width] : 'free')
  const node = element => element.props.className === 'dsh-universe'
    ? { clientWidth: 900, getAnimations: () => motions, getBoundingClientRect: () => ({ width: 900 }), querySelectorAll: () => above }
    : element.type === 'aside' ? { getAnimations: () => motions, closest: () => null } : null
  const page = () => ui.all('div').find(item => item.props.className === 'dsh-universe').props
  const split = () => page()['data-beside'] === ''
  // The stylesheet moves everything from this one attribute.
  const target = () => page()['data-compare'] === ''
  const settled = () => ui.all('aside')[0].props['data-settled'] === ''
  ui.sections.push('atlas-profile')
  await ui.render('plugins.tab', undefined, { node, factory: settingsPage([]) })
  assert.deepEqual([ui.all('aside')[0].props.inert, target(), settled()], [false, true, true], 'the column is there from the start')
  assert.deepEqual(ends(), ['free', 'free'], 'nothing slides yet')

  const closed = start()
  await ui.click('对照配置')
  assert.equal(ui.button('对照配置').props['aria-pressed'], false)
  assert.deepEqual(store.snapshot(), { 'dsh.atlas-universe.compare.v1': 'off' }, 'the choice does not wait for the motion')
  assert.deepEqual([ui.all('aside')[0].props.inert, target(), split()], [true, false, true], 'the list sets off with the column')
  const both = [['36px', '36px', ''], ['170px', '450px', '']]
  assert.deepEqual(ends(), both, 'both ends are known before the first frame')
  await closed()
  assert.deepEqual([ui.all('aside').length, split()], [0, false])
  assert.deepEqual(ends(), ['free', 'free'], 'at rest the content decides its own height')

  const opened = start()
  await ui.click('对照配置')
  assert.deepEqual([ui.all('aside')[0].props.inert, target(), split(), settled()], [false, true, true, false], 'a column that slides in does not fade in as well')
  assert.deepEqual(ends(), both)
  await opened()
  assert.deepEqual(ends(), ['free', 'free'])

  const interrupted = start()
  await ui.click('对照配置')
  const reversed = start()
  await ui.click('对照配置')
  await interrupted()
  assert.deepEqual(ends(), both, 'the motion that was turned around does not let go')
  await reversed()
  assert.deepEqual(ends(), ['free', 'free'])
  assert.deepEqual([ui.all('aside').length, ui.all('aside')[0].props.inert], [1, false], 'reopening keeps the column')

  const folded = start()
  await ui.click('对照配置')
  await folded()
  const unfinished = start()
  await ui.click('对照配置')
  const back = start()
  await ui.click('对照配置')
  await unfinished()
  assert.deepEqual([ui.all('aside').length, split(), target()], [1, true, false], 'a column that turns around on its way in slides back out')
  await back()
  assert.deepEqual([ui.all('aside').length, split()], [0, false])
  await ui.click('对照配置')

  start()
  await ui.click('对照配置')
  ui.sections.pop()
  await act(async () => ui.emit('slot:settings.section'))
  assert.deepEqual([ui.all('aside').length, split()], [0, false], 'a disabled Profile does not linger')
  assert.deepEqual(ends(), ['free', 'free'], 'and leaves no height behind')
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
  assert.deepEqual(store.snapshot(), { 'dsh.atlas-universe.compare.v1': 'off' })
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
  ui.bundles.push({ name: '@other/tool', installed: true, enabled: true }, { name: '@deepseek-ai/dsh-timeline', official: true, installed: false, enabled: false, availability: 'installation' })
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
  await from('preset', [developer, history, draft])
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

  await ui.choose('输入与写作')
  await ui.choose('清除筛选')
  assert.deepEqual(scrolled, [], 'rows that come back do not answer an earlier click')
  await from('tool', ['@other/tool'])
  assert.deepEqual([ui.view(), scrolled.splice(0)], ['others', [['@other/tool', 'center']]])
  await from('official', ['@deepseek-ai/dsh-timeline'])
  assert.deepEqual([ui.view(), scrolled.splice(0)], ['official', [['@deepseek-ai/dsh-timeline', 'center']]])
  await ui.show('waiting')
  await from('list', ['list'])
  assert.deepEqual([ui.view(), scrolled.splice(0).length], ['waiting', 1], 'a match in the current view stays there')
  await from('setting', [draft])
  assert.deepEqual([ui.view(), scrolled.splice(0).length], ['series', 1])

  await ui.click('双向定位')
  assert.equal(ui.api.linked(), false)
  await ui.open(draft)
  assert.deepEqual([ui.opened, asked.length, ui.inside(draft).open], [[], 4, true], 'rows unfold again')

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
  await act(async () => ui.emit('slot:settings.section'))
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
  await ui.choose('输入与写作')
  await act(async () => ui.api.open(draft))
  assert.equal(ui.view(), 'series', 'a healthy member is shown where it is used every day')
  assert.equal(ui.names().length, catalog.size)
  assert.deepEqual(focused.splice(0), [draft])
  assert.deepEqual(ui.opened, [])
  await ui.unmount()
  await ui.render('plugins.tab', undefined, { node })
  assert.deepEqual(focused, [], 'a visited target does not come back')
  const Engine = ({ query, children }) => children(query ? { results: h('main') } : {})
  await act(async () => { ui.ctx.setService('atlasPluginSearch', { Engine, supportsBundleFilter: true }) })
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

test('the map folds from the heading, stays folded, and is missing from the details of a plugin', async context => {
  withBrowser(context)
  const ui = mount(context, { ...base, members: [row(draft)] })
  const regions = (target = ui) => target.all('button').filter(n => n.props['data-map-region']).length
  await ui.render()
  assert.deepEqual([regions(), ui.button('地图').props['aria-expanded']], [6, true])
  await ui.click('地图')
  assert.deepEqual([regions(), ui.button('地图').props['aria-expanded']], [0, false])
  await ui.unmount()
  await ui.render()
  assert.equal(regions(), 0, 'folded state persists')
  await ui.click('地图')
  assert.equal(regions(), 6)

  const details = mount(context, { ...base, members: [row(draft)] })
  await details.render('plugins.bundle.config')
  assert.equal(regions(details), 0)
  assert.ok(!details.all('button').some(item => text(item) === '地图'), 'the details have no map to open')
})

test('incompatible platform plugins appear unfolded under a warning section grouped by platform', async context => {
  withBrowser(context)
  const macIds = ['@miorin/dsh-close-shortcuts', '@miorin/dsh-macos-window-projection']
  const desktopId = '@miorin/dsh-desktop-input'
  onDevice(context, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36')
  const ui = mount(context, { ...base, members: [row(draft), row(mobile)] })
  await ui.render()
  const section = () => ui.all('section').find(node => node.props['data-uv-incompatible'] !== undefined)
  assert.ok(section(), 'incompatible section rendered at the bottom')
  assert.match(text(section()), /可能不兼容于此平台。/)
  const groupTitles = () => section().findAllByProps({ className: 'uv-group' }).map(node => text(node.findByType('h3')))
  assert.deepEqual(groupTitles(), ['移动端已装 1 / 1'])
  const unfolded = () => ui.button('移动端').props['aria-expanded']
  assert.equal(unfolded(), true, 'unfolded by default')
  const inMain = () => ui.all('section').filter(node => node.props.className === 'uv-group' && !section().findAllByProps({ className: 'uv-group' }).includes(node))
    .flatMap(node => node.findAll(item => typeof item.type === 'string' && item.props['data-package']).map(item => item.props['data-package']))
  assert.ok(inMain().includes(desktopId) && macIds.every(id => inMain().includes(id)), 'matching Mac/desktop plugins stay in purpose groups')
  assert.ok(!inMain().includes(mobile), 'phone plugins leave purpose groups on Mac')
  assert.ok(ui.names().includes(mobile))
  await ui.click('移动端')
  assert.equal(unfolded(), false)
  await ui.click('移动端')
  assert.equal(unfolded(), true)

  await search(ui, '侧滑返回')
  assert.deepEqual(ui.names(), [mobile], 'a component title still finds its bundle')
  await search(ui, '')
  await ui.click('移动端')
  assert.equal(unfolded(), false)
  await act(async () => { ui.api.open(mobile) })
  assert.equal(unfolded(), true, 'a link to one opens the group')
  await ui.unmount()

  onDevice(context, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148')
  const phone = mount(context, { ...base, members: [row(draft)] })
  await phone.render()
  assert.equal(phone.names().length, catalog.size)
  const phoneSection = phone.all('section').find(node => node.props['data-uv-incompatible'] !== undefined)
  assert.ok(phoneSection && /可能不兼容于此平台。/.test(text(phoneSection)))
  const phoneIncompatTitles = phoneSection.findAllByProps({ className: 'uv-group' }).map(node => text(node.findByType('h3')))
  assert.deepEqual(phoneIncompatTitles, ['macOS已装 0 / 2', 'macOS · Windows · Linux已装 0 / 1'])
})

test('asking for the mobile place opens the group of phone plugins', async context => {
  withBrowser(context)
  const ui = mount(context, { ...base, members: [row(draft)] })
  await ui.render()
  await act(async () => { ui.all('button').find(node => node.props['aria-haspopup'] === 'menu').props.onClick() })
  await act(async () => { ui.all('button').find(node => node.props['data-uv-filter-tab'] === 'surface').props.onClick() })
  await act(async () => { ui.all('button').find(node => node.props['data-uv-surface'] === 'mobile').props.onClick() })
  assert.deepEqual(ui.names().sort(), ['@miorin/dsh-compact-topbar', mobile])
})

test('the map narrows the series to one place, together with the filter and the cards', async context => {
  withBrowser(context)
  const hub = '@miorin/dsh-activity-hub', rewind = '@miorin/dsh-session-rewind'
  const ui = mount(context, { ...base, members: [row(draft), row(hub)] })
  await ui.render()
  assert.match(ui.content(), /已装 1 \/ 14/, 'group count is pure numeric')
  const region = id => ui.all('button').find(n => n.props['data-map-region'] === id)
  const label = name => ui.cards().find(n => n.props['data-package'] === name).findAll(n => n.props.className === 'uv-where')[0]
  const near = () => ui.all('button').filter(n => n.props['data-near'] === '').map(n => n.props['data-map-region'])
  const filter = () => ui.all('button').find(n => n.props['aria-haspopup'] === 'menu')

  // The pointer over a row shows where the plugin appears. Touch has no pointer to follow.
  const list = ui.all('div').find(n => n.props.className === 'uv-view')
  const over = (name, pointerType) => act(async () => list.props.onPointerOver({ pointerType, target: { closest: () => name && { dataset: { package: name } } } }))
  await over(rewind, 'touch')
  assert.deepEqual(near(), [])
  await over(rewind, 'mouse')
  assert.deepEqual(near(), ['chat', 'composer'])
  await over(undefined, 'mouse')
  assert.deepEqual(near(), [])

  await act(async () => region('sidebar-bottom').props.onClick())
  assert.ok(ui.names().includes(hub))
  assert.ok(!ui.names().includes(draft), 'sidebar-list plugin filtered out')
  assert.match(text(filter()), /位置：侧栏底部/)

  // A purpose narrows it further. Places without any match are out of reach.
  await ui.choose('动态与提醒')
  assert.ok(ui.names().includes(hub))
  assert.deepEqual([region('right').props.disabled, region('sidebar-bottom').props.disabled], [true, false])
  await ui.choose('清除筛选')
  assert.equal(ui.names().length, catalog.size)

  // A card leads to its place without opening the row, and names the place that was asked for.
  assert.equal(text(label(rewind)), '对话')
  let stopped = 0
  await act(async () => label(hub).props.onClick({ stopPropagation() { stopped++ } }))
  assert.equal(stopped, 1)
  assert.equal(region('sidebar-bottom').props['aria-pressed'], true)
  await act(async () => region('sidebar-bottom').props.onClick())
  assert.equal(ui.names().length, catalog.size, 'the second click shows everything again')
  await act(async () => region('composer').props.onClick())
  assert.equal(text(label(rewind)), '输入框')
  assert.equal(text(label(mobile)), '输入框')

  // The filter also has the places that a map cannot show. They mean nothing to other plugins.
  await act(async () => filter().props.onClick())
  await act(async () => ui.all('button').find(n => n.props['data-uv-filter-tab'] === 'surface').props.onClick())
  assert.equal(ui.all('button').filter(n => n.props['data-uv-surface']).length, 9)
  await act(async () => ui.all('button').find(n => n.props['data-uv-surface'] === 'mobile').props.onClick())
  assert.equal(text(label(mobile)), '手机', 'changing the filter replaces the composer location')
  await ui.show('others')
  assert.equal(text(filter()), '筛选')
})

test('Mod+F reuses ctx.shortcuts, yields to user bindings and rejects non-matching inputs', async context => {
  const createShortcuts = (platform = 'macos') => {
    let entries = []
    const catalog = new Set(), input = new Set()
    return {
      platform,
      catalog: { getSnapshot: () => entries, subscribe: fn => (catalog.add(fn), () => catalog.delete(fn)) },
      observeFixedInput: fn => (input.add(fn), () => input.delete(fn)),
      setCatalog: next => act(async () => { entries = next; for (const fn of [...catalog]) fn() }),
      async send(gesture = {}, ctx = {}, type = 'keydown') {
        let consumed = false
        const event = type === 'reset' ? { type } : {
          type, consume() { consumed = true },
          gesture: { code: 'KeyF', control: false, alt: false, shift: false, meta: platform === 'macos', repeat: false, composing: false, defaultPrevented: false, ...gesture },
          context: { region: 'page', modal: null, target: null, ...ctx },
        }
        await act(async () => { for (const fn of [...input]) fn(event) })
        return consumed
      },
      counts: () => [catalog.size, input.size],
    }
  }

  let focused = 0, selected = 0, rects = [{}], hidden = null
  const inputNode = { disabled: false, focus() { focused++ }, select() { selected++ }, getClientRects: () => rects, closest: () => hidden }
  const take = () => { const pair = [focused, selected]; focused = selected = 0; return pair }
  const renderOpts = { node: el => el.props.type === 'search' ? inputNode : null }
  const ui = mount(context, { ...base, members: [row(draft)] })
  await ui.render('plugins.tab', undefined, renderOpts)
  const aria = () => ui.all('input').find(item => item.props.type === 'search').props['aria-keyshortcuts']
  assert.equal(aria(), undefined)

  const mac = createShortcuts('macos')
  await ui.unmount()
  ui.ctx.setService('shortcuts', mac)
  await ui.render('plugins.tab', undefined, renderOpts)
  assert.equal(aria(), 'Meta+F')

  await act(async () => { ui.all('button').find(n => n.props['aria-haspopup'] === 'menu').props.onClick() })
  assert.equal(ui.all('div').filter(n => n.props['data-uv-filter-popover'] !== undefined).length, 1)
  assert.deepEqual([await mac.send({}, { region: 'page' }), take()], [true, [1, 1]])
  assert.equal(ui.all('div').filter(n => n.props['data-uv-filter-popover'] !== undefined).length, 0)
  assert.deepEqual([await mac.send({}, { region: 'editable' }), take()], [true, [1, 1]])
  assert.deepEqual([await mac.send({ repeat: true }), take()], [true, [0, 0]])

  for (const [g, c, type] of [
    [{ code: 'Slash', meta: false }], [{ meta: false, control: true }], [{ shift: true }], [{ alt: true }],
    [{ control: true }], [{ secondCode: 'KeyG' }], [{ composing: true }], [{ defaultPrevented: true }],
    [{}, { modal: 'other' }], [{}, { region: 'terminal' }], [{}, {}, 'reset'],
  ]) assert.deepEqual([await mac.send(g, c, type), take()], [false, [0, 0]], JSON.stringify([g, c, type]))

  for (const [apply, restore] of [
    [() => { rects = [] }, () => { rects = [{}] }],
    [() => { hidden = {} }, () => { hidden = null }],
    [() => { inputNode.disabled = true }, () => { inputNode.disabled = false }],
  ]) { apply(); assert.deepEqual([await mac.send(), take()], [false, [0, 0]]); restore() }

  await mac.setCatalog([{ id: 'other.cmd', modified: false, conflicts: ['codeViewer.find'], issue: null, binding: { code: 'KeyF', modifiers: ['meta'] } }])
  assert.deepEqual([aria(), await mac.send(), take()], ['Meta+F', true, [1, 1]])
  await mac.setCatalog([{ id: 'custom.cmd', modified: true, conflicts: ['codeViewer.find'], issue: null, binding: { code: 'KeyF', modifiers: ['meta'] } }])
  assert.deepEqual([aria(), await mac.send(), take()], [undefined, false, [0, 0]])
  await mac.setCatalog([])
  assert.deepEqual([aria(), await mac.send(), take()], ['Meta+F', true, [1, 1]])

  await ui.unmount()
  assert.deepEqual(mac.counts(), [0, 0])

  const linux = createShortcuts('linux')
  ui.ctx.setService('shortcuts', linux)
  await ui.render('plugins.tab', undefined, renderOpts)
  assert.equal(aria(), 'Control+F')
  assert.deepEqual([await linux.send({ meta: true, control: false }), take()], [false, [0, 0]])
  assert.deepEqual([await linux.send({ meta: false, control: true }), take()], [true, [1, 1]])
  await ui.dispose()
  assert.deepEqual(linux.counts(), [0, 0])
})
