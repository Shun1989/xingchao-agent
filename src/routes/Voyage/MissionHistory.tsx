import type { MissionRunSummary } from "../../../electron/xingchao/mission-common.ts"
import type { EvidenceActions } from "./TestEvidence.tsx"
import type { MissionHistoryState } from "@/hooks/useMissionRuns.ts"

import * as React from "react"
import { ActuatorDesk } from "./ActuatorDesk.tsx"
import { MissionStorage } from "./MissionStorage.tsx"
import { TestEvidence, TestEvidenceStatus } from "./TestEvidence.tsx"
import { useMissionRunService } from "@/components/AppContext"
import { Button } from "@/components/ui/button"
import { actuatorProjects, matchesMission } from "@/domain/xingchao/actuator-desk.ts"
import { useMissionRuns } from "@/hooks/useMissionRuns.ts"
import { useT } from "@/i18n/i18n"

export interface MissionHistoryProps {
  onTeamStarted?: () => void
  onDraft?(text: string): void
  hasDraft?: boolean
  activeSessionId?: string | null
  fleetRevision: string
  onRetry(run: MissionRunSummary): Promise<void>
  onOpenSession(sessionId: string): void
}

export function MissionHistory(props: MissionHistoryProps) {
  const history = useMissionRuns()
  const service = useMissionRunService()
  return (
    <>
      <MissionStorage onRestored={history.refresh} />
      <MissionHistoryView
        {...props}
        onStartProjectTeam={
          props.onTeamStarted
            ? async (input) => {
                const result = await service.invoke("startTeam", input)
                if (result === "done") props.onTeamStarted?.()
                return result
              }
            : undefined
        }
        history={history}
        evidenceActions={{
          importReport: (runId) => service.invoke("importTestEvidence", runId),
          exportTrace: (runId) => service.invoke("exportTestEvidence", runId),
          exportTemplate: (runId, sampleId) =>
            sampleId === undefined
              ? service.invoke("exportTestTemplate", runId)
              : service.invoke("exportTestTemplate", runId, sampleId),
          exportImpact: (runId) => service.invoke("exportActuatorImpact", runId),
          exportBrief: (runId) => service.invoke("exportActuatorBrief", runId),
          saveReminder: (runId, reminder) => service.invoke("saveProjectReminder", runId, reminder),
        }}
      />
    </>
  )
}

