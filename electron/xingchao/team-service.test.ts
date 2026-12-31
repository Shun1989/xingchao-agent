import type { TeamRun, TeamTask, TeamOutput } from "../../src/domain/xingchao/actuator-team.ts"
import type { TeamDependencies } from "./team-service.ts"

import { readFile } from "node:fs/promises"
import path from "node:path"
import { expect, it, vi } from "vitest"
import { seatGoal, dvpGoal, changedSeatGoal } from "../../scripts/seat-handoff-fixture.ts"
import { actuatorProjects } from "../../src/domain/xingchao/actuator-desk.ts"
import { projectTeamGoal, reviewerOf, specialists } from "../../src/domain/xingchao/actuator-team.ts"
import { originalFleetPack, validateContentPack } from "../../src/domain/xingchao/content-pack.ts"
import { draftMission } from "../../src/domain/xingchao/routing.ts"
import { buildRuntimeContentCatalog } from "../../src/domain/xingchao/runtime-catalog.ts"
import { indexRuntimeFleet, projectRuntimeFleetCatalog } from "../../src/domain/xingchao/runtime-fleet.ts"
import { loadActuatorLegionKnowledge } from "./actuator-knowledge.ts"
import { MissionRunQueryService, MissionRunServiceImpl } from "./mission-service.ts"
import { emptyMissionRunState } from "./mission-store.ts"
import { ActuatorTeamService } from "./team-service.ts"
import { parseTeamLedger, resultDigest } from "./team-state.ts"

const manifest = validateContentPack(
  JSON.parse(await readFile("content-packs/actuator-design-legion/manifest.json", "utf8")),
)
const fleet = projectRuntimeFleetCatalog(buildRuntimeContentCatalog(originalFleetPack, [manifest]))
const knowledge = await loadActuatorLegionKnowledge(path.resolve("docs/actuator-design-legion"))
const input = { goal: "核查示例座椅执行器的行程需求与装夹基准，交付验证安排。" }
const target = {
  id: "demo",
  modelName: "test-model",
  apiKey: "private-test-only",
  baseUrl: "https://example.invalid/v1",
}
const deliver = (task: TeamTask): TeamOutput =>
  task.kind === "work"
    ? { kind: "work", deliverable: task.role + " 方案 " + task.version, evidence: ["演练输入 §1"], unresolved: [] }
    : task.kind === "review"
      ? { kind: "review", decision: "approve", comment: "已按本版输入核查" }
      : { kind: "chief", decision: "accept", comment: "六岗资料已核对", returns: [] }
function fixture() {
  let ledger: TeamRun[] = []
  const store = {
    read: vi.fn(async () => ({ schema: 1, runs: structuredClone(ledger) })),
    write: vi.fn(async (runs: TeamRun[]) => {
      ledger = structuredClone(runs)
    }),
  }
  const request = vi.fn<NonNullable<TeamDependencies["request"]>>(async (_model, _run, task) => deliver(task))
  const confirm = vi.fn<TeamDependencies["confirm"]>(async () => true)
  const missions = new MissionRunServiceImpl({
    runtimeFleet: async () => fleet,
    actuatorKnowledge: async () => knowledge,
    store: { read: async () => emptyMissionRunState(), write: async () => {} },
  })
  const deps: TeamDependencies = {
    store,
    request,
    confirm,
    missions: () => missions.list(),
    fleet: async () => fleet,
    knowledge: async () => knowledge,
    target: async () => target,
  }
  const team = new ActuatorTeamService(deps)
  const current = () => ledger[0]!
  const until = async (predicate: (run: TeamRun) => boolean) => {
    await vi.waitFor(() => expect(current() && predicate(current())).toBe(true), { timeout: 5000, interval: 10 })
    return current()
  }
  return { team, store, current, request, confirm, until, deps, missions }
}

