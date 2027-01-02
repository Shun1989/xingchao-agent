import type {
  AgentProfile,
  ModelAccessDecision,
  ModelAccessState,
  ModelProfile,
  ModelRequestRecord,
  ModelRouteCandidate,
  ModelRouteDecision,
  ModelUsageRecord,
  CostSettlement,
  ProviderPricing,
  QuotaBudget,
  QuotaBudgetCheck,
  SettleUsageInput,
  ProviderHealthEvent,
  PolicyRule,
  ProviderProfile,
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
  sessionId: text(240).optional(),
  parentRequestId: text(160).optional(),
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
const healthEvent = z.strictObject({
  id: text(160),
  providerId: text(160),
  at: z.number().int().nonnegative(),
  status: z.enum(["healthy", "degraded", "down", "rate-limited"]),
  reason: text(240).optional(),
})
const routeCandidate = z.strictObject({ modelProfileId: text(160), providerId: text(160) })
const route = z.strictObject({
  id: text(160),
  taskId: text(160).optional(),
  agentProfileId: text(160).optional(),
  requestedModelProfileId: text(160).optional(),
  selected: routeCandidate.optional(),
  status: z.enum(["selected", "unavailable"]),
  attempts: z
    .array(
      z.strictObject({
        candidate: routeCandidate,
        status: z.enum(["selected", "capability-mismatch", "needs-auth", "quota-exhausted", "provider-down"]),
        reason: text(240).optional(),
      }),
    )
    .max(200),
  at: z.number().int().nonnegative(),
})
const stateSchema = z.strictObject({
  version: z.literal(1),
  providers: z.array(provider).max(1_000),
  models: z.array(model).max(10_000),
  agents: z.array(agent).max(2_000),
  policies: z.array(policy).max(10_000),
  requests: z.array(request).max(100_000),
  usage: z.array(usage).max(200_000).default([]),
  pricings: z.array(pricing).max(100_000).default([]),
  budgets: z.array(budget).max(100_000).default([]),
  settlements: z.array(settlement).max(200_000).default([]),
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
            requests: [],
            usage: [],
            pricings: [],
            budgets: [],
            settlements: [],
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
  public constructor(store: ModelAccessStore) {
    this.#store = store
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
  async #upsert<K extends "providers" | "models" | "agents" | "policies" | "pricings" | "budgets">(
    key: K,
    value: ModelAccessState[K][number],
    id: string,
  ) {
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
      for (const item of [
        parsed.taskId,
        parsed.sessionId,
        parsed.agentProfileId,
        parsed.providerId,
        parsed.modelProfileId,
        parsed.errorCode,
      ])
        if (item) safe(item)
      const existingIndex = this.#state!.requests.findIndex((item) => item.id === parsed.id)
      const existing = existingIndex >= 0 ? this.#state!.requests[existingIndex] : undefined
      if (existing) {
        if (!requestTransitions[existing.status].includes(parsed.status))
          throw new Error(`Invalid model request transition ${existing.status} -> ${parsed.status}`)
        if (
          existing.taskId !== parsed.taskId ||
          existing.sessionId !== parsed.sessionId ||
          existing.agentProfileId !== parsed.agentProfileId ||
          existing.providerId !== parsed.providerId ||
          existing.modelProfileId !== parsed.modelProfileId ||
          existing.inputDigest !== parsed.inputDigest
        )
          throw new Error("Model request identity changed")
        this.#state!.requests[existingIndex] = structuredClone({ ...existing, ...parsed })
      } else this.#state!.requests.push(structuredClone(parsed))
      if (this.#state!.requests.length > 100_000)
        this.#state!.requests.splice(0, this.#state!.requests.length - 100_000)
      await this.#save("request", parsed.id)
      return structuredClone(existing ? this.#state!.requests[existingIndex] : parsed)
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
    candidates?: ModelRouteCandidate[]
  }): Promise<ModelRouteDecision> {
    return this.#mutate(async () => {
      await this.#ensure()
      const candidates = input.candidates?.length
        ? input.candidates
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
      for (const candidate of candidates) {
        const model = this.#state!.models.find((item) => item.id === candidate.modelProfileId)
        const provider = this.#state!.providers.find((item) => item.id === candidate.providerId)
        if (!model || !provider) {
          attempts.push({ candidate, status: "capability-mismatch", reason: "model-or-provider-not-found" })
          continue
        }
        if (provider.status === "needs-auth" || model.status === "needs-auth") {
          attempts.push({ candidate, status: "needs-auth", reason: "authentication-required" })
          continue
        }
        if (provider.health === "down") {
          attempts.push({ candidate, status: "provider-down", reason: "provider-down" })
          continue
        }
        if (provider.health === "rate-limited") {
          attempts.push({ candidate, status: "quota-exhausted", reason: "provider-rate-limited" })
          continue
        }
        if (provider.status !== "available" || model.status !== "available") {
          attempts.push({ candidate, status: "capability-mismatch", reason: "model-unavailable" })
          continue
        }
        selected = candidate
        attempts.push({ candidate, status: "selected" })
        break
      }
      const decision: ModelRouteDecision = {
        id: `route-${hash({ at: Date.now(), input }).slice(0, 24)}`,
        ...(input.taskId ? { taskId: input.taskId } : {}),
        ...(input.agentProfileId ? { agentProfileId: input.agentProfileId } : {}),
        ...(input.requestedModelProfileId ? { requestedModelProfileId: input.requestedModelProfileId } : {}),
        ...(selected ? { selected } : {}),
        status: selected ? "selected" : "unavailable",
        attempts,
        at: Date.now(),
      }
      this.#state!.routes.push(decision)
      await this.#save("route", decision.id)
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
  public listRequests = (taskId?: string) => this.#manager.listRequests(taskId)
  public listPricings = (providerId?: string, modelProfileId?: string) =>
    this.#manager.listPricings(providerId, modelProfileId)
  public listBudgets = (providerId?: string, modelProfileId?: string, taskId?: string) =>
    this.#manager.listBudgets(providerId, modelProfileId, taskId)
  public listSettlements = (taskId?: string, requestId?: string) => this.#manager.listSettlements(taskId, requestId)
  public upsertProvider = (value: ProviderProfile) => this.#manager.upsertProvider(value)
  public upsertModel = (value: ModelProfile) => this.#manager.upsertModel(value)
  public upsertAgent = (value: AgentProfile) => this.#manager.upsertAgent(value)
  public upsertPolicy = (value: PolicyRule) => this.#manager.upsertPolicy(value)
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
  public recordHealth = (value: ProviderHealthEvent) => this.#manager.recordHealth(value)
  public route = (input: {
    taskId?: string
    agentProfileId?: string
    requestedModelProfileId?: string
    candidates?: ModelRouteCandidate[]
  }) => this.#manager.route(input)
  public get changed() {
    return this.#manager.changed
  }
}
