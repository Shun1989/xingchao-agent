import type { ModelAccessState, ModelProfile, ProviderProfile } from "../../src/domain/xingchao/model-access.ts"

import { describe, expect, it } from "vitest"
import { ModelAccessManager } from "./model-access.ts"
import { replayModelRoute } from "./model-route-replay.ts"

const provider = (
  id: string,
  protocol: ProviderProfile["protocol"],
  endpointKind: ProviderProfile["endpointKind"],
): ProviderProfile => ({
  id,
  displayName: id,
  protocol,
  endpointKind,
  status: "available",
  revision: 1,
  updatedAt: 1,
})
const model = (id: string, providerId: string): ModelProfile => ({
  id,
  providerId,
  modelId: id,
  displayName: id,
  capability: {
    toolCalls: true,
    images: false,
    reasoning: true,
    streaming: true,
    structuredOutput: true,
  },
  status: "available",
  revision: 1,
  updatedAt: 1,
})

function fixture(options: ConstructorParameters<typeof ModelAccessManager>[1] = {}) {
  let state: ModelAccessState = {
    version: 1,
    providers: [],
    models: [],
    agents: [],
    policies: [],
    routingGroups: [],
    adapters: [],
    requests: [],
    usage: [],
    pricings: [],
    budgets: [],
    settlements: [],
    billingSources: [],
    billingPriceSnapshots: [],
    billingQuotaSnapshots: [],
    billingSyncs: [],
    billingReconciliations: [],
    billingBudgetAlerts: [],
    healthEvents: [],
    routes: [],
  }
  return {
    manager: new ModelAccessManager(
      {
        read: async () => structuredClone(state),
        write: async (next) => void (state = structuredClone(next)),
      },
      options,
    ),
    read: () => state,
  }
}

