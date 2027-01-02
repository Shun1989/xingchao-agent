import type { ModelRouteDecision, QuotaBudget } from "../../../src/domain/xingchao/model-access.ts"

import { createHash } from "node:crypto"

export interface ModelEngineeringControlEvent {
  id: string
  at: number
  status: string
  actor: string
  reason?: string
  recoverAction?: string
}

export interface ModelEngineeringEvidenceInput {
  taskId: string
  teamRunId: string
  teamRunVersion: string
  routes: readonly ModelRouteDecision[]
  budgets: readonly QuotaBudget[]
  controls: readonly ModelEngineeringControlEvent[]
}

function cell(value: string | number | undefined): string {
  return String(value ?? "—")
    .replace(/[|\r\n]/gu, (char) => "&#" + char.charCodeAt(0) + ";")
    .replace(/[<>&]/gu, (char) => "&#" + char.charCodeAt(0) + ";")
}

function digest(input: ModelEngineeringEvidenceInput): string {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex")
}

function timestamp(at: number): string {
  return new Date(at).toISOString()
}

/**
 * Render the model routing, budget and human takeover evidence associated with
 * one engineering task. Callers must pre-filter records to the same task and
 * TeamRun. This function only projects persisted evidence and never estimates
 * prices, token usage or budget state.
 */
export function modelEngineeringEvidenceMarkdown(input: ModelEngineeringEvidenceInput): string {
  const routes = [...input.routes].sort((left, right) => left.at - right.at || left.id.localeCompare(right.id))
  const budgets = [...input.budgets].sort(
    (left, right) => left.updatedAt - right.updatedAt || left.id.localeCompare(right.id),
  )
  const controls = [...input.controls].sort((left, right) => left.at - right.at || left.id.localeCompare(right.id))
  const evidenceDigest = digest({ ...input, routes, budgets, controls })

  const lines = [
    "# 模型路由、额度与人工接管证据",
    "",
    "该文件仅记录同一任务和 TeamRun 版本的脱敏台账投影，不代表模型服务商账单、工程签核或制造放行。",
    "",
    "## 绑定",
    "",
    "| taskId | TeamRun | TeamRun 版本 | 证据摘要 |",
    "| --- | --- | --- | --- |",
    `| ${cell(input.taskId)} | ${cell(input.teamRunId)} | ${cell(input.teamRunVersion)} | ${evidenceDigest} |`,
    "",
    "## 模型路由回放",
    "",
    "| 时间 | routeId | 状态 | 请求模型 | 选中 provider/model | 预算结果 | 预算编号 |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  ]

  if (!routes.length) lines.push("| — | — | 未登记 | — | — | — | — |")
  for (const route of routes) {
    const selected = route.selected ? route.selected.providerId + " / " + route.selected.modelProfileId : "未选中"
    const budget = route.budget
    lines.push(
      `| ${cell(timestamp(route.at))} | ${cell(route.id)} | ${cell(route.status)} | ${cell(route.requestedModelProfileId)} | ${cell(selected)} | ${cell(budget?.reason)} | ${cell(budget?.budgetId)} |`,
    )
    for (const attempt of route.attempts)
      lines.push(
        `| ↳ ${cell(timestamp(route.at))} | ${cell(route.id)} | 尝试 ${cell(attempt.status)} | ${cell(attempt.candidate.modelProfileId)} | ${cell(attempt.candidate.providerId)} | ${cell(attempt.reason)} | — |`,
      )
  }

  lines.push(
    "",
    "## 额度快照",
    "",
    "| 更新时间 | budgetId | scope | provider | model | task | used | limit | currency | status | source | revision |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  )
  if (!budgets.length) lines.push("| — | — | — | — | — | — | — | — | — | 未登记 | — | — |")
  for (const budget of budgets)
    lines.push(
      `| ${cell(timestamp(budget.updatedAt))} | ${cell(budget.id)} | ${cell(budget.scope)} | ${cell(budget.providerId)} | ${cell(budget.modelProfileId)} | ${cell(budget.taskId)} | ${cell(budget.usedMicros)} | ${cell(budget.limitMicros)} | ${cell(budget.currency)} | ${cell(budget.status)} | ${cell(budget.source)} | ${cell(budget.revision)} |`,
    )

  lines.push(
    "",
    "## 人工接管与控制回放",
    "",
    "| 时间 | 事件 | 状态 | 操作者 | 原因 | 恢复动作 |",
    "| --- | --- | --- | --- | --- | --- |",
  )
  if (!controls.length) lines.push("| — | — | — | — | 未登记 | — |")
  for (const control of controls)
    lines.push(
      `| ${cell(timestamp(control.at))} | ${cell(control.id)} | ${cell(control.status)} | ${cell(control.actor)} | ${cell(control.reason)} | ${cell(control.recoverAction)} |`,
    )

  lines.push(
    "",
    "## 核验边界",
    "",
    "路由记录保留每次候选尝试和预算判断。额度记录保留来源、更新时间和版本。人工接管记录只证明应用内控制事件已写入台账，不证明操作者完成了外部 CAD、浏览器或供应商系统操作。",
    "",
  )
  return lines.join("\n")
}
