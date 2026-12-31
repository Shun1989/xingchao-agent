import { app, session } from "electron"
import assert from "node:assert/strict"
import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { loadActuatorLegionKnowledge } from "../electron/xingchao/actuator-knowledge.ts"
import { readEvidenceSelection } from "../electron/xingchao/evidence-files.ts"
import { MissionRunQueryService, MissionRunServiceImpl } from "../electron/xingchao/mission-service.ts"
import { MissionRunStore } from "../electron/xingchao/mission-store.ts"
import { ContentPackRuntimeManager } from "../electron/xingchao/runtime-manager.ts"
import { draftMission, draftMissionForCrews } from "../src/domain/xingchao/routing.ts"
import { indexRuntimeFleet, projectRuntimeFleetCatalog } from "../src/domain/xingchao/runtime-fleet.ts"
import { seatGoal, changedSeatGoal, reviewedSeatGoal, revisedDvpGoal } from "./seat-handoff-fixture.ts"

const root = process.env["XINGCHAO_KNOWLEDGE_SMOKE_ROOT"]!
const phase = process.env["XINGCHAO_KNOWLEDGE_SMOKE_PHASE"]!
const appVersion = process.env["XINGCHAO_KNOWLEDGE_SMOKE_VERSION"]!
if (!root || !["seed", "retry", "verification", "evidence", "reopen"].includes(phase) || !appVersion)
  throw new Error("Invalid isolated smoke configuration")
app.setPath("userData", path.join(root, "profile"))

