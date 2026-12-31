// @vitest-environment happy-dom
import type { AppContextValue } from "@/components/AppContext"
import type { EngineeringReceipt, EngineeringResult } from "@/domain/xingchao/engineering.ts"

import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, expect, it, vi } from "vitest"
import { ActuatorSizing } from "./ActuatorSizing.tsx"
import { ActuatorTeam } from "./ActuatorTeam.tsx"
import { AppContext } from "@/components/AppContext"
import { sizingExample } from "@/domain/xingchao/actuator-sizing.ts"

;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  act(() => root?.unmount())
  root = undefined
  document.body.replaceChildren()
})
const base: EngineeringReceipt = {
  id: "ENG-1",
  createdAt: Date.UTC(2026, 11, 31, 5),
  demo: true,
  inputs: { ...sizingExample, targetN: "320" },
  revision: "34.3.2",
  configuration: "演练配置",
  assemblySha256: "a".repeat(64),
  digest: "b".repeat(64),
  parts: [{ code: "滑块", quantity: 2, instances: ["滑块-1", "滑块-2"], sha256: "c".repeat(64), configuration: "S1" }],
  clashes: [],
  files: ["01-transmission.json", "02-model.json", "03-interference.json", "04-BOM.csv"].map((name) => ({
    name,
    size: 256,
    sha256: "d".repeat(64),
  })),
  issues: [],
}

async function mount(initial: EngineeringReceipt[] = [], team = false, damaged = 0) {
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  let current = initial
  const onStarted = vi.fn()
  const invoke = vi.fn(
    async (
      name: string,
      ..._params: unknown[]
    ): Promise<EngineeringReceipt[] | EngineeringResult | unknown[] | number> => {
      if (name === "listEngineering") return current
      if (name === "engineeringDamageCount") return damaged
      if (name === "listTeams")
        return [
          {
            id: "team1",
            goal: "测试工程验收",
            createdAt: 100,
            updatedAt: 200,
            model: "demo",
            status: "paused",
            tasks: [],
            engineering: base,
          },
        ]
      return "done"
    },
  )
  let change = () => undefined as void
  const off = vi.fn()
  const context = {
    missionRunService: {
      invoke,
      serverEvents: {
        on: (event: string, fn: () => void) => {
          expect(event).toBe(team ? "teamsChanged" : "engineeringChanged")
          change = fn
          return off
        },
      },
    },
  } as unknown as AppContextValue
  await act(async () =>
    root!.render(
      <AppContext.Provider value={context}>
        {team ? (
          <ActuatorTeam ready goal="" />
        ) : (
          <ActuatorSizing onDraft={vi.fn()} hasDraft={false} onEngineeringStarted={onStarted} />
        )}
      </AppContext.Provider>,
    ),
  )
  const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label)!
  const click = async (label: string) => {
    await act(async () => button(label).click())
  }
  return {
    host,
    onStarted,
    invoke,
    button,
    click,
    off,
    update: async (next: EngineeringReceipt[], nextDamaged = damaged) => {
      current = next
      damaged = nextDamaged
      await act(async () => change())
    },
  }
}
const check = "连接 SOLIDWORKS 并执行工程检查"
const start = "发起六岗资料验收"
const download = "导出工程文件 ZIP"

it("sends the explicit local work point once, without a file path or automatic team request", async () => {
  const { click, button, invoke, host, onStarted } = await mount()
  expect(button(check).disabled).toBe(true)
  await click("填入演练示例")
  expect(button(check).disabled).toBe(false)
  expect(invoke.mock.calls).toEqual([["listEngineering"], ["engineeringDamageCount"]])
  const gate = Promise.withResolvers<EngineeringResult>()
  invoke.mockImplementationOnce(() => gate.promise)
  const trigger = button(check)
  act(() => {
    trigger.click()
    trigger.click()
  })
  expect(invoke.mock.calls[2]).toEqual(["collectEngineering", { inputs: sizingExample, demo: true }])
  expect(invoke).toHaveBeenCalledTimes(3)
  await act(async () => gate.resolve("cancelled"))
  expect(host.textContent).toContain("已取消")
  expect(onStarted).not.toHaveBeenCalled()
  await click("清空初算")
  expect(button(check).disabled).toBe(true)
})

