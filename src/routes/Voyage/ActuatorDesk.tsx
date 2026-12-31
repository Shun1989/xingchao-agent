import type { EvidenceActions } from "./TestEvidence.tsx"
import type { ActuatorProject, ProjectReminder } from "@/domain/xingchao/actuator-desk.ts"
import type { ActuatorImpact } from "@/domain/xingchao/actuator-impact.ts"
import type { TeamRequest, TeamResult } from "@/domain/xingchao/actuator-team.ts"
import type { EvidenceFileResult } from "@/domain/xingchao/seat-evidence.ts"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { checkProject } from "@/domain/xingchao/actuator-brief.ts"
import { stages, nextDraft } from "@/domain/xingchao/actuator-desk.ts"
import { buildActuatorImpacts } from "@/domain/xingchao/actuator-impact.ts"
import { projectTeamGoal } from "@/domain/xingchao/actuator-team.ts"

type NoteDraft = ProjectReminder & { runId: string }
interface NoteState {
  local: NoteDraft | null
  update: (value: NoteDraft | null) => void
}
export type ProjectTeamStart = (input: TeamRequest) => Promise<TeamResult>
interface DeskProps {
  startTeam?: ProjectTeamStart
  projects: ActuatorProject[]
  actions: EvidenceActions
  disabled: boolean
  refresh: () => Promise<void>
  onLocate: (id: string) => void
  onDraft?: (text: string) => void
  hasDraft?: boolean
}

const nextLabels = {
  repair: "补正退回稿",
  review: "填写变更复核",
  plan: "起草 DVP&R",
  correct: "查看超差件",
  verify: "查看待复核件",
  retest: "查看复验任务",
  watch: "查看执行进度",
  retry: "检查中断原因",
  measure: "登记初测",
  archive: "查看报告",
}

export function ActuatorDesk(props: DeskProps) {
  const { projects } = props
  const [selection, setSelection] = React.useState(() => projects[0]?.identity ?? "")
  const [notes, setNotes] = React.useState<Map<string, NoteDraft>>(() => new Map())
  const project = projects.find((p) => p.identity === selection) ?? projects[0]
  if (!project) return null
  return (
    <section className="xc-desk" aria-label="智能执行器开发舰队">
      <header>
        <h3 className="font-semibold">智能执行器开发舰队</h3>
        <span className="text-muted-foreground">
          {projects.length} 项需求 · {projects.filter((p) => p.action !== "archive" && p.action !== "watch").length}{" "}
          项待办
        </span>
      </header>
      <div className="xc-desk-body">
        <nav aria-label="按需求切换项目">
          {projects.map((item) => (
            <button
              key={item.identity}
              type="button"
              aria-current={item === project ? "true" : undefined}
              onClick={() => setSelection(item.identity)}
            >
              <strong>
                {item.source.reminder?.pinned ? "置顶 · " : ""}
                {item.identity}
                {notes.has(item.identity) ? " · 未保存" : ""}
              </strong>
              <span>
                {item.handoff.input.版本} 版 · {stages[item.action]}
                {item.openSamples ? " · " + item.openSamples + " 件" : ""}
              </span>
            </button>
          ))}
        </nav>
        <CurrentProject
          {...props}
          key={project.identity}
          project={project}
          local={notes.get(project.identity) ?? null}
          update={(value) =>
            setNotes((previous) => {
              const next = new Map(previous)
              if (value) next.set(project.identity, value)
              else next.delete(project.identity)
              return next
            })
          }
        />
      </div>
    </section>
  )
}

