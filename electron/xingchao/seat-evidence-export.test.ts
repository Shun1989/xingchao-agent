import type { DvpPlan } from "../../src/domain/xingchao/seat-dvp.ts"
import type { TestEvidenceRecord } from "../../src/domain/xingchao/seat-evidence.ts"

import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { expect, it } from "vitest"
import { reviewedSeatGoal, revisedDvpGoal } from "../../scripts/seat-handoff-fixture.ts"
import { readDvpInput } from "../../src/domain/xingchao/seat-dvp.ts"
import { readSeatInput } from "../../src/domain/xingchao/seat-handoff.ts"
import { evidenceMarkdown } from "./seat-evidence-export.ts"
import { parseEvidenceDocument, replayEvidence } from "./seat-evidence.ts"

const runId = "DEMO-PLAN-B-1"
const { input } = readDvpInput(revisedDvpGoal)
const { input: requirement, reviewer, evidence } = readSeatInput(reviewedSeatGoal)
const plan: DvpPlan = {
  id: input.DV项 + "/P" + input.计划版本,
  identity: "DEMO/SEAT-97",
  sourceMissionId: "MISSION-B",
  sourceRunId: "SOURCE-B",
  knowledgeBinding: "DEMO",
  requirement,
  review: { reviewer, evidence, reviewedRunId: "CHANGE-B" },
  designInputId: "DEMO/SEAT-97@B/I-01",
  riskId: "DEMO/SEAT-97@B/R-01",
  risk: "传动间隙",
  criterion: "22 ± 1 mm",
  limits: { minimumMm: "21", maximumMm: "23" },
  input,
  from: "衡舟",
  to: "秦校",
  method: "直线输出端两个端点位置之差的绝对值",
  preconditions: [],
  report: { status: "not-run", actualDate: null, measured: null, reportReference: null, verdict: null, approval: null },
}
const files = ["01-initial", "02-correction", "03-retest", "04-correction", "05-retest", "06-review"]
const records: TestEvidenceRecord[] = await Promise.all(
  files.map(async (name, index) => {
    const text = await readFile("docs/examples/seat-evidence/" + name + ".json", "utf8")
    return {
      document: parseEvidenceDocument(text),
      sha256: createHash("sha256").update(text).digest("hex"),
      importedAt: Date.UTC(2026, 11, 25, 7, 0, index),
      sequence: index + 1,
    }
  }),
)

it("keeps both out-of-range readings and their individual corrections after the exercise closes", () => {
  const report = evidenceMarkdown(plan, runId, replayEvidence(plan, runId, records))
  for (const text of [
    plan.id,
    runId,
    plan.sourceMissionId,
    plan.sourceRunId,
    evidence,
    plan.designInputId,
    plan.riskId,
    "演练数据",
    "21 至 23 mm（含两端）",
    "S2-001 | 21.00 | 区间内",
    "S2-002 | 23.00 | 区间内",
    "S2-003 | 22.10 | 区间内 | 异常已复核关闭 | DEMO-RV-01",
    "不自动批准",
  ])
    expect(report).toContain(text)
  const chronology = report.split("### ").slice(1)
  expect(chronology).toHaveLength(records.length)
  records.forEach(({ document, sha256, importedAt }, index) => {
    const section = chronology[index]
    for (const text of [
      document.id,
      document.author,
      document.date,
      document.reference,
      sha256,
      new Date(importedAt).toISOString(),
    ]) {
      expect(section).toContain(text)
    }
    if (document.kind === "correction") {
      for (const text of [document.failureId, document.cause, document.action]) expect(section).toContain(text)
    }
    if (document.kind === "retest") expect(section).toContain(document.correctionId)
    if (document.kind === "review") expect(section).toContain(document.retestId)
  })
  expect(chronology[0]).toContain("S2-003 | 20.60 | 低于下限")
  expect(chronology[2]).toContain("S2-003 | 20.90 | 低于下限")
  expect(chronology[4]).toContain("S2-003 | 22.10 | 区间内")
  expect(chronology[5]).toContain("同意关闭本件异常")
})

it("distinguishes a pending recheck and a returned review from closure on an obsolete plan", () => {
  const pending = replayEvidence(plan, runId, records.slice(0, 5))
  expect(evidenceMarkdown(plan, runId, pending)).toContain("复验在区间内，待独立复核")
  const copy = structuredClone(records)
  const review = copy[5].document
  if (review.kind !== "review") throw new Error("missing review")
  review.decision = "return"
  review.comment = "补齐夹具确认记录"
  const returned = evidenceMarkdown(plan, runId, replayEvidence(plan, runId, copy), "已有新版计划")
  expect(returned).toContain("计划已过期")
  expect(returned).toContain("已有新版计划")
  expect(returned).toContain("S2-003 | 22.10 | 区间内 | 待整改 | DEMO-RT-02")
  expect(returned).toContain("独立复核 · DEMO-RV-01")
  expect(returned).toContain("对应复验报告 | DEMO-RT-02")
  expect(returned).toContain("退回整改")
  expect(returned).not.toContain("同意关闭")
})

it("keeps original references inert and the PDF digest visible for declared non-demo records", () => {
  const copy = structuredClone(records.slice(0, 1))
  const initial = copy[0].document
  if (initial.kind !== "initial") throw new Error("missing initial report")
  initial.demo = false
  initial.reference = "A|B ![photo](https://example.org/demo) <img src=x> &amp;"
  initial.pdfSha256 = "b".repeat(64)
  initial.samples[2].measuredMm = "23.000000001"
  const result = evidenceMarkdown({ ...plan, risk: "风险\n# 冒充标题" }, runId, replayEvidence(plan, runId, copy))
  expect(result).toContain("正式记录")
  expect(result).not.toContain("演练数据")
  expect(result).toContain(initial.pdfSha256)
  expect(result).toContain("S2-003 | 23.000000001 | 高于上限 | 待整改")
  expect(result).toContain("A&#124;B")
  expect(result).toContain("&#38;amp;")
  expect(result).not.toMatch(/!\[|https:\/\/|<img|\n# 冒充标题/u)
})
