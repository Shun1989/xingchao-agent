// @vitest-environment happy-dom
import type { MissionRunSummary } from "../../../electron/xingchao/mission-common.ts"
import type { DvpPlan } from "@/domain/xingchao/seat-dvp.ts"
import type { EvidenceFileResult, TestEvidenceDocument, TestEvidenceSummary } from "@/domain/xingchao/seat-evidence.ts"
import type { MissionHistoryState } from "@/hooks/useMissionRuns.ts"

import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, expect, it, vi } from "vitest"
import { seatGoal, changedSeatGoal, dvpGoal } from "../../../scripts/seat-handoff-fixture.ts"
import { MissionHistoryView } from "./MissionHistory.tsx"
import { readDvpInput } from "@/domain/xingchao/seat-dvp.ts"
import { readSeatInput } from "@/domain/xingchao/seat-handoff.ts"
import { I18nContext, translate } from "@/i18n/i18n"

;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const run: MissionRunSummary = {
  runId: "r1",
  missionId: "m1",
  goal: "测试任务",
  attempt: 1,
  status: "blocked",
  createdAt: 1000,
  updatedAt: 2000,
  sessionId: "s1",
  fleetRevision: "f1",
  events: [{ at: 2000, sequence: 3, type: "mission-recovery-blocked", status: "blocked", reason: "app_restarted" }],
}
let root: ReturnType<typeof createRoot> | undefined
async function mount(
  items = [run],
  options: {
    activeSessionId?: string
    fleetRevision?: string
    onRetry?: (run: MissionRunSummary) => Promise<void>
    error?: MissionHistoryState["error"]
    busy?: string
    hasDraft?: boolean
  } = {},
) {
  const onRetry = options.onRetry ?? vi.fn(async () => undefined)
  const repair = vi.fn(async () => undefined)
  const refresh = vi.fn(async () => undefined)
  const actions = {
    saveReminder: vi.fn(async (): Promise<EvidenceFileResult> => "done"),
    exportBrief: vi.fn(async (): Promise<EvidenceFileResult> => "done"),
    exportImpact: vi.fn(async (): Promise<EvidenceFileResult> => "done"),
    importReport: vi.fn(async (_runId: string): Promise<EvidenceFileResult> => "done"),
    exportTrace: vi.fn(async (_runId: string): Promise<EvidenceFileResult> => "done"),
    exportTemplate: vi.fn(async (_runId: string, _sampleId?: string): Promise<EvidenceFileResult> => "done"),
  }
  const open = vi.fn()
  const draft = vi.fn()
  const history: MissionHistoryState = {
    items,
    loading: false,
    error: options.error ?? null,
    busy: options.busy ?? null,
    refresh,
    repair,
  }
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root!.render(
      <I18nContext.Provider
        value={{ locale: "zh-CN", setLocale: () => undefined, t: (key, vars) => translate("zh-CN", key, vars) }}
      >
        <MissionHistoryView
          hasDraft={options.hasDraft}
          onDraft={draft}
          history={history}
          fleetRevision={options.fleetRevision ?? "f1"}
          activeSessionId={options.activeSessionId ?? "s1"}
          onRetry={onRetry}
          onOpenSession={open}
          evidenceActions={actions}
        />
      </I18nContext.Provider>,
    ),
  )
  const click = async (label: string) => {
    const button = [...host.querySelectorAll("button")].find((item) => item.textContent === label)
    if (!button) throw new Error(`Missing button ${label}`)
    await act(async () => button.click())
  }
  return { host, click, onRetry, repair, open, actions, refresh, draft }
}
afterEach(() => {
  act(() => root?.unmount())
  root = undefined
  document.body.replaceChildren()
})
it("requires confirmation, cancels without sending, and guards repeated confirmation clicks", async () => {
  let resolve!: () => void
  const send = vi.fn(
    () =>
      new Promise<void>((done) => {
        resolve = done
      }),
  )
  const { host, click } = await mount([run], { onRetry: send })
  await click("重新执行")
  expect(host.textContent).toContain("不是断点续跑")
  await click("取消")
  expect(send).not.toHaveBeenCalled()
  await click("重新执行")
  const confirm = [...host.querySelectorAll("button")].find((b) => b.textContent === "确认重新执行")!
  act(() => {
    confirm.click()
    confirm.click()
  })
  expect(send).toHaveBeenCalledExactlyOnceWith(run)
  await act(async () => resolve())
})
it.each([
  [[run, { ...run, runId: "r2", attempt: 2, status: "running" as const }], {}],
  [[run], { fleetRevision: "changed" }],
  [[run], { activeSessionId: "other" }],
  [[{ ...run, sessionId: undefined }], {}],
  [[{ ...run, status: "completed" as const }], {}],
])(
  "does not offer retry for old, stale, missing-session, wrong-session or completed attempts",
  async (items, options) => {
    const { host } = await mount(items, options)
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === "重新执行" && !b.disabled)).toBe(false)
  },
)

