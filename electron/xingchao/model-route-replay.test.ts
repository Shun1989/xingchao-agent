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

function fixture() {
  let state: ModelAccessState = {
    version: 1,
    providers: [],
    models: [],
    agents: [],
    policies: [],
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
    manager: new ModelAccessManager({
      read: async () => structuredClone(state),
      write: async (next) => void (state = structuredClone(next)),
    }),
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
})