describe("model route replay", () => {
  it("falls back across two remote providers and a local model with settled evidence", async () => {
    const { manager, read } = fixture()
    await manager.upsertProvider(provider("supplier-a", "openai-compatible", "remote"))
    await manager.upsertProvider(provider("supplier-b", "anthropic", "remote"))
    await manager.upsertProvider(provider("local", "local", "local"))
    for (const [id, providerId] of [
      ["supplier-a/model", "supplier-a"],
      ["supplier-b/model", "supplier-b"],
      ["local/model", "local"],
    ] as const)
      await manager.upsertModel(model(id, providerId))
    for (const modelProfileId of ["supplier-b/model", "local/model"])
      await manager.upsertPricing({
        id: `price-${modelProfileId}`,
        providerId: modelProfileId.split("/")[0],
        modelProfileId,
        currency: "USD",
        inputMicrosPerToken: 2,
        outputMicrosPerToken: 4,
        effectiveAt: 1,
        source: "route-replay-price",
        revision: 1,
        status: "active",
      })
    const first = await replayModelRoute(manager, {
      taskId: "actuator-task-1",
      sessionId: "session-1",
      agentProfileId: "build",
      candidates: [
        { providerId: "supplier-a", modelProfileId: "supplier-a/model" },
        { providerId: "supplier-b", modelProfileId: "supplier-b/model" },
        { providerId: "local", modelProfileId: "local/model" },
      ],
      input: "size the actuator",
      execute: async (candidate) => {
        if (candidate.providerId === "supplier-a") throw new Error("provider unavailable")
        return { inputTokens: 100, outputTokens: 25 }
      },
    })
    expect(first.status).toBe("completed")
    expect(first.attempts.map((item) => item.status)).toEqual(["failed", "completed"])
    expect(first.attempts[0]?.errorCode).toBe("provider_unavailable")
    expect(first.attempts[1]?.settlementId).toBeTruthy()
    const second = await replayModelRoute(manager, {
      taskId: "actuator-task-1",
      sessionId: "session-1",
      agentProfileId: "build",
      candidates: [
        { providerId: "supplier-a", modelProfileId: "supplier-a/model" },
        { providerId: "supplier-b", modelProfileId: "supplier-b/model" },
        { providerId: "local", modelProfileId: "local/model" },
      ],
      input: "verify locally",
      execute: async (candidate) => {
        if (candidate.providerId !== "local") throw new Error("provider unavailable")
        return { inputTokens: 20, outputTokens: 5 }
      },
    })
    expect(second.selected).toEqual({ providerId: "local", modelProfileId: "local/model" })
    expect(read().requests).toHaveLength(4)
    expect(read().settlements.filter((item) => item.status === "settled")).toHaveLength(2)
    expect(read().healthEvents.some((item) => item.providerId === "supplier-a" && item.status === "down")).toBe(true)
  })
  it("executes through the injected TeamRun service and projects attempt, health and settlement events", async () => {
    const events: Array<{ status: string; summary: string }> = []
    const calls: Array<{ teamRunId: string; requestId: string }> = []
    const { manager, read } = fixture()
    await manager.upsertProvider(provider("team-provider", "openai-compatible", "remote"))
    await manager.upsertModel(model("team-provider/model", "team-provider"))
    await manager.upsertPricing({
      id: "team-price",
      providerId: "team-provider",
      modelProfileId: "team-provider/model",
      currency: "USD",
      inputMicrosPerToken: 1,
      outputMicrosPerToken: 2,
      effectiveAt: 1,
      source: "team-billing",
      revision: 1,
      status: "active",
    })
    const result = await replayModelRoute(manager, {
      taskId: "task-team-run",
      teamRunId: "team-run-1",
      sessionId: "session-team-run",
      agentProfileId: "build",
      candidates: [{ providerId: "team-provider", modelProfileId: "team-provider/model" }],
      input: "run team route",
      teamRunExecutor: {
        execute: async (request) => {
          calls.push({ teamRunId: request.teamRunId, requestId: request.requestId })
          return { inputTokens: 10, outputTokens: 5 }
        },
      },
      eventSink: { append: async (event) => void events.push({ status: event.status, summary: event.summary }) },
    })
    expect(result.status).toBe("completed")
    expect(calls[0]).toMatchObject({ teamRunId: "team-run-1" })
    expect(read().requests[0]).toMatchObject({ teamRunId: "team-run-1" })
    expect(events.map((item) => item.status)).toContain("executing")
    expect(events.map((item) => item.status)).toContain("settled")
    expect(read().settlements[0]).toMatchObject({ status: "settled", source: "route-replay" })
  })
  it("blocks TeamRun route replay before execution when the estimated budget is exhausted", async () => {
    const { manager, read } = fixture()
    await manager.upsertProvider(provider("budget-provider", "openai-compatible", "remote"))
    await manager.upsertModel(model("budget-provider/model", "budget-provider"))
    await manager.upsertBudget({
      id: "team-budget",
      providerId: "budget-provider",
      scope: "provider",
      limitMicros: 1,
      usedMicros: 1,
      currency: "USD",
      status: "exhausted",
      source: "team-billing",
      revision: 1,
      updatedAt: 1,
    })
    let executed = false
    const result = await replayModelRoute(manager, {
      taskId: "task-budget-block",
      teamRunId: "team-run-budget",
      sessionId: "session-budget",
      agentProfileId: "build",
      candidates: [{ providerId: "budget-provider", modelProfileId: "budget-provider/model" }],
      input: "blocked route",
      estimatedCostMicros: 1,
      teamRunExecutor: {
        execute: async () => {
          executed = true
          return { inputTokens: 1, outputTokens: 1 }
        },
      },
    })
    expect(executed).toBe(false)
    expect(result).toMatchObject({ status: "failed", attempts: [{ status: "blocked", errorCode: "budget-exhausted" }] })
    expect(read().routes[0]?.attempts[0]).toMatchObject({ status: "budget-exceeded", reason: "budget-exhausted" })
    expect(read().requests).toHaveLength(0)
  })
  it("projects provider health after a real TeamRun executor failure", async () => {
    const events: string[] = []
    const { manager, read } = fixture()
    await manager.upsertProvider(provider("failing-provider", "openai-compatible", "remote"))
    await manager.upsertModel(model("failing-provider/model", "failing-provider"))
    const result = await replayModelRoute(manager, {
      taskId: "task-health",
      teamRunId: "team-run-health",
      sessionId: "session-health",
      agentProfileId: "build",
      candidates: [{ providerId: "failing-provider", modelProfileId: "failing-provider/model" }],
      input: "health failure",
      teamRunExecutor: {
        execute: async () => {
          throw new Error("provider unavailable")
        },
      },
      eventSink: { append: async (event) => void events.push(event.status) },
    })
    expect(result.status).toBe("failed")
    expect(read().healthEvents[0]).toMatchObject({ providerId: "failing-provider", status: "down" })
    expect(events).toContain("health")
  })
  it("classifies a refused local endpoint as provider unavailable for route recovery", async () => {
    const { manager, read } = fixture()
    await manager.upsertProvider(provider("local", "local", "local"))
    await manager.upsertModel(model("local/model", "local"))
    const result = await replayModelRoute(manager, {
      taskId: "task-local-offline",
      teamRunId: "team-run-local-offline",
      sessionId: "session-local-offline",
      agentProfileId: "build",
      candidates: [{ providerId: "local", modelProfileId: "local/model" }],
      input: "local endpoint recovery",
      teamRunExecutor: {
        execute: async () => {
          throw new TypeError("fetch failed: connect ECONNREFUSED 127.0.0.1:58396")
        },
      },
    })
    expect(result).toMatchObject({
      status: "failed",
      attempts: [{ status: "failed", errorCode: "provider_unavailable" }],
    })
    expect(read().healthEvents[0]).toMatchObject({
      providerId: "local",
      status: "down",
      reason: "provider_unavailable",
    })
  })
})
