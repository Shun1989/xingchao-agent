import type { Specialist, TeamResult, TeamRun, TeamTask } from "@/domain/xingchao/actuator-team.ts"

import * as React from "react"
import { useMissionRunService } from "@/components/AppContext"
import { Button } from "@/components/ui/button"
import {
  currentTask,
  jobNames,
  maxTeamCalls,
  maxTeamParallel,
  maxTeamVersions,
  people,
  reviewerOf,
  specialists,
} from "@/domain/xingchao/actuator-team.ts"
import { isManagedSeatGoal } from "@/domain/xingchao/seat-dvp.ts"
import "./ActuatorTeam.css"

interface Props {
  goal: string
  ready: boolean
  focusId?: number
}
const resultMessages: Record<Exclude<TeamResult, "done">, string> = {
  unavailable: "协作服务不可用，请核对军团和模型配置。",
  stale: "任务依据已变化，请核对最新项目、编队和模型后重新发起。",
  cancelled: "已取消操作。",
  busy: "另一项协作或文件操作正在进行，请稍后重试。",
  invalid: "目标或记录不符合要求，请核对任务内容。",
  model: "请选用已配置凭证的自定义模型，并检查服务连接。",
  limit: "已达协作上限，请核对历史记录后调整目标。",
  storage: "协作记录无法读写，请检查存储空间和台账。",
}
const runState = { running: "协作中", paused: "已暂停", blocked: "待处理", accepted: "已通过任务验收" }
const reasons: Record<NonNullable<TeamRun["reason"]>, string> = {
  cancelled: "已停止，保留已登记的结果。",
  interrupted: "上次协作中断，已保留记录。",
  model: "模型请求失败，请核对自定义模型配置和连接。",
  invalid: "回复未通过格式或内容检查。",
  timeout: "请求超时，请检查模型服务。",
  limit: "已到调用或整改上限，请核对未决项后另起任务。",
  budget: "模型预算门禁阻断，请核对额度或切换供应商。",
  stale: "项目、编队、知识或模型已变更，请按当前资料重新发起。",
}
const stamp = (time: number) => new Date(time).toLocaleString("zh-CN", { hour12: false })
const teamTitle = (run: TeamRun) => run.goal.replace(/\s+/gu, " ").slice(0, 44)