it("persists exclusive claims, fills freed slots before a slow expert finishes and waits for six independent reviews", async () => {
  const { team, current, request, until } = fixture()
  const hold = Promise.withResolvers<void>()
  let concurrent = 0,
    peak = 0
  request.mockImplementation(async (_model, snapshot, task) => {
    expect(current().tasks.some((t) => t.id === task.id && t.endedAt === undefined)).toBe(true)
    if (task.kind === "work") {
      concurrent++
      peak = Math.max(peak, concurrent)
      if (task.role === "input") await hold.promise
      else await new Promise((resolve) => setTimeout(resolve, 5))
      concurrent--
    } else if (task.kind === "review") {
      expect(snapshot.tasks.filter((t) => t.output?.kind === "work")).toHaveLength(6)
      expect(task.role).not.toBe(task.owner)
      expect(task.role).toBe(reviewerOf[task.owner as keyof typeof reviewerOf])
    } else expect(snapshot.tasks.filter((t) => t.output?.kind === "review")).toHaveLength(6)
    return deliver(task)
  })
  expect(await Promise.all([team.start(input), team.start(input)])).toEqual(["done", "busy"])
  await until((run) => run.tasks.filter((t) => t.output).length === 5)
  expect(peak).toBe(4)
  expect(current().tasks).toHaveLength(6)
  hold.resolve()
  const result = await until((run) => run.status === "accepted")
  expect(result.tasks).toHaveLength(13)
  expect(new Set(result.tasks.map((t) => t.id)).size).toBe(13)
  expect(result.tasks.at(-1)).toMatchObject({ role: "chief", output: { decision: "accept" } })
  expect(JSON.stringify(result)).not.toContain(target.apiKey)
  expect(JSON.stringify(result)).not.toContain(target.baseUrl)
  expect(await team.resume(result.id)).toBe("stale")
})

it("sends peer and chief corrections only to original owners, then repeats the corresponding checks", async () => {
  const { team, request, until } = fixture()
  request.mockImplementation(async (_model, _run, t) => {
    if (t.kind === "review" && t.owner === "drawing" && t.version === 1)
      return { kind: "review", decision: "return", comment: "补图号" }
    if (t.kind === "chief" && t.version === 1)
      return {
        kind: "chief",
        decision: "return",
        comment: "接口仍需重核",
        returns: [
          { role: "assembly", reason: "补装夹图" },
          { role: "drawing", reason: "补版次" },
        ],
      }
    return deliver(t)
  })
  expect(await team.start(input)).toBe("done")
  const run = await until((r) => r.status === "accepted")
  expect(run.tasks).toHaveLength(20)
  for (const role of specialists) {
    const expected = role === "assembly" ? 2 : role === "drawing" ? 3 : 1
    for (const kind of ["work", "review"]) {
      const versions = run.tasks.filter((t) => t.kind === kind && t.owner === role).map((t) => t.version)
      expect(versions).toEqual(Array.from({ length: expected }, (_, i) => i + 1))
    }
  }
  expect(run.tasks.filter((t) => t.kind === "chief").map((t) => t.version)).toEqual([1, 2])
  expect(await team.markdown(run.id)).toContain("补装夹图")
})

it("blocks approval of unresolved submissions, bounds revision count and never fakes a final acceptance", async () => {
  const { team, request, until } = fixture()
  request.mockImplementation(async (_model, _run, t) => {
    const out = deliver(t)
    if (out.kind === "work" && t.owner === "input") out.unresolved = ["缺原始工况"]
    return out
  })
  expect(await team.start(input)).toBe("done")
  const run = await until((r) => r.status === "blocked")
  expect(run.tasks.filter((t) => t.role === "input" && t.kind === "work")).toHaveLength(3)
  expect(run.tasks.some((t) => t.kind === "chief")).toBe(false)
  expect(run.tasks.at(-1)?.output).toMatchObject({
    kind: "review",
    decision: "return",
    comment: expect.stringContaining("主机拦截"),
  })
  expect(await team.resume(run.id)).toBe("limit")
})

