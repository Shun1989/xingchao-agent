import type { MissionRunSummary } from "../../../electron/xingchao/mission-common.ts"
import type { SeatHandoff } from "./seat-handoff.ts"

import { readDvpInput } from "./seat-dvp.ts"
import { inputFields } from "./seat-handoff.ts"

export interface ProjectReminder {
  text: string
  pinned: boolean
  revision: number
}

export type DeskAction =
  | "repair"
  | "review"
  | "correct"
  | "retest"
  | "verify"
  | "watch"
  | "retry"
  | "plan"
  | "measure"
  | "archive"

export const stages: Record<DeskAction, string> = {
  repair: "补齐输入",
  review: "重评变更",
  correct: "整改超差",
  retest: "安排复验",
  verify: "独立复核",
  watch: "执行中",
  retry: "核对中断",
  plan: "编制计划",
  measure: "导入初测",
  archive: "查阅记录",
}
export interface ActuatorProject {
  identity: string
  source: MissionRunSummary
  handoff: SeatHandoff
  runs: MissionRunSummary[]
  planRun?: MissionRunSummary
  focus: MissionRunSummary
  action: DeskAction
  openSamples: number
  latest: number
}

const order = (run: MissionRunSummary) => run.events[0]?.sequence ?? 0
const priority: DeskAction[] = [
  "correct",
  "review",
  "repair",
  "verify",
  "retest",
  "retry",
  "plan",
  "measure",
  "watch",
  "archive",
]
export function projectIdentity(run: MissionRunSummary) {
  return run.handoff?.identity ?? run.dvp?.plan?.identity ?? (run.dvp ? readDvpInput(run.goal).identity : undefined)
}

/** Read the latest durable admissions, independent of wall-clock skew and UI sorting. */
export function actuatorProjects(items: readonly MissionRunSummary[]): ActuatorProject[] {
  const groups = new Map<string, MissionRunSummary[]>()
  for (const run of items) {
    const identity = projectIdentity(run)
    if (!identity) continue
    const group = groups.get(identity) ?? []
    group.push(run)
    groups.set(identity, group)
  }
  const result: ActuatorProject[] = []
  for (const [identity, runs] of groups) {
    runs.sort((a, b) => order(b) - order(a))
    const source = runs.find((r) => r.handoff)
    if (!source?.handoff) continue
    const handoff = source.handoff
    const current = runs.filter((r) => r.dvp?.plan?.sourceRunId === source.runId && !r.dvpStale)
    const latestPlan = current[0]?.dvp?.plan?.id
    const planRun =
      current.find((r) => r.evidence && r.dvp?.plan?.id === latestPlan) ??
      current.find((r) => r.status === "completed" && r.dvp?.plan?.id === latestPlan) ??
      current[0]
    const focus = planRun ?? source
    const pending = planRun?.evidence?.samples.filter((s) => s.status.startsWith("needs-")) ?? []
    let action: DeskAction
    if (focus.persistencePending) action = "retry"
    else if (handoff.decision === "returned") action = "repair"
    else if (handoff.decision === "review-required") action = "review"
    else if (focus.status === "admitted" || focus.status === "running") action = "watch"
    else if (focus.status !== "completed") action = "retry"
    else if (!planRun) action = "plan"
    else if (!planRun.evidence) action = "measure"
    else if (pending.some((s) => s.status === "needs-correction")) action = "correct"
    else if (pending.some((s) => s.status === "needs-review")) action = "verify"
    else if (pending.length) action = "retest"
    else action = "archive"
    result.push({
      identity,
      source,
      handoff,
      runs,
      planRun,
      focus,
      action,
      openSamples: pending.length,
      latest: Math.max(...runs.map((r) => Math.max(r.updatedAt, r.evidence?.records.at(-1)?.importedAt ?? 0))),
    })
  }
  return result.sort(
    (a, b) =>
      Number(!!b.source.reminder?.pinned) - Number(!!a.source.reminder?.pinned) ||
      priority.indexOf(a.action) - priority.indexOf(b.action) ||
      b.latest - a.latest ||
      a.identity.localeCompare(b.identity),
  )
}

export function nextDraft(project: ActuatorProject, kind: "next" | "revise" | "replan"): string | null {
  const { handoff, source, action, planRun } = project
  const input = handoff.input
  if (kind === "revise" || (kind === "next" && action === "review")) {
    const revise = kind === "revise"
    if (revise && (handoff.decision !== "accepted" || source.status !== "completed" || input.版本 === "Z")) return null
    const version = revise ? String.fromCharCode(input.版本.charCodeAt(0) + 1) : input.版本
    const lines = inputFields.map((field) => {
      const value =
        field === "版本" ? version : revise && ["输入版本", "依据", "未决项"].includes(field) ? "" : input[field]
      return field + "：" + value
    })
    return ["座椅调节执行器需求交接", ...lines, ...(revise ? [] : ["复核人：", "复核依据：", "复核结论："])].join("\n")
  }
  if (kind === "next" && action === "repair") return source.goal
  if (!handoff.delivery || source.status !== "completed") return null
  const plan = planRun?.dvp?.plan
  if (kind === "next" ? action !== "plan" : !plan || Number(plan.input.计划版本) >= 9999) return null
  const lastVersion = Math.max(
    0,
    ...project.runs.map((item) =>
      item.dvp?.plan?.input.DV项 === handoff.delivery!.verificationId ? Number(item.dvp.plan.input.计划版本) : 0,
    ),
  )
  if (lastVersion >= 9999) return null
  return [
    "座椅调节执行器 DVP&R 验证计划",
    "DV项：" + handoff.delivery.verificationId,
    "计划版本：" + (lastVersion + 1),
    ...(["样件配置", "样件数量", "方法依据", "测量设备", "试验负责人", "复核人", "计划日期"] as const).map(
      (key) => key + "：" + (key === "计划日期" ? "" : (plan?.input[key] ?? "")),
    ),
  ].join("\n")
}

export function matchesMission(run: MissionRunSummary, search: string) {
  const needle = search.trim().normalize("NFKC").toUpperCase()
  if (!needle) return true
  const values = [
    run.goal,
    run.runId,
    run.missionId,
    run.dvp?.plan?.id,
    run.handoff?.delivery?.verificationId,
    run.reminder?.text,
  ]
  const includes = (value: string | undefined) => value?.normalize("NFKC").toUpperCase().includes(needle)
  return (
    values.some(includes) ||
    !!run.evidence?.samples.some((s) => includes(s.sampleId) || includes(s.lastId)) ||
    !!run.evidence?.records.some((r) => includes(r.document.id) || includes(r.document.reference))
  )
}
