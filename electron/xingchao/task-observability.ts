import type {
  AppendTaskObservationInput,
  TaskControlRecord,
  TaskControlState,
  TaskObservationEvent,
  TaskObservabilityState,
  TaskResourceSnapshot,
} from "../../src/domain/xingchao/task-observability.ts"
import type { IConnectionService } from "../ipc/connection.ts"

import { randomUUID } from "node:crypto"
import { readFile, stat } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import { atomicWriteText } from "../atomic-file.ts"
import { ConnectionService } from "../ipc/connection.ts"
import { ServiceEvent } from "../service-events.ts"
import { TaskObservabilityService as TaskObservabilityServiceName } from "./task-observability-common.ts"

const text = (max: number) => z.string().min(1).max(max)
const digest = z.string().regex(/^[a-f0-9]{64}$/iu)
const resource = z.strictObject({
  id: text(160),
  kind: z.enum(["dvp", "engineering", "browser", "file"]),
  label: text(240),
  status: text(80).optional(),
  revision: text(80).optional(),
  digest: digest.optional(),
  count: z.number().int().nonnegative().optional(),
})
const event = z.strictObject({
  id: text(160),
  taskId: text(160),
  parentId: text(160).optional(),
  sequence: z.number().int().positive(),
  at: z.number().int().nonnegative(),
  kind: z.enum(["mission", "team-run", "team-task", "dvp", "engineering", "browser", "file", "control"]),
  actor: text(160),
  sourceRevision: text(160).optional(),
  status: text(80),
  blockReason: text(2_000).optional(),
  recoverAction: text(2_000).optional(),
  resource: resource.optional(),
  summary: text(4_000),
})
const control = z.strictObject({
  taskId: text(160),
  state: z.enum(["running", "paused", "awaiting-user", "stopped", "completed", "blocked"]),
  reason: text(2_000).optional(),
  recoverAction: text(2_000).optional(),
  updatedAt: z.number().int().nonnegative(),
})
const ledger = z.strictObject({
  version: z.literal(1),
  nextSequence: z.number().int().positive(),
  events: z.array(event).max(20_000),
  controls: z.array(control).max(2_000),
})
const sensitive =
  /(?:password|passwd|token|secret|bearer|api[_-]?key|credential|[a-z]:[\\/]|(?:^|[\\/])Users[\\/]|(?:^|[\\/])home[\\/])/iu

function assertSafe(value: string): void {
  if (sensitive.test(value)) throw new Error("Task observation contains sensitive material")
}

export interface TaskObservabilityStore {
  read(): Promise<TaskObservabilityState>
  write(state: TaskObservabilityState): Promise<void>
}

export function taskObservabilityFiles(profile: string): TaskObservabilityStore {
  const file = path.join(profile, "xingchao-task-observability.json")
  return {
    async read() {
      try {
        const info = await stat(file)
        if (!info.isFile() || info.size > 16 * 1024 * 1024) throw new Error("storage")
        return ledger.parse(JSON.parse(await readFile(file, "utf8")))
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT")
          return { version: 1, nextSequence: 1, events: [], controls: [] }
        throw new Error("storage")
      }
    },
    async write(state) {
      const parsed = ledger.parse(state)
      await atomicWriteText(file, JSON.stringify(parsed) + "\n", { mode: 0o600 })
    },
  }
}

const defaultControl = (taskId: string): TaskControlRecord => ({ taskId, state: "running", updatedAt: Date.now() })

