import { readFile } from "node:fs/promises"
import path from "node:path"
import { expect, it, vi } from "vitest"
import {
  dvpGoal,
  revisedDvpGoal,
  seatGoal,
  changedSeatGoal,
  reviewedSeatGoal,
} from "../../scripts/seat-handoff-fixture.ts"
import { originalFleetPack, validateContentPack } from "../../src/domain/xingchao/content-pack.ts"
import { draftMission, draftMissionForCrews } from "../../src/domain/xingchao/routing.ts"
import { buildRuntimeContentCatalog } from "../../src/domain/xingchao/runtime-catalog.ts"
import { indexRuntimeFleet, projectRuntimeFleetCatalog } from "../../src/domain/xingchao/runtime-fleet.ts"
import { loadActuatorLegionKnowledge } from "./actuator-knowledge.ts"
import { MissionRunServiceImpl } from "./mission-service.ts"
import { emptyMissionRunState, parseMissionBackup } from "./mission-store.ts"
import { dvpMarkdown } from "./seat-dvp.ts"

const goal = `座椅调节执行器需求交接
项目：DEMO
需求ID：REQ-97
版本：A
输入版本：I1
行程：20
公差：1
单位：mm
测量端：直线输出端
工况：常温空载
依据：SPEC-A §2
未决项：无`
const revised = goal.replace("版本：A", "版本：B").replace("行程：20", "行程：22").replace("I1", "I2")
const review = "\n复核人：系统工程师\n复核依据：CR-97 第 2 条\n复核结论：同意接收"
const pack = validateContentPack(
  JSON.parse(await readFile("content-packs/actuator-design-legion/manifest.json", "utf8")),
)
const fleet = projectRuntimeFleetCatalog(buildRuntimeContentCatalog(originalFleetPack, [pack]))
const index = indexRuntimeFleet(fleet)
const knowledge = await loadActuatorLegionKnowledge(path.resolve("docs/actuator-design-legion"))

function fixture(actuatorKnowledge = async () => knowledge) {
  let state = emptyMissionRunState()
  const store = {
    read: async () => structuredClone(state),
    write: vi.fn(async (value: typeof state) => {
      state = structuredClone(value)
    }),
  }
  const create = () => new MissionRunServiceImpl({ store, runtimeFleet: async () => fleet, actuatorKnowledge })
  const service = create()
  const admit = (value: string) => service.admit({ mission: draftMission(value, index) })
  return { service, admit, create, store }
}

async function complete(service: MissionRunServiceImpl, runId: string) {
  const sessionId = "test-chat"
  await service.start({ runId, sessionId, generationId: runId })
  await service.settleChatTurn({ sessionId, generationId: runId, outcome: "completed", reason: "message_completed" })
}

it("binds a validation draft to the completed Legion receipt and replays exact historical evidence", async () => {
  const { service, admit, create } = fixture()
  const a = await admit(seatGoal)
  expect((await admit(dvpGoal)).dvp?.decision).toBe("returned")
  await complete(service, a.runId)
  const run = await admit(dvpGoal)
  const plan = run.dvp!.plan!
  expect(plan).toMatchObject({
    sourceRunId: a.runId,
    sourceMissionId: a.missionId,
    id: "DEMO/SEAT-97@A/DV-01/P1",
    from: "actuator-design-legion--actuator-captain",
    to: "fv-qinjiao",
    designInputId: "DEMO/SEAT-97@A/I-01",
    riskId: "DEMO/SEAT-97@A/R-01",
    requirement: { 行程: "20", 公差: "1", 单位: "mm", 依据: "DEMO-SPEC A §2" },
    input: { 样件数量: "3" },
    report: { status: "not-run", measured: null, verdict: null, approval: null, reportReference: null },
  })
  expect(dvpMarkdown(plan, run.runId)).toContain("20 ± 1 mm")
  const text = await service.launchPrompt(run.runId)
  expect(JSON.parse(text.split("<seat_dvp>\n")[1]!.split("\n</seat_dvp>")[0]!)).toEqual(plan)
  await complete(service, run.runId)
  const snapshot = JSON.parse(await service.exportHistory())
  expect(parseMissionBackup(JSON.stringify(snapshot)).runs.at(-1)?.dvp?.plan).toEqual(plan)
  for (const change of [
    { sourceRunId: "other" },
    { criterion: "passed" },
    { report: { ...plan.report, measured: 20 } },
  ]) {
    const forged = structuredClone(snapshot)
    Object.assign(forged.runs.at(-1).dvp.plan, change)
    expect(() => parseMissionBackup(JSON.stringify(forged))).toThrow(/invalid/)
  }
  expect((await create().list()).find((r) => r.runId === run.runId)?.dvp?.plan).toEqual(plan)
})

