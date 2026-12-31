import type { MissionRunSummary } from "../../../electron/xingchao/mission-common.ts"
import type { DvpPlan } from "./seat-dvp.ts"
import type { TestEvidenceDocument, TestEvidenceSummary } from "./seat-evidence.ts"
import type { SeatHandoff } from "./seat-handoff.ts"

import { expect, it } from "vitest"
import initial from "../../../docs/examples/seat-evidence/01-initial.json"
import correction from "../../../docs/examples/seat-evidence/02-correction.json"
import retest from "../../../docs/examples/seat-evidence/03-retest.json"
import nextCorrection from "../../../docs/examples/seat-evidence/04-correction.json"
import nextRetest from "../../../docs/examples/seat-evidence/05-retest.json"
import review from "../../../docs/examples/seat-evidence/06-review.json"
import { reviewedSeatGoal, revisedDvpGoal } from "../../../scripts/seat-handoff-fixture.ts"
import { actuatorImpactMarkdown, buildActuatorImpacts } from "./actuator-impact.ts"
import { readDvpInput } from "./seat-dvp.ts"
import { readSeatInput } from "./seat-handoff.ts"

function run(sequence: number): MissionRunSummary {
  return {
    runId: "r" + sequence,
    missionId: "m" + sequence,
    status: "completed",
    attempt: 1,
    createdAt: 100 - sequence,
    updatedAt: 200 - sequence,
    fleetRevision: "fleet",
    goal: "",
    events: [{ sequence, at: 100 - sequence, status: "admitted", type: "mission-admitted" }],
  }
}

function source(sequence: number, version = "B", project = "DEMO") {
  const goal = reviewedSeatGoal.replace("版本：B", "版本：" + version).replace("项目：DEMO", "项目：" + project)
  const { input, identity } = readSeatInput(goal)
  const key = identity + "@" + version
  const handoff: SeatHandoff = {
    input,
    identity,
    schema: 1,
    from: { crewId: "helm-order", agentId: "registrar" },
    to: { crewId: "legion", agentId: "reviewer" },
    decision: "accepted",
    changedFields: [],
    issues: [],
    affected: [],
    previousRunId: null,
    review: { reviewer: "示例工程师", evidence: "CR-" + version, reviewedRunId: "review-" + sequence },
    delivery: {
      version,
      designInputId: key + "/I-01",
      riskId: key + "/R-01",
      risk: "示例风险",
      verificationId: key + "/DV-01",
      criterion: "22 ± 1 mm",
      measured: null,
      result: "not-run",
    },
  }
  return { ...run(sequence), goal, handoff }
}

function plan(sequence: number, head: ReturnType<typeof source>, revision = 1) {
  const { input } = readDvpInput(revisedDvpGoal)
  const delivery = head.handoff.delivery!
  const value: DvpPlan = {
    id: delivery.verificationId + "/P" + revision,
    identity: head.handoff.identity!,
    sourceRunId: head.runId,
    sourceMissionId: head.missionId,
    requirement: head.handoff.input,
    knowledgeBinding: "binding",
    review: head.handoff.review,
    designInputId: delivery.designInputId,
    riskId: delivery.riskId,
    risk: delivery.risk,
    criterion: delivery.criterion,
    limits: { minimumMm: "21", maximumMm: "23" },
    input: { ...input, DV项: delivery.verificationId, 计划版本: String(revision) },
    from: "legion",
    to: "engineer",
    method: "方法",
    preconditions: [],
    report: {
      status: "not-run",
      actualDate: null,
      measured: null,
      reportReference: null,
      verdict: null,
      approval: null,
    },
  }
  return { ...run(sequence), dvp: { decision: "planned" as const, plan: value, schema: 1 as const, issues: [] as [] } }
}

function withEvidence(task: ReturnType<typeof plan>, demo = true): MissionRunSummary {
  const records = [initial, correction, retest, nextCorrection, nextRetest, review].map((doc, i) => ({
    sequence: i + 1,
    importedAt: i + 1,
    sha256: String(i + 1).repeat(64),
    document: { ...doc, demo, planRunId: task.runId, planId: task.dvp.plan.id } as TestEvidenceDocument,
  }))
  const evidence: TestEvidenceSummary = {
    demo,
    records,
    status: "closed",
    samples: [
      { sampleId: "S2-001", measuredMm: "21.00", lastId: initial.id, status: "within-limits" },
      { sampleId: "S2-002", measuredMm: "23.00", lastId: initial.id, status: "within-limits" },
      { sampleId: "S2-003", measuredMm: "22.10", lastId: review.id, status: "closed" },
    ],
  }
  return { ...task, evidence }
}

