import type { TaskAuditEvent, TaskMemoryReference, TaskRecord, TaskStatus } from "@/domain/xingchao/task-center.ts"
import type { DvpEvidenceDiff, DvpTeamEvidenceSnapshot } from "@/domain/xingchao/team-evidence-dvp.ts"

export type TaskLifecycleStatus = TaskStatus
export type MemoryLayer = TaskMemoryReference["layer"]
export type { TaskMemoryReference, TaskRecord }

export type TaskLifecycleEvent = TaskAuditEvent

export type TaskLifecycleRecord = TaskRecord
export type TaskLifecycleFilter = "all" | TaskLifecycleStatus

export interface TaskObservationEvent {
  id: string
  kind: string
  actor?: string
  at: number
  status?: string
  detail?: string
  blockReason?: string
  recoverAction?: string
}

export interface TaskObservationResource {
  id: string
  kind: string
  label: string
  status?: string
  summary?: string
}

export interface TaskObservationSnapshot {
  status?: string
  controlState?: string
  blocker?: string
  recoverAction?: string
  events: TaskObservationEvent[]
  resources: TaskObservationResource[]
}

function observationText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined
}

function observationNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

export function taskObservation(task: TaskLifecycleRecord): TaskObservationSnapshot {
  const raw = task as unknown as Record<string, unknown>
  const source = recordObject(raw.observability ?? raw.observation ?? raw.taskObservation) ?? raw
  const control = recordObject(source.control ?? raw.control)
  const rawEvents = Array.isArray(source.events) ? source.events : []
  const rawResources = Array.isArray(source.resources) ? source.resources : []
  const events = rawEvents
    .flatMap((value, index) => {
      const item = recordObject(value)
      if (!item) return []
      return [
        {
          id: observationText(item.id) ?? `event-${index + 1}`,
          kind: observationText(item.kind ?? item.type) ?? "event",
          ...(observationText(item.actor) ? { actor: observationText(item.actor) } : {}),
          at: observationNumber(item.at ?? item.timestamp ?? item.startedAt) ?? task.updatedAt,
          ...(observationText(item.status) ? { status: observationText(item.status) } : {}),
          ...(observationText(item.detail ?? item.details ?? item.message)
            ? { detail: observationText(item.detail ?? item.details ?? item.message) }
            : {}),
          ...(observationText(item.blockReason ?? item.reason)
            ? { blockReason: observationText(item.blockReason ?? item.reason) }
            : {}),
          ...(observationText(item.recoverAction ?? item.recovery)
            ? { recoverAction: observationText(item.recoverAction ?? item.recovery) }
            : {}),
        } satisfies TaskObservationEvent,
      ]
    })
    .sort((left, right) => left.at - right.at)
  const resources = rawResources.flatMap((value, index) => {
    const item = recordObject(value)
    if (!item) return []
    return [
      {
        id: observationText(item.id) ?? `resource-${index + 1}`,
        kind: observationText(item.kind ?? item.type) ?? "resource",
        label: observationText(item.label ?? item.name) ?? "未命名资源",
        ...(observationText(item.status) ? { status: observationText(item.status) } : {}),
        ...(observationText(item.summary ?? item.detail)
          ? { summary: observationText(item.summary ?? item.detail) }
          : {}),
      } satisfies TaskObservationResource,
    ]
  })
  return {
    ...(observationText(source.status) ? { status: observationText(source.status) } : {}),
    ...(observationText(control?.state) ? { controlState: observationText(control?.state) } : {}),
    ...(observationText(source.blocker ?? source.blockReason)
      ? { blocker: observationText(source.blocker ?? source.blockReason) }
      : {}),
    ...(observationText(source.recoverAction ?? source.recovery)
      ? { recoverAction: observationText(source.recoverAction ?? source.recovery) }
      : {}),
    events,
    resources,
  }
}

export interface TaskDvpHistoryView {
  snapshots: DvpTeamEvidenceSnapshot[]
  diffs: DvpEvidenceDiff[]
}

function recordObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

/** Reads optional DVP&R history fields without breaking tasks created before the bridge existed. */
export function taskDvpHistory(task: TaskLifecycleRecord): TaskDvpHistoryView {
  const raw = task as unknown as Record<string, unknown>
  const snapshotsRaw = raw.dvpEvidenceSnapshots ?? raw.dvpSnapshots ?? raw.dvpEvidenceHistory
  const snapshots = Array.isArray(snapshotsRaw)
    ? snapshotsRaw.filter((item): item is DvpTeamEvidenceSnapshot => {
        const value = recordObject(item)
        return Boolean(value?.id && value.planId && value.teamRunId && Array.isArray(value.links))
      })
    : []
  const diffsRaw = raw.dvpEvidenceDiffs ?? raw.dvpDiffs
  const diffs = Array.isArray(diffsRaw)
    ? diffsRaw.filter((item): item is DvpEvidenceDiff => {
        const value = recordObject(item)
        return Boolean(
          value?.toId && Array.isArray(value.added) && Array.isArray(value.changed) && Array.isArray(value.removed),
        )
      })
    : []
  return { snapshots, diffs }
}

export interface TaskEvidenceChainEntry {
  id: string
  kind: string
  owner?: string
  version?: number
  status?: string
  at?: number
  inputDigest?: string
  resultDigest?: string
  output?: string
  comment?: string
  evidence: string[]
}

