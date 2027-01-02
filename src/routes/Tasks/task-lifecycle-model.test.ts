import type { TaskRecord } from "@/domain/xingchao/task-center.ts"

import { expect, test } from "vitest"
import { taskDvpHistory, taskObservation } from "./task-lifecycle-model.ts"

const task = (extra: Record<string, unknown> = {}): TaskRecord => ({
  id: "task-1",
  title: "DVP&R 回放",
  goal: "闭环",
  status: "accepted",
  revision: 4,
  cycle: 1,
  memory: [],
  assignments: [],
  assignmentHistory: [],
  createdAt: 1,
  updatedAt: 4,
  events: [{ sequence: 1, at: 1, action: "created", actor: "system" }],
  ...extra,
})

test("taskDvpHistory reads snapshots, diffs and tolerates legacy absence", () => {
  const snapshot = {
    id: "snapshot-1",
    planId: "plan-1",
    planVersion: "2",
    dvpItem: "DV-01",
    teamRunId: "team-1",
    capturedAt: 10,
    links: [],
    retests: [],
  }
  const diff = { toId: "snapshot-1", added: [], changed: [], removed: [], retestsAdded: [] }
  expect(taskDvpHistory(task({ dvpEvidenceSnapshots: [snapshot], dvpEvidenceDiffs: [diff] }))).toEqual({
    snapshots: [snapshot],
    diffs: [diff],
  })
  expect(taskDvpHistory(task())).toEqual({ snapshots: [], diffs: [] })
})

test("taskObservation exposes the P1 execution workspace without leaking raw paths", () => {
  const observation = taskObservation(
    task({
      observability: {
        workspace: { id: "browser-1", kind: "browser", label: "项目浏览器空间", status: "awaiting-user" },
        scopes: [{ id: "scope-1", action: "click", target: "审批按钮", access: "write", status: "pending" }],
        approvals: [{ id: "step-1", label: "提交受控表单", status: "pending", required: true }],
        idleRelease: { enabled: true, state: "armed", timeoutSeconds: 300 },
      },
    }),
  )
  expect(observation.workspace?.label).toBe("项目浏览器空间")
  expect(observation.scopes[0]).toMatchObject({ action: "click", access: "write" })
  expect(observation.approvals[0]?.status).toBe("pending")
  expect(observation.idleRelease).toMatchObject({ enabled: true, timeoutSeconds: 300 })
  expect(JSON.stringify(observation)).not.toMatch(/[A-Z]:\\|bearer|api[_-]?key/iu)
})

test("taskObservation exposes P2 memory explanations, project rhythm, reminders and relationship review", () => {
  const observation = taskObservation(
    task({
      observability: {
        continuity: {
          memoryExplanations: [
            {
              id: "memory-1",
              layer: "project",
              revision: 3,
              label: "执行器约定",
              why: "约束当前工程任务",
              impact: "任务计划",
              scope: "只影响本任务",
            },
          ],
          rhythm: {
            status: "at-risk",
            nextAt: 20,
            summary: "等待复验",
            items: [{ id: "node-1", label: "复验报告", status: "open", owner: "验证岗" }],
          },
          reminders: [
            { id: "reminder-1", title: "补齐复验", status: "open", reason: "样件证据不足", action: "进入整改" },
          ],
          relationshipReview: {
            period: "本周",
            summary: "完成初审",
            completed: ["需求冻结"],
            open: ["复验"],
            changes: ["计划升版"],
            sourceCount: 4,
          },
        },
      },
    }),
  )
  expect(observation.memoryExplanations[0]).toMatchObject({ layer: "project", revision: 3, impact: "任务计划" })
  expect(observation.rhythm).toMatchObject({ status: "at-risk", items: [{ label: "复验报告" }] })
  expect(observation.reminders[0]).toMatchObject({ title: "补齐复验", action: "进入整改" })
  expect(observation.relationshipReview).toMatchObject({ period: "本周", sourceCount: 4 })
})

test("taskObservation exposes model access providers, capabilities, agents and request policy", () => {
  const observation = taskObservation(
    task({
      observability: {
        control: { state: "awaiting-user" },
        modelAccess: {
          providers: [{ id: "open-code", label: "OpenCode", status: "ready", modelCount: 2 }],
          models: [
            {
              id: "open-code/model-a",
              providerId: "open-code",
              label: "Model A",
              status: "ready",
              capabilities: ["tools", "vision"],
              contextWindow: 128000,
            },
          ],
          agents: [
            { id: "plan", label: "Plan", mode: "readonly", modelId: "open-code/model-a", permissions: ["read"] },
          ],
          requests: [{ id: "request-1", status: "completed", policyDecision: "allow", summary: "只读规划" }],
        },
      },
    }),
  )
  expect(observation.modelAccess?.providers[0]).toMatchObject({ label: "OpenCode", status: "ready" })
  expect(observation.modelAccess?.models[0]).toMatchObject({ capabilities: ["tools", "vision"], contextWindow: 128000 })
  expect(observation.modelAccess?.agents[0]).toMatchObject({ mode: "readonly", permissions: ["read"] })
  expect(observation.modelAccess?.requests[0]).toMatchObject({ policyDecision: "allow" })
  expect(observation.controlState).toBe("awaiting-user")
})

