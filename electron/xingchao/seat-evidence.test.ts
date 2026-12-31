import type { DvpPlan } from "../../src/domain/xingchao/seat-dvp.ts"
import type { TestEvidenceDocument, TestEvidenceRecord } from "../../src/domain/xingchao/seat-evidence.ts"

import { expect, it } from "vitest"
import { dvpGoal } from "../../scripts/seat-handoff-fixture.ts"
import { readDvpInput } from "../../src/domain/xingchao/seat-dvp.ts"
import { parseEvidenceDocument, replayEvidence } from "./seat-evidence.ts"

const { input } = readDvpInput(dvpGoal)
const plan = {
  id: input.DV项 + "/P1",
  input,
  limits: { minimumMm: "19", maximumMm: "21" },
} as DvpPlan
const header = {
  schema: 1,
  date: "2024-02-29",
  planId: plan.id,
  planRunId: "run-1",
  author: "试验员",
  reference: "原始记录 12 §2",
  demo: true,
} as const
const setup = {
  configuration: input.样件配置,
  method: input.方法依据,
  equipment: input.测量设备,
  unit: "mm",
} as const
const reading = (sampleId: string, measuredMm: string) => ({ sampleId, measuredMm })
const lower = reading("S1", "19.000000000")
const upper = reading("S2", "21")
const initial = {
  ...header,
  ...setup,
  kind: "initial",
  id: "I1",
  samples: [lower, upper, reading("S3", "21.000000001")],
} satisfies TestEvidenceDocument
const fix = {
  ...header,
  kind: "correction",
  id: "C1",
  failureId: "I1",
  sampleId: "S3",
  author: "工艺员",
  cause: "限位偏移",
  action: "重新定位限位块",
} satisfies TestEvidenceDocument
const retest = {
  ...header,
  ...setup,
  kind: "retest",
  id: "T1",
  correctionId: "C1",
  samples: [reading("S3", "20")],
} satisfies TestEvidenceDocument
const review = {
  ...header,
  kind: "review",
  id: "R1",
  retestId: "T1",
  sampleId: "S3",
  author: "独立复核员",
  decision: "accept",
  comment: "记录与实物编号一致",
} satisfies TestEvidenceDocument
function records(...docs: TestEvidenceDocument[]): TestEvidenceRecord[] {
  return docs.map((document, index) => ({
    document,
    sequence: index + 1,
    importedAt: Date.UTC(2024, 2, 10) + index,
    sha256: String(index + 1).padStart(64, "0"),
  }))
}
const replay = (...docs: TestEvidenceDocument[]) => replayEvidence(plan, header.planRunId, records(...docs))

it("parses each strict document type, including an optional PDF reference and escaped punctuation", () => {
  for (const doc of [initial, fix, retest, review]) {
    const data = { ...doc, reference: '原件 {"样件": "S3"} \\ 3', pdfSha256: "a".repeat(64) }
    expect(parseEvidenceDocument("\uFEFF" + JSON.stringify(data, null, 2))).toEqual(data)
  }
})

it("rejects duplicate keys at both levels, even when escaped, without exposing the submitted data", () => {
  const json = JSON.stringify(initial)
  for (const bad of [
    json.replace('"id":', '"id":"private", "id":'),
    json.replace('"sampleId":', '"sample\\u0049d" : "private","sampleId":'),
    json.replace('"schema":', '"__proto__": {}, "schema":'),
    json + "private",
  ])
    expect(() => parseEvidenceDocument(bad)).toThrow(/^invalid$/)
})

it("does not accept a verdict, partial schema, invalid calendar dates, empty explanations or malformed digests", () => {
  for (const bad of [
    { ...initial, verdict: "pass" },
    { ...initial, schema: 2 },
    { ...initial, demo: undefined },
    { ...initial, date: "2023-02-29" },
    { ...initial, date: "2024-04-31" },
    { ...initial, date: "2024-2-3" },
    { ...initial, unit: "cm" },
    { ...initial, author: "待确认" },
    { ...initial, reference: "Ｎ／Ａ" },
    { ...initial, pdfSha256: "A".repeat(64) },
    { ...initial, pdfSha256: "0".repeat(63) },
    { ...initial, samples: [] },
    { ...initial, samples: [{ ...lower, decision: "accept" }] },
    { ...fix, action: "  " },
    { ...fix, cause: "TBD" },
    { ...fix, sampleId: "S3\u200b" },
    { ...review, comment: "无" },
    { ...review, decision: "pass" },
    { ...retest, samples: [lower, upper] },
  ])
    expect(() => parseEvidenceDocument(JSON.stringify(bad))).toThrow(/^invalid$/)
})

it("admits nonnegative decimal strings only, without coercion or silent rounding", () => {
  for (const measuredMm of [
    0,
    20,
    null,
    false,
    "",
    "NaN",
    "Infinity",
    "-1",
    "+1",
    "01",
    "1e1",
    ".2",
    "2.",
    " 20",
    "1.0000000001",
  ]) {
    const bad = { ...initial, samples: [{ sampleId: "S3", measuredMm }] }
    expect(() => parseEvidenceDocument(JSON.stringify(bad))).toThrow(/^invalid$/)
  }
  expect(replay({ ...initial, samples: [lower, upper, reading("S3", "0")] }).status).toBe("open")
})

it("applies inclusive per-piece bounds even where conversion to Number would erase a deviation", () => {
  expect(replay({ ...initial, samples: [lower, upper, reading("S3", "19.001")] }).status).toBe("within-limits")
  const wide = { ...plan, limits: { minimumMm: "999999.0001", maximumMm: "1000000.0002" } }
  const samples = [
    reading("A", "999999.000099999"),
    reading("B", "1000000.000200001"),
    reading("C", "1000000.000200000"),
  ]
  const result = replayEvidence(wide, header.planRunId, records({ ...initial, samples }))
  expect(result.samples.map((s) => s.status)).toEqual(["needs-correction", "needs-correction", "within-limits"])
})