export const lifecycleStatusLabel: Record<TaskLifecycleStatus | "all", string> = {
  all: "全部",
  draft: "草稿",
  assigned: "已分派",
  executing: "并行执行",
  reviewing: "待复核",
  rework: "整改中",
  accepted: "已验收",
}

export const memoryLayerLabel: Record<MemoryLayer, string> = {
  identity: "身份",
  project: "项目",
  episodic: "事件",
  semantic: "语义",
  procedural: "流程",
}

function objectValue(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined
}

function numberValue(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

function firstString(source: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = stringValue(source[key])
    if (value) return value
  }
  return undefined
}

/** Reads the versioned TeamRun reconciliation ledger while remaining compatible with older task records. */
export function taskEvidenceChain(task: TaskLifecycleRecord): TaskEvidenceChainEntry[] {
  const raw = task as unknown as Record<string, unknown>
  const container = objectValue(raw.reconciliation ?? raw.teamReconciliation ?? raw.evidenceChain ?? raw.teamEvidence)
  const values = Array.isArray(container)
    ? container
    : Array.isArray(container?.items)
      ? container.items
      : Array.isArray(raw.reconciliationItems)
        ? raw.reconciliationItems
        : []
  return values
    .map((value, index) => {
      const item = objectValue(value)
      if (!item) return null
      const output = objectValue(item.output)
      const evidenceSource = Array.isArray(item.evidence)
        ? item.evidence
        : Array.isArray(output?.evidence)
          ? output.evidence
          : []
      const evidence = evidenceSource.filter(
        (entry): entry is string => typeof entry === "string" && entry.trim().length > 0,
      )
      const comment = firstString(item, ["comment", "reason", "reviewComment"]) ?? stringValue(output?.comment)
      const decision = firstString(item, ["status", "decision"]) ?? stringValue(output?.decision)
      const deliverable =
        firstString(item, ["output", "deliverable"]) ?? stringValue(output?.deliverable) ?? stringValue(output?.kind)
      return {
        id: firstString(item, ["id", "teamTaskId", "taskId"]) ?? `evidence-${index + 1}`,
        kind: firstString(item, ["kind", "type", "phase"]) ?? "record",
        ...(firstString(item, ["owner", "role", "specialist"])
          ? { owner: firstString(item, ["owner", "role", "specialist"]) }
          : {}),
        ...(numberValue(item.version) !== undefined ? { version: numberValue(item.version) } : {}),
        ...(decision ? { status: decision } : {}),
        ...(numberValue(item.at ?? item.endedAt ?? item.startedAt) !== undefined
          ? { at: numberValue(item.at ?? item.endedAt ?? item.startedAt) }
          : {}),
        ...(firstString(item, ["inputDigest"]) ? { inputDigest: firstString(item, ["inputDigest"]) } : {}),
        ...(firstString(item, ["resultDigest"]) ? { resultDigest: firstString(item, ["resultDigest"]) } : {}),
        ...(comment ? { comment } : {}),
        ...(deliverable ? { output: deliverable } : {}),
        evidence,
      } satisfies TaskEvidenceChainEntry
    })
    .filter((entry): entry is TaskEvidenceChainEntry => entry !== null)
    .sort((left, right) => (right.at ?? 0) - (left.at ?? 0) || (right.version ?? 0) - (left.version ?? 0))
}

export function lifecycleProgress(task: Pick<TaskLifecycleRecord, "status" | "assignments">): number {
  if (task.status === "accepted") return 100
  const totalWorkers = task.assignments.length
  const completedWorkers = task.assignments.filter(
    (assignment) => assignment.status === "submitted" || assignment.status === "approved",
  ).length
  if (totalWorkers <= 0) return task.status === "draft" ? 0 : 25
  const workerProgress = Math.round((Math.min(completedWorkers, totalWorkers) / totalWorkers) * 75)
  const stageProgress =
    task.status === "draft" ? 0 : task.status === "assigned" ? 10 : task.status === "executing" ? 25 : 75
  return Math.min(99, workerProgress + stageProgress)
}

export function filterLifecycleTasks(
  tasks: readonly TaskLifecycleRecord[],
  filter: TaskLifecycleFilter,
  query: string,
): TaskLifecycleRecord[] {
  const needle = query.trim().toLocaleLowerCase()
  return tasks
    .filter((task) => filter === "all" || task.status === filter)
    .filter((task) => {
      if (!needle) return true
      const memory = task.memory.map((ref) => `${ref.layer} ${ref.id}`).join(" ")
      const workers = task.assignments.map((assignment) => `${assignment.workerId} ${assignment.title}`).join(" ")
      return `${task.title} ${task.goal} ${workers} ${memory}`.toLocaleLowerCase().includes(needle)
    })
    .sort((left, right) => right.updatedAt - left.updatedAt)
}

export function nextLifecycleActions(
  task: TaskLifecycleRecord,
): Array<"dispatch" | "startParallel" | "submitReview" | "returnForRework" | "accept"> {
  switch (task.status) {
    case "draft":
      return ["dispatch"]
    case "assigned":
      return ["startParallel"]
    case "executing":
      return task.assignments.length > 0 &&
        task.assignments.every((assignment) => assignment.status === "submitted" || assignment.status === "approved")
        ? ["submitReview"]
        : []
    case "reviewing":
      return ["returnForRework", "accept"]
    case "rework":
      return ["startParallel"]
    default:
      return []
  }
}
