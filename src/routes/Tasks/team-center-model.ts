import type { MissionRunSummary } from "../../../electron/xingchao/mission-common.ts"
import type { TeamRun, TeamTask } from "@/domain/xingchao/actuator-team.ts"

import { jobNames, people } from "@/domain/xingchao/actuator-team.ts"

export type TeamCenterFilter = "all" | "running" | "blocked" | "completed"
export type TeamCenterKind = "mission" | "team"

export interface TeamCenterTimelineEntry {
  at: number
  label: string
  detail?: string
  status: string
}

export interface TeamCenterItem {
  id: string
  kind: TeamCenterKind
  title: string
  status: string
  updatedAt: number
  createdAt: number
  detail: string
  progress: number
  progressLabel: string
  activeLabel?: string
  timeline: TeamCenterTimelineEntry[]
}

export function teamProgress(run: TeamRun): { completed: number; total: number; active: number } {
  const total = 6
  const completed = new Set(
    run.tasks
      .filter((task) => task.endedAt !== undefined && task.output !== undefined)
      .map((task) => (task.kind === "chief" ? "chief" : task.owner)),
  ).size
  const active = run.tasks.filter((task) => task.endedAt === undefined).length
  return { completed: Math.min(total, completed), total, active }
}

function teamTimeline(run: TeamRun): TeamCenterTimelineEntry[] {
  return [...run.tasks]
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, 12)
    .map((task) => ({
      at: task.endedAt ?? task.startedAt,
      label: taskLabel(task),
      detail: task.error ? `失败 · ${task.error}` : task.output ? task.output.kind : "进行中",
      status: task.endedAt === undefined ? "running" : task.error ? "blocked" : "completed",
    }))
}

function taskLabel(task: TeamTask): string {
  if (task.kind === "chief") return `${people.chief} · 第 ${task.version} 轮终审`
  const owner = task.owner === "chief" ? "input" : task.owner
  const person = people[owner]
  const job = jobNames[owner]
  return `${person} · ${job} · ${task.kind === "review" ? "复核" : task.version > 1 ? "整改" : "交稿"}`
}

function missionTimeline(run: MissionRunSummary): TeamCenterTimelineEntry[] {
  return [...run.events]
    .sort((a, b) => b.at - a.at)
    .slice(0, 12)
    .map((event) => ({
      at: event.at,
      label: event.type,
      detail: event.reason,
      status: event.status,
    }))
}

function missionStatus(status: MissionRunSummary["status"]): string {
  if (status === "running") return "running"
  if (status === "blocked" || status === "failed") return "blocked"
  if (status === "completed") return "completed"
  return status
}

export function buildTeamCenterItems(
  missions: readonly MissionRunSummary[],
  teams: readonly TeamRun[],
): TeamCenterItem[] {
  const missionItems = missions.map((run) => ({
    id: run.runId,
    kind: "mission" as const,
    title: run.goal.replace(/\s+/gu, " ").slice(0, 120),
    status: missionStatus(run.status),
    updatedAt: run.updatedAt,
    createdAt: run.createdAt,
    detail: `Mission · 第 ${run.attempt} 次尝试`,
    progress: run.status === "completed" ? 100 : run.status === "running" ? 50 : 0,
    progressLabel: run.status === "completed" ? "已完成" : run.status === "running" ? "执行中" : run.status,
    timeline: missionTimeline(run),
  }))
  const teamItems = teams.map((run) => {
    const progress = teamProgress(run)
    return {
      id: run.id,
      kind: "team" as const,
      title: run.goal.replace(/\s+/gu, " ").slice(0, 120),
      status: run.status === "running" ? "running" : run.status === "blocked" ? "blocked" : "completed",
      updatedAt: run.updatedAt,
      createdAt: run.createdAt,
      detail: `六岗协作 · ${run.model}`,
      progress: Math.round((progress.completed / progress.total) * 100),
      progressLabel: `${progress.completed}/${progress.total} 岗 · ${progress.active} 个执行中`,
      activeLabel: run.tasks
        .filter((task) => task.endedAt === undefined)
        .map((task) => taskLabel(task))
        .join("、"),
      timeline: teamTimeline(run),
    }
  })
  return [...missionItems, ...teamItems].sort((a, b) => b.updatedAt - a.updatedAt)
}

export function filterTeamCenterItems(
  items: readonly TeamCenterItem[],
  filter: TeamCenterFilter,
  query: string,
): TeamCenterItem[] {
  const needle = query.trim().toLocaleLowerCase()
  return items.filter((item) => {
    if (filter !== "all" && item.status !== filter) return false
    return !needle || `${item.title} ${item.detail}`.toLocaleLowerCase().includes(needle)
  })
}
