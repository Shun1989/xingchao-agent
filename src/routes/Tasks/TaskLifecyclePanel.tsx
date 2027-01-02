import type { DvpPlanOption } from "../../../electron/xingchao/team-evidence-dvp-common.ts"
import type {
  TaskLifecycleEvent,
  TaskLifecycleFilter,
  TaskLifecycleRecord,
  TaskMemoryReference,
  MemoryLayer,
} from "./task-lifecycle-model.ts"
import type { TeamResult } from "@/domain/xingchao/actuator-team.ts"
import type { DvpEvidenceDiff, DvpRetestLink, DvpTeamEvidenceSnapshot } from "@/domain/xingchao/team-evidence-dvp.ts"
import type { TeamTaskLaunchResult, TeamTaskProjection } from "@/domain/xingchao/team-task-bridge.ts"

import {
  CheckCircle2Icon,
  CircleDotIcon,
  ClipboardCheckIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  SendIcon,
  UsersRoundIcon,
} from "lucide-react"
import * as React from "react"
import {
  lifecycleProgress,
  lifecycleStatusLabel,
  memoryLayerLabel,
  nextLifecycleActions,
  filterLifecycleTasks,
  taskDvpHistory,
  taskEvidenceChain,
  taskObservation,
} from "./task-lifecycle-model.ts"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

export interface TaskLifecycleCreateInput {
  title: string
  goal: string
  assigneeIds: string[]
  memoryRefs: TaskMemoryReference[]
}

export interface TaskLifecycleActions {
  list(): Promise<TaskLifecycleRecord[]>
  create(input: TaskLifecycleCreateInput): Promise<TaskLifecycleRecord>
  dispatch(id: string, assigneeIds: string[]): Promise<TaskLifecycleRecord>
  startParallel(id: string): Promise<TaskLifecycleRecord>
  submitAssignment(id: string, assignmentId: string, output: string, evidence: string[]): Promise<TaskLifecycleRecord>
  reviewAssignment(
    id: string,
    assignmentId: string,
    decision: "approve" | "return",
    comment: string,
  ): Promise<TaskLifecycleRecord>
  submitReview(id: string): Promise<TaskLifecycleRecord>
  returnForRework(id: string, reason: string): Promise<TaskLifecycleRecord>
  accept(id: string, note: string): Promise<TaskLifecycleRecord>
  launchExperts(id: string, sourceRunId?: string): Promise<TeamTaskLaunchResult>
  syncExperts(id: string): Promise<TeamTaskProjection>
  listExpertBindings(): Promise<TeamTaskProjection[]>
  stopExperts(id: string): Promise<TeamResult>
  resumeExperts(id: string): Promise<TeamResult>
  pauseTask?(id: string): Promise<TaskLifecycleRecord | void>
  takeoverTask?(id: string): Promise<TaskLifecycleRecord | void>
  resumeTask?(id: string): Promise<TaskLifecycleRecord | void>
  stopTask?(id: string): Promise<TaskLifecycleRecord | void>
  approveExecutionStep?(taskId: string, stepId: string): Promise<void>
  rejectExecutionStep?(taskId: string, stepId: string, reason?: string): Promise<void>
  releaseIdleExecution?(taskId: string): Promise<void>
  bindBrowserTask?(taskId: string, sessionId: string): Promise<unknown>
  observe?(id: string): Promise<unknown>
  listDvpPlans(): Promise<DvpPlanOption[]>
  listDvpSnapshots(planId?: string): Promise<DvpTeamEvidenceSnapshot[]>
  bindDvp(taskId: string, planId: string): Promise<DvpTeamEvidenceSnapshot>
  diffDvp(fromId: string | undefined, toId: string): Promise<DvpEvidenceDiff>
  attachDvpRetest(
    snapshotId: string,
    input: Omit<DvpRetestLink, "id" | "planId" | "planVersion" | "dvpItem">,
  ): Promise<DvpTeamEvidenceSnapshot>
  exportDvp(snapshotId: string): Promise<string>
  onChanged?(listener: (event: TaskLifecycleEvent) => void): () => void
}

export interface TaskLifecyclePanelProps {
  actions: TaskLifecycleActions
  open: boolean
  onClose: () => void
}

const filters: TaskLifecycleFilter[] = ["all", "draft", "assigned", "executing", "reviewing", "rework", "accepted"]
const layers: MemoryLayer[] = ["identity", "project", "episodic", "semantic", "procedural"]

const dateTime = (value: number) => new Date(value).toLocaleString("zh-CN", { hour12: false })

function parseMemoryRefs(value: string): TaskMemoryReference[] {
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = /^(identity|project|episodic|semantic|procedural):([^@]+)(?:@(\d+))?$/u.exec(part)
      if (!match) return null
      return { layer: match[1] as MemoryLayer, id: match[2].trim(), revision: Number(match[3] ?? 1) }
    })
    .filter((ref): ref is TaskMemoryReference => ref !== null)
}

function eventLabel(event: TaskLifecycleEvent): string {
  const labels: Record<string, string> = {
    created: "创建任务",
    assigned: "已分派",
    started: "开始并行执行",
    submitted: "提交复核",
    reviewed: "完成复核",
    returned: "退回整改",
    accepted: "统一验收通过",
    "team-bound": "绑定真实 TeamRun",
    "team-synced": "同步 TeamRun 结果",
  }
  return labels[event.action] ?? event.action
}

