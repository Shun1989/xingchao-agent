import type { DvpPlan } from "@/domain/xingchao/seat-dvp.ts"
import type { EvidenceFileResult, TestEvidenceSummary } from "@/domain/xingchao/seat-evidence.ts"

import * as React from "react"
import { TestEvidenceLog } from "./TestEvidenceLog.tsx"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n/i18n"

export interface EvidenceActions {
  importReport(runId: string): Promise<EvidenceFileResult>
  exportTrace(runId: string): Promise<EvidenceFileResult>
  exportTemplate(runId: string, sampleId?: string): Promise<EvidenceFileResult>
  exportImpact?(runId: string): Promise<EvidenceFileResult>
  exportBrief?(runId: string): Promise<EvidenceFileResult>
  saveReminder?(
    runId: string,
    reminder: { text: string; pinned: boolean; revision: number },
  ): Promise<EvidenceFileResult>
}

interface Props {
  plan: DvpPlan
  runId: string
  evidence?: TestEvidenceSummary
  actions?: EvidenceActions
  readOnly: boolean
  disabled: boolean
  refresh(): Promise<void>
}

export function TestEvidenceStatus({ evidence }: { evidence: TestEvidenceSummary }) {
  const { locale } = useI18n()
  const zh = locale === "zh-CN"
  const labels = zh
    ? { open: "异常未闭环", "within-limits": "初测均在判据内", closed: "异常已闭环" }
    : { open: "Issues open", "within-limits": "All initial readings within limits", closed: "Issues closed" }
  return (
    <span className="block font-medium">
      {evidence.demo ? (zh ? "演练记录" : "Demo") : zh ? "正式报告" : "Test report"} · {labels[evidence.status]}
    </span>
  )
}

export function TestEvidence({ plan, runId, evidence, readOnly, disabled, actions, refresh }: Props) {
  const { locale } = useI18n()
  const t = (zh: string, en: string) => (locale === "zh-CN" ? zh : en)
  const [busy, setBusy] = React.useState(false)
  const [notice, setNotice] = React.useState<
    "importReport" | "exportTrace" | "exportTemplate" | Exclude<EvidenceFileResult, "done"> | null
  >(null)
  const inFlight = React.useRef(false)
  const canAppend = !readOnly && (!evidence || evidence.status === "open")
  const messages = {
    importReport: t("试验记录已导入。", "Test record imported."),
    exportTrace: t("追溯记录已导出。", "Trace exported."),
    exportTemplate: t("JSON 模板已导出。", "JSON template exported."),
    cancelled: t("操作已取消。", "Cancelled."),
    duplicate: t("这份记录已导入，未重复写入。", "Already imported. No duplicate was saved."),
    stale: t("计划已失效，请查看最新的验证计划。", "This plan is out of date. Check the latest plan."),
    invalid: t("请核对 JSON 格式、必填项、日期和读数。", "Check the JSON format, required fields, dates and readings."),
    conflict: t(
      "请检查编号是否重复、同版计划是否已有记录，以及复核人是否独立。",
      "Check for duplicate IDs, reports on the same revision or a non-independent reviewer.",
    ),
    mismatch: t(
      "请核对计划版本、任务编号、样件、测量条件和演练标记。",
      "Check the plan revision, run ID, samples, test setup and demo flag.",
    ),
    sequence: t(
      "记录顺序或引用不符，请按样件当前状态导出模板。",
      "Unexpected step or reference. Export a template for the sample’s current status.",
    ),
    attachment: t(
      "PDF 附件未通过核验，请核对原件和文件摘要。",
      "PDF verification failed. Check the original and its digest.",
    ),
    unavailable: t("文件操作未完成，请刷新后重试。", "File operation failed. Refresh and try again."),
  }
  const run = async (operation: "importReport" | "exportTrace" | "exportTemplate", sampleId?: string) => {
    if (!actions || inFlight.current || disabled || (operation !== "exportTrace" && !canAppend)) return
    inFlight.current = true
    setBusy(true)
    setNotice(null)
    try {
      const result = await (operation === "exportTemplate" && sampleId !== undefined
        ? actions.exportTemplate(runId, sampleId)
        : actions[operation](runId))
      setNotice(result === "done" ? operation : result)
      if ((operation === "importReport" && result === "done") || result === "stale") await refresh()
    } catch {
      setNotice("unavailable")
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  const error = notice && !["importReport", "exportTrace", "exportTemplate", "cancelled", "duplicate"].includes(notice)
  return (
    <details className="space-y-3 text-sm leading-relaxed [overflow-wrap:anywhere] [font-variant-numeric:tabular-nums]">
      <summary className="cursor-pointer rounded font-medium focus-visible:ring-2 focus-visible:ring-ring">
        {t("试验报告与追溯", "Test reports and traceability")} ·{" "}
        {evidence ? evidence.samples.length + t(" 件样件", " samples") : t("待导入初测", "Initial report pending")}
      </summary>
      <p className="flex flex-wrap gap-x-5 gap-y-1">
        <span>
          {t("计划任务编号", "Plan run ID")}　<code className="select-all">{runId}</code>
        </span>
        <span>
          {t("逐件允许区间", "Limits per sample")} {plan.limits.minimumMm} – {plan.limits.maximumMm} mm
        </span>
      </p>
      {readOnly && (
        <p className="xc-attention">
          {t(
            "历史计划只读，请核对当前计划和编队版本。",
            "Read-only history. Check the current plan and fleet revision.",
          )}
        </p>
      )}
      {evidence && (
        <p className={evidence.demo ? "xc-attention" : "font-medium"}>
          {evidence.demo
            ? t("演练数据，不作为正式试验结果。", "Demo only. These are not production test results.")
            : t("正式报告。", "Test report.")}
          {t("未取得制造批准。", " No manufacturing approval.")}
        </p>
      )}
      {actions && canAppend && !evidence && (
        <p>
          {t(
            "请在初测 JSON 模板中填写每件样件的编号和读数。模板默认为演练，导入正式报告前将 demo 设为 false。",
            "Enter each sample ID and reading in the initial JSON template. Set demo to false before importing a real report.",
          )}
        </p>
      )}
      {actions && (canAppend || evidence) && (
        <div className="flex flex-wrap gap-2">
          {canAppend && !evidence && (
            <Button variant="outline" disabled={busy || disabled} onClick={() => void run("exportTemplate")}>
              {t("导出初测模板", "Export initial template")}
            </Button>
          )}
          {canAppend && (
            <Button disabled={busy || disabled} onClick={() => void run("importReport")}>
              {t("导入试验记录", "Import test record")}
            </Button>
          )}
          {evidence && (
            <Button variant="outline" disabled={busy || disabled} onClick={() => void run("exportTrace")}>
              {t("导出追溯记录", "Export trace")}
            </Button>
          )}
        </div>
      )}
      {notice && <p role={error ? "alert" : "status"}>{messages[notice]}</p>}
      {evidence && (
        <TestEvidenceLog
          evidence={evidence}
          disabled={busy || disabled}
          exportTemplate={actions && canAppend ? (sampleId) => void run("exportTemplate", sampleId) : undefined}
        />
      )}
    </details>
  )
}