it("binds the entire history to one plan version, run, mode, test setup and a complete set of unique pieces", () => {
  for (const change of [
    { planId: plan.id + "0" },
    { planRunId: "run-2" },
    { method: "v2" },
    { configuration: "另一配置" },
    { equipment: "L-02" },
  ]) {
    expect(() => replay({ ...initial, ...change })).toThrow(/^mismatch$/)
    expect(() => replay(initial, fix, { ...retest, ...change })).toThrow(/^mismatch$/)
  }
  expect(() => replay({ ...initial, samples: [lower, upper] })).toThrow(/^mismatch$/)
  expect(() => replay({ ...initial, samples: [lower, upper, reading("ｓ１", "18")] })).toThrow(/^conflict$/)
  expect(() => replay(initial, { ...fix, demo: false })).toThrow(/^mismatch$/)
  expect(() => replay(initial, { ...initial, id: "I2" })).toThrow(/^sequence$/)
})

it("rejects duplicate identities, repeated bytes, broken sequence and malformed historical records", () => {
  const [a, b] = records(initial, fix)
  const run = (...history: TestEvidenceRecord[]) => replayEvidence(plan, header.planRunId, history)
  expect(() => run()).toThrow(/^invalid$/)
  expect(() => run(b)).toThrow(/^sequence$/)
  expect(() => run(a, { ...b, sequence: 3 })).toThrow(/^sequence$/)
  expect(() => run(a, { ...b, importedAt: a.importedAt - 1 })).toThrow(/^sequence$/)
  expect(() => run(a, { ...b, sha256: a.sha256 })).toThrow(/^conflict$/)
  expect(() => run(a, { ...b, sha256: "A".repeat(64) })).toThrow(/^invalid$/)
  expect(() => run(a, { ...b, importedAt: NaN })).toThrow(/^invalid$/)
  expect(() => run(Object.assign({}, a, { status: "closed" }))).toThrow(/^invalid$/)
  expect(() => replay(initial, { ...fix, id: "i1" })).toThrow(/^conflict$/)
})

it("never moves an exception past its next gate or consumes an action twice", () => {
  for (const docs of [
    [fix],
    [initial, retest],
    [initial, fix, review],
    [initial, fix, { ...fix, id: "C2" }],
    [initial, { ...fix, sampleId: "S1" }],
    [initial, { ...fix, failureId: "other" }],
    [initial, fix, { ...retest, correctionId: "other" }],
    [initial, fix, { ...retest, samples: [upper] }],
    [initial, fix, retest, { ...review, retestId: "other" }],
    [initial, fix, retest, { ...review, sampleId: "S1" }],
    [initial, fix, retest, { ...retest, id: "T2" }],
    [initial, fix, retest, review, { ...review, id: "R2" }],
  ])
    expect(() => replay(...docs)).toThrow(/^sequence$/)
  expect(() => replay(initial, { ...fix, sampleId: "absent" })).toThrow(/^mismatch$/)
  for (const author of [fix.author, retest.author]) {
    expect(() => replay(initial, fix, retest, { ...review, author })).toThrow(/^conflict$/)
  }
})

it("keeps multiple failures separate and preserves the original readings when all exceptions close", () => {
  const both = { ...initial, samples: [reading("S1", "18.99"), upper, reading("S3", "21.01")] }
  const other = { ...fix, id: "C2", sampleId: "S1" }
  const next = { ...retest, id: "T2", correctionId: "C2", samples: [lower] }
  expect(() => replay(both, fix, other, { ...next, correctionId: "C1" })).toThrow(/^sequence$/)
  const first = [both, fix, other, retest, review]
  expect(replay(...first)).toMatchObject({
    status: "open",
    samples: [{ status: "needs-retest" }, { status: "within-limits" }, { status: "closed" }],
  })
  expect(replay(...first, next).samples[0].status).toBe("needs-review")
  const result = replay(...first, next, { ...review, id: "R2", retestId: "T2", sampleId: "S1" })
  expect(result.status).toBe("closed")
  expect(result.samples[0]).toEqual({ ...lower, status: "closed", lastId: "R2" })
  expect(result.records[0].document).toEqual(both)
  expect(result.records).toHaveLength(7)
})

it("requires a fresh action against the latest retest after either a failure or a review return", () => {
  const failed = { ...retest, samples: [reading("S3", "18.9")] }
  const returned = { ...review, decision: "return", date: "2024-03-02" } as const
  const next = { ...fix, id: "C2", failureId: "T1", date: "2024-03-02" }
  expect(() => replay(initial, fix, failed, review)).toThrow(/^sequence$/)
  expect(() => replay(initial, fix, retest, returned, { ...next, date: "2024-03-01" })).toThrow(/^sequence$/)
  for (const history of [
    [initial, fix, failed],
    [initial, fix, retest, returned],
  ]) {
    expect(replay(...history).samples[2]).toMatchObject({ status: "needs-correction", lastId: "T1" })
    for (const failureId of ["I1", "R1"]) expect(() => replay(...history, { ...next, failureId })).toThrow(/^sequence$/)
    const done = replay(
      ...history,
      next,
      { ...retest, id: "T2", correctionId: "C2", date: next.date },
      { ...review, id: "R2", retestId: "T2", date: next.date },
    )
    expect(done.status).toBe("closed")
  }
})
