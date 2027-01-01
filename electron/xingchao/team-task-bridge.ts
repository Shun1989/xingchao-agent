import type { Specialist, TeamRequest, TeamResult, TeamRun, TeamTask } from "../../src/domain/xingchao/actuator-team.ts"
import type { TaskRecord } from "../../src/domain/xingchao/task-center.ts"
import type {
  TeamTaskBinding,
  TeamTaskExpertProgress,
  TeamTaskLaunchResult,
  TeamTaskProjection,
  TeamTaskStage,
} from "../../src/domain/xingchao/team-task-bridge.ts"

import { readFile, stat } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import { specialists } from "../../src/domain/xingchao/actuator-team.ts"
import { reconcileTeamRunEvidence } from "../../src/domain/xingchao/team-task-reconciliation.ts"
import { atomicWriteText } from "../atomic-file.ts"
import { ServiceEvent } from "../service-events.ts"

export interface TeamTaskBridgeStore {
  read(): Promise<TeamTaskBinding[]>
  write(bindings: TeamTaskBinding[]): Promise<void>
}

const bindingSchema = z.strictObject({
  taskId: z.string().min(1).max(160),
  teamRunId: z.string().min(1).max(160),
  taskRevision: z.number().int().positive(),
  goal: z.string().min(1).max(8000),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
})
const bridgeLedgerSchema = z.strictObject({ schema: z.literal(1), bindings: z.array(bindingSchema).max(1024) })
const maxBytes = 4 * 1024 * 1024

export function teamTaskBridgeFiles(profile: string): TeamTaskBridgeStore {
  const file = path.join(profile, "xingchao-team-task-bindings.json")
  return {
    async read() {
      try {
        const info = await stat(file)
        if (!info.isFile() || info.size > maxBytes) throw new Error("storage")
        const parsed = bridgeLedgerSchema.parse(JSON.parse(await readFile(file, "utf8")))
        if (new Set(parsed.bindings.map((binding) => binding.taskId)).size !== parsed.bindings.length)
          throw new Error("duplicate task binding")
        if (new Set(parsed.bindings.map((binding) => binding.teamRunId)).size !== parsed.bindings.length)
          throw new Error("duplicate team binding")
        return parsed.bindings
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return []
        throw new Error("storage")
      }
    },
    async write(bindings) {
      const parsed = bridgeLedgerSchema.parse({ schema: 1, bindings })
      if (new Set(parsed.bindings.map((binding) => binding.taskId)).size !== parsed.bindings.length)
        throw new Error("duplicate task binding")
      if (new Set(parsed.bindings.map((binding) => binding.teamRunId)).size !== parsed.bindings.length)
        throw new Error("duplicate team binding")
      const data = JSON.stringify(parsed) + "\n"
      if (Buffer.byteLength(data) > maxBytes) throw new Error("storage")
      await atomicWriteText(file, data, { mode: 0o600 })
    },
  }
}

export interface TeamTaskBridgeTaskReader {
  get(id: string): Promise<TaskRecord>
}

export interface TeamTaskBridgeTeamReader {
  list(): Promise<TeamRun[]>
  start(input: TeamRequest): Promise<TeamResult>
  stop(id: string): Promise<TeamResult>
  resume(id: string): Promise<TeamResult>
}

export interface TeamTaskBridgeDeps {
  tasks: TeamTaskBridgeTaskReader
  teams: TeamTaskBridgeTeamReader
  store: TeamTaskBridgeStore
  now?: () => number
}

function latest<T extends TeamTask>(items: T[], owner: Specialist): T | undefined {
  return items
    .filter((item) => item.owner === owner)
    .sort((left, right) => right.version - left.version)
    .at(0)
}

function stageFor(run: TeamRun, expertProgress: TeamTaskExpertProgress[]): TeamTaskStage {
  if (run.status === "accepted") return "accepted"
  if (run.status === "blocked") return "blocked"
  if (run.status === "paused") return "paused"
  const chief = run.tasks
    .filter((task) => task.kind === "chief")
    .sort((left, right) => right.version - left.version)
    .at(0)
  if (chief?.output?.kind === "chief" && chief.output.decision === "return") return "rework"
  if (expertProgress.some((item) => item.workVersion && item.workVersion > 1)) return "rework"
  if (run.tasks.some((task) => task.kind === "review")) return "reviewing"
  if (run.tasks.some((task) => task.kind === "work")) return "executing"
  return "claimed"
}

function project(binding: TeamTaskBinding, run: TeamRun): TeamTaskProjection {
  const work = run.tasks.filter((task) => task.kind === "work")
  const reviews = run.tasks.filter((task) => task.kind === "review")
  const chiefs = run.tasks.filter((task) => task.kind === "chief").sort((left, right) => right.version - left.version)
  const expertProgress = specialists.map((specialist): TeamTaskExpertProgress => {
    const workTask = latest(work, specialist)
    const reviewTask = latest(reviews, specialist)
    return {
      specialist,
      ...(workTask ? { workTaskId: workTask.id, workVersion: workTask.version } : {}),
      workStatus: !workTask
        ? "queued"
        : workTask.error
          ? "failed"
          : workTask.endedAt === undefined
            ? "running"
            : "submitted",
      ...(reviewTask ? { reviewTaskId: reviewTask.id } : {}),
      ...(reviewTask?.output?.kind === "review" ? { reviewDecision: reviewTask.output.decision } : {}),
    }
  })
  return {
    binding: structuredClone(binding),
    stage: stageFor(run, expertProgress),
    teamStatus: run.status,
    ...(run.reason ? { teamReason: run.reason } : {}),
    claimedCount: run.tasks.length,
    activeCount: run.tasks.filter((task) => task.endedAt === undefined).length,
    completedCount: run.tasks.filter((task) => task.output !== undefined).length,
    expertProgress,
    reviewCount: reviews.filter((task) => task.output?.kind === "review").length,
    returnedCount: reviews.filter((task) => task.output?.kind === "review" && task.output.decision === "return").length,
    ...(chiefs[0]?.output?.kind === "chief"
      ? { chiefDecision: chiefs[0].output.decision, chiefComment: chiefs[0].output.comment }
      : {}),
    evidence: reconcileTeamRunEvidence(run),
    teamRunUpdatedAt: run.updatedAt,
  }
}

