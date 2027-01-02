# Beta.43 真实模型路由验收记录

核验日期为 2027-01-02。此次只使用本机已有的 Electron safeStorage 登录态和隔离 TeamRun 账本。没有把凭证、绝对路径、原始 CAD 或模型响应写入仓库。

## 结果摘要

| 门项 | 结果 | 证据 |
| --- | --- | --- |
| safeStorage 登录态解密 | 通过 | DeepSeek 和本地模型配置均能从受控配置读出，密钥仍只在主进程内存中 |
| 本地模型候选 | 阻断 | `127.0.0.1:58396/v1` 无监听，路由记录为 `provider_unavailable` |
| DeepSeek 候选 | 阻断 | 真实 `chat/completions` 请求被记录为 `authentication_failed` |
| 路由切换 | 部分通过 | 先尝试本地候选，再尝试 DeepSeek，两个候选各保留独立 requestId |
| 预算门禁 | 通过 | `live-budget-block` 为 1/1 exhausted，执行器未被调用，结果为 `budget-exhausted` |
| 人工接管 | 通过 | `awaiting-user → running` 控制事件已写入账本 |
| 工程评审包 | 通过 | 桌面端工程 smoke 为 `accepted`，6 名专家、13 条证据、2 次阻断转换，ZIP 包含 `06-dvp-team-evidence.md` |
| 整体发布门 | 未通过 | 没有成功的真实模型请求，不能宣称真实 TeamRun 已完成 |

## 真实 TeamRun 回放

任务为 `live-teamrun-deepseek`，TeamRun 为 `teamrun-live-deepseek`。候选顺序固定为本地模型、DeepSeek。

1. 本地候选已进入真实执行器，连接失败被归类为 `provider_unavailable`。
2. 路由自动转到 DeepSeek，真实请求进入服务商端点，返回认证失败，未产生 usage 或 settlement。
3. 第二条预算验收在执行器之前被拦截，证明额度不足不会发送模型请求。
4. 人工接管先写入 `awaiting-user`，恢复后写入 `running`。控制事件与路由事件使用同一任务账本，可回放。

本次产生 2 条请求记录、0 条 usage、0 条 settlement。脱敏模型路由证据保存在本机隔离账本中的 `07-model-routing-budget-live.md`，未作为公开资产上传。

## 工程评审包验收

`node --experimental-strip-types scripts/task-center-engineering-e2e-smoke.ts` 已通过。工程包验收保留六岗 TeamRun 绑定、DVP&R 复验失败阻断、复验通过后的最终接受和 ZIP 内 DVP&R 证据。该 smoke 使用本机隔离工程 fixture，证明工程评审包闭环，不把它扩大解释为真实客户项目签核或制造放行。

## 阻断与恢复条件

当前阻断只有两项。需要在星潮航局模型设置中替换可用的 DeepSeek API Key，并启动或修复配置的本地模型服务，使 `127.0.0.1:58396/v1` 可连接。恢复后应重跑同一 TeamRun 回放，要求至少有一条真实模型请求完成并形成 usage、pricing 和 settlement，再进入 Beta.43 发布门。

在阻断解除前，本次只提交路由故障分类修复和验收记录，不创建新的版本标签或 GitHub Release。

## 用户报告恢复后的再次核验

用户报告已恢复登录态和本地服务后，使用当前 `wanta` profile 再次启动隔离 TeamRun，并从隔离配置补入本地候选。结果仍为同一组阻断。一个重复模型密文在当前 profile 中无法解密，选中的 DeepSeek 配置仍可读出但真实请求继续返回 `authentication_failed`，配置的本地端口仍拒绝连接。路由顺序、预算阻断和人工接管事件再次写入账本，仍没有 usage 或 settlement，因此没有创建 beta.43 发布物。

16:55 的主机复核没有发现 Ollama、llama.cpp、LM Studio、vLLM 或其他本地模型进程。11434 和 8080 由 Windows `iphlpsvc` 占用，不能作为模型服务使用。16:57 的再次 TeamRun 回放仍得到 `provider_unavailable`、`authentication_failed` 和 `budget-exhausted`，工程评审包 smoke 继续通过。

## 离线大模型接入层验收

在不依赖供应商或本地模型在线的条件下，新增的 `RoutingGroup` 和 `ModelAdapterProfile` 已通过 21 个定向测试。测试覆盖版本化候选顺序、能力门槛、故障转移、适配器来源、预算路径和旧账本数组补齐。它吸收 OpenCode 的 Provider/Model/Agent 治理和 Magpie 的 routing group、跨 harness 适配思路，不把离线回放扩大解释为真实服务成功。
