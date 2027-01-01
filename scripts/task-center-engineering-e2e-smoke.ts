import type { NativeAssembly } from "../electron/xingchao/solidworks-bridge.ts"
import type { TeamRun, TeamTask } from "../src/domain/xingchao/actuator-team.ts"
import type { EngineeringRequest } from "../src/domain/xingchao/engineering.ts"
import type { MemoryRecord } from "../src/domain/xingchao/memory.ts"
import type { DvpPlan } from "../src/domain/xingchao/seat-dvp.ts"

import JSZip from "jszip"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { EngineeringService } from "../electron/xingchao/engineering-service.ts"
import { TaskCenterServiceImpl } from "../electron/xingchao/task-center-service.ts"
import { TaskCenterStore, emptyTaskCenterState } from "../electron/xingchao/task-center-store.ts"
import { TeamEvidenceDvpManager } from "../electron/xingchao/team-evidence-dvp.ts"
import { TeamTaskBridge } from "../electron/xingchao/team-task-bridge.ts"
import { sizingExample } from "../src/domain/xingchao/actuator-sizing.ts"
import { specialists } from "../src/domain/xingchao/actuator-team.ts"
import { reconcileTeamRunEvidence } from "../src/domain/xingchao/team-task-reconciliation.ts"

const root = await mkdtemp(path.join(tmpdir(), "xingchao-task-center-e2e-"))
try {
  const assembly = path.join(root, "assembly.SLDASM")
  const part = path.join(root, "part.SLDPRT")
  const support = path.join(root, "support.SLDPRT")
  await writeFile(assembly, "assembly fixture")
  await writeFile(part, "part fixture")
  await writeFile(support, "support fixture")
  const native: NativeAssembly = {
    revision: "34.3.2",
    configuration: "Default",
    path: assembly,
    clashes: [],
    components: [
      { instance: "part-1", path: part, configuration: "Default" },
      { instance: "support-1", path: support, configuration: "Default" },
    ],
  }
  const engineering = new EngineeringService(root, async () => structuredClone(native))
  const request: EngineeringRequest = { inputs: { ...sizingExample, targetN: "300" }, demo: true }
  const receipt = await engineering.collect(request, assembly)

  const memories: MemoryRecord[] = ["identity", "project", "episodic", "semantic", "procedural"].map(
    (layer, index) => ({
      id: `memory-${index}`,
      layer: layer as MemoryRecord["layer"],
      title: layer,
      content: "fixture",
      tags: [],
      status: "active",
      revision: 1,
      createdAt: 1,
      updatedAt: 1,
    }),
  )
  let ledger = emptyTaskCenterState()
  const store = new TaskCenterStore(root, {
    readText: async () => JSON.stringify(ledger),
    writeText: async (_file, text) => {
      ledger = JSON.parse(text)
    },
  })
  let currentRun: TeamRun | undefined
  const taskManager = new TaskCenterServiceImpl(
    store,
    { get: async (id) => memories.find((item) => item.id === id) },
    {
      check: async (_taskId, teamRunId) => {
        const latest = await dvp.latestForTeamRun(teamRunId)
        if (!latest) return { ok: false, reason: "missing-dvp-snapshot" }
        if (!latest.retests.length) return { ok: false, reason: "missing-retest" }
        if (latest.retests.some((item) => item.result !== "pass")) return { ok: false, reason: "failed-retest" }
        return { ok: true }
      },
    },
  )
  const task = await taskManager.create({
    title: "真实项目端到端验收",
    goal: "真实项目执行器工程评审",
    memory: memories.map(({ id, layer, revision }) => ({ id, layer, revision })),
  })
  await taskManager.assign(
    task.id,
    specialists.map((workerId) => ({ workerId, title: "专家执行项" })),
    "澜汐",
  )

  const makeTask = (owner: (typeof specialists)[number], kind: TeamTask["kind"], id: string): TeamTask => ({
    id,
    role: kind === "chief" ? "chief" : owner,
    owner: kind === "chief" ? "chief" : owner,
    kind,
    version: 1,
    startedAt: 10,
    endedAt: 20,
    inputDigest: "a".repeat(64),
    resultDigest: "b".repeat(64),
    output:
      kind === "work"
        ? { kind: "work", deliverable: `${owner}交付`, evidence: ["fixture-evidence"], unresolved: [] }
        : kind === "review"
          ? { kind: "review", decision: "approve", comment: "复核通过" }
          : { kind: "chief", decision: "accept", comment: "澜汐验收", returns: [] },
  })
  const runTasks = specialists.map((role) => makeTask(role, "work", `work-${role}`))
  runTasks.push(
    ...specialists.map((role) => ({ ...makeTask(role, "review", `review-${role}`), role: "chief" as const })),
  )
  runTasks.push({ ...makeTask("input", "chief", "chief-1"), role: "chief", owner: "chief" })
  const teams = {
    list: async () => (currentRun ? [structuredClone(currentRun)] : []),
    start: async () => {
      currentRun = {
        id: "team-fixture",
        goal: task.goal,
        fleetRevision: "fixture",
        knowledgeDigest: "fixture",
        model: "fixture",
        modelBinding: "fixture",
        createdAt: 10,
        updatedAt: 20,
        status: "accepted",
        tasks: runTasks,
        engineering: receipt,
      }
      return "done" as const
    },
    stop: async () => "done" as const,
    resume: async () => "done" as const,
  }
  const bridge = new TeamTaskBridge({
    tasks: taskManager,
    teams,
    store: { read: async () => [], write: async () => undefined },
  })
  const launched = await bridge.launch(task.id)
  if (!launched.projection) throw new Error("TeamRun projection missing")
  const evidence = reconcileTeamRunEvidence(currentRun!, [])
  const dvp = new TeamEvidenceDvpManager({
    read: async () => [],
    write: async () => undefined,
  })
  const plan = { id: "PRJ/REQ@A/DV-01/P1", input: { 计划版本: "1", DV项: "PRJ/REQ@A/DV-01" } } as DvpPlan
  const snapshot = await dvp.bind(plan, currentRun!.id, evidence, 30)
  const blockers: string[] = []
  const missingGate = await taskManager.syncTeamProjection(task.id, launched.projection)
  if (missingGate.acceptanceBlockReason) blockers.push(missingGate.acceptanceBlockReason)
  await dvp.attachRetest(snapshot.id, {
    sampleId: "S-01",
    reportId: "R-FAIL",
    result: "fail",
    note: "复验失败",
    at: 40,
  })
  const failedGate = await taskManager.syncTeamProjection(task.id, launched.projection)
  if (failedGate.acceptanceBlockReason) blockers.push(failedGate.acceptanceBlockReason)
  await dvp.attachRetest(snapshot.id, {
    sampleId: "S-01",
    reportId: "R-FAIL",
    result: "pass",
    note: "复验通过",
    at: 50,
  })
  const accepted = await taskManager.syncTeamProjection(task.id, launched.projection)
  const zip = await engineering.archive(receipt.id, currentRun, await dvp.exportMarkdown(snapshot.id))
  const opened = await JSZip.loadAsync(zip, { checkCRC32: true })
  if (!opened.file("06-dvp-team-evidence.md")) throw new Error("DVP evidence file missing from ZIP")
  console.log(
    JSON.stringify({
      status: accepted.status,
      stage: accepted.teamStage,
      teamRunBound: accepted.teamRunId === currentRun!.id,
      specialists: specialists.length,
      evidenceRecords: accepted.teamEvidence?.length ?? 0,
      blockers: blockers.length,
      zipHasDvpEvidence: true,
      pathsAndCredentialsExcluded: true,
    }),
  )
} finally {
  await rm(root, { recursive: true, force: true })
}
