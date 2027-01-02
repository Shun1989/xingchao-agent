import type {
  AgentProfile,
  ModelAccessDecision,
  ModelAccessState,
  ModelProfile,
  ModelRequestRecord,
  ModelRouteCandidate,
  ModelRouteDecision,
  ModelUsageRecord,
  BillingBudgetAlert,
  BillingPriceSnapshot,
  BillingQuotaSnapshot,
  BillingReconciliationRecord,
  BillingRefreshInput,
  BillingSourceAdapter,
  ModelRouteEventSink,
  BillingSourceProfile,
  BillingSyncResult,
  CostSettlement,
  ProviderPricing,
  QuotaBudget,
  QuotaBudgetCheck,
  SettleUsageInput,
  ProviderHealthEvent,
  PolicyRule,
  ProviderProfile,
  ModelAdapterProfile,
  RoutingGroup,
} from "../../src/domain/xingchao/model-access.ts"
import type { IConnectionService } from "../ipc/connection.ts"

import { createHash } from "node:crypto"
import { readFile, stat } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import { atomicWriteText } from "../atomic-file.ts"
import { ConnectionService } from "../ipc/connection.ts"
import { ServiceEvent } from "../service-events.ts"
import { ModelAccessService as ServiceName } from "./model-access-common.ts"

