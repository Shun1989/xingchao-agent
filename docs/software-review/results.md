# 星潮航局 0.1.0-beta.43 · 软件行为审查

测试开始时间为 2027-01-02T03:38:52.627Z。应有 419 个测试文件，报告缺少 0 个，运行开始后改动 0 个。

逐条核对 762 个问题，覆盖 67 个领域、235 个测试文件。通过 762 项，失败 0 项，未执行或未匹配 0 项。共匹配 764 次测试执行记录，跨适配器的同一问题只计一次。

本次输入的 Vitest 报告通过，全套通过 3370 项，失败 0 项，跳过 22 项。清单与全套成绩分别计算。详见[审查范围、发现与复验方法](README.md)。

审查清单、对应测试声明与结果的 SHA-256 为 `5ec311ab4583acedc95bac024fd68e2f3398abc9c586dfd5395d20cc63c17c18`。该摘要不覆盖全部产品源码或外部运行环境。

## 分域结果

- 座椅需求、设计与验证　21 / 21
- 任务并发、恢复与历史　24 / 24
- 历史导出与恢复　16 / 16
- 补给仓与安装一致性　24 / 24
- 舰队编制与路由　36 / 36
- 首启、页面与工作区切换　19 / 19
- 侧边栏、导航与本地化　30 / 30
- 舰长呈现、注意力与语音　40 / 40
- 主题事务与资源完整性　36 / 36
- 对话配置与运行反馈　45 / 45
- 输入、历史、选择与语音　47 / 47
- 交付物、浏览器与文档预览　37 / 37
- Agent协议与异常恢复　32 / 32
- 模型、内核与生命周期　30 / 30
- 账户、通知与浏览器边界　24 / 24
- 文件、隐私与交付　35 / 35
- 审批、并发与执行安全　35 / 35
- 工程项目、进程隔离与资料库　17 / 17
- 模型凭据、团队与外部连接　18 / 18
- 技能安装、读取与发布　16 / 16
- 桌面运行与发行准备　18 / 18
- 试验报告与样件闭环　26 / 26
- 专业舰队与工程变更　27 / 27
- 六岗并行与统一验收　34 / 34
- 原生装配与工程文件验收　25 / 25
- 长期记忆任务生命周期　3 / 3
- 六岗真实 TeamRun 交接　3 / 3
- 六岗结果回写与证据链　1 / 1
- DVP&R 版本回放与复验闭环　1 / 1
- DVP&R 工程评审包导出　1 / 1
- DVP&R 最终验收门禁　1 / 1
- 桌面项目端到端工程实跑　1 / 1
- P0 统一任务事件时间线与资源　1 / 1
- P0 暂停接管恢复　1 / 1
- P0 脱敏边界　1 / 1
- P1 浏览器和桌面任务空间　1 / 1
- P1 逐步审批　1 / 1
- P1 人工接管与闲置释放　1 / 1
- P1 执行边界脱敏　1 / 1
- P2 记忆引用解释　1 / 1
- P2 项目节奏与主动提醒　1 / 1
- P2 浏览器任务绑定　1 / 1
- P2 连续性回顾界面　1 / 1
- G1 Provider/Model/Agent 合同　1 / 1
- G1 统一策略引擎　1 / 1
- G1 模型请求账本　1 / 1
- G1 任务中心模型接入投影　1 / 1
- G1 路由故障额度成本账本　1 / 1
- G1 真实 token usage 提取　1 / 1
- G1 OpenCode usage 解析　1 / 1
- G1 ACP 上下文占用边界　1 / 1
- G1 价格版本与整数结算　1 / 1
- G1 额度预算阻断　1 / 1
- G1 任务中心成本投影　1 / 1
- G1 billing source 快照规范化　1 / 1
- G1 billing source 错误边界　1 / 1
- G1 定时刷新　1 / 1
- G1 版本化同步与预警　1 / 1
- G1 同步失败留痕　1 / 1
- G1 billing 对账　1 / 1
- G1 OOMOL Insight 真实回放　1 / 1
- G1 OOMOL 会话缺失阻断　1 / 1
- G1 多供应商与本地模型回放　1 / 1
- G1 真实 TeamRun 路由执行　1 / 1
- G1 TeamRun 预算门禁　1 / 1
- G1 TeamRun 故障接管　1 / 1
- G1 工程评审包路由证据　1 / 1

## 座椅需求、设计与验证

