# 万物模块化改良计划 · 实现说明

本页记录依赖 DSH 内部细节的实现，供升级时复查。
离线目录和联动接口见[项目文档](README.md)，跳转体验见[产品设计](../DESIGN.md#与配置可选联动)。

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

## Hack：选中万物页签

DSH 0.3.0-rc.4 的 `pluginNavigation` 能打开插件列表、插件详情和内置设置，但每个方法都会切到「已安装」。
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

## 升级 DSH 时复查

1. 先看 `pluginNavigation` 是否已能选中插件贡献的页签。
   能就改用它，并删除 `open-tab.ts` 和本节说明。
2. 否则在工作区根目录运行 `node tools/atlas-leaf-pilot/universe-links.mts`，在一次性 DSH Web 中核对往返跳转和双向定位。

[客户端测试](../test/client.test.mts)覆盖页签选择、嵌入判断和各种失效情形的回退。
