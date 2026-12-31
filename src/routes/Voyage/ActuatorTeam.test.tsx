import type { AppContextValue } from "@/components/AppContext"
// @vitest-environment happy-dom
import type { Specialist, TeamResult, TeamRun, TeamTask } from "@/domain/xingchao/actuator-team.ts"

import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, expect, it, vi } from "vitest"
import { seatGoal, dvpGoal } from "../../../scripts/seat-handoff-fixture.ts"
import { ActuatorTeam } from "./ActuatorTeam.tsx"
import { AppContext } from "@/components/AppContext"
import { reviewerOf, specialists } from "@/domain/xingchao/actuator-team.ts"

;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: ReturnType<typeof createRoot> | null = null
afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.replaceChildren()
})

function makeRun(id: string, extra: Partial<TeamRun> = {}): TeamRun {
  return {
    id,
    goal: "核对推力与导程 " + id,
    createdAt: 1,
    updatedAt: 2000,
    model: "demo-local",
    modelBinding: "0".repeat(64),
    knowledgeDigest: "1".repeat(64),
    fleetRevision: "f",
    status: "running",
    tasks: [],
    ...extra,
  }
}
function job(owner: Specialist, version = 1, peer = false): TeamTask {
  return {
    id: owner + version + (peer ? "-r" : ""),
    role: peer ? reviewerOf[owner] : owner,
    owner,
    version,
    startedAt: 1,
    endedAt: 9,
    kind: peer ? "review" : "work",
    output: peer
      ? { kind: "review", decision: "approve", comment: "已核对本版依据" }
      : {
          kind: "work",
          deliverable: "待复核稿件 " + owner + " / " + version,
          evidence: ["计算单 A 版"],
          unresolved: [],
        },
  }
}
const approved = () => [...specialists.map((s) => job(s)), ...specialists.map((s) => job(s, 1, true))]
const returned: TeamTask = {
  id: "final-1",
  owner: "chief",
  role: "chief",
  version: 1,
  kind: "chief",
  startedAt: 11,
  endedAt: 12,
  output: {
    kind: "chief",
    decision: "return",
    comment: "请补充传动效率依据",
    returns: [{ role: "transmission", reason: "效率缺少来源" }],
  },
}
const final: TeamTask = {
  ...returned,
  id: "final-2",
  version: 2,
  output: { kind: "chief", decision: "accept", comment: "六岗资料已核对", returns: [] },
}

async function setup(rows: TeamRun[] = [], goal = "检查丝杠减速器") {
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  let changed = () => undefined as void
  const off = vi.fn()
  const invoke = vi.fn(
    async (op: string, ..._args: unknown[]): Promise<TeamRun[] | TeamResult> => (op === "listTeams" ? rows : "done"),
  )
  const service = {
    invoke,
    serverEvents: {
      on: (name: string, listener: () => void) => {
        expect(name).toBe("teamsChanged")
        changed = listener
        return off
      },
    },
  }
  const props = { goal, ready: true, focusId: 0 }
  const render = async (p: Partial<typeof props> = {}) => {
    Object.assign(props, p)
    await act(async () =>
      root!.render(
        <AppContext.Provider value={{ missionRunService: service } as unknown as AppContextValue}>
          <ActuatorTeam {...props} />
        </AppContext.Provider>,
      ),
    )
  }
  await render()
  const get = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name)
  const click = async (name: string) => {
    await act(async () => get(name)!.click())
  }
  return {
    host,
    render,
    off,
    get,
    click,
    invoke,
    update: async (next: TeamRun[]) => {
      rows = next
      await act(async () => changed())
    },
  }
}

it("requires a current ordinary goal, explicit launch and an installed team, without exposing a path or accepting double clicks", async () => {
  const { host, invoke, get, render } = await setup([], "")
  const start = () => get("核对并发起协作")!
  expect(host.querySelector("#actuator-team")?.hasAttribute("open")).toBe(false)
  for (const args of [
    { goal: "  " },
    { goal: seatGoal },
    { goal: dvpGoal },
    { goal: "a".repeat(4001) },
    { goal: "可用", ready: false },
  ]) {
    await render(args)
    expect(start().disabled).toBe(true)
  }
  expect(invoke.mock.calls).toEqual([["listTeams"]])
  await render({ goal: "  检查导程 ", ready: true })
  for (const label of ["最多 4 路", "13 次请求", "最多 39 次", "可能计费", "不执行工具"])
    expect(host.textContent).toContain(label)
  let settle!: (value: TeamResult) => void
  invoke.mockImplementationOnce(
    () =>
      new Promise<TeamResult>((resolve) => {
        settle = resolve
      }),
  )
  act(() => {
    start().click()
    start().click()
  })
  expect(invoke.mock.calls.filter(([op]) => op === "startTeam")).toEqual([["startTeam", { goal: "检查导程" }]])
  expect(start().disabled).toBe(true)
  await act(async () => settle("cancelled"))
  expect(host.textContent).toContain("已取消操作")
  expect(start().disabled).toBe(false)
  invoke.mockRejectedValueOnce(new Error("SECRET:/local-file"))
  await act(async () => start().click())
  expect(host.textContent).not.toContain("SECRET")
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("刷新记录")
})

