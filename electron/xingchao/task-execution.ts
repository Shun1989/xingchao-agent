import type {
  CreateTaskExecutionSpaceInput,
  RequestTaskApprovalInput,
  TaskApprovalRequest,
  TaskExecutionObservationKind,
  TaskExecutionSpace,
  TaskExecutionStateStore,
} from "../../src/domain/xingchao/task-execution.ts"
import type { AppendTaskObservationInput } from "../../src/domain/xingchao/task-observability.ts"
import type { IConnectionService } from "../ipc/connection.ts"

import { createHash, randomUUID } from "node:crypto"
import { readFile, stat } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import { atomicWriteText } from "../atomic-file.ts"
import { ConnectionService } from "../ipc/connection.ts"
import { ServiceEvent } from "../service-events.ts"
import { TaskExecutionService as TaskExecutionServiceName } from "./task-execution-common.ts"

const text = (max: number) => z.string().min(1).max(max)
const permission = z.enum(["read", "interact", "write", "external"])
const scope = z.strictObject({
  id: text(160),
  kind: z.enum(["browser", "desktop", "file"]),
  label: text(240),
  permissions: z.array(permission).min(1).max(4),
  summary: text(1_000),
})
const approval = z.strictObject({
  id: text(160),
  taskId: text(160),
  spaceId: text(160),
  scopeId: text(160),
  operation: text(160),
  label: text(240),
  risk: z.enum(["low", "medium", "high"]),
  status: z.enum(["pending", "approved", "rejected", "expired"]),
  requestedAt: z.number().int().nonnegative(),
  expiresAt: z.number().int().nonnegative(),
  decidedAt: z.number().int().nonnegative().optional(),
  decidedBy: text(160).optional(),
  reason: text(2_000).optional(),
})
const space = z.strictObject({
  id: text(160),
  taskId: text(160),
  title: text(240),
  state: z.enum(["active", "awaiting-user", "paused", "released", "completed", "stopped"]),
  scopes: z.array(scope).min(1).max(16),
  activeScopeId: text(160).optional(),
  idleTimeoutMs: z.number().int().min(5_000).max(86_400_000),
  lastActivityAt: z.number().int().nonnegative(),
  revision: z.number().int().positive(),
  approvals: z.array(approval).max(2_000),
  takeoverBy: text(160).optional(),
  takeoverAt: z.number().int().nonnegative().optional(),
  digest: z.string().regex(/^[a-f0-9]{64}$/iu),
})
const storeSchema = z.strictObject({ version: z.literal(1), spaces: z.array(space).max(2_000) })

const unsafe =
  /(?:password|passwd|token|secret|bearer|api[_-]?key|credential|[a-z]:[\\/]|(?:^|[\\/])Users[\\/]|(?:^|[\\/])home[\\/])/iu
const safe = (value: string): void => {
  if (!value.trim() || value.length > 4_000 || unsafe.test(value))
    throw new Error("Task execution contains sensitive material")
}
const digest = (value: unknown): string => createHash("sha256").update(JSON.stringify(value)).digest("hex")

export interface TaskExecutionStore {
  read(): Promise<TaskExecutionStateStore>
  write(state: TaskExecutionStateStore): Promise<void>
}

export function taskExecutionFiles(profile: string): TaskExecutionStore {
  const file = path.join(profile, "xingchao-task-execution.json")
  return {
    async read() {
      try {
        const info = await stat(file)
        if (!info.isFile() || info.size > 16 * 1024 * 1024) throw new Error("storage")
        return storeSchema.parse(JSON.parse(await readFile(file, "utf8")))
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return { version: 1, spaces: [] }
        throw new Error("storage")
      }
    },
    async write(state) {
      await atomicWriteText(file, JSON.stringify(storeSchema.parse(state)) + "\n", { mode: 0o600 })
    },
  }
}

export interface TaskExecutionObservationSink {
  append(input: AppendTaskObservationInput): Promise<unknown>
}

