import type { MemoryRecord } from "../../src/domain/xingchao/memory.ts"
import type {
  CreateTaskInput,
  TaskAssignmentInput,
  TaskRecord,
  TaskReviewInput,
  TeamTaskEvidenceRecord,
} from "../../src/domain/xingchao/task-center.ts"
import type { TeamTaskProjection } from "../../src/domain/xingchao/team-task-bridge.ts"
import type { IConnectionService } from "../ipc/connection.ts"
import type { TeamTaskBridge } from "./team-task-bridge.ts"

import { randomUUID } from "node:crypto"
import { ConnectionService } from "../ipc/connection.ts"
import { ServiceEvent } from "../service-events.ts"
import { TaskCenterService } from "./task-center-common.ts"
import { TaskCenterStore } from "./task-center-store.ts"

export interface TaskMemoryResolver {
  get(id: string): Promise<Pick<MemoryRecord, "id" | "layer" | "revision" | "status"> | undefined>
}
export interface TaskAcceptanceGate {
  check(taskId: string, teamRunId: string): Promise<{ ok: true } | { ok: false; reason: string }>
}
const now = () => Date.now()
const clean = (value: string, max: number) => {
  const result = value.trim()
  if (!result || result.length > max) throw new Error("Task text is invalid")
  return result
}
const actor = (value: string) => clean(value, 160)
const assignmentInputs = (items: TaskAssignmentInput[]) => {
  if (!items.length || items.length > 64) throw new Error("At least one assignment is required")
  const workers = new Set<string>()
  return items.map((item) => {
    const workerId = actor(item.workerId)
    if (workers.has(workerId)) throw new Error("Duplicate task worker")
    workers.add(workerId)
    return { workerId, title: clean(item.title, 240) }
  })
}

