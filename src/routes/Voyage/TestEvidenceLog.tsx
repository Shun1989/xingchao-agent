import type { SampleTrace, TestEvidenceRecord, TestEvidenceSummary } from "@/domain/xingchao/seat-evidence.ts"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useI18n } from "@/i18n/i18n"

interface LogProps {
  evidence: TestEvidenceSummary
  disabled: boolean
  exportTemplate?: (sampleId: string) => void
}

const pageSize = 20
const pending = (sample: SampleTrace) => sample.status.startsWith("needs-")

function usePage(total: number, label: string) {
  const { locale } = useI18n()
  const [index, setIndex] = React.useState(0)
  const count = Math.ceil(total / pageSize)
  const page = Math.max(0, Math.min(index, count - 1))
  const start = page * pageSize
  const previous = locale === "zh-CN" ? "上一页" : "Previous"
  const next = locale === "zh-CN" ? "下一页" : "Next"
  const controls = count > 1 && (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        size="sm"
        variant="outline"
        aria-label={label + " · " + previous}
        disabled={page === 0}
        onClick={() => setIndex(page - 1)}
      >
        {previous}
      </Button>
      <span role="status">
        {label} {page + 1} / {count}
      </span>
      <Button
        size="sm"
        variant="outline"
        aria-label={label + " · " + next}
        disabled={page + 1 === count}
        onClick={() => setIndex(page + 1)}
      >
        {next}
      </Button>
    </div>
  )
  return { start, controls, reset: () => setIndex(0) }
}

