import type { TaskAuditEvent, TaskMemoryReference, TaskRecord, TaskStatus } from "@/domain/xingchao/task-center.ts"

export type TaskLifecycleStatus = TaskStatus
export type MemoryLayer = TaskMemoryReference["layer"]
export type { TaskMemoryReference, TaskRecord }

export type TaskLifecycleEvent = TaskAuditEvent

export type TaskLifecycleRecord = TaskRecord
export type TaskLifecycleFilter = "all" | TaskLifecycleStatus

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