it("keeps a superseded receipt visible as evidence but disables retries and shows affected entries", async () => {
  const handoff: NonNullable<MissionRunSummary["handoff"]> = {
    schema: 1,
    identity: "DEMO/SEAT-97",
    input: readSeatInput(seatGoal).input,
    from: { crewId: "helm-order", agentId: "ho-xulantu" },
    to: { crewId: "actuator-design-legion--actuator-legion", agentId: "actuator-design-legion--actuator-captain" },
    decision: "accepted",
    issues: [],
    previousRunId: null,
    changedFields: [],
    affected: [],
    review: null,
    delivery: {
      version: "A",
      designInputId: "I-01",
      riskId: "R-01",
      risk: "间隙",
      verificationId: "DV-01",
      criterion: "20 ± 1 mm",
      measured: null,
      result: "not-run",
    },
  }
  const { host } = await mount([
    { ...run, goal: seatGoal, handoff, supersededBy: "B" },
    {
      ...run,
      runId: "r2",
      missionId: "m2",
      sessionId: undefined,
      goal: changedSeatGoal,
      handoff: {
        ...handoff,
        input: readSeatInput(changedSeatGoal).input,
        decision: "review-required",
        previousRunId: run.runId,
        delivery: null,
        affected: ["I-01", "R-01", "DV-01"],
      },
    },
  ])
  expect(host.textContent).toContain("已被 B 版替代")
  expect(host.textContent).toContain("待重评")
  expect(host.textContent).toContain("I-01、R-01、DV-01")
  expect(host.textContent).not.toContain("原对话当前不可用")
  expect(host.textContent).not.toContain("重新执行")
})

it("orders event history by durable sequence", async () => {
  const { host } = await mount([
    {
      ...run,
      events: [
        { at: 3000, sequence: 3, type: "mission-recovery-blocked", status: "blocked", reason: "app_restarted" },
        { at: 1000, sequence: 1, type: "mission-admitted", status: "admitted" },
        { at: 2000, sequence: 2, type: "mission-started", status: "running" },
      ],
    },
  ])
  const sequences = [...host.querySelectorAll("ol li")].map((item) => item.textContent?.trim().slice(0, 2))
  expect(sequences).toEqual(["#1", "#2", "#3"])
})

it("directs a record without an original chat to replanning", async () => {
  const { host } = await mount([{ ...run, sessionId: undefined }])
  expect(host.textContent).toContain("原对话当前不可用")
  expect([...host.querySelectorAll("button")].some((button) => button.textContent === "重新执行")).toBe(false)
})
it("repairs a failed write without offering another execution and opens the original chat", async () => {
  const { click, repair, onRetry, open } = await mount([{ ...run, status: "running", persistencePending: true }])
  await click("重试保存")
  expect(repair).toHaveBeenCalledExactlyOnceWith("r1")
  expect(onRetry).not.toHaveBeenCalled()
  await click("打开原对话")
  expect(open).toHaveBeenCalledExactlyOnceWith("s1")
})
it("retains history and a generic error when execution is rejected", async () => {
  const { host, click } = await mount([run], {
    onRetry: async () => {
      throw new Error("secret-local-path")
    },
  })
  await click("重新执行")
  await click("确认重新执行")
  expect(host.querySelector('[role="alert"]')).not.toBeNull()
  expect(host.textContent).toContain("测试任务")
  expect(host.textContent).not.toContain("secret-local-path")
})