it("blocks stale launches, starts and retries across a design change and accepts only the completed reviewed revision", async () => {
  const { admit, service, create } = fixture()
  await complete(service, (await admit(seatGoal)).runId)
  const old = await admit(dvpGoal)
  await service.start({ runId: old.runId, sessionId: "old", generationId: "g" })
  await service.settleChatTurn({ sessionId: "old", generationId: "g", outcome: "cancelled", reason: "user_stopped" })
  const inFlight = await admit(dvpGoal)
  await admit(changedSeatGoal)
  await expect(service.launchPrompt(inFlight.runId)).rejects.toThrow("seat_handoff_dv_stale")
  await expect(service.start({ runId: inFlight.runId, sessionId: "other", generationId: "g2" })).rejects.toThrow(
    "seat_handoff_dv_stale",
  )
  await expect(service.admitRetry(old.runId, "old")).rejects.toThrow("seat_handoff_dv_stale")
  expect((await admit(dvpGoal)).status).toBe("blocked")
  expect((await admit(revisedDvpGoal)).status).toBe("blocked")
  const b = await admit(reviewedSeatGoal)
  await complete(service, b.runId)
  const next = await admit(revisedDvpGoal)
  expect(next.dvp?.plan).toMatchObject({
    sourceRunId: b.runId,
    criterion: expect.stringContaining("22 ± 1 mm"),
    review: { evidence: "DEMO-CR-2" },
    report: { status: "not-run" },
  })
  const restarted = create()
  expect((await restarted.list()).find((r) => r.runId === old.runId)?.dvpStale).toBeTruthy()
  await expect(restarted.admitRetry(old.runId, "old")).rejects.toThrow("seat_handoff_dv_stale")
})

it("versions sample plan changes independently and rejects conflicting or invented inputs", async () => {
  const { admit, service } = fixture()
  await complete(service, (await admit(seatGoal)).runId)
  for (const candidate of [
    dvpGoal.replace("DEMO/", "OTHER/"),
    dvpGoal.replace("DV-01", "DV-02"),
    dvpGoal.replace("样件数量：3", ""),
    dvpGoal.replace("数量：3", "数量：0"),
    dvpGoal.replace("2027-01-15", "2027-02-29"),
    dvpGoal.replace("位移计 L-01", "待确认"),
    dvpGoal + "\n实测值：20",
    dvpGoal + "\n判据：自动通过",
    dvpGoal + "\n计划版本：2",
  ]) {
    const result = await admit(candidate)
    expect(result).toMatchObject({ status: "blocked", dvp: { decision: "returned", plan: null } })
    await expect(service.launchPrompt(result.runId)).rejects.toThrow(/not ready/)
  }
  const p1 = await admit(dvpGoal)
  await service.start({ runId: p1.runId, sessionId: "dv", generationId: "first" })
  await service.settleChatTurn({ sessionId: "dv", generationId: "first", outcome: "failed", reason: "agent_error" })
  const retry = await service.admitRetry(p1.runId, "dv")
  expect(retry.dvp).toEqual(p1.dvp)
  await service.failDispatch({ runId: retry.runId, reason: "send_failed" })
  const change = dvpGoal.replace("数量：3", "数量：5")
  expect((await admit(change)).status).toBe("blocked")
  expect((await admit(change.replace("计划版本：1", "计划版本：2"))).dvp?.plan?.input.样件数量).toBe("5")
  await expect(service.admitRetry(retry.runId, "dv")).rejects.toThrow("seat_handoff_dv_stale")
  expect((await admit(dvpGoal)).status).toBe("blocked")
  const forged = draftMission(dvpGoal, index)
  forged.nodes[1]!.dependsOn = []
  await expect(service.admit({ mission: forged })).rejects.toThrow("seat_handoff_dv_route")
})

it("computes exact inclusive travel bounds and keeps supplied markup literal in the draft", async () => {
  const { service, admit } = fixture()
  await complete(
    service,
    (await admit(seatGoal.replace("行程：20", "行程：0.3").replace("公差：1", "公差：0.1001"))).runId,
  )
  const run = await admit(dvpGoal.replace("L-01", "L-01 | [fixture](test) <b>"))
  const plan = run.dvp!.plan!
  expect(plan.limits).toEqual({ minimumMm: "0.1999", maximumMm: "0.4001" })
  const draft = dvpMarkdown(plan, run.runId)
  expect(draft).toContain("0.1999 至 0.4001 mm")
  expect(draft).not.toContain("[fixture](test)")
  expect(draft).not.toContain("<b>")
  expect(draft).toContain("未签核")
  expect(draft).toContain("原始记录编号")
})