function assertSixAssignments(task: TaskRecord): void {
  const workers = task.assignments.map((assignment) => assignment.workerId)
  if (workers.length !== specialists.length || new Set(workers).size !== specialists.length)
    throw new Error("Task must be assigned to all six actuator specialists")
  if (specialists.some((specialist) => !workers.includes(specialist)))
    throw new Error("Task assignments must match the six actuator specialists")
}

export class TeamTaskBridge {
  public readonly changed = new ServiceEvent<{ taskId: string; teamRunId: string; stage: TeamTaskStage }>()
  readonly #deps: TeamTaskBridgeDeps
  readonly #now: () => number
  #bindings: TeamTaskBinding[] | null = null
  #initialization: Promise<void> | null = null
  #queue: Promise<unknown> = Promise.resolve()

  public constructor(deps: TeamTaskBridgeDeps) {
    this.#deps = deps
    this.#now = deps.now ?? Date.now
  }

  async #ensure(): Promise<void> {
    if (!this.#initialization)
      this.#initialization = this.#deps.store
        .read()
        .then((bindings) => void (this.#bindings = structuredClone(bindings)))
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

  async #save(): Promise<void> {
    await this.#deps.store.write(structuredClone(this.#bindings ?? []))
  }

  async #runFor(binding: TeamTaskBinding): Promise<TeamRun> {
    const run = (await this.#deps.teams.list()).find((item) => item.id === binding.teamRunId)
    if (!run) throw new Error("Bound TeamRun not found")
    if (run.goal !== binding.goal) throw new Error("Bound TeamRun goal changed")
    return run
  }

  public async launch(taskId: string, sourceRunId?: string): Promise<TeamTaskLaunchResult> {
    return this.#mutate(async () => {
      await this.#ensure()
      const task = await this.#deps.tasks.get(taskId)
      if (task.status !== "assigned" && task.status !== "rework") throw new Error("Task is not ready for expert launch")
      assertSixAssignments(task)
      if (this.#bindings!.some((binding) => binding.taskId === taskId)) throw new Error("Task already has a TeamRun")
      const before = new Set((await this.#deps.teams.list()).map((run) => run.id))
      const result = await this.#deps.teams.start({ goal: task.goal, ...(sourceRunId ? { sourceRunId } : {}) })
      if (result !== "done") return { result }
      const created = (await this.#deps.teams.list())
        .filter((run) => !before.has(run.id) && run.goal === task.goal)
        .sort((left, right) => right.createdAt - left.createdAt)[0]
      if (!created) throw new Error("TeamRun was not created")
      const binding: TeamTaskBinding = {
        taskId,
        teamRunId: created.id,
        taskRevision: task.revision,
        goal: task.goal,
        createdAt: this.#now(),
        updatedAt: this.#now(),
      }
      this.#bindings!.push(binding)
      await this.#save()
      const projection = project(binding, created)
      this.changed.emit({ taskId, teamRunId: created.id, stage: projection.stage })
      return { result, projection }
    })
  }

  public async sync(taskId: string, notify = true): Promise<TeamTaskProjection> {
    await this.#ensure()
    const binding = this.#bindings!.find((item) => item.taskId === taskId)
    if (!binding) throw new Error("Task has no TeamRun binding")
    const task = await this.#deps.tasks.get(taskId)
    if (task.goal !== binding.goal) throw new Error("Task goal changed after TeamRun binding")
    const run = await this.#runFor(binding)
    const projection = project(binding, run)
    if (notify) this.changed.emit({ taskId, teamRunId: run.id, stage: projection.stage })
    return projection
  }

  public async list(): Promise<TeamTaskProjection[]> {
    await this.#ensure()
    const projections: TeamTaskProjection[] = []
    for (const binding of this.#bindings!) {
      try {
        projections.push(await this.sync(binding.taskId, false))
      } catch {
        // A missing or changed TeamRun remains visible through its durable binding.
      }
    }
    return projections
  }

  public async stop(taskId: string): Promise<TeamResult> {
    await this.#ensure()
    const binding = this.#bindings!.find((item) => item.taskId === taskId)
    if (!binding) throw new Error("Task has no TeamRun binding")
    return this.#deps.teams.stop(binding.teamRunId)
  }

  public async resume(taskId: string): Promise<TeamResult> {
    await this.#ensure()
    const binding = this.#bindings!.find((item) => item.taskId === taskId)
    if (!binding) throw new Error("Task has no TeamRun binding")
    return this.#deps.teams.resume(binding.teamRunId)
  }
}