export function ActuatorTeam({ goal, ready, focusId = 0 }: Props) {
  const service = useMissionRunService()
  const [runs, setRuns] = React.useState<TeamRun[]>([])
  const [selected, setSelected] = React.useState("")
  const [loading, setLoading] = React.useState(true)
  const [readError, setReadError] = React.useState(false)
  const [notice, setNotice] = React.useState<{ error: boolean; text: string } | null>(null)
  const [busy, setBusy] = React.useState(false)
  const sequence = React.useRef(0)
  const mounted = React.useRef(false)
  const lock = React.useRef(false)
  const section = React.useRef<HTMLDetailsElement>(null)
  const refresh = React.useCallback(async () => {
    const request = ++sequence.current
    try {
      const items = await service.invoke("listTeams")
      if (!mounted.current || request !== sequence.current) return
      setRuns(items)
      setReadError(false)
    } catch {
      if (mounted.current && request === sequence.current) setReadError(true)
    } finally {
      if (mounted.current && request === sequence.current) setLoading(false)
    }
  }, [service])
  React.useEffect(() => {
    mounted.current = true
    const off = service.serverEvents.on("teamsChanged", () => void refresh())
    void refresh()
    return () => {
      mounted.current = false
      ++sequence.current
      off()
    }
  }, [service, refresh])
  React.useEffect(() => {
    if (!focusId) return
    if (section.current) {
      section.current.open = true
      section.current.querySelector("summary")?.focus({ preventScroll: true })
    }
    setSelected("")
    setNotice(null)
    void refresh()
  }, [focusId, refresh])
  const active = runs.find((run) => run.status === "running")
  const run = runs.find((item) => item.id === selected) ?? active ?? runs[0]
  const target = goal.trim()
  const invalidGoal = !ready
    ? "请在补给仓安装并选用执行器设计军团 1.0.1。"
    : !target
      ? "在上方目标框填写六岗需共同交付的任务。"
      : isManagedSeatGoal(target)
        ? "需求交接和 DVP&R 请沿用专用航海图流程。"
        : /[\p{Cc}\p{Cf}\p{Cs}]/u.test(target.replace(/[\n\r\t]/gu, ""))
          ? "请移除目标中的不可见控制字符。"
          : target.length > 4000
            ? "协作目标最多可填 4,000 个字符。"
            : ""
  const blocked = busy || loading || readError
  const act = async (op: "startTeam" | "stopTeam" | "resumeTeam" | "exportTeam") => {
    if (
      lock.current ||
      loading ||
      (op === "startTeam" && (active || invalidGoal || readError)) ||
      (op === "resumeTeam" && (!ready || active || run?.stale || run?.status !== "paused" || readError)) ||
      (op === "stopTeam" && run?.status !== "running") ||
      (op === "exportTeam" && (!run || run.status === "running" || readError))
    )
      return
    lock.current = true
    setBusy(true)
    setNotice(null)
    try {
      const result = op === "startTeam" ? await service.invoke(op, { goal: target }) : await service.invoke(op, run!.id)
      if (!mounted.current) return
      if (result === "done") {
        if (op === "startTeam") setSelected("")
        const messages = {
          startTeam: "协作任务已登记。",
          stopTeam: "已提交停止请求。",
          resumeTeam: "已提交继续请求。",
          exportTeam: "协作记录已导出。",
        }
        setNotice({ error: false, text: messages[op] })
      } else setNotice({ error: result !== "cancelled", text: resultMessages[result] })
    } catch {
      if (mounted.current) setNotice({ error: true, text: "操作未确认，请刷新记录后核对。" })
    } finally {
      if (mounted.current) await refresh()
      lock.current = false
      if (mounted.current) setBusy(false)
    }
  }
  return (
    <details id="actuator-team" className="xc-team fleet-panel" ref={section}>
      <summary>
        <span className="xc-team-heading">六岗并行协作</span>
        <span className="xc-team-caption">
          {readError
            ? "记录读取失败"
            : active
              ? "协作中 · " + teamTitle(active)
              : loading
                ? "读取中…"
                : runs.length
                  ? runs.length + " 条协作记录"
                  : "独立交付、交叉复核、" + people.chief + "验收"}
        </span>
      </summary>
      <div className="xc-team-body">
        <div className="xc-team-start">
          <div>
            <p className="xc-team-label">{run ? "待发目标" : "本次目标"}</p>
            {target && <p className="xc-team-text">{target}</p>}
            {invalidGoal && <p>{invalidGoal}</p>}
          </div>
          <Button type="button" disabled={!!(blocked || active || invalidGoal)} onClick={() => void act("startTeam")}>
            核对并发起协作
          </Button>
        </div>
        <p className="xc-team-caption">
          在上方修改目标。系统确认后调用所选自定义模型，最多 {maxTeamParallel} 路并行，顺利完成需 13 次请求，含整改最多{" "}
          {maxTeamCalls} 次，可能计费。每岗最多 {maxTeamVersions} 版。协作只生成文本，不执行工具或批准制造。
        </p>
        <div className="xc-team-toolbar">
          {runs.length > 0 && (
            <label className="xc-team-select">
              协作记录
              <select
                className="fleet-input"
                value={run?.id ?? ""}
                disabled={busy}
                onChange={(event) => {
                  setSelected(event.target.value)
                  setNotice(null)
                }}
              >
                {runs.map((item, index) => (
                  <option key={item.id} value={item.id}>
                    #{runs.length - index} · {runState[item.status]} · {teamTitle(item)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {active && active.id !== run?.id && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setSelected(active.id)
                setNotice(null)
              }}
            >
              回到进行中的任务
            </Button>
          )}
          <Button type="button" variant="outline" disabled={busy || loading} onClick={() => void refresh()}>
            刷新协作记录
          </Button>
        </div>
        {readError && <p role="alert">协作记录读取失败，当前显示可能已过期。请刷新后再操作。</p>}
        {notice && <p role={notice.error ? "alert" : "status"}>{notice.text}</p>}
        {run && (
          <div key={run.id} className="xc-team-report">
            <div className="xc-team-toolbar">
              <h3 className="xc-team-heading">{runState[run.status]}</h3>
              {run.status === "running" && (
                <Button type="button" variant="outline" disabled={busy} onClick={() => void act("stopTeam")}>
                  停止协作
                </Button>
              )}
              {run.status === "paused" && !run.stale && (
                <Button type="button" disabled={blocked || !ready || !!active} onClick={() => void act("resumeTeam")}>
                  继续协作
                </Button>
              )}
              <Button
                type="button"
                disabled={blocked || run.status === "running"}
                variant="outline"
                onClick={() => void act("exportTeam")}
              >
                导出协作记录
              </Button>
            </div>
            <p className="xc-team-text">{run.goal}</p>
            {run.engineering && (
              <details className="xc-team-record">
                <summary>
                  工程检查 · {run.engineering.demo ? "演练资料" : "本机记录"} · {run.engineering.parts.length} 行 BOM ·{" "}
                  {run.engineering.clashes.length} 对干涉
                </summary>
                <p>
                  检查编号　<code>{run.engineering.id}</code>
                </p>
                <p>
                  工程摘要 SHA-256　<code className="select-all">{run.engineering.digest}</code>
                </p>
                <p>
                  {run.engineering.demo ? "演练资料仅用于验证流程。" : ""}
                  验收仅针对本次工程资料，当前配置的静态检查不代表全行程验证。
                </p>
              </details>
            )}
            {run.reason && <p className="xc-team-caution">{reasons[run.reason]}</p>}
            {run.stale && <p className="xc-team-caution">协作依据已变化。此处保留历史状态，请以当前资料重新发起。</p>}
            {run.sourceRunId && (
              <p>
                关联项目　{run.sourceLabel || "任务回执"} · <code>{run.sourceRunId}</code>
              </p>
            )}
            <p className="xc-team-caption">
              {run.model} · {stamp(run.updatedAt)} 更新
            </p>
            <TeamProgress run={run} />
            <details className="xc-team-record">
              <summary>查看任务编号与知识绑定</summary>
              <p>
                协作编号　<code>{run.id}</code>
              </p>
              <p>创建时间　{stamp(run.createdAt)}</p>
              <p>编队版本　{run.fleetRevision}</p>
              <p>
                知识 SHA-256　<code>{run.knowledgeDigest}</code>
              </p>
              {run.sourceDigest && (
                <p>
                  项目快照 SHA-256　<code>{run.sourceDigest}</code>
                </p>
              )}
            </details>
          </div>
        )}
      </div>
    </details>
  )
}

function taskLabel(task: TeamTask) {
  if (task.error) return reasons[task.error]
  if (!task.output)
    return task.kind === "review"
      ? "复核中"
      : task.kind === "chief"
        ? "验收中"
        : task.version > 1
          ? "原岗整改中"
          : "已领取，交付中"
  const output = task.output
  if (output.kind === "work") return "已交稿"
  if (output.kind === "review") return output.decision === "approve" ? "复核通过" : "退回原岗整改"
  return output.decision === "accept" ? "任务验收通过" : "终审退回"
}

function reviewStatus(run: TeamRun, owner: Specialist) {
  const work = currentTask(run, owner, "work")
  if (!work) return { label: "待领取" }
  if (!work.output) return { label: taskLabel(work) }
  const chief = currentTask(run, "chief", "chief")
  if (
    chief?.output?.kind === "chief" &&
    chief.output.returns.some((r) => r.role === owner) &&
    run.tasks.indexOf(chief) > run.tasks.indexOf(work)
  )
    return { label: "终审退回，待整改", returned: true }
  const review = currentTask(run, owner, "review")
  if (review?.version === work.version) {
    const decision = review.output?.kind === "review" ? review.output.decision : undefined
    return { label: taskLabel(review), approved: decision === "approve", returned: decision === "return" }
  }
  return { label: "已交稿，待复核" }
}

function TeamProgress({ run }: { run: TeamRun }) {
  const rows = specialists.map((owner) => {
    const work = currentTask(run, owner, "work")
    const tasks = run.tasks.filter(
      (t) => t.owner === owner || (t.output?.kind === "chief" && t.output.returns.some((item) => item.role === owner)),
    )
    return { owner, work, status: reviewStatus(run, owner), tasks }
  })
  const chief = run.tasks.filter((t) => t.kind === "chief")
  const recent = chief.at(-1)
  const current = run.tasks.filter((t) => t.endedAt === undefined)
  const passed = rows.filter((r) => r.status.approved).length
  const pending = rows.filter((r) => r.work?.output?.kind === "work" && r.work.output.unresolved.length > 0).length
  return (
    <>
      <div className="xc-team-progress" role="status" aria-atomic="true">
        <span>
          已领取 {rows.filter((r) => r.work).length} / {rows.length} 岗
        </span>
        <span>
          本版复核通过 {passed} / {rows.length} 岗
        </span>
        <span>
          执行中 {current.length} / {maxTeamParallel}
        </span>
        <span>
          累计领取 {run.tasks.length} / {maxTeamCalls}
        </span>
      </div>
      {pending > 0 && <p className="xc-team-caution">{pending} 个岗位的当前稿仍有未决项，须整改后重新复核。</p>}
      {current.length > 0 && (
        <p className="xc-team-caption">
          正在执行　
          {current
            .map((t) =>
              t.kind === "review"
                ? people[t.role] + "复核" + people[t.owner]
                : t.kind === "chief"
                  ? people.chief + "验收"
                  : people[t.role] + (t.version > 1 ? "整改" : "交稿"),
            )
            .join("、")}
        </p>
      )}
      <section className="xc-team-rows" aria-label="六岗交付与复核">
        {rows.map(({ owner, work, status, tasks }) => {
          const peer = reviewerOf[owner]
          return (
            <details className="xc-team-row" key={owner}>
              <summary>
                <span className="xc-team-grid">
                  <strong>
                    {people[owner]} · {jobNames[owner]}
                  </strong>
                  <span className="xc-team-caption">
                    {work ? "第 " + work.version + " 稿 · " : ""}
                    {people[peer]}复核
                  </span>
                  <span className={status.returned ? "xc-team-warn" : undefined}>{status.label}</span>
                </span>
              </summary>
              {!tasks.length ? (
                <p className="xc-team-caption">尚未登记领取记录。</p>
              ) : (
                <ol className="xc-team-log">
                  {[...tasks].reverse().map((task) => (
                    <TaskRecord key={task.id} task={task} forOwner={owner} />
                  ))}
                </ol>
              )}
            </details>
          )
        })}
      </section>
      <section className="xc-team-final" aria-label="统一验收">
        <h4 className="xc-team-heading">{people.chief}统一验收</h4>
        {!recent ? (
          <p>
            {passed === rows.length ? "六岗已通过交叉复核，等待统一验收。" : "待六岗当前稿均通过交叉复核后再送审。"}
          </p>
        ) : (
          <>
            <ol className="xc-team-log">
              <TaskRecord task={recent} />
            </ol>
            {chief.length > 1 && (
              <details className="xc-team-record">
                <summary>查看历次终审 · 另有 {chief.length - 1} 条</summary>
                <ol className="xc-team-log">
                  {chief
                    .slice(0, -1)
                    .reverse()
                    .map((task) => (
                      <TaskRecord key={task.id} task={task} />
                    ))}
                </ol>
              </details>
            )}
          </>
        )}
        <p className="xc-team-caption">验收仅覆盖本次协作资料。实物试验、客户签核与制造放行须另行确认。</p>
      </section>
    </>
  )
}

function TaskRecord({ task, forOwner }: { task: TeamTask; forOwner?: Specialist }) {
  const output = task.output
  const title =
    task.kind === "chief"
      ? people.chief + "第 " + task.version + " 轮终审"
      : "第 " +
        task.version +
        " 稿 · " +
        people[task.role] +
        (task.kind === "review" ? "复核" : task.version > 1 ? "整改" : "交付")
  return (
    <li>
      <p className="font-medium">
        {title} · {taskLabel(task)}
      </p>
      {output?.kind === "work" && (
        <>
          <p className="xc-team-text">{output.deliverable}</p>
          <p className="xc-team-label">依据</p>
          <ul>
            {output.evidence.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
          <p className="xc-team-label">未决项 · {output.unresolved.length}</p>
          {!!output.unresolved.length && (
            <ul>
              {output.unresolved.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
        </>
      )}
      {output && output.kind !== "work" && <p className="xc-team-text">{output.comment}</p>}
      {output?.kind === "chief" && output.returns.length > 0 && (
        <ul>
          {output.returns
            .filter((item) => !forOwner || item.role === forOwner)
            .map((item) => (
              <li key={item.role}>
                退回{people[item.role]} · {item.reason}
              </li>
            ))}
        </ul>
      )}
      <p className="xc-team-caption">
        领取于 {stamp(task.startedAt)}
        {task.endedAt !== undefined ? " · 结束于 " + stamp(task.endedAt) : ""}
      </p>
      <p className="xc-team-caption">
        任务编号　<code>{task.id}</code>
      </p>
    </li>
  )
}