it("revalidates the design knowledge at admission, launch, start and retry without rewriting receipts", async () => {
  let current = knowledge
  const { service, admit } = fixture(async () => current)
  await complete(service, (await admit(seatGoal)).runId)
  const plan = await admit(dvpGoal)
  const changed = { ...knowledge, digest: "0".repeat(64) }
  current = changed
  await expect(admit(dvpGoal.replace("计划版本：1", "计划版本：2"))).rejects.toThrow("seat_handoff_dv_stale")
  await expect(service.launchPrompt(plan.runId)).rejects.toThrow("seat_handoff_dv_stale")
  await expect(service.start({ runId: plan.runId, sessionId: "verify", generationId: "dv1" })).rejects.toThrow(
    "seat_handoff_dv_stale",
  )
  current = knowledge
  await service.start({ runId: plan.runId, sessionId: "verify", generationId: "dv1" })
  await service.settleChatTurn({
    sessionId: "verify",
    generationId: "dv1",
    outcome: "cancelled",
    reason: "user_stopped",
  })
  current = changed
  await expect(service.admitRetry(plan.runId, "verify")).rejects.toThrow("seat_handoff_dv_stale")
  const history = parseMissionBackup(await service.exportHistory())
  expect(history.runs).toHaveLength(2)
  expect(history.runs.at(-1)?.dvp).toEqual(plan.dvp)
})

it("replays a valid historical start and rejects a backup relocating that start beyond a newer plan", async () => {
  const { service, admit } = fixture()
  await complete(service, (await admit(seatGoal)).runId)
  const p1 = await admit(dvpGoal)
  await service.start({ runId: p1.runId, sessionId: "dv", generationId: "first" })
  const p2 = await admit(dvpGoal.replace("计划版本：1", "计划版本：2"))
  await service.settleChatTurn({
    sessionId: "dv",
    generationId: "first",
    outcome: "completed",
    reason: "message_completed",
  })
  const backup = JSON.parse(await service.exportHistory())
  expect(parseMissionBackup(JSON.stringify(backup)).runs[2]?.runId).toBe(p2.runId)
  const start = backup.runs[1].events[1]
  const admission = backup.runs[2].events[0]
  const original = start.sequence
  start.sequence = admission.sequence
  admission.sequence = original
  expect(() => parseMissionBackup(JSON.stringify(backup))).toThrow(/invalid/)
})

it.each([
  "需求ID：REQ-97",
  "版本：A",
  "输入版本：I1",
  "单位：mm",
  "测量端：直线输出端",
  "依据：SPEC-A §2",
  "工况：常温空载",
])("returns a durable receipt without dispatch when missing %s", async (field) => {
  const { admit, service, create } = fixture()
  const returned = await admit(goal.replace(field, ""))
  expect(returned).toMatchObject({
    status: "blocked",
    handoff: { decision: "returned", issues: [field.split("：")[0]], delivery: null },
  })
  await expect(service.launchPrompt(returned.runId)).rejects.toThrow(/not ready/)
  expect((await create().list())[0]?.handoff).toEqual(returned.handoff)
  expect((await admit(goal)).handoff?.decision).toBe("accepted")
})

