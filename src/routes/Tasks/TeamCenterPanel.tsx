import type { ConnectionClientService } from "../../../electron/ipc/connection.ts"
import type { MissionRunService, MissionRunSummary } from "../../../electron/xingchao/mission-common.ts"
import type { TeamCenterFilter } from "./team-center-model.ts"
import type { Specialist, TeamRun, TeamTask } from "@/domain/xingchao/actuator-team.ts"

import {
  DownloadIcon,
  PauseIcon,
  PlayIcon,
  RefreshCwIcon,
  SearchIcon,
  UsersRoundIcon,
  WorkflowIcon,
} from "lucide-react"
import * as React from "react"
import { buildTeamCenterItems, filterTeamCenterItems } from "./team-center-model.ts"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { jobNames, people, reviewerOf, specialists } from "@/domain/xingchao/actuator-team.ts"

interface TeamCenterPanelProps {
  service: ConnectionClientService<MissionRunService>
  open: boolean
  onClose: () => void
  onOpenLifecycle?: () => void
}

const statusLabel: Record<string, string> = {
  all: "全部",
  blocked: "待处理",
  completed: "已完成",
  paused: "已暂停",
  running: "运行中",
}

const dateTime = (value: number) => new Date(value).toLocaleString("zh-CN", { hour12: false })

function latestWork(run: TeamRun, role: Specialist): TeamTask | undefined {
  return run.tasks.findLast((task) => task.kind === "work" && task.owner === role)
}

function latestReview(run: TeamRun, role: Specialist): TeamTask | undefined {
  return run.tasks.findLast((task) => task.kind === "review" && task.role === role)
}

function taskPhase(task: TeamTask | undefined): string {
  if (!task) return "未领取"
  if (task.error) return `阻断 · ${task.error}`
  if (task.endedAt === undefined) return "执行中"
  if (!task.output) return "已结束"
  if (task.kind === "work" && task.output.kind === "work")
    return task.version > 1 ? `整改稿 v${task.version}` : "已交稿"
  if (task.kind === "review" && task.output.kind === "review")
    return task.output.decision === "approve" ? "复核通过" : "退回整改"
  if (task.kind === "chief" && task.output.kind === "chief")
    return task.output.decision === "accept" ? "澜汐已验收" : "澜汐已退回"
  return "已结束"
}

function outputSummary(task: TeamTask | undefined): string | undefined {
  if (!task?.output) return undefined
  if (task.output.kind === "work") return task.output.deliverable.slice(0, 180)
  return task.output.comment.slice(0, 180)
}

