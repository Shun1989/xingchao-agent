import type { DvpPlan, DvpReceipt } from "./seat-dvp.ts"
import type { SampleTrace, TestEvidenceRecord, TestEvidenceSummary } from "./seat-evidence.ts"
import type { SeatHandoff } from "./seat-handoff.ts"

import { inputFields } from "./seat-handoff.ts"

export interface ActuatorChange {
  field: string
  before: string
  after: string
  scope: "source" | "requirement" | "plan"
}

type MissionRunStatus = "admitted" | "running" | "blocked" | "completed" | "failed" | "cancelled"
export interface ActuatorMissionRun {
  evidence?: TestEvidenceSummary
  dvp?: DvpReceipt
  dvpStale?: string
  handoff?: SeatHandoff
  persistencePending?: boolean
  attempt: number
  createdAt: number
  events: { sequence: number; at: number; status: MissionRunStatus; type: string }[]
  goal: string
  missionId: string
  runId: string
  status: MissionRunStatus
  updatedAt: number
}

export interface ImpactSample extends SampleTrace {
  initialMm: string
  recordIds: string[]
  readings: { id: string; measuredMm: string }[]
  open: boolean
  recommendation: string
}

/** One superseded plan version, including the exact evidence-owning attempt if it exists. */
export interface ActuatorImpact {
  identity: string
  runId: string
  planId: string
  plan: DvpPlan
  status: MissionRunStatus
  attemptRunIds: string[]
  currentSourceRunId: string | null
  currentSource: SeatHandoff | null
  currentSourceStatus: MissionRunStatus | null
  currentPlanRunId: string | null
  currentPlan: DvpPlan | null
  currentPlanStatus: MissionRunStatus | null
  currentEvidenceMode: "demo" | "formal" | "none"
  stage:
    | "source-missing"
    | "source-returned"
    | "source-review"
    | "source-pending"
    | "plan-missing"
    | "plan-pending"
    | "reassess"
  reason: string
  recommendation: string
  changes: ActuatorChange[]
  evidenceMode: "demo" | "formal" | "none"
  samples: ImpactSample[]
  openCount: number
  records: TestEvidenceRecord[]
}

type PlanRun = ActuatorMissionRun & { dvp: { decision: "planned"; plan: DvpPlan } }
type SourceRun = ActuatorMissionRun & { handoff: SeatHandoff }
type Stage = ActuatorImpact["stage"]

function isPlan(run: ActuatorMissionRun): run is PlanRun {
  return run.dvp?.decision === "planned" && !!run.dvp.plan
}

function isSource(run: ActuatorMissionRun): run is SourceRun {
  return !!run.handoff?.identity
}

function finished(run: ActuatorMissionRun) {
  return run.status === "completed" && !run.persistencePending
}

// A second dispatch of the same immutable revision does not displace the run that owns its records.
function representative(attempts: PlanRun[]) {
  return attempts.findLast((run) => finished(run) && run.evidence) ?? attempts.findLast(finished) ?? attempts.at(-1)!
}

function mode(run?: PlanRun): ActuatorImpact["evidenceMode"] {
  return !run?.evidence || !finished(run) ? "none" : run.evidence.demo ? "demo" : "formal"
}

function readiness(source?: SourceRun, current?: PlanRun): Stage {
  if (!source) return "source-missing"
  if (source.handoff.decision === "returned") return "source-returned"
  if (source.handoff.decision === "review-required") return "source-review"
  if (!source.handoff.delivery || !finished(source)) return "source-pending"
  if (!current) return "plan-missing"
  if (!finished(current)) return "plan-pending"
  return "reassess"
}

const advice: Record<Stage, string> = {
  "source-missing": "未找到现行军团回执。请刷新完整台账并核实来源。",
  "source-returned": "当前需求已退回。先补齐缺项，复核设计输入与风险。",
  "source-review": "先完成需求变更重评，确认设计输入、风险与验证项。",
  "source-pending": "军团交接尚未完成。先核对执行结果与保存状态。",
  "plan-missing": "请按当前军团回执编制 DVP&R，核定抽样、方法及逐件判据。",
  "plan-pending": "新版计划尚未完成。先核对计划任务的执行与保存状态。",
  reassess: "按现行计划复核样件、工况和测量方法，确认再验证范围并独立取证。",
}

