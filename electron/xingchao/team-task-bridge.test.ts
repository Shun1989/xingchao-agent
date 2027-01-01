import type { Specialist, TeamRun, TeamTask } from "../../src/domain/xingchao/actuator-team.ts"
import type { TaskRecord } from "../../src/domain/xingchao/task-center.ts"

import { describe, expect, it, vi } from "vitest"
import { specialists } from "../../src/domain/xingchao/actuator-team.ts"
import { TeamTaskBridge } from "./team-task-bridge.ts"

const goal = "完成执行器六岗真实协作验收"
const now = 1000

function taskRecord(overrides: Partial<TaskRecord> = {}): TaskRecord {
  return {
    id: "task-1",
    title: "六岗任务",
    goal,
    status: "assigned",
    revision: 4,
    cycle: 1,
    memory: [],
    assignments: specialists.map((workerId, index) => ({
      id: `assignment-${index}`,
      workerId,
      title: "真实执行项",
      status: "queued" as const,
    })),
    assignmentHistory: [],
    createdAt: 1,
    updatedAt: 4,
    events: [{ sequence: 1, at: 1, action: "created" as const, actor: "system" }],
    ...overrides,
  }
}

function workTask(owner: Specialist, id = `work-${owner}`, version = 1, output = true): TeamTask {
  const task = {
    id,
    role: owner,
    owner,
    kind: "work" as const,
    version,
    startedAt: 10,
    endedAt: output ? 20 : undefined,
    inputDigest: "a".repeat(64),
    ...(output
      ? {
          output: { kind: "work" as const, deliverable: `${owner}交付`, evidence: ["受控依据"], unresolved: [] },
          resultDigest: "b".repeat(64),
        }
      : {}),
  }
  return task as TeamTask
}

function run(
  status: TeamRun["status"] = "running",
  tasks: TeamTask[] = specialists.map((role) => workTask(role)),
): TeamRun {
  return {
    id: "team-1",
    goal,
    fleetRevision: "fleet-1",
    knowledgeDigest: "c".repeat(64),
    model: "test-model",
    modelBinding: "d".repeat(64),
    createdAt: 10,
    updatedAt: 20,
    status,
    tasks,
  }
}

function fixture() {
  let currentRun: TeamRun | undefined
  let bindings: ReturnType<typeof taskRecord>[] = []
  const task = taskRecord()
  const store = {
    read: vi.fn(async () =>
      bindings.map((binding) => ({
        taskId: binding.id,
        teamRunId: "team-1",
        taskRevision: binding.revision,
        goal: binding.goal,
        createdAt: 1,
        updatedAt: 1,
      })),
    ),
    write: vi.fn(async () => undefined),
  }
  const teams = {
    list: vi.fn(async () => (currentRun ? [structuredClone(currentRun)] : [])),
    start: vi.fn(async () => {
      currentRun = run()
      return "done" as const
    }),
    stop: vi.fn(async () => "done" as const),
    resume: vi.fn(async () => "done" as const),
  }
  const bridge = new TeamTaskBridge({
    tasks: { get: async () => structuredClone(task) },
    teams,
    store,
    now: () => now,
  })
  return { bridge, teams, store, task, setRun: (next: TeamRun) => void (currentRun = next) }
}

describe("TeamTaskBridge", () => {
  it("binds a task to the real TeamRun and projects six specialist progress", async () => {
    const { bridge, teams, store } = fixture()
    const launched = await bridge.launch("task-1", "mission-1")
    expect(launched.result).toBe("done")
    expect(launched.projection).toMatchObject({
      stage: "executing",
      claimedCount: 6,
      completedCount: 6,
      binding: { teamRunId: "team-1" },
    })
    expect(launched.projection?.expertProgress.map((item) => item.specialist)).toEqual([...specialists])
    expect(launched.projection?.evidence).toHaveLength(6)
    expect(launched.projection?.evidence.every((record) => record.kind === "work" && record.resultDigest)).toBe(true)
    expect(teams.start).toHaveBeenCalledWith({ goal, sourceRunId: "mission-1" })
    expect(store.write).toHaveBeenCalledTimes(1)
  })

  it("maps peer review returns and chief acceptance without inventing a task state", async () => {
    const { bridge, setRun } = fixture()
    await bridge.launch("task-1")
    const returned = run("running", [
      ...specialists.map((role) => workTask(role)),
      {
        ...workTask("drawing", "work-drawing-2", 2),
        output: undefined,
        endedAt: undefined,
        resultDigest: undefined,
      } as TeamTask,
      {
        id: "review-drawing",
        role: "assembly",
        owner: "drawing",
        kind: "review",
        version: 1,
        startedAt: 21,
        endedAt: 22,
        inputDigest: "a".repeat(64),
        resultDigest: "b".repeat(64),
        output: { kind: "review", decision: "return", comment: "补图号" },
      } as TeamTask,
    ])
    setRun(returned)
    const returnedProjection = await bridge.sync("task-1")
    expect(returnedProjection.stage).toBe("rework")
    expect(returnedProjection.evidence).toHaveLength(8)
    expect(returnedProjection.evidence.find((record) => record.kind === "review")?.output).toMatchObject({
      decision: "return",
    })
    const accepted = run("accepted", [
      ...specialists.map((role) => workTask(role)),
      {
        id: "review-drawing-2",
        role: "assembly",
        owner: "drawing",
        kind: "review",
        version: 2,
        startedAt: 21,
        endedAt: 22,
        inputDigest: "a".repeat(64),
        resultDigest: "b".repeat(64),
        output: { kind: "review", decision: "approve", comment: "通过" },
      } as TeamTask,
      {
        id: "chief-1",
        role: "chief",
        owner: "chief",
        kind: "chief",
        version: 1,
        startedAt: 23,
        endedAt: 24,
        inputDigest: "a".repeat(64),
        resultDigest: "b".repeat(64),
        output: { kind: "chief", decision: "accept", comment: "统一验收", returns: [] },
      } as TeamTask,
    ])
    setRun(accepted)
    const acceptedProjection = await bridge.sync("task-1")
    expect(acceptedProjection).toMatchObject({
      stage: "accepted",
      teamStatus: "accepted",
      chiefDecision: "accept",
    })
    expect(acceptedProjection.evidence.find((record) => record.kind === "chief")?.output).toMatchObject({
      comment: "统一验收",
    })
  })

  it("requires exactly the six specialists and delegates stop/resume to the bound TeamRun", async () => {
    const fixtureData = fixture()
    const badTask = taskRecord({ assignments: taskRecord().assignments.slice(0, 5) })
    const badBridge = new TeamTaskBridge({
      tasks: { get: async () => badTask },
      teams: fixtureData.teams,
      store: fixtureData.store,
    })
    await expect(badBridge.launch("task-1")).rejects.toThrow("all six")
    await fixtureData.bridge.launch("task-1")
    expect(await fixtureData.bridge.stop("task-1")).toBe("done")
    expect(await fixtureData.bridge.resume("task-1")).toBe("done")
    expect(fixtureData.teams.stop).toHaveBeenCalledWith("team-1")
    expect(fixtureData.teams.resume).toHaveBeenCalledWith("team-1")
  })
})
