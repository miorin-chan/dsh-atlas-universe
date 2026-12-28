# 万物模块化改良计划 · 实现说明

本页记录依赖 DSH 内部细节的实现，供升级时复查。
离线目录和联动接口见[项目文档](README.md)，跳转体验见[产品设计](../DESIGN.md#与配置可选联动)。

## 页面按需加载

每个页面都会加载所有插件的 `client.js`，而多数访问不打开万物。
因此 `client.js` 只含页签、其他插件调用的 `atlasUniverse` 服务、包级标志的判断，以及它们用到的本机状态。
页面、全部词条和离线目录由 [panel-chunk.ts](../src/client/panel-chunk.ts) 汇总，构建为 `client.panel.js`，
启动后在后台下载，首次显示万物或使用目录内容时执行。

- [标识清单](../src/lib/flag-ids.ts)用于判断是否需要显示「须知」或「实验性」。
  直接打开命中的原生插件详情或配置安装核对时，也会加载[标签和说明](README.md#插件须知)，无需先打开万物。
- 配置打开时会调用 `refresh()`，随后读取 `suggestions()`。
  建议来自离线目录，所以 `refresh()` 也会执行这个文件；下载失败时没有建议，兼容提示不受影响。
- [lazy-panel.tsx](../src/client/lazy-panel.tsx) 决定何时下载，并在文件到达前显示等待、失败与重试，原因写在文件开头。
- 页签名先于页面出现，[tab-label.ts](../src/client/tab-label.ts) 因此重复了 `tab` 词条，由客户端测试保证两者一致。
- 两个文件都用到的模块只打包进 `client.js`，页面从那里读取它们的导出，因此本机状态只有一份。
  拆分方法写在 [client-panel.mts](../scripts/client-panel.mts)。

## 与配置互相跳转

`atlasUniverse` 服务为配置标题旁的链接提供两个方法：

- `openHome()` 清除上次的定位目标和预览，展开右栏，然后显示万物页签。
  展开只改当前状态，不写入浏览器保存的「对照配置」选择，刷新后仍按用户的选择显示。
- `embeds(close)` 判断一份设置页是否由万物嵌入。
  DSH 只向设置页传入 `close`，万物嵌入时总是传入同一个空函数，所以比较函数本身即可。

两处之间的过渡由配置实现，见 `dsh-atlas-profile` 仓库的 `docs/IMPLEMENTATION.md`。
它依赖右栏是 `aside`，且内部有一层可滚动的容器，调整右栏结构时需保留。

`open` 和 `openDiscovery` 仍负责定位到某个插件。
万物页未打开时，它们通过公开接口进入万物的插件详情。

`unfold(name)` 供右栏的列表按钮使用，在列表中定位一个已安装的插件并展开它的设置，返回是否已接手。
只有万物页打开时才返回 `true`，否则配置自行打开原生详情。
接手后若发现这一行不能展开，例如面板无法转接，由万物打开原生详情。

## 展开和收起右栏

标题、列表和右栏的位置都由同一个注册属性 `--uv-split` 推算，0 表示收起，1 表示展开。
[styles.ts](../src/client/styles.ts) 只对根元素上的这个值做过渡，因此两栏不会错开，
两个方向的节奏也相同，中途点击时由浏览器从当前值折返。
它不继承到更深的元素，否则每一帧都要重新计算整个列表和设置页的样式。

右栏在收起动画结束后才卸载，`useSettled` 通过根元素上的动画判断何时结束，因此根元素不应再有其他动画。
滑动期间右栏逐渐变窄，其中的设置页始终按展开后的宽度排版。
这个宽度由 [browser.tsx](../src/client/browser.tsx) 量出后写入 `--uv-half`。

列表上方的工具行在半宽下可能需要多一行，滑动途中还会经过几种别的排法，任其撑开会让列表来回跳动。
因此 [browser.tsx](../src/client/browser.tsx) 的 `useSlide` 在滑动开始时按全宽和半宽各量一次列表上方各部分的高度。
滑动期间，高度由 `--uv-split` 在两者之间推算，列表便与右栏同步移动。
静止时，高度仍由内容决定。搜索框换行时，由 [toolbar.tsx](../src/client/toolbar.tsx) 让它在新位置淡入。
`useSlide` 还报告右栏是否仍在途中，因此展开到一半再收起时，右栏滑回去后才卸载。

地图在宽页面上固定为 `--uv-half` 宽，右栏展开时占的正是路线的位置，所以地图不动，路线淡出后卸载。
页首的高度须始终由地图决定。路线的文字因此都只占一行，被右栏挤窄时也不会换行撑高页首。

## 吸顶的工具行和用途导航

工具行用 `position: sticky` 停在 `--uv-head` 处，也就是 DSH 页头的下沿。
[toolbar.tsx](../src/client/toolbar.tsx) 的 `usePlace` 监听 `data-plugin-body` 的滚动，
列表顶边越过工具行下沿后才显示用途导航，并标出最后一个越过导航的用途。
导航用绝对定位盖在列表上，出现和消失都不改变列表的高度。

列表末尾的用途可能滚不到顶。点它之后以点击为准，直到用户自己滚动、点按或按键。
`usePlace` 还写入两个高度：`--uv-lead` 是窄页面上视图那一行的高度，工具行按它上移，只留搜索框；
`--uv-tools` 是留下部分的高度，卡片据此设置 `scroll-margin-top`，定位时不会被工具行盖住。
找不到滚动容器时，工具行仍可使用，只是没有导航。

## 双向定位

开关、轮换次序和提示都由万物持有，两栏只报告点击和显示结果。
`atlasUniverse` 服务为此提供三个方法，配置未提供对应实现时，不显示「双向定位」按钮：

- `linked()` 返回当前是否开启。
- `follow(show)` 登记右栏的定位函数，返回取消登记的函数。
  左栏点击插件时，万物调用 `show(name, turn)`，`turn` 是同一条目连续点击的次数。
  配置滚动到对应位置，返回标题、序号和总数，没有对应条目时返回 `undefined`。
- `locate(entry, names)` 由右栏调用，传入条目标识和它对应的包名，万物在左栏轮流定位这些包。

被点击的一栏需要保持不动，下一次点击才能落在同一条目上。
右栏平时随页面滚动到顶部后固定，定位期间则固定在开启时的位置。
位置由 [browser.tsx](../src/client/browser.tsx) 量出后写入 `--uv-hold` 和 `--uv-hold-column`。

依赖的内部细节：插件页的滚动容器带有 `data-plugin-body`，并在末尾留有内边距。
网格末尾另加一行，伸进这段内边距，否则列表滚到底时右栏会被顶上去。
找不到这个容器时，右栏按平时的方式固定，定位仍然可用。

## Hack：在列表中显示插件的设置面板

插件把设置面板登记在 `plugins.bundle.config` 插槽，DSH 只允许原生插件页渲染这个插槽，也没有公开接口让别处显示。
[panels.ts](../src/client/panels.ts) 因此把每个面板再登记一份，放进万物自己的私有插槽。
面板仍由 DSH 渲染，翻译、注入、状态和错误隔离都与原生页相同，万物不复制也不改写面板代码。

万物用 `registerFactory` 定义 `dsh-atlas-universe.plugin-panel`，
它的子插槽 `dsh-atlas-universe.plugin-config` 存放这些副本。
登记项变化时逐个对照，只替换变过的，其余面板不会重新挂载。
卸载时随 factory 一起移除，不改动原来的登记。

依赖的内部细节，均来自 `@deepseek-ai/dsh-client-ui-slots` 和插件页：

- `slots.entriesOfSlot()` 返回每个包当前生效的登记项，其中的 `component`、`locale`、
  `inject` 和 `store` 可以原样再登记一次。
- 面板只接收 `view: 'page'`，不依赖插件页传入的其他内容。
- `registerFactory` 接受 `children`，标签页的 `renderFactorySlot` 能渲染它。
- `settings.section` 的登记项带有 `module`，万物据此找到插件自己的设置页，再用 `settings.section.view` 显示。

同一个面板可能同时挂载两份，例如列表和搜索结果都展开了它，各自的未保存输入互不影响。
`inject` 会为副本再执行一次。自己声明了子插槽的面板不能登记两次，因此不转接。

以下情况点击整行会退回原生详情：

- 面板声明了子插槽，或再次登记时抛错。
  只影响这一个插件，抛错时在控制台留下警告。
- `registerFactory` 不存在或拒绝定义。
  所有插件都退回，并留下一条警告。

面板在渲染时出错，由 DSH 的错误边界在原位提示，「查看插件详情」仍然可用。
系列插件的面板靠容器上的 `data-dsh-aggregate-member` 切换到嵌套样式，省去重复的标题。

生态外插件的说明文档用 `pluginManager.readBundleDetail` 读取，与原生详情相同，已安装的包只读本地文件。
宿主要求传入第三个参数，尽管类型把它标为可选。
文档旁的图片由宿主的 `api/plugin-manager/detail-file` 提供，这个地址没有公开说明，失效时只是图片不显示。

## Hack：选中万物页签

当前 DSH 的 `pluginNavigation` 能打开插件列表、插件详情和内置设置，但每个方法都会切到「已安装」。
插件贡献的页签只能在页面内部选中，因此 [open-tab.ts](../src/client/open-tab.ts) 改为读取插件页登记的状态。

依赖的内部细节，均来自 `@deepseek-ai/dsh-client-ui-plugin-manager` 的客户端入口：

- 插件页登记在 `main` 插槽，`key` 为 `plugins`，登记项带有 `store`。
- `store.create()` 每次返回同一个共享实例。
- 实例的 `actions.setTab(id)` 选中页签，原生页签栏也调用它。

打开时先用公开接口 `openList()` 显示插件页并退出详情，再选中万物页签。
代码只读取登记项并调用这个动作，不改写 DSH 的登记、状态或页面结构。

登记项、`store` 或动作缺失，两次 `create()` 得到不同实例，或读取抛错时，都视为失效。
此时改用公开接口 `pluginNavigation.openBundle('@miorin/dsh-atlas-universe')` 打开万物的插件详情。
那里能维护版本，但没有「系列」列表和右侧的配置栏。
若动作仍在但含义改变，代码无法察觉，需要靠下面的实测发现。

## 避开插件页的页头和底边

滚动时，右栏要停在插件页的页头下方，窄屏的应用栏要贴住窗口底边。
DSH 没有公开这两处尺寸，[样式](../src/client/styles.ts)读取插件页自己使用的变量，并兼容它的两种写法：

- `--plugin-header-scroll-padding` 直接给出应避开的高度。
  此时页面底部的 48px 留白属于滚动区。
- `--plugin-header-compact-height` 只给出固定页头的高度，留白则属于页签内容。

`--uv-head` 和 `--uv-foot` 把两种写法换算成同样的含义，其余样式只用这两个变量。
两个变量都不存在时按没有页头处理，页面仍可使用，但右栏滚动后可能被页头盖住。

## 升级 DSH 时复查

1. 先看 `pluginNavigation` 是否已能选中插件贡献的页签。
   能就改用它，并删除 `open-tab.ts` 和本节说明。
2. 看 DSH 是否已能在别处显示插件的设置面板。
   能就改用它，并删除 `panels.ts` 中的转接和对应说明。
3. 滚动万物页，看工具行和右栏是否仍完整停在页头下方。
   再在窄页面的「配置」视图改动一项，看应用栏是否贴住底边。
4. 在工作区根目录运行以下脚本，在一次性 DSH Web 中核对：
   - `node tools/atlas-leaf-pilot/universe-settings.mts` 检查用途导航、展开、保存、启停、说明文档和退回。
   - `node tools/atlas-leaf-pilot/universe-links.mts` 检查往返跳转和双向定位。

[客户端测试](../test/client.test.mts)覆盖页签选择、嵌入判断、面板转接和各种失效情形的回退。
