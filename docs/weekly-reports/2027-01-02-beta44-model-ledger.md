# Beta.44 模型请求账本接线验收

本版把 `RoutingGroup`、`ModelAdapterProfile` 和组 revision 写入五类真实请求入口。

- ChatService 使用 `adapterId=chat`。
- OpenCode sidecar 使用 `adapterId=opencode`。
- ACP 和外部 Agent 使用各自 adapter kind。
- Actuator TeamRun 使用 `adapterId=teamrun`。
- 主进程按模型和适配器自动补齐默认 routing group 与 revision。

离线验收通过 18 个模型接入/账本测试、全量 3370 pass / 22 skip、生产构建、六岗 TeamRun smoke 和工程 ZIP smoke。供应商在线和本地模型在线状态仍按 beta.43 记录，未被离线测试伪造。