const plan: DvpPlan = {
  id: "DEMO/SEAT-97@A/DV-01/P1",
  identity: "DEMO/SEAT-97",
  sourceRunId: "source",
  sourceMissionId: "source-mission",
  knowledgeBinding: "demo",
  requirement: readSeatInput(seatGoal).input,
  review: null,
  designInputId: "DI-01",
  riskId: "R-01",
  risk: "间隙",
  criterion: "20 ± 1 mm",
  limits: { minimumMm: "19", maximumMm: "21" },
  input: readDvpInput(dvpGoal).input,
  from: "design",
  to: "validation",
  method: "测量行程",
  preconditions: ["确认工况"],
  report: { status: "not-run", actualDate: null, measured: null, reportReference: null, verdict: null, approval: null },
}
const planned: MissionRunSummary = {
  ...run,
  runId: "plan-run",
  status: "completed",
  goal: dvpGoal,
  dvp: { schema: 1, decision: "planned", issues: [], plan },
}

function report(decision?: "return" | "accept"): TestEvidenceSummary {
  const demo = decision !== "accept"
  const base = {
    schema: 1 as const,
    demo,
    planId: plan.id,
    planRunId: planned.runId,
    date: "2026-12-01",
    author: "试验员",
    reference: "DOC-20",
  }
  const setup = {
    configuration: plan.input.样件配置,
    method: plan.input.方法依据,
    equipment: plan.input.测量设备,
    unit: "mm" as const,
  }
  const sampleId = "SL-02"
  const first = [
    { sampleId: "SL-01", measuredMm: "19.0" },
    { sampleId, measuredMm: "21.000000001" },
    { sampleId: "SL-03", measuredMm: "20.5" },
  ]
  const latest = { sampleId, measuredMm: "20.120" }
  const docs: TestEvidenceDocument[] = [
    { ...base, ...setup, id: "INIT", kind: "initial", samples: first, pdfSha256: "a".repeat(64) },
    { ...base, id: "C1", kind: "correction", sampleId, failureId: "INIT", cause: "夹具偏移", action: "重新定位" },
    { ...base, ...setup, id: "R1", kind: "retest", correctionId: "C1", samples: [{ sampleId, measuredMm: "21.7" }] },
    { ...base, id: "C2", kind: "correction", sampleId, failureId: "R1", cause: "定位销间隙", action: "更换定位销" },
    { ...base, ...setup, id: "R2", kind: "retest", correctionId: "C2", samples: [latest] },
  ]
  if (decision)
    docs.push({
      ...base,
      id: "V1",
      author: "独立复核员",
      kind: "review",
      sampleId,
      retestId: "R2",
      decision,
      comment: decision === "return" ? "复验方法待澄清" : "核对原件",
    })
  return {
    demo,
    status: decision === "accept" ? "closed" : "open",
    records: docs.map((document, i) => ({
      document,
      importedAt: Date.parse(base.date),
      sequence: i + 1,
      sha256: String(i).repeat(64),
    })),
    samples: [
      { ...first[0], status: "within-limits", lastId: "INIT" },
      {
        ...latest,
        status: decision === "accept" ? "closed" : decision === "return" ? "needs-correction" : "needs-review",
        lastId: decision === "accept" ? "V1" : "R2",
      },
      { ...first[2], status: "within-limits", lastId: "INIT" },
    ],
  }
}

