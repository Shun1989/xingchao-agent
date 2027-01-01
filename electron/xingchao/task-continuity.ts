import type { MemoryRecord } from "../../src/domain/xingchao/memory.ts"
import type { TaskRecord } from "../../src/domain/xingchao/task-center.ts"
import type {
  BrowserTaskBinding,
  ContinuityReminder,
  MemoryReferenceExplanation,
  RelationshipReview,
  TaskContinuityState,
} from "../../src/domain/xingchao/task-continuity.ts"
import type { IConnectionService } from "../ipc/connection.ts"
import type { TaskExecutionManager } from "./task-execution.ts"

import { randomUUID } from "node:crypto"
import { readFile, stat } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import { atomicWriteText } from "../atomic-file.ts"
import { ConnectionService } from "../ipc/connection.ts"
import { ServiceEvent } from "../service-events.ts"
import { TaskContinuityService as ServiceName } from "./task-continuity-common.ts"

const stateSchema = z.strictObject({
  version: z.literal(1),
  explanations: z.array(z.unknown()).max(10_000),
  reminders: z.array(z.unknown()).max(10_000),
  reviews: z.array(z.unknown()).max(2_000),
  browserBindings: z.array(z.unknown()).max(2_000),
})
const unsafe =
  /(?:password|passwd|token|secret|bearer|api[_-]?key|credential|[a-z]:[\\/]|(?:^|[\\/])Users[\\/]|(?:^|[\\/])home[\\/])/iu
const redact = (value: string): string =>
  value
    .replace(/[A-Z]:[\\/][^\s,;，；]+/giu, "[本机路径]")
    .replace(/(?:bearer|token|password|secret|api[_-]?key)\s*[:=]?\s*[^\s,;，；]+/giu, "[敏感信息]")
const safe = (value: string) => {
  if (!value.trim() || value.length > 4_000 || unsafe.test(value))
    throw new Error("Task continuity contains sensitive material")
}

export interface TaskContinuityStore {
  read(): Promise<TaskContinuityState>
  write(state: TaskContinuityState): Promise<void>
}
export function taskContinuityFiles(profile: string): TaskContinuityStore {
  const file = path.join(profile, "xingchao-task-continuity.json")
  return {
    async read() {
      try {
        const info = await stat(file)
        if (!info.isFile() || info.size > 16 * 1024 * 1024) throw new Error("storage")
        return stateSchema.parse(JSON.parse(await readFile(file, "utf8"))) as TaskContinuityState
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT")
          return { version: 1, explanations: [], reminders: [], reviews: [], browserBindings: [] }
        throw new Error("storage")
      }
    },
    async write(state) {
      await atomicWriteText(file, JSON.stringify(state) + "\n", { mode: 0o600 })
    },
  }
}

export interface TaskContinuityDeps {
  tasks: { get(id: string): Promise<TaskRecord>; list(): Promise<TaskRecord[]> }
  memories: { list(): Promise<MemoryRecord[]> }
  execution: TaskExecutionManager
  now?: () => number
}

