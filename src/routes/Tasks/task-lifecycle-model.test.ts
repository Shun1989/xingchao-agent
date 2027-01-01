import type { TaskRecord } from "@/domain/xingchao/task-center.ts"

import { expect, test } from "vitest"
import { taskDvpHistory, taskObservation } from "./task-lifecycle-model.ts"

const task = (extra: Record<string, unknown> = {}): TaskRecord => ({
  id: "task-1",
  title: "DVP&R 回放",
  goal: "闭环",
  status: "accepted",
  revision: 4,
  cycle: 1,
  memory: [],
  assignments: [],
  assignmentHistory: [],
  createdAt: 1,
  updatedAt: 4,
  events: [{ sequence: 1, at: 1, action: "created", actor: "system" }],
  ...extra,
})

test("taskDvpHistory reads snapshots, diffs and tolerates legacy absence", () => {
  const snapshot = {
    id: "snapshot-1",
    planId: "plan-1",
    planVersion: "2",
    dvpItem: "DV-01",
    teamRunId: "team-1",
    capturedAt: 10,
    links: [],
    retests: [],
  }
  const diff = { toId: "snapshot-1", added: [], changed: [], removed: [], retestsAdded: [] }
  expect(taskDvpHistory(task({ dvpEvidenceSnapshots: [snapshot], dvpEvidenceDiffs: [diff] }))).toEqual({
    snapshots: [snapshot],
    diffs: [diff],
  })
  expect(taskDvpHistory(task())).toEqual({ snapshots: [], diffs: [] })
})

test("taskObservation exposes the P1 execution workspace without leaking raw paths", () => {
  const observation = taskObservation(
    task({
      observability: {
        workspace: { id: "browser-1", kind: "browser", label: "项目浏览器空间", status: "awaiting-user" },
        scopes: [{ id: "scope-1", action: "click", target: "审批按钮", access: "write", status: "pending" }],
        approvals: [{ id: "step-1", label: "提交受控表单", status: "pending", required: true }],
        idleRelease: { enabled: true, state: "armed", timeoutSeconds: 300 },
      },
    }),
  )
  expect(observation.workspace?.label).toBe("项目浏览器空间")
  expect(observation.scopes[0]).toMatchObject({ action: "click", access: "write" })
  expect(observation.approvals[0]?.status).toBe("pending")
  expect(observation.idleRelease).toMatchObject({ enabled: true, timeoutSeconds: 300 })
  expect(JSON.stringify(observation)).not.toMatch(/[A-Z]:\\|bearer|api[_-]?key/iu)
})
