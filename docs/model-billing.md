# 供应商 billing source 接入与对账

星潮航局的 billing source 只在主进程运行。`BillingSourceProfile` 保存来源编号、供应商编号、规范化 billing endpoint、凭证引用、刷新周期和最近成功同步时间。凭证引用只指向主进程安全凭证仓库，明文凭证不会进入 IPC、任务事件、日志或账本。

## 供应商响应合同

HTTP source 返回 JSON 快照，包含 `revision`、`capturedAt`、`prices`、`quotas` 和可选的 `reconciliations`。价格项提供模型、币种、输入/输出微单位单价、生效时间和状态。额度项提供作用域、limit、used、币种和 reset 时间。对账项提供账期、供应商账单金额、账本预期金额、差额、用量数量和状态。

主进程会校验来源和供应商归属，计算快照摘要，再写入版本化快照。响应过大、协议错误、认证缺失、JSON 无效或字段不符合合同都会生成脱敏同步错误，不会生成成功记录。

## 刷新与预警

启用的 source 按 `refreshIntervalMs` 刷新，默认六小时。刷新使用 source 的幂等键，重复响应只回放原同步结果。额度物化为 `QuotaBudget`，按 80% 和 90% 阈值生成 `warning` 或 `critical`，达到上限标为 `exhausted`，无法确定上限标为 `unknown`。

## 对账

供应商返回的对账记录按 source、request、usage、账期和 source revision 绑定。重复记录必须摘要一致，否则阻断并保留历史记录。没有供应商账单金额时显示 `unavailable`，不会用本地估算值冒充供应商账单。

## 边界

本功能需要供应商提供符合上述合同的 billing endpoint。不同供应商的原生账单 API 不会被猜测适配。没有配置 endpoint 或安全凭证时，账本保留 `needs-auth`、`unavailable` 或失败原因，应用不会宣称完成财务结算。