const text = (max: number) => z.string().min(1).max(max)
const digest = z.string().regex(/^[a-f0-9]{64}$/iu)
const capability = z.strictObject({
  contextWindow: z.number().int().positive().optional(),
  maxOutputTokens: z.number().int().positive().optional(),
  toolCalls: z.boolean(),
  images: z.boolean(),
  reasoning: z.boolean(),
  streaming: z.boolean(),
  structuredOutput: z.boolean(),
})
const provider = z.strictObject({
  id: text(160),
  displayName: text(240),
  protocol: z.enum(["openai-compatible", "openai-responses", "anthropic", "google", "local", "opencode"]),
  endpointKind: z.enum(["local", "remote", "gateway"]),
  baseUrl: text(2_000).optional(),
  credentialRef: text(240).optional(),
  status: z.enum(["available", "needs-auth", "unknown", "disabled"]),
  health: z.enum(["healthy", "degraded", "down", "rate-limited"]).optional(),
  priority: z.number().int().nonnegative().optional(),
  fallbackProviderIds: z.array(text(160)).max(100).optional(),
  revision: z.number().int().positive(),
  updatedAt: z.number().int().nonnegative(),
})
const model = z.strictObject({
  id: text(160),
  providerId: text(160),
  modelId: text(240),
  displayName: text(240),
  capability,
  status: z.enum(["available", "needs-auth", "unknown", "disabled"]),
  revision: z.number().int().positive(),
  updatedAt: z.number().int().nonnegative(),
})
const agent = z.strictObject({
  id: text(160),
  displayName: text(240),
  mode: z.enum(["primary", "subagent", "all"]),
  modelProfileId: text(160),
  systemRevision: text(160),
  toolIds: z.array(text(160)).max(200),
  skillIds: z.array(text(160)).max(200),
  mcpIds: z.array(text(160)).max(200),
  maxSteps: z.number().int().positive().max(10_000),
  budgetUnits: z.number().nonnegative().optional(),
  revision: z.number().int().positive(),
  updatedAt: z.number().int().nonnegative(),
})
const policy = z.strictObject({
  id: text(160),
  action: text(240),
  resource: text(2_000),
  effect: z.enum(["allow", "ask", "deny"]),
  agentProfileId: text(160).optional(),
  revision: z.number().int().positive(),
  updatedAt: z.number().int().nonnegative(),
})
const request = z.strictObject({
  id: text(160),
  taskId: text(160).optional(),
  teamRunId: text(160).optional(),
  sessionId: text(240).optional(),
  parentRequestId: text(160).optional(),
  adapterId: text(160).optional(),
  routingGroupId: text(160).optional(),
  routingGroupRevision: z.number().int().positive().optional(),
  agentProfileId: text(160),
  providerId: text(160),
  modelProfileId: text(160),
  policyRevision: z.number().int().nonnegative(),
  status: z.enum(["pending", "running", "completed", "failed", "cancelled", "blocked"]),
  requestedAt: z.number().int().nonnegative(),
  completedAt: z.number().int().nonnegative().optional(),
  durationMs: z.number().int().nonnegative().optional(),
  inputDigest: digest,
  outputDigest: digest.optional(),
  toolCount: z.number().int().nonnegative(),
  inputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative().optional(),
  errorCode: text(240).optional(),
  blockedByPolicyId: text(160).optional(),
  routeId: text(160).optional(),
  attempt: z.number().int().positive().optional(),
})
const usage = z.strictObject({
  id: text(160),
  requestId: text(160),
  taskId: text(160).optional(),
  providerId: text(160),
  modelProfileId: text(160),
  at: z.number().int().nonnegative(),
  inputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative().optional(),
  costMicros: z.number().int().nonnegative(),
  currency: text(16),
  status: z.enum(["estimated", "settled", "rejected"]),
  usageQuality: z.enum(["actual", "estimated", "unavailable"]).optional(),
  settlementId: text(160).optional(),
  source: text(240).optional(),
})
const pricing = z.strictObject({
  id: text(160),
  providerId: text(160),
  modelProfileId: text(160).optional(),
  currency: text(16),
  inputMicrosPerToken: z.number().int().nonnegative().safe(),
  outputMicrosPerToken: z.number().int().nonnegative().safe(),
  effectiveAt: z.number().int().nonnegative(),
  expiresAt: z.number().int().nonnegative().optional(),
  source: text(240),
  revision: z.number().int().positive(),
  status: z.enum(["active", "stale", "unavailable"]),
  billingSourceId: text(160).optional(),
  snapshotId: text(160).optional(),
  capturedAt: z.number().int().nonnegative().optional(),
})
const budget = z.strictObject({
  id: text(160),
  providerId: text(160).optional(),
  modelProfileId: text(160).optional(),
  taskId: text(160).optional(),
  scope: z.enum(["provider", "model", "task", "account"]),
  limitMicros: z.number().int().nonnegative().safe().optional(),
  usedMicros: z.number().int().nonnegative().safe(),
  currency: text(16),
  resetAt: z.number().int().nonnegative().optional(),
  status: z.enum(["available", "exhausted", "unknown"]),
  source: text(240),
  revision: z.number().int().positive(),
  updatedAt: z.number().int().nonnegative(),
  billingSourceId: text(160).optional(),
  snapshotId: text(160).optional(),
  alertStatus: z.enum(["normal", "warning", "critical", "exhausted", "unknown"]).optional(),
  alertUpdatedAt: z.number().int().nonnegative().optional(),
})
const settlement = z.strictObject({
  id: text(160),
  requestId: text(160),
  usageId: text(160),
  providerId: text(160),
  modelProfileId: text(160),
  inputTokens: z.number().int().nonnegative().safe().optional(),
  outputTokens: z.number().int().nonnegative().safe().optional(),
  pricingId: text(160).optional(),
  inputCostMicros: z.number().int().nonnegative().safe().optional(),
  outputCostMicros: z.number().int().nonnegative().safe().optional(),
  totalCostMicros: z.number().int().nonnegative().safe().optional(),
  currency: text(16),
  status: z.enum(["estimated", "settled", "unavailable", "rejected"]),
  source: text(240),
  settledAt: z.number().int().nonnegative().optional(),
  errorCode: text(240).optional(),
  budgetId: text(160).optional(),
})
const billingSource = z.strictObject({
  id: text(160),
  providerId: text(160),
  displayName: text(240),
  kind: z.enum(["provider-api", "gateway-billing", "manual-import"]),
  status: z.enum(["available", "degraded", "needs-auth", "disabled", "unknown"]),
  revision: z.number().int().positive(),
  updatedAt: z.number().int().nonnegative(),
  endpoint: text(2_000).optional(),
  credentialRef: text(240).optional(),
  refreshIntervalMs: z
    .number()
    .int()
    .min(60_000)
    .max(7 * 24 * 60 * 60 * 1_000)
    .optional(),
  enabled: z.boolean().optional(),
  lastSyncedAt: z.number().int().nonnegative().optional(),
})
const billingSnapshotDigest = z.string().regex(/^[a-f0-9]{64}$/iu)
const billingPriceSnapshot = z.strictObject({
  id: text(160),
  sourceId: text(160),
  providerId: text(160),
  modelProfileId: text(160).optional(),
  currency: text(16),
  inputMicrosPerToken: z.number().int().nonnegative().safe(),
  outputMicrosPerToken: z.number().int().nonnegative().safe(),
  effectiveAt: z.number().int().nonnegative(),
  expiresAt: z.number().int().nonnegative().optional(),
  capturedAt: z.number().int().nonnegative(),
  revision: z.number().int().positive(),
  status: z.enum(["accepted", "superseded", "invalid"]),
  digest: billingSnapshotDigest,
})
const billingQuotaSnapshot = z.strictObject({
  id: text(160),
  sourceId: text(160),
  budgetId: text(160).optional(),
  providerId: text(160).optional(),
  modelProfileId: text(160).optional(),
  taskId: text(160).optional(),
  scope: z.enum(["provider", "model", "task", "account"]),
  limitMicros: z.number().int().nonnegative().safe().optional(),
  usedMicros: z.number().int().nonnegative().safe(),
  currency: text(16),
  resetAt: z.number().int().nonnegative().optional(),
  capturedAt: z.number().int().nonnegative(),
  revision: z.number().int().positive(),
  status: z.enum(["accepted", "superseded", "invalid"]),
  digest: billingSnapshotDigest,
})
const billingSyncError = z.strictObject({
  code: text(120),
  message: text(500),
  at: z.number().int().nonnegative(),
  retryable: z.boolean(),
})
const billingSync = z.strictObject({
  id: text(160),
  sourceId: text(160),
  providerId: text(160),
  idempotencyKey: text(240),
  startedAt: z.number().int().nonnegative(),
  completedAt: z.number().int().nonnegative(),
  status: z.enum(["succeeded", "partial", "failed", "skipped"]),
  priceSnapshotIds: z.array(text(160)).max(10_000),
  quotaSnapshotIds: z.array(text(160)).max(10_000),
  reconciliationIds: z.array(text(160)).max(10_000).default([]),
  errors: z.array(billingSyncError).max(100),
  sourceRevision: z.number().int().positive(),
  digest: billingSnapshotDigest,
})
const billingReconciliation = z.strictObject({
  id: text(160),
  sourceId: text(160),
  providerId: text(160),
  requestId: text(160).optional(),
  usageId: text(160).optional(),
  periodStart: z.number().int().nonnegative(),
  periodEnd: z.number().int().nonnegative(),
  expectedCostMicros: z.number().int().nonnegative().safe().optional(),
  billedCostMicros: z.number().int().nonnegative().safe().optional(),
  deltaMicros: z.number().safe().optional(),
  currency: text(16),
  usageCount: z.number().int().nonnegative().safe(),
  status: z.enum(["matched", "variance", "unavailable", "pending"]),
  sourceRevision: z.number().int().positive(),
  at: z.number().int().nonnegative(),
  digest: billingSnapshotDigest,
})
const billingBudgetAlert = z.strictObject({
  id: text(160),
  budgetId: text(160),
  sourceId: text(160).optional(),
  providerId: text(160).optional(),
  modelProfileId: text(160).optional(),
  status: z.enum(["normal", "warning", "critical", "exhausted", "unknown"]),
  usedMicros: z.number().int().nonnegative().safe().optional(),
  limitMicros: z.number().int().nonnegative().safe().optional(),
  remainingMicros: z.number().int().nonnegative().safe().optional(),
  thresholdMicros: z.number().int().nonnegative().safe().optional(),
  currency: text(16),
  at: z.number().int().nonnegative(),
  digest: billingSnapshotDigest,
})
const billingRefresh = z.strictObject({
  sourceId: text(160),
  idempotencyKey: text(240).optional(),
  at: z.number().int().nonnegative().optional(),
  priceSnapshots: z.array(billingPriceSnapshot).max(10_000).optional(),
  quotaSnapshots: z.array(billingQuotaSnapshot).max(10_000).optional(),
  reconciliations: z.array(billingReconciliation).max(10_000).optional(),
  errors: z.array(billingSyncError).max(100).optional(),
})
const healthEvent = z.strictObject({
  id: text(160),
  providerId: text(160),
  at: z.number().int().nonnegative(),
  status: z.enum(["healthy", "degraded", "down", "rate-limited"]),
  reason: text(240).optional(),
})
const routeCandidate = z.strictObject({ modelProfileId: text(160), providerId: text(160) })
const routingGroupRequirements = z.strictObject({
  contextWindow: z.number().int().positive().optional(),
  maxOutputTokens: z.number().int().positive().optional(),
  toolCalls: z.boolean().optional(),
  images: z.boolean().optional(),
  reasoning: z.boolean().optional(),
  streaming: z.boolean().optional(),
  structuredOutput: z.boolean().optional(),
})
const routingGroup = z.strictObject({
  id: text(160),
  displayName: text(240),
  candidates: z.array(routeCandidate).min(1).max(200),
  requirements: routingGroupRequirements.optional(),
  timeoutMs: z
    .number()
    .int()
    .positive()
    .max(10 * 60 * 1_000)
    .optional(),
  maxRetries: z.number().int().nonnegative().max(20).optional(),
  fallbackPolicy: z.enum(["ordered", "fail-fast"]),
  revision: z.number().int().positive(),
  updatedAt: z.number().int().nonnegative(),
})
const adapter = z.strictObject({
  id: text(160),
  displayName: text(240),
  kind: z.enum(["chat", "opencode", "acp", "external", "local"]),
  protocol: z.enum(["openai-compatible", "openai-responses", "anthropic", "google", "local", "opencode"]),
  runtimeVersion: text(160),
  routingGroupId: text(160).optional(),
  status: z.enum(["available", "needs-auth", "unknown", "disabled"]),
  revision: z.number().int().positive(),
  updatedAt: z.number().int().nonnegative(),
})
const route = z.strictObject({
  id: text(160),
  taskId: text(160).optional(),
  agentProfileId: text(160).optional(),
  routingGroupId: text(160).optional(),
  routingGroupRevision: z.number().int().positive().optional(),
  adapterId: text(160).optional(),
  requestedModelProfileId: text(160).optional(),
  selected: routeCandidate.optional(),
  status: z.enum(["selected", "unavailable"]),
  attempts: z
    .array(
      z.strictObject({
        candidate: routeCandidate,
        status: z.enum([
          "selected",
          "capability-mismatch",
          "needs-auth",
          "quota-exhausted",
          "provider-down",
          "budget-exceeded",
          "budget-unknown",
        ]),
        reason: text(240).optional(),
      }),
    )
    .max(200),
  budget: z
    .strictObject({
      allowed: z.boolean(),
      reason: z.enum(["within-budget", "budget-exceeded", "budget-unknown", "budget-exhausted"]),
      remainingMicros: z.number().int().nonnegative().safe().optional(),
      budgetId: text(160).optional(),
    })
    .optional(),
  at: z.number().int().nonnegative(),
})
const stateSchema = z.strictObject({
  version: z.literal(1),
  providers: z.array(provider).max(1_000),
  models: z.array(model).max(10_000),
  agents: z.array(agent).max(2_000),
  policies: z.array(policy).max(10_000),
  routingGroups: z.array(routingGroup).max(2_000).default([]),
  adapters: z.array(adapter).max(2_000).default([]),
  requests: z.array(request).max(100_000),
  usage: z.array(usage).max(200_000).default([]),
  pricings: z.array(pricing).max(100_000).default([]),
  budgets: z.array(budget).max(100_000).default([]),
  settlements: z.array(settlement).max(200_000).default([]),
  billingSources: z.array(billingSource).max(10_000).default([]),
  billingPriceSnapshots: z.array(billingPriceSnapshot).max(200_000).default([]),
  billingQuotaSnapshots: z.array(billingQuotaSnapshot).max(200_000).default([]),
  billingSyncs: z.array(billingSync).max(100_000).default([]),
  billingReconciliations: z.array(billingReconciliation).max(100_000).default([]),
  billingBudgetAlerts: z.array(billingBudgetAlert).max(100_000).default([]),
  healthEvents: z.array(healthEvent).max(100_000).default([]),
  routes: z.array(route).max(100_000).default([]),
})
const unsafe =
  /(?:password|passwd|token|secret|bearer|api[_-]?key|credential|[a-z]:[\\/]|(?:^|[\\/])Users[\\/]|(?:^|[\\/])home[\\/])/iu
const safe = (value: string): void => {
  if (!value.trim() || value.length > 4_000 || unsafe.test(value))
    throw new Error("Model access contains sensitive material")
}
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex")
const requestTransitions: Record<ModelRequestRecord["status"], readonly ModelRequestRecord["status"][]> = {
  pending: ["pending", "running", "blocked", "failed", "cancelled", "completed"],
  running: ["running", "completed", "failed", "cancelled"],
  completed: ["completed"],
  failed: ["failed"],
  cancelled: ["cancelled"],
  blocked: ["blocked", "running", "failed", "cancelled"],
}
const glob = (pattern: string, value: string) => {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/gu, "\\$&").replaceAll("*", ".*")
  return new RegExp(`^${escaped}$`, "u").test(value)
}

