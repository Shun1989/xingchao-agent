import type {
  AgentProfile,
  CostSettlement,
  ModelAccessState,
  ModelProfile,
  PolicyRule,
  ProviderProfile,
} from "../../src/domain/xingchao/model-access.ts"

import { describe, expect, it } from "vitest"
import { ModelAccessManager } from "./model-access.ts"

const provider: ProviderProfile = {
  id: "local",
  displayName: "Local gateway",
  protocol: "openai-compatible",
  endpointKind: "local",
  status: "available",
  revision: 1,
  updatedAt: 1,
}
const model: ModelProfile = {
  id: "local/coder",
  providerId: "local",
  modelId: "coder",
  displayName: "Coder",
  capability: {
    contextWindow: 1000,
    toolCalls: true,
    images: false,
    reasoning: true,
    streaming: true,
    structuredOutput: true,
  },
  status: "available",
  revision: 1,
  updatedAt: 1,
}
const agent: AgentProfile = {
  id: "explore",
  displayName: "Explore",
  mode: "subagent",
  modelProfileId: model.id,
  systemRevision: "r1",
  toolIds: ["read"],
  skillIds: [],
  mcpIds: [],
  maxSteps: 8,
  revision: 1,
  updatedAt: 1,
}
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
    healthEvents: [],
    routes: [],
  }
  const manager = new ModelAccessManager({
    read: async () => structuredClone(state),
    write: async (value) => void (state = structuredClone(value)),
  })
  return { manager, read: () => state }
}
describe("ModelAccessManager", () => {
  it("persists provider, model and agent contracts", async () => {
    const { manager } = fixture()
    await manager.upsertProvider(provider)
    await manager.upsertModel(model)
    await manager.upsertAgent(agent)
    expect((await manager.state()).agents[0]).toMatchObject({ id: "explore", modelProfileId: "local/coder" })
  })
  it("evaluates last matching policy by action and resource", async () => {
    const { manager } = fixture()
    const deny: PolicyRule = {
      id: "deny-push",
      action: "shell",
      resource: "git push *",
      effect: "deny",
      revision: 1,
      updatedAt: 1,
    }
    await manager.upsertPolicy(deny)
    expect((await manager.evaluate("shell", "git push origin")).effect).toBe("deny")
    expect((await manager.evaluate("shell", "git status")).effect).toBe("ask")
  })
  it("records a request ledger and keeps sensitive values out", async () => {
    const { manager } = fixture()
    await expect(
      manager.recordRequest({
        id: "r1",
        agentProfileId: "explore",
        providerId: "local",
        modelProfileId: "local/coder",
        policyRevision: 1,
        status: "completed",
        requestedAt: 1,
        inputDigest: "a".repeat(64),
        toolCount: 1,
        errorCode: "timeout",
      }),
    ).resolves.toMatchObject({ id: "r1" })
    await expect(
      manager.recordRequest({
        id: "r2",
        agentProfileId: "explore",
        providerId: "C:\\private",
        modelProfileId: "local/coder",
        policyRevision: 1,
        status: "failed",
        requestedAt: 1,
        inputDigest: "a".repeat(64),
        toolCount: 0,
      }),
    ).rejects.toThrow()
  })
  it("updates a request idempotently and rejects terminal regressions or identity changes", async () => {
    const { manager } = fixture()
    const base = {
      id: "r-transition",
      taskId: "task-1",
      sessionId: "session-1",
      agentProfileId: "explore",
      providerId: "local",
      modelProfileId: "local/coder",
      policyRevision: 1,
      requestedAt: 1,
      inputDigest: "b".repeat(64),
      toolCount: 0,
    } as const
    await manager.recordRequest({ ...base, status: "pending" })
    await manager.recordRequest({ ...base, status: "running", toolCount: 1 })
    await manager.recordRequest({ ...base, status: "running", toolCount: 1 })
    await expect(manager.recordRequest({ ...base, status: "pending" })).rejects.toThrow(
      "Invalid model request transition",
    )
    await manager.recordRequest({
      ...base,
      status: "completed",
      completedAt: 2,
      durationMs: 1,
      outputDigest: "c".repeat(64),
    })
    await expect(manager.recordRequest({ ...base, status: "failed" })).rejects.toThrow(
      "Invalid model request transition",
    )
    await expect(manager.recordRequest({ ...base, sessionId: "other", status: "completed" })).rejects.toThrow(
      "Model request identity changed",
    )
    expect(await manager.listRequests("task-1")).toHaveLength(1)
  })
  it("routes around auth, quota and provider failures and records health and usage", async () => {
    const { manager } = fixture()
    await manager.upsertProvider({ ...provider, id: "down", health: "down", priority: 1 })
    await manager.upsertProvider({ ...provider, id: "ready", priority: 2 })
    await manager.upsertModel({ ...model, id: "down/model", providerId: "down" })
    await manager.upsertModel({ ...model, id: "ready/model", providerId: "ready" })
    const decision = await manager.route({
      taskId: "task-route",
      candidates: [
        { providerId: "down", modelProfileId: "down/model" },
        { providerId: "ready", modelProfileId: "ready/model" },
      ],
    })
    expect(decision).toMatchObject({ status: "selected", selected: { modelProfileId: "ready/model" } })
    expect(decision.attempts[0]).toMatchObject({ status: "provider-down" })
    await manager.recordHealth({ id: "health-1", providerId: "ready", at: 2, status: "rate-limited", reason: "quota" })
    await manager.recordUsage({
      id: "usage-1",
      requestId: "r1",
      taskId: "task-route",
      providerId: "ready",
      modelProfileId: "ready/model",
      at: 3,
      costMicros: 125,
      currency: "USD",
      status: "settled",
    })
    expect(await manager.listHealthEvents("ready")).toHaveLength(1)
    expect(await manager.listUsage("task-route")).toMatchObject([{ costMicros: 125, currency: "USD" }])
  })
  it("hydrates pricing, budget and settlement arrays for a beta.36 state", async () => {
    const legacy = {
      version: 1,
      providers: [],
      models: [],
      agents: [],
      policies: [],
      requests: [],
      usage: [],
      healthEvents: [],
      routes: [],
    } as unknown as ModelAccessState
    const manager = new ModelAccessManager({ read: async () => legacy, write: async () => undefined })
    await expect(manager.state()).resolves.toMatchObject({ pricings: [], budgets: [], settlements: [] })
  })
  it("selects the effective price version and settles integer token costs", async () => {
    const { manager } = fixture()
    await manager.upsertProvider(provider)
    await manager.upsertModel(model)
    await manager.upsertPricing({
      id: "price-old",
      providerId: provider.id,
      modelProfileId: model.id,
      currency: "USD",
      inputMicrosPerToken: 1,
      outputMicrosPerToken: 2,
      effectiveAt: 1,
      source: "provider-billing",
      revision: 1,
      status: "active",
    })
    await manager.upsertPricing({
      id: "price-new",
      providerId: provider.id,
      modelProfileId: model.id,
      currency: "USD",
      inputMicrosPerToken: 3,
      outputMicrosPerToken: 4,
      effectiveAt: 50,
      source: "provider-billing",
      revision: 2,
      status: "active",
    })
    await manager.recordUsage({
      id: "usage-priced",
      requestId: "request-priced",
      providerId: provider.id,
      modelProfileId: model.id,
      at: 100,
      inputTokens: 100,
      outputTokens: 50,
      costMicros: 0,
      currency: "USD",
      status: "estimated",
    })
    const settled = await manager.settleUsage({ usageId: "usage-priced", at: 101 })
    expect(settled).toMatchObject({
      status: "settled",
      pricingId: "price-new",
      inputCostMicros: 300,
      outputCostMicros: 200,
      totalCostMicros: 500,
    })
    expect(await manager.settleUsage({ usageId: "usage-priced" })).toEqual(settled)
    expect(await manager.listSettlements(undefined, "request-priced")).toEqual([settled])
    expect(await manager.listUsage()).toMatchObject([
      { id: "usage-priced", status: "settled", settlementId: settled.id },
    ])
  })
  it("keeps missing pricing unavailable and rejects unsafe settlement sources", async () => {
    const { manager } = fixture()
    await manager.upsertProvider(provider)
    await manager.upsertModel(model)
    await manager.recordUsage({
      id: "usage-no-price",
      requestId: "request-no-price",
      providerId: provider.id,
      modelProfileId: model.id,
      at: 100,
      inputTokens: 1,
      outputTokens: 1,
      costMicros: 0,
      currency: "USD",
      status: "estimated",
    })
    await expect(manager.settleUsage({ usageId: "usage-no-price", source: "api-token" })).rejects.toThrow()
    const unavailable = await manager.settleUsage({ usageId: "usage-no-price" })
    expect(unavailable).toMatchObject({ status: "unavailable", errorCode: "price-unavailable" })
  })
  it("checks and consumes provider budgets atomically", async () => {
    const { manager } = fixture()
    await manager.upsertProvider(provider)
    await manager.upsertModel(model)
    await manager.upsertBudget({
      id: "budget-provider",
      providerId: provider.id,
      scope: "provider",
      limitMicros: 500,
      usedMicros: 0,
      currency: "USD",
      status: "available",
      source: "provider-account",
      revision: 1,
      updatedAt: 1,
    })
    expect(
      await manager.checkBudget({ providerId: provider.id, modelProfileId: model.id, estimatedCostMicros: 400 }),
    ).toMatchObject({
      allowed: true,
      remainingMicros: 500,
    })
    await manager.upsertPricing({
      id: "price-budget",
      providerId: provider.id,
      modelProfileId: model.id,
      currency: "USD",
      inputMicrosPerToken: 3,
      outputMicrosPerToken: 4,
      effectiveAt: 1,
      source: "provider-billing",
      revision: 1,
      status: "active",
    })
    await manager.recordUsage({
      id: "usage-budget",
      requestId: "request-budget",
      providerId: provider.id,
      modelProfileId: model.id,
      at: 2,
      inputTokens: 100,
      outputTokens: 50,
      costMicros: 0,
      currency: "USD",
      status: "estimated",
    })
    const settled = await manager.settleUsage({ usageId: "usage-budget" })
    expect(settled.status).toBe("settled")
    expect(
      await manager.checkBudget({ providerId: provider.id, modelProfileId: model.id, estimatedCostMicros: 1 }),
    ).toMatchObject({
      allowed: false,
      reason: "budget-exhausted",
    })
    expect(await manager.listBudgets(provider.id)).toMatchObject([{ usedMicros: 500, status: "exhausted" }])
  })
  it("marks unavailable provider settlement without claiming a settled cost", async () => {
    const { manager } = fixture()
    await manager.upsertProvider({ ...provider, status: "disabled" })
    await manager.upsertModel(model)
    await manager.recordUsage({
      id: "usage-disabled",
      requestId: "request-disabled",
      providerId: provider.id,
      modelProfileId: model.id,
      at: 2,
      inputTokens: 10,
      outputTokens: 10,
      costMicros: 10,
      currency: "USD",
      status: "settled",
    })
    const result = await manager.settleUsage({ usageId: "usage-disabled" })
    expect(result.status).toBe("unavailable")
    expect((await manager.listUsage())[0].status).toBe("estimated")
  })
  it("validates externally supplied settled costs against the pricing revision", async () => {
    const { manager } = fixture()
    await manager.upsertProvider(provider)
    await manager.upsertModel(model)
    await manager.upsertPricing({
      id: "price-external",
      providerId: provider.id,
      modelProfileId: model.id,
      currency: "USD",
      inputMicrosPerToken: 2,
      outputMicrosPerToken: 3,
      effectiveAt: 1,
      source: "provider-billing",
      revision: 1,
      status: "active",
    })
    await manager.recordUsage({
      id: "usage-external",
      requestId: "request-external",
      providerId: provider.id,
      modelProfileId: model.id,
      at: 2,
      inputTokens: 2,
      outputTokens: 3,
      costMicros: 0,
      currency: "USD",
      status: "estimated",
    })
    const value: CostSettlement = {
      id: "settlement-external",
      requestId: "request-external",
      usageId: "usage-external",
      providerId: provider.id,
      modelProfileId: model.id,
      inputTokens: 2,
      outputTokens: 3,
      pricingId: "price-external",
      inputCostMicros: 4,
      outputCostMicros: 9,
      totalCostMicros: 13,
      currency: "USD",
      status: "settled",
      source: "provider-invoice",
      settledAt: 3,
    }
    await expect(manager.recordSettlement(value)).resolves.toMatchObject({ status: "settled", totalCostMicros: 13 })
    await expect(manager.recordSettlement({ ...value, id: "settlement-bad", totalCostMicros: 14 })).resolves.toEqual(
      value,
    )
  })
})
