// @vitest-environment happy-dom

import type { ManagedSkillGroup } from "../../../electron/skills/common.ts"
import type { RuntimeFleetContextValue } from "@/components/runtime-fleet-context.ts"
import type { XingchaoThemeContextValue } from "@/components/xingchao-theme-context.ts"

import * as React from "react"
import { act } from "react"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"
import manifest from "../../../content-packs/actuator-design-legion/manifest.json" with { type: "json" }
import { seatGoal, changedSeatGoal, dvpGoal } from "../../../scripts/seat-handoff-fixture.ts"
import { PlanReview, VoyageRoute } from "./index.tsx"
import { RuntimeFleetContext } from "@/components/runtime-fleet-context.ts"
import { XingchaoThemeContext } from "@/components/xingchao-theme-context.ts"
import { originalFleetPack, validateContentPack } from "@/domain/xingchao/content-pack.ts"
import { buildRuntimeContentCatalog } from "@/domain/xingchao/runtime-catalog.ts"
import {
  builtinRuntimeFleetIndex,
  builtinRuntimeFleetSnapshot,
  indexRuntimeFleet,
  projectRuntimeFleetCatalog,
} from "@/domain/xingchao/runtime-fleet.ts"
import { readSeatInput } from "@/domain/xingchao/seat-handoff.ts"
import { I18nContext, translate } from "@/i18n/i18n"

;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const roots: Array<ReturnType<typeof createRoot>> = []
const builtinRuntimeFleetContext: RuntimeFleetContextValue = {
  snapshot: builtinRuntimeFleetSnapshot,
  index: builtinRuntimeFleetIndex,
  status: "ready",
  error: null,
}

function importedRuntimeFleetContext(packId: string): RuntimeFleetContextValue {
  const pack = structuredClone({ ...originalFleetPack, id: packId, visibility: "private-local" as const })
  pack.crews[0]!.name = "Aurora Watchtide"
  pack.crews[0]!.routingSignals = ["极光封签", ...pack.crews[0]!.routingSignals]
  const snapshot = projectRuntimeFleetCatalog(buildRuntimeContentCatalog(originalFleetPack, [pack]))
  return { snapshot, index: indexRuntimeFleet(snapshot), status: "ready", error: null }
}

function legionContext(): RuntimeFleetContextValue {
  const pack = structuredClone({ ...originalFleetPack, id: "actuator-design-legion", version: "1.0.1" })
  const crew = pack.crews[0]!
  const priorId = crew.id
  crew.id = "actuator-legion"
  crew.name = "执行器设计军团"
  crew.routingSignals = ["执行器输入登记"]
  for (const agent of pack.agents) if (agent.crewId === priorId) agent.crewId = crew.id
  const snapshot = projectRuntimeFleetCatalog(buildRuntimeContentCatalog(originalFleetPack, [pack]))
  return { snapshot, index: indexRuntimeFleet(snapshot), status: "ready", error: null }
}

const planningSkillGroups: ManagedSkillGroup[] = [
  {
    id: "local:planner",
    name: "Input planner",
    kind: "local",
    hosts: [],
    externalHosts: [],
    runtimeHosts: [
      {
        agentId: "opencode",
        agentName: "OpenCode",
        scope: "runtime",
        status: "installed",
        path: "C:\\fixture\\planner",
      },
    ],
  },
  {
    id: "source-only",
    name: "Source only",
    kind: "local",
    hosts: [],
    externalHosts: [],
    runtimeHosts: [
      { agentId: "external", agentName: "External", scope: "external", status: "installed", path: "C:\\source" },
    ],
  },
]

const themeContextValue: XingchaoThemeContextValue = {
  activeCrewId: "watchtide",
  setActiveCrewId: vi.fn(),
  theme: builtinRuntimeFleetSnapshot.themes[0]!,
}

function buttonByText(host: HTMLElement, label: string): HTMLButtonElement {
  const button = [...host.querySelectorAll("button")].find((candidate) => candidate.textContent?.includes(label))
  if (!button) throw new Error(`Missing button: ${label}`)
  return button
}

async function clickButton(host: HTMLElement, label: string) {
  await act(async () => buttonByText(host, label).click())
}