export interface ModelAccessStore {
  read(): Promise<ModelAccessState>
  write(state: ModelAccessState): Promise<void>
}
export function modelAccessFiles(profile: string): ModelAccessStore {
  const file = path.join(profile, "xingchao-model-access.json")
  return {
    async read() {
      try {
        const info = await stat(file)
        if (!info.isFile() || info.size > 64 * 1024 * 1024) throw new Error("storage")
        return stateSchema.parse(JSON.parse(await readFile(file, "utf8")))
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT")
          return {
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
        throw new Error("storage")
      }
    },
    async write(state) {
      await atomicWriteText(file, JSON.stringify(stateSchema.parse(state)) + "\n", { mode: 0o600 })
    },
  }
}

export class ModelAccessManager {
  public readonly changed = new ServiceEvent<{ kind: string; id?: string }>()
  #state: ModelAccessState | null = null
  #init: Promise<void> | null = null
  #queue: Promise<unknown> = Promise.resolve()
  readonly #store: ModelAccessStore
  readonly #billingSourceAdapter?: BillingSourceAdapter
  readonly #routeEventSink?: ModelRouteEventSink
  public constructor(
    store: ModelAccessStore,
    options: { billingSourceAdapter?: BillingSourceAdapter; routeEventSink?: ModelRouteEventSink } = {},
  ) {
    this.#store = store
    this.#billingSourceAdapter = options.billingSourceAdapter
    this.#routeEventSink = options.routeEventSink
  }
  async #ensure() {
    if (!this.#init)
      this.#init = this.#store.read().then(
        (value) =>
          void (this.#state = {
            ...value,
            pricings: value.pricings ?? [],
            budgets: value.budgets ?? [],
            settlements: value.settlements ?? [],
            billingSources: value.billingSources ?? [],
            billingPriceSnapshots: value.billingPriceSnapshots ?? [],
            billingQuotaSnapshots: value.billingQuotaSnapshots ?? [],
            billingSyncs: value.billingSyncs ?? [],
            billingReconciliations: value.billingReconciliations ?? [],
            billingBudgetAlerts: value.billingBudgetAlerts ?? [],
            routingGroups: value.routingGroups ?? [],
            adapters: value.adapters ?? [],
          }),
      )
    await this.#init
  }
  async #mutate<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.#queue.then(operation, operation)
    this.#queue = next.then(
      () => undefined,
      () => undefined,
    )
    return next
  }
  async #save(kind: string, id?: string) {
    await this.#store.write(this.#state!)
    this.changed.emit({ kind, ...(id ? { id } : {}) })
  }
  public async state() {
    await this.#ensure()
    return structuredClone(this.#state!)
  }
  public async listProviders() {
    await this.#ensure()
    return structuredClone(this.#state!.providers)
  }
  public async listModels() {
    await this.#ensure()
    return structuredClone(this.#state!.models)
  }
  public async listAgents() {
    await this.#ensure()
    return structuredClone(this.#state!.agents)
  }
  public async listPolicies() {
    await this.#ensure()
    return structuredClone(this.#state!.policies)
  }
  public async listRoutingGroups() {
    await this.#ensure()
    return structuredClone(this.#state!.routingGroups)
  }
  public async listAdapters() {
    await this.#ensure()
    return structuredClone(this.#state!.adapters)
  }
  public async listRequests(taskId?: string) {
    await this.#ensure()
    return structuredClone(this.#state!.requests.filter((item) => !taskId || item.taskId === taskId))
  }
  public async listUsage(taskId?: string) {
    await this.#ensure()
    return structuredClone(this.#state!.usage.filter((item) => !taskId || item.taskId === taskId))
  }
  public async listPricings(providerId?: string, modelProfileId?: string) {
    await this.#ensure()
    return structuredClone(
      this.#state!.pricings.filter(
        (item) =>
          (!providerId || item.providerId === providerId) &&
          (!modelProfileId || item.modelProfileId === modelProfileId),
      ),
    )
  }
  public async listBudgets(providerId?: string, modelProfileId?: string, taskId?: string) {
    await this.#ensure()
    return structuredClone(
      this.#state!.budgets.filter(
        (item) =>
          (!providerId || item.providerId === providerId) &&
          (!modelProfileId || item.modelProfileId === modelProfileId) &&
          (!taskId || item.taskId === taskId),
      ),
    )
  }
  public async listSettlements(taskId?: string, requestId?: string) {
    await this.#ensure()
    const usageIds = taskId
      ? new Set(this.#state!.usage.filter((item) => item.taskId === taskId).map((item) => item.id))
      : undefined
    return structuredClone(
      this.#state!.settlements.filter(
        (item) => (!requestId || item.requestId === requestId) && (!usageIds || usageIds.has(item.usageId)),
      ),
    )
  }
  public async listBillingSources(providerId?: string) {
    await this.#ensure()
    return structuredClone(this.#state!.billingSources.filter((item) => !providerId || item.providerId === providerId))
  }
  public async listBillingPriceSnapshots(sourceId?: string, providerId?: string) {
    await this.#ensure()
    return structuredClone(
      this.#state!.billingPriceSnapshots.filter(
        (item) => (!sourceId || item.sourceId === sourceId) && (!providerId || item.providerId === providerId),
      ),
    )
  }
  public async listBillingQuotaSnapshots(sourceId?: string, providerId?: string) {
    await this.#ensure()
    return structuredClone(
      this.#state!.billingQuotaSnapshots.filter(
        (item) => (!sourceId || item.sourceId === sourceId) && (!providerId || item.providerId === providerId),
      ),
    )
  }
  public async listBillingSyncs(sourceId?: string, providerId?: string) {
    await this.#ensure()
    return structuredClone(
      this.#state!.billingSyncs.filter(
        (item) => (!sourceId || item.sourceId === sourceId) && (!providerId || item.providerId === providerId),
      ),
    )
  }
  public async listBillingReconciliations(providerId?: string, requestId?: string) {
    await this.#ensure()
    return structuredClone(
      this.#state!.billingReconciliations.filter(
        (item) => (!providerId || item.providerId === providerId) && (!requestId || item.requestId === requestId),
      ),
    )
  }
  public async listBillingBudgetAlerts(budgetId?: string, status?: BillingBudgetAlert["status"]) {
    await this.#ensure()
    return structuredClone(
      this.#state!.billingBudgetAlerts.filter(
        (item) => (!budgetId || item.budgetId === budgetId) && (!status || item.status === status),
      ),
    )
  }
  public async listHealthEvents(providerId?: string) {
    await this.#ensure()
    return structuredClone(this.#state!.healthEvents.filter((item) => !providerId || item.providerId === providerId))
  }
  public async listRoutes(taskId?: string) {
    await this.#ensure()
    return structuredClone(this.#state!.routes.filter((item) => !taskId || item.taskId === taskId))
  }
  public async upsertProvider(value: ProviderProfile) {
    return this.#upsert("providers", provider.parse(value), value.id)
  }
  public async upsertModel(value: ModelProfile) {
    return this.#upsert("models", model.parse(value), value.id)
  }
  public async upsertAgent(value: AgentProfile) {
    return this.#upsert("agents", agent.parse(value), value.id)
  }
  public async upsertPolicy(value: PolicyRule) {
    return this.#upsert("policies", policy.parse(value), value.id)
  }
  public async upsertRoutingGroup(value: RoutingGroup) {
    const parsed = routingGroup.parse(value)
    for (const item of [
      parsed.id,
      parsed.displayName,
      ...parsed.candidates.flatMap((candidate) => [candidate.providerId, candidate.modelProfileId]),
    ])
      safe(item)
    return this.#upsert("routingGroups", parsed, parsed.id)
  }
  public async upsertAdapter(value: ModelAdapterProfile) {
    const parsed = adapter.parse(value)
    for (const item of [parsed.id, parsed.displayName, parsed.runtimeVersion, parsed.routingGroupId])
      if (item) safe(item)
    return this.#upsert("adapters", parsed, parsed.id)
  }
  public async upsertBillingSource(value: BillingSourceProfile) {
    const parsed = billingSource.parse(value)
    for (const item of [parsed.id, parsed.providerId, parsed.displayName]) safe(item)
    if (parsed.credentialRef) safe(parsed.credentialRef)
    if (parsed.endpoint) {
      const endpoint = new URL(parsed.endpoint)
      if (endpoint.protocol !== "https:" && endpoint.protocol !== "http:")
        throw new Error("Billing source endpoint protocol is invalid")
      if (endpoint.username || endpoint.password)
        throw new Error("Billing source endpoint must not contain credentials")
    }
    return this.#upsert("billingSources", parsed, parsed.id)
  }
  public async upsertPricing(value: ProviderPricing) {
    const parsed = pricing.parse(value)
    for (const item of [parsed.id, parsed.providerId, parsed.modelProfileId, parsed.currency, parsed.source])
      if (item) safe(item)
    if (parsed.expiresAt !== undefined && parsed.expiresAt <= parsed.effectiveAt)
      throw new Error("Pricing expiresAt must be after effectiveAt")
    return this.#upsert("pricings", parsed, parsed.id)
  }
  public async upsertBudget(value: QuotaBudget) {
    const parsed = budget.parse(value)
    for (const item of [
      parsed.id,
      parsed.providerId,
      parsed.modelProfileId,
      parsed.taskId,
      parsed.currency,
      parsed.source,
    ])
      if (item) safe(item)
    if (parsed.scope === "provider" && !parsed.providerId) throw new Error("Provider budget requires providerId")
    if (parsed.scope === "model" && !parsed.modelProfileId) throw new Error("Model budget requires modelProfileId")
    if (parsed.scope === "task" && !parsed.taskId) throw new Error("Task budget requires taskId")
    return this.#upsert("budgets", parsed, parsed.id)
  }
  #billingAlertStatus(limitMicros: number | undefined, usedMicros: number): BillingBudgetAlert["status"] {
    if (limitMicros === undefined) return "unknown"
    if (usedMicros >= limitMicros) return "exhausted"
    if (usedMicros * 100 >= limitMicros * 90) return "critical"
    if (usedMicros * 100 >= limitMicros * 80) return "warning"
    return "normal"
  }
  public async refreshBilling(input: BillingRefreshInput): Promise<BillingSyncResult> {
    return this.#mutate(async () => {
      await this.#ensure()
      const parsed = billingRefresh.parse(input)
      safe(parsed.sourceId)
      if (parsed.idempotencyKey) safe(parsed.idempotencyKey)
      const source = this.#state!.billingSources.find((item) => item.id === parsed.sourceId)
      if (!source) throw new Error("Billing source not found")
      const at = parsed.at ?? Date.now()
      const idempotencyKey =
        parsed.idempotencyKey ??
        hash({
          sourceId: parsed.sourceId,
          priceSnapshots: parsed.priceSnapshots ?? [],
          quotaSnapshots: parsed.quotaSnapshots ?? [],
          reconciliations: parsed.reconciliations ?? [],
          errors: parsed.errors ?? [],
        })
      const existing = this.#state!.billingSyncs.find(
        (item) => item.sourceId === source.id && item.idempotencyKey === idempotencyKey,
      )
      if (existing) return structuredClone(existing)
      let resolved = parsed
      if (
        this.#billingSourceAdapter &&
        !parsed.priceSnapshots?.length &&
        !parsed.quotaSnapshots?.length &&
        !parsed.reconciliations?.length &&
        !parsed.errors?.length
      ) {
        try {
          const result = await this.#billingSourceAdapter(structuredClone(source), structuredClone(parsed))
          resolved = billingRefresh.parse({ ...parsed, ...result })
        } catch {
          resolved = billingRefresh.parse({
            ...parsed,
            errors: [
              {
                code: "source-adapter-failed",
                message: "Billing source adapter failed without exposing provider details",
                at,
                retryable: true,
              },
            ],
          })
        }
      }
      const errors = (resolved.errors ?? []).map((item) => billingSyncError.parse(item))
      for (const item of errors) {
        safe(item.code)
        safe(item.message)
      }
      const prices = resolved.priceSnapshots ?? []
      const quotas = resolved.quotaSnapshots ?? []
      const reconciliations = resolved.reconciliations ?? []
      const validatePrice = (item: BillingPriceSnapshot) => {
        if (item.sourceId !== source.id || item.providerId !== source.providerId)
          throw new Error("Billing price snapshot source mismatch")
        safe(item.id)
        if (item.modelProfileId) safe(item.modelProfileId)
      }
      const validateQuota = (item: BillingQuotaSnapshot) => {
        if (item.sourceId !== source.id || (item.providerId && item.providerId !== source.providerId))
          throw new Error("Billing quota snapshot source mismatch")
        safe(item.id)
        if (item.budgetId) safe(item.budgetId)
        if (item.modelProfileId) safe(item.modelProfileId)
        if (item.taskId) safe(item.taskId)
      }
      for (const item of prices) validatePrice(item)
      for (const item of quotas) validateQuota(item)
      for (const item of reconciliations) {
        if (item.sourceId !== source.id || item.providerId !== source.providerId)
          throw new Error("Billing reconciliation source mismatch")
        safe(item.id)
        if (item.requestId) safe(item.requestId)
        if (item.usageId) safe(item.usageId)
      }
      const duplicatePriceIds = new Set<string>()
      const duplicateQuotaIds = new Set<string>()
      for (const item of prices) {
        if (duplicatePriceIds.has(item.id)) throw new Error("Duplicate billing price snapshot")
        duplicatePriceIds.add(item.id)
        const prior = this.#state!.billingPriceSnapshots.find((candidate) => candidate.id === item.id)
        if (prior && prior.digest !== item.digest) throw new Error("Billing price snapshot identity changed")
      }
      for (const item of quotas) {
        if (duplicateQuotaIds.has(item.id)) throw new Error("Duplicate billing quota snapshot")
        duplicateQuotaIds.add(item.id)
        const prior = this.#state!.billingQuotaSnapshots.find((candidate) => candidate.id === item.id)
        if (prior && prior.digest !== item.digest) throw new Error("Billing quota snapshot identity changed")
      }
      const reconciliationIds: string[] = []
      for (const item of reconciliations) {
        const prior = this.#state!.billingReconciliations.find((candidate) => candidate.id === item.id)
        if (prior && prior.digest !== item.digest) throw new Error("Billing reconciliation identity changed")
        if (!prior) this.#state!.billingReconciliations.push(structuredClone(item))
        reconciliationIds.push(item.id)
      }
      for (const item of prices) {
        const index = this.#state!.billingPriceSnapshots.findIndex((candidate) => candidate.id === item.id)
        if (index >= 0) this.#state!.billingPriceSnapshots[index] = structuredClone(item)
        else this.#state!.billingPriceSnapshots.push(structuredClone(item))
      }
      for (const item of quotas) {
        const index = this.#state!.billingQuotaSnapshots.findIndex((candidate) => candidate.id === item.id)
        if (index >= 0) this.#state!.billingQuotaSnapshots[index] = structuredClone(item)
        else this.#state!.billingQuotaSnapshots.push(structuredClone(item))
      }
      const usable = source.status === "available" || source.status === "degraded"
      const syncErrors = [...errors]
      if (!usable) {
        syncErrors.push({
          code: source.status === "needs-auth" ? "source-needs-auth" : "source-unavailable",
          message: "Billing source is not available for refresh",
          at,
          retryable: source.status !== "disabled",
        })
      }
      if (usable && !prices.length && !quotas.length && !reconciliations.length && !errors.length)
        syncErrors.push({
          code: "empty-response",
          message: "Billing source returned no snapshots",
          at,
          retryable: true,
        })
      const acceptedPrices = usable ? prices.filter((item) => item.status === "accepted") : []
      const acceptedQuotas = usable ? quotas.filter((item) => item.status === "accepted") : []
      for (const item of acceptedPrices) {
        const prior = this.#state!.billingPriceSnapshots.findIndex((candidate) => candidate.id === item.id)
        if (prior >= 0) this.#state!.billingPriceSnapshots[prior] = structuredClone(item)
        else this.#state!.billingPriceSnapshots.push(structuredClone(item))
        const pricing: ProviderPricing = {
          id: `pricing-${item.id}`,
          providerId: item.providerId,
          ...(item.modelProfileId ? { modelProfileId: item.modelProfileId } : {}),
          currency: item.currency,
          inputMicrosPerToken: item.inputMicrosPerToken,
          outputMicrosPerToken: item.outputMicrosPerToken,
          effectiveAt: item.effectiveAt,
          ...(item.expiresAt !== undefined ? { expiresAt: item.expiresAt } : {}),
          source: `billing:${source.id}`,
          revision: item.revision,
          status: item.status === "accepted" ? "active" : item.status === "superseded" ? "stale" : "unavailable",
          billingSourceId: source.id,
          snapshotId: item.id,
          capturedAt: item.capturedAt,
        }
        const priceIndex = this.#state!.pricings.findIndex((candidate) => candidate.id === pricing.id)
        if (priceIndex >= 0) this.#state!.pricings[priceIndex] = pricing
        else this.#state!.pricings.push(pricing)
      }
      for (const item of acceptedQuotas) {
        const prior = this.#state!.billingQuotaSnapshots.findIndex((candidate) => candidate.id === item.id)
        if (prior >= 0) this.#state!.billingQuotaSnapshots[prior] = structuredClone(item)
        else this.#state!.billingQuotaSnapshots.push(structuredClone(item))
        const budgetId = item.budgetId ?? `budget-${item.id}`
        const alertStatus = this.#billingAlertStatus(item.limitMicros, item.usedMicros)
        const quota: QuotaBudget = {
          id: budgetId,
          ...(item.providerId ? { providerId: item.providerId } : {}),
          ...(item.modelProfileId ? { modelProfileId: item.modelProfileId } : {}),
          ...(item.taskId ? { taskId: item.taskId } : {}),
          scope: item.scope,
          ...(item.limitMicros !== undefined ? { limitMicros: item.limitMicros } : {}),
          usedMicros: item.usedMicros,
          currency: item.currency,
          ...(item.resetAt !== undefined ? { resetAt: item.resetAt } : {}),
          status:
            item.status === "accepted" && item.limitMicros !== undefined
              ? item.usedMicros >= item.limitMicros
                ? "exhausted"
                : "available"
              : "unknown",
          source: `billing:${source.id}`,
          revision: item.revision,
          updatedAt: item.capturedAt,
          billingSourceId: source.id,
          snapshotId: item.id,
          alertStatus,
          alertUpdatedAt: item.capturedAt,
        }
        const budgetIndex = this.#state!.budgets.findIndex((candidate) => candidate.id === quota.id)
        if (budgetIndex >= 0) this.#state!.budgets[budgetIndex] = quota
        else this.#state!.budgets.push(quota)
        const alert: BillingBudgetAlert = {
          id: `alert-${item.id}`,
          budgetId,
          sourceId: source.id,
          ...(item.providerId ? { providerId: item.providerId } : {}),
          ...(item.modelProfileId ? { modelProfileId: item.modelProfileId } : {}),
          status: alertStatus,
          usedMicros: item.usedMicros,
          ...(item.limitMicros !== undefined ? { limitMicros: item.limitMicros } : {}),
          ...(item.limitMicros !== undefined
            ? { remainingMicros: Math.max(0, item.limitMicros - item.usedMicros) }
            : {}),
          ...(item.limitMicros !== undefined ? { thresholdMicros: Math.floor(item.limitMicros * 0.8) } : {}),
          currency: item.currency,
          at: item.capturedAt,
          digest: item.digest,
        }
        const alertIndex = this.#state!.billingBudgetAlerts.findIndex((candidate) => candidate.id === alert.id)
        if (alertIndex >= 0) this.#state!.billingBudgetAlerts[alertIndex] = alert
        else this.#state!.billingBudgetAlerts.push(alert)
      }
      const status =
        !usable || (!acceptedPrices.length && !acceptedQuotas.length && !reconciliations.length && syncErrors.length)
          ? "failed"
          : syncErrors.length
            ? "partial"
            : "succeeded"
      const result: BillingSyncResult = {
        id: `billing-sync-${hash({ sourceId: source.id, idempotencyKey }).slice(0, 24)}`,
        sourceId: source.id,
        providerId: source.providerId,
        idempotencyKey,
        startedAt: at,
        completedAt: at,
        status,
        priceSnapshotIds: acceptedPrices.map((item) => item.id),
        quotaSnapshotIds: acceptedQuotas.map((item) => item.id),
        reconciliationIds,
        errors: syncErrors,
        sourceRevision: source.revision,
        digest: hash({
          sourceId: source.id,
          idempotencyKey,
          status,
          acceptedPrices,
          acceptedQuotas,
          reconciliationIds,
          syncErrors,
        }),
      }
      this.#state!.billingSyncs.push(result)
      if (status === "succeeded" || status === "partial") source.lastSyncedAt = at
      await this.#save("billing-sync", result.id)
      return structuredClone(result)
    })
  }
  public async recordBillingReconciliation(value: BillingReconciliationRecord) {
    return this.#mutate(async () => {
      await this.#ensure()
      const parsed = billingReconciliation.parse(value)
      for (const item of [parsed.id, parsed.sourceId, parsed.providerId, parsed.requestId, parsed.usageId])
        if (item) safe(item)
      const source = this.#state!.billingSources.find((item) => item.id === parsed.sourceId)
      if (!source || source.providerId !== parsed.providerId) throw new Error("Billing reconciliation source mismatch")
      const existing = this.#state!.billingReconciliations.find((item) => item.id === parsed.id)
      if (existing) {
        if (existing.digest !== parsed.digest) throw new Error("Billing reconciliation identity changed")
        return structuredClone(existing)
      }
      this.#state!.billingReconciliations.push(structuredClone(parsed))
      await this.#save("billing-reconciliation", parsed.id)
      return structuredClone(parsed)
    })
  }
  async #upsert<
    K extends
      | "providers"
      | "models"
      | "agents"
      | "policies"
      | "routingGroups"
      | "adapters"
      | "pricings"
      | "budgets"
      | "billingSources",
  >(key: K, value: ModelAccessState[K][number], id: string) {
    return this.#mutate(async () => {
      await this.#ensure()
      const values = this.#state![key] as Array<typeof value>
      const index = values.findIndex((item) => item.id === id)
      if (index >= 0) values[index] = structuredClone(value)
      else values.push(structuredClone(value))
      await this.#save(key, id)
      return structuredClone(value)
    })
  }
  public async evaluate(action: string, resource: string, agentProfileId?: string): Promise<ModelAccessDecision> {
    await this.#ensure()
    safe(action)
    safe(resource)
    let selected: PolicyRule | undefined
    for (const rule of this.#state!.policies
      .filter((item) => !item.agentProfileId || item.agentProfileId === agentProfileId)
      .sort((a, b) => a.revision - b.revision))
      if (glob(rule.action, action) && glob(rule.resource, resource)) selected = rule
    return selected
      ? { effect: selected.effect, policyId: selected.id, revision: selected.revision }
      : { effect: "ask", revision: 0 }
  }
  public async recordRequest(value: ModelRequestRecord) {
    return this.#mutate(async () => {
      await this.#ensure()
      const parsed = request.parse(value)
      const adapter = parsed.adapterId
        ? this.#state!.adapters.find((item) => item.id === parsed.adapterId)
        : this.#state!.adapters.find((item) => item.id === parsed.agentProfileId)
      const group = parsed.routingGroupId
        ? this.#state!.routingGroups.find((item) => item.id === parsed.routingGroupId)
        : adapter?.routingGroupId
          ? this.#state!.routingGroups.find((item) => item.id === adapter.routingGroupId)
          : this.#state!.routingGroups.find((item) =>
              item.candidates.some(
                (candidate) =>
                  candidate.providerId === parsed.providerId && candidate.modelProfileId === parsed.modelProfileId,
              ),
            )
      const normalized: ModelRequestRecord = {
        ...parsed,
        ...(adapter ? { adapterId: adapter.id } : {}),
        ...(group ? { routingGroupId: group.id, routingGroupRevision: group.revision } : {}),
      }
      for (const item of [
        normalized.taskId,
        normalized.teamRunId,
        normalized.sessionId,
        normalized.agentProfileId,
        normalized.providerId,
        normalized.modelProfileId,
        normalized.adapterId,
        normalized.routingGroupId,
        normalized.errorCode,
      ])
        if (item) safe(item)
      const existingIndex = this.#state!.requests.findIndex((item) => item.id === normalized.id)
      const existing = existingIndex >= 0 ? this.#state!.requests[existingIndex] : undefined
      if (existing) {
        if (!requestTransitions[existing.status].includes(normalized.status))
          throw new Error(`Invalid model request transition ${existing.status} -> ${normalized.status}`)
        if (
          existing.taskId !== normalized.taskId ||
          existing.teamRunId !== normalized.teamRunId ||
          existing.sessionId !== normalized.sessionId ||
          existing.agentProfileId !== normalized.agentProfileId ||
          existing.providerId !== normalized.providerId ||
          existing.modelProfileId !== normalized.modelProfileId ||
          existing.inputDigest !== normalized.inputDigest
        )
          throw new Error("Model request identity changed")
        this.#state!.requests[existingIndex] = structuredClone({ ...existing, ...normalized })
      } else this.#state!.requests.push(structuredClone(normalized))
      if (this.#state!.requests.length > 100_000)
        this.#state!.requests.splice(0, this.#state!.requests.length - 100_000)
      await this.#save("request", normalized.id)
      return structuredClone(existing ? this.#state!.requests[existingIndex] : normalized)
    })
  }
  #budgetCheck(
    providerId: string,
    modelProfileId: string,
    estimatedCostMicros: number,
    taskId?: string,
    currency = "USD",
  ): QuotaBudgetCheck {
    const candidates = this.#state!.budgets
      .filter((item) => {
        if (item.currency !== currency || item.status === "unknown") return false
        if (item.scope === "provider") return item.providerId === providerId
        if (item.scope === "model") return item.modelProfileId === modelProfileId
        if (item.scope === "task") return item.taskId === taskId
        return true
      })
      .sort((a, b) => {
        const rank = (value: QuotaBudget) =>
          value.scope === "task" ? 4 : value.scope === "model" ? 3 : value.scope === "provider" ? 2 : 1
        return rank(b) - rank(a)
      })
    if (!candidates.length) return { allowed: true, reason: "within-budget" }
    for (const item of candidates) {
      if (item.resetAt !== undefined && item.resetAt <= Date.now()) continue
      if (item.status === "exhausted")
        return { allowed: false, reason: "budget-exhausted", remainingMicros: 0, budgetId: item.id }
      if (item.limitMicros === undefined) return { allowed: false, reason: "budget-unknown", budgetId: item.id }
      const remaining = item.limitMicros - item.usedMicros
      if (remaining < estimatedCostMicros)
        return { allowed: false, reason: "budget-exceeded", remainingMicros: Math.max(0, remaining), budgetId: item.id }
      return { allowed: true, reason: "within-budget", remainingMicros: remaining, budgetId: item.id }
    }
    return { allowed: true, reason: "within-budget" }
  }
  public async checkBudget(input: {
    providerId: string
    modelProfileId: string
    estimatedCostMicros: number
    taskId?: string
    currency?: string
  }): Promise<QuotaBudgetCheck> {
    await this.#ensure()
    const parsed = z
      .strictObject({
        providerId: text(160),
        modelProfileId: text(160),
        estimatedCostMicros: z.number().int().nonnegative().safe(),
        taskId: text(160).optional(),
        currency: text(16).optional(),
      })
      .parse(input)
    safe(parsed.providerId)
    safe(parsed.modelProfileId)
    if (parsed.taskId) safe(parsed.taskId)
    return this.#budgetCheck(
      parsed.providerId,
      parsed.modelProfileId,
      parsed.estimatedCostMicros,
      parsed.taskId,
      parsed.currency ?? "USD",
    )
  }
  #pricingFor(usageRecord: ModelUsageRecord, pricingId?: string) {
    const matches = this.#state!.pricings.filter(
      (item) =>
        item.providerId === usageRecord.providerId &&
        (!item.modelProfileId || item.modelProfileId === usageRecord.modelProfileId) &&
        (!pricingId || item.id === pricingId),
    )
    return matches
      .filter(
        (item) =>
          item.status === "active" &&
          item.effectiveAt <= usageRecord.at &&
          (item.expiresAt === undefined || item.expiresAt > usageRecord.at),
      )
      .sort((a, b) => b.effectiveAt - a.effectiveAt || b.revision - a.revision)[0]
  }
  #settlementIdentity(existing: CostSettlement, value: CostSettlement) {
    if (
      existing.requestId !== value.requestId ||
      existing.usageId !== value.usageId ||
      existing.providerId !== value.providerId ||
      existing.modelProfileId !== value.modelProfileId
    )
      throw new Error("Cost settlement identity changed")
  }
  #costMicros(tokens: number, rate: number) {
    const value = BigInt(tokens) * BigInt(rate)
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("Cost settlement exceeds safe integer range")
    return Number(value)
  }
  #persistSettlement(parsed: CostSettlement, usageRecord: ModelUsageRecord) {
    const byUsage = this.#state!.settlements.find((item) => item.usageId === parsed.usageId)
    if (byUsage) {
      this.#settlementIdentity(byUsage, parsed)
      return byUsage
    }
    const byRequest = this.#state!.settlements.find((item) => item.requestId === parsed.requestId)
    if (byRequest) {
      this.#settlementIdentity(byRequest, parsed)
      return byRequest
    }
    const byId = this.#state!.settlements.find((item) => item.id === parsed.id)
    if (byId) {
      this.#settlementIdentity(byId, parsed)
      return byId
    }
    this.#state!.settlements.push(structuredClone(parsed))
    const usageIndex = this.#state!.usage.findIndex((item) => item.id === usageRecord.id)
    if (usageIndex >= 0) {
      this.#state!.usage[usageIndex] = structuredClone({
        ...usageRecord,
        ...(parsed.status === "settled"
          ? { status: "settled" as const, costMicros: parsed.totalCostMicros ?? usageRecord.costMicros }
          : {}),
        settlementId: parsed.id,
        source: parsed.source,
      })
    }
    return parsed
  }
  public async settleUsage(input: SettleUsageInput): Promise<CostSettlement> {
    return this.#mutate(async () => {
      await this.#ensure()
      const parsedInput = z
        .strictObject({
          usageId: text(160),
          pricingId: text(160).optional(),
          source: text(240).optional(),
          at: z.number().int().nonnegative().optional(),
        })
        .parse(input)
      safe(parsedInput.usageId)
      if (parsedInput.pricingId) safe(parsedInput.pricingId)
      if (parsedInput.source) safe(parsedInput.source)
      const usageRecord = this.#state!.usage.find((item) => item.id === parsedInput.usageId)
      if (!usageRecord) throw new Error("Usage record not found")
      const existing = this.#state!.settlements.find((item) => item.usageId === usageRecord.id)
      if (existing) return structuredClone(existing)
      const source = parsedInput.source ?? usageRecord.source ?? "provider-usage"
      const finish = async (value: CostSettlement) => {
        const result = this.#persistSettlement(value, usageRecord)
        await this.#save("settlement", result.id)
        return structuredClone(result)
      }
      const base: CostSettlement = {
        id: `settlement-${usageRecord.id}`,
        requestId: usageRecord.requestId,
        usageId: usageRecord.id,
        providerId: usageRecord.providerId,
        modelProfileId: usageRecord.modelProfileId,
        ...(usageRecord.inputTokens !== undefined ? { inputTokens: usageRecord.inputTokens } : {}),
        ...(usageRecord.outputTokens !== undefined ? { outputTokens: usageRecord.outputTokens } : {}),
        currency: usageRecord.currency,
        status: "unavailable",
        source,
        ...(parsedInput.at !== undefined ? { settledAt: parsedInput.at } : {}),
      }
      const provider = this.#state!.providers.find((item) => item.id === usageRecord.providerId)
      const model = this.#state!.models.find((item) => item.id === usageRecord.modelProfileId)
      if (!provider || !model || provider.status !== "available" || model.status !== "available")
        return finish({ ...base, errorCode: "provider-or-model-unavailable" })
      if (usageRecord.inputTokens === undefined || usageRecord.outputTokens === undefined)
        return finish({ ...base, errorCode: "usage-token-missing" })
      if (usageRecord.status === "rejected") return finish({ ...base, status: "rejected", errorCode: "usage-rejected" })
      const selectedPricing = this.#pricingFor(usageRecord, parsedInput.pricingId)
      if (!selectedPricing) return finish({ ...base, errorCode: "price-unavailable" })
      if (selectedPricing.currency !== usageRecord.currency)
        return finish({ ...base, pricingId: selectedPricing.id, errorCode: "currency-mismatch" })
      const inputCostMicros = this.#costMicros(usageRecord.inputTokens, selectedPricing.inputMicrosPerToken)
      const outputCostMicros = this.#costMicros(usageRecord.outputTokens, selectedPricing.outputMicrosPerToken)
      const totalCostMicros = inputCostMicros + outputCostMicros
      if (!Number.isSafeInteger(totalCostMicros)) throw new Error("Cost settlement exceeds safe integer range")
      const budget = this.#budgetCheck(
        usageRecord.providerId,
        usageRecord.modelProfileId,
        totalCostMicros,
        usageRecord.taskId,
        usageRecord.currency,
      )
      if (!budget.allowed) {
        return finish({
          ...base,
          pricingId: selectedPricing.id,
          inputCostMicros,
          outputCostMicros,
          totalCostMicros,
          status: "rejected",
          errorCode: budget.reason,
          ...(budget.budgetId ? { budgetId: budget.budgetId } : {}),
        })
      }
      if (budget.budgetId) {
        const budgetRecord = this.#state!.budgets.find((item) => item.id === budget.budgetId)
        if (budgetRecord && budgetRecord.limitMicros !== undefined) {
          budgetRecord.usedMicros += totalCostMicros
          if (budgetRecord.usedMicros >= budgetRecord.limitMicros) budgetRecord.status = "exhausted"
          budgetRecord.updatedAt = parsedInput.at ?? Date.now()
        }
      }
      const settled = {
        ...base,
        pricingId: selectedPricing.id,
        inputCostMicros,
        outputCostMicros,
        totalCostMicros,
        status: "settled" as const,
        settledAt: parsedInput.at ?? Date.now(),
        ...(budget.budgetId ? { budgetId: budget.budgetId } : {}),
      }
      const result = this.#persistSettlement(settled, usageRecord)
      await this.#save("settlement", result.id)
      return structuredClone(result)
    })
  }
  public async recordSettlement(value: CostSettlement) {
    return this.#mutate(async () => {
      await this.#ensure()
      const parsed = settlement.parse(value)
      for (const item of [
        parsed.id,
        parsed.requestId,
        parsed.usageId,
        parsed.providerId,
        parsed.modelProfileId,
        parsed.pricingId,
        parsed.source,
        parsed.errorCode,
        parsed.budgetId,
      ])
        if (item) safe(item)
      const usageRecord = this.#state!.usage.find((item) => item.id === parsed.usageId)
      if (!usageRecord) throw new Error("Usage record not found")
      if (
        usageRecord.requestId !== parsed.requestId ||
        usageRecord.providerId !== parsed.providerId ||
        usageRecord.modelProfileId !== parsed.modelProfileId
      )
        throw new Error("Cost settlement does not match usage")
      const existing = this.#state!.settlements.find(
        (item) => item.id === parsed.id || item.usageId === parsed.usageId || item.requestId === parsed.requestId,
      )
      if (existing) {
        this.#settlementIdentity(existing, parsed)
        return structuredClone(existing)
      }
      if (parsed.status === "settled") {
        if (parsed.inputTokens === undefined || parsed.outputTokens === undefined || !parsed.pricingId)
          throw new Error("Settled cost requires usage tokens and pricingId")
        if (
          usageRecord.inputTokens !== parsed.inputTokens ||
          usageRecord.outputTokens !== parsed.outputTokens ||
          usageRecord.currency !== parsed.currency
        )
          throw new Error("Settlement tokens or currency do not match usage")
        const provider = this.#state!.providers.find((item) => item.id === parsed.providerId)
        const model = this.#state!.models.find((item) => item.id === parsed.modelProfileId)
        if (!provider || !model || provider.status !== "available" || model.status !== "available")
          throw new Error("Cannot settle unavailable provider or model")
        const price = this.#state!.pricings.find((item) => item.id === parsed.pricingId)
        if (
          !price ||
          price.providerId !== parsed.providerId ||
          (price.modelProfileId && price.modelProfileId !== parsed.modelProfileId)
        )
          throw new Error("Settlement pricing not found")
        if (price.currency !== parsed.currency) throw new Error("Settlement currency does not match pricing")
        const inputCostMicros = this.#costMicros(parsed.inputTokens, price.inputMicrosPerToken)
        const outputCostMicros = this.#costMicros(parsed.outputTokens, price.outputMicrosPerToken)
        if (
          parsed.inputCostMicros !== inputCostMicros ||
          parsed.outputCostMicros !== outputCostMicros ||
          parsed.totalCostMicros !== inputCostMicros + outputCostMicros
        )
          throw new Error("Settlement cost does not match pricing")
        const budget = this.#budgetCheck(
          parsed.providerId,
          parsed.modelProfileId,
          parsed.totalCostMicros,
          usageRecord.taskId,
          parsed.currency,
        )
        if (!budget.allowed) throw new Error(`Settlement rejected by ${budget.reason}`)
        if (budget.budgetId) {
          const budgetRecord = this.#state!.budgets.find((item) => item.id === budget.budgetId)
          if (budgetRecord && budgetRecord.limitMicros !== undefined) {
            budgetRecord.usedMicros += parsed.totalCostMicros
            if (budgetRecord.usedMicros >= budgetRecord.limitMicros) budgetRecord.status = "exhausted"
            budgetRecord.updatedAt = parsed.settledAt ?? Date.now()
          }
        }
      }
      const result = this.#persistSettlement(parsed, usageRecord)
      await this.#save("settlement", result.id)
      return structuredClone(result)
    })
  }
  public async recordUsage(value: ModelUsageRecord) {
    return this.#mutate(async () => {
      await this.#ensure()
      const parsed = usage.parse(value)
      for (const item of [
        parsed.id,
        parsed.requestId,
        parsed.taskId,
        parsed.providerId,
        parsed.modelProfileId,
        parsed.settlementId,
        parsed.source,
      ])
        if (item) safe(item)
      const hasSettledSettlement = this.#state!.settlements.some(
        (item) => item.usageId === parsed.id && item.status === "settled" && item.totalCostMicros !== undefined,
      )
      const normalized =
        parsed.status === "settled" && !hasSettledSettlement ? { ...parsed, status: "estimated" as const } : parsed
      const index = this.#state!.usage.findIndex((item) => item.id === parsed.id)
      if (index >= 0) this.#state!.usage[index] = structuredClone(normalized)
      else this.#state!.usage.push(structuredClone(normalized))
      await this.#save("usage", parsed.id)
      return structuredClone(normalized)
    })
  }
  public async recordHealth(value: ProviderHealthEvent) {
    return this.#mutate(async () => {
      await this.#ensure()
      const parsed = healthEvent.parse(value)
      safe(parsed.providerId)
      if (parsed.reason) safe(parsed.reason)
      this.#state!.healthEvents.push(structuredClone(parsed))
      const provider = this.#state!.providers.find((item) => item.id === parsed.providerId)
      if (provider) provider.health = parsed.status
      await this.#save("health", parsed.providerId)
      return structuredClone(parsed)
    })
  }
  public async route(input: {
    taskId?: string
    agentProfileId?: string
    requestedModelProfileId?: string
    routingGroupId?: string
    adapterId?: string
    candidates?: ModelRouteCandidate[]
    estimatedCostMicros?: number
    currency?: string
  }): Promise<ModelRouteDecision> {
    return this.#mutate(async () => {
      await this.#ensure()
      if (input.taskId) safe(input.taskId)
      if (input.agentProfileId) safe(input.agentProfileId)
      if (input.requestedModelProfileId) safe(input.requestedModelProfileId)
      if (input.routingGroupId) safe(input.routingGroupId)
      if (input.adapterId) safe(input.adapterId)
      if (input.currency) safe(input.currency)
      if (
        input.estimatedCostMicros !== undefined &&
        (!Number.isSafeInteger(input.estimatedCostMicros) || input.estimatedCostMicros < 0)
      )
        throw new Error("Route estimated cost must be a non-negative integer")
      const group = input.routingGroupId
        ? this.#state!.routingGroups.find((item) => item.id === input.routingGroupId)
        : undefined
      const selectedAdapter = input.adapterId
        ? this.#state!.adapters.find((item) => item.id === input.adapterId)
        : undefined
      const adapterUnavailable = Boolean(
        input.adapterId && (!selectedAdapter || selectedAdapter.status !== "available"),
      )
      const candidates = input.candidates?.length
        ? input.candidates
        : adapterUnavailable
          ? []
          : input.routingGroupId
            ? (group?.candidates ?? [])
            : input.requestedModelProfileId
              ? this.#state!.models
                  .filter((item) => item.id === input.requestedModelProfileId)
                  .map((item) => ({ modelProfileId: item.id, providerId: item.providerId }))
              : [...this.#state!.models]
                  .sort(
                    (a, b) =>
                      (this.#state!.providers.find((p) => p.id === a.providerId)?.priority ?? 0) -
                      (this.#state!.providers.find((p) => p.id === b.providerId)?.priority ?? 0),
                  )
                  .map((item) => ({ modelProfileId: item.id, providerId: item.providerId }))
      const attempts: ModelRouteDecision["attempts"] = []
      let selected: ModelRouteCandidate | undefined
      let selectedBudget: QuotaBudgetCheck | undefined
      for (const candidate of candidates) {
        safe(candidate.providerId)
        safe(candidate.modelProfileId)
        const model = this.#state!.models.find((item) => item.id === candidate.modelProfileId)
        const provider = this.#state!.providers.find((item) => item.id === candidate.providerId)
        if (!model || !provider) {
          attempts.push({ candidate, status: "capability-mismatch", reason: "model-or-provider-not-found" })
          if (group?.fallbackPolicy === "fail-fast") break
          continue
        }
        if (provider.status === "needs-auth" || model.status === "needs-auth") {
          attempts.push({ candidate, status: "needs-auth", reason: "authentication-required" })
          if (group?.fallbackPolicy === "fail-fast") break
          continue
        }
        if (provider.health === "down") {
          attempts.push({ candidate, status: "provider-down", reason: "provider-down" })
          if (group?.fallbackPolicy === "fail-fast") break
          continue
        }
        if (provider.health === "rate-limited") {
          attempts.push({ candidate, status: "quota-exhausted", reason: "provider-rate-limited" })
          if (group?.fallbackPolicy === "fail-fast") break
          continue
        }
        const requirements = group?.requirements
        const capabilityMismatch =
          (requirements?.contextWindow !== undefined &&
            (model.capability.contextWindow ?? 0) < requirements.contextWindow) ||
          (requirements?.maxOutputTokens !== undefined &&
            (model.capability.maxOutputTokens ?? 0) < requirements.maxOutputTokens) ||
          (requirements?.toolCalls === true && !model.capability.toolCalls) ||
          (requirements?.images === true && !model.capability.images) ||
          (requirements?.reasoning === true && !model.capability.reasoning) ||
          (requirements?.streaming === true && !model.capability.streaming) ||
          (requirements?.structuredOutput === true && !model.capability.structuredOutput)
        if (capabilityMismatch) {
          attempts.push({ candidate, status: "capability-mismatch", reason: "routing-group-capability-mismatch" })
          if (group?.fallbackPolicy === "fail-fast") break
          continue
        }
        if (provider.status !== "available" || model.status !== "available") {
          attempts.push({ candidate, status: "capability-mismatch", reason: "model-unavailable" })
          if (group?.fallbackPolicy === "fail-fast") break
          continue
        }
        if (input.estimatedCostMicros !== undefined) {
          const checked = this.#budgetCheck(
            candidate.providerId,
            candidate.modelProfileId,
            input.estimatedCostMicros,
            input.taskId,
            input.currency ?? "USD",
          )
          if (!checked.allowed) {
            const blockedStatus =
              checked.reason === "budget-unknown" ? ("budget-unknown" as const) : ("budget-exceeded" as const)
            attempts.push({ candidate, status: blockedStatus, reason: checked.reason })
            if (group?.fallbackPolicy === "fail-fast") break
            continue
          }
          selectedBudget = checked
        }
        selected = candidate
        attempts.push({ candidate, status: "selected" })
        break
      }
      const decision: ModelRouteDecision = {
        id: `route-${hash({ at: Date.now(), input }).slice(0, 24)}`,
        ...(input.taskId ? { taskId: input.taskId } : {}),
        ...(input.agentProfileId ? { agentProfileId: input.agentProfileId } : {}),
        ...(input.routingGroupId ? { routingGroupId: input.routingGroupId } : {}),
        ...(group ? { routingGroupRevision: group.revision } : {}),
        ...(input.adapterId ? { adapterId: input.adapterId } : {}),
        ...(input.requestedModelProfileId ? { requestedModelProfileId: input.requestedModelProfileId } : {}),
        ...(selected ? { selected } : {}),
        status: selected ? "selected" : "unavailable",
        attempts,
        ...(selectedBudget ? { budget: selectedBudget } : {}),
        at: Date.now(),
      }
      this.#state!.routes.push(decision)
      await this.#save("route", decision.id)
      if (this.#routeEventSink && input.taskId)
        for (const attempt of attempts)
          await this.#routeEventSink.append({
            taskId: input.taskId,
            kind: "team-run",
            actor: "模型路由",
            status: attempt.status,
            ...(attempt.reason ? { blockReason: attempt.reason } : {}),
            ...(attempt.status === "budget-exceeded" || attempt.status === "budget-unknown"
              ? { recoverAction: "检查额度或切换供应商" }
              : {}),
            summary: `路由候选 ${attempt.candidate.providerId}/${attempt.candidate.modelProfileId} · ${attempt.status}`,
          })
      return structuredClone(decision)
    })
  }
  public inputDigest(value: unknown) {
    return hash(value)
  }
}