function differences(plan: DvpPlan, source?: SourceRun, next?: DvpPlan) {
  const changes: ActuatorChange[] = []
  function compare(scope: ActuatorChange["scope"], field: string, before: string, after: string) {
    if (before !== after) changes.push({ field, before, after, scope })
  }
  if (source) {
    compare("source", "军团回执", plan.sourceRunId, source.runId)
    for (const key of inputFields) compare("requirement", key, plan.requirement[key], source.handoff.input[key])
    const delivery = source.handoff.delivery
    if (delivery && finished(source)) {
      compare("source", "设计输入", plan.designInputId, delivery.designInputId)
      compare("source", "风险编号", plan.riskId, delivery.riskId)
      compare("source", "风险", plan.risk, delivery.risk)
      compare("source", "DV项", plan.input.DV项, delivery.verificationId)
      compare("source", "判据", plan.criterion, delivery.criterion)
    }
  }
  if (next) {
    for (const key of Object.keys(plan.input) as (keyof DvpPlan["input"])[]) {
      if (key !== "DV项") compare("plan", key, plan.input[key], next.input[key])
    }
    compare("plan", "行程下限（mm）", plan.limits.minimumMm, next.limits.minimumMm)
    compare("plan", "行程上限（mm）", plan.limits.maximumMm, next.limits.maximumMm)
    compare("plan", "知识绑定", plan.knowledgeBinding, next.knowledgeBinding)
  }
  return changes
}

const sampleAdvice: Record<SampleTrace["status"], string> = {
  "within-limits": "初测仅对旧版有效，复核本件是否纳入新抽样。",
  "needs-correction": "保留原异常，复核原因和整改责任，再定复验范围。",
  "needs-retest": "核对旧版整改措施及适用性，落实复验安排。",
  "needs-review": "复验尚未独立复核，先审查原记录和遗留风险。",
  closed: "复核原关闭依据及整改措施在新版的适用性。",
}

// Index each document once. A large initial sample set must not multiply the cost of a long retest history.
function traceSamples(evidence?: TestEvidenceSummary): ImpactSample[] {
  if (!evidence) return []
  const samples = new Map<string, ImpactSample>()
  for (const trace of evidence.samples) {
    samples.set(trace.sampleId, {
      ...trace,
      initialMm: "",
      recordIds: [],
      readings: [],
      open: trace.status.startsWith("needs-"),
      recommendation: evidence.demo ? "仅供演练，正式试验须在独立计划下重新取证。" : sampleAdvice[trace.status],
    })
  }
  for (const { document: doc } of evidence.records) {
    if ("samples" in doc) {
      for (const { sampleId, measuredMm } of doc.samples) {
        const sample = samples.get(sampleId)!
        if (doc.kind === "initial") sample.initialMm = measuredMm
        sample.recordIds.push(doc.id)
        sample.readings.push({ id: doc.id, measuredMm })
      }
    } else samples.get(doc.sampleId)!.recordIds.push(doc.id)
  }
  return [...samples.values()]
}

