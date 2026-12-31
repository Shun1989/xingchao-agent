import type { ChatContextMention } from "../../../electron/chat/common.ts"
import type { ManagedSkillGroup } from "../../../electron/skills/common.ts"
import type { MissionRunSummary } from "../../../electron/xingchao/mission-common.ts"
import type { CrewId, Mission } from "@/domain/xingchao/types.ts"

import { CheckCircle2, Circle, GitBranch, Play, ShieldAlert, Users, ClipboardList, Ruler, Compass } from "lucide-react"
import * as React from "react"
import { ActuatorSizing } from "./ActuatorSizing.tsx"
import { ActuatorTeam } from "./ActuatorTeam.tsx"
import { MissionHistory } from "./MissionHistory.tsx"
import { useRuntimeFleet } from "@/components/runtime-fleet-context.ts"
import { useXingchaoTheme } from "@/components/xingchao-theme-context.ts"
import { draftMissionForCrews, recommendCrews } from "@/domain/xingchao/routing.ts"
import { isManagedSeatGoal, isSeatDvp, readDvpInput } from "@/domain/xingchao/seat-dvp.ts"
import { inputFields, legionCrew, readSeatInput } from "@/domain/xingchao/seat-handoff.ts"
import { useT } from "@/i18n/i18n"
import { cn } from "@/lib/utils"

const templates = [
  {
    id: "input",
    label: "登记行程需求",
    icon: Ruler,
    text: "座椅调节执行器需求交接\n项目：\n需求ID：\n版本：A\n输入版本：\n行程：\n公差：\n单位：mm\n测量端：直线输出端\n工况：\n依据：\n未决项：",
  },
  {
    id: "dvp",
    label: "编制 DVP&R",
    icon: ClipboardList,
    text: "座椅调节执行器 DVP&R 验证计划\nDV项：\n计划版本：1\n样件配置：\n样件数量：\n方法依据：\n测量设备：\n试验负责人：\n复核人：\n计划日期：",
  },
]

type HistoryPreview = MissionRunSummary[] | "unavailable" | null

