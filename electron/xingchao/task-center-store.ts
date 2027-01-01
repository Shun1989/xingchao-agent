import type { TaskCenterState, TaskRecord } from "../../src/domain/xingchao/task-center.ts"

import { readFile } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import { specialists } from "../../src/domain/xingchao/actuator-team.ts"
import { atomicWriteText } from "../atomic-file.ts"
import { isMissingFileError, logStoreReadFailure } from "../store-diagnostics.ts"

const id = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/)
const text = (max: number) => z.string().min(1).max(max)
const memoryRef = z.strictObject({
  id,
  layer: z.enum(["identity", "project", "episodic", "semantic", "procedural"]),
  revision: z.number().int().positive(),
})
const assignment = z.strictObject({
  id,
  workerId: id,
  title: text(240),
  status: z.enum(["queued", "running", "submitted", "approved", "returned"]),
  output: z.string().max(8_000).optional(),
  evidence: z.array(text(500)).max(16).optional(),
  startedAt: z.number().int().nonnegative().optional(),
  submittedAt: z.number().int().nonnegative().optional(),
  reviewedAt: z.number().int().nonnegative().optional(),
  reviewComment: z.string().max(2_000).optional(),
})
const audit = z.strictObject({
  sequence: z.number().int().positive(),
  at: z.number().int().nonnegative(),
  action: z.enum([
    "created",
    "assigned",
    "started",
    "submitted",
    "reviewed",
    "returned",
    "accepted",
    "team-bound",
    "team-synced",
  ]),
  actor: text(160),
  details: z.string().max(2_000).optional(),
  assignmentId: id.optional(),
})
const teamEvidence = z.strictObject({
  teamRunId: id,
  teamTaskId: id,
  kind: z.enum(["work", "review", "chief"]),
  owner: z.enum(["input", "transmission", "modeling", "assembly", "drawing", "acceptance", "chief"]),
  role: z.enum(["input", "transmission", "modeling", "assembly", "drawing", "acceptance", "chief"]),
  version: z.number().int().positive(),
  inputDigest: z.string().length(64).optional(),
  resultDigest: z.string().length(64).optional(),
  startedAt: z.number().int().nonnegative(),
  endedAt: z.number().int().nonnegative().optional(),
  at: z.number().int().nonnegative().optional(),
  status: z.enum(["running", "submitted", "approved", "returned", "accepted", "failed"]).optional(),
  output: z
    .discriminatedUnion("kind", [
      z.strictObject({
        kind: z.literal("work"),
        deliverable: z.string().min(1).max(3_000),
        evidence: z.array(z.string().min(1).max(300)).max(8),
        unresolved: z.array(z.string().min(1).max(300)).max(8),
      }),
      z.strictObject({
        kind: z.literal("review"),
        decision: z.enum(["approve", "return"]),
        comment: z.string().min(1).max(1_200),
      }),
      z.strictObject({
        kind: z.literal("chief"),
        decision: z.enum(["accept", "return"]),
        comment: z.string().min(1).max(3_000),
        returns: z.array(z.strictObject({ role: z.enum(specialists), reason: z.string().min(1).max(600) })).max(6),
      }),
    ])
    .optional(),
  evidence: z.array(text(500)).max(16).optional(),
  comment: z.string().max(3_000).optional(),
  error: z.enum(["interrupted", "cancelled", "model", "invalid", "timeout", "stale"]).optional(),
})
const task = z.strictObject({
  id,
  title: text(240),
  goal: text(8_000),
  status: z.enum(["draft", "assigned", "executing", "reviewing", "rework", "accepted"]),
  revision: z.number().int().positive(),
  cycle: z.number().int().positive(),
  memory: z.array(memoryRef).max(32),
  assignments: z.array(assignment).max(64),
  assignmentHistory: z.array(assignment).max(256),
  teamRunId: id.optional(),
  teamStage: z
    .enum(["unbound", "claimed", "executing", "reviewing", "rework", "accepted", "blocked", "paused"])
    .optional(),
  teamStatus: z.enum(["running", "paused", "accepted", "blocked"]).optional(),
  teamChiefComment: z.string().max(3_000).optional(),
  teamEvidence: z.array(teamEvidence).max(512).optional(),
  acceptanceBlockReason: z.string().max(2_000).optional(),
  reworkReason: z.string().max(2_000).optional(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  events: z.array(audit).min(1).max(512),
  reviewer: text(160).optional(),
  acceptanceComment: z.string().max(3_000).optional(),
})
const state = z.strictObject({
  version: z.literal(1),
  nextSequence: z.number().int().positive(),
  tasks: z.array(task).max(1_024),
})

export function emptyTaskCenterState(): TaskCenterState {
  return { version: 1, nextSequence: 1, tasks: [] }
}

export function normalizeTaskCenterState(value: unknown): TaskCenterState {
  const parsed = state.parse(value)
  const taskIds = new Set<string>()
  for (const item of parsed.tasks) {
    if (taskIds.has(item.id)) throw new Error("Duplicate task id")
    taskIds.add(item.id)
    const assignmentIds = new Set<string>()
    for (const assigned of [...item.assignments, ...item.assignmentHistory]) {
      if (assignmentIds.has(assigned.id)) throw new Error("Duplicate task assignment id")
      assignmentIds.add(assigned.id)
    }
    const sequences = item.events.map((event) => event.sequence)
    if (new Set(sequences).size !== sequences.length) throw new Error("Duplicate task event sequence")
    if (sequences.some((sequence) => sequence >= parsed.nextSequence))
      throw new Error("Task event sequence exceeds ledger")
  }
  return parsed
}

export interface TaskCenterStoreDeps {
  readText(filePath: string): Promise<string>
  writeText(filePath: string, content: string): Promise<void>
}
const defaultDeps: TaskCenterStoreDeps = {
  readText: (filePath) => readFile(filePath, "utf8"),
  writeText: (filePath, content) => atomicWriteText(filePath, content, { mode: 0o600 }),
}

export class TaskCenterStore {
  readonly #file: string
  readonly #deps: TaskCenterStoreDeps
  public constructor(userDataDirectory: string, deps: TaskCenterStoreDeps = defaultDeps) {
    this.#file = path.join(userDataDirectory, "xingchao-task-center.json")
    this.#deps = deps
  }
  public async read(): Promise<TaskCenterState> {
    try {
      return normalizeTaskCenterState(JSON.parse(await this.#deps.readText(this.#file)))
    } catch (error) {
      if (isMissingFileError(error)) return emptyTaskCenterState()
      logStoreReadFailure("Task center", this.#file, error)
      throw error
    }
  }
  public async write(value: TaskCenterState): Promise<void> {
    const validated = normalizeTaskCenterState(value)
    await this.#deps.writeText(this.#file, JSON.stringify(validated, null, 2) + "\n")
  }
}

export type PersistedTask = TaskRecord