export function TaskLifecyclePanel({ actions, open, onClose }: TaskLifecyclePanelProps) {
  const [tasks, setTasks] = React.useState<TaskLifecycleRecord[]>([])
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [filter, setFilter] = React.useState<TaskLifecycleFilter>("all")
  const [query, setQuery] = React.useState("")
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [title, setTitle] = React.useState("")
  const [goal, setGoal] = React.useState("")
  const [assignees, setAssignees] = React.useState("")
  const [memoryRefs, setMemoryRefs] = React.useState("")
  const [browserSessionId, setBrowserSessionId] = React.useState("")
  const [reworkReason, setReworkReason] = React.useState("")
  const [acceptNote, setAcceptNote] = React.useState("")
  const [submissionDrafts, setSubmissionDrafts] = React.useState<Record<string, { output: string; evidence: string }>>(
    {},
  )
  const [expertProjections, setExpertProjections] = React.useState<Record<string, TeamTaskProjection>>({})
  const [dvpPlans, setDvpPlans] = React.useState<DvpPlanOption[]>([])
  const [dvpSnapshots, setDvpSnapshots] = React.useState<DvpTeamEvidenceSnapshot[]>([])
  const [selectedPlanId, setSelectedPlanId] = React.useState("")
  const [retestSampleId, setRetestSampleId] = React.useState("")
  const [retestReportId, setRetestReportId] = React.useState("")
  const [retestResult, setRetestResult] = React.useState<"pass" | "fail" | "pending">("pass")
  const [retestNote, setRetestNote] = React.useState("")

  const refresh = React.useCallback(async () => {
    setLoading(true)
    try {
      const [nextTasks, projections, plans, snapshots] = await Promise.all([
        actions.list(),
        actions.listExpertBindings(),
        actions.listDvpPlans(),
        actions.listDvpSnapshots(),
      ])
      const enrichedTasks = actions.observe
        ? await Promise.all(
            nextTasks.map(async (task) => ({ ...task, observability: await actions.observe!(task.id) })),
          )
        : nextTasks
      setTasks(enrichedTasks)
      setExpertProjections(Object.fromEntries(projections.map((projection) => [projection.binding.taskId, projection])))
      setDvpPlans(plans)
      setDvpSnapshots(snapshots)
      setError(null)
    } catch {
      setError("读取任务失败，请重试")
    } finally {
      setLoading(false)
    }
  }, [actions])

  React.useEffect(() => {
    if (!open) return
    void refresh()
    return actions.onChanged?.(() => void refresh())
  }, [actions, open, refresh])

  const visible = React.useMemo(() => filterLifecycleTasks(tasks, filter, query), [filter, query, tasks])
  const selected = visible.find((task) => task.id === selectedId) ?? visible[0]

  const run = async (operation: () => Promise<TaskLifecycleRecord>): Promise<void> => {
    setLoading(true)
    try {
      const updated = await operation()
      setTasks((current) => current.map((task) => (task.id === updated.id ? updated : task)))
      setSelectedId(updated.id)
      setError(null)
    } catch {
      setError("操作未完成，请检查任务状态后重试")
    } finally {
      setLoading(false)
    }
  }

  const create = async (): Promise<void> => {
    if (!title.trim() || !goal.trim()) return
    setLoading(true)
    try {
      const created = await actions.create({
        title: title.trim(),
        goal: goal.trim(),
        assigneeIds: assignees
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
        memoryRefs: parseMemoryRefs(memoryRefs),
      })
      setTasks((current) => [created, ...current])
      setSelectedId(created.id)
      setTitle("")
      setGoal("")
      setAssignees("")
      setMemoryRefs("")
      setError(null)
    } catch {
      setError("创建任务失败，请检查输入")
    } finally {
      setLoading(false)
    }
  }

  const actionButtons = selected ? nextLifecycleActions(selected) : []
  const expertProjection = selected ? expertProjections[selected.id] : undefined
  const evidenceChain = selected ? taskEvidenceChain(selected) : []
  const dvpHistory = selected ? taskDvpHistory(selected) : { snapshots: [], diffs: [] }
  const observation: ReturnType<typeof taskObservation> = selected
    ? taskObservation(selected)
    : {
        events: [],
        resources: [],
        scopes: [],
        approvals: [],
        memoryExplanations: [],
        reminders: [],
      }
  const runObservationAction = async (operation: (() => Promise<TaskLifecycleRecord | void>) | undefined) => {
    if (!selected || !operation) return
    setLoading(true)
    try {
      const updated = await operation()
      if (updated) setTasks((current) => current.map((task) => (task.id === updated.id ? updated : task)))
      await refresh()
      setError(null)
    } catch {
      setError("任务控制操作失败，请刷新后重试")
    } finally {
      setLoading(false)
    }
  }
  const bindBrowserSession = async (): Promise<void> => {
    if (!selected || !actions.bindBrowserTask || !browserSessionId.trim()) return
    setLoading(true)
    try {
      await actions.bindBrowserTask(selected.id, browserSessionId.trim())
      setBrowserSessionId("")
      await refresh()
      setError(null)
    } catch {
      setError("浏览器会话绑定失败，请检查会话编号")
    } finally {
      setLoading(false)
    }
  }
  const linkedDvpSnapshots = selected?.teamRunId
    ? dvpSnapshots.filter((snapshot) => snapshot.teamRunId === selected.teamRunId)
    : dvpSnapshots.filter((snapshot) => snapshot.planId === selectedPlanId)
  const bindDvp = async (): Promise<void> => {
    if (!selected || !selectedPlanId) return
    setLoading(true)
    try {
      const snapshot = await actions.bindDvp(selected.id, selectedPlanId)
      setDvpSnapshots((current) => [...current, snapshot])
      setError(null)
    } catch {
      setError("DVP&R 绑定失败，请先完成 TeamRun 证据回写")
    } finally {
      setLoading(false)
    }
  }
  const exportDvp = async (snapshotId: string): Promise<void> => {
    try {
      const markdown = await actions.exportDvp(snapshotId)
      const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = `DVP-R-TeamRun-${snapshotId.replaceAll(/[^A-Za-z0-9._-]/gu, "_")}.md`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch {
      setError("DVP&R 评审包导出失败")
    }
  }
  const attachRetest = async (snapshotId: string): Promise<void> => {
    if (!retestSampleId.trim() || !retestReportId.trim() || !retestNote.trim()) return
    try {
      const snapshot = await actions.attachDvpRetest(snapshotId, {
        sampleId: retestSampleId.trim(),
        reportId: retestReportId.trim(),
        result: retestResult,
        note: retestNote.trim(),
        at: Date.now(),
      })
      setDvpSnapshots((current) => current.map((item) => (item.id === snapshot.id ? snapshot : item)))
      setRetestNote("")
      setError(null)
    } catch {
      setError("复验结果关联失败")
    }
  }
  const canLaunchExperts = Boolean(
    selected &&
    selected.assignments.length === 6 &&
    selected.status !== "accepted" &&
    !selected.teamRunId &&
    (selected.status === "assigned" || selected.status === "rework"),
  )
  const launchExperts = async (): Promise<void> => {
    if (!selected) return
    setLoading(true)
    try {
      const result = await actions.launchExperts(selected.id)
      if (result.projection) {
        setExpertProjections((current) => ({ ...current, [selected.id]: result.projection! }))
      }
      if (result.result !== "done") setError(`六名专家未启动 · ${result.result}`)
      else await refresh()
    } catch {
      setError("六名专家启动失败，请检查是否已分派完整六岗")
    } finally {
      setLoading(false)
    }
  }
  const submitAssignment = async (assignmentId: string): Promise<void> => {
    if (!selected) return
    const draft = submissionDrafts[assignmentId]
    if (!draft?.output.trim()) return
    await run(() =>
      actions.submitAssignment(
        selected.id,
        assignmentId,
        draft.output.trim(),
        draft.evidence
          .split("\n")
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    )
    setSubmissionDrafts((current) => {
      const next = { ...current }
      delete next[assignmentId]
      return next
    })
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="任务生命周期中心"
      description="连接五层长期记忆，完成创建、分派、并行执行、复核、整改和统一验收。"
      closeLabel="关闭"
      className="h-[min(90vh,64rem)] max-w-6xl"
      contentClassName="flex min-h-0 flex-col overflow-hidden p-0"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
        <section className="rounded-lg border border-border/70 bg-muted/10 p-3">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <CircleDotIcon className="size-4 text-primary" />
            创建任务并绑定记忆
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="任务标题"
              aria-label="任务标题"
            />
            <Input
              value={assignees}
              onChange={(event) => setAssignees(event.target.value)}
              placeholder="执行人 ID，逗号分隔"
              aria-label="执行人 ID"
            />
            <Textarea
              className="md:col-span-2"
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              placeholder="任务目标与验收条件"
              aria-label="任务目标"
            />
            <Input
              className="md:col-span-2"
              value={memoryRefs}
              onChange={(event) => setMemoryRefs(event.target.value)}
              placeholder="记忆引用，例如 project:actuator@3, procedural:review@2"
              aria-label="五层记忆引用"
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {layers.map((layer) => (
              <span key={layer} className="rounded-full border border-border/70 px-2 py-0.5">
                {memoryLayerLabel[layer]}
              </span>
            ))}
            <Button
              type="button"
              size="sm"
              className="ml-auto"
              disabled={loading || !title.trim() || !goal.trim()}
              onClick={() => void create()}
            >
              <SendIcon className="size-4" />
              创建
            </Button>
          </div>
        </section>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="min-w-[16rem] flex-1"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索任务、目标、执行人或记忆"
            aria-label="搜索任务"
          />
          <div className="flex flex-wrap items-center gap-1 rounded-md border border-border/70 p-1">
            {filters.map((value) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant={filter === value ? "default" : "ghost"}
                onClick={() => setFilter(value)}
              >
                {lifecycleStatusLabel[value]}
              </Button>
            ))}
          </div>
          <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => void refresh()}>
            刷新
          </Button>
        </div>

        {error && (
          <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="grid min-h-0 flex-1 gap-3 overflow-hidden md:grid-cols-[minmax(16rem,0.85fr)_minmax(0,1.4fr)]">
          <section className="min-h-0 overflow-y-auto rounded-lg border border-border/70">
            {visible.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">暂无匹配任务。</p>
            ) : (
              <div className="divide-y divide-border/60">
                {visible.map((task) => {
                  const progress = lifecycleProgress(task)
                  return (
                    <button
                      key={task.id}
                      type="button"
                      className={`w-full px-4 py-3 text-left hover:bg-muted/40 ${selected?.id === task.id ? "bg-muted/60" : ""}`}
                      onClick={() => setSelectedId(task.id)}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="line-clamp-2 text-sm font-medium">{task.title}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {lifecycleStatusLabel[task.status]}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{task.goal}</p>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {progress}% ·{" "}
                        {
                          task.assignments.filter(
                            (assignment) => assignment.status === "submitted" || assignment.status === "approved",
                          ).length
                        }
                        /{task.assignments.length} 执行人
                      </p>
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          <section className="min-h-0 overflow-y-auto rounded-lg border border-border/70 bg-muted/10 p-4">
            {!selected ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                选择任务查看生命周期
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 pb-3">
                  <div>
                    <p className="text-xs tracking-wide text-muted-foreground uppercase">任务生命周期</p>
                    <h3 className="mt-1 text-lg font-semibold">{selected.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{selected.goal}</p>
                  </div>
                  <span className="rounded-full bg-muted px-2.5 py-1 text-xs">
                    {lifecycleStatusLabel[selected.status]}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <UsersRoundIcon className="size-3.5" />
                    {selected.assignments.length} 名执行人
                  </span>
                  <span>创建 {dateTime(selected.createdAt)}</span>
                  <span>更新 {dateTime(selected.updatedAt)}</span>
                </div>
                {selected.acceptanceBlockReason && (
                  <div className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="mr-auto text-destructive">最终验收已阻断</strong>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={loading || selected.status !== "reviewing"}
                        onClick={() =>
                          void run(() =>
                            actions.returnForRework(
                              selected.id,
                              selected.acceptanceBlockReason ?? "DVP&R 证据未满足验收条件",
                            ),
                          )
                        }
                      >
                        进入整改
                      </Button>
                    </div>
                    <p className="mt-1 text-xs text-destructive">{selected.acceptanceBlockReason}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      补齐复验或重绑最新 DVP&R 计划后，再重新同步 TeamRun。
                    </p>
                  </div>
                )}
                {(observation.events.length > 0 ||
                  observation.resources.length > 0 ||
                  observation.scopes.length > 0 ||
                  observation.approvals.length > 0 ||
                  observation.workspace ||
                  observation.idleRelease ||
                  observation.blocker ||
                  observation.controlState) && (
                  <section className="mt-4 rounded-lg border border-border/70 bg-muted/10 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="mr-auto text-sm font-semibold">统一任务观测</h4>
                      {observation.controlState && (
                        <span className="rounded-full border border-primary/30 bg-primary/5 px-2 py-1 text-xs">
                          状态 · {observation.controlState}
                        </span>
                      )}
                      {actions.pauseTask && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={
                            loading ||
                            ["paused", "awaiting-user", "stopped", "completed"].includes(observation.controlState ?? "")
                          }
                          onClick={() => void runObservationAction(() => actions.pauseTask!(selected.id))}
                        >
                          暂停
                        </Button>
                      )}
                      {actions.takeoverTask && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={
                            loading ||
                            ["awaiting-user", "stopped", "completed"].includes(observation.controlState ?? "")
                          }
                          onClick={() => void runObservationAction(() => actions.takeoverTask!(selected.id))}
                        >
                          {observation.controlState === "awaiting-user" ? "已接管" : "接管"}
                        </Button>
                      )}
                      {actions.resumeTask && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={loading || !["paused", "awaiting-user"].includes(observation.controlState ?? "")}
                          onClick={() => void runObservationAction(() => actions.resumeTask!(selected.id))}
                        >
                          恢复
                        </Button>
                      )}
                      {actions.stopTask && (
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={loading || ["stopped", "completed"].includes(observation.controlState ?? "")}
                          onClick={() => void runObservationAction(() => actions.stopTask!(selected.id))}
                        >
                          停止
                        </Button>
                      )}
                    </div>
                    {observation.controlState === "awaiting-user" && (
                      <p className="mt-2 rounded-md border border-primary/30 bg-primary/5 px-2 py-1 text-xs text-primary">
                        当前处于人工接管状态，关联 TeamRun 已暂停。完成人工步骤后可点击“恢复”继续执行。
                      </p>
                    )}
                    {observation.blocker && (
                      <p className="mt-2 rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1 text-xs text-destructive">
                        阻断 · {observation.blocker}
                      </p>
                    )}
                    {observation.recoverAction && (
                      <p className="mt-2 text-xs text-primary">恢复动作 · {observation.recoverAction}</p>
                    )}
                    {observation.workspace && (
                      <div className="mt-3 rounded-md border border-primary/20 bg-primary/5 p-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <h5 className="mr-auto font-semibold">浏览器 / 桌面任务空间</h5>
                          <span className="rounded-full border border-border/70 px-2 py-0.5">
                            {observation.workspace.status ?? "已登记"}
                          </span>
                        </div>
                        <p className="mt-1 text-muted-foreground">
                          {observation.workspace.label} · {observation.workspace.kind}
                          {observation.workspace.session ? ` · 会话 ${observation.workspace.session}` : ""}
                        </p>
                        {observation.workspace.lastActivityAt && (
                          <p className="mt-1 text-muted-foreground">
                            最近活动 · {dateTime(observation.workspace.lastActivityAt)}
                          </p>
                        )}
                        {actions.bindBrowserTask && (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <Input
                              className="h-8 min-w-48 flex-1 text-xs"
                              value={browserSessionId}
                              onChange={(event) => setBrowserSessionId(event.target.value)}
                              placeholder="浏览器会话 ID"
                              aria-label="浏览器会话 ID"
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={loading || !browserSessionId.trim()}
                              onClick={() => void bindBrowserSession()}
                            >
                              绑定当前会话
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                    {observation.scopes.length > 0 && (
                      <div className="mt-3">
                        <h5 className="text-xs font-semibold">操作范围</h5>
                        <div className="mt-1 grid gap-2 sm:grid-cols-2">
                          {observation.scopes.map((scope) => (
                            <div
                              key={scope.id}
                              className="rounded-md border border-border/60 bg-background/60 p-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <strong>{scope.action}</strong>
                                <span>{scope.access ?? scope.status ?? "待执行"}</span>
                              </div>
                              {scope.target && <p className="mt-1 text-muted-foreground">目标 · {scope.target}</p>}
                              {scope.summary && <p className="mt-1 text-muted-foreground">{scope.summary}</p>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {observation.approvals.length > 0 && (
                      <div className="mt-3">
                        <div className="flex items-center gap-2">
                          <h5 className="mr-auto text-xs font-semibold">逐步审批</h5>
                          <span className="text-xs text-muted-foreground">
                            {observation.approvals.filter((step) => step.status === "approved").length}/
                            {observation.approvals.length} 已通过
                          </span>
                        </div>
                        <div className="mt-1 space-y-2">
                          {observation.approvals.map((step) => {
                            const pending = step.status === "pending" || step.status === "awaiting-user"
                            return (
                              <div
                                key={step.id}
                                className="rounded-md border border-border/60 bg-background/60 p-2 text-xs"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <strong className="mr-auto">{step.label}</strong>
                                  <span>
                                    {step.required === false ? "可选" : "必需"} · {step.status}
                                  </span>
                                  {pending && actions.approveExecutionStep && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      onClick={() =>
                                        void runObservationAction(() =>
                                          actions.approveExecutionStep!(selected.id, step.id),
                                        )
                                      }
                                    >
                                      允许此步
                                    </Button>
                                  )}
                                  {pending && actions.rejectExecutionStep && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() =>
                                        void runObservationAction(() =>
                                          actions.rejectExecutionStep!(selected.id, step.id, "用户拒绝此步"),
                                        )
                                      }
                                    >
                                      拒绝
                                    </Button>
                                  )}
                                </div>
                                {step.reason && <p className="mt-1 text-muted-foreground">{step.reason}</p>}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}
                    {observation.idleRelease && (
                      <div className="mt-3 rounded-md border border-border/60 bg-background/60 p-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="mr-auto">闲置释放</strong>
                          <span>
                            {observation.idleRelease.enabled ? "已启用" : "未启用"} ·{" "}
                            {observation.idleRelease.state ?? "监测中"}
                          </span>
                          {actions.releaseIdleExecution && observation.idleRelease.state !== "released" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                void runObservationAction(() => actions.releaseIdleExecution!(selected.id))
                              }
                            >
                              释放执行权
                            </Button>
                          )}
                        </div>
                        {observation.idleRelease.timeoutSeconds !== undefined && (
                          <p className="mt-1 text-muted-foreground">
                            超时 · {observation.idleRelease.timeoutSeconds} 秒
                          </p>
                        )}
                        {observation.idleRelease.reason && (
                          <p className="mt-1 text-muted-foreground">{observation.idleRelease.reason}</p>
                        )}
                      </div>
                    )}
                    {observation.resources.length > 0 && (
                      <div className="mt-3">
                        <h5 className="text-xs font-semibold">任务资源</h5>
                        <div className="mt-1 grid gap-2 sm:grid-cols-2">
                          {observation.resources.map((resource) => (
                            <div
                              key={resource.id}
                              className="rounded-md border border-border/60 bg-background/60 p-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <strong>{resource.label}</strong>
                                <span>{resource.status ?? resource.kind}</span>
                              </div>
                              {resource.summary && <p className="mt-1 text-muted-foreground">{resource.summary}</p>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {observation.events.length > 0 && (
                      <div className="mt-3">
                        <h5 className="text-xs font-semibold">统一事件时间线</h5>
                        <ol className="mt-2 space-y-2 border-l border-border pl-3">
                          {observation.events
                            .slice(-12)
                            .reverse()
                            .map((event) => (
                              <li key={event.id} className="relative text-xs">
                                <span className="absolute top-1 -left-[1.05rem] size-1.5 rounded-full bg-primary" />
                                <p className="font-medium">
                                  {event.kind} · {event.status ?? "记录"}
                                </p>
                                <p className="text-muted-foreground">
                                  {event.actor ?? "系统"} · {dateTime(event.at)}
                                  {event.detail ? ` · ${event.detail}` : ""}
                                </p>
                                {event.recoverAction && <p className="text-primary">恢复 · {event.recoverAction}</p>}
                              </li>
                            ))}
                        </ol>
                      </div>
                    )}
                  </section>
                )}
                {selected.memory.length > 0 && (
                  <div className="mt-4">
                    <h4 className="text-sm font-semibold">五层长期记忆引用</h4>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {selected.memory.map((ref) => (
                        <span
                          key={`${ref.layer}:${ref.id}:${ref.revision}`}
                          className="rounded-full border border-border/70 px-2 py-1 text-xs"
                        >
                          {memoryLayerLabel[ref.layer]} · {ref.id} · v{ref.revision}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {(observation.memoryExplanations.length > 0 ||
                  observation.rhythm ||
                  observation.reminders.length > 0 ||
                  observation.relationshipReview ||
                  observation.modelAccess) && (
                  <section className="mt-4 grid gap-3 lg:grid-cols-2">
                    {observation.modelAccess && (
                      <div className="rounded-lg border border-border/70 bg-muted/10 p-3 lg:col-span-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="mr-auto text-sm font-semibold">模型接入与代理</h4>
                          <span className="text-xs text-muted-foreground">
                            {observation.modelAccess.providers.length} 个供应商 ·{" "}
                            {observation.modelAccess.models.length} 个模型 · {observation.modelAccess.agents.length} 个
                            Agent
                          </span>
                        </div>
                        <div className="mt-2 grid gap-2 sm:grid-cols-3">
                          <div className="rounded-md border border-border/60 bg-background/60 p-2 text-xs">
                            <strong>Provider</strong>
                            <div className="mt-1 space-y-1 text-muted-foreground">
                              {observation.modelAccess.providers.slice(0, 4).map((provider) => (
                                <p key={provider.id} className="flex justify-between gap-2">
                                  <span>{provider.label}</span>
                                  <span>{provider.status ?? "unknown"}</span>
                                </p>
                              ))}
                            </div>
                          </div>
                          <div className="rounded-md border border-border/60 bg-background/60 p-2 text-xs">
                            <strong>Model</strong>
                            <div className="mt-1 space-y-1 text-muted-foreground">
                              {observation.modelAccess.models.slice(0, 4).map((model) => (
                                <p key={model.id} className="flex flex-wrap justify-between gap-2">
                                  <span>{model.label}</span>
                                  <span>{model.status ?? "unknown"}</span>
                                </p>
                              ))}
                            </div>
                          </div>
                          <div className="rounded-md border border-border/60 bg-background/60 p-2 text-xs">
                            <strong>Agent / 最近请求</strong>
                            <div className="mt-1 space-y-1 text-muted-foreground">
                              {observation.modelAccess.agents.slice(0, 3).map((agent) => (
                                <p key={agent.id} className="flex justify-between gap-2">
                                  <span>{agent.label}</span>
                                  <span>{agent.mode ?? agent.status ?? "unknown"}</span>
                                </p>
                              ))}
                              {observation.modelAccess.requests.slice(0, 2).map((request) => (
                                <p key={request.id} className="border-t border-border/40 pt-1">
                                  请求 · {request.status}
                                  {request.policyDecision ? ` · ${request.policyDecision}` : ""}
                                </p>
                              ))}
                            </div>
                          </div>
                        </div>
                        {(observation.modelAccess.routes.length > 0 ||
                          observation.modelAccess.quotas.length > 0 ||
                          observation.modelAccess.costs.length > 0 ||
                          observation.modelAccess.prices.length > 0 ||
                          observation.modelAccess.budgets.length > 0 ||
                          observation.modelAccess.settlements.length > 0 ||
                          observation.modelAccess.billingSync ||
                          observation.modelAccess.budgetAlerts.length > 0 ||
                          observation.modelAccess.reconciliation) && (
                          <div className="mt-2 grid gap-2 sm:grid-cols-3">
                            {observation.modelAccess.routes.length > 0 && (
                              <div className="rounded-md border border-border/60 bg-background/60 p-2 text-xs">
                                <strong>路由与故障转移</strong>
                                <div className="mt-1 space-y-1 text-muted-foreground">
                                  {observation.modelAccess.routes
                                    .slice(-4)
                                    .reverse()
                                    .map((route) => (
                                      <div
                                        key={route.id}
                                        className="space-y-1 border-b border-border/40 pb-1 last:border-0"
                                      >
                                        <p className="flex flex-wrap justify-between gap-2">
                                          <span>
                                            {route.status}
                                            {route.fallback ? " · fallback" : ""}
                                            {route.revision !== undefined ? ` · v${route.revision}` : ""}
                                          </span>
                                          <span>{route.at ? dateTime(route.at) : "时间不可用"}</span>
                                        </p>
                                        {(route.requestedModelId || route.selectedModelId) && (
                                          <p>
                                            模型 · {route.requestedModelId ?? "?"} → {route.selectedModelId ?? "未选择"}
                                          </p>
                                        )}
                                        {route.attempts.length > 0 && (
                                          <div className="ml-2 space-y-0.5 border-l border-border/50 pl-2">
                                            {route.attempts.slice(0, 5).map((attempt, index) => (
                                              <p key={`${route.id}-attempt-${index}`}>
                                                尝试 {index + 1} · {attempt.status}
                                                {attempt.providerId ? ` · ${attempt.providerId}` : ""}
                                                {attempt.reason ? ` · ${attempt.reason}` : ""}
                                              </p>
                                            ))}
                                          </div>
                                        )}
                                        {route.budgetBlockReason && (
                                          <p className="text-destructive">预算门禁 · {route.budgetBlockReason}</p>
                                        )}
                                        {route.reason && <p>路由原因 · {route.reason}</p>}
                                      </div>
                                    ))}
                                </div>
                              </div>
                            )}
                            {observation.modelAccess.quotas.length > 0 && (
                              <div className="rounded-md border border-border/60 bg-background/60 p-2 text-xs">
                                <strong>额度状态</strong>
                                <div className="mt-1 space-y-1 text-muted-foreground">
                                  {observation.modelAccess.quotas.slice(0, 4).map((quota) => (
                                    <p key={quota.id} className="flex justify-between gap-2">
                                      <span>{quota.providerId ?? quota.id}</span>
                                      <span>
                                        {quota.remaining !== undefined && quota.limit !== undefined
                                          ? `${quota.remaining}/${quota.limit}`
                                          : quota.status}
                                      </span>
                                    </p>
                                  ))}
                                </div>
                              </div>
                            )}
                            {observation.modelAccess.costs.length > 0 && (
                              <div className="rounded-md border border-border/60 bg-background/60 p-2 text-xs">
                                <strong>Token 用量与成本</strong>
                                <div className="mt-1 space-y-1 text-muted-foreground">
                                  {observation.modelAccess.costs.slice(0, 4).map((cost) => (
                                    <p key={cost.id} className="flex justify-between gap-2">
                                      <span>
                                        {cost.modelId ?? cost.providerId ?? cost.id}
                                        {cost.inputTokens !== undefined || cost.outputTokens !== undefined
                                          ? ` · in ${cost.inputTokens ?? "?"} / out ${cost.outputTokens ?? "?"}`
                                          : " · token unavailable"}
                                        {cost.settlementStatus ? ` · ${cost.settlementStatus}` : " · unavailable"}
                                        {cost.usageQuality ? ` · ${cost.usageQuality}` : ""}
                                      </span>
                                      <span>
                                        {cost.amount !== undefined
                                          ? `${cost.amount}${cost.currency ? ` ${cost.currency}` : ""}`
                                          : cost.units !== undefined
                                            ? `${cost.units} units`
                                            : "已记录"}
                                      </span>
                                    </p>
                                  ))}
                                </div>
                              </div>
                            )}
                            {observation.modelAccess.prices.length > 0 && (
                              <div className="rounded-md border border-border/60 bg-background/60 p-2 text-xs">
                                <strong>价格版本</strong>
                                <div className="mt-1 space-y-1 text-muted-foreground">
                                  {observation.modelAccess.prices.slice(0, 4).map((price) => (
                                    <p key={price.id} className="flex justify-between gap-2">
                                      <span>{price.modelId ?? price.providerId ?? price.id}</span>
                                      <span>
                                        {price.version ?? "unavailable"}
                                        {price.status ? ` · ${price.status}` : " · unavailable"}
                                        {price.currency ? ` · ${price.currency}` : ""}
                                      </span>
                                    </p>
                                  ))}
                                </div>
                              </div>
                            )}
                            {observation.modelAccess.budgets.length > 0 && (
                              <div className="rounded-md border border-border/60 bg-background/60 p-2 text-xs">
                                <strong>额度预算</strong>
                                <div className="mt-1 space-y-1 text-muted-foreground">
                                  {observation.modelAccess.budgets.slice(0, 4).map((budget) => (
                                    <p key={budget.id} className="flex justify-between gap-2">
                                      <span>{budget.providerId ?? budget.id}</span>
                                      <span>
                                        {budget.remaining !== undefined
                                          ? `${budget.remaining}${budget.limit !== undefined ? `/${budget.limit}` : ""}`
                                          : (budget.status ?? "unavailable")}
                                        {budget.currency ? ` ${budget.currency}` : ""}
                                        {budget.status ? ` · ${budget.status}` : ""}
                                      </span>
                                    </p>
                                  ))}
                                </div>
                              </div>
                            )}
                            {observation.modelAccess.settlements.length > 0 && (
                              <div className="rounded-md border border-border/60 bg-background/60 p-2 text-xs">
                                <strong>成本结算</strong>
                                <div className="mt-1 space-y-1 text-muted-foreground">
                                  {observation.modelAccess.settlements.slice(0, 4).map((settlement) => (
                                    <p key={settlement.id} className="flex justify-between gap-2">
                                      <span>{settlement.modelId ?? settlement.providerId ?? settlement.id}</span>
                                      <span>
                                        {settlement.amount !== undefined
                                          ? `${settlement.amount}${settlement.currency ? ` ${settlement.currency}` : ""}`
                                          : settlement.status}
                                        {settlement.status ? ` · ${settlement.status}` : ""}
                                      </span>
                                    </p>
                                  ))}
                                </div>
                              </div>
                            )}
                            {observation.modelAccess.billingSync && (
                              <div className="rounded-md border border-border/60 bg-background/60 p-2 text-xs">
                                <strong>账单同步</strong>
                                <div className="mt-1 space-y-1 text-muted-foreground">
                                  <p className="flex justify-between gap-2">
                                    <span>状态</span>
                                    <span>{observation.modelAccess.billingSync.status}</span>
                                  </p>
                                  <p className="flex justify-between gap-2">
                                    <span>来源</span>
                                    <span>{observation.modelAccess.billingSync.source ?? "unavailable"}</span>
                                  </p>
                                  <p className="flex justify-between gap-2">
                                    <span>记录</span>
                                    <span>{observation.modelAccess.billingSync.recordCount ?? "unavailable"}</span>
                                  </p>
                                  {observation.modelAccess.billingSync.at && (
                                    <p>最近同步 · {dateTime(observation.modelAccess.billingSync.at)}</p>
                                  )}
                                  {observation.modelAccess.billingSync.message && (
                                    <p>{observation.modelAccess.billingSync.message}</p>
                                  )}
                                </div>
                              </div>
                            )}
                            {(observation.modelAccess.budgetAlerts.length > 0 ||
                              observation.modelAccess.budgets.length > 0) && (
                              <div className="rounded-md border border-border/60 bg-background/60 p-2 text-xs">
                                <strong>预算预警</strong>
                                {observation.modelAccess.budgetAlerts.length === 0 ? (
                                  <p className="mt-1 text-muted-foreground">当前没有预算预警</p>
                                ) : (
                                  <div className="mt-1 space-y-1 text-muted-foreground">
                                    {observation.modelAccess.budgetAlerts.slice(0, 4).map((alert) => (
                                      <p key={alert.id} className="flex justify-between gap-2">
                                        <span>
                                          {alert.providerId ?? alert.modelId ?? alert.id}
                                          {alert.scope ? ` · ${alert.scope}` : ""}
                                        </span>
                                        <span>
                                          {alert.severity ?? alert.status ?? "warning"}
                                          {alert.reason ? ` · ${alert.reason}` : ""}
                                        </span>
                                      </p>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                            {observation.modelAccess.reconciliation && (
                              <div className="rounded-md border border-border/60 bg-background/60 p-2 text-xs">
                                <strong>成本对账</strong>
                                <div className="mt-1 space-y-1 text-muted-foreground">
                                  <p className="flex justify-between gap-2">
                                    <span>状态</span>
                                    <span>{observation.modelAccess.reconciliation.status}</span>
                                  </p>
                                  <p className="flex justify-between gap-2">
                                    <span>用量 / 结算</span>
                                    <span>
                                      {observation.modelAccess.reconciliation.usageCount ?? "?"} /{" "}
                                      {observation.modelAccess.reconciliation.settlementCount ?? "?"}
                                    </span>
                                  </p>
                                  {(observation.modelAccess.reconciliation.unsettledCount ?? 0) > 0 && (
                                    <p>待结算 · {observation.modelAccess.reconciliation.unsettledCount}</p>
                                  )}
                                  {(observation.modelAccess.reconciliation.estimatedCount ?? 0) > 0 && (
                                    <p>估算 · {observation.modelAccess.reconciliation.estimatedCount}</p>
                                  )}
                                  {(observation.modelAccess.reconciliation.rejectedCount ?? 0) > 0 && (
                                    <p>拒绝 · {observation.modelAccess.reconciliation.rejectedCount}</p>
                                  )}
                                  {observation.modelAccess.reconciliation.message && (
                                    <p>{observation.modelAccess.reconciliation.message}</p>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                    {observation.memoryExplanations.length > 0 && (
                      <div className="rounded-lg border border-border/70 bg-muted/10 p-3">
                        <h4 className="text-sm font-semibold">记忆引用解释</h4>
                        <div className="mt-2 space-y-2">
                          {observation.memoryExplanations.map((item) => (
                            <div
                              key={item.id}
                              className="rounded-md border border-border/60 bg-background/60 p-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <strong className="mr-auto">{item.label}</strong>
                                <span className="text-muted-foreground">
                                  {item.layer}
                                  {item.revision ? ` · v${item.revision}` : ""}
                                </span>
                              </div>
                              <p className="mt-1 text-muted-foreground">为什么引用 · {item.why}</p>
                              {item.impact && <p className="mt-1 text-muted-foreground">影响范围 · {item.impact}</p>}
                              {item.scope && <p className="mt-1 text-muted-foreground">允许影响 · {item.scope}</p>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {observation.rhythm && (
                      <div className="rounded-lg border border-border/70 bg-muted/10 p-3">
                        <div className="flex items-center gap-2">
                          <h4 className="mr-auto text-sm font-semibold">项目节奏</h4>
                          <span className="rounded-full border border-border/70 px-2 py-0.5 text-xs">
                            {observation.rhythm.status}
                          </span>
                        </div>
                        {observation.rhythm.summary && (
                          <p className="mt-2 text-xs text-muted-foreground">{observation.rhythm.summary}</p>
                        )}
                        {observation.rhythm.nextAt && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            下一节点 · {dateTime(observation.rhythm.nextAt)}
                          </p>
                        )}
                        {observation.rhythm.items.length > 0 && (
                          <ul className="mt-2 space-y-1 text-xs">
                            {observation.rhythm.items.slice(0, 5).map((item) => (
                              <li key={item.id} className="flex flex-wrap gap-2">
                                <strong>{item.label}</strong>
                                <span className="text-muted-foreground">
                                  {item.status ?? "待处理"}
                                  {item.owner ? ` · ${item.owner}` : ""}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                    {observation.reminders.length > 0 && (
                      <div className="rounded-lg border border-border/70 bg-muted/10 p-3">
                        <h4 className="text-sm font-semibold">主动提醒 · 待办</h4>
                        <div className="mt-2 space-y-2">
                          {observation.reminders.slice(0, 5).map((item) => (
                            <div
                              key={item.id}
                              className="rounded-md border border-border/60 bg-background/60 p-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <strong className="mr-auto">{item.title}</strong>
                                <span>{item.status}</span>
                              </div>
                              {item.reason && <p className="mt-1 text-muted-foreground">原因 · {item.reason}</p>}
                              {item.action && <p className="mt-1 text-primary">下一步 · {item.action}</p>}
                              {item.dueAt && (
                                <p className="mt-1 text-muted-foreground">截止 · {dateTime(item.dueAt)}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {observation.relationshipReview && (
                      <div className="rounded-lg border border-border/70 bg-muted/10 p-3">
                        <div className="flex items-center gap-2">
                          <h4 className="mr-auto text-sm font-semibold">关系回顾</h4>
                          <span className="text-xs text-muted-foreground">{observation.relationshipReview.period}</span>
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">{observation.relationshipReview.summary}</p>
                        {observation.relationshipReview.completed.length > 0 && (
                          <p className="mt-2 text-xs">
                            已完成 · {observation.relationshipReview.completed.slice(0, 3).join("、")}
                          </p>
                        )}
                        {observation.relationshipReview.open.length > 0 && (
                          <p className="mt-1 text-xs text-destructive">
                            未决 · {observation.relationshipReview.open.slice(0, 3).join("、")}
                          </p>
                        )}
                        {observation.relationshipReview.changes.length > 0 && (
                          <p className="mt-1 text-xs text-primary">
                            变化 · {observation.relationshipReview.changes.slice(0, 3).join("、")}
                          </p>
                        )}
                        {observation.relationshipReview.sourceCount !== undefined && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            来源 {observation.relationshipReview.sourceCount} 条，可回到时间线核对
                          </p>
                        )}
                      </div>
                    )}
                  </section>
                )}
                {(canLaunchExperts || expertProjection) && (
                  <div className="mt-4 rounded-lg border border-primary/30 bg-primary/5 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="mr-auto text-sm font-semibold">六名执行器专家真实协作</h4>
                      {canLaunchExperts && (
                        <Button type="button" size="sm" disabled={loading} onClick={() => void launchExperts()}>
                          <PlayIcon className="size-4" />
                          启动六岗领取
                        </Button>
                      )}
                      {expertProjection?.teamStatus === "running" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={loading}
                          onClick={async () => {
                            if (!selected) return
                            setLoading(true)
                            try {
                              await actions.stopExperts(selected.id)
                              await refresh()
                            } finally {
                              setLoading(false)
                            }
                          }}
                        >
                          <PauseIcon className="size-4" />
                          停止
                        </Button>
                      )}
                      {expertProjection?.teamStatus === "paused" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={loading}
                          onClick={async () => {
                            if (!selected) return
                            setLoading(true)
                            try {
                              await actions.resumeExperts(selected.id)
                              await refresh()
                            } finally {
                              setLoading(false)
                            }
                          }}
                        >
                          <PlayIcon className="size-4" />
                          继续
                        </Button>
                      )}
                    </div>
                    {expertProjection && (
                      <>
                        <p className="mt-2 text-xs text-muted-foreground">
                          TeamRun {expertProjection.binding.teamRunId} · {expertProjection.stage} · 已领取{" "}
                          {expertProjection.claimedCount} 项 · 完成 {expertProjection.completedCount} 项 · 复核{" "}
                          {expertProjection.reviewCount} 项 · 退回 {expertProjection.returnedCount} 项
                        </p>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {expertProjection.expertProgress.map((expert) => (
                            <div
                              key={expert.specialist}
                              className="rounded-md border border-border/60 bg-background/60 p-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span>{expert.specialist}</span>
                                <span className="text-muted-foreground">{expert.workStatus}</span>
                              </div>
                              <p className="mt-1 text-muted-foreground">
                                稿次 v{expert.workVersion ?? 0} · 复核 {expert.reviewDecision ?? "等待"}
                              </p>
                            </div>
                          ))}
                        </div>
                        {expertProjection.chiefComment && (
                          <p className="mt-2 text-xs text-muted-foreground">澜汐 · {expertProjection.chiefComment}</p>
                        )}
                      </>
                    )}
                  </div>
                )}
                {evidenceChain.length > 0 && (
                  <section className="mt-4 rounded-lg border border-border/70 bg-background/50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold">逐项回写与证据链</h4>
                      <span className="text-xs text-muted-foreground">{evidenceChain.length} 条版本记录</span>
                    </div>
                    <div className="mt-2 space-y-2">
                      {evidenceChain.map((entry) => (
                        <details
                          key={`${entry.id}:${entry.version ?? 0}:${entry.kind}`}
                          className="rounded-md border border-border/60 bg-background/60 p-2"
                        >
                          <summary className="cursor-pointer text-xs">
                            <span className="font-semibold">{entry.owner ?? "系统"}</span>
                            <span className="mx-1 text-muted-foreground">·</span>
                            <span>{entry.kind}</span>
                            {entry.version !== undefined && (
                              <span className="ml-1 text-muted-foreground">v{entry.version}</span>
                            )}
                            {entry.status && (
                              <span className="ml-2 rounded-full bg-muted px-1.5 py-0.5">{entry.status}</span>
                            )}
                          </summary>
                          <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                            <p>TeamTask ID · {entry.id}</p>
                            {entry.at !== undefined && <p>时间 · {dateTime(entry.at)}</p>}
                            {entry.inputDigest && <p className="break-all">inputDigest · {entry.inputDigest}</p>}
                            {entry.resultDigest && <p className="break-all">resultDigest · {entry.resultDigest}</p>}
                            {entry.output && (
                              <p className="whitespace-pre-wrap text-foreground">交付 · {entry.output}</p>
                            )}
                            {entry.comment && <p className="whitespace-pre-wrap">意见 · {entry.comment}</p>}
                            {entry.evidence.length > 0 && (
                              <ul className="list-disc space-y-0.5 pl-4">
                                {entry.evidence.map((item, index) => (
                                  <li key={`${entry.id}:evidence:${index}`}>{item}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </details>
                      ))}
                    </div>
                  </section>
                )}
                <section className="mt-4 rounded-lg border border-primary/30 bg-primary/5 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="mr-auto text-sm font-semibold">DVP&R 版本回放与复验闭环</h4>
                    <select
                      className="rounded-md border border-input bg-background px-2 py-1 text-xs"
                      value={selectedPlanId}
                      onChange={(event) => setSelectedPlanId(event.target.value)}
                      aria-label="选择 DVP&R 计划"
                    >
                      <option value="">选择计划绑定 TeamRun 证据</option>
                      {dvpPlans.map((plan) => (
                        <option key={plan.id} value={plan.id}>
                          {plan.id} · P{plan.planVersion}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      disabled={loading || !selected || !selectedPlanId}
                      onClick={() => void bindDvp()}
                    >
                      绑定当前证据
                    </Button>
                  </div>
                  {linkedDvpSnapshots.length > 0 && (
                    <div className="mt-2 space-y-2">
                      <div className="grid gap-2 rounded-md border border-border/60 bg-background/60 p-2 md:grid-cols-[1fr_1fr_auto_2fr_auto]">
                        <Input
                          value={retestSampleId}
                          onChange={(event) => setRetestSampleId(event.target.value)}
                          placeholder="样件编号"
                          aria-label="复验样件编号"
                        />
                        <Input
                          value={retestReportId}
                          onChange={(event) => setRetestReportId(event.target.value)}
                          placeholder="复验报告编号"
                          aria-label="复验报告编号"
                        />
                        <select
                          className="rounded-md border border-input bg-background px-2 text-xs"
                          value={retestResult}
                          onChange={(event) => setRetestResult(event.target.value as typeof retestResult)}
                          aria-label="复验结果"
                        >
                          <option value="pass">通过</option>
                          <option value="fail">失败</option>
                          <option value="pending">待复核</option>
                        </select>
                        <Input
                          value={retestNote}
                          onChange={(event) => setRetestNote(event.target.value)}
                          placeholder="复验说明"
                          aria-label="复验说明"
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={!retestSampleId.trim() || !retestReportId.trim() || !retestNote.trim()}
                          onClick={() => void attachRetest(linkedDvpSnapshots[0]!.id)}
                        >
                          关联复验
                        </Button>
                      </div>
                      {[...linkedDvpSnapshots]
                        .sort((left, right) => right.capturedAt - left.capturedAt)
                        .map((snapshot, index, all) => {
                          const previous = all[index + 1]
                          return (
                            <details
                              key={snapshot.id}
                              className="rounded-md border border-border/60 bg-background/60 p-2"
                            >
                              <summary className="cursor-pointer text-xs">
                                <span className="font-semibold">{snapshot.dvpItem}</span> · P{snapshot.planVersion} ·{" "}
                                {snapshot.links.length} 条 TeamTask · {snapshot.retests.length} 条复验
                              </summary>
                              <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                                <p>快照 ID · {snapshot.id}</p>
                                <p>
                                  TeamRun · {snapshot.teamRunId} · 捕获 {dateTime(snapshot.capturedAt)}
                                </p>
                                {previous && (
                                  <p>
                                    差异 · 新增{" "}
                                    {
                                      snapshot.links.filter((item) => !previous.links.some((old) => old.id === item.id))
                                        .length
                                    }{" "}
                                    · 版本可回放
                                  </p>
                                )}
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void exportDvp(snapshot.id)}
                                >
                                  导出评审包 Markdown
                                </Button>
                              </div>
                            </details>
                          )
                        })}
                    </div>
                  )}
                </section>
                {dvpHistory.snapshots.length > 0 && (
                  <section className="mt-4 rounded-lg border border-primary/30 bg-primary/5 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold">DVP&R 版本回放与复验闭环</h4>
                      <span className="text-xs text-muted-foreground">{dvpHistory.snapshots.length} 个计划快照</span>
                    </div>
                    <div className="mt-2 space-y-2">
                      {[...dvpHistory.snapshots]
                        .sort((left, right) => right.capturedAt - left.capturedAt)
                        .map((snapshot) => {
                          const diff = dvpHistory.diffs.find((item) => item.toId === snapshot.id)
                          return (
                            <details
                              key={snapshot.id}
                              className="rounded-md border border-border/60 bg-background/60 p-2"
                            >
                              <summary className="cursor-pointer text-xs">
                                <span className="font-semibold">DVP&R {snapshot.dvpItem}</span>
                                <span className="mx-1 text-muted-foreground">·</span>
                                <span>计划 v{snapshot.planVersion}</span>
                                <span className="ml-2 text-muted-foreground">{snapshot.links.length} 条 TeamTask</span>
                              </summary>
                              <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                                <p>快照 ID · {snapshot.id}</p>
                                <p>
                                  计划 ID · {snapshot.planId} · TeamRun · {snapshot.teamRunId}
                                </p>
                                <p>
                                  捕获时间 · {dateTime(snapshot.capturedAt)} · 复验 {snapshot.retests.length} 条
                                </p>
                                {diff && (
                                  <p>
                                    版本差异 · 新增 {diff.added.length} · 变更 {diff.changed.length} · 移除{" "}
                                    {diff.removed.length} · 新复验 {diff.retestsAdded.length}
                                  </p>
                                )}
                                {snapshot.retests.length > 0 && (
                                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                                    {snapshot.retests.map((retest) => (
                                      <li key={retest.id}>
                                        {retest.sampleId} · {retest.reportId} · {retest.result} · {retest.note}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            </details>
                          )
                        })}
                    </div>
                  </section>
                )}
                <div className="mt-4">
                  <h4 className="text-sm font-semibold">执行分派与成果</h4>
                  <div className="mt-2 space-y-2">
                    {selected.assignments.map((assignment) => {
                      const draft = submissionDrafts[assignment.id] ?? { output: "", evidence: "" }
                      return (
                        <div key={assignment.id} className="rounded-md border border-border/70 bg-background/60 p-3">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <strong>{assignment.workerId}</strong>
                            <span className="text-muted-foreground">{assignment.title}</span>
                            <span className="ml-auto rounded-full bg-muted px-2 py-0.5">{assignment.status}</span>
                          </div>
                          {assignment.status === "running" ? (
                            <div className="mt-2 space-y-2">
                              <Textarea
                                value={draft.output}
                                onChange={(event) =>
                                  setSubmissionDrafts((current) => ({
                                    ...current,
                                    [assignment.id]: { ...draft, output: event.target.value },
                                  }))
                                }
                                placeholder="填写该执行人的可复核成果"
                                aria-label={`${assignment.workerId} 成果`}
                              />
                              <Textarea
                                value={draft.evidence}
                                onChange={(event) =>
                                  setSubmissionDrafts((current) => ({
                                    ...current,
                                    [assignment.id]: { ...draft, evidence: event.target.value },
                                  }))
                                }
                                placeholder="每行一条依据、文件或可复算记录"
                                aria-label={`${assignment.workerId} 证据`}
                              />
                              <Button
                                type="button"
                                size="sm"
                                disabled={loading || !draft.output.trim()}
                                onClick={() => void submitAssignment(assignment.id)}
                              >
                                提交成果
                              </Button>
                            </div>
                          ) : assignment.output ? (
                            <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                              <p className="whitespace-pre-wrap text-foreground">{assignment.output}</p>
                              {assignment.evidence?.map((item) => (
                                <p key={item}>依据 · {item}</p>
                              ))}
                              {assignment.reviewComment && <p>复核 · {assignment.reviewComment}</p>}
                              {assignment.status === "submitted" && selected.status === "reviewing" && (
                                <Button
                                  type="button"
                                  size="sm"
                                  className="mt-2"
                                  disabled={loading}
                                  onClick={() =>
                                    void run(() =>
                                      actions.reviewAssignment(
                                        selected.id,
                                        assignment.id,
                                        "approve",
                                        acceptNote.trim() || "复核通过",
                                      ),
                                    )
                                  }
                                >
                                  通过复核
                                </Button>
                              )}
                            </div>
                          ) : null}
                        </div>
                      )
                    })}
                    {selected.assignments.length === 0 && (
                      <p className="text-xs text-muted-foreground">
                        尚未分派执行人。创建时填写执行人 ID 后再点击分派。
                      </p>
                    )}
                  </div>
                </div>
                {selected.status === "rework" && (
                  <Textarea
                    className="mt-4"
                    value={reworkReason}
                    onChange={(event) => setReworkReason(event.target.value)}
                    placeholder="整改要求"
                    aria-label="整改要求"
                  />
                )}
                {selected.status === "reviewing" && (
                  <Textarea
                    className="mt-4"
                    value={acceptNote}
                    onChange={(event) => setAcceptNote(event.target.value)}
                    placeholder="统一验收结论"
                    aria-label="统一验收结论"
                  />
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  {actionButtons.includes("dispatch") && (
                    <Button
                      size="sm"
                      onClick={() =>
                        void run(() =>
                          actions.dispatch(
                            selected.id,
                            selected.assignments.map((assignment) => assignment.workerId),
                          ),
                        )
                      }
                    >
                      <SendIcon className="size-4" />
                      分派
                    </Button>
                  )}
                  {actionButtons.includes("startParallel") && (
                    <Button size="sm" onClick={() => void run(() => actions.startParallel(selected.id))}>
                      <PlayIcon className="size-4" />
                      并行执行
                    </Button>
                  )}
                  {actionButtons.includes("submitReview") && (
                    <Button size="sm" onClick={() => void run(() => actions.submitReview(selected.id))}>
                      <ClipboardCheckIcon className="size-4" />
                      提交复核
                    </Button>
                  )}
                  {actionButtons.includes("returnForRework") && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!reworkReason.trim()}
                      onClick={() => void run(() => actions.returnForRework(selected.id, reworkReason.trim()))}
                    >
                      <RotateCcwIcon className="size-4" />
                      退回整改
                    </Button>
                  )}
                  {actionButtons.includes("accept") && (
                    <Button size="sm" onClick={() => void run(() => actions.accept(selected.id, acceptNote.trim()))}>
                      <CheckCircle2Icon className="size-4" />
                      统一验收
                    </Button>
                  )}
                </div>
                <div className="mt-5">
                  <h4 className="text-sm font-semibold">审计事件</h4>
                  <ol className="mt-3 space-y-3 border-l border-border pl-4">
                    {[...selected.events]
                      .sort((a, b) => b.at - a.at)
                      .map((event, index) => (
                        <li key={`${event.at}:${event.action}:${index}`} className="relative">
                          <span className="absolute top-1 -left-[1.3rem] size-2 rounded-full bg-primary" />
                          <p className="text-sm font-medium">{eventLabel(event)}</p>
                          <p className="text-xs text-muted-foreground">
                            {event.actor}
                            {event.details ? ` · ${event.details}` : ""} · {dateTime(event.at)}
                          </p>
                        </li>
                      ))}
                  </ol>
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </Dialog>
  )
}