it("keeps unsaved project notes across project switches and locates the matching report beyond page one", async () => {
  const makeSource = (identity: string, id: string): MissionRunSummary => ({
    ...run,
    goal: seatGoal,
    runId: id,
    status: "completed",
    handoff: {
      schema: 1,
      identity,
      input: { ...plan.requirement, 需求ID: identity.split("/")[1]! },
      decision: "accepted",
      issues: [],
      changedFields: [],
      affected: [],
      previousRunId: null,
      review: null,
      from: { crewId: "helm-order", agentId: "ho-xulantu" },
      to: { crewId: "legion", agentId: "reviewer" },
      delivery: {
        version: "A",
        designInputId: "I-01",
        riskId: "R-01",
        risk: plan.risk,
        verificationId: identity + "@A/DV-01",
        criterion: plan.criterion,
        measured: null,
        result: "not-run",
      },
    },
  })
  const { host, click, actions, draft } = await mount([
    makeSource("DEMO/SEAT-97", "source"),
    makeSource("DEMO/SEAT-98", "other"),
    ...Array.from({ length: 22 }, (_, i) => ({ ...run, runId: "other" + i })),
    { ...planned, evidence: report() },
  ])
  const choose = async (id: string) => {
    await act(async () =>
      [...host.querySelectorAll<HTMLButtonElement>(".xc-desk nav button")]
        .find((b) => b.textContent?.includes(id))!
        .click(),
    )
  }
  await choose("SEAT-97")
  const edit = host.querySelector<HTMLTextAreaElement>(".xc-desk textarea")!
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(edit, "跟进复验单号")
    edit.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await choose("SEAT-98")
  expect(host.querySelector<HTMLTextAreaElement>(".xc-desk textarea")!.value).toBe("")
  await click("起草 DVP&R")
  expect(draft.mock.calls[0]![0]).toContain("DEMO/SEAT-98@A/DV-01")
  await choose("SEAT-97")
  expect(host.querySelector<HTMLTextAreaElement>(".xc-desk textarea")!.value).toBe("跟进复验单号")
  await click("保存便笺")
  expect(actions.saveReminder).toHaveBeenCalledWith("source", { text: "跟进复验单号", revision: 0, pinned: false })
  await click("导出六岗交接单")
  expect(actions.exportBrief).toHaveBeenCalledWith("source")
  expect(host.querySelector('[data-run="plan-run"]')).toBeNull()
  await click("查看待复核件")
  expect(host.querySelectorAll<HTMLDetailsElement>('[data-run="plan-run"] details')[1]!.open).toBe(true)
})

it("binds the initial template and import to the plan run, serializes clicks and refreshes only after a write", async () => {
  const { host, actions, refresh, click } = await mount([planned])
  expect(host.textContent).toContain("计划任务编号　plan-run")
  expect(host.textContent).toContain("demo 设为 false")
  await click("导出初测模板")
  expect(actions.exportTemplate).toHaveBeenCalledExactlyOnceWith("plan-run")
  let finish!: (result: EvidenceFileResult) => void
  actions.importReport.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  const button = [...host.querySelectorAll("button")].find((b) => b.textContent === "导入试验记录")!
  act(() => {
    button.click()
    button.click()
  })
  expect(actions.importReport).toHaveBeenCalledExactlyOnceWith("plan-run")
  expect(button.disabled).toBe(true)
  await act(async () => finish("cancelled"))
  expect(host.textContent).toContain("已取消")
  actions.importReport
    .mockResolvedValueOnce("duplicate")
    .mockResolvedValueOnce("attachment")
    .mockRejectedValueOnce(new Error("secret-local-path"))
  await click("导入试验记录")
  expect(host.textContent).toContain("未重复写入")
  await click("导入试验记录")
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("PDF")
  await click("导入试验记录")
  expect(host.textContent).not.toContain("secret-local-path")
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("文件操作未完成")
  expect(refresh).not.toHaveBeenCalled()
  await click("导入试验记录")
  expect(refresh).toHaveBeenCalledOnce()
  expect(host.textContent).toContain("试验记录已导入")
})

it("keeps a superseded plan exportable, shows the failed retest and preserves review history and raw precision", async () => {
  const { host, actions, click } = await mount([{ ...planned, dvpStale: "已有新版计划", evidence: report("return") }])
  expect(host.textContent).not.toMatch(/导入试验记录|导出整改模板|均未取得|试验待验证/)
  for (const label of [
    "演练数据",
    "未取得制造批准",
    "计划已过期",
    "21.000000001",
    "20.120",
    "复验超差",
    "21.7",
    "更换定位销",
    "复验在判据内",
    "复核退回，待整改",
    "复验方法待澄清",
    "独立复核员",
    "a".repeat(64),
    "0".repeat(64),
  ])
    expect(host.textContent).toContain(label)
  await click("导出追溯记录")
  expect(actions.exportTrace).toHaveBeenCalledExactlyOnceWith("plan-run")
})