export class ModelAccessQuery
  extends ConnectionService<typeof ServiceName>
  implements IConnectionService<typeof ServiceName>
{
  readonly #manager: ModelAccessManager
  public constructor(manager: ModelAccessManager) {
    super(ServiceName)
    this.#manager = manager
  }
  public state = () => this.#manager.state()
  public listProviders = () => this.#manager.listProviders()
  public listModels = () => this.#manager.listModels()
  public listAgents = () => this.#manager.listAgents()
  public listPolicies = () => this.#manager.listPolicies()
  public listRoutingGroups = () => this.#manager.listRoutingGroups()
  public listAdapters = () => this.#manager.listAdapters()
  public listRequests = (taskId?: string) => this.#manager.listRequests(taskId)
  public listBillingSources = (providerId?: string) => this.#manager.listBillingSources(providerId)
  public listBillingPriceSnapshots = (sourceId?: string, providerId?: string) =>
    this.#manager.listBillingPriceSnapshots(sourceId, providerId)
  public listBillingQuotaSnapshots = (sourceId?: string, providerId?: string) =>
    this.#manager.listBillingQuotaSnapshots(sourceId, providerId)
  public listBillingSyncs = (sourceId?: string, providerId?: string) =>
    this.#manager.listBillingSyncs(sourceId, providerId)
  public listBillingReconciliations = (providerId?: string, requestId?: string) =>
    this.#manager.listBillingReconciliations(providerId, requestId)
  public listBillingBudgetAlerts = (budgetId?: string, status?: BillingBudgetAlert["status"]) =>
    this.#manager.listBillingBudgetAlerts(budgetId, status)
  public listPricings = (providerId?: string, modelProfileId?: string) =>
    this.#manager.listPricings(providerId, modelProfileId)
  public listBudgets = (providerId?: string, modelProfileId?: string, taskId?: string) =>
    this.#manager.listBudgets(providerId, modelProfileId, taskId)
  public listSettlements = (taskId?: string, requestId?: string) => this.#manager.listSettlements(taskId, requestId)
  public upsertProvider = (value: ProviderProfile) => this.#manager.upsertProvider(value)
  public upsertModel = (value: ModelProfile) => this.#manager.upsertModel(value)
  public upsertAgent = (value: AgentProfile) => this.#manager.upsertAgent(value)
  public upsertPolicy = (value: PolicyRule) => this.#manager.upsertPolicy(value)
  public upsertRoutingGroup = (value: RoutingGroup) => this.#manager.upsertRoutingGroup(value)
  public upsertAdapter = (value: ModelAdapterProfile) => this.#manager.upsertAdapter(value)
  public upsertBillingSource = (value: BillingSourceProfile) => this.#manager.upsertBillingSource(value)
  public upsertPricing = (value: ProviderPricing) => this.#manager.upsertPricing(value)
  public upsertBudget = (value: QuotaBudget) => this.#manager.upsertBudget(value)
  public evaluate = (action: string, resource: string, agentProfileId?: string) =>
    this.#manager.evaluate(action, resource, agentProfileId)
  public recordRequest = (value: ModelRequestRecord) => this.#manager.recordRequest(value)
  public listUsage = (taskId?: string) => this.#manager.listUsage(taskId)
  public listHealthEvents = (providerId?: string) => this.#manager.listHealthEvents(providerId)
  public listRoutes = (taskId?: string) => this.#manager.listRoutes(taskId)
  public recordUsage = (value: ModelUsageRecord) => this.#manager.recordUsage(value)
  public checkBudget = (input: {
    providerId: string
    modelProfileId: string
    estimatedCostMicros: number
    taskId?: string
    currency?: string
  }) => this.#manager.checkBudget(input)
  public settleUsage = (input: SettleUsageInput) => this.#manager.settleUsage(input)
  public recordSettlement = (value: CostSettlement) => this.#manager.recordSettlement(value)
  public refreshBilling = (input: BillingRefreshInput) => this.#manager.refreshBilling(input)
  public recordBillingReconciliation = (value: BillingReconciliationRecord) =>
    this.#manager.recordBillingReconciliation(value)
  public recordHealth = (value: ProviderHealthEvent) => this.#manager.recordHealth(value)
  public route = (input: {
    taskId?: string
    agentProfileId?: string
    requestedModelProfileId?: string
    candidates?: ModelRouteCandidate[]
    estimatedCostMicros?: number
    currency?: string
  }) => this.#manager.route(input)
  public get changed() {
    return this.#manager.changed
  }
}