export function MissionHistoryView({
  onStartProjectTeam,
  history,
  onDraft,
  hasDraft,
  fleetRevision,
  activeSessionId,
  onRetry,
  onOpenSession,
  evidenceActions,
}: MissionHistoryProps & {
  history: MissionHistoryState
  evidenceActions?: EvidenceActions
  onStartProjectTeam?: import("./ActuatorDesk.tsx").ProjectTeamStart
}) {
  const t = useT()
  const [confirmId, setConfirmId] = React.useState<string | null>(null)
  const [sending, setSending] = React.useState(false)
  const [failed, setFailed] = React.useState(false)
  const [limit, setLimit] = React.useState(20)
  const [query, setQuery] = React.useState("")
  const inFlight = React.useRef(false)
  const latest = new Map<string, number>()
  const reportRuns = new Map<string, string>()
  const reportedSources = new Set<string>()
  const projects = React.useMemo(() => actuatorProjects(history.items), [history.items])
  for (const run of history.items) {
    latest.set(run.missionId, Math.max(latest.get(run.missionId) ?? 0, run.attempt))
    if (run.dvp?.plan && run.evidence) {
      reportRuns.set(run.dvp.plan.id, run.runId)
      reportedSources.add(run.dvp.plan.sourceRunId)
    }
  }
  const followedUp = new Set(
    history.items.flatMap(({ handoff }) => (handoff?.previousRunId ? [handoff.previousRunId] : [])),
  )
  const handoffLabel = (run: MissionRunSummary) => {
    if (run.dvpStale) return " · 计划已过期，待重评"
    if (run.evidence) return <TestEvidenceStatus evidence={run.evidence} />
    if (run.dvp?.plan && reportRuns.has(run.dvp.plan.id)) return " · 同版计划已有试验记录"
    if (run.dvp) return run.dvp.plan ? " · 计划已登记，试验待验证" : " · 验证计划已退回"
    if (!run.handoff) return ""
    if (run.supersededBy) return ` · 已被 ${run.supersededBy} 版替代`
    if (run.handoff.decision === "accepted")
      return reportedSources.has(run.runId) ? " · 输入已接收，已有试验记录" : " · 输入已接收，试验待验证"
    if (followedUp.has(run.runId)) return " · 已有后续回执"
    return run.handoff.decision === "returned" ? " · 已退回" : " · 待重评"
  }
  const canRetry = (run: MissionRunSummary) =>
    ["blocked", "failed", "cancelled"].includes(run.status) &&
    !run.supersededBy &&
    !run.dvpStale &&
    run.dvp?.decision !== "returned" &&
    (!run.handoff || run.handoff.decision === "accepted") &&
    !run.persistencePending &&
    run.attempt === latest.get(run.missionId) &&
    run.fleetRevision === fleetRevision &&
    Boolean(run.sessionId) &&
    run.sessionId === activeSessionId &&
    !history.error &&
    !history.loading
  const execute = async (run: MissionRunSummary) => {
    if (inFlight.current || !canRetry(run)) return
    inFlight.current = true
    setSending(true)
    setFailed(false)
    try {
      await onRetry(run)
      setConfirmId(null)
      await history.refresh()
    } catch {
      setFailed(true)
    } finally {
      inFlight.current = false
      setSending(false)
    }
  }
  const visibleItems = history.items.filter((run) => matchesMission(run, query))
  const [located, setLocated] = React.useState<string | null>(null)
  const section = React.useRef<HTMLElement>(null)
  const locate = (id: string) => {
    setQuery("")
    setLocated(id)
    setLimit(Math.max(20, history.items.findIndex((r) => r.runId === id) + 1))
  }
  React.useEffect(() => {
    if (!located) return
    const entry = [...(section.current?.querySelectorAll<HTMLElement>("article[data-run]") ?? [])].find(
      (el) => el.dataset.run === located,
    )
    if (entry) {
      const panel = entry.querySelectorAll("details")[1] ?? entry.querySelector("details")
      if (panel) panel.open = true
      entry.focus()
      entry.scrollIntoView?.({ block: "start" })
    }
    setLocated(null)
  }, [located])
  return (
    <section ref={section} className="fleet-panel min-w-0 space-y-4 p-5" aria-label={t("missionHistory.title")}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{t("missionHistory.title")}</h2>
        <Button variant="outline" onClick={() => void history.refresh()}>
          {t("missionHistory.refresh")}
        </Button>
      </header>
      {evidenceActions && projects.length > 0 && (
        <ActuatorDesk
          startTeam={onStartProjectTeam}
          projects={projects}
          actions={evidenceActions}
          onLocate={locate}
          onDraft={onDraft}
          hasDraft={hasDraft}
          refresh={history.refresh}
          disabled={!!(history.loading || history.error || history.busy)}
        />
      )}
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 text-sm">
          <span className="mb-1 block">{t("missionHistory.search")}</span>
          <input
            className="fleet-input w-full border px-3 py-2"
            type="text"
            inputMode="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setLimit(20)
            }}
            placeholder={t("missionHistory.searchPlaceholder")}
          />
        </label>
        <span className="text-sm text-muted-foreground">
          {visibleItems.length} / {history.items.length}
        </span>
      </div>
      <p className="text-sm text-muted-foreground">{t("missionHistory.description")}</p>
      {history.error || failed ? (
        <p role="alert" className="text-sm text-destructive">
          {t(
            history.error === "read"
              ? "missionHistory.readFailed"
              : history.error === "save"
                ? "missionHistory.saveFailed"
                : "missionHistory.retryFailed",
          )}
        </p>
      ) : null}
      {history.loading ? <p role="status">{t("missionHistory.loading")}</p> : null}
      {!history.loading && !history.error && history.items.length === 0 ? <p>{t("missionHistory.empty")}</p> : null}
      {query.trim() && !visibleItems.length && <p role="status">没有匹配记录，请核对项目或单据编号。</p>}
      {visibleItems.slice(0, limit).map((run) => (
        <article
          tabIndex={-1}
          data-run={run.runId}
          key={run.runId}
          className="min-w-0 space-y-3 rounded-xl border bg-background/55 p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="min-w-0 font-medium break-words">
              {run.dvp?.plan ? (
                <>
                  {run.goal
                    .trim()
                    .split(/\r?\n/u, 1)[0]
                    .replace(/[：:]\s*$/u, "")}
                  <span className="mt-1 block font-sans text-sm font-normal text-muted-foreground">
                    {run.dvp.plan.id}
                  </span>
                </>
              ) : (
                run.goal
              )}
            </h3>
            <span className="text-sm">
              <span className="inline-block">
                {t("missionHistory.attempt", { count: run.attempt })} · {t(`missionHistory.status.${run.status}`)}
              </span>
              {handoffLabel(run)}
            </span>
          </div>
          <time className="block text-xs text-muted-foreground" dateTime={new Date(run.updatedAt).toISOString()}>
            {new Date(run.updatedAt).toLocaleString()}
          </time>
          {run.persistencePending ? (
            <div role="alert" className="space-y-2 text-sm">
              <p>{t("missionHistory.saveFailed")}</p>
              <Button variant="outline" disabled={history.busy !== null} onClick={() => void history.repair(run.runId)}>
                {t("missionHistory.repair")}
              </Button>
            </div>
          ) : null}
          <details className="text-sm">
            <summary className="cursor-pointer rounded focus-visible:ring-2 focus-visible:ring-ring">
              {t("missionHistory.events")}
            </summary>
            {run.dvp && (
              <div className="mt-2 space-y-1 break-words">
                <p>执行器设计军团 · 衡舟 → 试验验证组 · 秦校 → 舵序团 · 许蓝图</p>
                {run.dvpStale && <p>{run.dvpStale}</p>}
                {run.dvp.issues.length > 0 && <p>{run.dvp.issues.join("、")}</p>}
                {run.dvp.plan && (
                  <>
                    <p className="whitespace-pre-wrap">{run.goal}</p>
                    <p>来源回执 {run.dvp.plan.sourceRunId}</p>
                    <p>
                      计划任务编号　<code className="select-all">{run.runId}</code>
                    </p>
                    <p>
                      {run.dvp.plan.designInputId} · {run.dvp.plan.riskId} · {run.dvp.plan.criterion}
                    </p>
                    <p>{run.dvp.plan.method}</p>
                    <p>计划前提　{run.dvp.plan.preconditions.join("、")}</p>
                    {!reportRuns.has(run.dvp.plan.id) && <p>实测值、试验报告和批准均未取得。</p>}
                    {!run.evidence && reportRuns.has(run.dvp.plan.id) && (
                      <p>同版计划的试验记录见任务　{reportRuns.get(run.dvp.plan.id)}</p>
                    )}
                  </>
                )}
              </div>
            )}
            {run.handoff && (
              <div className="mt-2 space-y-1 break-words">
                <p>舵序团 · 许蓝图 → 执行器设计军团 · 衡舟</p>
                {run.handoff.issues.length > 0 && <p>{run.handoff.issues.join("、")}</p>}
                {run.handoff.changedFields.length > 0 && <p>变更字段　{run.handoff.changedFields.join("、")}</p>}
                {run.handoff.affected.length > 0 && <p>受影响条目　{run.handoff.affected.join("、")}</p>}
                {run.handoff.review && (
                  <p>
                    复核记录　{run.handoff.review.reviewer} · {run.handoff.review.evidence}
                  </p>
                )}
                {run.handoff.delivery && (
                  <>
                    <p>
                      {run.handoff.delivery.designInputId} · {run.handoff.delivery.criterion}
                    </p>
                    <p>
                      {run.handoff.delivery.riskId} · {run.handoff.delivery.risk}
                    </p>
                    <p>
                      {run.handoff.delivery.verificationId} ·{" "}
                      {reportedSources.has(run.runId) ? "试验记录见对应验证计划" : "无实测结果，待验证"}
                    </p>
                  </>
                )}
              </div>
            )}
            <ol className="mt-2 space-y-1 border-l pl-4">
              {[...run.events]
                .sort((a, b) => a.sequence - b.sequence)
                .map((event) => (
                  <li key={event.sequence}>
                    <span className="text-muted-foreground">
                      #{event.sequence} · {new Date(event.at).toLocaleString()}
                    </span>
                    {" · "}
                    {t(`missionHistory.status.${event.status}`)}
                    {event.reason ? ` — ${t(`missionHistory.reason.${event.reason}`)}` : ""}
                  </li>
                ))}
            </ol>
          </details>
          {run.dvp?.plan && run.status === "completed" && (run.evidence || !reportRuns.has(run.dvp.plan.id)) && (
            <TestEvidence
              runId={run.runId}
              plan={run.dvp.plan}
              evidence={run.evidence}
              readOnly={Boolean(
                run.dvpStale ||
                run.supersededBy ||
                run.attempt !== latest.get(run.missionId) ||
                run.fleetRevision !== fleetRevision,
              )}
              disabled={Boolean(history.loading || history.error || history.busy !== null || run.persistencePending)}
              actions={evidenceActions}
              refresh={history.refresh}
            />
          )}
          {["blocked", "failed", "cancelled"].includes(run.status) && run.fleetRevision !== fleetRevision ? (
            <p className="text-sm text-muted-foreground">{t("missionHistory.staleFleet")}</p>
          ) : null}
          {["blocked", "failed", "cancelled"].includes(run.status) &&
          !run.supersededBy &&
          run.sessionId &&
          run.sessionId !== activeSessionId ? (
            <p className="text-sm text-muted-foreground">{t("missionHistory.openOriginalFirst")}</p>
          ) : null}
          {["blocked", "failed", "cancelled"].includes(run.status) && !run.sessionId && !run.handoff && !run.dvp ? (
            <p className="text-sm text-muted-foreground">{t("missionHistory.missingSession")}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {run.sessionId ? (
              <Button variant="outline" onClick={() => onOpenSession(run.sessionId!)}>
                {t("missionHistory.open")}
              </Button>
            ) : null}
            {canRetry(run) ? (
              <Button
                disabled={sending}
                onClick={() => {
                  setFailed(false)
                  setConfirmId(run.runId)
                }}
              >
                {t("missionHistory.retry")}
              </Button>
            ) : null}
          </div>
          {confirmId === run.runId && canRetry(run) ? (
            <div
              role="region"
              aria-label={t("missionHistory.confirm")}
              className="space-y-3 rounded-lg border border-primary p-3"
            >
              <p className="text-sm">{t("missionHistory.confirmNotice")}</p>
              <div className="flex flex-wrap gap-2">
                <Button disabled={sending} onClick={() => void execute(run)}>
                  {t("missionHistory.confirm")}
                </Button>
                <Button variant="outline" disabled={sending} onClick={() => setConfirmId(null)}>
                  {t("missionHistory.cancel")}
                </Button>
              </div>
            </div>
          ) : null}
        </article>
      ))}
      {visibleItems.length > limit ? (
        <Button variant="outline" onClick={() => setLimit((value) => value + 20)}>
          {t("missionHistory.more")}
        </Button>
      ) : null}
    </section>
  )
}