export class TaskExecutionManager {
  public readonly changed = new ServiceEvent<{ taskId: string; spaceId: string; state: string }>()
  #state: TaskExecutionStateStore | null = null
  #init: Promise<void> | null = null
  #queue: Promise<unknown> = Promise.resolve()
  readonly #store: TaskExecutionStore
  readonly #observability?: TaskExecutionObservationSink
  readonly #now: () => number
  public constructor(
    store: TaskExecutionStore,
    deps?: { observability?: TaskExecutionObservationSink; now?: () => number },
  ) {
    this.#store = store
    this.#observability = deps?.observability
    this.#now = deps?.now ?? Date.now
  }
  async #ensure(): Promise<void> {
    if (!this.#init) this.#init = this.#store.read().then((state) => void (this.#state = state))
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
  #find(spaceId: string): TaskExecutionSpace {
    const item = this.#state!.spaces.find((space) => space.id === spaceId)
    if (!item) throw new Error("Task execution space not found")
    return item
  }
  async #observe(
    taskId: string,
    kind: TaskExecutionObservationKind,
    status: string,
    summary: string,
    resource?: AppendTaskObservationInput["resource"],
  ): Promise<void> {
    if (!this.#observability) return
    await this.#observability.append({
      taskId,
      kind,
      actor: "系统",
      status,
      summary,
      ...(resource ? { resource } : {}),
    })
  }
  async #save(item: TaskExecutionSpace): Promise<TaskExecutionSpace> {
    item.revision += 1
    item.digest = digest({ ...item, digest: undefined })
    await this.#store.write(this.#state!)
    this.changed.emit({ taskId: item.taskId, spaceId: item.id, state: item.state })
    return structuredClone(item)
  }
  public async create(input: CreateTaskExecutionSpaceInput): Promise<TaskExecutionSpace> {
    return this.#mutate(async () => {
      await this.#ensure()
      safe(input.taskId)
      safe(input.title)
      if (!input.scopes.length) throw new Error("Task execution requires a scope")
      for (const item of input.scopes) {
        scope.parse(item)
        safe(item.label)
        safe(item.summary)
      }
      const now = this.#now()
      const item: TaskExecutionSpace = {
        id: randomUUID(),
        taskId: input.taskId,
        title: input.title.trim(),
        state: "active",
        scopes: structuredClone(input.scopes),
        activeScopeId: input.scopes[0]!.id,
        idleTimeoutMs: input.idleTimeoutMs ?? 15 * 60_000,
        lastActivityAt: now,
        revision: 1,
        approvals: [],
        digest: "",
      }
      item.digest = digest({ ...item, digest: undefined })
      this.#state!.spaces.push(item)
      await this.#store.write(this.#state!)
      this.changed.emit({ taskId: item.taskId, spaceId: item.id, state: item.state })
      await this.#observe(item.taskId, "browser", "active", `执行空间已创建：${item.title}`, {
        id: item.id,
        kind: "browser",
        label: "浏览器任务空间",
        status: "active",
        revision: String(item.revision),
        digest: item.digest,
      })
      return structuredClone(item)
    })
  }
  public async get(spaceId: string): Promise<TaskExecutionSpace> {
    await this.#ensure()
    return structuredClone(this.#find(spaceId))
  }
  public async list(taskId?: string): Promise<TaskExecutionSpace[]> {
    await this.#ensure()
    return structuredClone(this.#state!.spaces.filter((item) => !taskId || item.taskId === taskId))
  }
  public async touch(spaceId: string, scopeId?: string): Promise<TaskExecutionSpace> {
    return this.#mutate(async () => {
      await this.#ensure()
      const item = this.#find(spaceId)
      if (scopeId && !item.scopes.some((scope) => scope.id === scopeId)) throw new Error("Execution scope not found")
      if (["stopped", "completed"].includes(item.state)) throw new Error("Task execution is closed")
      item.lastActivityAt = this.#now()
      if (scopeId) item.activeScopeId = scopeId
      return this.#save(item)
    })
  }
  public async requestApproval(spaceId: string, input: RequestTaskApprovalInput): Promise<TaskApprovalRequest> {
    return this.#mutate(async () => {
      await this.#ensure()
      const item = this.#find(spaceId)
      safe(input.operation)
      safe(input.label)
      if (!item.scopes.some((scope) => scope.id === input.scopeId)) throw new Error("Execution scope not found")
      if (["stopped", "completed", "released"].includes(item.state)) throw new Error("Task execution is unavailable")
      const now = this.#now()
      const record: TaskApprovalRequest = {
        id: randomUUID(),
        taskId: item.taskId,
        spaceId,
        ...input,
        status: "pending",
        requestedAt: now,
        expiresAt: now + (input.ttlMs ?? 5 * 60_000),
      }
      item.approvals.push(record)
      item.state = "awaiting-user"
      item.lastActivityAt = now
      await this.#save(item)
      await this.#observe(item.taskId, "browser", "awaiting-user", `等待逐步审批：${record.label}`, {
        id: record.id,
        kind: "browser",
        label: "待审批操作",
        status: "pending",
        revision: String(item.revision),
      })
      return structuredClone(record)
    })
  }
  public async decideApproval(
    spaceId: string,
    approvalId: string,
    status: "approved" | "rejected",
    actor: string,
    reason?: string,
  ): Promise<TaskExecutionSpace> {
    return this.#mutate(async () => {
      await this.#ensure()
      const item = this.#find(spaceId)
      safe(actor)
      if (reason) safe(reason)
      const record = item.approvals.find((approval) => approval.id === approvalId)
      if (!record || record.status !== "pending") throw new Error("Approval is no longer pending")
      const now = this.#now()
      if (now >= record.expiresAt) {
        record.status = "expired"
        await this.#save(item)
        throw new Error("Approval expired")
      }
      record.status = status
      record.decidedAt = now
      record.decidedBy = actor
      if (reason) record.reason = reason
      item.state = status === "approved" ? "active" : "paused"
      item.lastActivityAt = now
      const updated = await this.#save(item)
      await this.#observe(
        item.taskId,
        "browser",
        status,
        `逐步审批${status === "approved" ? "通过" : "拒绝"}：${record.label}`,
      )
      return updated
    })
  }
  public async takeover(spaceId: string, actor: string): Promise<TaskExecutionSpace> {
    return this.#mutate(async () => {
      await this.#ensure()
      const item = this.#find(spaceId)
      safe(actor)
      item.state = "awaiting-user"
      item.takeoverBy = actor
      item.takeoverAt = this.#now()
      const result = await this.#save(item)
      await this.#observe(item.taskId, "browser", "awaiting-user", "人工接管执行空间")
      return result
    })
  }
  public async resume(spaceId: string, actor = "系统"): Promise<TaskExecutionSpace> {
    return this.#mutate(async () => {
      await this.#ensure()
      const item = this.#find(spaceId)
      safe(actor)
      if (item.state === "stopped" || item.state === "completed") throw new Error("Task execution is closed")
      if (item.approvals.some((approval) => approval.status === "pending"))
        throw new Error("Pending approval blocks resume")
      item.state = "active"
      item.lastActivityAt = this.#now()
      const result = await this.#save(item)
      await this.#observe(item.taskId, "browser", "active", "执行空间已恢复")
      return result
    })
  }
  public async pause(spaceId: string, reason = "用户暂停"): Promise<TaskExecutionSpace> {
    return this.#setState(spaceId, "paused", reason)
  }
  public async stop(spaceId: string, reason = "用户停止"): Promise<TaskExecutionSpace> {
    return this.#setState(spaceId, "stopped", reason)
  }
  public async release(spaceId: string, reason = "用户释放执行权"): Promise<TaskExecutionSpace> {
    return this.#setState(spaceId, "released", reason)
  }
  async #setState(
    spaceId: string,
    state: "paused" | "stopped" | "released",
    reason: string,
  ): Promise<TaskExecutionSpace> {
    return this.#mutate(async () => {
      await this.#ensure()
      const item = this.#find(spaceId)
      safe(reason)
      item.state = state
      item.lastActivityAt = this.#now()
      const result = await this.#save(item)
      await this.#observe(item.taskId, "browser", state, reason)
      return result
    })
  }
  public async releaseIdle(now = this.#now()): Promise<TaskExecutionSpace[]> {
    return this.#mutate(async () => {
      await this.#ensure()
      const released: TaskExecutionSpace[] = []
      for (const item of this.#state!.spaces)
        if (item.state === "active" && now - item.lastActivityAt >= item.idleTimeoutMs) {
          item.state = "released"
          await this.#save(item)
          released.push(structuredClone(item))
          await this.#observe(item.taskId, "browser", "released", "执行空间因闲置已释放")
        }
      return released
    })
  }
  public async record(input: {
    taskId: string
    kind: TaskExecutionObservationKind
    status: string
    summary: string
    resource?: AppendTaskObservationInput["resource"]
  }): Promise<void> {
    safe(input.taskId)
    safe(input.status)
    safe(input.summary)
    await this.#observe(input.taskId, input.kind, input.status, input.summary, input.resource)
  }
}