/** Read only the full host-validated ledger. A returned higher requirement also retires the old plan. */
export function buildActuatorImpacts(runs: readonly ActuatorMissionRun[]): ActuatorImpact[] {
  const sources = new Map<string, SourceRun>()
  const revisions = new Map<string, PlanRun[]>()
  const latestBySource = new Map<string, string>()
  // list() is ordered by wall clock and may contain simultaneous actions or a clock reset.
  const ordered = runs
    .filter((run) => isSource(run) || isPlan(run))
    .sort(
      (a, b) =>
        (a.events[0]?.sequence ?? 0) - (b.events[0]?.sequence ?? 0) ||
        a.createdAt - b.createdAt ||
        a.attempt - b.attempt,
    )
  for (const run of ordered) {
    if (isSource(run)) sources.set(run.handoff.identity!, run)
    if (!isPlan(run)) continue
    const plan = run.dvp.plan
    const attempts = revisions.get(plan.id) ?? []
    attempts.push(run)
    revisions.set(plan.id, attempts)
    latestBySource.set(plan.sourceRunId, plan.id)
  }
  const impacts: ActuatorImpact[] = []
  for (const attempts of [...revisions.values()].reverse()) {
    const run = representative(attempts)
    const plan = run.dvp.plan
    const source = sources.get(plan.identity)
    const latest = latestBySource.get(plan.sourceRunId)
    const sourceChanged = source && source.runId !== plan.sourceRunId
    if (!run.dvpStale && !sourceChanged && latest === plan.id) continue
    const nextId = source && latestBySource.get(source.runId)
    const candidate = nextId && nextId !== plan.id ? representative(revisions.get(nextId)!) : undefined
    const current =
      source &&
      finished(source) &&
      !candidate?.dvpStale &&
      candidate?.dvp.plan.identity === plan.identity &&
      candidate.dvp.plan.input.DV项 === source.handoff.delivery?.verificationId
        ? candidate
        : undefined
    const stage = readiness(source, current)
    const next = current?.dvp.plan
    const evidence = finished(run) ? run.evidence : undefined
    const samples = traceSamples(evidence)
    const currentEvidenceMode = mode(current)
    const recommendation =
      stage !== "reassess" || currentEvidenceMode === "none"
        ? advice[stage]
        : currentEvidenceMode === "demo"
          ? "现行计划仅有演练数据。正式报告请使用独立的计划版本。"
          : "比对现行计划已登记的正式记录，逐项确认覆盖范围和遗留异常。"
    impacts.push({
      identity: plan.identity,
      runId: run.runId,
      planId: plan.id,
      plan,
      status: run.status,
      attemptRunIds: attempts.map((attempt) => attempt.runId),
      currentSourceRunId: source?.runId ?? null,
      currentSource: source?.handoff ?? null,
      currentSourceStatus: source?.status ?? null,
      currentPlanRunId: current?.runId ?? null,
      currentPlan: next ?? null,
      currentPlanStatus: current?.status ?? null,
      currentEvidenceMode,
      stage,
      reason: run.dvpStale ?? (sourceChanged ? "军团来源已更新" : "计划版本已更新"),
      recommendation,
      changes: differences(plan, source, next),
      evidenceMode: mode(run),
      samples,
      openCount: samples.filter((sample) => sample.open).length,
      records: evidence?.records ?? [],
    })
  }
  return impacts
}