test("taskObservation exposes route fallback, quota health and cost summaries", () => {
  const observation = taskObservation(
    task({
      observability: {
        modelAccess: {
          providers: [{ id: "p1", label: "Provider", status: "degraded", quotaRemaining: 2, quotaLimit: 10 }],
          models: [],
          agents: [],
          requests: [],
          routes: [
            {
              id: "route-1",
              status: "selected",
              fallback: true,
              reason: "provider-rate-limited",
              budgetBlockReason: "budget-exhausted",
              revision: "r7",
              attempts: [
                { providerId: "p1", modelId: "m1", status: "quota-exhausted", reason: "budget-exhausted" },
                { providerId: "p2", modelId: "m2", status: "selected" },
              ],
            },
          ],
          quotas: [{ id: "health-1", providerId: "p1", status: "rate-limited" }],
          costs: [
            {
              id: "cost-1",
              providerId: "p1",
              units: 120,
              inputTokens: 80,
              outputTokens: 40,
              amount: 0.42,
              currency: "USD",
              settlementStatus: "estimated",
            },
          ],
          prices: [
            {
              id: "price-1",
              providerId: "p1",
              modelId: "m1",
              version: "2027-01-14",
              inputPerMillion: 1.2,
              outputPerMillion: 4.8,
              currency: "USD",
              status: "verified",
            },
          ],
          budgets: [
            {
              id: "budget-1",
              providerId: "p1",
              limit: 10,
              remaining: 9.58,
              currency: "USD",
              status: "available",
            },
          ],
          settlements: [
            {
              id: "settlement-1",
              requestId: "request-1",
              providerId: "p1",
              amount: 0.42,
              currency: "USD",
              status: "estimated",
            },
          ],
          billingSync: {
            status: "partial",
            source: "provider-billing",
            at: 30,
            recordCount: 3,
            message: "1 个同步错误",
          },
          budgetAlerts: [
            {
              id: "alert-1",
              providerId: "p1",
              severity: "warning",
              status: "warning",
              reason: "budget-near-limit",
              remaining: 1,
              limit: 10,
              ratio: 0.9,
            },
          ],
          reconciliation: {
            status: "variance",
            usageCount: 2,
            settlementCount: 1,
            unsettledCount: 1,
            estimatedCount: 1,
            discrepancy: 0.12,
            currency: "USD",
          },
        },
      },
    }),
  )
  expect(observation.modelAccess?.routes[0]).toMatchObject({ fallback: true, reason: "provider-rate-limited" })
  expect(observation.modelAccess?.routes[0]?.attempts).toMatchObject([
    { providerId: "p1", status: "quota-exhausted", reason: "budget-exhausted" },
    { providerId: "p2", status: "selected" },
  ])
  expect(observation.modelAccess?.routes[0]).toMatchObject({ budgetBlockReason: "budget-exhausted", revision: "r7" })
  expect(observation.modelAccess?.quotas[0]).toMatchObject({ status: "rate-limited" })
  expect(observation.modelAccess?.costs[0]).toMatchObject({
    amount: 0.42,
    currency: "USD",
    inputTokens: 80,
    outputTokens: 40,
    settlementStatus: "estimated",
  })
  expect(observation.modelAccess?.prices[0]).toMatchObject({ version: "2027-01-14", status: "verified" })
  expect(observation.modelAccess?.budgets[0]).toMatchObject({ remaining: 9.58, status: "available" })
  expect(observation.modelAccess?.settlements[0]).toMatchObject({ status: "estimated", amount: 0.42 })
  expect(observation.modelAccess?.billingSync).toMatchObject({ status: "partial", recordCount: 3 })
  expect(observation.modelAccess?.budgetAlerts[0]).toMatchObject({ severity: "warning", ratio: 0.9 })
  expect(observation.modelAccess?.reconciliation).toMatchObject({
    status: "variance",
    unsettledCount: 1,
    discrepancy: 0.12,
  })
  expect(JSON.stringify(observation)).not.toMatch(/[A-Z]:\\|bearer|api[_-]?key/iu)
})
