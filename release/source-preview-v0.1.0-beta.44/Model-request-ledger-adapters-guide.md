# Beta.44 模型请求账本接线指南

本版把 RoutingGroup 和 ModelAdapterProfile 从目录合同接入真实请求账本。

- ChatService 记录 `adapterId=chat`。
- OpenCode sidecar 记录 `adapterId=opencode`。
- ACP 和外部 Agent 记录各自 adapter kind。
- Actuator TeamRun 记录 `adapterId=teamrun`。
- ModelAccessManager 根据适配器和模型候选自动补齐 `routingGroupId` 与 `routingGroupRevision`。

请求账本只保存 ID、revision、摘要和状态，不保存凭证或原始 prompt。离线测试验证账本 enrichment、旧状态 hydration、预算门禁和失败状态。在线供应商和本地运行时仍需在目标主机单独验证。
