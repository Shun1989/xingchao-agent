import type { MemoryRecord } from "../../src/domain/xingchao/memory.ts"
import type { TeamTaskProjection } from "../../src/domain/xingchao/team-task-bridge.ts"

import { describe, expect, it } from "vitest"
import { TaskCenterServiceImpl } from "./task-center-service.ts"
import { TaskCenterStore, emptyTaskCenterState } from "./task-center-store.ts"

const memories: MemoryRecord[] = [
  {
    id: "m1",
    layer: "identity",
    title: "I",
    content: "identity",
    tags: [],
    status: "active",
    revision: 2,
    createdAt: 1,
    updatedAt: 2,
  },
  {
    id: "m2",
    layer: "project",
    title: "P",
    content: "project",
    tags: [],
    status: "active",
    revision: 1,
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: "m3",
    layer: "episodic",
    title: "E",
    content: "episode",
    tags: [],
    status: "active",
    revision: 1,
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: "m4",
    layer: "semantic",
    title: "S",
    content: "semantic",
    tags: [],
    status: "active",
    revision: 1,
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: "m5",
    layer: "procedural",
    title: "R",
    content: "procedure",
    tags: [],
    status: "active",
    revision: 1,
    createdAt: 1,
    updatedAt: 1,
  },
]
const refs = memories.map(({ id, layer, revision }) => ({ id, layer, revision }))
function setup(
  gate: { check(taskId: string, teamRunId: string): Promise<{ ok: true } | { ok: false; reason: string }> } = {
    check: async () => ({ ok: true }),
  },
) {
  let state = emptyTaskCenterState()
  const store = new TaskCenterStore("unused", {
    readText: async () => JSON.stringify(state),
    writeText: async (_file, content) => {
      state = JSON.parse(content)
    },
  })
  const service = new TaskCenterServiceImpl(store, { get: async (id) => memories.find((item) => item.id === id) }, gate)
  return { service, read: () => state }
}