it("retries only unfinished claims after explicit resume and rejects late replies from cancelled instances", async () => {
  const { team, request, until, current, confirm } = fixture()
  const hold = Promise.withResolvers<void>()
  const signals: AbortSignal[] = []
  request.mockImplementation(async (_target, _snapshot, t, _knowledge, signal) => {
    if (t.role !== "input") {
      signals.push(signal)
      await hold.promise
    }
    return deliver(t)
  })
  await team.start(input)
  const started = await until((r) => r.tasks.length === 5 && r.tasks.some((t) => t.output))
  expect(await team.stop("other")).toBe("stale")
  expect(await team.stop(started.id)).toBe("done")
  expect(signals.every((s) => s.aborted)).toBe(true)
  expect(current().status).toBe("paused")
  request.mockImplementation(async (_target, _snapshot, t) => deliver(t))
  expect(await team.resume(started.id)).toBe("done")
  hold.resolve()
  const run = await until((r) => r.status === "accepted")
  expect(confirm).toHaveBeenLastCalledWith(expect.objectContaining({ resume: true, remaining: 34 }))
  expect(run.tasks.filter((t) => t.output)).toHaveLength(13)
  expect(run.tasks.filter((t) => t.error === "cancelled")).toHaveLength(4)
  expect(run.tasks.filter((t) => t.kind === "work" && t.owner === "input")).toHaveLength(1)
})

it("recovers interrupted records as paused without automatic model calls and rejects model or fleet changes", async () => {
  const { team, request, deps, current, until } = fixture()
  const hold = Promise.withResolvers<void>()
  request.mockImplementation(async (_target, _run, t) => {
    await hold.promise
    return deliver(t)
  })
  await team.start(input)
  await until((r) => r.tasks.length === 4)
  const snapshot = structuredClone(current())
  await team.stop(snapshot.id)
  hold.resolve()
  const stored = { schema: 1, runs: [snapshot] }
  const restored = new ActuatorTeamService({
    ...deps,
    store: {
      read: async () => structuredClone(stored),
      write: async (runs) => {
        stored.runs = runs
      },
    },
  })
  expect((await restored.list())[0]).toMatchObject({ status: "paused", reason: "interrupted" })
  expect(stored.runs[0]!.tasks.every((t) => t.error === "interrupted")).toBe(true)
  const alternate = new ActuatorTeamService({
    ...deps,
    store: { read: async () => stored, write: async () => {} },
    target: async () => ({ ...target, baseUrl: "https://new.invalid" }),
  })
  expect(await alternate.resume(snapshot.id)).toBe("stale")
  deps.fleet = async () => ({ ...fleet, revision: "changed" })
  expect(await team.resume(snapshot.id)).toBe("stale")
  expect(request).toHaveBeenCalledTimes(4)
})

it("does not make a request when the native prompt is cancelled, credentials fail, or a claim cannot be persisted", async () => {
  const { team, confirm, request, store, deps } = fixture()
  for (const goal of ["", seatGoal, dvpGoal, "A".repeat(4001)]) expect(await team.start({ goal })).toBe("invalid")
  expect(await team.start({ ...input, taskId: "fake" } as typeof input)).toBe("invalid")
  confirm.mockResolvedValueOnce(false)
  expect(await team.start(input)).toBe("cancelled")
  expect(store.write).not.toHaveBeenCalled()
  deps.target = async () => undefined
  expect(await team.start(input)).toBe("model")
  deps.target = async () => target
  store.write.mockRejectedValueOnce(new Error("internal path"))
  expect(await team.start(input)).toBe("storage")
  expect(request).not.toHaveBeenCalled()
  store.write.mockImplementationOnce(async () => {}).mockRejectedValueOnce(new Error("disk full"))
  expect(await team.start(input)).toBe("done")
  await vi.waitFor(() => expect(store.write.mock.calls).toHaveLength(3))
  expect(request).not.toHaveBeenCalled()
})

