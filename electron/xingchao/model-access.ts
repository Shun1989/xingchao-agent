import type {
  AgentProfile,
  ModelAccessDecision,
  ModelAccessState,
  ModelProfile,
  ModelRequestRecord,
  ModelRouteCandidate,
  ModelRouteDecision,
  ModelUsageRecord,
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
    if (!this.#init) this.#init = this.#store.read().then((value) => void (this.#state = value))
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
  async #upsert<K extends "providers" | "models" | "agents" | "policies">(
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
  public async recordUsage(value: ModelUsageRecord) {
    return this.#mutate(async () => {
      await this.#ensure()
      const parsed = usage.parse(value)
      for (const item of [parsed.requestId, parsed.taskId, parsed.providerId, parsed.modelProfileId])
        if (item) safe(item)
      const index = this.#state!.usage.findIndex((item) => item.id === parsed.id)
      if (index >= 0) this.#state!.usage[index] = structuredClone(parsed)
      else this.#state!.usage.push(structuredClone(parsed))
      await this.#save("usage", parsed.id)
      return structuredClone(parsed)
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
  public upsertProvider = (value: ProviderProfile) => this.#manager.upsertProvider(value)
  public upsertModel = (value: ModelProfile) => this.#manager.upsertModel(value)
  public upsertAgent = (value: AgentProfile) => this.#manager.upsertAgent(value)
  public upsertPolicy = (value: PolicyRule) => this.#manager.upsertPolicy(value)
  public evaluate = (action: string, resource: string, agentProfileId?: string) =>
    this.#manager.evaluate(action, resource, agentProfileId)
  public recordRequest = (value: ModelRequestRecord) => this.#manager.recordRequest(value)
  public listUsage = (taskId?: string) => this.#manager.listUsage(taskId)
  public listHealthEvents = (providerId?: string) => this.#manager.listHealthEvents(providerId)
  public listRoutes = (taskId?: string) => this.#manager.listRoutes(taskId)
  public recordUsage = (value: ModelUsageRecord) => this.#manager.recordUsage(value)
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