it("keeps an older receipt independent of live inputs and targets only its ID for export and team review", async () => {
  const second = { ...base, id: "ENG-2", createdAt: base.createdAt + 1, issues: ["装配未解析"] }
  const { host, button, click, invoke, onStarted } = await mount([base, second])
  expect(host.textContent).toContain("装配未解析")
  expect(button(start).disabled).toBe(true)
  const select = host.querySelector("select")!
  act(() => {
    select.value = base.id
    select.dispatchEvent(new Event("change", { bubbles: true }))
  })
  expect(host.textContent).not.toContain("装配未解析")
  expect(button(start).disabled).toBe(false)
  await click("填入演练示例")
  expect(host.textContent).toContain("导出和验收使用所选记录")
  expect(host.textContent).toContain("P001 滑块")
  for (const value of [
    "目标 ≥ 320",
    "2 件",
    "滑块-2",
    "BOM.csv",
    "演练记录",
    "当前配置",
    "a".repeat(64),
    "b".repeat(64),
    "c".repeat(64),
    "d".repeat(64),
  ])
    expect(host.textContent).toContain(value)
  await click(download)
  expect(invoke).toHaveBeenLastCalledWith("exportEngineering", base.id)
  invoke.mockResolvedValueOnce("cancelled")
  await click(start)
  expect(onStarted).not.toHaveBeenCalled()
  await click(start)
  expect(invoke).toHaveBeenLastCalledWith("startEngineeringTeam", base.id)
  expect(onStarted).toHaveBeenCalledOnce()
})

it("prevents sending stale, incomplete, colliding or underpowered snapshots even when the issue list is empty", async () => {
  const { host, button, click, invoke, update } = await mount([base])
  for (const change of [
    { stale: true },
    { inputs: sizingExample },
    { inputs: { ...base.inputs, targetMmS: "11" } },
    { parts: [] },
    { files: [] },
    ...base.files.map((file) => ({ files: base.files.filter((row) => row !== file) })),
    { files: [...base.files.slice(0, 3), base.files[0]] },
    { files: base.files.map((entry, i) => (i ? entry : { ...entry, size: 0 })) },
    { files: base.files.map((entry, i) => (i ? entry : { ...entry, sha256: "" })) },
    { clashes: [{ first: "滑块-1", second: "滑块-2", volumeMm3: 0.006 }] },
  ]) {
    await update([{ ...base, ...change }])
    expect(button(start).disabled).toBe(true)
    await click(start)
  }
  expect(host.textContent).toContain("滑块-1 ↔ 滑块-2")
  expect(host.textContent).toContain("0.006 mm³")
  expect(
    invoke.mock.calls.every(([method]) => method === "listEngineering" || method === "engineeringDamageCount"),
  ).toBe(true)
})

it("accepts exact decimal speed equality and blocks a true deficit smaller than display precision", async () => {
  const inputs = { ...base.inputs, targetN: "1", ratio: "1", leadMm: "5.1", motorRpm: "100", targetMmS: "8.5" }
  const { button, click, invoke, update } = await mount([{ ...base, inputs }])
  expect(button(start).disabled).toBe(false)
  await click(start)
  expect(invoke).toHaveBeenLastCalledWith("startEngineeringTeam", base.id)
  // (600 - 10⁻⁷) × (600 + 10⁻⁷) is strictly below 60 × 10 × 600.
  await update([
    { ...base, inputs: { ...inputs, ratio: "10", leadMm: "600.0000001", motorRpm: "599.9999999", targetMmS: "600" } },
  ])
  expect(button(start).disabled).toBe(true)
})

it("warns when corrupt history was skipped but keeps new collection and healthy evidence available", async () => {
  const { host, button, click, invoke, update } = await mount([base], false, 2)
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("已跳过 2 条损坏的工程记录")
  expect(button(start).disabled).toBe(false)
  await click(download)
  expect(invoke).toHaveBeenLastCalledWith("exportEngineering", base.id)
  await click("填入演练示例")
  expect(button(check).disabled).toBe(false)
  await click(check)
  expect(invoke).toHaveBeenCalledWith("collectEngineering", { inputs: sizingExample, demo: true })
  await update([base], 0)
  expect(host.textContent).not.toContain("已跳过")
})

it("discards out-of-order reads and retains the previous evidence without forwarding raw errors", async () => {
  const { host, button, invoke, update } = await mount([base])
  const gate = Promise.withResolvers<EngineeringReceipt[]>()
  invoke.mockImplementationOnce(() => gate.promise)
  await update([base])
  await update([{ ...base, id: "ENG-3", stale: true }])
  await act(async () => gate.resolve([base]))
  expect(host.textContent).toContain("ENG-3")
  invoke.mockRejectedValueOnce(new Error("secret-user-path"))
  await update([])
  expect(host.textContent).not.toContain("secret-user-path")
  expect(host.textContent).toContain("读取失败")
  expect(host.textContent).toContain("ENG-3")
  expect(button(download).disabled).toBe(true)
})

it("shows engineering ID, mode and digest on the team without leaking part filenames", async () => {
  const { host } = await mount([], true)
  for (const text of ["工程检查", "演练资料", "ENG-1", base.digest]) expect(host.textContent).toContain(text)
  expect(host.textContent).not.toContain("滑块-1")
})