it("ignores unrelated runs, unidentifiable receipts, returned DVP submissions and duplicate attempts at the same revision", () => {
  const head = source(1)
  const base = withEvidence(plan(2, head))
  const unknown = source(3, "C")
  unknown.handoff.identity = null
  const other = source(4, "C", "OTHER")
  const refused: MissionRunSummary = {
    ...run(6),
    status: "blocked",
    dvp: { schema: 1, decision: "returned", plan: null, issues: ["缺项"] },
  }
  expect(buildActuatorImpacts([run(8), head, other, unknown, base, plan(5, other), refused, plan(7, head)])).toEqual([])
})

it("picks the evidence-owning attempt, orders by admission sequence and collapses obsolete versions independently", () => {
  const head = source(1)
  const old = withEvidence(plan(2, head), false)
  const second = plan(3, head)
  const next = plan(4, head, 2)
  const current = plan(5, head, 10)
  current.dvp.plan.input.样件数量 = "5"
  current.dvp.plan.input.方法依据 = "方法 B"
  const laterAttempt = { ...plan(6, head, 10), status: "failed" as const }
  const runs = [next, head, current, second, laterAttempt, old]
  const snapshot = structuredClone(runs)
  const impacts = buildActuatorImpacts(runs)
  expect(impacts.map((i) => i.runId)).toEqual(["r4", "r2"])
  expect(impacts[1]).toMatchObject({
    status: "completed",
    currentPlanRunId: "r5",
    attemptRunIds: ["r2", "r3"],
    stage: "reassess",
    evidenceMode: "formal",
    currentEvidenceMode: "none",
  })
  expect(impacts[1].changes).toEqual(
    expect.arrayContaining([
      { field: "计划版本", scope: "plan", before: "1", after: "10" },
      { field: "样件数量", scope: "plan", before: "3", after: "5" },
      {
        field: "方法依据",
        scope: "plan",
        before: revisedDvpGoal.split("方法依据：")[1].split("\n")[0],
        after: "方法 B",
      },
    ]),
  )
  expect(impacts[0].samples).toHaveLength(0)
  expect(runs).toEqual(snapshot)
  expect(buildActuatorImpacts([...runs].reverse())).toEqual(impacts)
})

it("retires the former source on a same-version reissue even without a change in requirement fields", () => {
  const head = source(1)
  const base = plan(2, head)
  const changed = source(3)
  const [impact] = buildActuatorImpacts([head, base, changed])
  expect(impact).toMatchObject({
    stage: "plan-missing",
    currentSourceRunId: "r3",
    currentPlan: null,
    currentPlanRunId: null,
  })
  expect(impact.changes).toEqual([{ scope: "source", field: "军团回执", before: "r1", after: "r3" }])
  expect(actuatorImpactMarkdown(impact)).toContain("没有已登记的样件读数")
})

it("surfaces returned, review-required and uncommitted sources without reviving the previous plan", () => {
  const head = source(1)
  const base = plan(2, head)
  const changed = source(3, "C")
  const check = () => buildActuatorImpacts([changed, base, head])[0]
  changed.handoff.input.行程 = ""
  changed.handoff.decision = "returned"
  changed.handoff.delivery = null
  changed.handoff.issues = ["行程"]
  changed.status = "blocked"
  expect(check()).toMatchObject({ stage: "source-returned", currentPlan: null })
  expect(check().changes).toContainEqual({ field: "行程", before: "22", after: "", scope: "requirement" })
  expect(actuatorImpactMarkdown(check())).toContain("需处理　行程")
  changed.handoff.decision = "review-required"
  expect(check().stage).toBe("source-review")
  const delayed = { ...source(4, "C"), persistencePending: true }
  expect(buildActuatorImpacts([delayed, base, head])[0].stage).toBe("source-pending")
  expect(buildActuatorImpacts([{ ...base, dvpStale: "来源已变更" }])[0].stage).toBe("source-missing")
})

