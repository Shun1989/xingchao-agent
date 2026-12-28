import type { ChatContextMention } from "../../../electron/chat/common.ts"
import type { ManagedSkillGroup } from "../../../electron/skills/common.ts"
import type { MissionRunSummary } from "../../../electron/xingchao/mission-common.ts"
import type { CrewId, Mission } from "@/domain/xingchao/types.ts"

import { CheckCircle2, Circle, GitBranch, Play, ShieldAlert, Users } from "lucide-react"
import * as React from "react"
import { MissionHistory } from "./MissionHistory.tsx"
import { useRuntimeFleet } from "@/components/runtime-fleet-context.ts"
import { useXingchaoTheme } from "@/components/xingchao-theme-context.ts"
import { draftMissionForCrews, recommendCrews } from "@/domain/xingchao/routing.ts"
import { isSeatHandoff, readSeatInput } from "@/domain/xingchao/seat-handoff.ts"
import { useT } from "@/i18n/i18n"
import { cn } from "@/lib/utils"

export function VoyageRoute({
  onLaunch,
  onRetry,
  onOpenSession,
  activeSessionId,
  planningSkillGroups = [],
}: {
  onLaunch: (mission: Mission, skills?: ChatContextMention[]) => Promise<void>
  onRetry?: (run: MissionRunSummary) => Promise<void>
  onOpenSession?: (sessionId: string) => void
  activeSessionId?: string | null
  planningSkillGroups?: ManagedSkillGroup[]
}) {
  const t = useT()
  const runtimeFleet = useRuntimeFleet()
  const { setActiveCrewId } = useXingchaoTheme()
  const [goal, setGoal] = React.useState("")
  const [primaryCrewId, setPrimaryCrewId] = React.useState<CrewId>("helm-order")
  const [supportCrewIds, setSupportCrewIds] = React.useState<CrewId[]>([])
  const [mission, setMission] = React.useState<Mission | null>(null)
  const [launching, setLaunching] = React.useState(false)
  const [launchError, setLaunchError] = React.useState<string | null>(null)
  const goalRef = React.useRef<HTMLTextAreaElement>(null)
  const errorId = React.useId()
  const [selectedSkillIds, setSelectedSkillIds] = React.useState<string[]>([])
  const source = runtimeFleet.snapshot.sources.crews[primaryCrewId]
  const canSelectSkills =
    primaryCrewId === "actuator-design-legion--actuator-legion" &&
    source?.kind === "installed" &&
    source.packId === "actuator-design-legion" &&
    source.packVersion === "1.0.1"
  const installedSkills = planningSkillGroups.filter(
    (group) =>
      group.runtimeHosts.filter((host) => host.scope === "runtime" && host.status === "installed" && Boolean(host.path))
        .length === 1,
  )
  const selectedSkills: ChatContextMention[] = canSelectSkills
    ? installedSkills
        .filter((group) => selectedSkillIds.includes(group.id))
        .map((group) => ({
          kind: "skill",
          id: group.id,
          name: group.name,
        }))
    : []
  const missingSelectedSkill =
    canSelectSkills && selectedSkillIds.some((id) => !installedSkills.some((group) => group.id === id))
  React.useEffect(() => {
    setSelectedSkillIds([])
  }, [primaryCrewId, runtimeFleet.snapshot.revision])

  const buildPlan = React.useCallback(
    (nextGoal: string) => {
      setLaunchError(null)
      setSelectedSkillIds([])
      const recommendation = recommendCrews(nextGoal, runtimeFleet.index)
      const nextMission = draftMissionForCrews(
        nextGoal,
        recommendation.primary.id,
        recommendation.support.map((crew) => crew.id),
        runtimeFleet.index,
      )
      setPrimaryCrewId(nextMission.primaryCrewId)
      setSupportCrewIds(nextMission.supportCrewIds)
      setMission(nextMission)
    },
    [runtimeFleet.index],
  )
  const createPlan = () => {
    const trimmedGoal = goal.trim()
    if (!trimmedGoal) return
    buildPlan(trimmedGoal)
  }
  const refreshMission = (primary: CrewId, support: CrewId[]) => {
    setSelectedSkillIds([])
    setMission(draftMissionForCrews(mission?.goal ?? goal.trim(), primary, support, runtimeFleet.index))
  }
  const choosePrimary = (crewId: CrewId) => {
    const support = supportCrewIds.filter((id) => id !== crewId)
    setPrimaryCrewId(crewId)
    setSupportCrewIds(support)
    refreshMission(crewId, support)
  }
  const toggleSupport = (crewId: CrewId) => {
    if (crewId === primaryCrewId) return
    const next = supportCrewIds.includes(crewId)
      ? supportCrewIds.filter((id) => id !== crewId)
      : [...supportCrewIds, crewId].slice(-2)
    setSupportCrewIds(next)
    refreshMission(primaryCrewId, next)
  }
  React.useEffect(() => {
    if (!mission || mission.fleetRevision === runtimeFleet.snapshot.revision) return
    buildPlan(mission.goal)
  }, [buildPlan, mission, runtimeFleet.snapshot.revision])

  const launch = async () => {
    if (!mission || mission.fleetRevision !== runtimeFleet.snapshot.revision) return
    if ((isSeatHandoff(mission.goal) || isSeatHandoff(goal)) && mission.goal !== goal.trim()) {
      setLaunchError("需求已修改，请重新生成航海图并确认版本。")
      goalRef.current?.focus()
      return
    }
    if (missingSelectedSkill) {
      setLaunchError(t("voyage.skills.selectionMissing"))
      return
    }
    setLaunching(true)
    setLaunchError(null)
    setActiveCrewId(mission.primaryCrewId)
    try {
      await onLaunch(mission, selectedSkills)
      setSelectedSkillIds([])
    } catch (error) {
      if (isSeatHandoff(mission.goal) && error instanceof Error) {
        const code = error.message.match(/\bseat_handoff_[a-z_]+\b/)?.[0]
        const errors: Record<string, string> = {
          seat_handoff_returned:
            "已退回舵序团，请补正以下内容后重新生成航海图。" + readSeatInput(mission.goal).issues.join("、"),
          seat_handoff_review:
            "本版待重评。请核对设计输入、风险和验证项，保留原字段并逐行补充复核人、复核依据和复核结论。仅在复核通过后填写“复核结论：同意接收”，再生成航海图。",
          seat_handoff_stale: "已有更新版本，请按最新需求重新规划。",
          seat_handoff_conflict: "同版输入或复核记录不一致。修改已登记的需求时请升版。",
          seat_handoff_route: "请选用 1.0.1 执行器设计军团为主团，仅由舵序团支援，再生成航海图。",
          seat_handoff_unexpected_review: "请先登记本版需求，收到待重评回执后再补充复核记录。",
          seat_handoff_busy: "该需求正在执行。请待本轮结束后再提交变更。",
          seat_handoff_managed: "请在内置 Agent 会话中提交需求交接。",
        }
        if (code && errors[code]) {
          setLaunchError(errors[code])
          goalRef.current?.focus()
          return
        }
      }
      const skillErrors: Record<string, string> = {
        planning_skill_unavailable: t("voyage.skills.unavailable"),
        planning_skill_changed: t("voyage.skills.changed"),
        planning_skill_ambiguous: t("voyage.skills.ambiguous"),
        planning_skill_limit: t("voyage.skills.limit"),
        planning_skill_unsupported: t("voyage.skills.unsupported"),
      }
      setLaunchError(
        error instanceof Error ? (skillErrors[error.message] ?? t("voyage.launchFailed")) : t("voyage.launchFailed"),
      )
    } finally {
      setLaunching(false)
    }
  }

  return (
    <div className="fleet-route h-full overflow-y-auto">
      <div className="fleet-page mx-auto grid max-w-[100rem] gap-6">
        {launchError ? (
          <p id={errorId} role="alert" className="text-destructive">
            {launchError}
          </p>
        ) : null}
        <section className="fleet-page-heading">
          <header className="flex flex-col justify-center">
            <p className="text-xs tracking-[.2em] text-primary">MISSION CHART</p>
            <h1 className="mt-1 text-3xl font-semibold">航海图</h1>
            <p className="mt-2 text-muted-foreground">澜汐先推荐团队；你确认或修改后，主团主题才会生效并进入执行。</p>
          </header>
        </section>
        <section className="fleet-panel fleet-mission-composer grid gap-4 p-6">
          <label className="text-sm font-medium" htmlFor="mission-goal">
            这次航程要交付什么？
          </label>
          <textarea
            id="mission-goal"
            ref={goalRef}
            aria-describedby={launchError && isSeatHandoff(goal) ? errorId : undefined}
            value={goal}
            onChange={(event) => {
              setGoal(event.target.value)
              if (launchError) setLaunchError(null)
            }}
            rows={4}
            placeholder="例如：调研三款竞品，形成带来源的分析报告，并制作一份可演示的 PPT。"
            className="fleet-input w-full resize-y border p-4 text-sm leading-6 outline-none focus:ring-2 focus:ring-ring"
          />
          <div>
            <button
              type="button"
              className="fleet-button-primary"
              data-captain-safe-control
              disabled={!goal.trim()}
              onClick={createPlan}
            >
              <GitBranch className="size-4" /> 推荐团队并生成航海图
            </button>
          </div>
        </section>
        {mission ? (
          <>
            <section className="fleet-panel p-5">
              <div className="mb-4 flex items-center gap-2">
                <Users className="size-5 text-primary" />
                <h2 className="text-lg font-semibold">确认编队</h2>
                <span className="ml-auto text-xs text-muted-foreground">1 个主团 · 最多 2 个支援团</span>
              </div>
              <div className="fleet-crew-grid">
                {runtimeFleet.snapshot.crews.map((crew) => (
                  <div
                    key={crew.id}
                    className={cn(
                      "rounded-xl border p-3",
                      primaryCrewId === crew.id &&
                        "border-primary bg-[color-mix(in_oklab,var(--primary)_12%,transparent)]",
                    )}
                  >
                    <strong className="text-sm">{crew.name}</strong>
                    <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{crew.domain}</p>
                    <div className="mt-3 flex gap-1">
                      <button
                        type="button"
                        className="rounded-md border px-2 py-1 text-[11px]"
                        onClick={() => choosePrimary(crew.id)}
                      >
                        主团
                      </button>
                      <button
                        type="button"
                        disabled={primaryCrewId === crew.id}
                        className={cn(
                          "rounded-md border px-2 py-1 text-[11px]",
                          supportCrewIds.includes(crew.id) && "bg-secondary text-secondary-foreground",
                        )}
                        onClick={() => toggleSupport(crew.id)}
                      >
                        支援
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section className="fleet-panel p-5">
              <div className="mb-5 flex items-center gap-2">
                <GitBranch className="size-5 text-primary" />
                <h2 className="text-lg font-semibold">任务 DAG</h2>
              </div>
              <div className="grid gap-3">
                {mission.nodes.map((node, index) => {
                  const agent = runtimeFleet.index.agentById.get(node.agentId)
                  const crew = runtimeFleet.index.crewById.get(node.crewId)
                  return (
                    <article
                      key={node.id}
                      className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-background/55 p-4"
                    >
                      <div className="relative grid size-8 place-items-center rounded-full bg-muted text-xs font-semibold">
                        {index + 1}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-medium">{node.title}</h3>
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px]">{crew?.name}</span>
                          {node.risk === "medium" ? <ShieldAlert className="size-3.5 text-amber-600" /> : null}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {agent?.name} · {node.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        {node.dependsOn.length ? (
                          <>
                            <Circle className="size-3" />
                            依赖 {node.dependsOn.length}
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="size-3" />
                            可开始
                          </>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
            {canSelectSkills ? (
              <fieldset className="fleet-panel grid gap-3 p-5" disabled={launching}>
                <legend className="text-sm font-semibold">{t("voyage.skills.title")}</legend>
                <p className="text-xs text-muted-foreground">{t("voyage.skills.notice")}</p>
                {missingSelectedSkill ? (
                  <p role="alert" className="text-sm text-destructive">
                    {t("voyage.skills.selectionMissing")}
                  </p>
                ) : null}
                {selectedSkillIds.length ? (
                  <button
                    type="button"
                    className="justify-self-start text-sm underline"
                    onClick={() => setSelectedSkillIds([])}
                  >
                    {t("voyage.skills.clear")}
                  </button>
                ) : null}
                {installedSkills.length === 0 ? (
                  <p className="text-sm">{t("voyage.skills.empty")}</p>
                ) : (
                  installedSkills.map((group) => (
                    <label key={group.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        value={group.id}
                        checked={selectedSkillIds.includes(group.id)}
                        disabled={!selectedSkillIds.includes(group.id) && selectedSkillIds.length >= 4}
                        onChange={(event) =>
                          setSelectedSkillIds((ids) =>
                            event.target.checked ? [...ids, group.id] : ids.filter((id) => id !== group.id),
                          )
                        }
                      />
                      {group.name}
                    </label>
                  ))
                )}
              </fieldset>
            ) : null}
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-primary p-5 text-primary-foreground">
              <div>
                <strong>确认后将切换至 {runtimeFleet.index.crewById.get(primaryCrewId)?.name} 主题</strong>
                <p className="mt-1 text-sm opacity-75">随后由现有 Agent 内核执行，危险操作仍会逐项审批。</p>
              </div>
              <button
                type="button"
                data-captain-safe-control
                disabled={launching || missingSelectedSkill || mission.fleetRevision !== runtimeFleet.snapshot.revision}
                onClick={() => void launch()}
                className="flex shrink-0 items-center gap-2 rounded-lg bg-background px-4 py-2.5 text-sm font-semibold text-primary"
              >
                <Play className="size-4" />
                {launching ? "正在启航…" : "确认并开始执行"}
              </button>
            </section>
          </>
        ) : null}
        {onRetry && onOpenSession ? (
          <MissionHistory
            onRetry={onRetry}
            onOpenSession={onOpenSession}
            activeSessionId={activeSessionId}
            fleetRevision={runtimeFleet.snapshot.revision}
          />
        ) : null}
      </div>
    </div>
  )
}