// Escape every untrusted cell, including table separators, autolinks, bidi marks and line separators.
function literal(value: string) {
  return value
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ")
    .replace(/[\\`*_[\]{}()<>|&~#!$]|:(?=\/\/)|\.(?=[a-zA-Z])|@(?=[^\s/]*\.)/gu, (c) => "&#" + c.charCodeAt(0) + ";")
}

function table(header: string[], rows: string[][]) {
  return [header, header.map(() => "---"), ...rows]
    .map((row) => "| " + row.map((cell) => literal(cell || "未填写")).join(" | ") + " |")
    .join("\n")
}

const modes = { none: "无报告", demo: "演练记录", formal: "正式记录（导入声明）" }
const states: Record<MissionRunStatus, string> = {
  admitted: "已登记",
  running: "执行中",
  completed: "任务已完成",
  blocked: "受阻",
  failed: "失败",
  cancelled: "已取消",
}
const sampleStates: Record<SampleTrace["status"], string> = {
  "within-limits": "初测在区间内",
  "needs-correction": "待整改",
  "needs-retest": "待复验",
  "needs-review": "待复核",
  closed: "已复核关闭",
}
const steps = { initial: "初测", correction: "整改", retest: "复验", review: "复核" }

/** Fixed snapshot of the selected historical version. No elapsed-time, filesystem or model dependencies. */
export function actuatorImpactMarkdown(impact: ActuatorImpact): string {
  const { plan, currentSource: source, currentPlan: next } = impact
  const delivery = source?.delivery
  const lines = [
    "# 座椅执行器 · 变更影响与再验证清单",
    "**历史快照 · 使用前请核对最新台账。** 旧读数、关闭记录和结论均不自动转入现行版本。本清单不授予试验批准或制造放行。",
    literal(impact.reason) + "。" + literal(impact.recommendation),
    "## 版本追溯",
    table(
      ["项目", "原计划", "现行登记"],
      [
        ["项目 / 需求", plan.identity, source?.identity ?? "来源缺失"],
        ["需求版本", plan.requirement.版本, source?.input.版本 ?? "未登记"],
        ["需求依据", plan.requirement.依据, source?.input.依据 ?? "未登记"],
        ["军团回执", plan.sourceRunId, impact.currentSourceRunId ?? "未登记"],
        ["军团任务", plan.sourceMissionId, next?.sourceMissionId ?? "未绑定新计划"],
        [
          "变更复核",
          plan.review
            ? [plan.review.reviewedRunId, plan.review.reviewer, plan.review.evidence].join(" · ")
            : "无复核记录",
          source?.review
            ? [source.review.reviewedRunId, source.review.reviewer, source.review.evidence].join(" · ")
            : "无复核记录",
        ],
        ["设计输入", plan.designInputId, delivery?.designInputId ?? "待确认"],
        ["风险", plan.riskId + " · " + plan.risk, delivery ? delivery.riskId + " · " + delivery.risk : "待确认"],
        ["验证项", plan.input.DV项, delivery?.verificationId ?? "待确认"],
        ["判据", plan.criterion, delivery?.criterion ?? "待确认"],
        ["计划编号", plan.id, next?.id ?? "尚无可用计划"],
        ["计划任务", impact.runId, impact.currentPlanRunId ?? "未登记"],
        ["计划任务状态", states[impact.status], impact.currentPlanStatus ? states[impact.currentPlanStatus] : "未登记"],
        [
          "样件及数量",
          plan.input.样件配置 + " · " + plan.input.样件数量,
          next ? next.input.样件配置 + " · " + next.input.样件数量 : "待确认",
        ],
        [
          "方法及设备",
          plan.input.方法依据 + " · " + plan.input.测量设备,
          next ? next.input.方法依据 + " · " + next.input.测量设备 : "待确认",
        ],
        ["报告类型", modes[impact.evidenceMode], modes[impact.currentEvidenceMode]],
      ],
    ),
    "旧版同计划任务（按登记顺序）　" + literal(impact.attemptRunIds.join("、")),
  ]
  if (impact.currentSourceStatus) lines.push("当前军团任务　" + states[impact.currentSourceStatus])
  if (source?.issues.length) lines.push("需处理　" + literal(source.issues.join("、")))
  lines.push(
    "## 逐项差异",
    impact.changes.length
      ? table(
          ["字段", "原值", "现行登记值"],
          impact.changes.map((change) => [change.field, change.before, change.after]),
        )
      : "没有可比较的字段差异。请核对来源和当前计划是否齐全。",
    "## 旧版样件与待办",
  )
  if (!impact.samples.length) lines.push("旧计划没有已登记的样件读数，不能推定已执行试验。")
  else {
    lines.push(
      modes[impact.evidenceMode] + "，共 " + impact.samples.length + " 件，未关闭 " + impact.openCount + " 件。",
      table(
        ["样件", "历次行程（mm）", "旧状态", "记录顺序", "重评建议"],
        impact.samples.map((sample) => [
          sample.sampleId,
          sample.readings.map((reading) => reading.id + " · " + reading.measuredMm).join(" → "),
          sampleStates[sample.status],
          sample.recordIds.join(" → "),
          sample.recommendation,
        ]),
      ),
      "## 旧版原始记录索引",
      table(
        ["序号", "类型", "记录编号", "日期", "出具人", "原始依据", "JSON SHA-256", "PDF SHA-256"],
        impact.records.map(({ sequence, document: doc, sha256 }) => [
          String(sequence),
          doc.kind === "review" ? (doc.decision === "accept" ? "复核接受" : "复核退回") : steps[doc.kind],
          doc.id,
          doc.date,
          doc.author,
          doc.reference,
          sha256,
          doc.pdfSha256 ?? "未附",
        ]),
      ),
    )
  }
  lines.push(
    "## 待人工确认",
    "- [ ] 复核变更及遗留异常的责任人和处置依据。\n- [ ] 明确再验证项目、样件配置、数量及方法。\n- [ ] 在现行有效计划下核对独立证据，记录复核人及依据。",
  )
  return lines.join("\n\n") + "\n"
}