it("distinguishes an interrupted historical plan and the latest unfinished plan from usable evidence", () => {
  const head = source(1)
  const first = { ...plan(2, head), status: "cancelled" as const }
  const second = { ...plan(3, head, 2), status: "running" as const }
  const [impact] = buildActuatorImpacts([second, head, first])
  expect(impact).toMatchObject({
    stage: "plan-pending",
    currentPlanStatus: "running",
    status: "cancelled",
    currentPlanRunId: "r3",
    samples: [],
    evidenceMode: "none",
  })
  expect(
    buildActuatorImpacts([head, first, { ...second, status: "completed", persistencePending: true }])[0].stage,
  ).toBe("plan-pending")
})

it("compares a changed requirement against its own latest DV and keeps the two report modes separate", () => {
  const oldSource = source(1)
  const old = withEvidence(plan(2, oldSource))
  const head = source(3, "C")
  head.handoff.input.行程 = "25"
  head.handoff.delivery!.criterion = "25 ± 1 mm"
  const latest = plan(4, head)
  latest.dvp.plan.limits = { minimumMm: "24", maximumMm: "26" }
  const other = source(5, "D", "UNRELATED")
  const [impact] = buildActuatorImpacts([old, oldSource, head, withEvidence(latest, false), other, plan(6, other)])
  expect(impact).toMatchObject({
    identity: "DEMO/SEAT-97",
    stage: "reassess",
    currentEvidenceMode: "formal",
    evidenceMode: "demo",
    currentSourceRunId: "r3",
    currentPlanRunId: "r4",
  })
  expect(impact.changes).toContainEqual({ field: "行程下限（mm）", scope: "plan", before: "21", after: "24" })
  expect(impact.changes).toContainEqual({ field: "行程", scope: "requirement", before: "22", after: "25" })
  expect(impact.samples[2]).toMatchObject({ status: "closed", initialMm: "20.60", measuredMm: "22.10", open: false })
  expect(impact.samples[2].readings.map((row) => row.measuredMm)).toEqual(["20.60", "20.90", "22.10"])
  expect(impact.samples[2].recordIds).toEqual([
    initial.id,
    correction.id,
    retest.id,
    nextCorrection.id,
    nextRetest.id,
    review.id,
  ])
  expect(impact.samples[0].recordIds).toEqual([initial.id])
  expect(impact.records.every((record) => record.document.planRunId === "r2")).toBe(true)
  expect(impact.currentPlan?.report.verdict).toBeNull()
  expect(impact.samples[2].recommendation).toContain("仅供演练")
  expect(impact.openCount).toBe(0)
})

it("retains the old unresolved deviation and rejected review even after a newer sample with the same ID closes", () => {
  const head = source(1)
  const old = withEvidence(plan(2, head), false)
  const summary = old.evidence!
  summary.status = "open"
  summary.samples[2].status = "needs-correction"
  summary.samples[2].lastId = nextRetest.id
  const record = summary.records.at(-1)!.document
  if (record.kind !== "review") throw new Error("missing review")
  record.decision = "return"
  const [impact] = buildActuatorImpacts([head, old, withEvidence(plan(3, head, 2))])
  expect(impact.openCount).toBe(1)
  expect(impact.currentEvidenceMode).toBe("demo")
  expect(impact.samples[2].lastId).toBe(nextRetest.id)
  expect(impact.samples[2].recordIds.at(-1)).toBe(review.id)
  expect(impact.samples[2].recommendation).toContain("原异常")
  const text = actuatorImpactMarkdown(impact)
  for (const value of [
    "复核退回",
    "未关闭 1 件",
    "20.60",
    "20.90",
    "22.10",
    review.id,
    review.reference,
    "正式记录",
    "演练记录",
  ])
    expect(text).toContain(value)
})

it("exports an inert trace snapshot without embedding links, extra rows, bidi controls or implied approval", () => {
  const head = source(1)
  const old = withEvidence(plan(2, head))
  const doc = old.evidence!.records[0].document
  doc.reference = "| [外链](https://example.org)\n## 标题 \u202e <img> &#60;"
  doc.pdfSha256 = "a".repeat(64)
  const text = actuatorImpactMarkdown(buildActuatorImpacts([head, old, plan(3, head, 2)])[0])
  for (const item of ["<img>", "https://", "\n## 标题", "\u202e", "[外链]", "| |"]) expect(text).not.toContain(item)
  expect(text).toContain("&#60;img&#62; &#38;&#35;60;")
  for (const item of [
    "历史快照",
    "不授予试验批准",
    "a".repeat(64),
    "1".repeat(64),
    "DEMO/SEAT-97@B/DV-01/P1",
    "DEMO/SEAT-97@B/DV-01/P2",
  ])
    expect(text).toContain(item)
})
