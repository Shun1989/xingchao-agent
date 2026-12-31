# 静水航台 · 星潮航局 UI 决选

**选中 001「静水航台」**。在现有舰队横幅和独立舰长区域之间，把最稳定的阅读空间留给任务、回执和产物。用紧凑的纹章目录比较团队，用可编辑的起步项降低首次录入成本。用户切换到历史记录时，先看版本是否仍可用，再展开凭据。完整对比见[十组共 100 套方案](alternatives.md)，交付边界见[产品约定](../../PRODUCT.md)和[本项目设计系统](../../DESIGN.md)。

## 选择依据

按日常场景推定优先级。典型工作是先查找团队，再录入需求、补正、复核升版、查看 DVP&R 和返回对话。需要同时照顾普通问答与多版本工程核对。此推定来自现有项目用途和使用路径，未进行用户访谈、眼动实验或操作计时。

| 候选         | 连续性 / 追溯 / 可读 / 识别 / 兼容 | 加权分 | 适合的工作及取舍                                                                                                                   |
| ------------ | ---------------------------------- | -----: | ---------------------------------------------------------------------------------------------------------------------------------- |
| 001 静水航台 | 5 / 5 / 5 / 4 / 5                  |     98 | 保留现有分栏和确认步骤。模板只填草稿，历史显示版次、退回原因和验证状态。舰长在独立区域让出正文。缩窄窗口后，多份报告需要先后查看。 |
| 002 船务索引 | 5 / 5 / 4 / 3 / 4                  |     90 | 同屏能扫过更多任务，版本字段横向对齐。大量批次巡检适用。窄窗要折叠多列，人物和长篇对话退居次位，必须维护列表和详情的同步。         |
| 003 航海公报 | 4 / 5 / 5 / 4 / 4                  |     88 | 段落与来源对读好，适合长时间复核已完成的报告。多次往返编队与正文则要反复定位，需要新的目录与段落锚点。                             |
| 031 起步卡片 | 4 / 5 / 4 / 4 / 4                  |     85 | 首次填写很有价值，空白状态之外的使用场景覆盖不足。取其可编辑模板作为 001 的局部实现。                                              |

### 可复算的分档

每项 1–5 分，5 表示直接支持，4 表示存在一项局限，3 表示需要明显妥协，2 表示需要额外系统支持，1 表示与当前约束冲突。以下为对每个候选进行相同判断时的锚点。加权分 = 连续性 × 7 + 追溯 × 5 + 可读 × 3 + 识别 × 2 + 兼容 × 3。

| 判断项     | 主要权重 | 高分依据                                     | 需要降分的情况                                       |
| ---------- | -------: | -------------------------------------------- | ---------------------------------------------------- |
| 任务连续性 |      35% | 选团、起草、改错、交付、找回能串成同一条路径 | 只优化某一环、需要反复跨窗或丢失当前选择             |
| 证据追溯   |      25% | 能反查版本、责任、原始凭据，保留失败和待验证 | 只给摘要、混淆试验与计划、旧版仍可被误用             |
| 可读与可达 |      15% | 宽窄窗、长编号、键盘与高对比都有明确处理     | 密集横向信息、低对比叠层、仅靠颜色或悬停             |
| 舰队辨识   |      10% | 原创舰队、人物和编队关系能够被识别与区分     | 严重压缩角色、泛化成任意产品的主界面                 |
| 工程兼容性 |      15% | 可复用原路由、主题、权限和台账               | 依赖新窗口协议、索引系统、全新权限或未接入的测量数据 |

**敏感性**　若专门做任务巡检，002 的密度优势在现有权重中没有单列。单做文档校对则应重新测量 003 的阅读收益。001 的高分是本次权重下的相对排序，不能换算成用户满意度、通过率或可访问性合规度。100 套交付为有不同布局、操作、局限与反证测试的文字设计，只有选定方向进入代码。其他方向中的局部做法可以合并，无须构建 100 个应用。

## 一手依据与取舍

2026-12-31 核对 GitHub 仓库、提交和许可。下表日期是所读提交的 UTC 日期。链接固定到对应版本，保存设计想法的来源。项目使用自行编写的方案与本有资产，未复制上游实现、插图、标志或专有字体。