export class TaskExecutionQuery
  extends ConnectionService<typeof TaskExecutionServiceName>
  implements IConnectionService<typeof TaskExecutionServiceName>
{
  readonly #manager: TaskExecutionManager
  public constructor(manager: TaskExecutionManager) {
    super(TaskExecutionServiceName)
    this.#manager = manager
  }
  public create = (input: CreateTaskExecutionSpaceInput) => this.#manager.create(input)
  public get = (id: string) => this.#manager.get(id)
  public list = (taskId?: string) => this.#manager.list(taskId)
  public touch = (id: string, scopeId?: string) => this.#manager.touch(id, scopeId)
  public requestApproval = (id: string, input: RequestTaskApprovalInput) => this.#manager.requestApproval(id, input)
  public decideApproval = (
    id: string,
    approvalId: string,
    status: "approved" | "rejected",
    actor: string,
    reason?: string,
  ) => this.#manager.decideApproval(id, approvalId, status, actor, reason)
  public takeover = (id: string, actor: string) => this.#manager.takeover(id, actor)
  public resume = (id: string, actor?: string) => this.#manager.resume(id, actor)
  public pause = (id: string, reason?: string) => this.#manager.pause(id, reason)
  public stop = (id: string, reason?: string) => this.#manager.stop(id, reason)
  public release = (id: string, reason?: string) => this.#manager.release(id, reason)
  public releaseIdle = (now?: number) => this.#manager.releaseIdle(now)
  public record = (input: {
    taskId: string
    kind: TaskExecutionObservationKind
    status: string
    summary: string
    resource?: AppendTaskObservationInput["resource"]
  }) => this.#manager.record(input)
  public get changed() {
    return this.#manager.changed
  }
}
