import type {
  AgentProfile,
  BillingPriceSnapshot,
  BillingQuotaSnapshot,
  BillingReconciliationRecord,
  CostSettlement,
  ModelAccessState,
  ModelProfile,
  PolicyRule,
  ProviderProfile,
  RoutingGroup,
  ModelAdapterProfile,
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
  const manager = new ModelAccessManager(
    {
      read: async () => structuredClone(state),
      write: async (value) => void (state = structuredClone(value)),
    },
    options,
  )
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
  it("resolves a versioned routing group with capability-aware fallback and adapter provenance", async () => {
    const { manager } = fixture()
    await manager.upsertProvider(provider)
    await manager.upsertProvider({ ...provider, id: "strong", displayName: "Strong gateway" })
    await manager.upsertModel(model)
    await manager.upsertModel({
      ...model,
      id: "strong/coder",
      providerId: "strong",
      capability: { ...model.capability, contextWindow: 8_000 },
    })
    const group: RoutingGroup = {
      id: "daily-coding",
      displayName: "Daily coding",
      candidates: [
        { providerId: "local", modelProfileId: "local/coder" },
        { providerId: "strong", modelProfileId: "strong/coder" },
      ],
      requirements: { contextWindow: 4_000, toolCalls: true, structuredOutput: true },
      timeoutMs: 30_000,
      maxRetries: 1,
      fallbackPolicy: "ordered",
      revision: 3,
      updatedAt: 10,
    }
    const adapter: ModelAdapterProfile = {
      id: "adapter-opencode",
      displayName: "OpenCode adapter",
      kind: "opencode",
      protocol: "opencode",
      runtimeVersion: "1.0",
      routingGroupId: group.id,
      status: "available",
      revision: 2,
      updatedAt: 10,
    }
    await manager.upsertRoutingGroup(group)
    await manager.upsertAdapter(adapter)
    const decision = await manager.route({ taskId: "task-group", routingGroupId: group.id, adapterId: adapter.id })
    expect(decision).toMatchObject({
      status: "selected",
      selected: { providerId: "strong", modelProfileId: "strong/coder" },
      routingGroupId: group.id,
      routingGroupRevision: 3,
      adapterId: adapter.id,
    })
    expect(decision.attempts[0]).toMatchObject({
      status: "capability-mismatch",
      reason: "routing-group-capability-mismatch",
    })
    expect(await manager.listRoutingGroups()).toHaveLength(1)
    expect(await manager.listAdapters()).toHaveLength(1)
    const ledger = await manager.recordRequest({
      id: "ledger-group",
      agentProfileId: "chat",
      adapterId: adapter.id,
      providerId: "strong",
      modelProfileId: "strong/coder",
      policyRevision: 1,
      status: "running",
      requestedAt: 11,
      inputDigest: "a".repeat(64),
      toolCount: 0,
    })
    expect(ledger).toMatchObject({ adapterId: adapter.id, routingGroupId: group.id, routingGroupRevision: 3 })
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
  it("refreshes versioned billing snapshots into pricing, quota and warning records idempotently", async () => {
    const { manager } = fixture()
    await manager.upsertProvider(provider)
    await manager.upsertModel(model)
    await manager.upsertBillingSource({
      id: "billing-local",
      providerId: provider.id,
      displayName: "Local billing adapter",
      kind: "provider-api",
      status: "available",
      revision: 2,
      updatedAt: 10,
    })
    const price: BillingPriceSnapshot = {
      id: "price-snapshot-1",
      sourceId: "billing-local",
      providerId: provider.id,
      modelProfileId: model.id,
      currency: "USD",
      inputMicrosPerToken: 2,
      outputMicrosPerToken: 4,
      effectiveAt: 1,
      capturedAt: 10,
      revision: 3,
      status: "accepted",
      digest: "a".repeat(64),
    }
    const quota: BillingQuotaSnapshot = {
      id: "quota-snapshot-1",
      sourceId: "billing-local",
      budgetId: "provider-budget",
      providerId: provider.id,
      scope: "provider",
      limitMicros: 1_000,
      usedMicros: 850,
      currency: "USD",
      capturedAt: 10,
      revision: 4,
      status: "accepted",
      digest: "b".repeat(64),
    }
    const input = {
      sourceId: "billing-local",
      idempotencyKey: "refresh-1",
      at: 10,
      priceSnapshots: [price],
      quotaSnapshots: [quota],
    }
    const result = await manager.refreshBilling(input)
    expect(result).toMatchObject({ status: "succeeded", priceSnapshotIds: [price.id], quotaSnapshotIds: [quota.id] })
    expect(await manager.refreshBilling(input)).toEqual(result)
    expect(await manager.listBillingSyncs("billing-local")).toHaveLength(1)
    expect(await manager.listBillingPriceSnapshots("billing-local")).toEqual([price])
    expect(await manager.listPricings(provider.id, model.id)).toMatchObject([
      { billingSourceId: "billing-local", snapshotId: price.id, inputMicrosPerToken: 2 },
    ])
    expect(await manager.listBudgets(provider.id)).toMatchObject([
      { id: "provider-budget", usedMicros: 850, alertStatus: "warning" },
    ])
    expect(await manager.listBillingBudgetAlerts("provider-budget")).toMatchObject([
      { status: "warning", remainingMicros: 150, thresholdMicros: 800 },
    ])
  })
  it("preserves sync errors and never fabricates a billing response", async () => {
    const { manager } = fixture()
    await manager.upsertProvider(provider)
    await manager.upsertBillingSource({
      id: "billing-degraded",
      providerId: provider.id,
      displayName: "Degraded billing adapter",
      kind: "gateway-billing",
      status: "degraded",
      revision: 1,
      updatedAt: 1,
    })
    const partial = await manager.refreshBilling({
      sourceId: "billing-degraded",
      idempotencyKey: "refresh-error",
      at: 20,
      priceSnapshots: [
        {
          id: "partial-price",
          sourceId: "billing-degraded",
          providerId: provider.id,
          currency: "USD",
          inputMicrosPerToken: 1,
          outputMicrosPerToken: 1,
          effectiveAt: 20,
          capturedAt: 20,
          revision: 1,
          status: "accepted",
          digest: "e".repeat(64),
        },
      ],
      errors: [{ code: "timeout", message: "billing gateway unavailable", at: 20, retryable: true }],
    })
    expect(partial).toMatchObject({ status: "partial", errors: [{ code: "timeout" }] })
    const empty = await manager.refreshBilling({
      sourceId: "billing-degraded",
      idempotencyKey: "refresh-empty",
      at: 21,
    })
    expect(empty).toMatchObject({ status: "failed", errors: [{ code: "empty-response" }] })
    await manager.upsertBillingSource({
      id: "billing-auth",
      providerId: provider.id,
      displayName: "Auth required billing adapter",
      kind: "provider-api",
      status: "needs-auth",
      revision: 1,
      updatedAt: 1,
    })
    const blocked = await manager.refreshBilling({ sourceId: "billing-auth", idempotencyKey: "refresh-auth", at: 22 })
    expect(blocked).toMatchObject({ status: "failed", errors: [{ code: "source-needs-auth" }] })
    await expect(
      manager.refreshBilling({
        sourceId: "billing-degraded",
        idempotencyKey: "refresh-sensitive",
        errors: [{ code: "bad", message: "bearer token leaked", at: 23, retryable: false }],
      }),
    ).rejects.toThrow()
  })
  it("accepts a runtime billing adapter without persisting its credentials or response secrets", async () => {
    let calls = 0
    const { manager } = fixture({
      billingSourceAdapter: async (source) => {
        calls += 1
        return {
          priceSnapshots: [
            {
              id: "adapter-price",
              sourceId: source.id,
              providerId: source.providerId,
              currency: "USD",
              inputMicrosPerToken: 1,
              outputMicrosPerToken: 1,
              effectiveAt: 30,
              capturedAt: 30,
              revision: 1,
              status: "accepted" as const,
              digest: "f".repeat(64),
            },
          ],
        }
      },
    })
    await manager.upsertProvider(provider)
    await manager.upsertBillingSource({
      id: "billing-adapter",
      providerId: provider.id,
      displayName: "Injected adapter",
      kind: "provider-api",
      status: "available",
      revision: 1,
      updatedAt: 1,
    })
    const result = await manager.refreshBilling({
      sourceId: "billing-adapter",
      idempotencyKey: "adapter-refresh",
      at: 30,
    })
    expect(result.status).toBe("succeeded")
    expect(calls).toBe(1)
    expect(JSON.stringify(await manager.state())).not.toContain("credential")
  })
  it("keeps billing reconciliation records idempotent and source-bound", async () => {
    const { manager } = fixture()
    await manager.upsertProvider(provider)
    await manager.upsertBillingSource({
      id: "billing-reconcile",
      providerId: provider.id,
      displayName: "Reconciliation adapter",
      kind: "manual-import",
      status: "available",
      revision: 1,
      updatedAt: 1,
    })
    const value: BillingReconciliationRecord = {
      id: "reconcile-1",
      sourceId: "billing-reconcile",
      providerId: provider.id,
      requestId: "request-reconcile",
      periodStart: 1,
      periodEnd: 2,
      expectedCostMicros: 100,
      billedCostMicros: 120,
      deltaMicros: 20,
      currency: "USD",
      usageCount: 3,
      status: "variance",
      sourceRevision: 1,
      at: 2,
      digest: "c".repeat(64),
    }
    await expect(manager.recordBillingReconciliation(value)).resolves.toEqual(value)
    await expect(manager.recordBillingReconciliation(value)).resolves.toEqual(value)
    expect(await manager.listBillingReconciliations(provider.id, "request-reconcile")).toEqual([value])
    await expect(manager.recordBillingReconciliation({ ...value, digest: "d".repeat(64) })).rejects.toThrow()
  })
})
