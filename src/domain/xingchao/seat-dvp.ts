import type { SeatHandoff, SeatInput } from "./seat-handoff.ts"
import type { MissionNode } from "./types.ts"

import { isSeatHandoff, legionCrew, receiver, registrar, requirementsCrew } from "./seat-handoff.ts"

export const verificationCrew = "forge-vessel"
export const testEngineer = "fv-qinjiao"

export function isSeatDvp(goal: string): boolean {
  return /^座椅(?:调节)?执行器\s*DVP&R\s*验证计划[:：]?[ \t]*(?:\r?\n|$)/iu.test(goal.trim())
}

export function isManagedSeatGoal(goal: string): boolean {
  return isSeatHandoff(goal) || isSeatDvp(goal)
}

export function seatDvpNodes(): MissionNode[] {
  const common = { risk: "low", concurrencySafe: false, status: "pending" } as const
  return [
    {
      ...common,
      id: "dv-transfer",
      crewId: legionCrew,
      agentId: receiver,
      dependsOn: [],
      title: "移交军团 DV 项",
      description: "从已完成的交接回执核对需求版次、设计输入与风险",
      expectedArtifact: "DV 来源记录",
    },
    {
      ...common,
      id: "dv-plan",
      crewId: verificationCrew,
      agentId: testEngineer,
      dependsOn: ["dv-transfer"],
      title: "试验验证组接收并编制 DVP&R",
      description: "登记样件、测量方法、试验条件和判据，实测结果留空",
      expectedArtifact: "DVP-R-Plan.md",
    },
    {
      ...common,
      id: "dv-trace",
      crewId: requirementsCrew,
      agentId: registrar,
      dependsOn: ["dv-plan"],
      title: "复核计划与需求的对应关系",
      description: "核对需求版本、测量端和依据，列出试验前待确认项",
      expectedArtifact: "需求追溯清单",
    },
  ]
}

const fields = [
  "DV项",
  "计划版本",
  "样件配置",
  "样件数量",
  "方法依据",
  "测量设备",
  "试验负责人",
  "复核人",
  "计划日期",
] as const
type PlanInput = Record<(typeof fields)[number], string>

export function readDvpInput(goal: string) {
  const entries = new Map<string, string>()
  const issues: string[] = []
  for (const line of goal.trim().split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue
    const match = /^([^:：]+)[:：](.*)$/u.exec(line)
    const key = match?.[1]?.trim() ?? ""
    const value = match?.[2]?.trim() ?? ""
    if (!fields.some((field) => field === key) || entries.has(key) || value.length > 200) {
      issues.push("请删除重复、未知或超长字段，计划中不得填报实测结果")
      continue
    }
    entries.set(key, /^(?:待定|待补充|未知|待确认|无|—|-|TBD|N\/A|null|unknown)$/iu.test(value) ? "" : value)
  }
  const input = Object.fromEntries(fields.map((key) => [key, entries.get(key) ?? ""])) as PlanInput
  for (const key of fields) if (!input[key]) issues.push(key)
  const match = /^([^/@\s]+\/[^/@\s]+)@([A-Z])\/DV-01$/u.exec(input.DV项)
  if (input.DV项 && !match) issues.push("DV项须使用完整的项目/需求ID@版本/DV-01")
  for (const key of ["计划版本", "样件数量"] as const) {
    if (input[key] && !/^[1-9]\d{0,3}$/.test(input[key])) issues.push(key + "须为 1 至 9999 的整数")
  }
  const date = input.计划日期
  if (
    date &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date)
  )
    issues.push("计划日期须为有效的 YYYY-MM-DD")
  return { input, issues: [...new Set(issues)], identity: match?.[1]?.toUpperCase(), revision: match?.[2] }
}

export interface DvpPlan {
  id: string
  identity: string
  sourceRunId: string
  sourceMissionId: string
  knowledgeBinding: string
  requirement: SeatInput
  review: SeatHandoff["review"]
  designInputId: string
  riskId: string
  risk: string
  criterion: string
  limits: { minimumMm: string; maximumMm: string }
  input: PlanInput
  from: string
  to: string
  method: string
  preconditions: string[]
  report: {
    status: "not-run"
    actualDate: null
    measured: null
    reportReference: null
    verdict: null
    approval: null
  }
}

export type DvpReceipt =
  | { schema: 1; decision: "returned"; issues: string[]; plan: null }
  | { schema: 1; decision: "planned"; issues: []; plan: DvpPlan }
