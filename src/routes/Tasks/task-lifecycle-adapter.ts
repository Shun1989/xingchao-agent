import type { ConnectionClientService } from "../../../electron/ipc/connection.ts"
import type { TaskCenterService } from "../../../electron/xingchao/task-center-common.ts"
import type { TeamEvidenceDvpService } from "../../../electron/xingchao/team-evidence-dvp-common.ts"
import type { TaskLifecycleEvent } from "./task-lifecycle-model.ts"
import type { TaskLifecycleActions } from "./TaskLifecyclePanel.tsx"

/** Adapts the real TaskCenterService IPC contract to the lifecycle panel. */
export function createTaskLifecycleActions(
  service: ConnectionClientService<TaskCenterService>,
  dvpService: ConnectionClientService<TeamEvidenceDvpService>,
  actor = "澜汐",
): TaskLifecycleActions {
  return {
    list: () => service.invoke("list"),
    create: (input) =>
      service.invoke("create", {
        title: input.title,
        goal: input.goal,
        memory: input.memoryRefs,
        assignments: input.assigneeIds.map((workerId) => ({ workerId, title: "执行任务" })),
      }),
    dispatch: (id, assigneeIds) =>
      service.invoke(
        "assign",
        id,
        assigneeIds.map((workerId) => ({ workerId, title: "执行任务" })),
        actor,
      ),
    startParallel: (id) => service.invoke("start", id, actor),
    submitAssignment: (id, assignmentId, output, evidence) =>
      service.invoke("submit", id, assignmentId, output, evidence, actor),
    reviewAssignment: (id, assignmentId, decision, comment) =>
      service.invoke("review", { assignmentId, reviewer: actor, decision, comment }),
    submitReview: (id) => service.invoke("get", id),
    returnForRework: async (id, reason) => {
      const task = await service.invoke("get", id)
      const assignment = task.assignments.find((item) => item.status === "submitted")
      if (!assignment) throw new Error("没有可复核的执行项")
      return service.invoke("review", {
        assignmentId: assignment.id,
        reviewer: actor,
        decision: "return",
        comment: reason,
      })
    },
    accept: (id, note) => service.invoke("accept", id, actor, note || "统一验收通过"),
    launchExperts: (id, sourceRunId) => service.invoke("launchExperts", id, sourceRunId),
    syncExperts: (id) => service.invoke("syncExperts", id),
    listExpertBindings: () => service.invoke("listExpertBindings"),
    stopExperts: (id) => service.invoke("stopExperts", id),
    resumeExperts: (id) => service.invoke("resumeExperts", id),
    listDvpPlans: () => dvpService.invoke("listPlans"),
    listDvpSnapshots: (planId) => dvpService.invoke("list", planId),
    bindDvp: (taskId, planId) => dvpService.invoke("bindTask", taskId, planId),
    diffDvp: (fromId, toId) => dvpService.invoke("diff", fromId, toId),
    attachDvpRetest: (snapshotId, input) => dvpService.invoke("attachRetest", snapshotId, input),
    exportDvp: (snapshotId) => dvpService.invoke("exportMarkdown", snapshotId),
    onChanged: (listener) => service.serverEvents.on("taskChanged", () => listener({} as TaskLifecycleEvent)),
  }
}