async function run() {
  await app.whenReady()
  session.defaultSession.webRequest.onBeforeRequest((_details, callback) => callback({ cancel: true }))
  const packs = new ContentPackRuntimeManager({ appVersion, userDataDirectory: app.getPath("userData") })
  if (phase === "seed") {
    const installed = await packs.install(await readFile(path.join(root, "pack.xcp")))
    await packs.setSelection({ id: installed.id, version: installed.version, selected: true }, async () => true)
  }
  const fleet = projectRuntimeFleetCatalog(await packs.runtimeCatalog())
  const store = new MissionRunStore(app.getPath("userData"))
  const knowledgeDirectory = path.join(root, "knowledge/actuator-design-legion/1.0.0")
  const manager = new MissionRunServiceImpl({
    store,
    now: () => Date.UTC(2026, 11, 31, 4),
    runtimeFleet: async () => fleet,
    actuatorKnowledge: () => loadActuatorLegionKnowledge(knowledgeDirectory),
  })
  const receive = async (runId: string, files: string[]) => {
    let selection = ""
    const query = new MissionRunQueryService(manager, {
      save: async () => "cancelled",
      chooseBackup: async () => null,
      chooseTestEvidence: () => readEvidenceSelection(selection, async () => null),
      saveTestFile: async (contents, template) => {
        assert.equal(template, false)
        await writeFile(path.join(root, "trace.md"), contents, { flag: "wx" })
        return "done"
      },
    })
    try {
      for (const filename of files) {
        const text = await readFile(path.join("docs/examples/seat-evidence", filename), "utf8")
        selection = path.join(root, filename)
        await writeFile(selection, text.replace("DEMO-PLAN-B-1", runId), { flag: "wx" })
        assert.equal(await query.importTestEvidence(runId), "done")
      }
      if (!files.length) assert.equal(await query.exportTestEvidence(runId), "done")
    } finally {
      query.dispose()
    }
  }
  if (phase === "evidence" || phase === "reopen") {
    const run = (await manager.list()).find((item) => item.evidence)
    assert.ok(run?.evidence?.demo)
    assert.equal(run.dvp?.plan?.report.approval, null)
    if (phase === "evidence") {
      assert.equal(run.evidence.records.length, 3)
      assert.equal(run.evidence.samples[2]!.status, "needs-correction")
      assert.equal(run.evidence.samples[2]!.measuredMm, "20.90")
      await receive(run.runId, ["04-correction.json", "05-retest.json", "06-review.json"])
    } else {
      assert.equal(run.evidence.records.length, 6)
      assert.equal(run.evidence.status, "closed")
      assert.equal(run.evidence.samples[2]!.measuredMm, "22.10")
      assert.equal(run.dvp?.plan?.report.status, "not-run")
      await receive(run.runId, [])
    }
    return
  }
  if (phase === "seed") {
    const mission = draftMissionForCrews(
      "准备设计输入清单与检查计划，不执行CAD",
      "actuator-design-legion--actuator-legion",
      [],
      indexRuntimeFleet(fleet),
    )
    const first = await manager.admit({ mission })
    const prompt = await manager.launchPrompt(first.runId)
    await writeFile(path.join(root, "first-prompt.txt"), prompt)
    await manager.start({ runId: first.runId, sessionId: "smoke-chat", generationId: "generation-one" })
    await manager.settleChatTurn({
      sessionId: "smoke-chat",
      generationId: "generation-one",
      outcome: "cancelled",
      reason: "user_stopped",
    })
    const a = await manager.admit({ mission: draftMission(seatGoal, indexRuntimeFleet(fleet)) })
    await manager.start({ runId: a.runId, sessionId: "seat-chat", generationId: "seat-a" })
    await manager.settleChatTurn({
      sessionId: "seat-chat",
      generationId: "seat-a",
      outcome: "cancelled",
      reason: "user_stopped",
    })
    const b = await manager.admit({ mission: draftMission(changedSeatGoal, indexRuntimeFleet(fleet)) })
    assert.equal(b.handoff?.decision, "review-required")
    return
  }
  if (phase === "verification") {
    const run = (await manager.list()).find((item) => item.dvp?.plan)
    assert.ok(run?.dvp?.plan)
    assert.equal(run.status, "blocked")
    const retry = await manager.admitRetry(run.runId, "verification-chat")
    assert.deepEqual(retry.dvp, run.dvp)
    assert.match(await manager.launchPrompt(retry.runId), /DEMO\/SEAT-97@B\/DV-01\/P1/)
    await manager.start({ runId: retry.runId, sessionId: "verification-chat", generationId: "validation-2" })
    await manager.settleChatTurn({
      sessionId: "verification-chat",
      generationId: "validation-2",
      outcome: "completed",
      reason: "message_completed",
    })
    await receive(retry.runId, ["01-initial.json", "02-correction.json", "03-retest.json"])
    await writeFile(
      path.join(root, "verification.json"),
      JSON.stringify({
        version: run.dvp.plan.id,
        result: run.dvp.plan.report.status,
        sameReceipt: true,
      }),
    )
    return
  }
  const history = await manager.list()
  const first = history.find((run) => run.sessionId === "smoke-chat")!
  const prior = history.find((run) => run.sessionId === "seat-chat")!
  assert.equal(prior.supersededBy, "B")
  await assert.rejects(manager.admitRetry(prior.runId, "seat-chat"), /seat_handoff_stale/)
  const b = await manager.admit({ mission: draftMission(reviewedSeatGoal, indexRuntimeFleet(fleet)) })
  assert.equal(b.handoff?.decision, "accepted")
  assert.equal(
    b.handoff?.review?.reviewedRunId,
    history.find((run) => run.handoff?.decision === "review-required")?.runId,
  )
  assert.equal(b.handoff?.delivery?.measured, null)
  assert.match(await manager.launchPrompt(b.runId), /DEMO\/SEAT-97@B\/DV-01/)
  await manager.start({ runId: b.runId, sessionId: "seat-chat", generationId: "seat-b" })
  await manager.settleChatTurn({
    sessionId: "seat-chat",
    generationId: "seat-b",
    outcome: "completed",
    reason: "message_completed",
  })
  const validation = await manager.admit({ mission: draftMission(revisedDvpGoal, indexRuntimeFleet(fleet)) })
  assert.equal(validation.dvp?.plan?.sourceRunId, b.runId)
  await manager.start({ runId: validation.runId, sessionId: "verification-chat", generationId: "validation-1" })
  assert.equal(first.status, "cancelled")
  const retry = await manager.admitRetry(first.runId, "smoke-chat")
  const prompt = await manager.launchPrompt(retry.runId)
  assert.equal(prompt, await readFile(path.join(root, "first-prompt.txt"), "utf8"))
  const data = JSON.parse(prompt.split("<mission_knowledge_data>\n")[1]!.split("\n</mission_knowledge_data>")[0]!)
  assert.equal(data.version, "1.0.0")
  assert.ok(
    data.documents
      .find((document: { name: string }) => document.name === "cases.json")
      .text.includes('"currentCadReview": "not-run"'),
  )
  const record = (await store.read()).runs.find((run) => run.runId === retry.runId)!
  assert.ok(record.mission.constraints.at(-1)!.includes(data.digest))
  await writeFile(
    path.join(root, "result.json"),
    JSON.stringify({
      appVersion,
      packVersion: "1.0.1",
      knowledgeVersion: data.version,
      digest: data.digest,
      crews: fleet.crews.length,
      documents: data.documents.length,
      sourceIds: data.sourceIds.length,
      attempts: (await store.read()).runs.filter((run) => run.mission.id === first.missionId).length,
      handoff: {
        supersededBy: prior.supersededBy,
        decision: b.handoff.decision,
        affected: b.handoff.affected,
        testResult: b.handoff.delivery?.result,
      },
      sameKnowledge: true,
      cadExecuted: false,
    }),
  )
}

run()
  .then(() => app.exit(0))
  .catch((error: unknown) => {
    console.error(error)
    app.exit(1)
  })