function CurrentProject({
  startTeam,
  project,
  local,
  update,
  actions,
  refresh,
  onLocate,
  onDraft,
  hasDraft,
  disabled,
}: DeskProps & NoteState & { project: ActuatorProject }) {
  const { handoff, source, planRun, action, focus } = project
  const impacts = React.useMemo(() => buildActuatorImpacts(project.runs), [project.runs])
  const checks = checkProject(project, impacts)
  const [feedback, setFeedback] = React.useState("")
  const startReview = async () => {
    if (!startTeam || lock.current || disabled) return
    lock.current = true
    setBusy(true)
    try {
      const result = await startTeam({ goal: projectTeamGoal(project), sourceRunId: project.focus.runId })
      const messages: Record<TeamResult, string> = {
        done: "已登记项目协作。",
        cancelled: "已取消，未发送。",
        busy: "已有协作任务或文件操作进行中。",
        storage: "协作记录无法保存，请检查磁盘空间。",
        limit: "已达协作上限。",
        invalid: "请核对当前任务输入。",
        model: "请在模型设置中选用已配置的自定义模型。",
        stale: "项目或编队已变化，请刷新后核对。",
        unavailable: "协作服务暂不可用，请检查模型和军团配置。",
      }
      setFeedback(messages[result])
      if (result === "stale") await refresh()
    } catch {
      setFeedback("启动未完成，请检查协作记录后再试。")
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const [busy, setBusy] = React.useState(false)
  const lock = React.useRef(false)
  const run = async (operation: () => Promise<EvidenceFileResult>, message: string) => {
    if (disabled || lock.current) return false
    setFeedback("")
    lock.current = true
    setBusy(true)
    try {
      const result = await operation()
      if (result === "done") {
        setFeedback(message)
        return true
      }
      if (result === "cancelled") {
        setFeedback("操作已取消。")
        return false
      }
      if (result === "conflict" || result === "stale") {
        await refresh()
        setFeedback("其他窗口已更新项目。请核对当前记录，保留本地草稿再重试。")
      } else
        setFeedback(
          result === "invalid"
            ? "请删除不可见控制字符，便笺限 800 字。"
            : "未能保存，请检查可用空间、文件名和目录权限。",
        )
    } catch {
      setFeedback("操作未完成，请刷新后重试。")
    } finally {
      lock.current = false
      setBusy(false)
    }
    return false
  }
  const draft = nextDraft(project, "next")
  const revise = nextDraft(project, "revise")
  const replan = nextDraft(project, "replan")
  const limited = disabled || busy || !!source.persistencePending
  const evidence = planRun?.evidence
  const oldOpen = impacts.reduce((sum, item) => sum + item.openCount, 0)
  return (
    <div className="xc-current min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-base font-semibold">
          {project.identity} · {handoff.input.版本} 版
        </h4>
        <span className="font-medium">{stages[action]}</span>
      </div>
      <p>{handoff.delivery?.criterion || handoff.issues.join("、") || "请核对需求输入。"}</p>
      {planRun?.dvp?.plan && (
        <p>
          {planRun.dvp.plan.id} · {planRun.dvp.plan.input.样件数量} 件 ·{" "}
          {evidence ? (evidence.demo ? "演练数据" : "正式登记") + "，未结 " + project.openSamples + " 件" : "尚无报告"}
        </p>
      )}
      {oldOpen > 0 && <p className="xc-attention">旧版仍有 {oldOpen} 件次异常未结。请在变更影响中逐件复核。</p>}
      <div className="flex flex-wrap gap-2">
        {draft && onDraft ? (
          <Button disabled={limited || hasDraft} onClick={() => onDraft(draft)}>
            {nextLabels[action]}
          </Button>
        ) : (
          <Button disabled={limited} onClick={() => onLocate(focus.runId)}>
            {draft ? "定位任务" : nextLabels[action]}
          </Button>
        )}
        {onDraft && revise && (
          <Button disabled={limited || hasDraft} variant="outline" onClick={() => onDraft(revise)}>
            起草下版需求
          </Button>
        )}
        {onDraft && replan && (
          <Button disabled={limited || hasDraft} variant="outline" onClick={() => onDraft(replan)}>
            起草下版计划
          </Button>
        )}
        {actions.exportBrief && (
          <Button
            disabled={limited}
            variant="outline"
            onClick={() => void run(() => actions.exportBrief!(source.runId), "六岗交接单已导出。")}
          >
            导出六岗交接单
          </Button>
        )}
      </div>
      {hasDraft && (draft || revise || replan) && (
        <p className="text-muted-foreground">目标框已有内容。请先保留或清空原稿，再起草下一步。</p>
      )}
      {impacts.length > 0 && (
        <details className="xc-desk-block">
          <summary>变更影响与再验证 · {impacts.length} 个旧版计划</summary>
          {impacts.map((impact) => (
            <Impact
              key={impact.runId}
              impact={impact}
              onLocate={onLocate}
              onExport={
                actions.exportImpact
                  ? () => void run(() => actions.exportImpact!(impact.runId), "变更影响清单已导出。")
                  : undefined
              }
              disabled={limited}
            />
          ))}
        </details>
      )}
      <details className="xc-desk-block">
        <summary>六岗核对事项</summary>
        <p>按本机台账整理。各岗位仍需核对原件和未验证项。</p>
        {startTeam && source.status === "completed" && handoff.delivery && focus.status === "completed" && (
          <div className="space-y-2">
            <p>联合评审只发送本次目标中的设计输入、验证条件及汇总数量，不含项目便笺或单据原文。确认前可预览。</p>
            <Button variant="outline" disabled={limited || focus.persistencePending} onClick={() => void startReview()}>
              发起本项目六岗评审
            </Button>
          </div>
        )}
        <dl>
          {checks.map((c) => (
            <div key={c.owner}>
              <dt className="font-medium">
                {c.owner} · {c.title}　{c.state}
              </dt>
              <dd>{c.finding}</dd>
              <dd className="text-muted-foreground">{c.request}</dd>
            </div>
          ))}
        </dl>
      </details>
      {actions.saveReminder && (
        <Note
          key={project.identity}
          project={project}
          save={actions.saveReminder}
          local={local}
          update={update}
          disabled={limited}
          run={run}
          refresh={refresh}
        />
      )}
      {feedback && <p role="status">{feedback}</p>}
    </div>
  )
}

function Note({
  project,
  local: draft,
  update: setDraft,
  save,
  disabled,
  run,
  refresh,
}: NoteState & {
  project: ActuatorProject
  save: NonNullable<EvidenceActions["saveReminder"]>
  disabled: boolean
  refresh: () => Promise<void>
  run: (operation: () => Promise<EvidenceFileResult>, message: string) => Promise<boolean>
}) {
  const saved = project.source.reminder ?? { text: "", pinned: false, revision: 0 }
  const note = draft ?? { ...saved, runId: project.source.runId }
  const stale = note.revision !== saved.revision || note.runId !== project.source.runId
  const commit = async () => {
    const { runId, ...body } = note
    if (await run(() => save(runId, body), "项目便笺已保存。")) {
      setDraft(null)
      await refresh()
    }
  }
  return (
    <details className="xc-desk-block">
      <summary>项目交接便笺{draft ? " · 未保存" : saved.pinned ? " · 已置顶" : saved.text ? " · 已保存" : ""}</summary>
      <p>仅保存在本机台账和备份中，不发给模型，也不写入交接单。</p>
      <label className="block">
        接手时要记住什么
        <textarea
          className="fleet-input mt-1 w-full resize-y border p-3"
          rows={3}
          maxLength={800}
          disabled={disabled}
          value={note.text}
          onChange={(e) => setDraft({ ...note, text: e.target.value })}
        />
      </label>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={note.pinned}
          disabled={disabled}
          onChange={(e) => setDraft({ ...note, pinned: e.target.checked })}
        />
        置顶这条需求
      </label>
      {stale && <p role="alert">台账已有更新。请先复制未保存内容，舍弃草稿后查看新记录。</p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={disabled || !draft || stale} onClick={() => void commit()}>
          保存便笺
        </Button>
        <Button
          variant="outline"
          disabled={disabled || stale}
          onClick={() => setDraft({ ...note, text: "", pinned: false })}
        >
          清空内容
        </Button>
        {draft && (
          <Button variant="outline" disabled={disabled} onClick={() => setDraft(null)}>
            舍弃草稿
          </Button>
        )}
      </div>
    </details>
  )
}

function Impact({
  impact,
  onLocate,
  onExport,
  disabled,
}: {
  impact: ActuatorImpact
  onLocate: (id: string) => void
  onExport?: () => void
  disabled: boolean
}) {
  const [limit, setLimit] = React.useState(10)
  const [openOnly, setOpenOnly] = React.useState(false)
  const rows = openOnly ? impact.samples.filter((s) => s.open) : impact.samples
  return (
    <section className="space-y-2 py-2" aria-label={impact.planId}>
      <h5 className="font-semibold">
        {impact.planId} → {impact.currentPlan?.id ?? "待确认新计划"}
      </h5>
      <p>
        {impact.reason}。{impact.recommendation}
      </p>
      <p>
        {impact.evidenceMode === "demo" ? "演练数据" : impact.evidenceMode === "formal" ? "正式登记" : "无报告"} · 旧版{" "}
        {impact.samples.length} 件 · 未结 {impact.openCount} 件
      </p>
      <dl>
        {impact.changes.map((c) => (
          <div className="xc-change" key={c.scope + c.field}>
            <dt>{c.field}</dt>
            <dd>
              <del>{c.before || "缺失"}</del> → {c.after || "缺失"}
            </dd>
          </div>
        ))}
      </dl>
      {impact.openCount > 0 && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={openOnly}
            onChange={(e) => {
              setOpenOnly(e.target.checked)
              setLimit(10)
            }}
          />
          只看旧版未结异常
        </label>
      )}
      {rows.slice(0, limit).map((s) => (
        <div key={s.sampleId}>
          <strong>
            {s.sampleId}　{s.readings.map((r) => r.measuredMm).join(" → ")} mm
          </strong>
          <p>
            {s.open ? "未结 · " : ""}
            {s.recommendation}
          </p>
          <p className="text-muted-foreground">{s.recordIds.join(" → ")}</p>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {rows.length > limit && (
          <Button variant="outline" onClick={() => setLimit(limit + 10)}>
            更多样件
          </Button>
        )}
        <Button variant="outline" onClick={() => onLocate(impact.runId)}>
          定位旧记录
        </Button>
        {onExport && (
          <Button disabled={disabled} onClick={onExport}>
            导出变更影响清单
          </Button>
        )}
      </div>
    </section>
  )
}
