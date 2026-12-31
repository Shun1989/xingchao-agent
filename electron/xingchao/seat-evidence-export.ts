import type { DvpPlan } from "../../src/domain/xingchao/seat-dvp.ts"
import type { SampleTrace, TestEvidenceSummary } from "../../src/domain/xingchao/seat-evidence.ts"

import { compareReading } from "./seat-evidence.ts"

const traceLabels: Record<SampleTrace["status"], string> = {
  "within-limits": "初测在区间内",
  "needs-correction": "待整改",
  "needs-retest": "待复验",
  "needs-review": "复验在区间内，待独立复核",
  closed: "异常已复核关闭",
}
const documentLabels = { initial: "初测", correction: "整改", retest: "复验", review: "独立复核" }
const summaryLabels = { open: "仍有未闭环样件", "within-limits": "所有样件初测在区间内", closed: "异常均已复核关闭" }

// Keep every supplied value inside a plain text cell, even with GFM autolinks enabled.
function cell(text: string): string {
  return text.replace(
    /[\\`*_{}[\]()<>|&~#!$\r\n]|:(?=\/\/)|\.(?=[a-zA-Z])|@(?=[^\s/]*\.)/gu,
    (c) => "&#" + c.charCodeAt(0) + ";",
  )
}

function table(header: string[], rows: string[][]): string {
  return [header, header.map(() => "---"), ...rows].map((row) => "| " + row.map(cell).join(" | ") + " |").join("\n")
}

export function evidenceMarkdown(
  plan: DvpPlan,
  runId: string,
  evidence: TestEvidenceSummary,
  staleReason?: string,
): string {
  const { input, requirement, limits } = plan
  const result = (value: string) => {
    const comparison = compareReading(value, limits)
    if (comparison < 0) return "低于下限"
    if (comparison > 0) return "高于上限"
    return "区间内"
  }
  const sections = [
    "# 座椅调节执行器 · DVP&R 试验追溯记录",
    evidence.demo
      ? "**演练数据 · 虚构样件和读数，不得作为实测证据。**"
      : "**正式记录 · 依据导入文件生成，需核对原始报告。**",
    staleReason
      ? "**历史快照 · 计划已过期，须重评。**　" + cell(staleReason)
      : "导出时计划和军团来源回执均为台账中的当前版本。使用前请在航海图核对最新版本。",
    "**" +
      summaryLabels[evidence.status] +
      "**　共 " +
      evidence.samples.length +
      " 件样件，" +
      evidence.records.length +
      " 条记录。",
    "逐件判定仅比较行程与计划上下限。独立复核只处置对应样件的异常。系统不自动批准试验结论，也不授予制造放行。",
    "## 需求、设计与计划",
    table(
      ["追溯项", "登记内容"],
      [
        ["计划编号", plan.id],
        ["计划任务编号", runId],
        ["计划版本", "P" + input.计划版本],
        ["军团来源任务", plan.sourceMissionId],
        ["军团回执", plan.sourceRunId],
        ["需求", requirement.项目 + " / " + requirement.需求ID + " · " + requirement.版本 + " 版"],
        ["需求依据", requirement.依据],
        ["输入版本", requirement.输入版本],
        [
          "变更复核",
          plan.review
            ? [plan.review.reviewer, plan.review.evidence, plan.review.reviewedRunId].join(" · ")
            : "首次登记",
        ],
        ["设计输入", plan.designInputId],
        ["风险", plan.riskId + " · " + plan.risk],
        ["验证项", input.DV项],
        ["计划工况", requirement.工况],
        ["测量端", requirement.测量端],
        ["计划判据", plan.criterion],
        ["测量方法", plan.method],
        ["逐件区间", limits.minimumMm + " 至 " + limits.maximumMm + " mm（含两端）"],
        ["计划样件", input.样件配置 + " · " + input.样件数量 + " 件"],
        ["方法依据", input.方法依据],
        ["测量设备", input.测量设备],
        ["计划日期", input.计划日期],
        ["计划试验负责人", input.试验负责人],
        ["计划复核人", input.复核人],
      ],
    ),
    "## 样件最新状态",
    table(
      ["样件编号", "最近行程（mm）", "区间比较", "处置状态", "当前关联单号"],
      evidence.samples.map((sample) => [
        sample.sampleId,
        sample.measuredMm,
        result(sample.measuredMm),
        traceLabels[sample.status],
        sample.lastId,
      ]),
    ),
    "## 按导入顺序追溯",
    "以下各条分别列出业务日期和本机登记时间。摘要用于比对文件字节，不能证明签署人身份、内容真实性或仪器校准有效性。",
  ]
  for (const { document: doc, importedAt, sequence, sha256 } of evidence.records) {
    sections.push("### " + sequence + " · " + documentLabels[doc.kind] + " · " + cell(doc.id))
    const metadata = [
      ["日期", doc.date],
      ["记录人", doc.author],
      ["原始依据", doc.reference],
      ["登记时间（UTC）", new Date(importedAt).toISOString()],
      ["JSON SHA-256", sha256],
      ["关联 PDF SHA-256", doc.pdfSha256 ?? "未附 PDF"],
    ]
    if (doc.kind === "initial" || doc.kind === "retest") {
      if (doc.kind === "retest") metadata.push(["对应整改单", doc.correctionId])
      metadata.push(["样件配置", doc.configuration], ["方法依据", doc.method], ["测量设备", doc.equipment])
      sections.push(
        table(["报告项", "内容"], metadata),
        table(
          ["样件编号", "本次行程（mm）", "本次区间比较"],
          doc.samples.map((s) => [s.sampleId, s.measuredMm, result(s.measuredMm)]),
        ),
      )
    } else if (doc.kind === "correction") {
      metadata.push(
        ["样件编号", doc.sampleId],
        ["对应异常报告", doc.failureId],
        ["原因", doc.cause],
        ["整改措施", doc.action],
      )
      sections.push(table(["整改项", "内容"], metadata))
    } else {
      metadata.push(
        ["样件编号", doc.sampleId],
        ["对应复验报告", doc.retestId],
        ["处置", doc.decision === "accept" ? "同意关闭本件异常" : "退回整改"],
        ["复核意见", doc.comment],
      )
      sections.push(table(["复核项", "内容"], metadata))
    }
  }
  return sections.join("\n\n") + "\n"
}