export class TaskContinuityManager {
  public readonly changed = new ServiceEvent<{ taskId: string }>()
  #state: TaskContinuityState | null = null
  #init: Promise<void> | null = null
  #queue: Promise<unknown> = Promise.resolve()
  readonly #store: TaskContinuityStore
  readonly #deps: TaskContinuityDeps
  readonly #now: () => number
  public constructor(store: TaskContinuityStore, deps: TaskContinuityDeps) {
    this.#store = store
    this.#deps = deps
    this.#now = deps.now ?? Date.now
  }
  async #ensure() {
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
  #emit(taskId: string) {
    this.changed.emit({ taskId })
  }
  public async explain(taskId: string): Promise<MemoryReferenceExplanation[]> {
    await this.#ensure()
    const task = await this.#deps.tasks.get(taskId)
    const records = await this.#deps.memories.list()
    const result: MemoryReferenceExplanation[] = []
    for (const ref of task.memory) {
      const memory = records.find((item) => item.id === ref.id)
      if (!memory) continue
      const item: MemoryReferenceExplanation = {
        id: `${taskId}:${ref.id}:${ref.revision}`,
        taskId,
        memoryId: ref.id,
        layer: ref.layer,
        revision: ref.revision,
        title: redact(memory.title),
        reason: `任务引用${ref.layer}层记忆以保持上下文连续`,
        impact: redact(memory.content.slice(0, 240)),
        allowedScopes: ref.layer === "identity" ? ["计划", "沟通"] : ["计划", "执行", "复核"],
      }
      result.push(item)
    }
    return result
  }
  public async listReminders(taskId?: string) {
    await this.#ensure()
    return structuredClone(this.#state!.reminders.filter((item) => !taskId || item.taskId === taskId))
  }
  public async refreshReminders(taskId: string): Promise<ContinuityReminder[]> {
    return this.#mutate(async () => {
      await this.#ensure()
      const task = await this.#deps.tasks.get(taskId)
      const now = this.#now()
      const existing = this.#state!.reminders.filter((item) => item.taskId === taskId && item.status === "pending")
      const next: ContinuityReminder[] = []
      if (task.acceptanceBlockReason)
        next.push({
          id: randomUUID(),
          taskId,
          title: "验收阻断待处理",
          detail: task.acceptanceBlockReason,
          severity: "blocked",
          status: "pending",
          source: "task",
          createdAt: now,
        })
      if (task.status === "rework")
        next.push({
          id: randomUUID(),
          taskId,
          title: "整改后需要复核",
          detail: task.reworkReason ?? "请补齐整改证据并重新复核",
          severity: "attention",
          status: "pending",
          source: "task",
          createdAt: now,
        })
      const merged = [...existing, ...next].filter(
        (item, index, all) =>
          all.findIndex((candidate) => candidate.title === item.title && candidate.detail === item.detail) === index,
      )
      this.#state!.reminders = [
        ...this.#state!.reminders.filter((item) => item.taskId !== taskId || item.status !== "pending"),
        ...merged,
      ]
      await this.#store.write(this.#state!)
      this.#emit(taskId)
      return structuredClone(merged)
    })
  }
  public async dismissReminder(id: string) {
    return this.#mutate(async () => {
      await this.#ensure()
      const item = this.#state!.reminders.find((value) => value.id === id)
      if (!item) throw new Error("Reminder not found")
      item.status = "dismissed"
      await this.#store.write(this.#state!)
      this.#emit(item.taskId)
      return structuredClone(item)
    })
  }
  public async review(taskId: string): Promise<RelationshipReview> {
    return this.#mutate(async () => {
      await this.#ensure()
      const task = await this.#deps.tasks.get(taskId)
      const review: RelationshipReview = {
        id: randomUUID(),
        taskId,
        generatedAt: this.#now(),
        summary: `任务“${task.title}”当前处于${task.status}阶段`,
        completed: task.events
          .filter((event) => ["accepted", "reviewed", "team-synced"].includes(event.action))
          .map((event) => event.details ?? event.action)
          .slice(-8),
        openItems: [task.acceptanceBlockReason, task.reworkReason].filter((value): value is string => Boolean(value)),
        nextSteps:
          task.status === "accepted"
            ? ["归档本轮证据", "按项目节奏准备下一项验证"]
            : ["完成当前阶段证据", "复核后再进入下一阶段"],
        memoryCount: task.memory.length,
        evidenceCount: task.teamEvidence?.length ?? 0,
      }
      this.#state!.reviews = [...this.#state!.reviews.filter((item) => item.taskId !== taskId), review]
      await this.#store.write(this.#state!)
      this.#emit(taskId)
      return structuredClone(review)
    })
  }
  public async bindBrowser(taskId: string, sessionId: string): Promise<BrowserTaskBinding> {
    return this.#mutate(async () => {
      await this.#ensure()
      safe(taskId)
      safe(sessionId)
      const spaces = await this.#deps.execution.list(taskId)
      const space =
        spaces[0] ??
        (await this.#deps.execution.create({
          taskId,
          title: "浏览器任务空间",
          scopes: [
            {
              id: "browser-main",
              kind: "browser",
              label: "浏览器任务空间",
              permissions: ["read", "interact"],
              summary: "当前任务浏览器页面",
            },
          ],
        }))
      const binding = { sessionId, taskId, spaceId: space.id, boundAt: this.#now(), lastActionAt: this.#now() }
      this.#state!.browserBindings = [
        ...this.#state!.browserBindings.filter((item) => item.sessionId !== sessionId),
        binding,
      ]
      await this.#store.write(this.#state!)
      this.#emit(taskId)
      return structuredClone(binding)
    })
  }
  public async browserBinding(sessionId: string) {
    await this.#ensure()
    return structuredClone(this.#state!.browserBindings.find((item) => item.sessionId === sessionId) ?? null)
  }
}

export class TaskContinuityQuery
  extends ConnectionService<typeof ServiceName>
  implements IConnectionService<typeof ServiceName>
{
  readonly #manager: TaskContinuityManager
  public constructor(manager: TaskContinuityManager) {
    super(ServiceName)
    this.#manager = manager
  }
  public explain = (id: string) => this.#manager.explain(id)
  public listReminders = (id?: string) => this.#manager.listReminders(id)
  public refreshReminders = (id: string) => this.#manager.refreshReminders(id)
  public dismissReminder = (id: string) => this.#manager.dismissReminder(id)
  public review = (id: string) => this.#manager.review(id)
  public bindBrowser = (taskId: string, sessionId: string) => this.#manager.bindBrowser(taskId, sessionId)
  public browserBinding = (id: string) => this.#manager.browserBinding(id)
  public get changed() {
    return this.#manager.changed
  }
}