it("tracks individual claims, peer returns, new versions and an independent final decision without treating old approvals as current", async () => {
  const first = makeRun("first", {
    tasks: specialists.slice(0, 4).map((s) => ({ ...job(s), endedAt: undefined, output: undefined })),
  })
  const { host, get, update } = await setup([first])
  expect(host.textContent).toContain("执行中 4 / 4")
  expect(get("核对并发起协作")!.disabled).toBe(true)
  expect(get("导出协作记录")!.disabled).toBe(true)
  const status = () => host.querySelectorAll(".xc-team-grid")[1]!.textContent
  const peer = job("transmission", 1, true)
  peer.output = { kind: "review", decision: "return", comment: "复核员要求补正推力" }
  const failed = job("transmission")
  failed.output = {
    kind: "work",
    deliverable: "旧稿 <img src='bad'>",
    evidence: ["曲线来源 A"],
    unresolved: ["效率不足"],
  }
  await update([{ ...first, tasks: [failed, peer] }])
  expect(status()).toContain("退回原岗整改")
  expect(status()).toContain("衡舟复核")
  expect(host.querySelector("img")).toBeNull()
  for (const label of ["效率不足", "曲线来源 A", "复核员要求补正推力"]) expect(host.textContent).toContain(label)
  await update([{ ...first, tasks: [...approved(), returned] }])
  expect(status()).toContain("终审退回")
  expect(host.textContent).toContain("效率缺少来源")
  expect(host.querySelectorAll(".xc-team-row")[1]!.textContent).toContain("效率缺少来源")
  expect(host.querySelectorAll(".xc-team-row")[0]!.textContent).not.toContain("效率缺少来源")
  expect(host.textContent).toContain("本版复核通过 5 / 6")
  const reworked = [...approved(), returned, job("transmission", 2)]
  await update([{ ...first, tasks: reworked }])
  expect(status()).toContain("第 2 稿")
  expect(status()).toContain("待复核")
  expect(host.textContent).toContain("本版复核通过 5 / 6")
  expect(host.textContent).not.toContain("已通过任务验收")
  await update([{ ...first, status: "accepted", tasks: [...reworked, job("transmission", 2, true), final] }])
  expect(host.textContent).toContain("本版复核通过 6 / 6")
  expect(host.textContent).toContain("六岗资料已核对")
  expect(host.textContent).toContain("第 1 轮终审")
  expect(host.textContent).toContain("已通过任务验收")
  expect(get("停止协作")).toBeUndefined()
})

it("targets the selected history ID and checks stale, interrupted, blocked and re-focused project runs", async () => {
  const paused = makeRun("p", {
    status: "paused",
    reason: "interrupted",
    sourceLabel: "样件评审",
    sourceRunId: "demo-project",
  })
  const running = makeRun("r", { createdAt: 4 })
  const { host, render, invoke, click, update, off, get } = await setup([paused, running])
  await click("停止协作")
  expect(invoke).toHaveBeenCalledWith("stopTeam", "r")
  const select = host.querySelector("select")!
  await act(async () => {
    select.value = "p"
    select.dispatchEvent(new Event("change", { bubbles: true }))
  })
  expect(host.textContent).toContain("样件评审")
  expect(host.textContent).toContain("上次协作中断")
  expect(get("继续协作")!.disabled).toBe(true)
  await click("导出协作记录")
  expect(invoke).toHaveBeenCalledWith("exportTeam", "p")
  await render({ focusId: 1 })
  expect(host.querySelector("details")!.open).toBe(true)
  expect(select.value).toBe("r")
  await update([paused])
  await click("继续协作")
  expect(invoke).toHaveBeenCalledWith("resumeTeam", "p")
  await update([{ ...paused, stale: true }])
  expect(get("继续协作")).toBeUndefined()
  expect(host.textContent).toContain("历史状态")
  await update([{ ...paused, status: "blocked", reason: "limit" }])
  expect(get("继续协作")).toBeUndefined()
  expect(host.textContent).toContain("已到调用或整改上限")
  act(() => root!.unmount())
  root = null
  expect(off).toHaveBeenCalledOnce()
})

it("ignores delayed reloads and keeps stop available if the latest refresh fails", async () => {
  const { invoke, get, host, click, update } = await setup([makeRun("live")])
  let settle!: (rows: TeamRun[]) => void
  invoke.mockImplementationOnce(
    () =>
      new Promise<TeamRun[]>((resolve) => {
        settle = resolve
      }),
  )
  await click("刷新协作记录")
  await update([makeRun("new")])
  await act(async () => settle([makeRun("obsolete")]))
  expect(host.textContent).toContain("核对推力与导程 new")
  expect(host.textContent).not.toContain("obsolete")
  invoke.mockRejectedValueOnce(new Error("sensitive"))
  await click("刷新协作记录")
  expect(host.textContent).toContain("协作记录读取失败")
  expect(get("停止协作")!.disabled).toBe(false)
  expect(get("导出协作记录")!.disabled).toBe(true)
  expect(host.textContent).not.toContain("sensitive")
})