export function TestEvidenceLog({ evidence, disabled, exportTemplate }: LogProps) {
  const { locale } = useI18n()
  const t = (zh: string, en: string) => (locale === "zh-CN" ? zh : en)
  const [search, setSearch] = React.useState("")
  const [openOnly, setOpenOnly] = React.useState(false)
  const query = search.trim().toUpperCase()
  const initial = evidence.records[0]!.document
  const values = new Map(initial.kind === "initial" ? initial.samples.map((row) => [row.sampleId, row.measuredMm]) : [])
  const unresolved = evidence.samples.filter(pending)
  const samples = (openOnly && unresolved.length ? unresolved : evidence.samples).filter((sample) =>
    sample.sampleId.toUpperCase().includes(query),
  )
  const sampleIds = new Set(samples.map((sample) => sample.sampleId))
  const reviews = new Set<string>()
  const traces = new Map(evidence.samples.map((sample) => [sample.sampleId, sample]))
  for (const { document: doc } of evidence.records) {
    if (doc.kind === "review") reviews.add(doc.retestId)
  }
  const records = evidence.records
    .filter(({ document: doc }) => {
      if (doc.kind === "initial") return samples.length > 0
      return sampleIds.has(doc.kind === "retest" ? doc.samples[0]!.sampleId : doc.sampleId)
    })
    .reverse()
  const table = usePage(samples.length, t("样件", "Samples"))
  const log = usePage(records.length, t("记录", "Records"))
  const reset = () => {
    table.reset()
    log.reset()
  }
  const statuses = {
    "within-limits": t("初测在判据内", "Within limits"),
    "needs-correction": t("待整改", "Correction due"),
    "needs-retest": t("待复验", "Retest due"),
    "needs-review": t("待复核", "Review due"),
    closed: t("复核通过，已闭环", "Reviewed and closed"),
  }
  const templates = {
    "needs-correction": t("导出整改模板", "Export correction template"),
    "needs-retest": t("导出复验模板", "Export retest template"),
    "needs-review": t("导出复核模板", "Export review template"),
    closed: "",
    "within-limits": "",
  }
  const caption = t("样件读数与进度", "Sample readings and progress")
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex max-w-full items-center gap-2">
          <span className="shrink-0">{t("查找样件", "Find sample")}</span>
          <Input
            type="search"
            className="w-44"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              reset()
            }}
          />
        </label>
        {unresolved.length > 0 && (
          <label className="flex min-h-9 items-center gap-2">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(event) => {
                setOpenOnly(event.target.checked)
                reset()
              }}
            />
            {t("只看未闭环", "Only open issues")} ({unresolved.length})
          </label>
        )}
      </div>
      <p role="status">
        {t("匹配样件", "Matching samples")} {samples.length} / {evidence.samples.length} ·{" "}
        {t("关联记录", "Related records")} {records.length}
      </p>
      {samples.length > 0 && (
        <>
          <div
            tabIndex={0}
            role="region"
            aria-label={caption}
            className="xc-samples max-h-96 overflow-auto rounded-lg bg-background focus-visible:ring-2 focus-visible:ring-ring"
          >
            <table className="w-full table-fixed text-left [&_td]:p-2 [&_th]:p-2 [&_tr]:border-b [&_tr]:align-top">
              <caption className="sr-only">{caption}</caption>
              <thead className="sticky top-0 bg-background">
                <tr>
                  <th scope="col" className="w-[24%]">
                    {t("样件编号", "Sample ID")}
                  </th>
                  <th scope="col" className="w-[20%]">
                    {t("初测", "Initial")} (mm)
                  </th>
                  <th scope="col" className="w-[20%]">
                    {t("最新值", "Latest")} (mm)
                  </th>
                  <th scope="col">{t("状态与下一步", "Status and next step")}</th>
                </tr>
              </thead>
              <tbody>
                {samples.slice(table.start, table.start + pageSize).map(({ sampleId, measuredMm, status, lastId }) => (
                  <tr key={sampleId}>
                    <th scope="row" className="font-medium">
                      {sampleId}
                    </th>
                    <td>
                      {values.get(sampleId)}
                      {status !== "within-limits" && <span className="ml-1">{t("超差", "Out of limits")}</span>}
                    </td>
                    <td>{measuredMm}</td>
                    <td>
                      <p className="font-medium">
                        {status === "needs-correction" && reviews.has(lastId) && t("复核退回，", "Review returned. ")}
                        {statuses[status]}
                      </p>
                      <p className="text-muted-foreground">
                        <span>{t("依据", "Ref.")} </span>
                        {lastId}
                      </p>
                      {exportTemplate && templates[status] && (
                        <Button
                          size="sm"
                          className="mt-1 h-auto min-h-8 max-w-full whitespace-normal"
                          variant="outline"
                          aria-label={templates[status] + " · " + sampleId}
                          disabled={disabled}
                          onClick={() => exportTemplate(sampleId)}
                        >
                          {templates[status]}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {table.controls}
          <h4 className="font-medium">{t("试验记录 · 最新在前", "Test records · newest first")}</h4>
          <ol className="divide-y">
            {records.slice(log.start, log.start + pageSize).map((record) => {
              const doc = record.document
              // Use the host's verdict. An earlier retest either reached review or failed before the next correction.
              const withinLimits =
                doc.kind === "retest" &&
                (reviews.has(doc.id) ||
                  (traces.get(doc.samples[0]!.sampleId)?.lastId === doc.id &&
                    traces.get(doc.samples[0]!.sampleId)?.status === "needs-review"))
              return <RecordDetails key={record.sequence} record={record} withinLimits={withinLimits} />
            })}
          </ol>
          {log.controls}
        </>
      )}
    </>
  )
}

function RecordDetails({ record, withinLimits }: { record: TestEvidenceRecord; withinLimits: boolean }) {
  const { locale } = useI18n()
  const t = (zh: string, en: string) => (locale === "zh-CN" ? zh : en)
  const { document: doc } = record
  const label = {
    initial: t("初测", "Initial"),
    correction: t("异常整改", "Correction"),
    retest: withinLimits ? t("复验在判据内", "Retest within limits") : t("复验超差", "Retest out of limits"),
    review: doc.kind === "review" && doc.decision === "accept" ? t("复核通过", "Accepted") : t("复核退回", "Returned"),
  }
  return (
    <li>
      <details className="space-y-1 py-1">
        <summary className="cursor-pointer rounded focus-visible:ring-2 focus-visible:ring-ring">
          #{record.sequence} · {label[doc.kind]} · {doc.id}{" "}
          <span className="inline-block max-w-full text-muted-foreground">
            <time dateTime={doc.date}>{doc.date}</time>
            {doc.kind === "initial"
              ? " · " + doc.samples.length + t(" 件", " samples")
              : doc.kind === "retest"
                ? " · " + doc.samples[0]!.sampleId + " · " + doc.samples[0]!.measuredMm + " mm"
                : " · " + doc.sampleId}
          </span>
        </summary>
        <p>
          {doc.author} · {t("原始记录", "Source")} {doc.reference}
        </p>
        {doc.kind === "correction" && (
          <>
            <p>
              {t("关联异常", "Failure reference")} {doc.failureId}
            </p>
            <p>
              {t("原因", "Cause")}　{doc.cause}
            </p>
            <p>
              {t("整改措施", "Action")}　{doc.action}
            </p>
          </>
        )}
        {doc.kind === "retest" && (
          <p>
            {t("关联整改", "Correction reference")} {doc.correctionId}
          </p>
        )}
        {(doc.kind === "initial" || doc.kind === "retest") && (
          <p>
            {doc.configuration} · {doc.method} · {doc.equipment}
          </p>
        )}
        {doc.kind === "review" && (
          <p>
            {t("关联复验", "Retest reference")} {doc.retestId} · {doc.comment}
          </p>
        )}
        <p>
          {t("导入时间", "Imported")} {new Date(record.importedAt).toLocaleString(locale)}
        </p>
        <p>
          JSON SHA-256　<code className="select-all">{record.sha256}</code>
        </p>
        {doc.pdfSha256 && (
          <p>
            {t("已核验", "Verified")} PDF SHA-256　<code className="select-all">{doc.pdfSha256}</code>
          </p>
        )}
      </details>
    </li>
  )
}