it("prevents self-review, premature or forged acceptance, changed role assignments and missing evidence on replay", async () => {
  const { team, until } = fixture()
  await team.start(input)
  const original = await until((run) => run.status === "accepted")
  const parse = (run: TeamRun) => parseTeamLedger({ schema: 1, runs: [run] })
  expect(parse(original)).toHaveLength(1)
  for (const edit of [
    (run: TeamRun) => {
      run.tasks[6]!.role = run.tasks[6]!.owner
    },
    (run: TeamRun) => {
      run.tasks.pop()
    },
    (run: TeamRun) => {
      run.tasks.splice(6, 1)
    },
    (run: TeamRun) => {
      run.tasks[1]!.id = run.tasks[0]!.id
    },
    (run: TeamRun) => {
      run.tasks[0]!.output = { kind: "work", deliverable: "未核", evidence: [], unresolved: [] }
    },
    (run: TeamRun) => {
      run.tasks[0]!.output = { kind: "work", deliverable: "未核", evidence: ["清单"], unresolved: ["缺工况"] }
    },
    (run: TeamRun) => {
      run.tasks[12]!.version = 2
    },
  ]) {
    const forged = structuredClone(original)
    edit(forged)
    expect(() => parse(forged)).toThrow()
  }
})

it("binds project scope, ignores private notes, and refuses a superseded source before final acceptance", async () => {
  const { team, missions, request, until, confirm } = fixture()
  const admit = (goal: string) => missions.admit({ mission: draftMission(goal, indexRuntimeFleet(fleet)) })
  const source = await admit(seatGoal)
  await missions.start({ runId: source.runId, sessionId: "demo", generationId: "demo" })
  await missions.settleChatTurn({
    sessionId: "demo",
    generationId: "demo",
    outcome: "completed",
    reason: "message_completed",
  })
  await missions.saveProjectReminder(source.runId, { text: "private-note", pinned: true, revision: 0 })
  const goal = projectTeamGoal(actuatorProjects(await missions.list())[0]!)
  const bound = { goal, sourceRunId: source.runId }
  expect(await team.start({ ...bound, goal: "替换目标" })).toBe("stale")
  expect(confirm).not.toHaveBeenCalled()
  request.mockImplementation(async (_target, snapshot, t) => {
    expect(JSON.stringify(snapshot)).not.toContain("private-note")
    if (t.kind === "chief") await admit(changedSeatGoal)
    return deliver(t)
  })
  expect(await team.start(bound)).toBe("done")
  const run = await until((r) => r.status === "paused")
  expect(run.reason).toBe("stale")
  expect((await team.list())[0]!.stale).toBe(true)
  expect(await team.resume(run.id)).toBe("stale")
  expect(run.tasks.at(-1)?.output).toBeUndefined()
  expect(await team.markdown(run.id)).not.toContain("private-note")
})

it("refuses altered deliverables even with a recomputed local result digest under unchanged peer approvals", async () => {
  const { team, until } = fixture()
  await team.start(input)
  const run = structuredClone(await until((r) => r.status === "accepted"))
  const first = run.tasks[0]!
  if (first.output?.kind !== "work") throw new Error("expected work")
  first.output.deliverable = "另一份同格式交付"
  first.resultDigest = resultDigest(first)
  expect(() => parseTeamLedger({ schema: 1, runs: [run] })).toThrow("invalid")
})

it("blocks a project changed while claims are being persisted before any outbound call", async () => {
  const { team, missions, deps, request, until, store } = fixture()
  deps.withMissions = (op) => missions.withMissionSnapshot(op)
  const admit = (goal: string) => missions.admit({ mission: draftMission(goal, indexRuntimeFleet(fleet)) })
  const source = await admit(seatGoal)
  await missions.start({ runId: source.runId, sessionId: "s", generationId: "g" })
  await missions.settleChatTurn({
    sessionId: "s",
    generationId: "g",
    outcome: "completed",
    reason: "message_completed",
  })
  const goal = projectTeamGoal(actuatorProjects(await missions.list())[0]!)
  const write = store.write.getMockImplementation()!
  store.write.mockImplementationOnce(write).mockImplementationOnce(async (runs) => {
    await write(runs)
    await admit(changedSeatGoal)
  })
  expect(await team.start({ goal, sourceRunId: source.runId })).toBe("done")
  expect((await until((r) => r.status === "paused")).reason).toBe("stale")
  expect(request).not.toHaveBeenCalled()
})

it("cancels a launch disposed during the very first write without leaving a background model invocation", async () => {
  const { team, store, until, request } = fixture()
  const write = store.write.getMockImplementation()!
  store.write.mockImplementationOnce(async (runs) => {
    team.dispose()
    await write(runs)
  })
  expect(await team.start(input)).toBe("cancelled")
  expect((await until((r) => r.status === "paused")).reason).toBe("interrupted")
  expect(request).not.toHaveBeenCalled()
})

