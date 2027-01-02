# Beta.43 模型网关与路由组指南

本版把 OpenCode 的 Provider/Model/Agent 治理与 Magpie 的 routing group、跨 harness adapter 思路落到星潮航局的本地合同中。

## 新增合同

- `RoutingGroup` 保存有序候选、能力要求、超时、重试、fallback 策略和 revision。
- `ModelAdapterProfile` 登记 Chat、OpenCode、ACP、外部 Agent 和本地运行时，绑定协议、运行时版本和可选路由组。
- 每次路由结果保留 routing group revision、adapter ID、候选尝试和能力阻断原因。
- 旧版模型账本缺少新数组时由主进程安全补齐，凭证仍不进入账本或工程包。

## 离线验收

本版通过 RoutingGroup/Adapter 定向测试、全量回归、生产构建、六岗 TeamRun smoke 和工程评审包 smoke。真实供应商在线调用与本地模型服务属于环境门，当前记录在 `docs/weekly-reports/2027-01-02-beta43-live-route.md`，不由离线回放冒充成功。

## 使用边界

路由组只决定候选顺序和能力门槛。预算、权限、DVP&R 验收、SolidWorks 检查、工程 ZIP 和澜汐终审仍由星潮航局主进程门禁负责。适配器注册不授予工具或工程文件权限。