- **XC001 · 通过**　DVP&R能定位已完成的军团回执并重算历史依据吗？ [测试 L61](../../electron/xingchao/seat-handoff.test.ts#L61)　binds a validation draft to the completed Legion receipt and replays exact historical evidence
- **XC002 · 通过**　需求换版后旧验证计划能否被阻止启动和重试？ [测试 L98](../../electron/xingchao/seat-handoff.test.ts#L98)　blocks stale launches, starts and retries across a design change and accepts only the completed reviewed revision
- **XC003 · 通过**　样件计划独立升版时能否拒收冲突参数与虚构结果？ [测试 L127](../../electron/xingchao/seat-handoff.test.ts#L127)　versions sample plan changes independently and rejects conflicting or invented inputs
- **XC004 · 通过**　需求重评是否只接受原封不动的待评输入？ [测试 L247](../../electron/xingchao/seat-handoff.test.ts#L247)　routes the confirmed requirement, blocks a superseded retry and explicitly rechecks the exact change
- **XC005 · 通过**　同一需求编号用于不同项目时是否各自维护版本？ [测试 L293](../../electron/xingchao/seat-handoff.test.ts#L293)　keeps revisions separate by project, rejects malformed fields, and does not promote a returned change
- **XC006 · 通过**　篡改岗位或写盘失败能否被挡在基线之外？ [测试 L312](../../electron/xingchao/seat-handoff.test.ts#L312)　rejects forged routes and prevents failed persistence from changing the baseline
- **XC007 · 通过**　否决或残缺的复核是否保留原差异并继续待评？ [测试 L328](../../electron/xingchao/seat-handoff.test.ts#L328)　keeps a negative or incomplete review pending, preserves the original differences and isolates evidence text
- **XC008 · 通过**　验证计划缺项时航海图是否展示三方职责并保留原文？ [测试 L249](../../src/routes/Voyage/index.test.tsx#L249)　routes DVP&R through the installed Legion, test engineer and requirements reviewer and preserves missing inputs
- **XC009 · 通过**　补齐退回字段后是否必须重新生成航海图？ [测试 L275](../../src/routes/Voyage/index.test.tsx#L275)　routes an explicit requirement, keeps returned inputs editable and requires a fresh chart after correction
- **XC010 · 通过**　过期交接能否追溯影响项而不再提供重试？ [测试 L132](../../src/routes/Voyage/MissionHistory.test.tsx#L132)　keeps a superseded receipt visible as evidence but disables retries and shows affected entries
- **XC011 · 通过**　真实知识目录是否提供正文和可引用的来源编号？ [测试 L58](../../electron/xingchao/actuator-knowledge.test.ts#L58)　returns the verified public document bodies and source IDs from the real directory
- **XC012 · 通过**　换到应用副本后知识校验能否脱离仓库路径？ [测试 L69](../../electron/xingchao/actuator-knowledge.test.ts#L69)　loads an identical app-owned copy without relying on the repository path or public index
- **XC013 · 通过**　目录中的额外文件会不会混入固定知识集？ [测试 L131](../../electron/xingchao/actuator-knowledge.test.ts#L131)　does not read or reject files outside the fixed document allowlist
- **XC014 · 通过**　填满31个用户约束后宿主绑定是否仍可幂等登记？ [测试 L59](../../electron/xingchao/mission-knowledge.test.ts#L59)　reserves one constraint slot and preserves idempotence at the 31-user-constraint boundary
- **XC015 · 通过**　第32个用户约束是否在写入前得到可解释的拒绝？ [测试 L71](../../electron/xingchao/mission-knowledge.test.ts#L71)　explains the reserved slot and does not persist a 32-user-constraint mission
- **XC016 · 通过**　来源文本是否作为转义后的数据而非权限进入任务？ [测试 L79](../../electron/xingchao/mission-knowledge.test.ts#L79)　records the host-selected version and delivers escaped evidence, not permissions
- **XC017 · 通过**　重启重试时能否拒绝已经变化的知识文件？ [测试 L106](../../electron/xingchao/mission-knowledge.test.ts#L106)　reopens and retries the same version, rejecting changed evidence before another attempt
- **XC018 · 通过**　缺少宿主知识或渲染层冒充来源时是否阻止登记？ [测试 L150](../../electron/xingchao/mission-knowledge.test.ts#L150)　fails before persisting when knowledge is unavailable and rejects renderer provenance claims
- **XC019 · 通过**　所选技能突然消失时是否禁止静默提交？ [测试 L311](../../src/routes/Voyage/index.test.tsx#L311)　blocks a chosen Skill disappearing from inventory instead of silently submitting without it
- **XC020 · 通过**　任务是否仅携带用户勾选的技能并在完成后清空？ [测试 L325](../../src/routes/Voyage/index.test.tsx#L325)　carries only a user's explicit installed Skill choice into an eligible Legion launch and clears it
- **XC021 · 通过**　切换主团后原军团的技能是否被移除？ [测试 L339](../../src/routes/Voyage/index.test.tsx#L339)　does not offer Legion selection to other crews or forward a removed choice

## 任务并发、恢复与历史

- **XC022 · 通过**　未绑定会话的失败是否禁止借用其他会话重试？ [测试 L46](../../electron/xingchao/mission-service.test.ts#L46)　rejects retry when the interrupted attempt never bound an original chat
- **XC023 · 通过**　同时重试同一中断任务是否只接收最新一次？ [测试 L56](../../electron/xingchao/mission-service.test.ts#L56)　retries only the latest interrupted attempt and admits one concurrent retry
- **XC024 · 通过**　重试派发失败后是否保留原会话归属？ [测试 L81](../../electron/xingchao/mission-service.test.ts#L81)　preserves the original chat when a retry dispatch fails before start
- **XC025 · 通过**　编队变化后能否阻止旧任务继续追加尝试？ [测试 L111](../../electron/xingchao/mission-service.test.ts#L111)　rejects retry after the fleet changes without appending a run
- **XC026 · 通过**　补写终态是否避免重复调用执行内核？ [测试 L130](../../electron/xingchao/mission-service.test.ts#L130)　shows failed terminal persistence and repairs the original outcome without rerunning
- **XC027 · 通过**　迟到回调会不会覆盖最初的派发失败原因？ [测试 L190](../../electron/xingchao/mission-service.test.ts#L190)　preserves the first dispatch failure across late outcomes and duplicate repairs
- **XC028 · 通过**　首次登记是否保存已确认的完整任务蓝图？ [测试 L204](../../electron/xingchao/mission-service.test.ts#L204)　durably admits the exact confirmed blueprint with its first ordered event
- **XC029 · 通过**　同一活跃任务重复提交是否避免第二次写盘？ [测试 L226](../../electron/xingchao/mission-service.test.ts#L226)　returns the same active run for an identical retried admission without writing again
- **XC030 · 通过**　一次任务正常结束后再提交是否生成新尝试号？ [测试 L238](../../electron/xingchao/mission-service.test.ts#L238)　creates a new numbered attempt only after an identical prior run is terminal
- **XC031 · 通过**　系统时间回拨是否打乱事件顺序？ [测试 L295](../../electron/xingchao/mission-service.test.ts#L295)　preserves event ordering when the system clock moves backwards
- **XC032 · 通过**　同一会话旧代次回调能否误终止当前代次？ [测试 L311](../../electron/xingchao/mission-service.test.ts#L311)　ignores a late terminal callback from an older generation in the same session
- **XC033 · 通过**　会话绑定落盘失败是否保留已登记状态？ [测试 L335](../../electron/xingchao/mission-service.test.ts#L335)　keeps the admitted state when session-binding persistence fails
- **XC034 · 通过**　是否仅按主进程确认的对话结果结算一次？ [测试 L346](../../electron/xingchao/mission-service.test.ts#L346)　binds a session, settles from the main-process chat outcome, and ignores duplicates
- **XC035 · 通过**　用户取消和执行错误是否记录为不同终态？ [测试 L392](../../electron/xingchao/mission-service.test.ts#L392)　maps explicit user stop to cancellation and an Agent error to failure
- **XC036 · 通过**　普通对话是否避免写入任务台账？ [测试 L416](../../electron/xingchao/mission-service.test.ts#L416)　does not write when an ordinary chat session has no running Mission
- **XC037 · 通过**　重启后未结束任务是否只标记一次中断？ [测试 L430](../../electron/xingchao/mission-service.test.ts#L430)　recovers every non-terminal run as blocked exactly once after restart
- **XC038 · 通过**　多个并发登记是否保全每个事件序号？ [测试 L456](../../electron/xingchao/mission-service.test.ts#L456)　serializes concurrent admissions without losing runs or event sequences
- **XC039 · 通过**　落盘失败是否阻止内存状态超前？ [测试 L473](../../electron/xingchao/mission-service.test.ts#L473)　does not advance in-memory state when a durable write fails
- **XC040 · 通过**　全局序号重复或逆序时能否识别损坏？ [测试 L129](../../electron/xingchao/mission-store.test.ts#L129)　rejects duplicate or non-monotonic global event sequences
- **XC041 · 通过**　再次执行是否需要确认且连点不会重复发送？ [测试 L96](../../src/routes/Voyage/MissionHistory.test.tsx#L96)　requires confirmation, cancels without sending, and guards repeated confirmation clicks
- **XC042 · 通过**　历史事件是否按持久序号呈现？ [测试 L181](../../src/routes/Voyage/MissionHistory.test.tsx#L181)　orders event history by durable sequence
- **XC043 · 通过**　历史找不到原对话时是否指向重新规划？ [测试 L196](../../src/routes/Voyage/MissionHistory.test.tsx#L196)　directs a record without an original chat to replanning
- **XC044 · 通过**　失败记录能否补写并打开原会话？ [测试 L201](../../src/routes/Voyage/MissionHistory.test.tsx#L201)　repairs a failed write without offering another execution and opens the original chat
- **XC045 · 通过**　执行遭拒后历史是否保留且隐藏内部异常？ [测试 L209](../../src/routes/Voyage/MissionHistory.test.tsx#L209)　retains history and a generic error when execution is rejected

## 历史导出与恢复

- **XC046 · 通过**　导出后重启是否仍能找回全部尝试？ [测试 L23](../../electron/xingchao/mission-backup.test.ts#L23)　exports a validated complete ledger and preserves attempts on restart
- **XC047 · 通过**　恢复损坏台账前是否原样保留损坏字节？ [测试 L34](../../electron/xingchao/mission-backup.test.ts#L34)　restores corrupt bytes only after preserving an exact copy and blocks restored active runs
- **XC048 · 通过**　无效备份会不会覆盖待抢救的数据？ [测试 L52](../../electron/xingchao/mission-backup.test.ts#L52)　rejects invalid backup without touching the damaged ledger
- **XC049 · 通过**　健康或不存在的台账能否被错误替换？ [测试 L60](../../electron/xingchao/mission-backup.test.ts#L60)　does not replace healthy or missing history with an imported backup
- **XC050 · 通过**　权限错误是否与存储损坏分开处理？ [测试 L68](../../electron/xingchao/mission-backup.test.ts#L68)　treats permission failures as unavailable, not corruption eligible for recovery
- **XC051 · 通过**　当前进程已有活跃历史时是否拒绝外部替换？ [测试 L84](../../electron/xingchao/mission-backup.test.ts#L84)　rejects recovery once this process owns live history even if the disk is changed externally
- **XC052 · 通过**　取消文件选择是否保留原损坏台账？ [测试 L94](../../electron/xingchao/mission-backup.test.ts#L94)　cancelled native selection cannot replace the corrupt ledger
- **XC053 · 通过**　替换失败是否同时保留原件和保留副本？ [测试 L106](../../electron/xingchao/mission-backup.test.ts#L106)　failed replacement retains the original and its preserved copy
- **XC054 · 通过**　尚未写入的终态能否误导导出快照？ [测试 L121](../../electron/xingchao/mission-backup.test.ts#L121)　pending terminal writes prevent misleading export snapshots
- **XC055 · 通过**　历史是否只导出到用户在原生对话框选定的外部文件？ [测试 L21](../../electron/xingchao/mission-file-dialogs.test.ts#L21)　exports only to a native-selected file outside application storage
- **XC056 · 通过**　备份是否先通过校验再要求本人确认？ [测试 L93](../../electron/xingchao/mission-file-dialogs.test.ts#L93)　invalid backups are rejected before confirmation and valid backups require explicit confirmation
- **XC057 · 通过**　正常保存能否原子回读而不残留临时文件？ [测试 L74](../../electron/xingchao/mission-store.test.ts#L74)　round-trips a validated event ledger atomically without temporary files
- **XC058 · 通过**　恢复入口是否只面向真实损坏？ [测试 L35](../../src/routes/Voyage/MissionStorage.test.tsx#L35)　offers recovery only for corrupt storage and cancel leaves history untouched
- **XC059 · 通过**　重复点击导出是否只执行一次？ [测试 L46](../../src/routes/Voyage/MissionStorage.test.tsx#L46)　deduplicates export clicks and renders no raw exception
- **XC060 · 通过**　恢复成功后才刷新历史吗？ [测试 L73](../../src/routes/Voyage/MissionStorage.test.tsx#L73)　refreshes history only after successful recovery
- **XC061 · 通过**　权限不足和待写状态是否正确限制历史操作？ [测试 L88](../../src/routes/Voyage/MissionStorage.test.tsx#L88)　does not offer recovery for permission failures or export with pending writes

## 补给仓与安装一致性

- **XC062 · 通过**　兼容性版本损坏时是否拒绝安装？ [测试 L42](../../electron/xingchao/content-pack-installer.test.ts#L42)　rejects malformed compatibility versions instead of returning NaN
- **XC063 · 通过**　内容包是否完整校验后才进入应用目录？ [测试 L47](../../electron/xingchao/content-pack-installer.test.ts#L47)　installs a validated pack atomically under the app data directory
- **XC064 · 通过**　校验和错误和越界路径是否不会留下半成品？ [测试 L55](../../electron/xingchao/content-pack-installer.test.ts#L55)　rejects traversal and checksum mismatches without leaving an installed pack
- **XC065 · 通过**　能否列出并移除已安装的内容包？ [测试 L66](../../electron/xingchao/content-pack-installer.test.ts#L66)　lists and removes an installed pack
- **XC066 · 通过**　保留标识与应用最低版本是否同时受保护？ [测试 L77](../../electron/xingchao/content-pack-installer.test.ts#L77)　enforces reserved identities and minimum app compatibility
- **XC067 · 通过**　原生选择和移除确认是否由主进程控制？ [测试 L275](../../electron/xingchao/node.test.ts#L275)　keeps archive selection and removal confirmation in the main-process service
- **XC068 · 通过**　未安装额外内容时内建舰队快照是否完整？ [测试 L312](../../electron/xingchao/node.test.ts#L312)　returns the serializable built-in runtime fleet snapshot with no selected packs
- **XC069 · 通过**　已选版本是否用于构建当前运行目录？ [测试 L336](../../electron/xingchao/node.test.ts#L336)　persists one selected installed version and builds the runtime catalog from it
- **XC070 · 通过**　运行时投影失败能否避免返回部分编队？ [测试 L388](../../electron/xingchao/node.test.ts#L388)　propagates runtime fleet projection failures without returning a partial snapshot
- **XC071 · 通过**　取消选择确认时是否保留原状态？ [测试 L407](../../electron/xingchao/node.test.ts#L407)　does not change selection when confirmation is cancelled and rejects missing packs
- **XC072 · 通过**　非布尔类型的选用参数能否被拒绝？ [测试 L433](../../electron/xingchao/node.test.ts#L433)　rejects a non-boolean selection value at the main-process boundary
- **XC073 · 通过**　取消选用或移除时是否清理选用记录？ [测试 L457](../../electron/xingchao/node.test.ts#L457)　clears a selected version after deselection or removal
- **XC074 · 通过**　两个内容包同时选用是否互不丢失？ [测试 L39](../../electron/xingchao/runtime-manager.test.ts#L39)　serializes concurrent selections without losing either pack
- **XC075 · 通过**　同时移除和选用时是否避免幽灵版本？ [测试 L58](../../electron/xingchao/runtime-manager.test.ts#L58)　serializes selection and removal so a removed version cannot remain selected
- **XC076 · 通过**　清理选择失败时能否终止移除？ [测试 L81](../../electron/xingchao/runtime-manager.test.ts#L81)　aborts removal when durable selection cleanup cannot be written
- **XC077 · 通过**　读取选择状态失败时会不会覆盖原记录？ [测试 L105](../../electron/xingchao/runtime-manager.test.ts#L105)　does not overwrite selection state after an operational read failure
- **XC078 · 通过**　已不存在的选中版本能否自动修复？ [测试 L125](../../electron/xingchao/runtime-manager.test.ts#L125)　ignores and repairs a selection that no longer points to an installed version
- **XC079 · 通过**　应用降级后是否排除不再兼容的包？ [测试 L137](../../electron/xingchao/runtime-manager.test.ts#L137)　repairs selected packs that are incompatible after an application downgrade
- **XC080 · 通过**　非法包编号或版本能否从存储中过滤？ [测试 L21](../../electron/xingchao/selection-store.test.ts#L21)　keeps only safe pack IDs and semantic versions from the current schema
- **XC081 · 通过**　选择文件损坏时能否安全回到空选择？ [测试 L45](../../electron/xingchao/selection-store.test.ts#L45)　falls back to an empty selection when persisted JSON is corrupt
- **XC082 · 通过**　用户能否区分内建、已选与未选内容？ [测试 L117](../../src/routes/Supply/index.test.tsx#L117)　shows truthful runtime-selection status for built-in, selected, and unselected packs
- **XC083 · 通过**　中英文是否都明确区分选用和能力激活？ [测试 L127](../../src/routes/Supply/index.test.tsx#L127)　explains selection, activation, fallback, and inactive capability boundaries in both locales
- **XC084 · 通过**　操作是否针对准确的已安装版本？ [测试 L145](../../src/routes/Supply/index.test.tsx#L145)　maps the two selection actions to the requested installed version
- **XC085 · 通过**　操作期间是否只指示目标包并阻止并发修改？ [测试 L155](../../src/routes/Supply/index.test.tsx#L155)　disables mutations and identifies the pack whose selection is in progress

## 舰队编制与路由

- **XC086 · 通过**　六位军团成员是否作为增量保留原始舰队？ [测试 L18](../../src/domain/xingchao/actuator-legion.test.ts#L18)　adds a six-member professional roster without replacing the original fleet
- **XC087 · 通过**　军团任务能否绑定独立命名空间中的职责和知识目标？ [测试 L45](../../src/domain/xingchao/actuator-legion.test.ts#L45)　plans valid namespaced responsibilities and preserves the explicit knowledge-reading goal
- **XC088 · 通过**　公布的内容限制是否与运行校验一致？ [测试 L5](../../src/domain/xingchao/content-pack-schema.test.ts#L5)　publishes the same inventory and prompt-text limits as runtime validation
- **XC089 · 通过**　不属于现有航海团的成员会否被拒绝？ [测试 L27](../../src/domain/xingchao/content-pack.test.ts#L27)　rejects agents assigned to an unknown crew
- **XC090 · 通过**　编队缺少专业成员是否无法通过校验？ [测试 L53](../../src/domain/xingchao/content-pack.test.ts#L53)　rejects a crew roster with fewer than six members
- **XC091 · 通过**　船长未列入正式名册时能否被识别？ [测试 L67](../../src/domain/xingchao/content-pack.test.ts#L67)　rejects a same-crew captain who is absent from the authoritative roster
- **XC092 · 通过**　船长是否禁止越团任职？ [测试 L78](../../src/domain/xingchao/content-pack.test.ts#L78)　rejects a captain assigned to another crew
- **XC093 · 通过**　内容包能否拒绝超过容量上限的航海团？ [测试 L120](../../src/domain/xingchao/content-pack.test.ts#L120)　rejects a pack inventory beyond its crew maximum
- **XC094 · 通过**　内建十团六十角色是否无重复？ [测试 L8](../../src/domain/xingchao/crews.test.ts#L8)　包含十团六十名不重复角色
- **XC095 · 通过**　官方航海团编号是否限于可信名单？ [测试 L15](../../src/domain/xingchao/crews.test.ts#L15)　仅定义受信任的内建航海团 ID
- **XC096 · 通过**　人格和专业授权是否分离并有角色评测？ [测试 L19](../../src/domain/xingchao/crews.test.ts#L19)　每名角色分离人格与专业能力并有三项评测
- **XC097 · 通过**　内容包能否保持纯声明式？ [测试 L29](../../src/domain/xingchao/crews.test.ts#L29)　通过内容包校验并禁止可执行代码
- **XC098 · 通过**　竞品论文研究是否推荐给望潮团？ [测试 L37](../../src/domain/xingchao/crews.test.ts#L37)　把竞品论文调研交给望潮团
- **XC099 · 通过**　任一任务是否限制为一个主团与最多两个支援团？ [测试 L42](../../src/domain/xingchao/crews.test.ts#L42)　主团唯一且支援团不超过两个
- **XC100 · 通过**　跨平台路径冲突或符号链接会否被挡下？ [测试 L22](../../src/domain/xingchao/pack-security.test.ts#L22)　拒绝符号链接和跨平台路径冲突
- **XC101 · 通过**　已导入航海团能否凭明确意图获得推荐？ [测试 L41](../../src/domain/xingchao/routing-runtime.test.ts#L41)　recommends an imported crew whose literal signal wins
- **XC102 · 通过**　推荐同分时是否按确定性顺序决胜？ [测试 L47](../../src/domain/xingchao/routing-runtime.test.ts#L47)　uses exact routing weights and snapshot order to resolve equal scores
- **XC103 · 通过**　导入团队的任务引用是否来自同一编队版本？ [测试 L63](../../src/domain/xingchao/routing-runtime.test.ts#L63)　builds every imported mission reference from one fleet revision
- **XC104 · 通过**　不合法的支援团队是否被明确拒绝？ [测试 L73](../../src/domain/xingchao/routing-runtime.test.ts#L73)　rejects invalid support selections instead of silently changing them
- **XC105 · 通过**　主团缺失时是否只按约定条件回退？ [测试 L82](../../src/domain/xingchao/routing-runtime.test.ts#L82)　falls back to the built-in helm crew only for a missing primary selection
- **XC106 · 通过**　用户原始目标是否放在非信任数据段？ [测试 L88](../../src/domain/xingchao/routing-runtime.test.ts#L88)　keeps the exact mission goal inside the untrusted data object
- **XC107 · 通过**　导入内容中的提示分隔符能否安全转义？ [测试 L101](../../src/domain/xingchao/routing-runtime.test.ts#L101)　escapes prompt delimiters while preserving imported text inside JSON data
- **XC108 · 通过**　执行提示是否拒绝过时的编队版本？ [测试 L123](../../src/domain/xingchao/routing-runtime.test.ts#L123)　isolates imported prompt text and rejects a stale fleet revision
- **XC109 · 通过**　内建角色标识是否稳定且能追溯来源？ [测试 L49](../../src/domain/xingchao/runtime-catalog.test.ts#L49)　keeps built-in IDs stable and records entity provenance
- **XC110 · 通过**　命名空间歧义是否禁止覆盖已登记来源？ [测试 L96](../../src/domain/xingchao/runtime-catalog.test.ts#L96)　rejects ambiguous namespace combinations instead of overwriting provenance
- **XC111 · 通过**　重复主题编号会否被拒绝？ [测试 L140](../../src/domain/xingchao/runtime-fleet.test.ts#L140)　rejects duplicate theme IDs
- **XC112 · 通过**　缺失主题的舰队快照是否拒绝激活？ [测试 L233](../../src/domain/xingchao/runtime-fleet.test.ts#L233)　rejects a crew with a missing theme
- **XC113 · 通过**　实际军团包是否正确切换六人名册与主题？ [测试 L84](../../src/routes/Fleet/actuator-legion.test.tsx#L84)　selects the real pack's six-member roster and palette while retaining all original crews
- **XC114 · 通过**　卸载后界面是否撤下导入团队卡片？ [测试 L120](../../src/routes/Fleet/index.test.tsx#L120)　renders an imported six-Agent roster and removes its card with the runtime snapshot
- **XC115 · 通过**　回退提示会不会遮蔽内建舰队？ [测试 L143](../../src/routes/Fleet/index.test.tsx#L143)　shows the localized fallback notice without hiding the built-in fleet
- **XC116 · 通过**　悬停或键盘聚焦是否预载正确团队卡片？ [测试 L157](../../src/routes/Fleet/index.test.tsx#L157)　preloads built-in cards on hover and focus without owning the global captain stage
- **XC117 · 通过**　未完成切换是否仅标记目标并就近报告回滚？ [测试 L173](../../src/routes/Fleet/index.test.tsx#L173)　marks only the pending card and keeps the retryable rollback error beside the selector
- **XC118 · 通过**　偏好主题加载期间能否保留已提交的回退选择？ [测试 L188](../../src/routes/Fleet/index.test.tsx#L188)　keeps the committed fallback selected while the stored boot target is pending
- **XC119 · 通过**　启航出错后是否仍可重试？ [测试 L350](../../src/routes/Voyage/index.test.tsx#L350)　shows a recoverable launch error instead of an unhandled rejected promise
- **XC120 · 通过**　从推荐到出航是否始终使用同一版本？ [测试 L359](../../src/routes/Voyage/index.test.tsx#L359)　recommends, displays, and launches an imported crew from one revision
- **XC121 · 通过**　编队刷新是否阻止提交过期目标？ [测试 L372](../../src/routes/Voyage/index.test.tsx#L372)　disables a stale mission before effects and rebuilds it from the original trimmed goal

## 首启、页面与工作区切换

- **XC122 · 通过**　一项初始化先失败时是否立刻提供恢复入口？ [测试 L5](../../src/app-entry.test.ts#L5)　shows recovery when either initialization source fails before the other is ready
- **XC123 · 通过**　启动后局部错误是否保留已经可用的应用状态？ [测试 L15](../../src/app-entry.test.ts#L15)　keeps usable initialized state despite a later operation error
- **XC124 · 通过**　身份与运行环境均就绪时能否正常进入应用？ [测试 L20](../../src/app-entry.test.ts#L20)　enters the app once auth and runtime facts are initialized
- **XC125 · 通过**　未登录时是否仍等待两类初始化结果？ [测试 L24](../../src/app-entry.test.ts#L24)　waits for both initialization sources without requiring authentication
- **XC126 · 通过**　读取本机运行能力失败后用户能否恢复？ [测试 L29](../../src/app-entry.test.ts#L29)　shows recovery UI when runtime capability loading fails
- **XC127 · 通过**　页面标题栏操作是否置于对应页头？ [测试 L6](../../src/components/PageRouteShell.test.ts#L6)　renders supplied titlebar actions inside the page header
- **XC128 · 通过**　社区模式能否访问本地功能并隐藏账户专属页面？ [测试 L110](../../src/components/app-shell/app-shell-model.test.ts#L110)　keeps community routes available while blocking account-only pages
- **XC129 · 通过**　未知团队的通知是否先刷新一次再拒绝？ [测试 L150](../../src/components/app-shell/app-shell-model.test.ts#L150)　refreshes once before rejecting an unknown notification team
- **XC130 · 通过**　工作区切换是否等待会话范围更新？ [测试 L221](../../src/components/app-shell/app-shell-model.test.ts#L221)　waits until the active session scope reaches the target
- **XC131 · 通过**　Agent尚未完成团队切换时能否避免误报就绪？ [测试 L239](../../src/components/app-shell/app-shell-model.test.ts#L239)　waits until the agent team scope reaches the target workspace
- **XC132 · 通过**　目标工作区需要技能时是否等待加载？ [测试 L262](../../src/components/app-shell/app-shell-model.test.ts#L262)　waits for team skills when the target needs them
- **XC133 · 通过**　切换过程中能否准确指出最早未就绪阶段？ [测试 L323](../../src/components/app-shell/app-shell-model.test.ts#L323)　reports the first pending activation phase
- **XC134 · 通过**　团队技能加载故障是否避免阻塞其他工作？ [测试 L385](../../src/components/app-shell/app-shell-model.test.ts#L385)　treats team skill loading failures as a soft dependency
- **XC135 · 通过**　从项目页新开对话时是否沿用当前项目？ [测试 L494](../../src/components/app-shell/app-shell-model.test.ts#L494)　keeps a new chat inside the active project session from the Projects tab
- **XC136 · 通过**　明确点选其他项目能否覆盖原任务上下文？ [测试 L525](../../src/components/app-shell/app-shell-model.test.ts#L525)　lets an explicit project row target override the active task context
- **XC137 · 通过**　同一工作区不同项目的草稿能否互不串用？ [测试 L564](../../src/components/app-shell/app-shell-model.test.ts#L564)　separates drafts for projects in the same workspace
- **XC138 · 通过**　选择不同模型时能否避免合并独立请求？ [测试 L604](../../src/components/app-shell/app-shell-model.test.ts#L604)　separates requests that use different chat models
- **XC139 · 通过**　模型目录仍在读取时能否避免提前判断可用性？ [测试 L20](../../src/components/operating-profile.test.ts#L20)　waits while the model catalog is still loading
- **XC140 · 通过**　弹出内容能否避开父容器的裁切？ [测试 L34](../../src/components/ui/popover.test.ts#L34)　portals open content outside an overflow-hidden trigger ancestor

## 侧边栏、导航与本地化

- **XC141 · 通过**　折叠阻尼区是否保持侧栏最小宽度？ [测试 L40](../../src/components/app-shell/app-shell-model.test.ts#L40)　holds at the minimum width throughout the collapse resistance zone
- **XC142 · 通过**　窄窗口上下限相同时是否仍可折叠？ [测试 L59](../../src/components/app-shell/app-shell-model.test.ts#L59)　still permits collapse when the minimum and maximum widths meet
- **XC143 · 通过**　项目内运行中的会话是否优先排列？ [测试 L32](../../src/components/app-shell/app-sidebar-model.test.ts#L32)　buildProjectSidebarGroups orders running sessions first inside a project
- **XC144 · 通过**　超出默认范围的已选子会话能否继续可见？ [测试 L63](../../src/components/app-shell/app-sidebar-model.test.ts#L63)　buildProjectSidebarGroups keeps the selected hidden child visible
- **XC145 · 通过**　项目是否不会因某个子任务启动而跳位？ [测试 L85](../../src/components/app-shell/app-sidebar-model.test.ts#L85)　buildProjectSidebarGroups keeps project order while a child session is running
- **XC146 · 通过**　固定会话能否从不同项目提取到独立分区？ [测试 L101](../../src/components/app-shell/app-sidebar-model.test.ts#L101)　buildProjectSidebarGroups hoists pinned sessions out of pinned and regular projects
- **XC147 · 通过**　键盘遍历使用的顺序是否匹配侧边栏呈现？ [测试 L140](../../src/components/app-shell/app-sidebar-model.test.ts#L140)　projectSidebarSessionsInRenderOrder mirrors the project sidebar sections
- **XC148 · 通过**　未来时间戳或非法时间能否避免误导相对时间？ [测试 L29](../../src/components/app-shell/session-time.test.ts#L29)　guards invalid and future values
- **XC149 · 通过**　会话时间是否跟随应用语言？ [测试 L42](../../src/components/app-shell/session-time.test.ts#L42)　uses the application locale
- **XC150 · 通过**　未保存分区时是否回到任务页？ [测试 L32](../../src/components/app-shell/sidebar-persistence.test.ts#L32)　reads sidebar segment with tasks as the fallback
- **XC151 · 通过**　折叠偏好能否跨次启动保留？ [测试 L42](../../src/components/app-shell/sidebar-persistence.test.ts#L42)　stores explicit sidebar collapse preference
- **XC152 · 通过**　不同账号和工作区是否各自记忆折叠项目？ [测试 L62](../../src/components/app-shell/sidebar-persistence.test.ts#L62)　scopes collapsed project groups by account and workspace
- **XC153 · 通过**　非法折叠记录会不会妨碍侧栏读取？ [测试 L110](../../src/components/app-shell/sidebar-persistence.test.ts#L110)　ignores invalid collapsed project records
- **XC154 · 通过**　历史组织级偏好能否迁移至团队范围？ [测试 L120](../../src/components/app-shell/sidebar-persistence.test.ts#L120)　migrates legacy organization-scoped collapsed project ids
- **XC155 · 通过**　会话能否切换最近活动与标题排序？ [测试 L51](../../src/components/app-shell/sidebar-sessions.test.ts#L51)　groupSidebarSessions supports recent activity and title sorting
- **XC156 · 通过**　同时运行的会话是否按实际启动时间排序？ [测试 L64](../../src/components/app-shell/sidebar-sessions.test.ts#L64)　groupSidebarSessions orders running regular sessions by run start
- **XC157 · 通过**　归档会话会不会留在常规列表？ [测试 L94](../../src/components/app-shell/sidebar-sessions.test.ts#L94)　groupSidebarSessions excludes archived sessions
- **XC158 · 通过**　置顶和普通历史是否共用显示上限？ [测试 L111](../../src/components/app-shell/sidebar-sessions.test.ts#L111)　limitSidebarSessionGroups caps the combined pinned and regular history
- **XC159 · 通过**　归档后是否选择下一个可见会话？ [测试 L148](../../src/components/app-shell/sidebar-sessions.test.ts#L148)　nextActiveSessionIdAfterArchive picks the next visible session
- **XC160 · 通过**　座椅需求退回后是否停在原航海图？ [测试 L94](../../src/components/app-shell/use-composer-submission.test.tsx#L94)　keeps the chart and its draft visible on a returned seat handoff
- **XC161 · 通过**　普通消息能否直接进入对话？ [测试 L107](../../src/components/app-shell/use-composer-submission.test.tsx#L107)　preserves immediate chat navigation for ordinary sends
- **XC162 · 通过**　技能页标签是否区分市场、本机及团队？ [测试 L27](../../src/i18n/i18n.test.ts#L27)　skill page tabs distinguish market, device, and team scopes
- **XC163 · 通过**　用户能否区分切换团队与修改团队设置？ [测试 L33](../../src/i18n/i18n.test.ts#L33)　team management copy separates context switching from current-team settings
- **XC164 · 通过**　完全访问模式是否隐藏内部实现名称？ [测试 L43](../../src/i18n/i18n.test.ts#L43)　full access permission mode is localized without implementation labels
- **XC165 · 通过**　两种语言的技能文案键是否齐全？ [测试 L63](../../src/i18n/i18n.test.ts#L63)　skills i18n locale keysets stay in parity
- **XC166 · 通过**　苹果系统是否采用Command组合键？ [测试 L6](../../src/lib/app-shortcuts.test.ts#L6)　maps command modifier shortcuts on macOS
- **XC167 · 通过**　其他系统是否采用Control组合键？ [测试 L15](../../src/lib/app-shortcuts.test.ts#L15)　maps control shortcuts off macOS
- **XC168 · 通过**　快捷键能否避免拦截文本编辑与长按重复？ [测试 L20](../../src/lib/app-shortcuts.test.ts#L20)　does not steal text-editing or repeated variants
- **XC169 · 通过**　可见快捷键和辅助说明是否分别格式化？ [测试 L27](../../src/lib/app-shortcuts.test.ts#L27)　formats visible and aria shortcut labels
- **XC170 · 通过**　能否按标题筛选已归档会话？ [测试 L15](../../src/routes/Archived/archived-route-model.test.ts#L15)　filters sessions by title

## 舰长呈现、注意力与语音

- **XC171 · 通过**　弹窗和活跃对话能否降低舰长展示占用？ [测试 L51](../../src/captain/captain-layout.test.ts#L51)　downgrades modal and active chat contexts without leaking route policy to renderers
- **XC172 · 通过**　错误与告警并存时是否优先提示错误？ [测试 L97](../../src/captain/captain-reducer.test.ts#L97)　ranks failure above warning and resolves equal tiers by sequence, startedAt, then id
- **XC173 · 通过**　高优先级汇报过期后是否恢复正在执行状态？ [测试 L142](../../src/captain/captain-reducer.test.ts#L142)　restores executing after a higher-priority report expires
- **XC174 · 通过**　关闭某条告警是否保留另一任务的状态？ [测试 L165](../../src/captain/captain-reducer.test.ts#L165)　keeps two task streams isolated and dismisses only the target warning or task
- **XC175 · 通过**　迟到事件是否只在所属任务流中被丢弃？ [测试 L189](../../src/captain/captain-reducer.test.ts#L189)　rejects late sequence updates only within their source and task stream
- **XC176 · 通过**　只有当前播报者能否驱动口型？ [测试 L223](../../src/captain/captain-reducer.test.ts#L223)　exposes mouth level only for the reporting winner
- **XC177 · 通过**　任意未登记字幕能否被阻止展示？ [测试 L296](../../src/captain/captain-reducer.test.ts#L296)　rejects captions outside the closed catalog
- **XC178 · 通过**　结束事件先到时是否避免稍后误显开始状态？ [测试 L352](../../src/captain/captain-reducer.test.ts#L352)　retires and watermarks a terminal event that arrives before its start
- **XC179 · 通过**　切换调度代次后是否只接受新来源事件？ [测试 L467](../../src/captain/captain-reducer.test.ts#L467)　accepts only events from the active orchestrator epoch
- **XC180 · 通过**　大量已结束任务是否仍有可控的索引结构？ [测试 L519](../../src/captain/captain-reducer.test.ts#L519)　keeps thousands of retired IDs in a balanced persistent index
- **XC181 · 通过**　公开状态查询是否拒绝非法任务标识？ [测试 L621](../../src/captain/captain-reducer.test.ts#L621)　rejects unsafe task IDs at the public stream lookup boundary
- **XC182 · 通过**　默认状态能否保留字幕且不自动发声？ [测试 L26](../../src/captain/captain-voice.test.ts#L26)　is silent by default and keeps a safe caption without queueing speech
- **XC183 · 通过**　严重事件自动播报是否需要显式开启？ [测试 L36](../../src/captain/captain-voice.test.ts#L36)　queues automatic critical events only after explicit enable and manual speech in click-only mode
- **XC184 · 通过**　语音输入能否拒绝任意文本或敏感字段？ [测试 L66](../../src/captain/captain-voice.test.ts#L66)　rejects category/key mismatches, arbitrary text, sensitive fields, and unsafe params
- **XC185 · 通过**　静音后是否清除当前和排队语音并保留字幕？ [测试 L78](../../src/captain/captain-voice.test.ts#L78)　mutes atomically and clears current plus queued speech while preserving the caption
- **XC186 · 通过**　异常音量与语速能否限制在安全范围？ [测试 L96](../../src/captain/captain-voice.test.ts#L96)　clamps persisted volume/rate, fails closed, and persists only the four settings
- **XC187 · 通过**　切换主页、设置、账单与归档时舰长是否保持单实例？ [测试 L179](../../src/components/app-shell/CaptainAppShellSurface.test.tsx#L179)　preserves one host node across real main, settings, billing, and archived route/layout changes
- **XC188 · 通过**　并行工具开始与结果事件是否正确去重？ [测试 L215](../../src/components/app-shell/CaptainAppShellSurface.test.tsx#L215)　deduplicates translator-shaped starts/results and tracks parallel tools exactly
- **XC189 · 通过**　更换当前会话是否隔离旧订阅回调？ [测试 L244](../../src/components/app-shell/CaptainAppShellSurface.test.tsx#L244)　switches subscription generation before a new-session layout event and rejects the old callback
- **XC190 · 通过**　舰长挂载前积压事件是否有容量上限？ [测试 L320](../../src/components/app-shell/CaptainAppShellSurface.test.tsx#L320)　bounds the pre-lease queue at 64 events and fails closed until terminal reset
- **XC191 · 通过**　舞台容器尺寸变化后是否重新计算占位？ [测试 L473](../../src/components/app-shell/CaptainAppShellSurface.test.tsx#L473)　recomputes a stage slot from captured ResizeObserver callbacks and retargets replacements
- **XC192 · 通过**　与主内容冲突时能否降为紧凑布局？ [测试 L566](../../src/components/app-shell/CaptainAppShellSurface.test.tsx#L566)　reserves companion content and reports effective compact bounds after stage collision
- **XC193 · 通过**　系统对比度偏好能否同步到舰队主题？ [测试 L607](../../src/components/app-shell/CaptainAppShellSurface.test.tsx#L607)　drives the fleet contrast dataset from the system accessibility preference
- **XC194 · 通过**　Windows强制颜色是否被识别为高对比度？ [测试 L635](../../src/components/app-shell/CaptainAppShellSurface.test.tsx#L635)　treats Windows forced colors as high contrast when prefers-contrast is unavailable
- **XC195 · 通过**　渲染失败时能否只替换故障视觉区域？ [测试 L55](../../src/components/captain/CaptainBoundary.test.tsx#L55)　replaces only its visual slot with the current skin static fallback and a truthful static marker
- **XC196 · 通过**　视觉错误报告是否排除原始异常和堆栈？ [测试 L84](../../src/components/captain/CaptainBoundary.test.tsx#L84)　reports one closed safe error class without leaking the thrown message or stack
- **XC197 · 通过**　是否允许通过显式恢复键重试渲染？ [测试 L111](../../src/components/captain/CaptainBoundary.test.tsx#L111)　stays failed for the same identity but recovers on an explicit recovery key
- **XC198 · 通过**　紧凑模式展开后按Esc是否归还焦点？ [测试 L93](../../src/components/captain/CaptainHost.test.tsx#L93)　discloses compact controls on demand and returns focus on Escape
- **XC199 · 通过**　舰长是否仅在安全控件内接收指针操作？ [测试 L114](../../src/components/captain/CaptainHost.test.tsx#L114)　keeps one host instance across route changes and limits pointer events to safe controls
- **XC200 · 通过**　窗口空间不足时是否约束舞台并报告冲突？ [测试 L134](../../src/components/captain/CaptainHost.test.tsx#L134)　uses unshifted geometry, clamps to the viewport, and reports impossible clearance
- **XC201 · 通过**　陪伴和紧凑模式是否正确分配正文宽度？ [测试 L157](../../src/components/captain/CaptainHost.test.tsx#L157)　reserves real content width in companion mode and releases it in compact mode
- **XC202 · 通过**　滚动后离屏回退能否恢复？ [测试 L190](../../src/components/captain/CaptainHost.test.tsx#L190)　recomputes unshifted geometry on scroll and recovers from offscreen fallback
- **XC203 · 通过**　观察尺寸时能否避免自触发振荡？ [测试 L271](../../src/components/captain/CaptainHost.test.tsx#L271)　marks controls before resize observation, excludes the host, and avoids self-resize oscillation
- **XC204 · 通过**　告警对话框关闭后是否还原布局？ [测试 L292](../../src/components/captain/CaptainHost.test.tsx#L292)　detects alert dialogs and returns to the approved layout after they close
- **XC205 · 通过**　仅调整播报音量时能否避免索要麦克风权限？ [测试 L307](../../src/components/captain/CaptainHost.test.tsx#L307)　exposes click-only, volume, and rate controls without requesting microphone access
- **XC206 · 通过**　文本、表面和焦点能否使用高对比度语义色？ [测试 L326](../../src/components/captain/CaptainHost.test.tsx#L326)　binds host text, surfaces, and focus to high-contrast semantic tokens
- **XC207 · 通过**　舰长基础层与整套服装是否避免重叠显示？ [测试 L109](../../src/components/captain/LayeredCaptainRenderer.test.tsx#L109)　keeps base and full-uniform presentations mutually exclusive in stable frames
- **XC208 · 通过**　请求减少动态时能否关闭视差和过渡？ [测试 L170](../../src/components/captain/LayeredCaptainRenderer.test.tsx#L170)　removes motion, transitions, and parallax transforms when reduced motion is requested
- **XC209 · 通过**　系统减少动态的偏好是否优先于应用动效？ [测试 L179](../../src/components/captain/LayeredCaptainRenderer.test.tsx#L179)　treats the operating-system reduced-motion preference as authoritative
- **XC210 · 通过**　视差幅度是否遵守主题清单上限？ [测试 L191](../../src/components/captain/LayeredCaptainRenderer.test.tsx#L191)　caps parallax at the manifest value and reports ready once per skin-state signature

## 主题事务与资源完整性

- **XC211 · 通过**　全部必需资源就绪前是否保留旧主题？ [测试 L171](../../src/components/FleetSkinProvider.test.tsx#L171)　keeps the old root and storage until every required asset resolves, then commits the complete skin together
- **XC212 · 通过**　加载失败后能否回滚并沿同一路径重试？ [测试 L220](../../src/components/FleetSkinProvider.test.tsx#L220)　rolls back a required failure and retries through the same transactional path
- **XC213 · 通过**　快速切换主题时是否只允许最后一次选择生效？ [测试 L251](../../src/components/FleetSkinProvider.test.tsx#L251)　lets only the latest request commit when older loads finish late
- **XC214 · 通过**　可选前景加载失败时能否避免残留坏引用？ [测试 L275](../../src/components/FleetSkinProvider.test.tsx#L275)　commits without a failed optional foreground and leaves no broken foreground variable
- **XC215 · 通过**　仅悬停预载会不会改写用户选择？ [测试 L293](../../src/components/FleetSkinProvider.test.tsx#L293)　preloads a built-in crew without selecting or persisting it
- **XC216 · 通过**　启动恢复主题失败后能否保留可操作界面？ [测试 L348](../../src/components/FleetSkinProvider.test.tsx#L348)　keeps the startup surface intact when stored skin readiness fails and retries successfully
- **XC217 · 通过**　启动期间选择导入团队是否能作废迟到的内建加载？ [测试 L445](../../src/components/FleetSkinProvider.test.tsx#L445)　cancels built-in boot for an imported crew and ignores every late boot completion
- **XC218 · 通过**　运行时导入团队消失是否进入受控恢复？ [测试 L571](../../src/components/FleetSkinProvider.test.tsx#L571)　gates fallback recovery when an active imported crew disappears outside boot
- **XC219 · 通过**　临时加载快照是否避免误清除导入团队？ [测试 L625](../../src/components/FleetSkinProvider.test.tsx#L625)　keeps imported authority through a transient built-in-only loading snapshot
- **XC220 · 通过**　持久主题损坏时能否回退并移除坏值？ [测试 L699](../../src/components/FleetSkinProvider.test.tsx#L699)　recovers corrupted persisted selection to watchtide and removes the bad value
- **XC221 · 通过**　导入主题是否只采用受限调色板？ [测试 L708](../../src/components/FleetSkinProvider.test.tsx#L708)　uses the renderer-safe legacy palette for an imported crew without activating skin assets
- **XC222 · 通过**　已预载的资源能否复用且保留前景层？ [测试 L746](../../src/components/FleetSkinProvider.test.tsx#L746)　reuses a fulfilled hover preload without degrading the optional foreground
- **XC223 · 通过**　开发模式重复挂载时加载事务能否继续？ [测试 L783](../../src/components/FleetSkinProvider.test.tsx#L783)　continues an atomic load after StrictMode replays mount effects
- **XC224 · 通过**　卸载后是否阻止迟到的主题提交？ [测试 L803](../../src/components/FleetSkinProvider.test.tsx#L803)　does not commit a stored skin after the boot provider unmounts
- **XC225 · 通过**　旧版舰队快照晚到能否避免覆盖新版？ [测试 L166](../../src/components/RuntimeFleetProvider.test.tsx#L166)　ignores an older response that resolves after the newest generation
- **XC226 · 通过**　加载服务失败时能否保留可用内建舰队？ [测试 L199](../../src/components/RuntimeFleetProvider.test.tsx#L199)　falls back to built-in and exposes a localized non-blocking error
- **XC227 · 通过**　快照完整性不合格时能否拒绝激活？ [测试 L215](../../src/components/RuntimeFleetProvider.test.tsx#L215)　fails closed when snapshot integrity validation rejects
- **XC228 · 通过**　卸载后是否解除内容包事件订阅？ [测试 L254](../../src/components/RuntimeFleetProvider.test.tsx#L254)　unsubscribes from content-pack changes when unmounted
- **XC229 · 通过**　场景引用是否限于静态本地资源？ [测试 L248](../../src/skins/fleet-skin-assets.test.ts#L248)　is total, static, and contains only safe local URLs
- **XC230 · 通过**　十支舰队是否各有符合尺寸和透明度要求的图层？ [测试 L295](../../src/skins/fleet-skin-assets.test.ts#L295)　accepts ten distinct 1920x1080 midgrounds and ten transparent light layers
- **XC231 · 通过**　隐藏文件与检查稿是否排除在资产目录之外？ [测试 L325](../../src/skins/fleet-skin-assets.test.ts#L325)　rejects extra, hidden, and inspection source entries
- **XC232 · 通过**　徽章SVG是否限制元素、属性与颜色引用？ [测试 L341](../../src/skins/fleet-skin-assets.test.ts#L341)　positively restricts crest SVG elements, attributes, and color references
- **XC233 · 通过**　可选光照失败时能否保留必需场景层？ [测试 L158](../../src/skins/fleet-skin-css.test.ts#L158)　omits degraded optional light and foreground while retaining required scene planes
- **XC234 · 通过**　共用样式是否包括对比度与减少动态规则？ [测试 L201](../../src/skins/fleet-skin-css.test.ts#L201)　ships the shared scene, contrast, and reduced-motion stylesheet
- **XC235 · 通过**　高对比度变量是否覆盖实际消费的表面和动作？ [测试 L212](../../src/skins/fleet-skin-css.test.ts#L212)　high contrast overrides the semantic variables actually consumed by every surface and action
- **XC236 · 通过**　每个主题是否定义三种构图与无障碍覆盖？ [测试 L147](../../src/skins/fleet-skin-schema.test.ts#L147)　requires all three captain compositions and accessibility overrides
- **XC237 · 通过**　主题清单能否拒绝外部链接和任意字体？ [测试 L172](../../src/skins/fleet-skin-schema.test.ts#L172)　rejects URL and arbitrary font-family values
- **XC238 · 通过**　舰队能否避免误用其他团队的视觉资产？ [测试 L240](../../src/skins/fleet-skin-schema.test.ts#L240)　rejects cross-crew asset references
- **XC239 · 通过**　必需资源列表是否去重且排除可选前景？ [测试 L276](../../src/skins/fleet-skin-schema.test.ts#L276)　returns unique required assets and excludes the optional foreground
- **XC240 · 通过**　主题偏好是否只在成功生效后持久化？ [测试 L149](../../src/skins/fleet-skin-switch.test.ts#L149)　emits persistence only after commit, never while loading or after rollback
- **XC241 · 通过**　字体是否纳入本地资源就绪检查？ [测试 L186](../../src/skins/fleet-skin-switch.test.ts#L186)　models each distinct manifest font as a required local readiness checkpoint
- **XC242 · 通过**　旧确认回执能否避免清除新的切换命令？ [测试 L232](../../src/skins/fleet-skin-switch.test.ts#L232)　clears only the currently emitted effect so a stale acknowledgement cannot erase a newer command
- **XC243 · 通过**　待处理资源是否不会与已公开状态共享可变数组？ [测试 L313](../../src/skins/fleet-skin-switch.test.ts#L313)　freezes public transaction state and keeps pending/effect resource arrays independent
- **XC244 · 通过**　未知团队与倒序请求能否在切换前被拒绝？ [测试 L370](../../src/skins/fleet-skin-switch.test.ts#L370)　rejects duplicate, regressive, non-integer, and unknown crew requests
- **XC245 · 通过**　舰队之间是否有配色以外的结构差异？ [测试 L177](../../src/skins/fleet-skins.test.ts#L177)　is visually distinct beyond palette changes
- **XC246 · 通过**　高对比度主题的文本与非文本色值比是否达标？ [测试 L238](../../src/skins/fleet-skins.test.ts#L238)　meets high-contrast text and non-text ratios using literal token values

## 对话配置与运行反馈

- **XC247 · 通过**　能否在同一配置面板选用外接Agent？ [测试 L138](../../src/routes/Chat/AgentConfigurationPicker.test.tsx#L138)　selects a BYOA agent from the same configuration panel
- **XC248 · 通过**　仅未检测到的Agent是否被禁用？ [测试 L149](../../src/routes/Chat/AgentConfigurationPicker.test.tsx#L149)　keeps detected agents selectable and disables only undetected agents
- **XC249 · 通过**　外接模型和推理强度是否通过外接回调设置？ [测试 L169](../../src/routes/Chat/AgentConfigurationPicker.test.tsx#L169)　routes external model and effort choices through BYOA callbacks
- **XC250 · 通过**　不支持推理强度时能否隐藏过期选项？ [测试 L209](../../src/routes/Chat/AgentConfigurationPicker.test.tsx#L209)　hides a stale effort value when the selected agent does not support effort selection
- **XC251 · 通过**　同一个连接多次失败是否仅给出一个恢复动作？ [测试 L41](../../src/routes/Chat/ChatMessageActions.test.ts#L41)　chooses one connect action for repeated failures
- **XC252 · 通过**　目标已经成功后是否避免给出确定性失败结论？ [测试 L48](../../src/routes/Chat/ChatMessageActions.test.ts#L48)　uses an uncertainty message after the target already succeeded
- **XC253 · 通过**　服务仍可用时是否避免误导用户重新连接？ [测试 L55](../../src/routes/Chat/ChatMessageActions.test.ts#L55)　does not tell users to connect when the provider catalog still shows active
- **XC254 · 通过**　Agent配置能否统一从一个入口打开？ [测试 L75](../../src/routes/Chat/ComposerModeControls.test.ts#L75)　renders one combined agent configuration trigger
- **XC255 · 通过**　模式与权限选择是否排在综合设置之前？ [测试 L89](../../src/routes/Chat/ComposerModeControls.test.ts#L89)　orders mode and permission before the combined configuration trigger
- **XC256 · 通过**　不支持切换模式的Agent是否隐藏该入口？ [测试 L96](../../src/routes/Chat/ComposerModeControls.test.ts#L96)　hides the agent mode picker when the agent does not honor modes
- **XC257 · 通过**　只有一种权限模式时是否避免无效选择？ [测试 L117](../../src/routes/Chat/ComposerModeControls.test.ts#L117)　hides the permission mode picker for single-mode agents
- **XC258 · 通过**　未配置模型时是否从模型入口引导设置？ [测试 L129](../../src/routes/Chat/ComposerModeControls.test.ts#L129)　prompts for configuration on the model trigger when a model is required
- **XC259 · 通过**　自定义推理等级是否按固定顺序排列？ [测试 L43](../../src/routes/Chat/ModelControls.test.ts#L43)　orders custom reasoning levels by the fixed Wanta order
- **XC260 · 通过**　普通依赖安装是否避免误标高风险？ [测试 L28](../../src/routes/Chat/PermissionRequiredCard.test.ts#L28)　does not label an ordinary dependency confirmation as high risk
- **XC261 · 通过**　全局包安装是否明确显示高风险？ [测试 L41](../../src/routes/Chat/PermissionRequiredCard.test.ts#L41)　keeps global package installation in the high-risk presentation
- **XC262 · 通过**　操作同时涉及敏感数据时是否隐藏任务级安装授权？ [测试 L53](../../src/routes/Chat/PermissionRequiredCard.test.ts#L53)　does not offer task-scoped Python approval when the request also accesses sensitive data
- **XC263 · 通过**　请求宽泛本地权限时是否具体解释范围？ [测试 L82](../../src/routes/Chat/PermissionRequiredCard.test.ts#L82)　explains broad local access instead of presenting a generic path prompt
- **XC264 · 通过**　自动回执失败是否与高风险操作区别呈现？ [测试 L95](../../src/routes/Chat/PermissionRequiredCard.test.ts#L95)　distinguishes an automatic-reply failure from a high-risk operation
- **XC265 · 通过**　内容顶部是否仅显示向下溢出提示？ [测试 L14](../../src/routes/Chat/ProcessActivityViewport.test.ts#L14)　shows only the bottom edge when an overflowing viewport is at the start
- **XC266 · 通过**　滚动到末尾时能否容忍亚像素舍入？ [测试 L32](../../src/routes/Chat/ProcessActivityViewport.test.ts#L32)　allows for subpixel rounding at the bottom edge
- **XC267 · 通过**　超长命令是否保持在工具行宽度内？ [测试 L69](../../src/routes/Chat/ToolActivityStep.test.ts#L69)　keeps a long completed command within the tool row width
- **XC268 · 通过**　知识查询是否隐藏底层命令细节？ [测试 L87](../../src/routes/Chat/ToolActivityStep.test.ts#L87)　renders WG Bash knowledge calls without command details or an expand affordance
- **XC269 · 通过**　连续知识工具能否在展示前合并？ [测试 L174](../../src/routes/Chat/ToolActivityStep.test.ts#L174)　coalesces WikiGraph activity across adjacent tool blocks before rendering
- **XC270 · 通过**　普通相邻步骤能否避免不必要的重组？ [测试 L449](../../src/routes/Chat/ToolActivityStep.test.ts#L449)　preserves adjacent ordinary tool blocks when no WikiGraph grouping changes
- **XC271 · 通过**　连接器正在运行时是否只强调当前动作？ [测试 L783](../../src/routes/Chat/ToolActivityStep.test.ts#L783)　shimmers only the active connector title when a connector target is shown inline
- **XC272 · 通过**　已结束的工具行是否停止闪动？ [测试 L814](../../src/routes/Chat/ToolActivityStep.test.ts#L814)　does not shimmer a completed tool row
- **XC273 · 通过**　工具与反馈文本是否按原始顺序呈现？ [测试 L36](../../src/routes/Chat/assistant-timeline.test.ts#L36)　keeps tool and feedback text blocks in assistant message order
- **XC274 · 通过**　纯文本回复是否归入最终答案？ [测试 L106](../../src/routes/Chat/assistant-timeline.test.ts#L106)　treats a text-only assistant message as final response
- **XC275 · 通过**　展开执行过程时能否排除其他轮次的回答？ [测试 L178](../../src/routes/Chat/assistant-timeline.test.ts#L178)　reconstructs process messages without unrelated response parts
- **XC276 · 通过**　普通生成错误是否避免误导至充值？ [测试 L19](../../src/routes/Chat/chat-error.test.ts#L19)　maps common completion failures without treating them as payment errors
- **XC277 · 通过**　本地模型鉴权失败能否指向模型设置？ [测试 L25](../../src/routes/Chat/chat-error.test.ts#L25)　directs a local model 401 to model configuration instead of OOMOL sign-in
- **XC278 · 通过**　内容检查失败是否隐藏供应商原始返回？ [测试 L35](../../src/routes/Chat/chat-error.test.ts#L35)　explains content inspection failures without exposing the provider text as the user-facing message
- **XC279 · 通过**　每种对话错误是否均有明确恢复动作？ [测试 L51](../../src/routes/Chat/chat-error.test.ts#L51)　assigns every chat error to an explicit recovery path
- **XC280 · 通过**　流式输出时新消息能否进入队列？ [测试 L26](../../src/routes/Chat/chat-turn-state.test.ts#L26)　queues new messages while streaming
- **XC281 · 通过**　标为就绪但仍有授权请求时是否继续阻止直接发送？ [测试 L41](../../src/routes/Chat/chat-turn-state.test.ts#L41)　treats pending permissions as an active turn even when chat status is ready
- **XC282 · 通过**　答题等待中能否排队并停止运行中的生成？ [测试 L71](../../src/routes/Chat/chat-turn-state.test.ts#L71)　keeps question waits queueable and stoppable when the generation is still streaming
- **XC283 · 通过**　没有运行代次的提问是否隐藏停止动作？ [测试 L86](../../src/routes/Chat/chat-turn-state.test.ts#L86)　does not offer stop for backend pending questions without an active generation
- **XC284 · 通过**　原轮失败后是否允许直接发起下一轮？ [测试 L101](../../src/routes/Chat/chat-turn-state.test.ts#L101)　allows direct sends after an error state
- **XC285 · 通过**　助手答复是否归并到对应用户问题？ [测试 L46](../../src/routes/Chat/chat-turns.test.ts#L46)　groups assistant messages under the preceding user request
- **XC286 · 通过**　流式变更是否只刷新受影响的轮次？ [测试 L77](../../src/routes/Chat/chat-turns.test.ts#L77)　updates only the changed turn and keeps ID associations stable during streaming
- **XC287 · 通过**　执行状态能否仅附着到匹配的助手消息？ [测试 L160](../../src/routes/Chat/chat-turns.test.ts#L160)　targets activity to the matching assistant turn only
- **XC288 · 通过**　同一连接先失败后成功时是否识别状态冲突？ [测试 L277](../../src/routes/Chat/chat-turns.test.ts#L277)　marks authorization as inconsistent after the same connection target succeeded
- **XC289 · 通过**　推理是否与面向用户的答案分开？ [测试 L584](../../src/routes/Chat/chat-turns.test.ts#L584)　keeps reasoning out of assistant answer text parts
- **XC290 · 通过**　折叠过程文字能否避免掩盖阻断错误？ [测试 L643](../../src/routes/Chat/chat-turns.test.ts#L643)　does not let folded progress text downgrade a blocking tool error
- **XC291 · 通过**　压缩上下文时已有步骤是否保持可见？ [测试 L707](../../src/routes/Chat/chat-turns.test.ts#L707)　surfaces compaction activity alongside existing process blocks

## 输入、历史、选择与语音

- **XC292 · 通过**　模型未配置时能否继续设置模式和模型？ [测试 L6](../../src/routes/Chat/composer-controls.test.ts#L6)　keeps mode and model controls available while waiting for model configuration
- **XC293 · 通过**　流式回答时提交控件能否切换为停止？ [测试 L42](../../src/routes/Chat/composer-controls.test.ts#L42)　keeps streaming submit clickable as an explicit stop control
- **XC294 · 通过**　当前可排队时是否提供队列动作？ [测试 L63](../../src/routes/Chat/composer-controls.test.ts#L63)　shows the queue control while streaming when a queued message can be sent
- **XC295 · 通过**　权限待处理时是否避免同时展示矛盾的停止操作？ [测试 L84](../../src/routes/Chat/composer-controls.test.ts#L84)　uses the shared pending-permission state instead of exposing a conflicting stop control
- **XC296 · 通过**　首次发送未完成时能否防止重复提交？ [测试 L105](../../src/routes/Chat/composer-controls.test.ts#L105)　keeps submitted submit disabled while the initial send is pending
- **XC297 · 通过**　空内容是否禁用提交？ [测试 L147](../../src/routes/Chat/composer-controls.test.ts#L147)　disables submit while empty
- **XC298 · 通过**　输入历史能否按时间合并已发和排队内容？ [测试 L33](../../src/routes/Chat/composer-history.test.ts#L33)　builds chronological history from visible user and queued text
- **XC299 · 通过**　附件自动前缀和空项是否从历史剔除？ [测试 L42](../../src/routes/Chat/composer-history.test.ts#L42)　strips synthetic attachment prelude and ignores empty entries
- **XC300 · 通过**　命令类提交是否排除在普通输入历史之外？ [测试 L54](../../src/routes/Chat/composer-history.test.ts#L54)　excludes command submissions from messages and the queue
- **XC301 · 通过**　重复提示词是否折叠且保留最近记录？ [测试 L71](../../src/routes/Chat/composer-history.test.ts#L71)　deduplicates consecutive prompts and keeps the newest limit
- **XC302 · 通过**　输入历史是否按账号和工作区隔离保存？ [测试 L97](../../src/routes/Chat/composer-history.test.ts#L97)　persists the newest 20 prompts within an account and workspace scope
- **XC303 · 通过**　当前聊天历史能否与更新的工作区记录正确合并？ [测试 L122](../../src/routes/Chat/composer-history.test.ts#L122)　merges current-chat fallback with newer workspace history
- **XC304 · 通过**　浏览历史后用户能否回到空输入框？ [测试 L131](../../src/routes/Chat/composer-history.test.ts#L131)　wraps backward and navigates forward to an empty composer
- **XC305 · 通过**　苹果系统是否合并文件与目录选择命令？ [测试 L173](../../src/routes/Chat/composer-palette-items.test.ts#L173)　merges file and folder slash commands on macOS
- **XC306 · 通过**　内置技能是否优先且不重复出现？ [测试 L186](../../src/routes/Chat/composer-palette-items.test.ts#L186)　pins built-in skills first and deduplicates inventory entries
- **XC307 · 通过**　已安装技能能否从斜杠搜索直达？ [测试 L293](../../src/routes/Chat/composer-palette-items.test.ts#L293)　surfaces installed skills directly in slash search
- **XC308 · 通过**　已选知识是否置顶且支持文献元数据检索？ [测试 L445](../../src/routes/Chat/composer-palette-items.test.ts#L445)　orders selected knowledge first and searches book metadata
- **XC309 · 通过**　知识库为空和不可用时是否提供不同入口？ [测试 L491](../../src/routes/Chat/composer-palette-items.test.ts#L491)　offers global knowledge context when the library is empty, and management when unavailable
- **XC310 · 通过**　同一服务某账号待处理时其他有效账号是否仍可选？ [测试 L673](../../src/routes/Chat/composer-palette-items.test.ts#L673)　uses active connection accounts even when another account needs attention
- **XC311 · 通过**　同一触发点更新查询时是否保持子菜单？ [测试 L35](../../src/routes/Chat/composer-palette-state.test.ts#L35)　keeps submenu mode for the same trigger anchor
- **XC312 · 通过**　重复引用相同上下文是否自动合并？ [测试 L28](../../src/routes/Chat/composer-state.test.ts#L28)　deduplicates context mentions by stable key
- **XC313 · 通过**　问题报告筹码是否转换为正确的提交命令？ [测试 L78](../../src/routes/Chat/composer-state.test.ts#L78)　selects the bug report as a composer chip and builds the submitted command
- **XC314 · 通过**　语音转写是否只替换当前选中的文稿？ [测试 L116](../../src/routes/Chat/composer-state.test.ts#L116)　replaces the selected draft text with voice transcription
- **XC315 · 通过**　发送后能否解除此前对命令面板的抑制？ [测试 L142](../../src/routes/Chat/composer-state.test.ts#L142)　clears palette suppression when resetting after submit
- **XC316 · 通过**　恢复附件草稿时是否过滤过期预览链接？ [测试 L169](../../src/routes/Chat/composer-state.test.ts#L169)　preserves attachment draft metadata without preserving renderer preview URLs
- **XC317 · 通过**　正文空格后的斜杠是否能触发命令菜单？ [测试 L14](../../src/routes/Chat/composer-triggers.test.ts#L14)　detects a slash trigger after whitespace in existing text
- **XC318 · 通过**　输入文件路径能否避免误触发命令菜单？ [测试 L47](../../src/routes/Chat/composer-triggers.test.ts#L47)　stops detecting slash when the query becomes a filesystem path
- **XC319 · 通过**　选中文本时是否避免意外打开命令菜单？ [测试 L56](../../src/routes/Chat/composer-triggers.test.ts#L56)　does not detect when text is selected
- **XC320 · 通过**　令牌总数缺失时是否采用内核一致的估算策略？ [测试 L71](../../src/routes/Chat/context-usage.test.ts#L71)　matches the OpenCode overflow fallback when total tokens are absent
- **XC321 · 通过**　长上下文模型是否为回答保留配置的输出预算？ [测试 L253](../../src/routes/Chat/context-usage.test.ts#L253)　uses the full DeepSeek context while reserving its configured output budget
- **XC322 · 通过**　会话级知识是否避免重复显示为单轮引用？ [测试 L7](../../src/routes/Chat/message-context.test.ts#L7)　hides conversation-level knowledge while preserving turn-level context
- **XC323 · 通过**　复制用户消息时能否排除内部附件读取提示？ [测试 L35](../../src/routes/Chat/message-text.test.ts#L35)　copies visible user text without the internal read-tool prelude
- **XC324 · 通过**　无选项单题是否直接提供文本回答？ [测试 L7](../../src/routes/Chat/question-answer.test.ts#L7)　only treats single questions without options as direct text answers
- **XC325 · 通过**　复合邮件问题是否能拆分为类型明确的输入？ [测试 L13](../../src/routes/Chat/question-fields.test.ts#L13)　splits a combined Gmail draft question into typed form fields
- **XC326 · 通过**　多个子字段能否还原成原问题所需的答案？ [测试 L37](../../src/routes/Chat/question-fields.test.ts#L37)　serializes split fields back to the original question answer
- **XC327 · 通过**　编号提问和具体选项共存时是否保留问题顺序？ [测试 L59](../../src/routes/Chat/question-fields.test.ts#L59)　keeps numbered prompts authoritative when concrete options are also present
- **XC328 · 通过**　邮件地址选项是否过滤无效建议？ [测试 L105](../../src/routes/Chat/question-fields.test.ts#L105)　keeps only concrete email choices for an email field
- **XC329 · 通过**　旧版超长问题标题能否安全回退？ [测试 L208](../../src/routes/Chat/question-fields.test.ts#L208)　falls back when a legacy question is too long for a step label
- **XC330 · 通过**　已编辑的多步草稿是否保持非初始状态？ [测试 L225](../../src/routes/Chat/question-fields.test.ts#L225)　treats only unchanged first-step drafts as pristine
- **XC331 · 通过**　剪贴板和拖放附件是否保留准备好的元数据？ [测试 L5](../../src/routes/Chat/useComposerAttachments.test.ts#L5)　preserves prepared attachment metadata for saved clipboard and dropped files
- **XC332 · 通过**　空白语音识别结果能否被拒绝？ [测试 L18](../../src/routes/Chat/voice-asr.test.ts#L18)　parseVoiceAsrTranscript trims result text and rejects empty recognition
- **XC333 · 通过**　未识别到语音时是否避免显示系统故障？ [测试 L5](../../src/routes/Chat/voice-error-display.test.ts#L5)　treats empty speech recognition as an informational notice without diagnostics
- **XC334 · 通过**　转写服务失败是否保留重试与诊断？ [测试 L22](../../src/routes/Chat/voice-error-display.test.ts#L22)　keeps service failures retryable with diagnostics but lowers the visual severity
- **XC335 · 通过**　麦克风权限失败是否给出针对性提示？ [测试 L38](../../src/routes/Chat/voice-error-display.test.ts#L38)　shows microphone permission errors without diagnostics copy
- **XC336 · 通过**　取消录音后迟到转写能否被作废？ [测试 L9](../../src/routes/Chat/voice-transcription.test.ts#L9)　invalidates an in-flight transcription after cancellation
- **XC337 · 通过**　两次转写竞争时能否只接受最后一次？ [测试 L20](../../src/routes/Chat/voice-transcription.test.ts#L20)　keeps only the latest transcription current
- **XC338 · 通过**　录音文件是否使用单声道16位PCM格式？ [测试 L5](../../src/routes/Chat/voice-wav.test.ts#L5)　writes a mono 16-bit PCM WAV header

## 交付物、浏览器与文档预览

- **XC339 · 通过**　首份产物出现时是否自动填充空面板？ [测试 L66](../../src/components/app-shell/artifacts-panel-selection.test.ts#L66)　auto artifact availability selects the artifact from an empty panel
- **XC340 · 通过**　用户手动选择的产物能否避免被后来结果替换？ [测试 L74](../../src/components/app-shell/artifacts-panel-selection.test.ts#L74)　manual selection blocks automatic replacement while the panel is open
- **XC341 · 通过**　关闭面板后是否恢复自动选择？ [测试 L81](../../src/components/app-shell/artifacts-panel-selection.test.ts#L81)　closing the panel releases manual selection back to auto
- **XC342 · 通过**　同一消息的过程文件是否避免挤走最终产物？ [测试 L88](../../src/components/app-shell/artifacts-panel-selection.test.ts#L88)　turn output does not replace an artifact from the same assistant message
- **XC343 · 通过**　弹窗打开时原生网页能否隐藏并在关闭后恢复？ [测试 L75](../../src/routes/Chat/BrowserPanel.test.ts#L75)　hides the native page behind a modal and restores it after the modal closes
- **XC344 · 通过**　原生网页显示请求未完成时弹窗能否抢占？ [测试 L113](../../src/routes/Chat/BrowserPanel.test.ts#L113)　hides after an in-flight show when a modal opens
- **XC345 · 通过**　新快照清空后旧截图是否会被丢弃？ [测试 L200](../../src/routes/Chat/BrowserPanel.test.ts#L200)　ignores a stale preview after a newer capture clears it
- **XC346 · 通过**　工具栏能否拖动窗口且保留控件交互？ [测试 L242](../../src/routes/Chat/BrowserPanel.test.ts#L242)　makes toolbar whitespace draggable while keeping every control interactive
- **XC347 · 通过**　最大化时能否访问手动缩放？ [测试 L250](../../src/routes/Chat/BrowserPanel.test.ts#L250)　keeps compact controls usable and reveals manual zoom when maximized
- **XC348 · 通过**　预览注入后是否保持文档类型声明在首位？ [测试 L57](../../src/routes/Chat/GeneratedArtifacts.test.ts#L57)　keeps an existing doctype first when injecting preview head content
- **XC349 · 通过**　文件类型元数据模糊时能否识别常见视频？ [测试 L78](../../src/routes/Chat/GeneratedArtifacts.test.ts#L78)　recognizes common video extensions when MIME metadata is generic
- **XC350 · 通过**　多文件产物包是否用根目录作为入口？ [测试 L84](../../src/routes/Chat/GeneratedArtifacts.test.ts#L84)　uses the root folder as the cover for file-list artifact packs
- **XC351 · 通过**　单文档包是否以主文件为代表？ [测试 L116](../../src/routes/Chat/GeneratedArtifacts.test.ts#L116)　keeps single document packs represented by their primary file
- **XC352 · 通过**　一组生成图是否以首图作封面？ [测试 L161](../../src/routes/Chat/GeneratedArtifacts.test.ts#L161)　uses the first image as the cover for a generated image set
- **XC353 · 通过**　已保存但预览归属不完整的图片会否避免错误告警？ [测试 L218](../../src/routes/Chat/GeneratedArtifacts.test.ts#L218)　does not alarm users when a saved image only has incomplete preview attribution
- **XC354 · 通过**　最新产物组为空时能否找到最近可显示组？ [测试 L266](../../src/routes/Chat/GeneratedArtifacts.test.ts#L266)　falls back to the latest displayable group when a newer group is empty
- **XC355 · 通过**　项目变化能否查看文件级差异预览？ [测试 L55](../../src/routes/Chat/TurnOutputShelf.test.ts#L55)　renders a Codex-style project change summary with a file preview
- **XC356 · 通过**　过程文件能否与最终交付物明确区分？ [测试 L95](../../src/routes/Chat/TurnOutputShelf.test.ts#L95)　renders process files as secondary execution details rather than final artifacts
- **XC357 · 通过**　未获取差异时是否仍报告扫描不完整？ [测试 L121](../../src/routes/Chat/TurnOutputShelf.test.ts#L121)　surfaces an incomplete project change scan even when no file diff was captured
- **XC358 · 通过**　项目和过程文件并存时用户能否切换角色？ [测试 L67](../../src/routes/Chat/TurnOutputs.test.ts#L67)　renders a shared role switch when project changes and process files both exist
- **XC359 · 通过**　PDF翻页是否限制在有效范围？ [测试 L11](../../src/routes/Chat/artifact-pdf-preview-model.test.ts#L11)　moves between pages and clamps at both document boundaries
- **XC360 · 通过**　文档缩放是否遵守支持范围？ [测试 L28](../../src/routes/Chat/artifact-pdf-preview-model.test.ts#L28)　clamps zoom at the supported range
- **XC361 · 通过**　原路径文件被替换后能否刷新预览缓存？ [测试 L13](../../src/routes/Chat/artifact-preview-cache.test.ts#L13)　artifact preview cache key changes when a file is replaced in place
- **XC362 · 通过**　临时资源过期前能否刷新预览？ [测试 L21](../../src/routes/Chat/artifact-preview-cache.test.ts#L21)　artifact resource previews refresh before their lease expires
- **XC363 · 通过**　内存逼近上限时是否优先淘汰最旧预览？ [测试 L38](../../src/routes/Chat/artifact-preview-cache.test.ts#L38)　artifact preview cache trims the oldest entries to its byte budget
- **XC364 · 通过**　预览内存统计是否包含表格单元格文本？ [测试 L49](../../src/routes/Chat/artifact-preview-cache.test.ts#L49)　artifact preview byte estimate includes spreadsheet cell text
- **XC365 · 通过**　一个预览使用者是否无法取消另一个的任务？ [测试 L73](../../src/routes/Chat/artifact-preview-cache.test.ts#L73)　one artifact preview consumer cannot cancel another consumer
- **XC366 · 通过**　预览加载是否限制同时运行数？ [测试 L16](../../src/routes/Chat/artifact-preview-scheduler.test.ts#L16)　preview scheduler caps concurrent loads
- **XC367 · 通过**　交互预览能否排在后台预载前？ [测试 L43](../../src/routes/Chat/artifact-preview-scheduler.test.ts#L43)　preview scheduler starts queued interactive work before background work
- **XC368 · 通过**　队列任务是否可以在启动前取消？ [测试 L64](../../src/routes/Chat/artifact-preview-scheduler.test.ts#L64)　preview scheduler cancels queued work before it starts
- **XC369 · 通过**　预览队列饱和时是否丢弃最旧后台任务？ [测试 L85](../../src/routes/Chat/artifact-preview-scheduler.test.ts#L85)　preview scheduler drops the oldest background task when the queue is full
- **XC370 · 通过**　保存失败的产物组是否仍能显示警告？ [测试 L28](../../src/routes/Chat/artifact-shelf-visibility.test.ts#L28)　keeps a failed group visible so its persistence warning is shown
- **XC371 · 通过**　多张工作表能否正确还原为预览快照？ [测试 L12](../../src/routes/Chat/artifact-univer-snapshot.test.ts#L12)　workbookSnapshotFromPreview converts workbook sheets into Univer snapshot
- **XC372 · 通过**　非数字标签是否保持文本类型？ [测试 L55](../../src/routes/Chat/artifact-univer-snapshot.test.ts#L55)　workbookSnapshotFromPreview keeps non-numeric labels as strings
- **XC373 · 通过**　空工作表是否能正常呈现？ [测试 L89](../../src/routes/Chat/artifact-univer-snapshot.test.ts#L89)　workbookSnapshotFromPreview keeps empty sheets renderable
- **XC374 · 通过**　网页交付包能否与独立网页文件区分？ [测试 L60](../../src/routes/Chat/file-type-descriptor.test.ts#L60)　keeps web page packs visually distinct from standalone html files
- **XC375 · 通过**　减少动态时关闭详情是否立即生效？ [测试 L5](../../src/routes/Chat/tool-details-visibility.test.ts#L5)　hides closed details immediately when reduced motion disables animation

## Agent协议与异常恢复

- **XC376 · 通过**　运行时刷新能否避开尚未结束的长任务？ [测试 L9](../../electron/agent-refresh-scheduler.test.ts#L9)　runtime refresh remains pending instead of interrupting a long generation
- **XC377 · 通过**　ACP取消后迟到事件能否避免重复结算？ [测试 L245](../../electron/agent/acp/adapter-edge.test.ts#L245)　cancel mid-turn: late updates still surface, completion settles exactly once, next prompt reuses the session
- **XC378 · 通过**　会话忙碌时再次发送是否报错且不破坏后续使用？ [测试 L319](../../electron/agent/acp/adapter-edge.test.ts#L319)　a second prompt while a turn is in flight rejects loudly and leaves the session usable
- **XC379 · 通过**　新建外接会话失败后能否在下次请求重建？ [测试 L445](../../electron/agent/acp/adapter-edge.test.ts#L445)　a session/new failure rejects the send and the next prompt retries session creation
- **XC380 · 通过**　外接适配器是否按登记表声明身份与能力？ [测试 L278](../../electron/agent/acp/adapter.test.ts#L278)　declares its registry-derived identity and capability surface
- **XC381 · 通过**　停止外接代理时挂起的权限请求是否会取消？ [测试 L468](../../electron/agent/acp/adapter.test.ts#L468)　stop settles a parked permission request with the cancelled outcome
- **XC382 · 通过**　会话未声明的权限模式是否避免被强行施加？ [测试 L573](../../electron/agent/acp/adapter.test.ts#L573)　applyPermissionMode is a no-op when the session does not advertise the mode
- **XC383 · 通过**　模型选择被拒后是否回退并避免下次误用？ [测试 L287](../../electron/agent/acp/selection-edge.test.ts#L287)　a rejected session/set_model reverts the stash; the respawned session never re-requests it
- **XC384 · 通过**　配置返回空选项时能否保留有效模型目录？ [测试 L462](../../electron/agent/acp/selection-edge.test.ts#L462)　a config_option_update carrying an empty options list must not wipe the catalog
- **XC385 · 通过**　分段文字是否在同一消息编号内累计？ [测试 L34](../../electron/agent/acp/translator.test.ts#L34)　accumulates cumulative text under an explicit messageId
- **XC386 · 通过**　推理事件是否独立于回答内容？ [测试 L120](../../electron/agent/acp/translator.test.ts#L120)　emits reasoning deltas on a dedicated part of the same message
- **XC387 · 通过**　工具部分更新能否合并到运行中的记录？ [测试 L240](../../electron/agent/acp/translator.test.ts#L240)　partial updates merge into a running upsert
- **XC388 · 通过**　Claude取消当前轮后能否复用会话？ [测试 L193](../../electron/agent/claude/adapter-edge.test.ts#L193)　cancel mid-turn interrupts the query, completion settles once, and the same query serves the next prompt
- **XC389 · 通过**　查询循环崩溃后能否启动全新查询？ [测试 L308](../../electron/agent/claude/adapter-edge.test.ts#L308)　a query-loop crash cleans the session and the next prompt spawns a fresh query
- **XC390 · 通过**　外接进程是否延迟到首次实际输入再创建？ [测试 L170](../../electron/agent/claude/adapter.test.ts#L170)　creates the query lazily on first prompt with the verified option set
- **XC391 · 通过**　探测不到所需程序时是否明确拒绝请求？ [测试 L290](../../electron/agent/claude/adapter.test.ts#L290)　rejects the prompt when the binary probe is not detected
- **XC392 · 通过**　非认证错误能否避免提示用户重登？ [测试 L540](../../electron/agent/claude/adapter.test.ts#L540)　emits agentError without the login hint for non-auth loop failures
- **XC393 · 通过**　实时切换模型失败后能否保留重建会话的原选择？ [测试 L166](../../electron/agent/claude/selection-edge.test.ts#L166)　a rejected live setModel reverts to the previous choice for session recreation
- **XC394 · 通过**　Claude流式增量是否只触发一次消息开始？ [测试 L66](../../electron/agent/claude/translator.test.ts#L66)　streams text deltas as cumulative messageDelta after a single messageStarted
- **XC395 · 通过**　缺失工具起始事件时能否按调用标识关联结果？ [测试 L183](../../electron/agent/claude/translator.test.ts#L183)　falls back to callId and generic tool name for unmatched tool results
- **XC396 · 通过**　历史回放能否滤掉合成的内部用户事件？ [测试 L297](../../electron/agent/claude/translator.test.ts#L297)　surfaces replayed user text as a user message, ignoring synthetic and non-replay frames
- **XC397 · 通过**　声明的适配器能力是否与实际处理输入相符？ [测试 L535](../../electron/agent/contract/contract.test.ts#L535)　profile declaration matches the handled input surface
- **XC398 · 通过**　助手文本是否在记录中只落一次？ [测试 L581](../../electron/agent/contract/contract.test.ts#L581)　assistant text lands in the transcript exactly once
- **XC399 · 通过**　多次停止适配器是否具有幂等性？ [测试 L722](../../electron/agent/contract/contract.test.ts#L722)　stop is idempotent and terminal
- **XC400 · 通过**　文本累计量缺失时能否继续发送可用增量？ [测试 L159](../../electron/agent/event-translator.test.ts#L159)　text part.updated forwards streaming delta when cumulative text is unavailable
- **XC401 · 通过**　工具异常是否被规范为错误结果？ [测试 L528](../../electron/agent/event-translator.test.ts#L528)　tool part with error is normalized to toolCallResult error
- **XC402 · 通过**　历史JSON被截断之后能否保存后续对话？ [测试 L164](../../electron/agent/external/adapter-base-edge.test.ts#L164)　degrades to empty for truncated JSON and still persists a later turn
- **XC403 · 通过**　单个会话损坏是否与其他会话隔离？ [测试 L244](../../electron/agent/external/adapter-base-edge.test.ts#L244)　a corrupted session never damages other sessions' transcripts
- **XC404 · 通过**　清除会话能否等待尚在执行的刷盘完成？ [测试 L519](../../electron/agent/external/adapter-base-edge.test.ts#L519)　forgetSession queued behind an in-flight flush still deletes the file
- **XC405 · 通过**　并发拉取历史与发送时能否避免消息重复？ [测试 L806](../../electron/agent/external/adapter-base-edge.test.ts#L806)　getMessages racing a prompt yields restored history plus the new turn, once each
- **XC406 · 通过**　重新创建适配器后能否恢复持久记录？ [测试 L80](../../electron/agent/external/transcript-persistence.test.ts#L80)　restores a persisted transcript in a fresh adapter instance
- **XC407 · 通过**　同一会话并发保存是否只留下完整文档？ [测试 L93](../../electron/agent/external/transcript-store-edge.test.ts#L93)　settles concurrent saves for the same session to one intact document

## 模型、内核与生命周期

- **XC408 · 通过**　默认兼容模型是否接入内核配置？ [测试 L52](../../electron/agent/agent.test.ts#L52)　buildOpencodeConfig wires the default Auto OOMOL compatible model
- **XC409 · 通过**　自定义推理选项是否映射到模型所需参数？ [测试 L310](../../electron/agent/agent.test.ts#L310)　buildOpencodeConfig maps Qwen custom reasoning variants to enable_thinking
- **XC410 · 通过**　所有内置Agent的直接读取是否经过宿主策略？ [测试 L392](../../electron/agent/agent.test.ts#L392)　every native Agent routes direct file reads through the host permission policy
- **XC411 · 通过**　托管技能能否找到应用附带的运行时？ [测试 L604](../../electron/agent/agent.test.ts#L604)　managed Skill runtime exposes Wanta's bundled Node executable
- **XC412 · 通过**　表格附件是否优先使用预处理文本？ [测试 L48](../../electron/agent/attachment-input.test.ts#L48)　uses the prepared XLSX text copy instead of the original binary
- **XC413 · 通过**　无法确认当前文件大小时是否回退到路径引用？ [测试 L129](../../electron/agent/attachment-input.test.ts#L129)　uses a path reference when the current file size cannot be verified
- **XC414 · 通过**　不完整的图像理解结果是否被拒绝？ [测试 L75](../../electron/agent/image-understanding.test.ts#L75)　rejects incomplete structured image results
- **XC415 · 通过**　本机模式能否避免注入外部连接器授权提示？ [测试 L116](../../electron/agent/manager.test.ts#L116)　never injects Connector authorization guidance into a local runtime
- **XC416 · 通过**　直连命令行配置能否隔离在受管内核环境？ [测试 L228](../../electron/agent/manager.test.ts#L228)　isolates local direct CLI configuration in the sidecar
- **XC417 · 通过**　销毁后能否阻止已取消的查询回填缓存？ [测试 L328](../../electron/agent/manager.test.ts#L328)　aborts authorized provider lookups and prevents cache refill after dispose
- **XC418 · 通过**　默认连接器身份是否跟随当前团队？ [测试 L489](../../electron/agent/manager.test.ts#L489)　syncs the oo CLI default identity with the active team
- **XC419 · 通过**　身份回滚与范围写入同时失败时是否保留原始原因？ [测试 L591](../../electron/agent/manager.test.ts#L591)　preserves the scope write failure when identity rollback also fails
- **XC420 · 通过**　图像理解失败后是否禁止凭空猜测视觉内容？ [测试 L877](../../electron/agent/manager.test.ts#L877)　prevents visual guessing when assisted image understanding fails
- **XC421 · 通过**　标题生成超出输出预算后是否回退并保留诊断？ [测试 L1279](../../electron/agent/manager.test.ts#L1279)　falls back with response diagnostics when title generation exhausts its output
- **XC422 · 通过**　连接器业务命令是否绑定明确团队？ [测试 L12](../../electron/agent/oo-guard-core.test.ts#L12)　binds bare connector business commands to the active team
- **XC423 · 通过**　业务命令没有可用团队时是否拒绝执行？ [测试 L64](../../electron/agent/oo-guard-core.test.ts#L64)　fails closed when a business command has no usable team
- **XC424 · 通过**　业务输出中的嵌套凭据是否脱敏？ [测试 L106](../../electron/agent/oo-guard-core.test.ts#L106)　recursively redacts credential fields while preserving business data
- **XC425 · 通过**　规划技能能否读到内核注册的实际正文？ [测试 L66](../../electron/agent/planning-skills.test.ts#L66)　returns the sidecar's loaded body and registration through the concrete adapter
- **XC426 · 通过**　成功但无技能是否与运行环境不可用区分？ [测试 L121](../../electron/agent/planning-skills.test.ts#L121)　distinguishes successful empty discovery from an unavailable runtime
- **XC427 · 通过**　托管Python目录是否位于本轮私有进程目录内？ [测试 L11](../../electron/agent/python-environment.test.ts#L11)　managed Python environment paths stay inside the task process directory
- **XC428 · 通过**　旧运行时是否在销毁真正结束前仍受跟踪？ [测试 L5](../../electron/agent/retirement.test.ts#L5)　tracks a runtime until its disposal settles
- **XC429 · 通过**　进程退出后是否避免错误重启？ [测试 L93](../../electron/agent/sidecar.test.ts#L93)　cannot restart after disposal
- **XC430 · 通过**　Windows命令搜索路径是否去除受限项并保留托管目录？ [测试 L225](../../electron/agent/sidecar.test.ts#L225)　removes blocked Windows names case-insensitively and preserves managed directories
- **XC431 · 通过**　分协议网络代理是否使用对应环境变量？ [测试 L346](../../electron/agent/sidecar.test.ts#L346)　turns per-protocol Windows proxies into matching env variables
- **XC432 · 通过**　进程父子关系循环是否能终止遍历？ [测试 L414](../../electron/agent/sidecar.test.ts#L414)　is resilient to a ppid cycle
- **XC433 · 通过**　连接器工具是否只在存在运行时的条件下提供？ [测试 L5](../../electron/agent/tool-sources.test.ts#L5)　adds Connector tools only when a Link runtime is available
- **XC434 · 通过**　切换账户后能否立即刷新授权清单？ [测试 L292](../../electron/agent/tool-sources.test.ts#L292)　refreshes connection inventory immediately after an account switch
- **XC435 · 通过**　私有工作区能否准备内置技能及工具源码？ [测试 L31](../../electron/agent/workspace.test.ts#L31)　ensureAgentWorkspace writes tool sources and copies bundled skills into .opencode/skill
- **XC436 · 通过**　多个相互独立的直连技能是否可以共存？ [测试 L188](../../electron/agent/workspace.test.ts#L188)　ensureAgentWorkspace installs independent Lark and WeCom direct-mode skills
- **XC437 · 通过**　运行库过期时能否在启动时更新？ [测试 L274](../../electron/agent/workspace.test.ts#L274)　ensureAgentWorkspace refreshes a stale tool runtime

## 账户、通知与浏览器边界

- **XC438 · 通过**　未签名苹果开发版本能否如实报告通知能力？ [测试 L9](../../electron/attention/notification-capability.test.ts#L9)　marks unsigned macOS development notifications as unavailable
- **XC439 · 通过**　原生通知被接受是否与用户看到通知区分？ [测试 L31](../../electron/attention/notification-delivery.test.ts#L31)　reports the native show event as accepted rather than visibly delivered
- **XC440 · 通过**　系统通知历史延迟时能否随后确认交付？ [测试 L5](../../electron/attention/notification-history.test.ts#L5)　confirms a notification after the native history catches up
- **XC441 · 通过**　应用处于前台时能否避免多余的后台通知？ [测试 L5](../../electron/attention/policy.test.ts#L5)　shows background notifications only while the app is unfocused
- **XC442 · 通过**　未读记录中是否仅保留有效会话？ [测试 L5](../../electron/attention/store.test.ts#L5)　keeps only valid unread session entries
- **XC443 · 通过**　浏览器登录流程能否将深链协议正确传回？ [测试 L11](../../electron/auth/browser-login.test.ts#L11)　browserLoginUrl carries the deep-link protocol back to the console launcher
- **XC444 · 通过**　非法登录回调能否被拒绝？ [测试 L22](../../electron/auth/browser-login.test.ts#L22)　parseSigninCallback rejects foreign/malformed URLs
- **XC445 · 通过**　用户资料是否要求有效身份编号？ [测试 L36](../../electron/auth/browser-login.test.ts#L36)　normalizeLoginProfile prefers nickname and requires uid
- **XC446 · 通过**　登录凭据持久化失败时能否回滚账号资料？ [测试 L109](../../electron/auth/node.test.ts#L109)　cookie persistence failure rolls the account profile back
- **XC447 · 通过**　切换账号前能否退出原团队环境？ [测试 L264](../../electron/auth/node.test.ts#L264)　account switching leaves the old cloud scope before replacing its cookie and runtime
- **XC448 · 通过**　保存账号资料时是否排除会话令牌？ [测试 L16](../../electron/auth/store.test.ts#L16)　upsertAccount inserts, replaces by id, sets current, and never persists the session token
- **XC449 · 通过**　启动选取账户时是否优先当前用户？ [测试 L48](../../electron/auth/store.test.ts#L48)　selectAccount picks current first, then the first account, else null
- **XC450 · 通过**　升级旧配置时是否移除明文密钥与旧端点？ [测试 L78](../../electron/auth/store.test.ts#L78)　read() migrates legacy multi-endpoint auth.json and strips both endpoint and persisted api-key
- **XC451 · 通过**　浏览器控制参数是否与宿主会话隔离？ [测试 L7](../../electron/browser/control-server.test.ts#L7)　keeps the runtime session outside action arguments
- **XC452 · 通过**　自动填值能否有意将内容清空？ [测试 L17](../../electron/browser/control-server.test.ts#L17)　preserves intentional empty fill text
- **XC453 · 通过**　页面滚动距离是否受控？ [测试 L27](../../electron/browser/control-server.test.ts#L27)　bounds scroll distance
- **XC454 · 通过**　本地浏览器服务是否先鉴权再派发动作？ [测试 L49](../../electron/browser/control-server.test.ts#L49)　requires its bearer token before dispatching a browser action
- **XC455 · 通过**　工具连接断开后正在处理的动作能否中止？ [测试 L80](../../electron/browser/control-server.test.ts#L80)　aborts an in-flight action when the tool request disconnects
- **XC456 · 通过**　内嵌页面元素引用能否映射至相应框架？ [测试 L10](../../electron/browser/page.test.ts#L10)　maps top-level and frame-prefixed AI snapshot refs to Playwright aria refs
- **XC457 · 通过**　网页缩放是否被约束在合理区间？ [测试 L40](../../electron/browser/page.test.ts#L40)　clamps and rounds zoom factors
- **XC458 · 通过**　网页颜色方案是否沿用电子桌面主题？ [测试 L30](../../electron/browser/playwright-relay.test.ts#L30)　leaves page color scheme under Electron theme control
- **XC459 · 通过**　本机开发地址带端口时是否保留正确目标？ [测试 L9](../../electron/browser/policy.test.ts#L9)　normalizes a bare local development host with a port
- **XC460 · 通过**　本地文件与活动内容协议是否受限？ [测试 L19](../../electron/browser/policy.test.ts#L19)　rejects local and active-content protocols
- **XC461 · 通过**　内嵌页面是否保持在应用可用区域内？ [测试 L26](../../electron/browser/policy.test.ts#L26)　keeps a native view inside the window content bounds

## 文件、隐私与交付

- **XC462 · 通过**　产物租约访问续期后能否按时失效？ [测试 L7](../../electron/artifact-resource/lease-store.test.ts#L7)　artifact resource leases expire and refresh on access
- **XC463 · 通过**　租约容量满时能否先释放最旧记录？ [测试 L14](../../electron/artifact-resource/lease-store.test.ts#L14)　artifact resource lease store removes the oldest lease at capacity
- **XC464 · 通过**　媒体预览是否支持首尾范围读取？ [测试 L9](../../electron/artifact-resource/protocol.test.ts#L9)　parseSingleByteRange accepts bounded, open, and suffix ranges
- **XC465 · 通过**　无效或多段字节范围能否被拒绝？ [测试 L16](../../electron/artifact-resource/protocol.test.ts#L16)　parseSingleByteRange rejects invalid and multi-part ranges
- **XC466 · 通过**　完整文件和局部内容能否流式传输？ [测试 L23](../../electron/artifact-resource/protocol.test.ts#L23)　artifact resource response streams full and ranged file content
- **XC467 · 通过**　预览失败时是否仍保留表格原始快照？ [测试 L53](../../electron/attachment-dialog-handlers.test.ts#L53)　keeps the immutable snapshot when spreadsheet preview rejects
- **XC468 · 通过**　导入文件时能否创建私有副本而不改原件？ [测试 L82](../../electron/attachment-dialog-handlers.test.ts#L82)　creates a private immutable copy without changing the source
- **XC469 · 通过**　选择文件过期后是否避免退回可变源文件？ [测试 L103](../../electron/attachment-dialog-handlers.test.ts#L103)　rejects a stale selection instead of falling back to the mutable source
- **XC470 · 通过**　清理附件是否仅针对已受信任的托管快照？ [测试 L137](../../electron/attachment-dialog-handlers.test.ts#L137)　deletes only a picker-trusted managed snapshot
- **XC471 · 通过**　无模型清单时图库能否自动识别？ [测试 L18](../../electron/chat/artifact-bundles.test.ts#L18)　buildArtifactBundle infers an image gallery without a model-authored manifest
- **XC472 · 通过**　缺少预览归属证据时是否标记为未核验？ [测试 L269](../../electron/chat/artifact-bundles.test.ts#L269)　buildArtifactBundle marks incomplete preview attribution as unverified
- **XC473 · 通过**　下载产物时是否拒绝保留网络地址？ [测试 L582](../../electron/chat/artifact-bundles.test.ts#L582)　materializeAssistantArtifacts rejects reserved and documentation address ranges
- **XC474 · 通过**　恢复产物时是否排除越界目录和符号链接？ [测试 L762](../../electron/chat/artifact-bundles.test.ts#L762)　artifact session recovery ignores symlinks and roots outside the captured session
- **XC475 · 通过**　电子表格预览是否保留多张工作表？ [测试 L57](../../electron/chat/artifact-preview.test.ts#L57)　spreadsheetWorkbookPreview preserves multiple sheets for Excel-like preview
- **XC476 · 通过**　路径选择是否拒绝文件系统根目录？ [测试 L19](../../electron/chat/artifacts.test.ts#L19)　rejects filesystem roots
- **XC477 · 通过**　文本识别是否排除二进制内容？ [测试 L67](../../electron/chat/artifacts.test.ts#L67)　recognizes UTF-8 text without treating binary data as text
- **XC478 · 通过**　授权搜索能否优先定位用户指定的服务？ [测试 L109](../../electron/chat/authorization.test.ts#L109)　parseSearchAuthorizationSignal prefers the provider named by the search input
- **XC479 · 通过**　服务名字的局部匹配会不会误导授权？ [测试 L175](../../electron/chat/authorization.test.ts#L175)　parseSearchAuthorizationSignal does not match provider names as arbitrary substrings
- **XC480 · 通过**　诊断报告能否遵守仅产出文件及隐私要求？ [测试 L30](../../electron/chat/bug-report.test.ts#L30)　builds a file-only, privacy-aware report contract
- **XC481 · 通过**　剪贴板附件名是否剔除路径成分？ [测试 L17](../../electron/chat/clipboard-attachment.test.ts#L17)　clipboardAttachmentFileName sanitizes path-like clipboard names
- **XC482 · 通过**　剪贴板内容是否写入应用附件目录？ [测试 L24](../../electron/chat/clipboard-attachment.test.ts#L24)　saveClipboardAttachment writes bytes under the app attachment directory
- **XC483 · 通过**　固定知识库是否避免在上下文中暴露路径？ [测试 L5](../../electron/chat/context-system.test.ts#L5)　buildContextMentionsSystem describes a pinned knowledge base without exposing a path
- **XC484 · 通过**　浏览器不可用时会否移除相关工具指引？ [测试 L80](../../electron/chat/context-system.test.ts#L80)　buildPermissionModeSystem omits integrated browser guidance when unavailable
- **XC485 · 通过**　含空格的图片路径能否正确显示？ [测试 L4](../../electron/chat/markdown-images.test.ts#L4)　normalizeLocalImageMarkdown wraps local image paths containing spaces
- **XC486 · 通过**　助手文件附件能否在结束后进入托管产物区？ [测试 L2072](../../electron/chat/node.test.ts#L2072)　message completion materializes assistant file attachments into managed artifact storage
- **XC487 · 通过**　未受信任的文件是否无法直接预览？ [测试 L4757](../../electron/chat/node.test.ts#L4757)　getAttachmentPreview rejects untrusted files
- **XC488 · 通过**　预览租约是否仅用于底层资源支持的类型？ [测试 L8](../../electron/chat/previews.test.ts#L8)　localArtifactPreview only grants leases for resource-backed previews
- **XC489 · 通过**　独立交付文件能否在可见项目目录找到？ [测试 L34](../../electron/chat/project-output-publisher.test.ts#L34)　publishes a single deliverable directly into the visible project folder
- **XC490 · 通过**　多层目录产物能否完整保留子目录结构？ [测试 L72](../../electron/chat/project-output-publisher.test.ts#L72)　preserves a generated directory tree and allocates the collection as one unit
- **XC491 · 通过**　表格输入是否传递全部预览工作表和原路径？ [测试 L41](../../electron/chat/spreadsheet-agent-input.test.ts#L41)　serializes every previewed sheet and retains the original workbook path
- **XC492 · 通过**　对外返回产出记录时是否过滤内部差异内容？ [测试 L9](../../electron/chat/turn-outputs.test.ts#L9)　TurnOutputStore round trips records and strips diffs from public records
- **XC493 · 通过**　公开原始附件能否与内部模型格式分开保存？ [测试 L32](../../electron/chat/user-attachments.test.ts#L32)　persists public originals separately from internal model representations
- **XC494 · 通过**　会话清理失败后是否保留记录以便重试？ [测试 L177](../../electron/chat/user-attachments.test.ts#L177)　retains the session record when cleanup fails and retries safely
- **XC495 · 通过**　归档检查能否不解压正文即读取大小信息？ [测试 L27](../../electron/chat/zip-central-directory.test.ts#L27)　zipArchiveStats reads entry sizes without inflating file content
- **XC496 · 通过**　压缩包注释内的假结束位置是否被忽略？ [测试 L43](../../electron/chat/zip-central-directory.test.ts#L43)　zipArchiveStats ignores a false end record inside the archive comment

## 审批、并发与执行安全

- **XC497 · 通过**　多项阻断请求是否要全部清除才继续运行？ [测试 L5](../../electron/chat/active-run-registry.test.ts#L5)　permission blocking takes precedence until every blocking request is removed
- **XC498 · 通过**　用户消息回显时是否避免误报正在回答？ [测试 L58](../../electron/chat/active-run-registry.test.ts#L58)　a user prompt echo never flips the run to answering
- **XC499 · 通过**　操作风险是否依据命令结构判断？ [测试 L6](../../electron/chat/command-risk.test.ts#L6)　side-effect classification follows command structure rather than arbitrary argument text
- **XC500 · 通过**　标准依赖名称和替代来源能否正确区分？ [测试 L9](../../electron/chat/dependency-policy.test.ts#L9)　registry package parsing accepts names and versions but rejects alternate sources
- **XC501 · 通过**　依赖变更是否独立于命令组合方式被识别？ [测试 L126](../../electron/chat/dependency-policy.test.ts#L126)　dependency mutations are classified independently from shell composition
- **XC502 · 通过**　外接会话发送附件时是否记录后再转交？ [测试 L279](../../electron/chat/external-dx-edge.test.ts#L279)　edge1: attachment send into an external session records the attachment and forwards it to the adapter
- **XC503 · 通过**　外接会话拒绝并发输入时是否保护前后两轮？ [测试 L449](../../electron/chat/external-dx-edge.test.ts#L449)　edge4: a second send during an active external turn rejects; the first turn and a later third send are unaffected
- **XC504 · 通过**　新代次是否中止并替换之前的生成？ [测试 L7](../../electron/chat/generation-registry.test.ts#L7)　starting a new generation aborts and replaces the previous generation
- **XC505 · 通过**　规划模式是否禁止包括项目读取在内的命令行操作？ [测试 L31](../../electron/chat/local-access-policy.test.ts#L31)　managed Plan denies shell requests even for project reads
- **XC506 · 通过**　完全访问授权是否无法放宽规划模式的敏感读取限制？ [测试 L52](../../electron/chat/local-access-policy.test.ts#L52)　Plan allows explicit ordinary reads and blocks sensitive, ambiguous and delegated actions even with grants
- **XC507 · 通过**　两种依赖生态是否执行一致的默认权限范围？ [测试 L506](../../electron/chat/local-access-policy.test.ts#L506)　default access applies one scope-and-boundary policy across Node.js and Python
- **XC508 · 通过**　低后果清理是否只针对生成的文件？ [测试 L628](../../electron/chat/local-access-policy.test.ts#L628)　default access auto-approves low-consequence generated-output cleanup
- **XC509 · 通过**　普通文件夹授权能否避免覆盖敏感子目录？ [测试 L678](../../electron/chat/local-access-policy.test.ts#L678)　generic folder grants do not cover sensitive descendants
- **XC510 · 通过**　外接会话在临时目录内写文件是否仍需批准？ [测试 L840](../../electron/chat/local-access-policy.test.ts#L840)　external sessions prompt for file writes even inside the scratch cwd
- **XC511 · 通过**　外接Agent的已有授权能否阻止敏感越界？ [测试 L900](../../electron/chat/local-access-policy.test.ts#L900)　external session grants cannot cross sensitive or high-risk boundaries
- **XC512 · 通过**　重试军团任务是否保留原先确认的公开知识？ [测试 L41](../../electron/chat/node.test.ts#L41)　Actuator Mission delivers verified public knowledge to the real chat pipeline and preserves it on retry
- **XC513 · 通过**　任务重试是否复用蓝图、会话且仅增加一次尝试？ [测试 L426](../../electron/chat/node.test.ts#L426)　Mission retry uses the stored blueprint, original session and only one new attempt
- **XC514 · 通过**　切换团队时能否等待宿主范围同步？ [测试 L860](../../electron/chat/node.test.ts#L860)　setAgentTeam waits for the scope synchronization callback
- **XC515 · 通过**　同一团队不同会话能否并行生成？ [测试 L1204](../../electron/chat/node.test.ts#L1204)　sendMessage allows concurrent generations in the same team scope
- **XC516 · 通过**　已停止代次的迟到空闲事件会否被忽略？ [测试 L1510](../../electron/chat/node.test.ts#L1510)　a late idle from a stopped generation does not complete the retried generation
- **XC517 · 通过**　重复消息开始和累计文本是否经事件桥合并？ [测试 L1610](../../electron/chat/node.test.ts#L1610)　event bridge deduplicates message starts and coalesces text updates
- **XC518 · 通过**　内核拒绝取消提问时是否保留正在运行的任务？ [测试 L2785](../../electron/chat/node.test.ts#L2785)　rejectQuestion does not stop the generation when OpenCode rejects the cancellation
- **XC519 · 通过**　子任务缺少信任范围时是否仍将授权请求带到父任务？ [测试 L3439](../../electron/chat/node.test.ts#L3439)　task subagent permission prompts are displayed on the parent run without trusted project context
- **XC520 · 通过**　权限自动回复暂时失败后是否先重试？ [测试 L3842](../../electron/chat/node.test.ts#L3842)　automatic permission replies retry a transient sidecar failure before prompting
- **XC521 · 通过**　有风险的安装命令是否仍需用户确认？ [测试 L4332](../../electron/chat/node.test.ts#L4332)　default command approvals still prompt unsafe package mutations
- **XC522 · 通过**　并发保存停止记录是否避免会话丢失？ [测试 L30](../../electron/chat/output-persistence.test.ts#L30)　concurrent stopped-generation records are serialized without losing a session
- **XC523 · 通过**　移除停止状态失败时能否恢复原授权记录？ [测试 L110](../../electron/chat/output-persistence.test.ts#L110)　restores authorization records when stopped-state removal fails
- **XC524 · 通过**　规划技能登记能否避免信任渲染层声称的权限？ [测试 L26](../../electron/chat/planning-skill-context.test.ts#L26)　uses the actual registered document and provenance, never renderer labels or new permissions
- **XC525 · 通过**　技能选择超过四个时能否在读取文件前拒绝？ [测试 L121](../../electron/chat/planning-skill-context.test.ts#L121)　rejects more than four explicit Skills before reading documents
- **XC526 · 通过**　项目文件访问权限是否与命令权限分开？ [测试 L22](../../electron/chat/project-permission.test.ts#L22)　trusted project permission actions cover file access but not shell commands
- **XC527 · 通过**　开发命令是否排除在只读检查分类之外？ [测试 L73](../../electron/chat/project-read-command.test.ts#L73)　project read-only command does not allow project dev commands
- **XC528 · 通过**　用户中止后是否只取消已记录的工具片段？ [测试 L47](../../electron/chat/stopped-generations.test.ts#L47)　applyStoppedGenerations marks only captured tool parts as cancelled
- **XC529 · 通过**　高频文字累计快照是否仅保留最新结果？ [测试 L29](../../electron/chat/stream-event-buffer.test.ts#L29)　keeps only the latest cumulative text snapshot
- **XC530 · 通过**　等待用户处理权限时看门狗是否暂停？ [测试 L9](../../electron/chat/turn-lifecycle.test.ts#L9)　inactivity watchdog pauses for user-blocking runtime requests
- **XC531 · 通过**　非受控错误是否避免误判为用户停止？ [测试 L5](../../electron/chat/user-stop-tracker.test.ts#L5)　isAbortErrorMessage recognizes controlled stop errors only

## 工程项目、进程隔离与资料库

- **XC532 · 通过**　未登记项目是否无法读取仓库状态？ [测试 L13](../../electron/git/node.test.ts#L13)　GitServiceImpl rejects repository state for unregistered project paths
- **XC533 · 通过**　已归档项目是否无法新建分支？ [测试 L58](../../electron/git/node.test.ts#L58)　GitServiceImpl rejects branch creation for archived projects
- **XC534 · 通过**　版本状态是否区分暂存、未暂存和未跟踪文件？ [测试 L11](../../electron/git/status.test.ts#L11)　parsePorcelainStatus counts staged, unstaged, and untracked files
- **XC535 · 通过**　变更摘要能否反映实际增删行？ [测试 L16](../../electron/git/turn-diff.test.ts#L16)　buildUnifiedDiff reports added and deleted lines
- **XC536 · 通过**　导航到子目录时变化快照是否局限于所选范围？ [测试 L86](../../electron/git/turn-diff.test.ts#L86)　captureGitTurnBaseline scopes a repository snapshot to the selected subdirectory
- **XC537 · 通过**　并发进程请求是否保持结构化结果的对应关系？ [测试 L99](../../electron/ipc/connection.test.ts#L99)　preserves structured values and concurrent request results
- **XC538 · 通过**　一次调用失败是否避免污染后续请求？ [测试 L113](../../electron/ipc/connection.test.ts#L113)　propagates invocation failures without poisoning later requests
- **XC539 · 通过**　服务注册前发送的事件和销毁流程能否受控处理？ [测试 L131](../../electron/ipc/connection.test.ts#L131)　supports services sending before registration and disposes client/server resources
- **XC540 · 通过**　外来窗口或子框架发出的请求能否在派发前被拒绝？ [测试 L33](../../electron/ipc/electron-server.test.ts#L33)　rejects foreign windows and subframes before dispatch
- **XC541 · 通过**　索引失败时能否保留可读的知识资料摘要？ [测试 L49](../../electron/knowledge/node.test.ts#L49)　downgrades inspect and index SDK failures while preserving metadata summary
- **XC542 · 通过**　资料覆盖度能否传递到界面摘要？ [测试 L135](../../electron/knowledge/node.test.ts#L135)　preserves inspect coverage metrics in the renderer summary
- **XC543 · 通过**　复制导入到指定资料库时是否保留原始文件名？ [测试 L318](../../electron/knowledge/runner.test.ts#L318)　copy-imports archives into a requested managed library directory using the original file name
- **XC544 · 通过**　升级后章节不可读时能否撤回失效副本？ [测试 L426](../../electron/knowledge/runner.test.ts#L426)　fails and removes the managed copy when post-upgrade validation cannot read chapters
- **XC545 · 通过**　用户是否可以按需查看章节标题树？ [测试 L526](../../electron/knowledge/runner.test.ts#L526)　reads a chapter title tree on demand
- **XC546 · 通过**　移动知识归档出现同名冲突时是否保护原件？ [测试 L665](../../electron/knowledge/runner.test.ts#L665)　rejects moving archives into conflicting targets
- **XC547 · 通过**　文字覆盖度是否排除无效的零分母？ [测试 L691](../../electron/knowledge/runner.test.ts#L691)　requires non-zero covered and total words
- **XC548 · 通过**　大幅封面是否在编码前先缩至受控尺寸？ [测试 L25](../../electron/knowledge/thumbnail.test.ts#L25)　resizes large covers before encoding a bounded thumbnail

## 模型凭据、团队与外部连接

- **XC549 · 通过**　连接授权返回地址是否使用应用自身协议？ [测试 L5](../../electron/connections/domain.test.ts#L5)　createConnectorOAuthReturnUri carries the app protocol for browser callback launch
- **XC550 · 通过**　格式损坏的执行日志行是否被拒绝？ [测试 L37](../../electron/connections/executions.test.ts#L37)　normalizeConnectionExecutionLogs rejects malformed rows
- **XC551 · 通过**　自定义连接服务能否拒绝不可靠的凭据存储？ [测试 L204](../../electron/link-runtime/node.test.ts#L204)　LinkRuntimeManager rejects weak credential storage and invalid endpoint paths
- **XC552 · 通过**　仅申请麦克风时是否排除更宽泛的媒体访问？ [测试 L7](../../electron/media-permission-policy.test.ts#L7)　allows microphone-only requests and rejects broader media access
- **XC553 · 通过**　模型密钥是否以加密形式按仅限所有者权限存储？ [测试 L17](../../electron/models/credential-store.test.ts#L17)　ModelCredentialStore persists only encrypted API keys with owner-only permissions
- **XC554 · 通过**　删除一个凭据时是否保留其余模型密钥？ [测试 L29](../../electron/models/credential-store.test.ts#L29)　ModelCredentialStore deletes only the requested credential
- **XC555 · 通过**　能否区分缺失和不可解密的密钥且不改写原密文？ [测试 L61](../../electron/models/credential-store.test.ts#L61)　ModelCredentialStore reports configured, missing, and unreadable credentials without changing ciphertext
- **XC556 · 通过**　更新自定义模型后图像能力是否保留？ [测试 L44](../../electron/models/node.test.ts#L44)　ModelsServiceImpl preserves custom model image support on update
- **XC557 · 通过**　保存模型信息失败后能否撤销新写入的密钥？ [测试 L194](../../electron/models/node.test.ts#L194)　ModelsServiceImpl removes a newly stored credential when metadata save fails
- **XC558 · 通过**　密钥不可读时能否阻止选择该模型？ [测试 L301](../../electron/models/node.test.ts#L301)　ModelsServiceImpl refuses to select a custom model whose credential is unreadable
- **XC559 · 通过**　未登录又无可用模型时是否引导完成配置？ [测试 L28](../../electron/runtime/agent-runtime.test.ts#L28)　returns model_required state when signed out without custom models
- **XC560 · 通过**　连接器功能是否独立于云账号能力？ [测试 L5](../../electron/runtime/common.test.ts#L5)　enables Link connectors independently from OOMOL account capabilities
- **XC561 · 通过**　本地元数据保存失败能否撤销新建的内核会话？ [测试 L598](../../electron/session/node.test.ts#L598)　create removes the OpenCode session when local metadata persistence fails
- **XC562 · 通过**　归档项目是否同步归档所属会话？ [测试 L748](../../electron/session/node.test.ts#L748)　archiveProject hides the project and archives assigned sessions
- **XC563 · 通过**　账单请求超时后能否释放在途缓存？ [测试 L35](../../src/hooks/useBillingOverview.test.ts#L35)　billing overview in-flight cache is released after a renderer-side timeout
- **XC564 · 通过**　缺少每日数据时是否避免编造支出？ [测试 L5](../../src/routes/Billing/usage.test.ts#L5)　does not invent daily spend when the stats response has no daily items
- **XC565 · 通过**　待处理的外部服务能否排在已连接服务前？ [测试 L34](../../src/routes/Connections/connection-provider-ranking.test.ts#L34)　keeps providers needing attention ahead of connected and available providers
- **XC566 · 通过**　服务要求自行配置OAuth时是否打开对应设置？ [测试 L52](../../src/routes/Connections/oauth-client-config.test.ts#L52)　opens the setup dialog when the provider requires a user OAuth client

## 技能安装、读取与发布

- **XC567 · 通过**　部分技能操作失败时能否阻止整体报成功？ [测试 L531](../../electron/skills/actions.test.ts#L531)　assertSkillOperationSucceeded rejects partial failures
- **XC568 · 通过**　技能根和文档是否按规范化路径判断？ [测试 L25](../../electron/skills/allowed-path.test.ts#L25)　allowed skill roots and documents resolve to canonical paths
- **XC569 · 通过**　本地移除计划是否包含各宿主和注册来源？ [测试 L8](../../electron/skills/delete-plan.test.ts#L8)　buildLocalMachineSkillDeletePlan includes agent hosts and registry sources
- **XC570 · 通过**　指向技能根之外的链接能否被拒绝替换？ [测试 L278](../../electron/skills/file-operations.test.ts#L278)　replaceDirectory rejects links that escape the external Skill root
- **XC571 · 通过**　发现嵌套技能时是否跳过依赖存储目录？ [测试 L14](../../electron/skills/file-watcher.test.ts#L14)　discovers nested skill directories without descending into dependency stores
- **XC572 · 通过**　技能清单是否只在有效期内复用？ [测试 L24](../../electron/skills/inventory-cache.test.ts#L24)　reuses a cached inventory until its TTL expires
- **XC573 · 通过**　分组清单能否保留实际宿主覆盖范围？ [测试 L62](../../electron/skills/inventory.test.ts#L62)　groupInstalledSkills groups installed skills with agent coverage and no built-in seeding
- **XC574 · 通过**　所选规划文档是否基于实际字节与元数据解析？ [测试 L66](../../electron/skills/planning-document.test.ts#L66)　resolves the selected runtime document with exact bytes and actual metadata
- **XC575 · 通过**　重复精确技能组编号是否被拒绝？ [测试 L115](../../electron/skills/planning-document.test.ts#L115)　rejects duplicated exact group IDs
- **XC576 · 通过**　技能文件异常传出前能否剔除私人路径？ [测试 L238](../../electron/skills/planning-document.test.ts#L238)　redacts injected filesystem errors
- **XC577 · 通过**　刷新规划技能清单时是否避免自动安装或写入清单？ [测试 L55](../../electron/skills/planning-resolver.test.ts#L55)　planning resolution refreshes actual inventory without writing manifest or installing skills
- **XC578 · 通过**　技能发布名称是否带账号作用域？ [测试 L12](../../electron/skills/publish-metadata.test.ts#L12)　createDefaultSkillPackageName creates a scoped package from account and skill names
- **XC579 · 通过**　重置时源目录与目标相同是否会被拒绝？ [测试 L5](../../electron/skills/reset.test.ts#L5)　assertSafeResetPaths rejects identical source and target
- **XC580 · 通过**　不再启用的托管技能镜像是否清除？ [测试 L11](../../electron/skills/runtime-mirrors.test.ts#L11)　reconcileExternalRuntimeSkillMirrors removes inactive managed mirrors
- **XC581 · 通过**　团队推荐和外部推荐冲突时能否采用团队设置？ [测试 L58](../../src/routes/Skills/team-skill-manage-helpers.test.ts#L58)　buildTeamSkillRecommendationItems merges sources and lets team recommendations win
- **XC582 · 通过**　成员搜索定位到精确匹配时能否避免自动选人？ [测试 L28](../../src/routes/Skills/use-team-member-search.test.ts#L28)　search navigation prefers an exact match without selecting it

## 桌面运行与发行准备

- **XC583 · 通过**　更新通道设置损坏后能否按未设置处理？ [测试 L24](../../electron/update/channel.test.ts#L24)　resolveUpdateChannel treats invalid persisted value as unset
- **XC584 · 通过**　稳定版用户主动选择测试通道后是否排除Alpha及其他自定义版本？ [测试 L17](../../electron/update/github-provider.test.ts#L17)　keeps a stable install that opts into beta on beta and never selects alpha or a custom prerelease
- **XC585 · 通过**　更新通道缺失是否报告失败且限制自动重试？ [测试 L68](../../electron/update/node.test.ts#L68)　reports a missing channel as failure and bounds automatic retries
- **XC586 · 通过**　缺少安装器时能否避免误报已是最新版？ [测试 L107](../../electron/update/node.test.ts#L107)　recovers from a missing installer without reporting that the app is current
- **XC587 · 通过**　测试版是否只使用星潮项目更新源并禁止降级？ [测试 L201](../../electron/update/node.test.ts#L201)　targets the Xingchao GitHub beta channel while still refusing downgrade
- **XC588 · 通过**　休眠恢复后是否按上次检查时间决定是否刷新？ [测试 L34](../../electron/update/policy.test.ts#L34)　checks after resume when the 30 minute freshness window expired
- **XC589 · 通过**　关闭窗口后应用需要常驻时是否仅隐藏？ [测试 L5](../../electron/window/window-close-behavior.test.ts#L5)　prevents close and hides the window while the app keeps running
- **XC590 · 通过**　聚焦前能否恢复最小化窗口？ [测试 L52](../../electron/window/window-close-behavior.test.ts#L52)　restores minimized windows before focusing
- **XC591 · 通过**　更新就绪时托盘菜单是否提供本地化重启入口？ [测试 L37](../../electron/window/windows-tray-lifecycle.test.ts#L37)　adds a localized restart action when an update is ready
- **XC592 · 通过**　生成的纯清单补给包能否由真实安装器重新打开？ [测试 L17](../../scripts/build-actuator-legion-pack.test.ts#L17)　creates a deterministic manifest-only archive that the real installer can reopen
- **XC593 · 通过**　Windows应用包是否保留Chromium归属说明？ [测试 L20](../../scripts/electron-builder-after-pack.test.ts#L20)　retains Chromium attribution in the Windows application payload
- **XC594 · 通过**　下载暂时性失败后是否只在限定次数内重试？ [测试 L5](../../scripts/network-download.test.ts#L5)　retries transient HTTP failures with a bounded attempt count
- **XC595 · 通过**　稳定版本号自动递增时是否忽略测试标签？ [测试 L55](../../scripts/release-version.test.ts#L55)　stable: auto-bump ignores beta tags entirely
- **XC596 · 通过**　渲染层的传递依赖是否保持主进程隔离？ [测试 L91](../../scripts/renderer-boundary.test.ts#L91)　renderer imports only explicit pure electron modules
- **XC597 · 通过**　归档清单可解析但内容被改写时能否查出不一致？ [测试 L31](../../scripts/verify-packaged-archive.test.ts#L31)　accepts an intact archive and rejects a modified entry even when the manifest still parses
- **XC598 · 通过**　测试版暂存区是否包含校验清单和准确的签名说明？ [测试 L71](../../scripts/windows-beta-stage.test.ts#L71)　stages exactly the beta update assets, unsigned status, notices, release notes, and checksums
- **XC599 · 通过**　未知签名状态能否避免误标为未签名？ [测试 L133](../../scripts/windows-beta-stage.test.ts#L133)　rejects an unknown application signature status instead of mislabeling it unsigned
- **XC600 · 通过**　候选包含稳定更新元数据时是否拒绝进入测试版发布？ [测试 L147](../../scripts/windows-beta-stage.test.ts#L147)　rejects a build that contains stable update metadata

## 试验报告与样件闭环

- **XC601 · 通过**　四类记录的可选 PDF 摘要和转义字符能否准确读取？ [测试 L78](../../electron/xingchao/seat-evidence.test.ts#L78)　parses each strict document type, including an optional PDF reference and escaped punctuation
- **XC602 · 通过**　嵌套或转义写法的同名 JSON 键能否被识别且不泄露原文？ [测试 L85](../../electron/xingchao/seat-evidence.test.ts#L85)　rejects duplicate keys at both levels, even when escaped, without exposing the submitted data
- **XC603 · 通过**　能否拒绝外填结论、缺项、无效日历日期和不规范摘要？ [测试 L96](../../electron/xingchao/seat-evidence.test.ts#L96)　does not accept a verdict, partial schema, invalid calendar dates, empty explanations or malformed digests
- **XC604 · 通过**　能否拒绝会被隐式转换或静默舍入的行程值？ [测试 L121](../../electron/xingchao/seat-evidence.test.ts#L121)　admits nonnegative decimal strings only, without coercion or silent rounding
- **XC605 · 通过**　行程精度超出浮点表示能力时能否仍准确处理含端点判据？ [测试 L145](../../electron/xingchao/seat-evidence.test.ts#L145)　applies inclusive per-piece bounds even where conversion to Number would erase a deviation
- **XC606 · 通过**　整批初测是否同时绑定任务、版本、配置、设备、数量和演练模式？ [测试 L157](../../electron/xingchao/seat-evidence.test.ts#L157)　binds the entire history to one plan version, run, mode, test setup and a complete set of unique pieces
- **XC607 · 通过**　重放备份时能否识别重复编号、重复内容和断号？ [测试 L174](../../electron/xingchao/seat-evidence.test.ts#L174)　rejects duplicate identities, repeated bytes, broken sequence and malformed historical records
- **XC608 · 通过**　能否拦截跳步关闭或重复使用同一张整改单？ [测试 L188](../../electron/xingchao/seat-evidence.test.ts#L188)　never moves an exception past its next gate or consumes an action twice
- **XC609 · 通过**　多件同时超差时能否各自推进且保留最初的读数？ [测试 L210](../../electron/xingchao/seat-evidence.test.ts#L210)　keeps multiple failures separate and preserves the original readings when all exceptions close
- **XC610 · 通过**　复验超差或复核退回后是否必须针对最近复验重新整改？ [测试 L228](../../electron/xingchao/seat-evidence.test.ts#L228)　requires a fresh action against the latest retest after either a failure or a review return
- **XC611 · 通过**　模板能否随样件状态推进且保留空白判定和原计划？ [测试 L170](../../electron/xingchao/mission-evidence.test.ts#L170)　derives blank templates from current sample state, never rewrites a plan, and replays the closure
- **XC612 · 通过**　错版、未来记录和未校验的附件能否在写盘前被拒绝？ [测试 L213](../../electron/xingchao/mission-evidence.test.ts#L213)　rejects mismatched provenance, duplicate IDs, future records and unauthenticated attachments without writing
- **XC613 · 通过**　并发和落盘失败时能否防止重复写入与错误通知？ [测试 L231](../../electron/xingchao/mission-evidence.test.ts#L231)　serializes concurrent admission and rolls back failed persistence before broadcasting
- **XC614 · 通过**　选择文件期间发生升版时能否阻止追加并继续导出旧记录？ [测试 L244](../../electron/xingchao/mission-evidence.test.ts#L244)　rechecks revisions after a file dialog, preserves historical export and blocks a parallel run of P1
- **XC615 · 通过**　恢复备份是否重查原文字节、顺序和计划资格？ [测试 L262](../../electron/xingchao/mission-evidence.test.ts#L262)　checks original bytes, import order and plan eligibility when restoring a backup
- **XC616 · 通过**　含字节顺序标记的文件能否保留原摘要并排除 PDF 路径和内容？ [测试 L283](../../electron/xingchao/mission-evidence.test.ts#L283)　checks PDF bytes and preserves UTF-8 BOM, admitting only JSON and digests into history
- **XC617 · 通过**　追溯文件在关闭异常后能否仍查到两次超差和每轮措施？ [测试 L49](../../electron/xingchao/seat-evidence-export.test.ts#L49)　keeps both out-of-range readings and their individual corrections after the exercise closes
- **XC618 · 通过**　历史快照能否区分待复核、退回与已关闭？ [测试 L93](../../electron/xingchao/seat-evidence-export.test.ts#L93)　distinguishes a pending recheck and a returned review from closure on an obsolete plan
- **XC619 · 通过**　外部报告引用能否按纯文本导出且保留 PDF 摘要？ [测试 L111](../../electron/xingchao/seat-evidence-export.test.ts#L111)　keeps original references inert and the PDF digest visible for declared non-demo records
- **XC620 · 通过**　文件确认框能否列出演练标记、读数并默认取消？ [测试 L108](../../electron/xingchao/mission-file-dialogs.test.ts#L108)　previews the test mode and readings and requires confirmation before returning report bytes
- **XC621 · 通过**　另存时能否保护原始报告、应用目录和文件格式？ [测试 L123](../../electron/xingchao/mission-file-dialogs.test.ts#L123)　never overwrites a test report, writes into the application profile or substitutes an export extension
- **XC622 · 通过**　界面是否绑定正确计划并防止重复点击触发多次导入？ [测试 L377](../../src/routes/Voyage/MissionHistory.test.tsx#L377)　binds the initial template and import to the plan run, serializes clicks and refreshes only after a write
- **XC623 · 通过**　旧计划能否查看精确读数、复验失败和复核历史并导出？ [测试 L416](../../src/routes/Voyage/MissionHistory.test.tsx#L416)　keeps a superseded plan exportable, shows the failed retest and preserves review history and raw precision
- **XC624 · 通过**　正式记录闭环后是否停止提供模板并保留制造批准边界？ [测试 L440](../../src/routes/Voyage/MissionHistory.test.tsx#L440)　shows a closed formal record without offering a new template or implying manufacturing approval
- **XC625 · 通过**　样件筛选是否同步收窄记录并只提供下一步所需模板？ [测试 L451](../../src/routes/Voyage/MissionHistory.test.tsx#L451)　offers only the appropriate per-sample next step and filters the record log with the sample table
- **XC626 · 通过**　翻页时能否找到首屏以外的未闭环样件？ [测试 L477](../../src/routes/Voyage/MissionHistory.test.tsx#L477)　keeps the sample table bounded, including unresolved samples beyond page one

## 专业舰队与工程变更

- **XC627 · 通过**　能否排除无关项目、退回计划和同版本重复尝试？ [测试 L115](../../src/domain/xingchao/actuator-impact.test.ts#L115)　ignores unrelated runs, unidentifiable receipts, returned DVP submissions and duplicate attempts at the same revision
- **XC628 · 通过**　时钟倒退时能否按登记顺序找到真正持有报告的任务？ [测试 L129](../../src/domain/xingchao/actuator-impact.test.ts#L129)　picks the evidence-owning attempt, orders by admission sequence and collapses obsolete versions independently
- **XC629 · 通过**　同版重新交接是否也会触发军团来源变更？ [测试 L167](../../src/domain/xingchao/actuator-impact.test.ts#L167)　retires the former source on a same-version reissue even without a change in requirement fields
- **XC630 · 通过**　新版被退回或待复核时能否阻止沿用旧计划？ [测试 L182](../../src/domain/xingchao/actuator-impact.test.ts#L182)　surfaces returned, review-required and uncommitted sources without reviving the previous plan
- **XC631 · 通过**　已中断与尚未完成的计划是否保留各自状态？ [测试 L202](../../src/domain/xingchao/actuator-impact.test.ts#L202)　distinguishes an interrupted historical plan and the latest unfinished plan from usable evidence
- **XC632 · 通过**　需求变化后能否分别标注旧版演练与新版正式记录？ [测试 L220](../../src/domain/xingchao/actuator-impact.test.ts#L220)　compares a changed requirement against its own latest DV and keeps the two report modes separate
- **XC633 · 通过**　同号新样件闭环后是否仍保留旧版复核退回和未结异常？ [测试 L257](../../src/domain/xingchao/actuator-impact.test.ts#L257)　retains the old unresolved deviation and rejected review even after a newer sample with the same ID closes
- **XC634 · 通过**　变更文件能否保留摘要且屏蔽输入中的链接、控制字符和伪造行？ [测试 L288](../../src/domain/xingchao/actuator-impact.test.ts#L288)　exports an inert trace snapshot without embedding links, extra rows, bidi controls or implied approval
- **XC635 · 通过**　需求交接和验证计划是否继续优先使用专用路线？ [测试 L34](../../src/domain/xingchao/actuator-routing.test.ts#L34)　keeps seat handoff and DVP&R routes ahead of specialist selection
- **XC636 · 通过**　否定语义、非工程任务、缺包和旧包能否避免错误指定岗位？ [测试 L44](../../src/domain/xingchao/actuator-routing.test.ts#L44)　does not specialize unrelated wording, negated phrases, an absent pack or an old pack
- **XC637 · 通过**　路由规则是否都能解析到当前军团成员？ [测试 L62](../../src/domain/xingchao/actuator-routing.test.ts#L62)　keeps the rule list explicit and all roles attached to a known legion member
- **XC638 · 通过**　候选电机和反求草稿能否交给传动岗位且不创建试验回执？ [测试 L10](../../src/domain/xingchao/actuator-sizing.test.ts#L10)　routes inverse and candidate worksheets to the transmission specialist without fabricating a managed receipt
- **XC639 · 通过**　两级效率与导程换算能否识别速比无交集？ [测试 L24](../../src/domain/xingchao/actuator-sizing.test.ts#L24)　converts lead and N m correctly through both lossy stages and detects a ratio conflict
- **XC640 · 通过**　未填候选电机时是否只显示反求结果？ [测试 L43](../../src/domain/xingchao/actuator-sizing.test.ts#L43)　permits inverse sizing before selecting a motor and withholds all candidate claims
- **XC641 · 通过**　功率在不同减速比和效率组合下能否交叉复算？ [测试 L78](../../src/domain/xingchao/actuator-sizing.test.ts#L78)　conserves mechanical power over a range of reductions and drive efficiencies
- **XC642 · 通过**　推力过剩和速度不足能否分开显示并保留微小偏差的方向？ [测试 L92](../../src/domain/xingchao/actuator-sizing.test.ts#L92)　reports excess force separately from a speed deficit and preserves tiny signed differences
- **XC643 · 通过**　错单位、无效效率和不成对工作点能否清除旧计算？ [测试 L102](../../src/domain/xingchao/actuator-sizing.test.ts#L102)　rejects invalid values, mixed units and incomplete operating points without emitting stale results
- **XC644 · 通过**　完成登记后能否生成绑定 DV 的可编辑计划？ [测试 L59](../../src/domain/xingchao/actuator-desk.test.ts#L59)　projects a completed requirement without evidence to a plan action and creates a bounded plan draft
- **XC645 · 通过**　全局检索能否同时覆盖需求、样件与异常单号？ [测试 L67](../../src/domain/xingchao/actuator-desk.test.ts#L67)　searches across the project, sample and evidence identifiers without changing the ledger
- **XC646 · 通过**　已有任务时能否避免覆盖原稿或自动派工？ [测试 L33](../../src/routes/Voyage/ActuatorSizing.test.tsx#L33)　opens as an empty disclosure and never writes or overwrites a prior mission without explicit action
- **XC647 · 通过**　错误提示能否指向对应输入并保留修改过的演练标记？ [测试 L44](../../src/routes/Voyage/ActuatorSizing.test.tsx#L44)　removes invalid results, wires error feedback and keeps example provenance after edits
- **XC648 · 通过**　便笺是否在换版时续接并拒绝并发覆盖且与模型隔离？ [测试 L93](../../electron/xingchao/mission-evidence.test.ts#L93)　keeps a note local through re-evaluation and detects out-of-date or conflicting edits
- **XC649 · 通过**　六岗交接与变更快照能否从首次复验失败定位原始异常？ [测试 L131](../../electron/xingchao/mission-evidence.test.ts#L131)　builds a six-role handover and a host-generated impact snapshot from a failed historical retest
- **XC650 · 通过**　离线随附军团能否独立安装并在系统确认后才激活？ [测试 L248](../../electron/xingchao/node.test.ts#L248)　adds the bundled six-person roster offline and leaves its selection under native confirmation
- **XC651 · 通过**　补给仓是否按安装状态显示唯一合适的下一步入口？ [测试 L103](../../src/routes/Supply/index.test.tsx#L103)　offers local installation only when necessary and requires a separate selection step
- **XC652 · 通过**　初算任务确认派工前若发生改稿是否拦截过时图？ [测试 L161](../../src/routes/Voyage/index.test.tsx#L161)　passes local screw sizing to the transmission role after explicit confirmation and refuses an edited draft
- **XC653 · 通过**　跨项目切换能否保留未保存便笺并定位分页外试验报告？ [测试 L313](../../src/routes/Voyage/MissionHistory.test.tsx#L313)　keeps unsaved project notes across project switches and locates the matching report beyond page one

## 六岗并行与统一验收

- **XC654 · 通过**　慢岗位未交稿时空闲并发槽能否领取其他工作且全员交付后才互审？ [测试 L71](../../electron/xingchao/team-service.test.ts#L71)　persists exclusive claims, fills freed slots before a slow expert finishes and waits for six independent reviews
- **XC655 · 通过**　两种退回能否只让原岗整改并重做对应互审？ [测试 L105](../../electron/xingchao/team-service.test.ts#L105)　sends peer and chief corrections only to original owners, then repeats the corresponding checks
- **XC656 · 通过**　有未决项时能否拦截模型误批并在稿次用尽后阻止终审？ [测试 L136](../../electron/xingchao/team-service.test.ts#L136)　blocks approval of unresolved submissions, bounds revision count and never fakes a final acceptance
- **XC657 · 通过**　暂停再继续时能否保留已交成果且忽略旧请求的迟到回复？ [测试 L155](../../electron/xingchao/team-service.test.ts#L155)　retries only unfinished claims after explicit resume and rejects late replies from cancelled instances
- **XC658 · 通过**　重启能否仅恢复暂停状态并拦截模型或编队变更？ [测试 L182](../../electron/xingchao/team-service.test.ts#L182)　recovers interrupted records as paused without automatic model calls and rejects model or fleet changes
- **XC659 · 通过**　取消确认、凭证不可用或领取写盘失败时能否避免启动模型？ [测试 L217](../../electron/xingchao/team-service.test.ts#L217)　does not make a request when the native prompt is cancelled, credentials fail, or a claim cannot be persisted
- **XC660 · 通过**　回放能否拒绝自审、伪造验收、调换岗位及缺失依据？ [测试 L236](../../electron/xingchao/team-service.test.ts#L236)　prevents self-review, premature or forged acceptance, changed role assignments and missing evidence on replay
- **XC661 · 通过**　项目评审能否隔离便笺并拦截已升版来源的终审？ [测试 L271](../../electron/xingchao/team-service.test.ts#L271)　binds project scope, ignores private notes, and refuses a superseded source before final acceptance
- **XC662 · 通过**　只改交付文本并重算本稿摘要后原复核能否识别失配？ [测试 L301](../../electron/xingchao/team-service.test.ts#L301)　refuses altered deliverables even with a recomputed local result digest under unchanged peer approvals
- **XC663 · 通过**　领取落盘期间项目升版能否避免发送旧目标？ [测试 L312](../../electron/xingchao/team-service.test.ts#L312)　blocks a project changed while claims are being persisted before any outbound call
- **XC664 · 通过**　首次写盘期间应用关闭能否阻止后续调用？ [测试 L335](../../electron/xingchao/team-service.test.ts#L335)　cancels a launch disposed during the very first write without leaving a background model invocation
- **XC665 · 通过**　终审返回后再变更项目时能否在任务队列里重新核对来源？ [测试 L347](../../electron/xingchao/team-service.test.ts#L347)　checks the source again under the mission queue after the final model lookup
- **XC666 · 通过**　协作服务能否向界面推送进度并只允许受控操作？ [测试 L374](../../electron/xingchao/team-service.test.ts#L374)　allows a successful last decision on claim 39 but never schedules claim 40 after a final return
- **XC667 · 通过**　第 39 次请求能否通过或停止且不发生第 40 次请求？ [测试 L396](../../electron/xingchao/team-service.test.ts#L396)　rejects an unselected roster, nonlocal cleartext and a changed endpoint during confirmation
- **XC668 · 通过**　未选用军团、外部明文地址或确认中改址能否被拒绝？ [测试 L414](../../electron/xingchao/team-service.test.ts#L414)　exposes only host-controlled operations and emits progress across the IPC facade
- **XC669 · 通过**　模型输出是否绑定领取编号、输出类型、指定复核人与依据？ [测试 L110](../../electron/xingchao/team-model.test.ts#L110)　checks the exact task, output kind, assigned reviewer and evidence shape before accepting a response
- **XC670 · 通过**　重复字段、重复转义键、畸形超长回复和额外前缀能否被拒收？ [测试 L129](../../electron/xingchao/team-model.test.ts#L129)　rejects duplicate, escaped and nested members as well as malformed, oversized or prefixed JSON
- **XC671 · 通过**　终审退回时是否明确不重复的岗位且通过时退回列表必须为空？ [测试 L154](../../electron/xingchao/team-model.test.ts#L154)　requires explicit and unique rework recipients for a return and no recipients for acceptance
- **XC672 · 通过**　多个本机请求能否真实重叠且相互隔离草稿和凭证？ [测试 L175](../../electron/xingchao/team-model.test.ts#L175)　runs overlapping requests with separate role contexts and never sends credentials in the body, tools or unrelated drafts
- **XC673 · 通过**　复核人是否只看到对应稿，原岗是否能收到准确意见？ [测试 L211](../../electron/xingchao/team-model.test.ts#L211)　sends only the matching submission to a peer and keeps the assigned reviewer's return for the next version
- **XC674 · 通过**　总助理是否只接收六份已复核的最新稿并精准退回给指定原岗？ [测试 L235](../../electron/xingchao/team-model.test.ts#L235)　includes six current approved versions for the chief and targets only the original recipient on corrective work
- **XC675 · 通过**　模型重定向、异常响应、工具请求和超长响应流能否安全中止？ [测试 L278](../../electron/xingchao/team-model.test.ts#L278)　does not follow redirects or expose provider errors, malformed envelopes, tool requests or overlong chunks
- **XC676 · 通过**　模型复述已编码的凭证时能否阻止记录且允许空工具列表？ [测试 L311](../../electron/xingchao/team-model.test.ts#L311)　rejects a reflected credential even when encoded and accepts an empty tool list
- **XC677 · 通过**　停止命令能否中断未结束的网络读取并与超时区别记录？ [测试 L332](../../electron/xingchao/team-model.test.ts#L332)　cancels in-flight HTTP reads and distinguishes deadlines from user cancellation
- **XC678 · 通过**　导出能否列出六岗最新稿、复核人与统一验收边界？ [测试 L71](../../electron/xingchao/team-export.test.ts#L71)　exports all six latest roles, original assignments, review records and the final acceptance boundary
- **XC679 · 通过**　能否从整改稿追到原稿、未决事项及复核退回记录？ [测试 L115](../../electron/xingchao/team-export.test.ts#L115)　keeps rejected work and unresolved items, linking the correction to the old draft and peer decision
- **XC680 · 通过**　终审退回后是否保持该岗位待整改直到新版本交付？ [测试 L136](../../electron/xingchao/team-export.test.ts#L136)　shows a targeted chief return until that original owner submits another version
- **XC681 · 通过**　能否区分未交稿、失败、暂停、过期与验收通过？ [测试 L179](../../electron/xingchao/team-export.test.ts#L179)　keeps incomplete, paused, failed and superseded attempts distinct from accepted work
- **XC682 · 通过**　导出的不可信内容能否保持纯文本且不增加标题、表格或外链？ [测试 L194](../../electron/xingchao/team-export.test.ts#L194)　escapes untrusted metadata, model output, bidi marks and links without adding new headings or table cells
- **XC683 · 通过**　能否拒绝空白或专用任务并避免双击派单？ [测试 L128](../../src/routes/Voyage/ActuatorTeam.test.tsx#L128)　requires a current ordinary goal, explicit launch and an installed team, without exposing a path or accepting double clicks
- **XC684 · 通过**　进度面板能否同时显示交付、复核和终审并排除旧版通过状态？ [测试 L168](../../src/routes/Voyage/ActuatorTeam.test.tsx#L168)　tracks individual claims, peer returns, new versions and an independent final decision without treating old approvals as current
- **XC685 · 通过**　历史操作能否精确定位当前选中任务并识别过期和暂停记录？ [测试 L211](../../src/routes/Voyage/ActuatorTeam.test.tsx#L211)　targets the selected history ID and checks stale, interrupted, blocked and re-focused project runs
- **XC686 · 通过**　异步刷新乱序或读盘失败时能否保留停止入口？ [测试 L249](../../src/routes/Voyage/ActuatorTeam.test.tsx#L249)　ignores delayed reloads and keeps stop available if the latest refresh fails
- **XC687 · 通过**　发起协作前能否显示服务、目标和剩余预算并默认取消？ [测试 L31](../../electron/xingchao/mission-file-dialogs.test.ts#L31)　presents the selected model, full goal and remaining request budget with cancellation as the default

## 原生装配与工程文件验收

- **XC688 · 通过**　能否从原始工作点重算并按实际零件和配置归组，再逐个核对 ZIP 文件？ [测试 L129](../../electron/xingchao/engineering-service.test.ts#L129)　recalculates the drive, groups actual instances by file and configuration, and verifies all ZIP entries
- **XC689 · 通过**　能否在连接 CAD 前拒绝界面传路径、异常输入与空工作点并响应取消？ [测试 L260](../../electron/xingchao/engineering-service.test.ts#L260)　rejects renderer paths, bad numeric inputs, empty motor data and cancelled selections before CAD
- **XC690 · 通过**　推力不足或存在实体干涉时能否保留检查回执并在模型调用前拦截验收？ [测试 L273](../../electron/xingchao/engineering-service.test.ts#L273)　keeps low force and overlapping solids as negative evidence and blocks paid review before confirmation
- **XC691 · 通过**　源文件缺失、实例重复或干涉引用不明时能否避免发布半份结果？ [测试 L289](../../electron/xingchao/engineering-service.test.ts#L289)　fails closed on missing, duplicated, unmatched and unsupported CAD data without a partial published packet
- **XC692 · 通过**　能否阻止修改工程包、替换交付文件和伪造验收来源？ [测试 L306](../../electron/xingchao/engineering-service.test.ts#L306)　rejects edited engineering packets, swapped raw files and forged ordinary team requests
- **XC693 · 通过**　确认后、模型调用前能否发现打开的装配已经切换配置？ [测试 L320](../../electron/xingchao/engineering-service.test.ts#L320)　checks the current SOLIDWORKS configuration again after consent and before any request
- **XC694 · 通过**　六份工作稿、互审与终审能否绑定同一工程包并从目标剔除零件名？ [测试 L330](../../electron/xingchao/engineering-service.test.ts#L330)　binds six authors, peers and the lead to one packet while excluding private names from the goal
- **XC695 · 通过**　终审模型返回通过但零件文件已修改时能否拒收入账？ [测试 L387](../../electron/xingchao/engineering-service.test.ts#L387)　does not accept a changed part even if the final model returned an approval
- **XC696 · 通过**　终审回复后解析模型设置期间切换 CAD 配置能否阻止验收？ [测试 L405](../../electron/xingchao/engineering-service.test.ts#L405)　rechecks the running CAD configuration after the lead replies and the model is resolved
- **XC697 · 通过**　损坏的一份工程快照是否会阻塞其他完好项目和新建检查？ [测试 L420](../../electron/xingchao/engineering-service.test.ts#L420)　isolates corrupted snapshots without preventing further checks or verified exports
- **XC698 · 通过**　同样数据以不同字段顺序写入后能否得到一致的文件与摘要？ [测试 L432](../../electron/xingchao/engineering-service.test.ts#L432)　normalizes input object key order before hashing both the model snapshot and BOM
- **XC699 · 通过**　能否按选择路径保留重复零件的不同实例以及小体积正干涉？ [测试 L19](../../electron/xingchao/solidworks-bridge.test.ts#L19)　keeps repeated component instances and the full precision of positive overlap volumes from the selected path
- **XC700 · 通过**　路径不一致、配置不合法或存在歧义时能否拒绝结果并保护文件名？ [测试 L23](../../electron/xingchao/solidworks-bridge.test.ts#L23)　rejects incomplete, out-of-scope or ambiguous selections without leaking the file name
- **XC701 · 通过**　无法对应实例、零体积或无效干涉项能否避免误报为无干涉？ [测试 L45](../../electron/xingchao/solidworks-bridge.test.ts#L45)　does not treat a malformed, unmatched, or zero-volume clash as a clean inspection
- **XC702 · 通过**　不支持的平台、相对路径及网络位置能否在启动探针前被拦截？ [测试 L57](../../electron/xingchao/solidworks-bridge.test.ts#L57)　does not start a native probe for unsupported platforms or non-local, relative and non-assembly targets
- **XC703 · 通过**　采集工作点是否只提交一次且不会自动发送工程资料？ [测试 L116](../../src/routes/Voyage/EngineeringChecks.test.tsx#L116)　sends the explicit local work point once, without a file path or automatic team request
- **XC704 · 通过**　用户修改输入后可否继续按所选历史回执导出和验收？ [测试 L138](../../src/routes/Voyage/EngineeringChecks.test.tsx#L138)　keeps an older receipt independent of live inputs and targets only its ID for export and team review
- **XC705 · 通过**　缺文件、过期、碰撞和性能不足是否都能在界面上阻止验收？ [测试 L176](../../src/routes/Voyage/EngineeringChecks.test.tsx#L176)　prevents sending stale, incomplete, colliding or underpowered snapshots even when the issue list is empty
- **XC706 · 通过**　工程验收界面能否区分恰等于目标与显示精度以下的真实速度不足？ [测试 L201](../../src/routes/Voyage/EngineeringChecks.test.tsx#L201)　accepts exact decimal speed equality and blocks a true deficit smaller than display precision
- **XC707 · 通过**　读取历史跳过损坏回执后是否仍可看到提示并继续新建检查？ [测试 L214](../../src/routes/Voyage/EngineeringChecks.test.tsx#L214)　warns when corrupt history was skipped but keeps new collection and healthy evidence available
- **XC708 · 通过**　乱序响应与读取失败能否保留已显示的工程结果且不泄露错误详情？ [测试 L228](../../src/routes/Voyage/EngineeringChecks.test.tsx#L228)　discards out-of-order reads and retains the previous evidence without forwarding raw errors
- **XC709 · 通过**　协作界面能否显示工程检查编号、演练状态和摘要且不露出零件名？ [测试 L244](../../src/routes/Voyage/EngineeringChecks.test.tsx#L244)　shows engineering ID, mode and digest on the team without leaking part filenames
- **XC710 · 通过**　工程 ZIP 另存是否避开程序数据目录且保护已有文件？ [测试 L48](../../electron/xingchao/mission-file-dialogs.test.ts#L48)　exports a fresh engineering ZIP only outside application storage and preserves prior bytes
- **XC711 · 通过**　读取装配前是否需要原生文件选择与默认取消的本地确认？ [测试 L64](../../electron/xingchao/mission-file-dialogs.test.ts#L64)　requires a native selection and a separate default-cancel confirmation before inspecting SOLIDWORKS
- **XC712 · 通过**　十进制速度恰好等于目标时能否避免误判并继续识别微小真实偏差？ [测试 L51](../../src/domain/xingchao/actuator-sizing.test.ts#L51)　keeps a decimal speed exactly on target at direct drive and through a reduction without masking real shortfalls

## 长期记忆任务生命周期

- **XC713 · 通过**　任务创建时能否绑定五层记忆并拒绝过期版本或错误层级？ [测试 L83](../../electron/xingchao/task-center-service.test.ts#L83)　binds all five memory layers and rejects stale references
- **XC714 · 通过**　任务能否支持并行执行、逐项复核、退回整改和统一验收并保留审计事件？ [测试 L93](../../electron/xingchao/task-center-service.test.ts#L93)　supports parallel execution, review return, rework, and unified acceptance
- **XC715 · 通过**　并发操作能否串行化并阻止跳过必要状态？ [测试 L137](../../electron/xingchao/task-center-service.test.ts#L137)　serializes concurrent mutations and prevents skipped transitions

## 六岗真实 TeamRun 交接

- **XC716 · 通过**　任务中心能否绑定真实 TeamRun 并投影六名专家的领取和执行进度？ [测试 L108](../../electron/xingchao/team-task-bridge.test.ts#L108)　binds a task to the real TeamRun and projects six specialist progress
- **XC717 · 通过**　能否如实映射互审退回、整改版本和澜汐统一验收结论？ [测试 L125](../../electron/xingchao/team-task-bridge.test.ts#L125)　maps peer review returns and chief acceptance without inventing a task state
- **XC718 · 通过**　能否强制完整六岗并把停止和继续委托给已绑定的真实 TeamRun？ [测试 L195](../../electron/xingchao/team-task-bridge.test.ts#L195)　requires exactly the six specialists and delegates stop/resume to the bound TeamRun

## 六岗结果回写与证据链

- **XC719 · 通过**　TeamRun 逐项结果能否写回任务中心并在重复同步时保持版本和证据链不变？ [测试 L148](../../electron/xingchao/task-center-service.test.ts#L148)　persists TeamRun evidence idempotently without replacing earlier records

## DVP&R 版本回放与复验闭环

- **XC720 · 通过**　TeamTask 证据能否绑定 DVP&R 版本、生成差异、回放历史并关联复验记录？ [测试 L42](../../electron/xingchao/team-evidence-dvp.test.ts#L42)　binds versioned TeamTask evidence, diffs snapshots, and replays retest links

## DVP&R 工程评审包导出

- **XC721 · 通过**　工程 ZIP 能否包含同一 TeamRun 的 DVP&R 证据快照和复验摘要？ [测试 L359](../../electron/xingchao/engineering-service.test.ts#L359)　writes the DVP&R TeamRun review package into the engineering ZIP

## DVP&R 最终验收门禁

- **XC722 · 通过**　复验失败、缺项或计划过期时能否阻断 TeamRun 最终验收？ [测试 L185](../../electron/xingchao/task-center-service.test.ts#L185)　blocks TeamRun acceptance until DVP&R retest evidence passes

## 桌面项目端到端工程实跑

- **XC723 · 通过**　能否从任务创建、六岗协作、DVP&R 绑定和复验门禁走到工程 ZIP 导出？ [测试 L92](../../electron/xingchao/task-center-engineering-e2e.test.ts#L92)　runs the desktop task-to-DVP-R-to-engineering-ZIP loop and blocks incomplete retests

## P0 统一任务事件时间线与资源

- **XC724 · 通过**　任务事件能否按全局序列回放并保留 TeamRun 资源摘要和版本摘要？ [测试 L18](../../electron/xingchao/task-observability.test.ts#L18)　persists an ordered replayable event timeline and resource snapshots

## P0 暂停接管恢复

- **XC725 · 通过**　任务能否记录暂停、人工接管、恢复和停止，并给出可恢复动作？ [测试 L40](../../electron/xingchao/task-observability.test.ts#L40)　exposes pause, takeover, resume and stop with recovery metadata

## P0 脱敏边界

- **XC726 · 通过**　任务资源和事件账本能否拒绝本机路径及凭证类内容？ [测试 L48](../../electron/xingchao/task-observability.test.ts#L48)　rejects paths and credential-like strings

## P1 浏览器和桌面任务空间

- **XC727 · 通过**　能否为汽车执行器任务建立脱敏的浏览器、桌面和文件执行范围？ [测试 L43](../../electron/xingchao/task-execution.test.ts#L43)　creates a redacted task space and records browser observation

## P1 逐步审批

- **XC728 · 通过**　高风险步骤能否进入待审批状态，并在用户决定前阻止继续执行？ [测试 L50](../../electron/xingchao/task-execution.test.ts#L50)　requires step approval and blocks resume until a decision

## P1 人工接管与闲置释放

- **XC729 · 通过**　任务能否支持人工接管、恢复和闲置自动释放？ [测试 L64](../../electron/xingchao/task-execution.test.ts#L64)　supports takeover and releases an idle space

## P1 执行边界脱敏

- **XC730 · 通过**　执行范围和事件能否拒绝路径、凭证类内容并校验范围编号？ [测试 L73](../../electron/xingchao/task-execution.test.ts#L73)　rejects sensitive scope and event content

## P2 记忆引用解释

- **XC731 · 通过**　任务能否解释五层记忆引用的原因、影响和允许范围且不泄露来源内容？ [测试 L48](../../electron/xingchao/task-continuity.test.ts#L48)　explains task memory references without exposing private source data

## P2 项目节奏与主动提醒

- **XC732 · 通过**　项目节奏能否生成可执行待办提醒并保留未决项？ [测试 L54](../../electron/xingchao/task-continuity.test.ts#L54)　creates actionable project reminders and a relationship review

## P2 浏览器任务绑定

- **XC733 · 通过**　浏览器会话能否绑定到任务执行空间并保留绑定证据？ [测试 L62](../../electron/xingchao/task-continuity.test.ts#L62)　binds a browser session to a task execution space

## P2 连续性回顾界面

- **XC734 · 通过**　任务中心能否展示记忆解释、项目节奏、主动提醒和关系回顾？ [测试 L59](../../src/routes/Tasks/task-lifecycle-model.test.ts#L59)　taskObservation exposes P2 memory explanations, project rhythm, reminders and relationship review

## G1 Provider/Model/Agent 合同

- **XC735 · 通过**　能否持久化 Provider、Model 和 Agent Profile 并绑定模型能力？ [测试 L86](../../electron/xingchao/model-access.test.ts#L86)　persists provider, model and agent contracts

## G1 统一策略引擎

- **XC736 · 通过**　策略能否按 action/resource 匹配并保留最后匹配规则？ [测试 L93](../../electron/xingchao/model-access.test.ts#L93)　evaluates last matching policy by action and resource

## G1 模型请求账本

- **XC737 · 通过**　模型请求能否记录状态并拒绝敏感路径和凭证类内容？ [测试 L107](../../electron/xingchao/model-access.test.ts#L107)　records a request ledger and keeps sensitive values out

## G1 任务中心模型接入投影

- **XC738 · 通过**　任务中心能否显示 Provider、Model、Agent、能力和请求策略摘要？ [测试 L102](../../src/routes/Tasks/task-lifecycle-model.test.ts#L102)　taskObservation exposes model access providers, capabilities, agents and request policy

## G1 路由故障额度成本账本

- **XC739 · 通过**　路由能否绕过认证、额度和供应商故障，并记录健康与成本使用？ [测试 L172](../../electron/xingchao/model-access.test.ts#L172)　routes around auth, quota and provider failures and records health and usage

## G1 真实 token usage 提取

- **XC740 · 通过**　OpenCode、Claude、ACP 和外部 Agent 能否只把供应商报告的 input/output token 写入统一账本？ [测试 L56](../../electron/agent/model-usage-ledger.test.ts#L56)　writes measured external usage and keeps the request token fields

## G1 OpenCode usage 解析

- **XC741 · 通过**　OpenCode message.updated 的 token 信息能否转为 usageUpdated 并保留真实计数？ [测试 L71](../../electron/agent/event-translator.test.ts#L71)　message.updated forwards OpenCode provider token usage

## G1 ACP 上下文占用边界

- **XC742 · 通过**　ACP 只报告上下文占用时能否保持 unavailable，不把占用量伪装成计费 token？ [测试 L102](../../electron/agent/model-usage-ledger.test.ts#L102)　does not turn ACP context occupancy into billable token counts

## G1 价格版本与整数结算

- **XC743 · 通过**　能否按生效中的供应商价格版本用整数微单位计算 input/output/total 成本并幂等回放？ [测试 L217](../../electron/xingchao/model-access.test.ts#L217)　selects the effective price version and settles integer token costs

## G1 额度预算阻断

- **XC744 · 通过**　结算是否按供应商预算检查、累计已用额度并在超额后阻断？ [测试 L291](../../electron/xingchao/model-access.test.ts#L291)　checks and consumes provider budgets atomically

## G1 任务中心成本投影

- **XC745 · 通过**　任务中心能否展示 token 质量、价格版本、预算和结算状态且不泄露敏感信息？ [测试 L134](../../src/routes/Tasks/task-lifecycle-model.test.ts#L134)　taskObservation exposes route fallback, quota health and cost summaries

## G1 billing source 快照规范化

- **XC746 · 通过**　供应商 billing endpoint 能否规范化价格、额度和对账快照并阻止凭证进入结果？ [测试 L25](../../electron/xingchao/billing-source.test.ts#L25)　normalizes provider snapshots without returning the credential

## G1 billing source 错误边界

- **XC747 · 通过**　认证缺失和无效响应能否保留 unavailable 错误而不伪造同步成功？ [测试 L74](../../electron/xingchao/billing-source.test.ts#L74)　keeps authentication and malformed responses unavailable

## G1 定时刷新

- **XC748 · 通过**　启用且到期的 billing source 能否定时刷新，同时跳过禁用和未到期来源？ [测试 L94](../../electron/xingchao/billing-source.test.ts#L94)　refreshes due sources once and skips disabled or in-flight sources

## G1 版本化同步与预警

- **XC749 · 通过**　价格/额度快照能否物化为版本化账本、预算预警并对重复同步幂等？ [测试 L417](../../electron/xingchao/model-access.test.ts#L417)　refreshes versioned billing snapshots into pricing, quota and warning records idempotently

## G1 同步失败留痕

- **XC750 · 通过**　供应商错误、空响应和认证阻断能否保留同步失败原因且不生成伪造账单？ [测试 L480](../../electron/xingchao/model-access.test.ts#L480)　preserves sync errors and never fabricates a billing response

## G1 billing 对账

- **XC751 · 通过**　账单对账记录能否按来源绑定、保留差异并幂等回放？ [测试 L582](../../electron/xingchao/model-access.test.ts#L582)　keeps billing reconciliation records idempotent and source-bound

## G1 OOMOL Insight 真实回放

- **XC752 · 通过**　已配置的 OOMOL Insight billing endpoint 能否回放余额和 billing totals，并保留逐模型价格缺失？ [测试 L116](../../electron/xingchao/billing-source.test.ts#L116)　replays balance and billing totals and blocks missing per-model pricing

## G1 OOMOL 会话缺失阻断

- **XC753 · 通过**　缺少 OOMOL runtime session 时能否阻断真实 billing replay？ [测试 L137](../../electron/xingchao/billing-source.test.ts#L137)　blocks the OOMOL replay when the configured session is missing

## G1 多供应商与本地模型回放

- **XC754 · 通过**　同一任务能否在两个远程供应商和一个本地模型间故障转移，并保留 usage、健康和结算证据？ [测试 L71](../../electron/xingchao/model-route-replay.test.ts#L71)　falls back across two remote providers and a local model with settled evidence

## G1 真实 TeamRun 路由执行

- **XC755 · 通过**　真实 TeamRun executor 能否执行路由候选并回写 route、health、usage、settlement 事件？ [测试 L134](../../electron/xingchao/model-route-replay.test.ts#L134)　executes through the injected TeamRun service and projects attempt, health and settlement events

## G1 TeamRun 预算门禁

- **XC756 · 通过**　预算耗尽时能否在 TeamRun executor 前阻断并保留 budget-exceeded 路由记录？ [测试 L174](../../electron/xingchao/model-route-replay.test.ts#L174)　blocks TeamRun route replay before execution when the estimated budget is exhausted

## G1 TeamRun 故障接管

- **XC757 · 通过**　真实 TeamRun executor 失败后能否记录供应商健康状态并提供恢复候选？ [测试 L211](../../electron/xingchao/model-route-replay.test.ts#L211)　projects provider health after a real TeamRun executor failure

## G1 工程评审包路由证据

- **XC758 · 通过**　工程 ZIP 能否包含同一 TeamRun 版本的路由、额度和人工接管证据？ [测试 L378](../../electron/xingchao/engineering-service.test.ts#L378)　adds model routing and takeover evidence to the engineering ZIP

## G1 RoutingGroup 版本化候选

- **XC759 · 通过**　模型路由组能否保存有序候选、能力门槛、超时、重试和 fallback 策略？ [测试 L94](../../electron/xingchao/model-access.test.ts#L94)　resolves a versioned routing group with capability-aware fallback and adapter provenance

## G1 AgentAdapter 来源

- **XC760 · 通过**　OpenCode、ACP、外部 Agent、Chat 和本地运行时能否登记适配器并绑定路由组？ [测试 L94](../../electron/xingchao/model-access.test.ts#L94)　resolves a versioned routing group with capability-aware fallback and adapter provenance

## G1 路由能力门槛

- **XC761 · 通过**　模型上下文、工具调用和结构化输出不足时能否在发送前阻断并继续候选回退？ [测试 L94](../../electron/xingchao/model-access.test.ts#L94)　resolves a versioned routing group with capability-aware fallback and adapter provenance

## G1 旧账本迁移

- **XC762 · 通过**　旧版 ModelAccess 账本缺少路由组和适配器数组时能否安全补齐？ [测试 L212](../../electron/xingchao/model-access.test.ts#L212)　hydrates pricing, budget and settlement arrays for a beta.36 state
