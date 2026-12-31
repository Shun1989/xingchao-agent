import type { ActuatorProject } from "./actuator-desk.ts"
import type { ActuatorImpact } from "./actuator-impact.ts"

import { stages } from "./actuator-desk.ts"

export interface DisciplineCheck {
  owner: string
  title: string
  finding: string
  request: string
  state: "需补充" | "可核对" | "待处理" | "待复验"
}

/** Independent checks of saved engineering facts. A receipt cannot stand in for a physical check. */
export function checkProject(project: ActuatorProject, impacts: readonly ActuatorImpact[]): DisciplineCheck[] {
  const { source, handoff, planRun, openSamples } = project
  const plan = planRun?.dvp?.plan
  const { input, delivery } = handoff
  const evidence = planRun?.evidence
  const changed = impacts.filter((i) => i.identity === project.identity)
  const priorOpen = changed.reduce((count, i) => count + i.openCount, 0)
  const revisions = changed.filter((i) => i.changes.some((c) => c.field === "样件配置" || c.field === "输入版本"))
  const samples = evidence?.samples ?? []
  const initial = evidence?.records[0]?.document
  const failed = samples.filter((s) => s.status !== "within-limits").length
  const available = !!delivery && source.status === "completed" && !source.persistencePending
  const limits = plan?.limits
  return [
    {
      owner: "衡舟",
      title: "需求与变更",
      state: available ? "可核对" : "待处理",
      finding: available
        ? input.版本 +
          " 版 · " +
          input.依据 +
          " · " +
          (handoff.review ? "变更依据 " + handoff.review.evidence : "首次接收")
        : handoff.issues.join("、") || "当前军团任务尚未完成",
      request: available
        ? "核对设计输入 " + delivery.designInputId + " 与风险 " + delivery.riskId
        : "确认依据和未决项，待重评时须列出复核人及复核依据。",
    },
    {
      owner: "齿澜",
      title: "行程与传动",
      state: available ? "可核对" : "需补充",
      finding: limits
        ? "逐件允许 " + limits.minimumMm + " 至 " + limits.maximumMm + " mm，含两端。"
        : delivery?.criterion || "尚无可引用的行程判据。",
      request: "以直线输出端为准。另查负载、传动比、间隙与效率依据，不从电机转角推定实际行程。",
    },
    {
      owner: "构棱",
      title: "参数化模型",
      state: "需补充",
      finding: "设计输入版 " + (input.输入版本 || "未登记") + " · " + (plan?.input.样件配置 ?? "样件配置待定"),
      request: revisions.length
        ? "配置或输入版本有变化，重查参数映射、模型版次和重建记录。"
        : "附模型版次、参数表和原生重建记录。台账未验证 CAD。",
    },
    {
      owner: "合隼",
      title: "装配与测量接口",
      state: plan ? "可核对" : "需补充",
      finding: plan
        ? [input.工况, input.测量端, plan.input.方法依据, plan.input.测量设备].join(" · ")
        : "等待有效的样件、方法和设备信息。",
      request: "对照同一装夹基准、端点定义与校准有效期，另核全行程干涉及公差链。",
    },
    {
      owner: "图衡",
      title: "图纸与样件清单",
      state: "需补充",
      finding: plan
        ? "计划 " +
          plan.input.样件数量 +
          " 件 · 登记 " +
          samples.length +
          " 件 · " +
          (initial?.kind === "initial" ? initial.id : "暂无初测单")
        : "尚未确定验证批次。",
      request: "按样件编号核对零件版次、图纸、公差及 BOM 差异，列出替代件与偏离依据。",
    },
    {
      owner: "验汐",
      title: "验证与复盘",
      state: openSamples || priorOpen ? "待处理" : evidence && !evidence.demo ? "可核对" : "待复验",
      finding:
        (evidence
          ? (evidence.demo ? "演练" : "正式登记") + " · 初测超差 " + failed + " 件 · 现行未结 " + openSamples + " 件"
          : "当前计划未取得试验记录") +
        " · 历史未结 " +
        priorOpen +
        " 件次",
      request: priorOpen
        ? "逐项核对历史异常的适用性和新试验依据，不能沿用旧版结论。"
        : openSamples
          ? "按样件跟踪每轮整改、复验和独立复核。"
          : "核对报告原件、处置记录与授权签字。",
    },
  ]
}

function literal(value: string) {
  return value.replace(/[\\`*_{}[\]()<>|&~#!$\r\n:@.]/gu, (c) => "&#" + c.charCodeAt(0) + ";")
}

export function projectBrief(project: ActuatorProject, impacts: readonly ActuatorImpact[]) {
  const { source, handoff, planRun } = project
  const lines = [
    "# 智能执行器开发 · 项目交接单",
    "",
    "**台账快照**　仅供工程复核。未执行 CAD 或实物试验，无制造放行效力。",
    "",
    "项目与需求　" + literal(project.identity) + "　" + literal(handoff.input.版本) + " 版",
    "",
    "当前回执　" + literal(source.runId),
    "",
    "当前计划　" + literal(planRun?.dvp?.plan?.id ?? "暂无有效计划") + "　" + literal(planRun?.runId ?? ""),
    "",
    "下一步　" + stages[project.action],
    "",
    "## 六个岗位的核对事项",
    "",
  ]
  for (const check of checkProject(project, impacts)) {
    lines.push(
      "### " + check.owner + " · " + check.title + " · " + check.state,
      "",
      literal(check.finding),
      "",
      literal(check.request),
      "",
    )
  }
  lines.push("## 历史变更", "")
  const previous = impacts.filter((i) => i.identity === project.identity)
  if (!previous.length) lines.push("无已替代计划。", "")
  for (const item of previous) {
    lines.push(
      "- " +
        literal(item.planId) +
        " · " +
        (item.evidenceMode === "demo" ? "演练" : item.evidenceMode === "formal" ? "正式登记" : "无报告") +
        " · 历史未结 " +
        item.openCount +
        " 件 · " +
        literal(item.recommendation),
    )
  }
  const evidence = planRun?.evidence
  if (evidence) {
    lines.push(
      "",
      "## 当前样件 · " + (evidence.demo ? "演练数据" : "正式登记，须核原件"),
      "",
      "| 样件编号 | 最新行程 mm | 状态 | 关联单据 |",
      "| --- | --- | --- | --- |",
    )
    const labels = {
      "needs-correction": "待整改",
      "needs-retest": "待复验",
      "needs-review": "待独立复核",
      "within-limits": "初测在区间内",
      closed: "复核关闭",
    }
    for (const sample of evidence.samples)
      lines.push(
        "| " +
          [literal(sample.sampleId), sample.measuredMm, labels[sample.status], literal(sample.lastId)].join(" | ") +
          " |",
      )
  }
  return lines.join("\n") + "\n"
}
