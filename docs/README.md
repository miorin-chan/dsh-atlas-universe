# 万物模块化改良计划 · 项目文档

- [中文使用指南](../README.zh.md)与[英文使用指南](../README.md)说明源码安装、版本核对和使用限制。
- [产品设计](../DESIGN.md)记录目标体验、维护边界与验收标准。
- [实现说明](IMPLEMENTATION.md)记录与配置互相跳转的接口，以及依赖 DSH 内部细节的部分和失效时的回退。
- [项目约定](../AGENTS.md)记录开发与验证规则。

## 维护离线目录

在多仓工作区更新[成员清单](../src/lib/catalog.ts)后，同步[用途分类、别称和建议](../src/lib/discovery.ts)。
运行 `node scripts/generate-discovery.mts` 从各成员的本地化资料更新目录，
再用 `node scripts/generate-discovery.mts --check` 核对。
页首的路线取自配置的预设，因此先在 `dsh-atlas-profile` 中运行 `npm run build`。
脚本同时把各成员的 `icon.svg` 收进[离线图标](../src/client/discovery-icons.ts)，未安装的成员也能显示图标。
正常安装、构建和搜索只用本仓保存的目录。
推荐从中选取未安装且没有中断恢复记录的日常功能。

每个新成员在[工作方式判断表](../src/lib/workflow.ts)中按[提醒标准](../DESIGN.md#工作方式变化)选择一次。
`null` 不提醒，`summary` 复用已明确写出变化的八语简介，`note` 使用[专门说明](../src/lib/workflow-notes.ts)。
系列外的插件可以单独列入 `Other`，不因此进入版本清单。
万物向增强搜索和配置提供 `workflowBadge(name, title)`，按完整包名返回独立按钮或 `null`。
原生 `plugins.detail.badge` 仅在插件包详情页显示文字标签。
说明与页面一起按需加载，无需启用目标插件。

万物通过可选客户端服务 `atlasPluginSearch.Engine` 使用增强搜索。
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