async function enterGoal(host: HTMLElement, goal: string) {
  const textarea = host.querySelector("#mission-goal") as HTMLTextAreaElement
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!
  await act(async () => {
    setValue.call(textarea, goal)
    textarea.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

async function enterGoalAndCreatePlan(host: HTMLElement, goal: string) {
  await enterGoal(host, goal)
  await clickButton(host, "推荐团队并生成航海图")
}

async function renderVoyage(
  contextValue: RuntimeFleetContextValue,
  onLaunch: React.ComponentProps<typeof VoyageRoute>["onLaunch"],
  groups?: ManagedSkillGroup[],
) {
  const host = document.createElement("div")
  const root = createRoot(host)
  roots.push(root)
  const renderTree = (value: RuntimeFleetContextValue, nextGroups = groups) =>
    root.render(
      <I18nContext.Provider
        value={{ locale: "zh-CN", setLocale: () => undefined, t: (key, vars) => translate("zh-CN", key, vars) }}
      >
        <RuntimeFleetContext.Provider value={value}>
          <XingchaoThemeContext.Provider value={themeContextValue}>
            <VoyageRoute onLaunch={onLaunch} planningSkillGroups={nextGroups} />
          </XingchaoThemeContext.Provider>
        </RuntimeFleetContext.Provider>
      </I18nContext.Provider>,
    )
  const rerender = async (value: RuntimeFleetContextValue) => {
    await act(async () => renderTree(value))
  }
  const rerenderWithoutFlushingEffects = (value: RuntimeFleetContextValue) => {
    flushSync(() => renderTree(value))
  }
  const flushEffects = async () => {
    await act(async () => undefined)
  }
  const rerenderGroups = async (nextGroups: ManagedSkillGroup[]) => {
    await act(async () => renderTree(contextValue, nextGroups))
  }
  await rerender(contextValue)
  return { host, rerender, rerenderGroups, rerenderWithoutFlushingEffects, flushEffects }
}

afterEach(() => {
  act(() => {
    for (const root of roots.splice(0)) root.unmount()
  })
  vi.clearAllMocks()
})

describe("VoyageRoute", () => {
  it("passes local screw sizing to the transmission role after explicit confirmation and refuses an edited draft", async () => {
    const snapshot = projectRuntimeFleetCatalog(
      buildRuntimeContentCatalog(originalFleetPack, [validateContentPack(manifest)]),
    )
    const launch = vi.fn().mockResolvedValue(undefined)
    const { host } = await renderVoyage(
      { snapshot, index: indexRuntimeFleet(snapshot), status: "ready", error: null },
      launch,
    )
    await clickButton(host, "填入演练示例")
    await clickButton(host, "起草传动复核任务")
    expect(launch).not.toHaveBeenCalled()
    const original = host.querySelector<HTMLTextAreaElement>("#mission-goal")!.value
    expect(original).toContain("351.8584")
    expect(original).toContain("仅供演练")
    await clickButton(host, "推荐团队并生成航海图")
    expect(host.textContent).toContain("齿澜")
    await enterGoal(host, original + "\n请保留原始记录")
    await clickButton(host, "确认并开始执行")
    expect(launch).not.toHaveBeenCalled()
    await clickButton(host, "推荐团队并生成航海图")
    await clickButton(host, "确认并开始执行")
    expect(launch).toHaveBeenCalledOnce()
    expect(launch.mock.calls[0]![0].nodes[1].agentId).toBe("actuator-design-legion--transmission-specialist")
  })
  it("fills an editable template without dispatching or overwriting an existing draft", async () => {
    const launch = vi.fn()
    const { host } = await renderVoyage(builtinRuntimeFleetContext, launch)
    await clickButton(host, "编制 DVP&R")
    expect(host.querySelector("textarea")?.value).toContain("样件数量：")
    expect(host.querySelector("[data-template]")).toBeNull()
    expect(launch).not.toHaveBeenCalled()
    await enterGoal(host, "自定义目标")
    expect(host.querySelector("[data-template]")).toBeNull()
  })
  it("compares only the same requirement and never previews a retired DV as current", async () => {
    const host = document.createElement("div")
    const root = createRoot(host)
    roots.push(root)
    const a = {
      runId: "A",
      missionId: "m",
      attempt: 1,
      goal: seatGoal,
      status: "completed",
      createdAt: 1,
      updatedAt: 2,
      fleetRevision: "f",
      events: [{ sequence: 1, status: "admitted", type: "mission-admitted", at: 1 }],
      handoff: {
        schema: 1,
        identity: "DEMO/SEAT-97",
        input: readSeatInput(seatGoal).input,
        decision: "accepted",
        from: { crewId: "helm-order", agentId: "ho-xulantu" },
        to: { crewId: "actuator-design-legion--actuator-legion", agentId: "actuator-design-legion--actuator-captain" },
        issues: [],
        changedFields: [],
        affected: [],
        review: null,
        previousRunId: null,
        delivery: {
          version: "A",
          designInputId: "I-01",
          riskId: "R-01",
          risk: "间隙",
          verificationId: "DEMO/SEAT-97@A/DV-01",
          criterion: "20 ± 1 mm",
          measured: null,
          result: "not-run",
        },
      },
    } satisfies import("../../../electron/xingchao/mission-common.ts").MissionRunSummary
    await act(async () => root.render(<PlanReview goal={changedSeatGoal} history={[a]} />))
    expect(host.querySelector("tbody")?.textContent).toContain("行程2022")
    expect(host.textContent).toContain("R-01")
    await act(async () => root.render(<PlanReview goal={dvpGoal} history={[a]} />))
    expect(host.textContent).toContain("20 ± 1 mm")
    const b = {
      ...a,
      runId: "B",
      events: [{ ...a.events[0]!, sequence: 9 }],
      handoff: { ...a.handoff, delivery: null, decision: "review-required" as const },
    }
    await act(async () => root.render(<PlanReview goal={dvpGoal} history={[a, b]} />))
    expect(host.textContent).not.toContain("20 ± 1 mm")
    expect(host.textContent).toContain("未匹配")
  })
  it("routes DVP&R through the installed Legion, test engineer and requirements reviewer and preserves missing inputs", async () => {
    const snapshot = projectRuntimeFleetCatalog(
      buildRuntimeContentCatalog(originalFleetPack, [validateContentPack(manifest)]),
    )
    const onLaunch = vi.fn().mockRejectedValueOnce(new Error("seat_handoff_dv_returned"))
    const { host } = await renderVoyage(
      { snapshot, index: indexRuntimeFleet(snapshot), status: "ready", error: null },
      onLaunch,
    )
    const goal = "座椅调节执行器 DVP&R 验证计划\nDV项：DEMO/SEAT-97@B/DV-01"
    await enterGoalAndCreatePlan(host, goal)
    expect(host.textContent).toContain("试验验证组接收并编制 DVP&R")
    await clickButton(host, "确认并开始执行")
    expect(onLaunch.mock.calls[0]![0]).toMatchObject({
      primaryCrewId: "forge-vessel",
      supportCrewIds: ["actuator-design-legion--actuator-legion", "helm-order"],
      nodes: [
        { id: "dv-transfer", agentId: "actuator-design-legion--actuator-captain" },
        { id: "dv-plan", agentId: "fv-qinjiao", dependsOn: ["dv-transfer"] },
        { id: "dv-trace", agentId: "ho-xulantu", dependsOn: ["dv-plan"] },
        { id: "chief-review", dependsOn: ["dv-trace"] },
      ],
    })
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("样件数量")
    expect(host.querySelector("textarea")?.value).toBe(goal)
  })
  it("routes an explicit requirement, keeps returned inputs editable and requires a fresh chart after correction", async () => {
    const snapshot = projectRuntimeFleetCatalog(
      buildRuntimeContentCatalog(originalFleetPack, [validateContentPack(manifest)]),
    )
    const onLaunch = vi.fn().mockRejectedValueOnce(new Error("seat_handoff_returned")).mockResolvedValue(undefined)
    const { host } = await renderVoyage(
      { snapshot, index: indexRuntimeFleet(snapshot), status: "ready", error: null },
      onLaunch,
    )
    const text = "座椅执行器需求交接\n项目：FIX\n需求ID：SEAT-97\n版本：A"
    await enterGoalAndCreatePlan(host, text)
    expect(host.textContent).toContain("登记行程需求与版本")
    expect(host.textContent).toContain("复核并接收设计输入")
    await clickButton(host, "确认并开始执行")
    const textarea = host.querySelector("textarea")!
    expect(textarea.value).toBe(text)
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("单位")
    expect(textarea.getAttribute("aria-describedby")).toBe(host.querySelector('[role="alert"]')?.id)
    expect(onLaunch.mock.calls[0]![0]).toMatchObject({
      primaryCrewId: "actuator-design-legion--actuator-legion",
      supportCrewIds: ["helm-order"],
      nodes: [
        { id: "seat-register", agentId: "ho-xulantu" },
        { id: "seat-receive", dependsOn: ["seat-register"] },
        { id: "chief-review", dependsOn: ["seat-receive"] },
      ],
    })
    await enterGoal(host, text + "\n单位：mm")
    await clickButton(host, "确认并开始执行")
    expect(onLaunch).toHaveBeenCalledTimes(1)
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("重新生成")
    await clickButton(host, "推荐团队并生成航海图")
    await clickButton(host, "确认并开始执行")
    expect(onLaunch.mock.calls[1]![0].goal).toContain("单位：mm")
    expect(onLaunch.mock.calls[1]![0].id).not.toBe(onLaunch.mock.calls[0]![0].id)
  })
  it("blocks a chosen Skill disappearing from inventory instead of silently submitting without it", async () => {
    const onLaunch = vi.fn().mockResolvedValue(undefined)
    const view = await renderVoyage(legionContext(), onLaunch, planningSkillGroups)
    await enterGoalAndCreatePlan(view.host, "执行器输入登记")
    await act(async () => (view.host.querySelector('input[type="checkbox"]') as HTMLInputElement).click())
    await view.rerenderGroups([])
    expect(buttonByText(view.host, "确认并开始执行").disabled).toBe(true)
    await clickButton(view.host, "确认并开始执行")
    expect(onLaunch).not.toHaveBeenCalled()
    expect(view.host.querySelector('[role="alert"]')?.textContent).toContain("所选 Skill")
    await clickButton(view.host, "清除选择")
    expect(buttonByText(view.host, "确认并开始执行").disabled).toBe(false)
  })

  it("carries only a user's explicit installed Skill choice into an eligible Legion launch and clears it", async () => {
    const onLaunch = vi.fn().mockResolvedValue(undefined)
    const { host } = await renderVoyage(legionContext(), onLaunch, planningSkillGroups)
    await enterGoalAndCreatePlan(host, "执行器输入登记")
    const checkbox = host.querySelector('input[type="checkbox"][value="local:planner"]') as HTMLInputElement
    expect(checkbox).not.toBeNull()
    expect(checkbox.checked).toBe(false)
    expect(host.textContent).not.toContain("Source only")
    await act(async () => checkbox.click())
    await clickButton(host, "确认并开始执行")
    expect(onLaunch.mock.calls[0]?.[1]).toEqual([{ kind: "skill", id: "local:planner", name: "Input planner" }])
    expect(checkbox.checked).toBe(false)
  })

  it("does not offer Legion selection to other crews or forward a removed choice", async () => {
    const onLaunch = vi.fn().mockResolvedValue(undefined)
    const view = await renderVoyage(legionContext(), onLaunch, planningSkillGroups)
    await enterGoalAndCreatePlan(view.host, "执行器输入登记")
    await act(async () => (view.host.querySelector('input[type="checkbox"]') as HTMLInputElement).click())
    await view.rerender(builtinRuntimeFleetContext)
    expect(view.host.querySelector('input[type="checkbox"]')).toBeNull()
    await clickButton(view.host, "确认并开始执行")
    expect(onLaunch.mock.calls[0]?.[1] ?? []).toEqual([])
  })

  it("shows a recoverable launch error instead of an unhandled rejected promise", async () => {
    const onLaunch = vi.fn().mockRejectedValue(new Error("sensitive provider diagnostics"))
    const { host } = await renderVoyage(builtinRuntimeFleetContext, onLaunch)
    await enterGoalAndCreatePlan(host, "测试任务")
    await clickButton(host, "确认并开始执行")
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("启航失败")
    expect(host.textContent).not.toContain("sensitive provider diagnostics")
    expect(buttonByText(host, "确认并开始执行").disabled).toBe(false)
  })
  it("recommends, displays, and launches an imported crew from one revision", async () => {
    const onLaunch = vi.fn().mockResolvedValue(undefined)
    const { host } = await renderVoyage(importedRuntimeFleetContext("aurora-pack"), onLaunch)

    await enterGoalAndCreatePlan(host, "请执行极光封签")

    expect(host.textContent).toContain("Aurora Watchtide")
    await clickButton(host, "确认并开始执行")
    expect(onLaunch).toHaveBeenCalledTimes(1)
    expect(onLaunch.mock.calls[0]![0].primaryCrewId).toBe("aurora-pack--watchtide")
    expect(onLaunch.mock.calls[0]![0].fleetRevision).toContain("aurora-pack@1.0.0")
  })

  it("disables a stale mission before effects and rebuilds it from the original trimmed goal", async () => {
    const onLaunch = vi.fn().mockResolvedValue(undefined)
    const view = await renderVoyage(importedRuntimeFleetContext("aurora-pack"), onLaunch)
    await enterGoalAndCreatePlan(view.host, "  请执行极光封签  ")
    await enterGoal(view.host, "不要替换已经生成的任务目标")

    view.rerenderWithoutFlushingEffects(builtinRuntimeFleetContext)
    expect(buttonByText(view.host, "确认并开始执行").disabled).toBe(true)
    await clickButton(view.host, "确认并开始执行")
    expect(onLaunch).not.toHaveBeenCalled()

    await view.flushEffects()
    expect(buttonByText(view.host, "确认并开始执行").disabled).toBe(false)
    expect(view.host.textContent).not.toContain("Aurora Watchtide")
    await clickButton(view.host, "确认并开始执行")
    expect(onLaunch).toHaveBeenCalledTimes(1)
    expect(onLaunch.mock.calls[0]![0].fleetRevision).toBe(builtinRuntimeFleetSnapshot.revision)
    expect(onLaunch.mock.calls[0]![0].primaryCrewId).not.toBe("aurora-pack--watchtide")
    expect(onLaunch.mock.calls[0]![0].goal).toBe("请执行极光封签")
  })
})