export function TeamCenterPanel({ service, open, onClose, onOpenLifecycle }: TeamCenterPanelProps) {
  const [missions, setMissions] = React.useState<MissionRunSummary[]>([])
  const [teams, setTeams] = React.useState<TeamRun[]>([])
  const [filter, setFilter] = React.useState<TeamCenterFilter>("all")
  const [query, setQuery] = React.useState("")
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState(false)
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [acting, setActing] = React.useState<string | null>(null)
  const [notice, setNotice] = React.useState<string | null>(null)

  const refresh = React.useCallback(async () => {
    setLoading(true)
    try {
      const [nextMissions, nextTeams] = await Promise.all([service.invoke("list"), service.invoke("listTeams")])
      setMissions(nextMissions)
      setTeams(nextTeams)
      setError(false)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [service])

  React.useEffect(() => {
    if (!open) return
    void refresh()
    const offMission = service.serverEvents.on("missionRunChanged", () => void refresh())
    const offTeams = service.serverEvents.on("teamsChanged", () => void refresh())
    return () => {
      offMission()
      offTeams()
    }
  }, [open, refresh, service])

  const items = React.useMemo(
    () => filterTeamCenterItems(buildTeamCenterItems(missions, teams), filter, query),
    [filter, missions, query, teams],
  )
  const selected = items.find((item) => item.id === selectedId) ?? items[0]
  const selectedTeam = selected?.kind === "team" ? teams.find((run) => run.id === selected.id) : undefined
  const runningCount = items.filter((item) => item.status === "running").length

  const actOnTeam = async (action: "resumeTeam" | "stopTeam" | "exportTeam"): Promise<void> => {
    if (!selectedTeam) return
    setActing(action)
    setNotice(null)
    try {
      const result = await service.invoke(action, selectedTeam.id)
      setNotice(
        result === "done"
          ? action === "exportTeam"
            ? "协作记录已导出。"
            : action === "stopTeam"
              ? "已提交停止请求。"
              : "已提交继续请求。"
          : `操作未完成 · ${result}`,
      )
      await refresh()
    } catch {
      setNotice("操作失败，请刷新后重试。")
    } finally {
      setActing(null)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="实时团队视图与任务中心"
      description="Mission 与六岗协作共用一条可刷新时间线，旧记录保持可查。"
      closeLabel="关闭"
      className="h-[min(86vh,58rem)] max-w-6xl"
      contentClassName="flex min-h-0 flex-col overflow-hidden p-0"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-[18rem] flex-1 items-center gap-2 rounded-md bg-muted/60 px-3">
            <SearchIcon className="size-4 text-muted-foreground" />
            <Input
              className="h-9 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索任务、项目或团队"
              aria-label="搜索任务、项目或团队"
            />
          </div>
          <div className="flex items-center gap-1 rounded-md border border-border/70 p-1">
            {(Object.keys(statusLabel) as TeamCenterFilter[]).map((value) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant={filter === value ? "default" : "ghost"}
                onClick={() => setFilter(value)}
              >
                {statusLabel[value]}
              </Button>
            ))}
          </div>
          <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => void refresh()}>
            <RefreshCwIcon className="size-4" />
            刷新
          </Button>
          {onOpenLifecycle && (
            <Button type="button" size="sm" onClick={onOpenLifecycle}>
              打开生命周期任务
            </Button>
          )}
        </div>
        <div className="flex items-center gap-3 rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <WorkflowIcon className="size-4" /> {items.length} 条任务
          </span>
          <span className="inline-flex items-center gap-1.5">
            <UsersRoundIcon className="size-4" /> {runningCount} 条运行中
          </span>
          {error && <span className="text-destructive">读取失败，请刷新重试</span>}
        </div>
        <div className="grid min-h-0 flex-1 gap-3 overflow-hidden md:grid-cols-[minmax(16rem,0.85fr)_minmax(0,1.4fr)]">
          <section className="min-h-0 overflow-y-auto rounded-lg border border-border/70">
            {loading && items.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">读取任务中心…</p>
            ) : items.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">没有匹配的任务记录。</p>
            ) : (
              <div className="divide-y divide-border/60">
                {items.map((item) => (
                  <button
                    key={`${item.kind}:${item.id}`}
                    type="button"
                    className={`w-full px-4 py-3 text-left transition-colors hover:bg-muted/40 ${
                      selected?.id === item.id ? "bg-muted/60" : ""
                    }`}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="line-clamp-2 text-sm font-medium">{item.title}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {statusLabel[item.status] ?? item.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{item.detail}</p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">{item.progressLabel}</p>
                  </button>
                ))}
              </div>
            )}
          </section>
          <section className="min-h-0 overflow-y-auto rounded-lg border border-border/70 bg-muted/10 p-4">
            {selected ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 pb-3">
                  <div>
                    <p className="text-xs tracking-wide text-muted-foreground uppercase">
                      {selected.kind === "team" ? "六岗协作" : "Mission"}
                    </p>
                    <h3 className="mt-1 text-lg font-semibold">{selected.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{selected.detail}</p>
                  </div>
                  <span className="rounded-full bg-muted px-2.5 py-1 text-xs">
                    {statusLabel[selected.status] ?? selected.status}
                  </span>
                </div>
                {selected.activeLabel && <p className="mt-3 text-sm text-primary">当前执行 · {selected.activeLabel}</p>}
                <p className="mt-3 text-xs text-muted-foreground">
                  创建 {dateTime(selected.createdAt)} · 更新 {dateTime(selected.updatedAt)}
                </p>
                {notice && (
                  <p className="mt-3 rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-xs">{notice}</p>
                )}
                {selectedTeam && (
                  <>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">真实六岗执行</span>
                      {selectedTeam.status === "running" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={acting !== null}
                          onClick={() => void actOnTeam("stopTeam")}
                        >
                          <PauseIcon className="size-4" />
                          停止协作
                        </Button>
                      )}
                      {selectedTeam.status === "paused" && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={acting !== null}
                          onClick={() => void actOnTeam("resumeTeam")}
                        >
                          <PlayIcon className="size-4" />
                          继续协作
                        </Button>
                      )}
                      {selectedTeam.status !== "running" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={acting !== null}
                          onClick={() => void actOnTeam("exportTeam")}
                        >
                          <DownloadIcon className="size-4" />
                          导出协作记录
                        </Button>
                      )}
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {specialists.map((role) => {
                        const work = latestWork(selectedTeam, role)
                        const review = latestReview(selectedTeam, role)
                        const reviewer = review?.owner ?? reviewerOf[role]
                        return (
                          <article key={role} className="rounded-md border border-border/70 bg-background/60 p-3">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-semibold">
                                  {people[role]} · {jobNames[role]}
                                </p>
                                <p className="text-[11px] text-muted-foreground">领取人 · {work?.owner ?? "—"}</p>
                              </div>
                              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{taskPhase(work)}</span>
                            </div>
                            <p className="mt-2 text-xs text-muted-foreground">
                              复核人 · {people[reviewer]} · {taskPhase(review)}
                            </p>
                            {work && <p className="mt-1 text-[11px] text-muted-foreground">稿次 v{work.version}</p>}
                            {outputSummary(review) && (
                              <p className="mt-2 line-clamp-3 text-xs">{outputSummary(review)}</p>
                            )}
                          </article>
                        )
                      })}
                    </div>
                    {(() => {
                      const chief = selectedTeam.tasks.findLast((task) => task.kind === "chief")
                      return (
                        <div className="mt-2 rounded-md border border-primary/30 bg-primary/5 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold">澜汐 · 统一验收</span>
                            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{taskPhase(chief)}</span>
                          </div>
                          {chief && <p className="mt-1 text-[11px] text-muted-foreground">终审稿次 v{chief.version}</p>}
                          {outputSummary(chief) && <p className="mt-2 line-clamp-3 text-xs">{outputSummary(chief)}</p>}
                        </div>
                      )
                    })()}
                  </>
                )}
                <div className="mt-4">
                  <h4 className="text-sm font-semibold">事件时间线</h4>
                  <ol className="mt-3 space-y-3 border-l border-border pl-4">
                    {selected.timeline.map((entry, index) => (
                      <li key={`${entry.at}:${entry.label}:${index}`} className="relative">
                        <span className="absolute top-1 -left-[1.3rem] size-2 rounded-full bg-primary" />
                        <p className="text-sm font-medium">{entry.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {entry.detail ?? ""} · {dateTime(entry.at)}
                        </p>
                      </li>
                    ))}
                  </ol>
                </div>
              </>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                选择左侧任务查看详情
              </div>
            )}
          </section>
        </div>
      </div>
    </Dialog>
  )
}
