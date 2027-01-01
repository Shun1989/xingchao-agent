import type {
  CreateTaskExecutionSpaceInput,
  TaskExecutionStateStore,
} from "../../src/domain/xingchao/task-execution.ts"

import { describe, expect, it } from "vitest"
import { TaskExecutionManager } from "./task-execution.ts"

function fixture() {
  let state: TaskExecutionStateStore = { version: 1, spaces: [] }
  const observations: unknown[] = []
  let now = 1_000_000
  const manager = new TaskExecutionManager(
    { read: async () => structuredClone(state), write: async (next) => void (state = structuredClone(next)) },
    { now: () => now, observability: { append: async (input) => void observations.push(input) } },
  )
  return { manager, observations, advance: (ms: number) => void (now += ms) }
}

const input: CreateTaskExecutionSpaceInput = {
  taskId: "task-1",
  title: "执行器浏览器任务",
  idleTimeoutMs: 10_000,
  scopes: [
    {
      id: "browser-main",
      kind: "browser",
      label: "执行器资料页",
      permissions: ["read", "interact"],
      summary: "可读取和交互当前任务页面",
    },
    {
      id: "desktop-files",
      kind: "file",
      label: "任务评审文件",
      permissions: ["read", "write"],
      summary: "仅任务导出的评审文件",
    },
  ],
}

describe("TaskExecutionManager", () => {
  it("creates a redacted task space and records browser observation", async () => {
    const { manager, observations } = fixture()
    const space = await manager.create(input)
    expect(space.state).toBe("active")
    expect(space.scopes.map((item) => item.kind)).toEqual(["browser", "file"])
    expect(observations).toHaveLength(1)
  })
  it("requires step approval and blocks resume until a decision", async () => {
    const { manager } = fixture()
    const space = await manager.create(input)
    const approval = await manager.requestApproval(space.id, {
      scopeId: "browser-main",
      operation: "publish",
      label: "发布外部结果",
      risk: "high",
    })
    expect((await manager.get(space.id)).state).toBe("awaiting-user")
    await expect(manager.resume(space.id)).rejects.toThrow("Pending approval")
    await manager.decideApproval(space.id, approval.id, "approved", "澜汐")
    expect((await manager.get(space.id)).state).toBe("active")
  })
  it("supports takeover and releases an idle space", async () => {
    const { manager, advance } = fixture()
    const space = await manager.create(input)
    await manager.takeover(space.id, "用户")
    expect((await manager.get(space.id)).state).toBe("awaiting-user")
    await manager.resume(space.id, "用户")
    advance(10_000)
    expect((await manager.releaseIdle()).map((item) => item.state)).toEqual(["released"])
  })
  it("rejects sensitive scope and event content", async () => {
    const { manager } = fixture()
    await expect(manager.create({ ...input, title: "C:\\private" })).rejects.toThrow()
    const space = await manager.create(input)
    await expect(
      manager.record({ taskId: "task-1", kind: "file", status: "ready", summary: "bearer token" }),
    ).rejects.toThrow()
    await expect(manager.touch(space.id, "missing")).rejects.toThrow("Execution scope not found")
  })
})
