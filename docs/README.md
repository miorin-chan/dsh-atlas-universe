# 万物模块化改良计划 · 项目文档

- [中文使用指南](../README.zh.md)与[英文使用指南](../README.md)说明源码安装、版本核对和使用限制。
- [产品设计](../DESIGN.md)记录目标体验、维护边界与验收标准。
- [实现说明](IMPLEMENTATION.md)记录与配置互相跳转的接口，以及依赖 DSH 内部细节的部分和失效时的回退。
- [项目约定](../AGENTS.md)记录开发与验证规则。

## 维护离线目录

在多仓工作区更新[成员清单](../src/lib/catalog.ts)后，同步[用途分类、别称和建议](../src/lib/discovery.ts)。
成员资料或插件的包级标志有变化时，在工作区根目录运行以下命令，统一重新生成配置与万物的离线目录。

```sh
node tools/dsh-release/cli.mts catalog
node tools/dsh-release/cli.mts catalog --check
```

脚本同时把各成员的 `icon.svg` 收进[离线图标](../src/client/discovery-icons.ts)，未安装的成员也能显示图标。
将生成结果随万物提交。单仓构建、测试和用户端搜索只用本仓保存的目录。
推荐从中选取未安装且没有中断恢复记录的日常功能。

### 插件须知

各插件在自己的 `atlas/settings.json` 顶层声明 `flags`，与 `owner` 和 `items` 并列。
三个标志可以分开或同时使用。

- 符合[须知标准](../DESIGN.md#插件须知)时，把 `en zh ja de es fr pt ru` 八语说明直接填入 `flags.workflowImpact`。
  提供这组文字即显示风车。与插件简介相同的说明也要写全八语，生成时自动复用相同的字符串。
- 仍在试验阶段的插件声明 `flags.experimental: true`，显示[「实验性」标签](../DESIGN.md#实验性标签)。
  万物统一提供[各种标志的八语文字](../src/lib/workflow-notes.ts)。
- 只为一部分设备设计的插件用 `flags.platforms` 列出适用平台，显示[平台图标](../DESIGN.md#平台图标)。
  可选 `mobile`、`macos`、`windows`、`linux`，按这个顺序写且不重复。
  适用于所有平台时不写。只写 `mobile` 的插件要在自己的客户端入口判断设备，不是手机就不注册任何内容。
  判断方法照抄[侧滑返回的 `phone.ts`](../../dsh-mobile-swipe-back/src/client/phone.ts)，
  与[万物的 `isPhone`](../src/lib/platform.ts) 和配置插件的
  [`devicePlatform`](../../dsh-atlas-profile/src/lib/platform.ts) 一致，修改时要同步各手机插件和这两处。

撤下标志时删除对应的键，保留原设置项和偏好。
增删标志或修改译文后都要重新生成目录。设置声明仍随插件打包。
配置插件把带前两种标志的设置移到[需要先了解的设置](../../dsh-atlas-profile/DESIGN.md#需要先了解的设置单独放)，
并按 `flags.platforms` 严格过滤只展示适配当前设备的插件与预设。
因此增删标志后，在工作区根目录运行 `node tools/dsh-release/cli.mts catalog` 即可同时刷新配置与万物的离线目录。

统一生成工具 `tools/dsh-release/catalog.mts` 读取同级 `dsh-*` 仓库的设置声明，核对版本 `1`、目录名、
包名和 `owner`，并检查全部 `plugins/*/icon.svg` 是否存在跨插件重复的内联 SVG `id`。
遇到未知标志、错误的标志值、缺译、空白、英文占位或多余语言时，生成会在写入前停止并指出来源。
系列外插件也可声明提醒，安装和版本维护范围仍由成员清单决定。

该命令同时写出万物的离线产物：入口使用[标识清单](../src/lib/flag-ids.ts)按完整包名分别匹配三种标志。
[离线正文](../src/lib/discovery-data.ts)随页面按需加载，无需启用目标插件。

### 与搜索和配置联动

增强搜索通过 `packageTag(name)` 在标题旁显示平台图标和「实验性」标签，通过 `workflowBadge(name, title)` 在行尾显示风车。
配置核对安装项时通过 `atlasUniverse.workflowBadge(name, title)` 一次取得该包的图标、标签和风车。
原生 `plugins.detail.badge` 只在插件包详情页显示，图标旁写出名称。DSH 没有设备和操作系统图标，
因此由 [`@miorin/dsh-client-micro-ui/platform-icon`](../../../packages/dsh-client-micro-ui/src/platform-icon.tsx)
统一提供，与配置插件共用同一实现。
未命中的包不占位置。

万物通过可选客户端服务 `atlasPluginSearch.Engine` 使用增强搜索。
服务须声明 `supportsBundleFilter`，在生成结果和状态计数前用万物传入的 `includeBundle` 筛选原生清单。
这样基础和增强搜索都能排除独立的开发工具。旧服务缺少这项能力时，万物使用基本搜索。
地图、搜索框、「筛选」菜单、视图和它们的状态都由万物持有，因此有没有插件搜索，页面布局都相同。
`Engine` 接收关键词、状态、用途、目录和导航入口，通过 `children` 返回结果、状态选项和单个插件的行尾开关。
万物还传入 `unfold(name)`，返回展开状态、切换函数和展开的内容，结果行原样放在包的下方。
它返回 `undefined` 时，结果行改用 `openPackage` 进入原生详情。
[设置面板的转接方式](IMPLEMENTATION.md#hack在列表中显示插件的设置面板)只由万物负责。
没有这个服务时，[基本搜索](../src/client/search.tsx)按同一约定返回名称和用途的匹配结果。
行尾操作的卡片尺寸在[万物](../src/client/styles.ts)和插件搜索的样式中各写一份，需要一起修改。
配置通过 `atlasUniverse` 订阅本机状态，调用 `suggestions` 和 `openDiscovery`。
万物页通过 DSH 的 `settings.section.view` 显示配置登记的 `atlas-profile` 设置页，只传入标识和空的关闭回调。
配置凭这个回调[认出自己在万物中](IMPLEMENTATION.md#与配置互相跳转)。
草稿、权限和应用都由配置处理。配置停用或当前 DSH 不提供该入口时，不显示右栏和开关。
万物页打开期间，`open` 和 `openDiscovery` 在原页定位，其他位置调用时先导航到万物。
`unfold` 只在万物页打开期间有效，[定位并展开一个插件](IMPLEMENTATION.md#与配置互相跳转)。
三个入口都在服务退出时解除联动。安装确认只在当前预览有效，宿主再次核对清单、注册表和目标版本。

## 插件详情

标题和简介随 DSH 界面语言切换。详情正文只有[中文](DETAIL.zh.md)和[英文](DETAIL.md)两份，其他语言回退到英文。
