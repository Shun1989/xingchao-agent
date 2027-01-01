import type { MemoryRecord } from "../../src/domain/xingchao/memory.ts"
import type { TaskRecord } from "../../src/domain/xingchao/task-center.ts"
import type { TaskContinuityState } from "../../src/domain/xingchao/task-continuity.ts"

import { describe, expect, it } from "vitest"
import { TaskContinuityManager } from "./task-continuity.ts"

const memory: MemoryRecord = {
  id: "project-1",
  layer: "project",
  title: "执行器项目约定",
  content: "保留 DVP&R 版本和复验记录",
  tags: ["project"],
  status: "active",
  revision: 2,
  createdAt: 1,
  updatedAt: 2,
}
const task: TaskRecord = {
  id: "task-1",
  title: "执行器验证",
  goal: "完成验证",
  status: "rework",
  revision: 1,
  cycle: 1,
  memory: [{ id: memory.id, layer: memory.layer, revision: 2 }],
  assignments: [],
  assignmentHistory: [],
  reworkReason: "补齐复验",
  createdAt: 1,
  updatedAt: 2,
  events: [{ sequence: 1, at: 2, action: "returned", actor: "澜汐", details: "补齐复验" }],
}
function fixture() {
  let state: TaskContinuityState = { version: 1, explanations: [], reminders: [], reviews: [], browserBindings: [] }
  const execution = {
    list: async () => [],
    create: async () => ({ id: "space-1" }),
  } as never
  const manager = new TaskContinuityManager(
    { read: async () => structuredClone(state), write: async (next) => void (state = structuredClone(next)) },
    { tasks: { get: async () => task, list: async () => [task] }, memories: { list: async () => [memory] }, execution },
  )
  return { manager, read: () => state }
}

describe("TaskContinuityManager", () => {
  it("explains task memory references without exposing private source data", async () => {
    const { manager } = fixture()
    const explanations = await manager.explain(task.id)
    expect(explanations[0]).toMatchObject({ memoryId: memory.id, layer: "project", revision: 2 })
    expect(explanations[0]?.impact).toContain("DVP&R")
  })
  it("creates actionable project reminders and a relationship review", async () => {
    const { manager } = fixture()
    const reminders = await manager.refreshReminders(task.id)
    expect(reminders[0]).toMatchObject({ source: "task", status: "pending" })
    const review = await manager.review(task.id)
    expect(review.openItems).toContain("补齐复验")
    expect(review.memoryCount).toBe(1)
  })
  it("binds a browser session to a task execution space", async () => {
    const { manager } = fixture()
    const binding = await manager.bindBrowser(task.id, "session-1")
    expect(binding).toMatchObject({ taskId: task.id, sessionId: "session-1", spaceId: "space-1" })
  })
})