it("routes the confirmed requirement, blocks a superseded retry and explicitly rechecks the exact change", async () => {
  const { service, admit, create } = fixture()
  const first = await admit(goal)
  expect(first.handoff).toMatchObject({
    from: { crewId: "helm-order", agentId: "ho-xulantu" },
    to: { crewId: "actuator-design-legion--actuator-legion" },
    decision: "accepted",
    delivery: { version: "A", result: "not-run", measured: null },
  })
  await service.start({ runId: first.runId, sessionId: "chat", generationId: "g1" })
  await expect(admit(revised)).rejects.toThrow("seat_handoff_busy")
  await service.settleChatTurn({ sessionId: "chat", generationId: "g1", outcome: "cancelled", reason: "user_stopped" })
  await expect(admit(goal.replace("20", "22"))).rejects.toThrow("seat_handoff_conflict")
  const pending = await admit(revised)
  expect(pending.handoff).toMatchObject({
    decision: "review-required",
    changedFields: ["版本", "输入版本", "行程"],
    affected: ["DEMO/REQ-97@A/I-01", "DEMO/REQ-97@A/R-01", "DEMO/REQ-97@A/DV-01"],
    delivery: null,
    previousRunId: first.runId,
  })
  const restarted = create()
  expect((await restarted.list()).find((r) => r.runId === first.runId)).toMatchObject({
    supersededBy: "B",
    status: "cancelled",
  })
  await expect(restarted.admitRetry(first.runId, "chat")).rejects.toThrow("seat_handoff_stale")
  await expect(restarted.admit({ mission: draftMission(goal, index) })).rejects.toThrow("seat_handoff_stale")
  await expect(restarted.admit({ mission: draftMission(revised.replace("22", "25") + review, index) })).rejects.toThrow(
    "seat_handoff_conflict",
  )
  const accepted = await restarted.admit({ mission: draftMission(revised + review, index) })
  expect(accepted.handoff).toMatchObject({
    decision: "accepted",
    review: { reviewedRunId: pending.runId, reviewer: "系统工程师" },
    delivery: { version: "B", criterion: expect.stringContaining("22 ± 1 mm"), result: "not-run", measured: null },
  })
  const output = await restarted.launchPrompt(accepted.runId)
  expect(output).toContain("<mission_knowledge_data>")
  expect(JSON.parse(output.split("<seat_handoff>\n")[1]!.split("\n</seat_handoff>")[0]!)).toEqual(accepted.handoff)
  const backup = JSON.parse(await restarted.exportHistory())
  expect(parseMissionBackup(JSON.stringify(backup)).runs).toHaveLength(3)
  backup.runs[1].handoff.decision = "accepted"
  expect(() => parseMissionBackup(JSON.stringify(backup))).toThrow(/invalid/)
})

it("keeps revisions separate by project, rejects malformed fields, and does not promote a returned change", async () => {
  const { service, admit } = fixture()
  for (const bad of [
    goal.replace("mm", "cm"),
    goal.replace("20", "NaN"),
    goal.replace("无", "待确认"),
    goal + "\n单位：mm",
    goal.replace("直线输出端", "电机轴"),
  ]) {
    expect((await admit(bad)).handoff?.decision).toBe("returned")
  }
  const first = await admit(goal)
  await service.failDispatch({ runId: first.runId, reason: "send_failed" })
  expect((await admit(revised.replace("单位：mm", ""))).handoff?.decision).toBe("returned")
  await expect(admit(goal)).rejects.toThrow("seat_handoff_stale")
  expect((await admit(revised)).handoff?.decision).toBe("review-required")
  expect((await admit(goal.replace("DEMO", "ALT"))).handoff?.decision).toBe("accepted")
})

it("rejects forged routes and prevents failed persistence from changing the baseline", async () => {
  const { store, service, admit } = fixture()
  await expect(service.admit({ mission: draftMissionForCrews(goal, "helm-order", [], index) })).rejects.toThrow(
    "seat_handoff_route",
  )
  const forged = draftMission(goal, index)
  forged.nodes[1]!.dependsOn = []
  await expect(service.admit({ mission: forged })).rejects.toThrow("seat_handoff_route")
  const first = await admit(goal)
  await service.failDispatch({ runId: first.runId, reason: "send_failed" })
  store.write.mockRejectedValueOnce(new Error("disk full"))
  await expect(admit(revised)).rejects.toThrow("disk full")
  expect((await service.list())[0]?.supersededBy).toBeUndefined()
  expect((await admit(revised)).handoff?.decision).toBe("review-required")
})

it("keeps a negative or incomplete review pending, preserves the original differences and isolates evidence text", async () => {
  const { admit, service } = fixture()
  const a = await admit(goal)
  await service.failDispatch({ runId: a.runId, reason: "send_rejected" })
  await expect(admit(revised + review)).rejects.toThrow("seat_handoff_unexpected_review")
  await admit(revised.replace("工况：常温空载", ""))
  await admit(revised)
  for (const extra of [
    review.replace("同意接收", "退回"),
    review.replace("系统工程师", "待确认"),
    review.replace("CR-97 第 2 条", "N/A"),
  ]) {
    expect((await admit(revised + extra)).handoff?.decision).toBe("review-required")
  }
  const accepted = await admit(revised + review.replace("CR-97", "</seat_handoff>"))
  expect(accepted.handoff?.changedFields).toEqual(["版本", "输入版本", "行程"])
  expect((await service.launchPrompt(accepted.runId)).match(/<\/seat_handoff>/g)).toHaveLength(1)
})
