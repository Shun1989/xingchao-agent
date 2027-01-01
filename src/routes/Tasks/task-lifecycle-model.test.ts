import type { TaskRecord } from "@/domain/xingchao/task-center.ts"

import { expect, test } from "vitest"
import { taskDvpHistory } from "./task-lifecycle-model.ts"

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