it("checks the source again under the mission queue after the final model lookup", async () => {
  const { team, missions, deps, request, until } = fixture()
  const admit = (goal: string) => missions.admit({ mission: draftMission(goal, indexRuntimeFleet(fleet)) })
  const source = await admit(seatGoal)
  await missions.start({ runId: source.runId, sessionId: "s", generationId: "g" })
  await missions.settleChatTurn({
    sessionId: "s",
    generationId: "g",
    outcome: "completed",
    reason: "message_completed",
  })
  const goal = projectTeamGoal(actuatorProjects(await missions.list())[0]!)
  deps.withMissions = (op) => missions.withMissionSnapshot(op)
  request.mockImplementation(async (_target, _snapshot, t) => {
    if (t.kind === "chief")
      deps.target = async () => {
        await admit(changedSeatGoal)
        return target
      }
    return deliver(t)
  })
  expect(await team.start({ goal, sourceRunId: source.runId })).toBe("done")
  const run = await until((r) => r.status === "paused")
  expect(run.reason).toBe("stale")
  expect(run.tasks.at(-1)?.output).toBeUndefined()
})

it("allows a successful last decision on claim 39 but never schedules claim 40 after a final return", async () => {
  for (const approve of [true, false]) {
    const { team, request, until } = fixture()
    request.mockImplementation(async (_target, _run, t) =>
      t.kind === "chief" && (!approve || t.version < 3)
        ? {
            kind: "chief",
            decision: "return",
            comment: "重新校核全部接口",
            returns: specialists.map((role) => ({ role, reason: "核对第" + t.version + "稿的基准" })),
          }
        : deliver(t),
    )
    expect(await team.start(input)).toBe("done")
    const run = await until((item) => item.status !== "running")
    expect(request).toHaveBeenCalledTimes(39)
    expect(run.status).toBe(approve ? "accepted" : "blocked")
    expect(run.tasks.at(-1)).toMatchObject({ kind: "chief", version: 3 })
    expect(await team.resume(run.id)).not.toBe("done")
  }
})

it("rejects an unselected roster, nonlocal cleartext and a changed endpoint during confirmation", async () => {
  const { team, deps, confirm, request, store } = fixture()
  deps.fleet = async () => ({ ...fleet, crews: fleet.crews.slice(0, 1) })
  expect(await team.start(input)).toBe("stale")
  deps.fleet = async () => fleet
  deps.target = async () => ({ ...target, baseUrl: "http://example.invalid" })
  expect(await team.start(input)).toBe("model")
  expect(confirm).not.toHaveBeenCalled()
  deps.target = async () => target
  confirm.mockImplementationOnce(async () => {
    deps.target = async () => ({ ...target, baseUrl: "https://other.invalid" })
    return true
  })
  expect(await team.start(input)).toBe("stale")
  expect(request).not.toHaveBeenCalled()
  expect(store.write).not.toHaveBeenCalled()
})

it("exposes only host-controlled operations and emits progress across the IPC facade", async () => {
  const { team, missions, until } = fixture()
  let report = ""
  const ipc = new MissionRunQueryService(
    missions,
    {
      save: async () => "cancelled",
      chooseBackup: async () => null,
      saveTestFile: async (contents, template, purpose) => {
        expect(purpose).toBe("team")
        expect(template).toBe(false)
        report = contents
        return "done"
      },
    },
    team,
  )
  const send = vi.fn(async () => {})
  Object.assign(ipc, { send })
  expect(await ipc.startTeam(input)).toBe("done")
  const run = await until((r) => r.status === "accepted")
  const copy = await ipc.listTeams()
  copy[0]!.tasks.length = 0
  expect((await ipc.listTeams())[0]!.tasks).toHaveLength(13)
  expect(await ipc.exportTeam(run.id)).toBe("done")
  expect(report).toContain("已验收")
  expect(send).toHaveBeenCalledWith("teamsChanged", { id: run.id })
  ipc.dispose()
})