export class TaskObservabilityManager {
  public readonly changed = new ServiceEvent<{ taskId: string; sequence: number }>()
  #state: TaskObservabilityState | null = null
  #initialization: Promise<void> | null = null
  #queue: Promise<unknown> = Promise.resolve()
  readonly #store: TaskObservabilityStore
  public constructor(store: TaskObservabilityStore) {
    this.#store = store
  }
  async #ensure(): Promise<void> {
    if (!this.#initialization) this.#initialization = this.#store.read().then((state) => void (this.#state = state))
    await this.#initialization
  }
  async #mutate<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.#queue.then(operation, operation)
    this.#queue = next.then(
      () => undefined,
      () => undefined,
    )
    return next
  }
  public async list(taskId?: string): Promise<TaskObservationEvent[]> {
    await this.#ensure()
    return structuredClone(this.#state!.events.filter((item) => !taskId || item.taskId === taskId))
  }
  public async resources(taskId: string): Promise<TaskResourceSnapshot[]> {
    const events = await this.list(taskId)
    const values = new Map<string, TaskResourceSnapshot>()
    for (const item of events) if (item.resource) values.set(item.resource.id, item.resource)
    return [...values.values()]
  }
  public async control(taskId: string): Promise<TaskControlRecord> {
    await this.#ensure()
    return structuredClone(this.#state!.controls.find((item) => item.taskId === taskId) ?? defaultControl(taskId))
  }
  public async append(input: AppendTaskObservationInput): Promise<TaskObservationEvent> {
    return this.#mutate(async () => {
      await this.#ensure()
      for (const value of [
        input.taskId,
        input.actor,
        input.status,
        input.summary,
        input.blockReason,
        input.recoverAction,
        input.resource?.label,
        input.resource?.id,
      ])
        if (value) assertSafe(value)
      const item: TaskObservationEvent = {
        id: randomUUID(),
        ...input,
        sequence: this.#state!.nextSequence++,
        at: Date.now(),
      }
      this.#state!.events.push(item)
      await this.#store.write(this.#state!)
      this.changed.emit({ taskId: item.taskId, sequence: item.sequence })
      return structuredClone(item)
    })
  }
  public async setControl(taskId: string, state: TaskControlState, reason?: string): Promise<TaskControlRecord> {
    return this.#mutate(async () => {
      await this.#ensure()
      if (reason) assertSafe(reason)
      const recoverAction =
        state === "paused" || state === "awaiting-user" ? "resume" : state === "blocked" ? "整改后重试" : undefined
      const item: TaskControlRecord = {
        taskId,
        state,
        ...(reason ? { reason } : {}),
        ...(recoverAction ? { recoverAction } : {}),
        updatedAt: Date.now(),
      }
      const index = this.#state!.controls.findIndex((current) => current.taskId === taskId)
      if (index >= 0) this.#state!.controls[index] = item
      else this.#state!.controls.push(item)
      const event: TaskObservationEvent = {
        id: randomUUID(),
        taskId,
        sequence: this.#state!.nextSequence++,
        at: Date.now(),
        kind: "control",
        actor: "用户",
        status: state,
        ...(reason ? { blockReason: reason } : {}),
        ...(recoverAction ? { recoverAction } : {}),
        summary: `任务控制状态：${state}`,
      }
      this.#state!.events.push(event)
      await this.#store.write(this.#state!)
      this.changed.emit({ taskId, sequence: event.sequence })
      return structuredClone(item)
    })
  }
  public pause(taskId: string, reason = "用户暂停") {
    return this.setControl(taskId, "paused", reason)
  }
  public takeover(taskId: string, reason = "等待用户接管") {
    return this.setControl(taskId, "awaiting-user", reason)
  }
  public resume(taskId: string) {
    return this.setControl(taskId, "running")
  }
  public stop(taskId: string, reason = "用户停止") {
    return this.setControl(taskId, "stopped", reason)
  }
}

export class TaskObservabilityQuery
  extends ConnectionService<typeof TaskObservabilityServiceName>
  implements IConnectionService<typeof TaskObservabilityServiceName>
{
  readonly #manager: TaskObservabilityManager
  public constructor(manager: TaskObservabilityManager) {
    super(TaskObservabilityServiceName)
    this.#manager = manager
  }
  public list = (taskId?: string) => this.#manager.list(taskId)
  public resources = (taskId: string) => this.#manager.resources(taskId)
  public control = (taskId: string) => this.#manager.control(taskId)
  public append = (input: AppendTaskObservationInput) => this.#manager.append(input)
  public setControl = (taskId: string, state: TaskControlState, reason?: string) =>
    this.#manager.setControl(taskId, state, reason)
  public pause = (taskId: string, reason?: string) => this.#manager.pause(taskId, reason)
  public takeover = (taskId: string, reason?: string) => this.#manager.takeover(taskId, reason)
  public resume = (taskId: string) => this.#manager.resume(taskId)
  public stop = (taskId: string, reason?: string) => this.#manager.stop(taskId, reason)
  public get changed() {
    return this.#manager.changed
  }
}