export class TaskCenterServiceImpl {
  public readonly changed = new ServiceEvent<{
    id: string
    status: TaskRecord["status"]
    revision: number
    action: string
  }>()
  readonly #store: TaskCenterStore
  readonly #memory: TaskMemoryResolver
  readonly #acceptanceGate?: TaskAcceptanceGate
  #state: Awaited<ReturnType<TaskCenterStore["read"]>> | null = null
  #initialization: Promise<void> | null = null
  #queue: Promise<unknown> = Promise.resolve()
  public constructor(store: TaskCenterStore, memory: TaskMemoryResolver, acceptanceGate?: TaskAcceptanceGate) {
    this.#store = store
    this.#memory = memory
    this.#acceptanceGate = acceptanceGate
  }
  async #ensure() {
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
  #task(id: string) {
    const task = this.#state!.tasks.find((item) => item.id === id)
    if (!task) throw new Error("Task not found")
    return task
  }
  #event(
    task: TaskRecord,
    action: TaskRecord["events"][number]["action"],
    who: string,
    details?: string,
    assignmentId?: string,
  ) {
    const event = {
      sequence: this.#state!.nextSequence++,
      at: now(),
      action,
      actor: actor(who),
      ...(details ? { details: clean(details, 2_000) } : {}),
      ...(assignmentId ? { assignmentId } : {}),
    } as const
    task.events.push(event)
    task.revision += 1
    task.updatedAt = event.at
  }
  async #save(task: TaskRecord) {
    await this.#store.write(this.#state!)
    const snapshot = structuredClone(task)
    const last = snapshot.events.at(-1)
    if (last)
      this.changed.emit({ id: snapshot.id, status: snapshot.status, revision: snapshot.revision, action: last.action })
    return snapshot
  }
  async #validateMemoryReferences(memory: CreateTaskInput["memory"]) {
    if (!memory.length || memory.length > 32) throw new Error("Task memory references are required")
    const ids = new Set<string>()
    for (const ref of memory) {
      if (ids.has(ref.id)) throw new Error("Duplicate task memory reference")
      ids.add(ref.id)
      const current = await this.#memory.get(ref.id)
      if (!current || current.status !== "active" || current.layer !== ref.layer || current.revision !== ref.revision)
        throw new Error("Task memory reference is stale or invalid")
    }
  }
  public async list() {
    await this.#ensure()
    return structuredClone(this.#state!.tasks).sort((a, b) => b.updatedAt - a.updatedAt)
  }
  public async get(id: string) {
    await this.#ensure()
    return structuredClone(this.#task(id))
  }
  public async create(input: CreateTaskInput) {
    return this.#mutate(async () => {
      await this.#ensure()
      await this.#validateMemoryReferences(input.memory)
      const id = input.id?.trim() || randomUUID()
      if (this.#state!.tasks.some((item) => item.id === id)) throw new Error("Task id already exists")
      const at = now()
      const initialAssignments = input.assignments?.length ? assignmentInputs(input.assignments) : []
      const task: TaskRecord = {
        id,
        title: clean(input.title, 240),
        goal: clean(input.goal, 8_000),
        status: "draft",
        revision: 1,
        cycle: 1,
        memory: input.memory.map((ref) => ({ ...ref })),
        assignments: initialAssignments.map((item) => ({
          id: randomUUID(),
          workerId: item.workerId,
          title: item.title,
          status: "queued" as const,
        })),
        assignmentHistory: [],
        createdAt: at,
        updatedAt: at,
        events: [{ sequence: this.#state!.nextSequence++, at, action: "created", actor: "system" }],
      }
      this.#state!.tasks.push(task)
      return this.#save(task)
    })
  }
  public async assign(id: string, inputs: TaskAssignmentInput[], who: string) {
    return this.#mutate(async () => {
      await this.#ensure()
      const task = this.#task(id)
      if (task.status !== "draft" && task.status !== "rework")
        throw new Error("Task cannot be assigned in its current state")
      const values = assignmentInputs(inputs)
      if (task.status === "rework") task.assignmentHistory.push(...structuredClone(task.assignments))
      task.assignments = values.map((item) => ({
        id: randomUUID(),
        workerId: item.workerId,
        title: item.title,
        status: "queued" as const,
      }))
      task.status = "assigned"
      this.#event(task, "assigned", who, values.length + " parallel assignments")
      return this.#save(task)
    })
  }
  public async start(id: string, who: string) {
    return this.#mutate(async () => {
      await this.#ensure()
      const task = this.#task(id)
      if (task.status !== "assigned" && task.status !== "rework")
        throw new Error("Task cannot start in its current state")
      if (!task.assignments.length) throw new Error("Task has no assignments")
      await this.#validateMemoryReferences(task.memory)
      const at = now()
      for (const item of task.assignments) {
        if (item.status === "approved") continue
        item.status = "running"
        item.startedAt = at
      }
      task.status = "executing"
      this.#event(task, "started", who, "Parallel execution started")
      return this.#save(task)
    })
  }
  public async submit(id: string, assignmentId: string, output: string, evidence: string[], who: string) {
    return this.#mutate(async () => {
      await this.#ensure()
      const task = this.#task(id)
      if (task.status !== "executing") throw new Error("Task is not executing")
      const item = task.assignments.find((assigned) => assigned.id === assignmentId)
      if (!item || item.status !== "running") throw new Error("Assignment is not running")
      item.output = clean(output, 8_000)
      item.evidence = evidence.map((entry) => clean(entry, 500)).slice(0, 16)
      item.submittedAt = now()
      item.status = "submitted"
      if (task.assignments.every((assigned) => assigned.status === "submitted" || assigned.status === "approved"))
        task.status = "reviewing"
      this.#event(task, "submitted", who, "Assignment submitted", assignmentId)
      return this.#save(task)
    })
  }
  public async review(input: TaskReviewInput) {
    return this.#mutate(async () => {
      await this.#ensure()
      const task = this.#state!.tasks.find((candidate) =>
        candidate.assignments.some((item) => item.id === input.assignmentId),
      )
      if (!task) throw new Error("Task not found")
      if (task.status !== "reviewing") throw new Error("Task is not ready for review")
      const item = task.assignments.find((assigned) => assigned.id === input.assignmentId)!
      if (item.status !== "submitted") throw new Error("Assignment is not awaiting review")
      item.reviewedAt = now()
      item.reviewComment = clean(input.comment, 2_000)
      item.status = input.decision === "approve" ? "approved" : "returned"
      this.#event(task, "reviewed", input.reviewer, input.comment, item.id)
      if (input.decision === "return") {
        task.status = "rework"
        task.cycle += 1
        this.#event(task, "returned", input.reviewer, input.comment, item.id)
      }
      return this.#save(task)
    })
  }
  public async accept(id: string, reviewer: string, comment: string) {
    return this.#mutate(async () => {
      await this.#ensure()
      const task = this.#task(id)
      if (task.status !== "reviewing" || task.assignments.some((item) => item.status !== "approved"))
        throw new Error("All assignments must be approved before acceptance")
      await this.#validateMemoryReferences(task.memory)
      task.status = "accepted"
      task.reviewer = actor(reviewer)
      task.acceptanceComment = clean(comment, 3_000)
      this.#event(task, "accepted", reviewer, comment)
      return this.#save(task)
    })
  }

  public async syncTeamProjection(id: string, projection: TeamTaskProjection, who = "澜汐") {
    return this.#mutate(async () => {
      await this.#ensure()
      const task = this.#task(id)
      if (task.teamRunId && task.teamRunId !== projection.binding.teamRunId)
        throw new Error("Task TeamRun binding changed")
      if (projection.stage === "accepted" && this.#acceptanceGate) {
        const gate = await this.#acceptanceGate.check(id, projection.binding.teamRunId)
        if (!gate.ok) {
          task.teamRunId = projection.binding.teamRunId
          task.teamStage = "blocked"
          task.teamStatus = projection.teamStatus
          task.acceptanceBlockReason = gate.reason
          this.#event(task, "team-synced", who, "最终验收阻断 · " + gate.reason)
          return this.#save(task)
        }
      }
      const previousStage = task.teamStage
      const nextStatus: TaskRecord["status"] =
        projection.stage === "accepted"
          ? "accepted"
          : projection.stage === "rework"
            ? "rework"
            : projection.stage === "reviewing"
              ? "reviewing"
              : projection.stage === "claimed" || projection.stage === "executing"
                ? "executing"
                : task.status
      const nextComment = projection.chiefComment ?? task.teamChiefComment
      const nextEvidence = reconcileTeamEvidence(task.teamEvidence ?? [], projection.evidence)
      if (
        task.teamRunId === projection.binding.teamRunId &&
        task.teamStage === projection.stage &&
        task.teamStatus === projection.teamStatus &&
        task.teamChiefComment === nextComment &&
        JSON.stringify(task.teamEvidence ?? []) === JSON.stringify(nextEvidence) &&
        task.status === nextStatus
      )
        return structuredClone(task)
      task.teamRunId = projection.binding.teamRunId
      task.teamStage = projection.stage
      task.teamStatus = projection.teamStatus
      delete task.acceptanceBlockReason
      if (projection.chiefComment) task.teamChiefComment = projection.chiefComment
      task.teamEvidence = nextEvidence
      if (projection.stage === "accepted") {
        task.status = "accepted"
        task.reviewer = actor(who)
        task.acceptanceComment = nextComment ?? "六名执行器专家已完成澜汐统一验收"
      } else if (projection.stage === "rework") {
        if (previousStage !== "rework") task.cycle += 1
        task.status = "rework"
      } else if (projection.stage === "reviewing") {
        task.status = "reviewing"
      } else if (projection.stage === "claimed" || projection.stage === "executing") {
        task.status = "executing"
      }
      const action = previousStage === undefined ? "team-bound" : "team-synced"
      this.#event(task, action, who, `TeamRun ${projection.binding.teamRunId} · ${projection.stage}`)
      return this.#save(task)
    })
  }
}

