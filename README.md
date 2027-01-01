<div align="center">
  <img src="resources/branding/xingchao-logo.svg" width="112" alt="星潮航局标志" />
  <h1>星潮航局 · Xingchao Navigation</h1>
  <p><strong>本地优先、会交付真实文件的多 Agent 桌面工作台</strong></p>
  <p>原创航海世界观 · 动态团队主题 · Windows / macOS · 自带模型接入</p>
</div>

> 当前状态：本地可交付的完整皮肤首版。十个原创航海团、六十名 Agent、航海图、全局皮肤运行时与补给包管理器已经进入代码；十支舰队均具备独立背景、前景、材质、纹章和舰长呈现，并通过本地视觉与桌面验收。舰长采用高品质分层动态效果并联动语音状态；预留 Live2D 接口，当前不是 Live2D。五层长期记忆和任务生命周期已落地，签名安装器和完整应用发行仍未完成。

**当前源码预览 [0.1.0-beta.27](https://github.com/Shun1989/xingchao-agent/releases/tag/source-preview-v0.1.0-beta.27)** 已接通[本机工程检查与文件验收](docs/actuator-engineering.md)。在 Windows x64 上选择 SOLIDWORKS 中已打开、已保存的平级装配，重算丝杠传动工作点，读取当前配置与引用零件，检查静态实体干涉并生成 BOM。核对结果后可发起六岗资料验收，另存工程 ZIP。

支持[六岗并行协作](docs/actuator-team.md)。六名执行器专家分别领取任务、并行交稿、交叉复核。需要修改的稿件回到原负责人。六份最新版都通过且没有未决项后，澜汐统一验收，仍可指定岗位退回。每次交付、退回原因和终审结果都能在本机回查并导出。

在「补给仓」点击「安装随附军团」，再确认选用。打开「航海图」，可做[丝杠执行器初算](docs/actuator-sizing.md)、按专业派工、从待办继续上次工作、查看旧计划遗留异常并导出[变更影响清单和六岗交接单](docs/actuator-desk.md)。详见[两款产品对标和实测差距](docs/product-benchmark/README.md)。

在设置中选用支持 Chat Completions 的自定义模型。在「航海图」填写普通目标并展开「六岗并行协作」，或在任务运行历史的「六岗核对事项」发起本项目评审。确认后使用同一模型分别发送各岗请求，最多四路同时运行，顺利完成需 13 次，含重试和整改最多 39 次，可能计费。评审只涉及文本资料。

支持把座椅执行器行程试验逐件追溯到需求、军团 DV 项和 DVP&R 版本。在「航海图 → 任务运行历史」找到已完成的计划，展开「试验报告与追溯」。先导出初测模板，按[试验报告指南](docs/seat-evidence.md)填入结构化 JSON。正式报告须将初测模板的 `demo` 改为 `false`。可另选原始 PDF 核对摘要。

超差件可按编号查找，从该件导出整改、复验或复核模板。复验仍超差或复核退回时，继续下一轮整改。每次读数和处置都保留在本机任务台账中，可另存 Markdown 追溯报告。需求或计划升版后，旧记录只读，仍可导出。

还没有计划时，先从航海图选择「登记行程需求」，填入[需求示例](docs/seat-handoff.md)并确认。军团交接完成后复制当前 DV 编号，选择「编制 DVP&R」，按[验证计划指南](docs/seat-dvp.md)补齐样件和试验条件。主进程生成的 `DVP-R-Plan.md` 保持计划时的原貌。详见[界面方案决选](docs/design-review/selection.md)、[712 项行为审查](docs/software-review/results.md)和[本版验收记录](docs/weekly-reports/2026-12-31-beta11.md)。

交接沿用内置 OpenCode 的 [Plan 权限限制](docs/weekly-reports/2026-12-28.md)。本地主进程负责登记与核对，军团主责的单轮任务接收回执。普通任务和外接 Agent 仍沿用原有流程。

本版提供源码和六人执行器设计军团内容包 1.0.1，知识绑定保持 1.0.0。没有新版安装器或自动升级。请从本版源码构建运行。旧版 0.1.0-beta.1 安装器可能允许导入却无法选用军团，重新导入内容包不能修复该兼容问题。

## 它解决什么问题

多数 Agent 产品只给出一段建议。星潮航局的目标是让一个女性总助理“澜汐”理解目标、推荐团队、组织分工、申请敏感权限、操作真实工具，并交付可直接打开的文档、表格、代码、图片或项目文件。

这不是角色扮演聊天软件。航海叙事负责辨识度和决策风格，专业能力、工具权限、事实核验与交付标准保持独立、可审计。

## 当前能力

- **澜汐总助理**：面向用户的唯一主控人格，负责目标澄清、选团建议、协调和最终复核。
- **十团六十人**：战略调研、写作传播、品牌设计、软件研发、数据财务、项目行政、法务风险、学习知识、多媒体和生活旅行。
- **航海图**：生成任务 DAG，选择一个主团和最多两个支援团。确认后由主进程登记一次任务运行、绑定实际执行轮次并派发到 Agent 内核；完成、失败与停止可追踪，重启后未决运行标为阻塞。运行历史支持返回原对话、确认后创建新尝试，以及只修复失败的结果写入。普通航海图仍按一次 Agent 任务执行。执行器联合评审有独立调度和历史记录。
- **长期记忆与任务中心**：五层本地记忆支持查看、编辑、删除、版本历史和冲突分支。任务中心把记忆 revision 绑定到任务，支持创建、分派、并行执行、逐项复核、退回整改和统一验收，并保留审计事件。操作顺序见[任务生命周期中心](docs/task-center.md)。实时团队视图继续合并 Mission 与六岗协作。
- **完整换肤**：主团切换时，以一次原子提交同步切换颜色、材质、背景、前景、导航装饰、纹章和舰长舞台；失败会回滚到上一套完整皮肤，支援团只提供辅助色。
- **自适应常驻舰长**：澜汐按窗口和页面自适应为舞台、伴随或紧凑模式；默认静音、显式启用语音、关键事件播报、一键静音且字幕常驻。当前为高品质分层动态效果，并保留 Live2D 渲染器接口。
- **真实执行**：继承成熟的本地文件、终端、集成浏览器、审批、MCP/OpenConnector、Skills 和产物预览链路。
- **自带模型**：支持用户配置 OpenAI-compatible 模型；API Key 由 Electron `safeStorage` 加密，渲染层无法读取。无法由当前操作系统账户解锁的旧密文会明确标为不可用，用户可重新输入 Key 替换或删除该模型，不会被误报为已配置。
- **补给仓**：导入、列出、选用和移除声明式内容包。主进程执行版本、路径、类型、大小、符号链接、冲突路径和 SHA-256 检查，使用暂存目录原子安装，并在系统确认后持久化每个包唯一的选用版本。通过运行时投影后，已选用包的团队、六人编制、路由信号、任务规划和调色板主题会进入舰队与航海图。

## 产品结构

```mermaid
flowchart LR
  U["用户"] --> L["澜汐总助理"]
  L --> R["团队推荐与用户确认"]
  R --> C["主团船长"]
  C --> D["任务 DAG"]
  D --> A1["主团船员"]
  D --> A2["支援团船长与船员"]
  A1 --> K["OpenCode Agent Engine"]
  A2 --> K
  K --> T["本地工具 / 浏览器 / MCP / Skills"]
  T --> O["真实产物与执行日志"]
  O --> L
  L --> U
```

桌面端保持严格进程边界：Electron 主进程掌管凭据、文件选择、内容包、进程和高风险确认；React 渲染层只消费服务契约和事件，不直接读取密钥或任意文件。Agent 核心使用固定版本的 `opencode-ai@1.18.10`，通过 HTTP + SSE 运行在 loopback-only sidecar 中。

## 十个原创航海团

| 航海团 | 能力域     | 主题色          |
| ------ | ---------- | --------------- |
| 望潮团 | 战略与调研 | 深海蓝 × 铜     |
| 墨帆团 | 写作与传播 | 酒红 × 纸白     |
| 绮港团 | 品牌与设计 | 孔雀青 × 珊瑚   |
| 铸舟团 | 软件研发   | 午夜蓝 × 电光青 |
| 金秤团 | 数据与财务 | 祖母绿 × 金     |
| 舵序团 | 项目与行政 | 岩灰 × 琥珀     |
| 铁律团 | 法务与风险 | 暗红 × 象牙     |
| 灯塔团 | 学习与知识 | 靛蓝 × 烛金     |
| 幻浪团 | 多媒体制作 | 紫罗兰 × 洋红   |
| 栖湾团 | 生活与旅行 | 海沫绿 × 晨橙   |

公开内容全部使用原创姓名、外观和经历。仓库不分发任何第三方作品的角色姓名、头像、台词、服装或标志性美术；私人内容可通过本地补给包导入。

## 执行器设计军团（可选补给包）

六人专业航海团分工覆盖总设计、传动选型、SolidWorks 参数化建模、装配检查、工程图/BOM 和验收复盘。在 beta.27 源构建中，通过补给仓导入并选用 1.0.1 内容包后，军团参与舰队展示、任务推荐、航海图和调色板主题。十个内置航海团保持不变。五层长期记忆现已接入任务中心，任务可创建、分派、并行执行、逐项复核、退回整改和统一验收，所有状态变更保留本地审计事件。完整六岗任务可绑定真实 TeamRun，复用六名执行器专家的领取、并行执行、互审退回、整改和澜汐终审。

将执行器设计军团设为 Mission 主团并确认出航后，主进程读取应用自带的五份固定公开资料，经逐文件 SHA-256 和大小校验后，将实际正文、sourceIds、知识版本和摘要加入既有任务执行文本。绑定版本和摘要保存为现有任务账本中的保留约束；每次重试与派发都会复验，绑定变化时需要重新规划。只有主团匹配已安装的 actuator-design-legion 1.0.1 时启用；旧 1.0.0、其他主团和仅作为支援团的军团不会自动附加这些资料。

从 [军团使用入口](docs/actuator-design-legion/README.md) 查看安装步骤、有来源的原创经验、脱敏案例和验收规范。身份匹配不是作者签名；注入资料是应用自带的公开原创建议，不读取导入包任意文件、私人源或模型文件。它是任务上下文绑定，不是模型学习或完整 Skills 执行，也不会自动授予工具、Skill、persona、SolidWorks 或制造放行能力。本版保留 D17 和 D19 的候选整改、受控依据缺口和复验门禁。候选几何只在隔离副本中验证，公开版不包含真实项目编号、尺寸、哈希或 CAD 文件。

beta.4 的航海图为军团新任务提供可选的已安装 Skill 勾选入口（默认空、最多 4 个）。出航前按真实 inventory ID 读取完整 `SKILL.md`，核对 SHA-256、声明版本、绝对路径及真实 OpenCode 的 Skill 正文与 `skill` 工具注册；核验后再读一次，并绑定当前内核实例。正文作为本次任务指导进入内核，版本与摘要进入实际任务文本；版本缺失保持未知。不可用或变更时拒绝提交，不会静默省略已选项。历史重试默认不附 Skill，重选请重新规划。详见 [已安装 Skill 桥接边界](docs/planning-skill-bridge.md)。这不是只读沙箱、完整 Skill 工作流验收或 CAD 绑定。

```bash
node --experimental-strip-types scripts/build-actuator-legion-pack.ts
```

生成的 `.xcp`、知识 ZIP 与 SHA-256 清单位于 `release/content-packs/actuator-design-legion/1.0.1/`，不纳入 Git 源码提交。`.xcp` 仍仅含 manifest；独立知识 ZIP 包含八份知识文档与元数据文件，其中新增 `runtime-binding.json`，并附内容包和许可证文件。每周在验证后做 Git 版本管理并发布有明确范围的 GitHub 新版，规则见 [每周发布约定](docs/weekly-release-policy.md)。

## 本地开发

### 前置条件

- Node.js `>=22.22.2`
- Corepack
- Git
- Windows 11，或当前受支持的 macOS

```bash
git clone https://github.com/Shun1989/xingchao-agent.git
cd xingchao-agent
corepack pnpm run bootstrap
corepack pnpm run dev:worktree
```

首次启动需要配置一个兼容模型。项目不会内置或默认选中付费模型供应商。

### 质量门禁

```bash
corepack pnpm run ts-check
corepack pnpm run lint
corepack pnpm run format
corepack pnpm test
corepack pnpm run smoke:model-credentials
corepack pnpm run smoke:planning-skills
corepack pnpm run visual:test
corepack pnpm run e2e:fleet-skins
corepack pnpm run build
```

当前 Windows 工作区已通过完整测试、50 张视觉基线和 Electron 端到端门禁；边界测试使用 Windows 原生连接与文件模式语义，不要求管理员开发者模式。`smoke:model-credentials` 会使用自动清理的临时用户目录和虚拟 Key 启动两次真实 Electron，验收不可解密密文的识别、替换与删除，不读取现有用户数据，也不发出模型请求。签名安装包和跨平台发布仍需独立验证。星潮航局测试不得依赖真实 API Key、付费模型或联网服务。

## 补给包格式

补给包是 `.xcp` 或 `.zip` 归档，根目录必须包含 `manifest.json`。清单声明包版本、最低应用版本、公开/私人属性、航海团、角色、主题和所有资产的 SHA-256；`executableCode` 必须为 `false`。

当前补给仓负责安全安装、版本选用和管理。选用与运行时激活是两个不同状态：只有通过主进程校验与安全投影的已选用版本，才会把团队、六人编制、路由信号、任务规划和调色板主题接入舰队与航海图；投影失败时会回退到可信内置舰队，而不会保留部分导入内容。

补给包中的安装路径、任意资产、声音、Skills、完整 persona、工具声明以及系统提示词 roster 注入仍未激活。调色板可用不代表会从包路径加载纹理、立绘或 Live2D 文件，也不会改变实际工具或权限。版本化 Schema 位于 [`schemas/content-pack-manifest.v1.schema.json`](schemas/content-pack-manifest.v1.schema.json)。

## 路线图

- 执行器设计军团的下一最高优先事项是建立主进程强制的只读规划执行边界，再验证输入登记和检查计划产物；已安装 Skill 的注册核验不等于只读执行。CAD 执行后续另行接入。
- 为补给包路径、任意资产、声音、Skills、完整 persona、工具声明和系统提示词 roster 注入分别设计安全激活边界。
- 完成模型/语音能力探测、STT/TTS 适配器与本地 `whisper.cpp` 可选下载。
- 任务记录已支持持续保留、完整 JSON 导出和损坏文件备份恢复；接近容量上限时会提示，不会自动删除。后续补齐归档轮换，再建立逐节点的多 Agent DAG 调度。
- 迁移到 SQLite/FTS，增强长期记忆检索、归档和报告能力。
- 接入原创 Cubism 模型、八态动作、实时口型和十套主题饰品层。
- 完成 Windows/macOS 安装包、签名、公证、升级与发行审计。

真实进度与未完成项见 [`docs/implementation-status.md`](docs/implementation-status.md)，研究来源见 [`docs/research-baseline.md`](docs/research-baseline.md) 与 [`docs/research-watch.md`](docs/research-watch.md)。

## 上游与许可证

星潮航局以 [OOMOL Wanta](https://github.com/oomol-lab/wanta) 的 Apache-2.0 桌面基础为工程起点，并保留原始许可证、NOTICE、商标说明和第三方声明。Agent Engine: OpenCode，固定为 `opencode-ai@1.18.10`。完整归属见 [`NOTICE`](NOTICE)、[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) 和 [`TRADEMARKS.md`](TRADEMARKS.md)。

本仓库代码依据 [Apache License 2.0](LICENSE) 发布。
