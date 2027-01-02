import type { ModelRouteDecision, QuotaBudget } from "../../src/domain/xingchao/model-access.ts"

import { describe, expect, it } from "vitest"
import { modelEngineeringEvidenceMarkdown } from "./contract/model-engineering-evidence.ts"

const route: ModelRouteDecision = {
  id: "route-1",
  taskId: "task-1",
  agentProfileId: "build",
  requestedModelProfileId: "provider/model-a",
  selected: { providerId: "provider-a", modelProfileId: "provider/model-a" },
  status: "selected",
  attempts: [
    {
      candidate: { providerId: "provider-a", modelProfileId: "provider/model-a" },
      status: "selected",
    },
  ],
  budget: { allowed: true, reason: "within-budget", remainingMicros: 900, budgetId: "budget-1" },
  at: 100,
}

const budget: QuotaBudget = {
  id: "budget-1",
  providerId: "provider-a",
  modelProfileId: "provider/model-a",
  taskId: "task-1",
  scope: "task",
  limitMicros: 1_000,
  usedMicros: 100,
  currency: "USD",
  status: "available",
  source: "billing:source-1",
  revision: 3,
  updatedAt: 110,
}

describe("model engineering evidence projection", () => {
  it("retains task, TeamRun version, route attempts, budget source and takeover", () => {
    const markdown = modelEngineeringEvidenceMarkdown({
      taskId: "task-1",
      teamRunId: "team-1",
      teamRunVersion: "v3",
      routes: [route],
      budgets: [budget],
      controls: [
        {
          id: "control-1",
          at: 120,
          status: "awaiting-user",
          actor: "用户",
          reason: "高风险步骤需要人工接管",
          recoverAction: "resume",
        },
      ],
    })

    expect(markdown).toContain("task-1")
    expect(markdown).toContain("team-1")
    expect(markdown).toContain("v3")
    expect(markdown).toContain("route-1")
    expect(markdown).toContain("provider-a")
    expect(markdown).toContain("billing:source-1")
    expect(markdown).toContain("人工接管")
    expect(markdown).toMatch(/[a-f0-9]{64}/u)
  })

  it("renders explicit empty states without inventing evidence", () => {
    const markdown = modelEngineeringEvidenceMarkdown({
      taskId: "task-1",
      teamRunId: "team-1",
      teamRunVersion: "v1",
      routes: [],
      budgets: [],
      controls: [],
    })

    expect(markdown).toContain("路由回放")
    expect(markdown).toContain("额度快照")
    expect(markdown).toContain("人工接管与控制回放")
    expect(markdown).toContain("未登记")
  })
})
