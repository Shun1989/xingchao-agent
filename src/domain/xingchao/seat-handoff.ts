import type { MissionNode } from "./types.ts"

export const legionCrew = "actuator-design-legion--actuator-legion"
export const requirementsCrew = "helm-order"
export const registrar = "ho-xulantu"
export const receiver = "actuator-design-legion--actuator-captain"

/** Deliberately opt in. Ordinary engineering questions remain ordinary Missions. */
export function isSeatHandoff(goal: string): boolean {
  return /^座椅(?:调节)?执行器需求交接[:：]?[ \t]*(?:\r?\n|$)/u.test(goal.trim())
}

export function seatHandoffNodes(): MissionNode[] {
  return [
    {
      id: "seat-register",
      crewId: requirementsCrew,
      agentId: registrar,
      dependsOn: [],
      title: "登记行程需求与版本",
      description: "核对项目、需求、来源、工况和未决项",
      expectedArtifact: "版本化需求登记表",
      status: "pending",
      concurrencySafe: false,
      risk: "low",
    },
    {
      id: "seat-receive",
      crewId: legionCrew,
      agentId: receiver,
      dependsOn: ["seat-register"],
      title: "复核并接收设计输入",
      description: "检查测量端、单位和公差，登记风险与待验证项",
      expectedArtifact: "设计输入、风险与交接回执",
      status: "pending",
      concurrencySafe: false,
      risk: "low",
    },
  ]
}

export const inputFields = [
  "项目",
  "需求ID",
  "版本",
  "输入版本",
  "行程",
  "公差",
  "单位",
  "测量端",
  "工况",
  "依据",
  "未决项",
] as const
type InputField = (typeof inputFields)[number]
export type SeatInput = Record<InputField, string>

export interface SeatHandoff {
  schema: 1
  identity: string | null
  input: SeatInput
  from: { crewId: string; agentId: string }
  to: { crewId: string; agentId: string }
  decision: "returned" | "review-required" | "accepted"
  issues: string[]
  previousRunId: string | null
  changedFields: string[]
  affected: string[]
  review: { reviewer: string; evidence: string; reviewedRunId: string } | null
  delivery: {
    version: string
    designInputId: string
    riskId: string
    risk: string
    verificationId: string
    criterion: string
    measured: null
    result: "not-run"
  } | null
}

export function readSeatInput(goal: string) {
  const fields = new Map<string, string>()
  const issues: string[] = []
  for (const line of goal.trim().split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue
    const match = /^([^:：]+)[:：](.*)$/u.exec(line)
    const key = match?.[1]?.trim() ?? ""
    const value = match?.[2]?.trim() ?? ""
    if (![...inputFields, "复核人", "复核依据", "复核结论"].includes(key) || fields.has(key) || value.length > 300) {
      issues.push("检查未知、重复或超长字段")
      continue
    }
    fields.set(
      key,
      /^(?:待定|待补充|未知|待确认|无|—|-|TBD|N\/A|null|unknown)$/iu.test(value) &&
        !(key === "未决项" && value === "无")
        ? ""
        : value,
    )
  }
  const input = Object.fromEntries(inputFields.map((key) => [key, fields.get(key) ?? ""])) as SeatInput
  for (const key of inputFields) if (!input[key]) issues.push(key)
  const identifier = /^[\p{Script=Han}A-Za-z0-9][\p{Script=Han}A-Za-z0-9._-]{0,62}$/u
  for (const key of ["项目", "需求ID", "输入版本"] as const) {
    if (input[key] && !identifier.test(input[key])) issues.push(key + "格式")
  }
  if (input.版本 && !/^[A-Z]$/.test(input.版本)) issues.push("版本须为 A 至 Z")
  const decimal = /^(?:0|[1-9]\d{0,5})(?:\.\d{1,4})?$/
  if (input.行程 && (!decimal.test(input.行程) || Number(input.行程) <= 0)) issues.push("行程须为正数")
  if (
    input.公差 &&
    (!decimal.test(input.公差) || Number(input.公差) <= 0 || (input.行程 && Number(input.公差) >= Number(input.行程)))
  )
    issues.push("公差须为小于行程的正数")
  if (input.单位 && input.单位 !== "mm") issues.push("单位须为 mm")
  if (input.测量端 && input.测量端 !== "直线输出端") issues.push("须指定直线输出端")
  if (input.未决项 && input.未决项 !== "无") issues.push("请先关闭未决项")
  const reviewer = fields.get("复核人") ?? ""
  const evidence = fields.get("复核依据") ?? ""
  const identity =
    identifier.test(input.项目) &&
    identifier.test(input.需求ID) &&
    /^[A-Z]$/.test(input.版本) &&
    !issues.includes("检查未知、重复或超长字段")
      ? [input.项目, input.需求ID].join("/").toUpperCase()
      : null
  return { input, identity, issues: [...new Set(issues)], reviewer, evidence, conclusion: fields.get("复核结论") ?? "" }
}