describe("TaskCenterServiceImpl", () => {
  it("binds all five memory layers and rejects stale references", async () => {
    const { service } = setup()
    const task = await service.create({ id: "task-1", title: "整机验收", goal: "完成验收闭环", memory: refs })
    expect(task.status).toBe("draft")
    expect(task.memory.map((item) => item.layer)).toEqual(["identity", "project", "episodic", "semantic", "procedural"])
    await expect(
      service.create({ id: "task-2", title: "过期", goal: "x", memory: [{ ...refs[0], revision: 1 }] }),
    ).rejects.toThrow("stale")
  })

  it("supports parallel execution, review return, rework, and unified acceptance", async () => {
    const { service, read } = setup()
    await service.create({ id: "task-1", title: "并行任务", goal: "交付", memory: refs })
    await service.assign(
      "task-1",
      [
        { workerId: "transmission", title: "传动" },
        { workerId: "modeling", title: "建模" },
      ],
      "chief",
    )
    const started = await service.start("task-1", "chief")
    expect(started.status).toBe("executing")
    expect(started.assignments.every((item) => item.status === "running")).toBe(true)
    await service.submit("task-1", started.assignments[0]!.id, "传动结果", ["依据 A"], "transmission")
    const waiting = await service.submit("task-1", started.assignments[1]!.id, "建模结果", ["依据 B"], "modeling")
    expect(waiting.status).toBe("reviewing")
    const returned = await service.review({
      assignmentId: waiting.assignments[0]!.id,
      reviewer: "chief",
      decision: "return",
      comment: "补齐尺寸链",
    })
    expect(returned.status).toBe("rework")
    expect(returned.cycle).toBe(2)
    await service.assign("task-1", [{ workerId: "transmission", title: "传动整改" }], "chief")
    expect((await service.get("task-1")).assignmentHistory).toHaveLength(2)
    const rerun = await service.start("task-1", "chief")
    await service.submit("task-1", rerun.assignments[0]!.id, "整改结果", ["依据 C"], "transmission")
    const review = await service.review({
      assignmentId: (await service.get("task-1")).assignments[0]!.id,
      reviewer: "chief",
      decision: "approve",
      comment: "通过",
    })
    expect(review.status).toBe("reviewing")
    const accepted = await service.accept("task-1", "chief", "统一验收通过")
    expect(accepted.status).toBe("accepted")
    expect(accepted.events.map((event) => event.action)).toEqual(
      expect.arrayContaining(["created", "assigned", "started", "submitted", "reviewed", "returned", "accepted"]),
    )
    expect(read().nextSequence).toBeGreaterThan(1)
  })

  it("serializes concurrent mutations and prevents skipped transitions", async () => {
    const { service } = setup()
    await service.create({ id: "task-1", title: "串行", goal: "x", memory: refs })
    await expect(service.start("task-1", "chief")).rejects.toThrow("cannot start")
    await service.assign("task-1", [{ workerId: "worker", title: "工作" }], "chief")
    const starts = await Promise.allSettled([service.start("task-1", "chief"), service.start("task-1", "chief")])
    expect(starts.filter((item) => item.status === "fulfilled")).toHaveLength(1)
    expect(starts.filter((item) => item.status === "rejected")).toHaveLength(1)
    await expect(service.accept("task-1", "chief", "x")).rejects.toThrow("approved")
  })

  it("persists TeamRun evidence idempotently without replacing earlier records", async () => {
    const { service } = setup()
    await service.create({ id: "task-1", title: "证据回写", goal: "闭环", memory: refs })
    const projection: TeamTaskProjection = {
      binding: { taskId: "task-1", teamRunId: "team-1", taskRevision: 1, goal: "闭环", createdAt: 1, updatedAt: 2 },
      stage: "executing",
      teamStatus: "running",
      claimedCount: 1,
      activeCount: 0,
      completedCount: 1,
      expertProgress: [],
      reviewCount: 0,
      returnedCount: 0,
      evidence: [
        {
          teamRunId: "team-1",
          teamTaskId: "work-1",
          kind: "work",
          owner: "transmission",
          role: "transmission",
          version: 1,
          inputDigest: "a".repeat(64),
          resultDigest: "b".repeat(64),
          startedAt: 10,
          endedAt: 20,
          output: { kind: "work", deliverable: "传动交付", evidence: ["依据"], unresolved: [] },
        },
      ],
      teamRunUpdatedAt: 20,
    }
    const first = await service.syncTeamProjection("task-1", projection)
    const second = await service.syncTeamProjection("task-1", projection)
    expect(first.teamEvidence).toHaveLength(1)
    expect(second.teamEvidence).toEqual(first.teamEvidence)
    expect(second.revision).toBe(first.revision)
  })

  it("blocks TeamRun acceptance until DVP&R retest evidence passes", async () => {
    let allow = false
    const { service } = setup({ check: async () => (allow ? { ok: true } : { ok: false, reason: "复验未通过" }) })
    await service.create({ id: "task-1", title: "验收门禁", goal: "闭环", memory: refs })
    const projection: TeamTaskProjection = {
      binding: { taskId: "task-1", teamRunId: "team-1", taskRevision: 1, goal: "闭环", createdAt: 1, updatedAt: 2 },
      stage: "accepted",
      teamStatus: "accepted",
      claimedCount: 1,
      activeCount: 0,
      completedCount: 1,
      expertProgress: [],
      reviewCount: 1,
      returnedCount: 0,
      evidence: [],
      teamRunUpdatedAt: 3,
    }
    const blocked = await service.syncTeamProjection("task-1", projection)
    expect(blocked.status).toBe("draft")
    expect(blocked.acceptanceBlockReason).toBe("复验未通过")
    allow = true
    expect((await service.syncTeamProjection("task-1", projection)).status).toBe("accepted")
  })
})
