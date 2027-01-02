import type { ActuatorProject } from "./actuator-desk.ts"
import type { ActuatorRole } from "./actuator-routing.ts"
import type { EngineeringReceipt } from "./engineering.ts"

export const specialists = ["input", "transmission", "modeling", "assembly", "drawing", "acceptance"] as const
export type Specialist = ActuatorRole
export const jobNames: Record<Specialist, string> = {
  input: "总设计与需求",
  transmission: "传动选型",
  modeling: "参数化建模",
  assembly: "装配接口",
  drawing: "图纸与 BOM",
  acceptance: "验证与复盘",
}
export const people: Record<Specialist | "chief", string> = {
  input: "衡舟",
  transmission: "齿澜",
  modeling: "构棱",
  assembly: "合隼",
  drawing: "图衡",
  acceptance: "验汐",
  chief: "澜汐",
}
export const reviewerOf: Record<Specialist, Specialist> = {
  input: "acceptance",
  transmission: "input",
  modeling: "drawing",
  assembly: "modeling",
  drawing: "assembly",
  acceptance: "transmission",
}
export const maxTeamCalls = 39
export const maxTeamVersions = 3
export const maxTeamParallel = 4

export type TeamOutput =
  | { kind: "work"; deliverable: string; evidence: string[]; unresolved: string[] }
  | { kind: "review"; decision: "approve" | "return"; comment: string }
  | { kind: "chief"; decision: "accept" | "return"; comment: string; returns: { role: Specialist; reason: string }[] }

export interface TeamTask {
  inputDigest?: string
  resultDigest?: string
  id: string
  role: Specialist | "chief"
  owner: Specialist | "chief"
  kind: "work" | "review" | "chief"
  version: number
  startedAt: number
  endedAt?: number
  output?: TeamOutput
  error?: "interrupted" | "cancelled" | "model" | "invalid" | "timeout" | "stale" | "budget"
}

export interface TeamRun {
  engineering?: EngineeringReceipt
  id: string
  goal: string
  sourceRunId?: string
  sourceDigest?: string
  stale?: boolean
  sourceLabel?: string
  fleetRevision: string
  knowledgeDigest: string
  model: string
  modelBinding: string
  createdAt: number
  updatedAt: number
  status: "running" | "paused" | "accepted" | "blocked"
  reason?: "cancelled" | "interrupted" | "invalid" | "model" | "timeout" | "limit" | "stale" | "budget"
  tasks: TeamTask[]
}
export type TeamResult =
  | "done"
  | "unavailable"
  | "busy"
  | "stale"
  | "invalid"
  | "cancelled"
  | "model"
  | "limit"
  | "storage"
export interface TeamRequest {
  goal: string
  sourceRunId?: string
}

export function currentTask(run: TeamRun, role: Specialist | "chief", kind: TeamTask["kind"]) {
  return run.tasks.findLast((t) => t.owner === role && t.kind === kind)
}

/** Explicitly selected engineering fields only. Never forward notes, raw reports or operator names. */
export function projectTeamGoal(project: ActuatorProject): string {
  const { handoff, planRun } = project
  const plan = planRun?.dvp?.plan
  const samples = planRun?.evidence
  return [
    "请六岗共同评审以下执行器设计输入，交付各岗位的依据、风险和后续验证安排。仅验收评审文件的完整性。",
    "项目与需求　" + project.identity + " · " + handoff.input.版本 + " 版 · 输入 " + handoff.input.输入版本,
    "设计输入　" + handoff.delivery?.designInputId + " · " + handoff.delivery?.criterion,
    "设计风险　" + handoff.delivery?.riskId + " · " + handoff.delivery?.risk,
    "验证项　" + handoff.delivery?.verificationId,
    plan
      ? "计划　" + plan.id + " · " + plan.input.样件配置 + " · " + plan.input.样件数量 + " 件"
      : "尚未编制现行计划。",
    plan ? "方法与设备　" + plan.input.方法依据 + " · " + plan.input.测量设备 : "",
    samples
      ? (samples.demo ? "演练记录" : "已导入记录") +
        " · 当前未结 " +
        project.openSamples +
        " 件。仅提供计数，不得推断读数或放行。"
      : "没有现行试验报告。请列出需补充的证据。",
  ]
    .filter(Boolean)
    .join("\n")
}