| 来源与提交                                                                                                                  | 提交日期与许可                                                                                                                                   | 可观察的做法                                                                                                                                                                                                                                                                                                                                                      | 星潮航局的取舍                                                                                                                     |
| --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| [Google Labs · DESIGN.md](https://github.com/google-labs-code/design.md) · 326ec86                                          | 2026-12-09 · [Apache-2.0](https://github.com/google-labs-code/design.md/blob/326ec860e51fce0241ce4d750df0fe880a374759/LICENSE)                   | [格式与设计变量](https://github.com/google-labs-code/design.md/blob/326ec860e51fce0241ce4d750df0fe880a374759/docs/spec.md)、[示例](https://github.com/google-labs-code/design.md/blob/326ec860e51fce0241ce4d750df0fe880a374759/examples/atmospheric-glass/DESIGN.md)。把机器可读的设计变量与人工可读的理由放在同一文档。                                          | 统一底面、文字、焦点、控件、圆角和间距的角色。示例 Atmospheric Glass 仅借环境与前景分层，正文和审批保持稳固背景。                  |
| [Google Labs · Stitch Skills](https://github.com/google-labs-code/stitch-skills) · 5f0a59a                                  | 2026-12-22 · [Apache-2.0](https://github.com/google-labs-code/stitch-skills/blob/5f0a59a4b58fd4e1eac60b95447bfb8005412902/LICENSE)               | [设计系统管理说明](https://github.com/google-labs-code/stitch-skills/blob/5f0a59a4b58fd4e1eac60b95447bfb8005412902/plugins/stitch-design/skills/manage-design-system/SKILL.md)。区分获取已有系统、创建或更新系统、再应用于页面的步骤。                                                                                                                            | 先定位已有主题和皮肤，再统一港口、航海图、补给、聊天的样式。未安装技能，未传输工作区或创建外部项目。                               |
| [Google · Material Design Icons](https://github.com/google/material-design-icons) · 10ecc14                                 | 2026-10-23 · [Apache-2.0](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/LICENSE)                 | [两套图标的说明](https://github.com/google/material-design-icons/blob/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/README.md)。区分传统图标与可变字体符号，图标应有一致的形态与使用语境。                                                                                                                                                                             | 保留已有 Lucide 组件与原创十团纹章。选中态加勾和文字描述，第三方包缺原生纹章时使用通用图形。未混入新字体或图标包。                 |
| [Material Foundation · Material Color Utilities](https://github.com/material-foundation/material-color-utilities) · 8423f34 | 2026-12-30 · [Apache-2.0](https://github.com/material-foundation/material-color-utilities/blob/8423f34a2301508615a2e010e9f05c20bcc8d769/LICENSE) | [DynamicColor](https://github.com/material-foundation/material-color-utilities/blob/8423f34a2301508615a2e010e9f05c20bcc8d769/typescript/dynamiccolor/dynamic_color.ts)。前景色需要依赖所在背景及对比曲线，背景可以不止一个。                                                                                                                                      | 复查普通、选中、聚焦、高对比和弹层的文字组合。此仓属于 Material Foundation，单列为补充，未将其归为 Google 账号项目，也未嵌入算法。 |
| [Apple · Food Truck](https://github.com/apple/sample-food-truck) · 3954a76                                                  | 2023-02-10 · [MIT](https://github.com/apple/sample-food-truck/blob/3954a769e99f3cc53297d94f2b960ceb2665b3d6/LICENSE.txt)                         | [导航代码](https://github.com/apple/sample-food-truck/blob/3954a769e99f3cc53297d94f2b960ceb2665b3d6/App/Navigation/ContentView.swift)。侧栏维护选择项，详情使用独立的导航路径，可以在不同层次切换。                                                                                                                                                               | 沿用左侧一级导航与可收起的辅助面板。当前团队、选中的任务和键盘焦点分开表达。没有复制 SwiftUI 布局或示例插图。                      |
| [Apple · Backyard Birds](https://github.com/apple/sample-backyard-birds) · 1843d56                                          | 2023-12-06 · [MIT](https://github.com/apple/sample-backyard-birds/blob/1843d5655bf884b501e2889ad9862ec58978fdbe/LICENSE.txt)                     | [共享选择状态](https://github.com/apple/sample-backyard-birds/blob/1843d5655bf884b501e2889ad9862ec58978fdbe/Multiplatform/ContentView.swift)、[自适应网格](https://github.com/apple/sample-backyard-birds/blob/1843d5655bf884b501e2889ad9862ec58978fdbe/Multiplatform/Backyards/BackyardGrid.swift)。不同导航呈现共用选择状态。示例还以最小单元宽度控制网格列数。 | 舰队名录按可用空间排布，宽窄切换延续当前团队。未照搬平台阈值、标签导航、付费机制或原图。                                           |

Apple 的补充参照包括 [Sidebars › Best practices](https://developer.apple.com/design/human-interface-guidelines/sidebars)、[Split views › Best practices](https://developer.apple.com/design/human-interface-guidelines/split-views)、[Focus and selection › Best practices](https://developer.apple.com/design/human-interface-guidelines/focus-and-selection)、[Color › Best practices](https://developer.apple.com/design/human-interface-guidelines/color) 和 [Accessibility › Vision](https://developer.apple.com/design/human-interface-guidelines/accessibility)。例如焦点建议 “Avoid changing focus without people’s interaction.” 对应到本项目，只在用户触发起步或补正时将焦点送回目标输入框，后台状态更新不应主动抢走焦点。此处为跨平台产品判断，不表示 Apple 或 Google 对本项目背书。

## 交付核对路径

| 路径                                                                                                                                 | 采用的设计决定                                                                       | 检查方式                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| [舰队港口](../../src/routes/Fleet/index.tsx)                                                                                         | 横幅只强调当前团队、职责与规划入口。紧凑纹章名录补充选中标记，右侧角色不进入阅读流。 | 先选内置团队，再选未配置本地纹章的军团。确认两者都有名称、选中标记和当前操作。     |
| [航海图](../../src/routes/Voyage/index.tsx)                                                                                          | 起步选项只在空白草稿出现，填入后保留可编辑文本和人工确认。                           | 选择示例后修改单位，未确认不得出航。缺项退回时验证原文仍在，修改后须重新生成计划。 |
| [历史回执](../../src/routes/Voyage/MissionHistory.tsx)                                                                               | 先展示当前状态，再展开交接与证据。标明退回、重评和计划过期。                         | 对照 A、B 两版，旧版能回看，过期记录不应提供原样重试。无实测时保持待验证。         |
| [对话](../../src/routes/Chat/index.tsx) 与 [材料](../../electron/chat/turn-output-finalizer.ts)                                      | 标题与输入对齐，长文件为独立阅读对象。                                               | 从任务追到生成文件，核对内容与任务版本一致。返回后能继续查阅历史。                 |
| [补给](../../src/routes/Supply/index.tsx)、[知识](../../src/routes/Knowledge/index.tsx)、[设置](../../src/routes/Settings/index.tsx) | 同一层级共用表面和焦点语义。区分资源存在、当前启用、实际使用。                       | 重读导入与选用状态，检查可见配置不会被误解为权限或登录成功。                       |

这些是评审标准。实际运行与检查结果以同版软件审查和发布记录为准。
