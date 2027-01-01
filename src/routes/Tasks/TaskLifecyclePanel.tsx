import type {
  TaskLifecycleEvent,
  TaskLifecycleFilter,
  TaskLifecycleRecord,
  TaskMemoryReference,
  MemoryLayer,
} from "./task-lifecycle-model.ts"
import type { TeamResult } from "@/domain/xingchao/actuator-team.ts"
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
  taskEvidenceChain,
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
  const [reworkReason, setReworkReason] = React.useState("")
  const [acceptNote, setAcceptNote] = React.useState("")
  const [submissionDrafts, setSubmissionDrafts] = React.useState<Record<string, { output: string; evidence: string }>>(
    {},
  )
  const [expertProjections, setExpertProjections] = React.useState<Record<string, TeamTaskProjection>>({})

  const refresh = React.useCallback(async () => {
    setLoading(true)
    try {
      const [nextTasks, projections] = await Promise.all([actions.list(), actions.listExpertBindings()])
      setTasks(nextTasks)
      setExpertProjections(Object.fromEntries(projections.map((projection) => [projection.binding.taskId, projection])))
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
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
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
                      <p className="mt-1 text-[11px] text-muted-foreground">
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
                      <span className="text-[11px] text-muted-foreground">{evidenceChain.length} 条版本记录</span>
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
                          <div className="mt-2 space-y-1 text-[11px] text-muted-foreground">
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
