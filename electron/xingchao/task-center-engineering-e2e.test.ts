import type { TeamRun, TeamTask } from "../../src/domain/xingchao/actuator-team.ts"
import type { EngineeringRequest } from "../../src/domain/xingchao/engineering.ts"
import type { MemoryRecord } from "../../src/domain/xingchao/memory.ts"
import type { DvpPlan } from "../../src/domain/xingchao/seat-dvp.ts"
import type { NativeAssembly } from "./solidworks-bridge.ts"

import JSZip from "jszip"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { expect, it } from "vitest"
import { sizingExample } from "../../src/domain/xingchao/actuator-sizing.ts"
import { specialists } from "../../src/domain/xingchao/actuator-team.ts"
import { EngineeringService } from "./engineering-service.ts"
import { TaskCenterServiceImpl } from "./task-center-service.ts"
import { TaskCenterStore, emptyTaskCenterState } from "./task-center-store.ts"
import { TeamEvidenceDvpManager } from "./team-evidence-dvp.ts"
import { TeamTaskBridge } from "./team-task-bridge.ts"

const memory: MemoryRecord = {
  id: "project-memory",
  layer: "project",
  title: "真实项目输入",
  content: "本机隔离项目",
  tags: [],
  status: "active",
  revision: 1,
  createdAt: 1,
  updatedAt: 1,
}
const input: EngineeringRequest = { inputs: { ...sizingExample, targetN: "300" }, demo: true }
const plan = { id: "PRJ/REQ@A/DV-01/P1", input: { DV项: "PRJ/REQ@A/DV-01", 计划版本: "1", 样件数量: "2" } } as DvpPlan

function acceptedRun(goal: string, teamRunId: string): TeamRun {
  const work = specialists.map(
    (owner, index): TeamTask => ({
      id: `work-${owner}`,
      role: owner,
      owner,
      kind: "work",
      version: 1,
      startedAt: index + 1,
      endedAt: 20 + index,
      inputDigest: "a".repeat(64),
      resultDigest: "b".repeat(64),
      output: { kind: "work", deliverable: owner + "交付", evidence: ["本机受控记录"], unresolved: [] },
    }),
  )
  const reviews = specialists.map(
    (owner, index): TeamTask => ({
      id: `review-${owner}`,
      role: specialists[(index + 1) % specialists.length]!,
      owner,
      kind: "review",
      version: 1,
      startedAt: 30 + index,
      endedAt: 40 + index,
      inputDigest: "a".repeat(64),
      resultDigest: "b".repeat(64),
      output: { kind: "review", decision: "approve", comment: "互审通过" },
    }),
  )
  return {
    id: teamRunId,
    goal,
    fleetRevision: "fleet",
    knowledgeDigest: "c".repeat(64),
    model: "local-test",
    modelBinding: "d".repeat(64),
    createdAt: 1,
    updatedAt: 100,
    status: "accepted",
    tasks: [
      ...work,
      ...reviews,
      {
        id: "chief-1",
        role: "chief",
        owner: "chief",
        kind: "chief",
        version: 1,
        startedAt: 50,
        endedAt: 60,
        inputDigest: "a".repeat(64),
        resultDigest: "b".repeat(64),
        output: { kind: "chief", decision: "accept", comment: "澜汐终审通过", returns: [] },
      },
    ],
  }
}

it("runs the desktop task-to-DVP-R-to-engineering-ZIP loop and blocks incomplete retests", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "xingchao-task-e2e-"))
  try {
    const assembly = path.join(root, "project-main.SLDASM")
    const part = path.join(root, "project-shaft.SLDPRT")
    await writeFile(assembly, "project assembly")
    await writeFile(part, "project part")
    const native: NativeAssembly = {
      revision: "34.3.2",
      configuration: "Project-Default",
      path: assembly,
      clashes: [],
      components: [
        { instance: "project-shaft-1", path: part, configuration: "A" },
        { instance: "project-shaft-2", path: part, configuration: "A" },
      ],
    }
    const engineering = new EngineeringService(root, async () => structuredClone(native))
    const receipt = await engineering.collect(input, assembly)
    let run: TeamRun | undefined
    const teams = {
      list: async () => (run ? [structuredClone(run)] : []),
      start: async (request: { goal: string }) => {
        run = acceptedRun(request.goal, "team-e2e")
        run.engineering = receipt
        return "done" as const
      },
      stop: async () => "done" as const,
      resume: async () => "done" as const,
    }
    let state = emptyTaskCenterState()
    const store = new TaskCenterStore(root, {
      readText: async () => JSON.stringify(state),
      writeText: async (_file, content) => {
        state = JSON.parse(content)
      },
    })
    const dvp = new TeamEvidenceDvpManager({
      read: async () => [],
      write: async () => undefined,
    })
    const taskService = new TaskCenterServiceImpl(
      store,
      { get: async (id) => (id === memory.id ? memory : undefined) },
      {
        check: async (_taskId, teamRunId) => {
          const snapshot = await dvp.latestForTeamRun(teamRunId)
          if (!snapshot) return { ok: false, reason: "缺少 DVP&R 证据快照" }
          if (snapshot.retests.length < 2) return { ok: false, reason: "复验样件不齐全" }
          if (snapshot.retests.some((item) => item.result !== "pass")) return { ok: false, reason: "复验未全部通过" }
          return { ok: true }
        },
      },
    )
    const bridge = new TeamTaskBridge({
      tasks: taskService,
      teams,
      store: {
        read: async () => [],
        write: async () => undefined,
      },
    })
    const task = await taskService.create({
      id: "task-e2e",
      title: "真实项目任务",
      goal: "真实项目端到端任务",
      memory: [{ id: memory.id, layer: memory.layer, revision: 1 }],
      assignments: specialists.map((workerId) => ({ workerId, title: "真实项目执行项" })),
    })
    await taskService.assign(
      task.id,
      specialists.map((workerId) => ({ workerId, title: "真实项目执行项" })),
      "澜汐",
    )
    const launched = await bridge.launch(task.id)
    expect(launched.projection?.stage).toBe("accepted")
    const linked = await dvp.bind(plan, "team-e2e", launched.projection!.evidence)
    const blocked = await taskService.syncTeamProjection(task.id, {
      ...launched.projection!,
      evidence: launched.projection!.evidence,
    })
    expect(blocked.acceptanceBlockReason).toContain("复验")
    await dvp.attachRetest(linked.id, { sampleId: "S-01", reportId: "R-01", result: "pass", note: "通过", at: 1 })
    await dvp.attachRetest(linked.id, { sampleId: "S-02", reportId: "R-02", result: "pass", note: "通过", at: 2 })
    const complete = await dvp.replay(linked.id)
    const accepted = await taskService.syncTeamProjection(task.id, {
      ...launched.projection!,
      evidence: launched.projection!.evidence,
    })
    expect(complete.retests).toHaveLength(2)
    expect(accepted.status).toBe("accepted")
    const zip = await JSZip.loadAsync(
      await engineering.archive(receipt.id, run!, await dvp.exportMarkdown(linked.id)),
      {
        checkCRC32: true,
      },
    )
    expect(await zip.file("06-dvp-team-evidence.md")!.async("string")).toContain("TeamTask")
    expect(await zip.file("05-team-review.md")!.async("string")).toContain("澜汐")
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
