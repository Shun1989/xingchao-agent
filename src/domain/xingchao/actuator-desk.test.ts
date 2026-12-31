import type { MissionRunSummary } from "../../../electron/xingchao/mission-common.ts"
import type { SeatHandoff } from "./seat-handoff.ts"

import { expect, it } from "vitest"
import { actuatorProjects, matchesMission, nextDraft, stages } from "./actuator-desk.ts"
import { readSeatInput } from "./seat-handoff.ts"

const goal = [
  "座椅调节执行器需求交接",
  "项目：DEMO",
  "需求ID：SEAT-97",
  "版本：B",
  "输入版本：I2",
  "行程：22",
  "公差：1",
  "单位：mm",
  "测量端：直线输出端",
  "工况：常温空载",
  "依据：SPEC-B",
  "未决项：无",
].join("\n")
const input = readSeatInput(goal).input
const handoff: SeatHandoff = {
  schema: 1,
  identity: "DEMO/SEAT-97",
  input,
  from: { crewId: "helm-order", agentId: "ho-xulantu" },
  to: { crewId: "actuator-design-legion--actuator-legion", agentId: "actuator-captain" },
  decision: "accepted",
  issues: [],
  previousRunId: null,
  changedFields: [],
  affected: [],
  review: null,
  delivery: {
    version: "B",
    designInputId: "DEMO/SEAT-97@B/I-01",
    riskId: "DEMO/SEAT-97@B/R-01",
    risk: "间隙",
    verificationId: "DEMO/SEAT-97@B/DV-01",
    criterion: "22 ± 1 mm",
    measured: null,
    result: "not-run",
  },
}
const run = (sequence: number, extra: Partial<MissionRunSummary> = {}): MissionRunSummary => ({
  runId: "r" + sequence,
  missionId: "m" + sequence,
  status: "completed",
  attempt: 1,
  createdAt: sequence,
  updatedAt: sequence,
  fleetRevision: "f",
  goal,
  events: [{ sequence, at: sequence, status: "completed", type: "mission-completed" }],
  ...extra,
})

it("projects a completed requirement without evidence to a plan action and creates a bounded plan draft", () => {
  const [project] = actuatorProjects([run(1, { handoff })])
  expect(project.action).toBe("plan")
  expect(stages[project.action]).toBe("编制计划")
  expect(nextDraft(project, "next")).toContain("座椅调节执行器 DVP&R 验证计划")
  expect(nextDraft(project, "next")).toContain("计划版本：1")
})

it("searches across the project, sample and evidence identifiers without changing the ledger", () => {
  const sample = { sampleId: "S2-003", measuredMm: "20.60", status: "needs-correction" as const, lastId: "TR-1" }
  const plan = {
    schema: 1 as const,
    decision: "planned" as const,
    issues: [] as [],
    plan: {
      id: "DEMO/SEAT-97@B/DV-01/P1",
      identity: "DEMO/SEAT-97",
      sourceRunId: "r1",
      sourceMissionId: "m1",
      knowledgeBinding: "k",
      requirement: input,
      review: null,
      designInputId: "I",
      riskId: "R",
      risk: "r",
      criterion: "22 ± 1 mm",
      limits: { minimumMm: "21", maximumMm: "23" },
      input: {
        DV项: "DEMO/SEAT-97@B/DV-01",
        计划版本: "1",
        样件配置: "S2",
        样件数量: "1",
        方法依据: "M",
        测量设备: "E",
        试验负责人: "T",
        复核人: "V",
        计划日期: "2026-12-01",
      },
      from: "a",
      to: "b",
      method: "m",
      preconditions: [],
      report: {
        status: "not-run" as const,
        actualDate: null,
        measured: null,
        reportReference: null,
        verdict: null,
        approval: null,
      },
    },
  }
  const item = run(2, { dvp: plan, evidence: { demo: true, status: "open", samples: [sample], records: [] } })
  const [project] = actuatorProjects([item, run(1, { handoff })])
  expect(project.action).toBe("correct")
  expect(matchesMission(item, "S2-003")).toBe(true)
  expect(matchesMission(item, "TR-1")).toBe(true)
  expect(matchesMission(item, "不存在")).toBe(false)
})
