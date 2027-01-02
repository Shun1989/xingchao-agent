import type {
  AgentProfile,
  ModelAccessDecision,
  ModelAccessState,
  ModelProfile,
  ModelRequestRecord,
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
})
const stateSchema = z.strictObject({
  version: z.literal(1),
  providers: z.array(provider).max(1_000),
  models: z.array(model).max(10_000),
  agents: z.array(agent).max(2_000),
  policies: z.array(policy).max(10_000),
  requests: z.array(request).max(100_000),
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
          return { version: 1, providers: [], models: [], agents: [], policies: [], requests: [] }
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
  public get changed() {
    return this.#manager.changed
  }
}
