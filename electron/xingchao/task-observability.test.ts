import type { TaskObservabilityState } from "../../src/domain/xingchao/task-observability.ts"

import { describe, expect, it } from "vitest"
import { TaskObservabilityManager } from "./task-observability.ts"

function fixture() {
  let state: TaskObservabilityState = { version: 1, nextSequence: 1, events: [], controls: [] }
  const manager = new TaskObservabilityManager({
    read: async () => structuredClone(state),
    write: async (next) => {
      state = structuredClone(next)
    },
  })
  return { manager, read: () => state }
}

describe("TaskObservabilityManager", () => {
  it("persists an ordered replayable event timeline and resource snapshots", async () => {
    const { manager } = fixture()
    await manager.append({
      taskId: "task-1",
      kind: "team-run",
      actor: "澜汐",
      status: "running",
      sourceRevision: "P1",
      resource: { id: "team-1", kind: "file", label: "TeamRun 证据包", revision: "P1", digest: "a".repeat(64) },
      summary: "六岗协作启动",
    })
    await manager.append({
      taskId: "task-1",
      parentId: "team-1",
      kind: "team-task",
      actor: "齿澜",
      status: "submitted",
      summary: "传动专家交稿",
    })
    expect((await manager.list("task-1")).map((item) => item.sequence)).toEqual([1, 2])
    expect((await manager.resources("task-1"))[0]?.digest).toBe("a".repeat(64))
  })
  it("exposes pause, takeover, resume and stop with recovery metadata", async () => {
    const { manager } = fixture()
    expect((await manager.pause("task-1", "等待用户确认")).state).toBe("paused")
    expect((await manager.takeover("task-1")).state).toBe("awaiting-user")
    expect((await manager.resume("task-1")).state).toBe("running")
    expect((await manager.stop("task-1", "用户取消")).state).toBe("stopped")
    expect((await manager.control("task-1")).reason).toBe("用户取消")
  })
  it("rejects paths and credential-like strings", async () => {
    const { manager } = fixture()
    await expect(
      manager.append({
        taskId: "task-1",
        kind: "file",
        actor: "user",
        status: "ready",
        summary: "C:\\private\\part.SLDPRT",
      }),
    ).rejects.toThrow()
  })
})