it("shows a closed formal record without offering a new template or implying manufacturing approval", async () => {
  const { host } = await mount([
    { ...planned, evidence: report("accept") },
    { ...planned, runId: "another", missionId: "m2" },
  ])
  expect(host.textContent).not.toMatch(/演练数据|导入试验记录|导出初测模板|试验待验证|均未取得/)
  expect(host.textContent).toContain("正式报告 · 异常已闭环")
  expect(host.textContent).toContain("未取得制造批准")
  expect(host.textContent).toContain("同版计划的试验记录见任务　plan-run")
})

it("offers only the appropriate per-sample next step and filters the record log with the sample table", async () => {
  const evidence = report()
  const initial = evidence.records[0].document
  if (initial.kind !== "initial") throw new Error("Expected initial record")
  initial.samples[0].measuredMm = "17"
  evidence.samples[0] = { ...initial.samples[0], status: "needs-correction", lastId: "INIT" }
  const { host, click, actions } = await mount([{ ...planned, evidence }])
  expect(host.textContent).toContain("演练记录 · 异常未闭环")
  await click("导出整改模板")
  await click("导出复核模板")
  expect(actions.exportTemplate.mock.calls).toEqual([
    ["plan-run", "SL-01"],
    ["plan-run", "SL-02"],
  ])
  act(() => host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click())
  expect(host.querySelectorAll("tbody tr")).toHaveLength(2)
  const input = host.querySelector<HTMLInputElement>('input[type="search"]')!
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "sl-01")
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
  expect(host.querySelectorAll("tbody tr")).toHaveLength(1)
  expect(host.textContent).not.toContain("夹具偏移")
  expect(host.textContent).not.toContain("导出复核模板")
})

it("keeps the sample table bounded, including unresolved samples beyond page one", async () => {
  const evidence = report()
  const initial = evidence.records[0].document
  if (initial.kind !== "initial") throw new Error("Expected initial record")
  for (let index = 4; index <= 1000; index++) {
    const reading = { sampleId: "SL-" + index, measuredMm: index === 21 ? "25" : "20" }
    initial.samples.push(reading)
    evidence.samples.push({ ...reading, lastId: "INIT", status: index === 21 ? "needs-correction" : "within-limits" })
  }
  const { host, click, actions } = await mount([
    {
      ...planned,
      evidence,
      dvp: {
        schema: 1,
        decision: "planned",
        issues: [],
        plan: { ...plan, input: { ...plan.input, 样件数量: "1000" } },
      },
    },
  ])
  expect(host.querySelectorAll("tbody tr")).toHaveLength(20)
  expect(host.textContent).not.toContain("SL-21")
  await click("下一页")
  expect(host.querySelectorAll("tbody tr")).toHaveLength(20)
  expect(host.textContent).toContain("SL-21")
  await click("导出整改模板")
  expect(actions.exportTemplate).toHaveBeenCalledExactlyOnceWith("plan-run", "SL-21")
  act(() => host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click())
  expect(host.querySelectorAll("tbody tr")).toHaveLength(2)
  expect(host.textContent).toContain("SL-02")
})

it.each([
  [[run], {}],
  [[{ ...planned, status: "running" as const }], {}],
  [[{ ...planned, dvp: { schema: 1 as const, decision: "returned" as const, issues: ["缺项"], plan: null } }], {}],
  [[{ ...planned, persistencePending: true }], {}],
  [[planned], { fleetRevision: "other" }],
  [[planned], { error: "read" as const }],
  [[planned], { busy: run.runId }],
  [[planned, { ...planned, runId: "new", attempt: 2, status: "running" as const }], {}],
])(
  "does not allow imports on ordinary, incomplete, returned, unsaved, stale or busy history",
  async (items, options) => {
    const { host } = await mount(items, options)
    expect(
      [...host.querySelectorAll("button")].some(
        (button) => !button.disabled && /导入试验记录|导出初测模板/.test(button.textContent ?? ""),
      ),
    ).toBe(false)
  },
)