export function PlanReview({ goal, history }: { goal: string; history: HistoryPreview }) {
  const dvp = isSeatDvp(goal)
  const parsed = readSeatInput(goal)
  const validation = readDvpInput(goal)
  const identity = dvp ? validation.identity : parsed.identity
  const issues = dvp ? validation.issues : parsed.issues
  const records =
    Array.isArray(history) && identity
      ? history
          .filter((run) => run.handoff?.identity === identity)
          .sort((a, b) => b.events[0]!.sequence - a.events[0]!.sequence)
      : []
  const previous = records.find((run) => run.handoff?.decision === "accepted")?.handoff
  const changed = !dvp && previous ? inputFields.filter((key) => previous.input[key] !== parsed.input[key]) : []
  const source = records[0]
  const delivery = source?.handoff?.delivery
  const matching = source?.status === "completed" && delivery?.verificationId === validation.input.DV项
  return (
    <section className="fleet-panel xc-review p-5" aria-label="交付前核对">
      <h2 className="text-lg font-semibold">{dvp ? "验证来源核对" : "需求版本核对"}</h2>
      {issues.length > 0 && <p className="xc-attention">待补正 · {issues.join("、")}</p>}
      {history === "unavailable" ? (
        <p>暂时无法读取历史，请重新生成航海图。提交时仍会核对台账。</p>
      ) : !history ? (
        <p>提交时由本机台账核对当前版本。</p>
      ) : dvp ? (
        matching && delivery ? (
          <>
            <p>
              {delivery.verificationId} · {delivery.criterion}
            </p>
            <p>
              {delivery.riskId} · {delivery.risk}
            </p>
            <p className="text-muted-foreground">计划草案，实测值、报告和批准均待取得。</p>
          </>
        ) : (
          <p>未匹配到当前已完成的军团交接。请核对完整 DV 编号与需求版次。</p>
        )
      ) : previous && changed.length ? (
        <>
          <p>
            对照已接收的 {previous.input.版本} 版 · {changed.length} 个字段变化
          </p>
          <table>
            <thead>
              <tr>
                <th>字段</th>
                <th>原值</th>
                <th>本次提交</th>
              </tr>
            </thead>
            <tbody>
              {changed.map((key) => (
                <tr key={key}>
                  <th scope="row">{key}</th>
                  <td>{previous.input[key]}</td>
                  <td>{parsed.input[key] || "缺失"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            需重评 · {previous.delivery?.designInputId}、{previous.delivery?.riskId}、
            {previous.delivery?.verificationId}
          </p>
        </>
      ) : (
        <p>{previous ? "登记字段与已接收版本一致。" : "未找到可比对的已接收版本。"}</p>
      )}
    </section>
  )
}

export function VoyageRoute({
  onOpenSupply,
  onLaunch,
  onRetry,
  onOpenSession,
  activeSessionId,
  planningSkillGroups = [],
  loadHistory,
}: {
  onLaunch: (mission: Mission, skills?: ChatContextMention[]) => Promise<void>
  onOpenSupply?: () => void
  onRetry?: (run: MissionRunSummary) => Promise<void>
  onOpenSession?: (sessionId: string) => void
  activeSessionId?: string | null
  planningSkillGroups?: ManagedSkillGroup[]
  loadHistory?: () => Promise<MissionRunSummary[]>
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
  const [comparison, setComparison] = React.useState<HistoryPreview>(null)
  React.useEffect(() => {
    let active = true
    setComparison(null)
    if (mission && loadHistory && isManagedSeatGoal(mission.goal)) {
      void loadHistory().then(
        (items) => {
          if (active) setComparison(items)
        },
        () => {
          if (active) setComparison("unavailable")
        },
      )
    }
    return () => {
      active = false
    }
  }, [loadHistory, mission])
  const goalRef = React.useRef<HTMLTextAreaElement>(null)
  const launchingRef = React.useRef(false)
  const deskRef = React.useRef<HTMLDivElement>(null)
  const [teamFocus, setTeamFocus] = React.useState(0)
  const loadDraft = (text: string) => {
    if (goal.trim() || launchingRef.current) return
    setGoal(text)
    setMission(null)
    setSelectedSkillIds([])
    setLaunchError(null)
    goalRef.current?.focus()
    goalRef.current?.scrollIntoView?.({ block: "center" })
  }
  const errorId = React.useId()
  const [selectedSkillIds, setSelectedSkillIds] = React.useState<string[]>([])
  const source = runtimeFleet.snapshot.sources.crews[primaryCrewId]
  const installedLegion = runtimeFleet.snapshot.sources.crews[legionCrew]
  const legionReady =
    installedLegion?.kind === "installed" &&
    installedLegion.packVersion === "1.0.1" &&
    installedLegion.packId === "actuator-design-legion"
  const assignment = React.useMemo(
    () => (mission && primaryCrewId === legionCrew ? recommendCrews(mission.goal, runtimeFleet.index) : null),
    [mission, runtimeFleet.index, primaryCrewId],
  )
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
    if (launchingRef.current || !mission || mission.fleetRevision !== runtimeFleet.snapshot.revision) return
    if (
      (isManagedSeatGoal(mission.goal) || isManagedSeatGoal(goal) || mission.primaryCrewId === legionCrew) &&
      mission.goal !== goal.trim()
    ) {
      setLaunchError(
        isManagedSeatGoal(mission.goal) ? "需求已修改，请重新生成航海图并确认版本。" : "目标已修改，请重新生成航海图。",
      )
      goalRef.current?.focus()
      return
    }
    if (missingSelectedSkill) {
      setLaunchError(t("voyage.skills.selectionMissing"))
      return
    }
    launchingRef.current = true
    setLaunching(true)
    setLaunchError(null)
    setActiveCrewId(mission.primaryCrewId)
    try {
      await onLaunch(mission, selectedSkills)
      setSelectedSkillIds([])
    } catch (error) {
      if (isManagedSeatGoal(mission.goal) && error instanceof Error) {
        const code = error.message.match(/\bseat_handoff_[a-z_]+\b/)?.[0]
        const errors: Record<string, string> = {
          seat_handoff_dv_returned:
            "验证计划已退回。" +
            (readDvpInput(mission.goal).issues.join("、") ||
              "请展开任务历史中的事件，核对军团回执、DV 编号和计划版本。"),
          seat_handoff_dv_route: "请选用 1.0.1 执行器设计军团，重新生成航海图。铸舟团主责，军团与舵序团支援。",
          seat_handoff_dv_stale: "来源或计划已更新，请按当前 DV 项重新生成航海图。",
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
      launchingRef.current = false
      setLaunching(false)
    }
  }

  return (
    <div className="fleet-route xc-chart h-full overflow-y-auto">
      <div className="fleet-page mx-auto grid max-w-[100rem] gap-6">
        {launchError ? (
          <p id={errorId} role="alert" className="text-destructive">
            {launchError}
          </p>
        ) : null}
        <section className="fleet-page-heading xc-panorama">
          <header className="flex flex-col justify-center">
            <p className="xc-kicker flex items-center gap-2">
              <Compass size={17} />
              星潮航局 · 任务规划
            </p>
            <h1 className="mt-3 text-3xl font-semibold">航海图</h1>
            <p className="mt-2 text-muted-foreground">写下目标，核对团队与执行顺序，确认后再启航。</p>
          </header>
        </section>
        <section className="fleet-panel fleet-mission-composer grid gap-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="text-base font-semibold" htmlFor="mission-goal">
              这次航程要交付什么？
            </label>
            {onRetry && onOpenSession && (
              <button
                type="button"
                className="rounded text-sm underline underline-offset-4"
                onClick={() => {
                  const target =
                    deskRef.current?.querySelector<HTMLElement>(".xc-desk h3") ??
                    deskRef.current?.querySelector<HTMLElement>("[aria-label] h2")
                  if (target) {
                    target.tabIndex = -1
                    target.focus()
                    target.scrollIntoView?.({ block: "start" })
                  }
                }}
              >
                前往项目与历史
              </button>
            )}
          </div>
          {!goal.trim() && (
            <div className="xc-starters">
              {templates.map(({ id, label, icon: Icon, text }) => (
                <button
                  type="button"
                  key={id}
                  data-template={id}
                  onClick={() => {
                    setGoal(text)
                    setMission(null)
                    setLaunchError(null)
                    goalRef.current?.focus()
                  }}
                >
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          )}
          <textarea
            id="mission-goal"
            ref={goalRef}
            disabled={launching}
            aria-describedby={launchError && isManagedSeatGoal(goal) ? errorId : undefined}
            value={goal}
            onChange={(event) => {
              setGoal(event.target.value)
              if (launchError) setLaunchError(null)
            }}
            rows={isManagedSeatGoal(goal) ? 10 : 4}
            placeholder="例如：整理座椅执行器设计输入，列出风险与需要补充的证据。"
            className="fleet-input w-full resize-y border p-4 text-sm leading-6 outline-none focus:ring-2 focus:ring-ring"
          />
          <div className="xc-chart-actions">
            <span className="text-sm text-muted-foreground">
              {isManagedSeatGoal(goal) ? "需要已选用的执行器设计军团 1.0.1" : "可直接输入任务，或选择模板填写"}
            </span>
            <button
              type="button"
              className="fleet-button-primary"
              data-captain-safe-control
              disabled={launching || !goal.trim()}
              onClick={createPlan}
            >
              <GitBranch className="size-4" /> 推荐团队并生成航海图
            </button>
          </div>
        </section>
        <section className="fleet-panel min-w-0 px-5 pt-2 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <h2 className="font-semibold">智能执行器开发舰队</h2>
            {legionReady ? (
              <span className="text-sm text-muted-foreground">已选用六人军团 · 1.0.1</span>
            ) : onOpenSupply ? (
              <button
                className="rounded text-sm underline underline-offset-4"
                disabled={!!goal.trim() || launching}
                onClick={onOpenSupply}
              >
                前往补给仓安装或选用
              </button>
            ) : null}
          </div>
          {!legionReady && (
            <p className="mb-3 text-sm text-muted-foreground">
              本机可直接初算。专业派工和行程交接需先选用执行器设计军团 1.0.1。
              {goal.trim() ? "离开前请先保留并清空草稿。" : ""}
            </p>
          )}
          <ActuatorSizing
            onDraft={loadDraft}
            hasDraft={!!goal.trim() || launching}
            onEngineeringStarted={
              legionReady && onOpenSession && onRetry
                ? () => {
                    setTeamFocus((id) => id + 1)
                    document.getElementById("actuator-team")?.scrollIntoView?.({ block: "start" })
                  }
                : undefined
            }
          />
        </section>
        {onOpenSession && onRetry && <ActuatorTeam goal={goal} ready={legionReady} focusId={teamFocus} />}
        {mission ? (
          <>
            {!isManagedSeatGoal(mission.goal) && mission.goal !== goal.trim() && (
              <p className="xc-attention break-words" role="status">
                目标框已修改。当前航海图仍对应「{mission.goal}」，如需使用新目标请重新生成。
              </p>
            )}
            {isManagedSeatGoal(mission.goal) &&
              (mission.goal === goal.trim() ? (
                <PlanReview goal={mission.goal} history={comparison} />
              ) : (
                <p role="status">草稿已修改，需重新生成航海图后才能确认。</p>
              ))}
            <section className="fleet-panel xc-teams p-5">
              <div className="mb-4 flex flex-wrap items-center gap-2">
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
                        aria-pressed={primaryCrewId === crew.id}
                        className="rounded-md border px-2 py-1 text-xs"
                        onClick={() => choosePrimary(crew.id)}
                      >
                        主团
                      </button>
                      <button
                        type="button"
                        disabled={primaryCrewId === crew.id}
                        aria-pressed={supportCrewIds.includes(crew.id)}
                        className={cn(
                          "rounded-md border px-2 py-1 text-xs",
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
            {primaryCrewId === legionCrew && !isManagedSeatGoal(mission.goal) && (
              <p className="text-sm">
                {assignment?.primary.id === primaryCrewId ? assignment.reason : "已手动选择执行器设计军团。"}{" "}
                本次按一个任务派发，岗位分工见下方。
              </p>
            )}
            <section className="fleet-panel xc-sequence p-5">
              <div className="mb-5 flex items-center gap-2">
                <GitBranch className="size-5 text-primary" />
                <h2 className="text-lg font-semibold">执行顺序与交付物</h2>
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
                          <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{crew?.name}</span>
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
            <section className="xc-confirm flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-primary p-5 text-primary-foreground">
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
          <div ref={deskRef} className="grid min-w-0 gap-5">
            <MissionHistory
              onTeamStarted={
                legionReady
                  ? () => {
                      setTeamFocus((id) => id + 1)
                      document.getElementById("actuator-team")?.scrollIntoView?.({ block: "start" })
                    }
                  : undefined
              }
              onDraft={loadDraft}
              hasDraft={!!goal.trim() || launching}
              onRetry={onRetry}
              onOpenSession={onOpenSession}
              activeSessionId={activeSessionId}
              fleetRevision={runtimeFleet.snapshot.revision}
            />
          </div>
        ) : null}
      </div>
    </div>
  )
}