function reconcileTeamEvidence(
  existing: readonly TeamTaskEvidenceRecord[],
  incoming: readonly TeamTaskEvidenceRecord[],
): TeamTaskEvidenceRecord[] {
  const records = new Map(existing.map((record) => [record.teamTaskId, structuredClone(record)]))
  for (const record of incoming) records.set(record.teamTaskId, structuredClone(record))
  return [...records.values()].sort(
    (left, right) => left.startedAt - right.startedAt || left.teamTaskId.localeCompare(right.teamTaskId),
  )
}

export class TaskCenterServiceQuery
  extends ConnectionService<typeof TaskCenterService>
  implements IConnectionService<typeof TaskCenterService>
{
  readonly #manager: TaskCenterServiceImpl
  readonly #bridge?: TeamTaskBridge
  public constructor(manager: TaskCenterServiceImpl, bridge?: TeamTaskBridge) {
    super(TaskCenterService)
    this.#manager = manager
    this.#bridge = bridge
  }
  public list = () => this.#manager.list()
  public get = (id: string) => this.#manager.get(id)
  public create = (input: CreateTaskInput) => this.#manager.create(input)
  public assign = (id: string, assignments: TaskAssignmentInput[], actorName: string) =>
    this.#manager.assign(id, assignments, actorName)
  public start = (id: string, actorName: string) => this.#manager.start(id, actorName)
  public submit = (id: string, assignmentId: string, output: string, evidence: string[], actorName: string) =>
    this.#manager.submit(id, assignmentId, output, evidence, actorName)
  public review = (input: TaskReviewInput) => this.#manager.review(input)
  public accept = (id: string, reviewer: string, comment: string) => this.#manager.accept(id, reviewer, comment)
  public launchExperts = async (taskId: string, sourceRunId?: string) => {
    if (!this.#bridge) return { result: "unavailable" as const }
    const launched = await this.#bridge.launch(taskId, sourceRunId)
    if (launched.projection) await this.#manager.syncTeamProjection(taskId, launched.projection)
    return launched
  }
  public syncExperts = async (taskId: string) => {
    if (!this.#bridge) throw new Error("Expert bridge unavailable")
    const projection = await this.#bridge.sync(taskId)
    await this.#manager.syncTeamProjection(taskId, projection)
    return projection
  }
  public listExpertBindings = async () => {
    if (!this.#bridge) return []
    const projections = await this.#bridge.list()
    for (const projection of projections) await this.#manager.syncTeamProjection(projection.binding.taskId, projection)
    return projections
  }
  public stopExperts = (taskId: string) =>
    this.#bridge ? this.#bridge.stop(taskId) : Promise.resolve("unavailable" as const)
  public resumeExperts = (taskId: string) =>
    this.#bridge ? this.#bridge.resume(taskId) : Promise.resolve("unavailable" as const)
  public get changed() {
    return this.#manager.changed
  }
}
