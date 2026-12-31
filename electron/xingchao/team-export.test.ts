import type { Specialist, TeamRun, TeamTask } from "../../src/domain/xingchao/actuator-team.ts"

import { expect, it } from "vitest"
import { people, reviewerOf, specialists } from "../../src/domain/xingchao/actuator-team.ts"
import { teamMarkdown } from "./team-export.ts"
import { claimDigest, resultDigest, parseTeamLedger } from "./team-state.ts"

const base = Date.UTC(2026, 11, 31, 4)
function fixture(): TeamRun {
  return {
    id: "TEAM-DEMO-1",
    goal: "DEMO 座椅执行器的试验准备复核",
    sourceRunId: "PLAN-RUN-B-1",
    sourceLabel: "DEMO/SEAT-97@B/DV-01/P1",
    sourceDigest: "a".repeat(64),
    fleetRevision: "demo-fleet@1.0.1",
    knowledgeDigest: "b".repeat(64),
    model: "local-demo",
    modelBinding: "c".repeat(64),
    createdAt: base,
    updatedAt: base + 60000,
    status: "running",
    tasks: [],
  }
}

function append(run: TeamRun, task: Omit<TeamTask, "startedAt" | "endedAt">) {
  const startedAt = base + run.tasks.length * 1000
  const item: TeamTask = { ...task, startedAt, endedAt: startedAt + 500 }
  item.inputDigest = claimDigest(run, item, run.tasks)
  item.resultDigest = resultDigest(item)
  run.tasks.push(item)
}

function deliver(run: TeamRun, owner: Specialist, version: number, unresolved: string[] = []) {
  append(run, {
    role: owner,
    owner,
    kind: "work",
    version,
    id: "draft-" + owner + "-" + version,
    output: {
      kind: "work",
      deliverable: people[owner] + "交付 " + version,
      evidence: ["DEMO-B 第 " + version + " 页"],
      unresolved,
    },
  })
}

function review(run: TeamRun, owner: Specialist, version: number, reason?: string) {
  append(run, {
    role: reviewerOf[owner],
    owner,
    kind: "review",
    version,
    id: "review-" + owner + "-" + version,
    output: {
      kind: "review",
      decision: reason ? "return" : "approve",
      comment: reason ?? "已核对所列依据",
    },
  })
}

function firstPass(run: TeamRun) {
  for (const role of specialists) deliver(run, role, 1)
  for (const role of specialists) review(run, role, 1)
}

it("exports all six latest roles, original assignments, review records and the final acceptance boundary", () => {
  const run = fixture()
  firstPass(run)
  append(run, {
    kind: "chief",
    version: 1,
    id: "final-1",
    owner: "chief",
    role: "chief",
    output: {
      kind: "chief",
      decision: "accept",
      comment: "六项资料均已完成交叉复核。",
      returns: [],
    },
  })
  run.status = "accepted"
  const original = structuredClone(run)
  const text = teamMarkdown(parseTeamLedger({ schema: 1, runs: [run] })[0]!)
  expect(run).toEqual(original)
  for (const role of specialists) {
    expect(text).toContain("归属　" + people[role] + "　执行　" + people[reviewerOf[role]])
    expect(text).toContain("draft-" + role + "-1 / review-" + role + "-1")
    expect(text).toContain(people[role] + "交付 1")
  }
  for (const token of [
    "第 1 轮 · 资料验收通过",
    "六项资料均已完成交叉复核。",
    "PLAN-RUN-B-1",
    "DEMO/SEAT-97@B/DV-01/P1",
    "a".repeat(64),
    "b".repeat(64),
    "13 次尝试",
    "最多 39 次请求",
    "2026-12-31T04:00:00.000Z",
    "以模型服务商账单为准",
    "验收范围仅限工程资料",
  ])
    expect(text).toContain(token)
  expect(text).not.toContain(run.modelBinding)
  expect(teamMarkdown(run, true)).toContain("原任务状态")
  expect(teamMarkdown({ ...run, stale: true })).toContain("历史快照")
})

it("keeps rejected work and unresolved items, linking the correction to the old draft and peer decision", () => {
  const run = fixture()
  for (const role of specialists) deliver(run, role, 1, role === "transmission" ? ["速比定义缺失"] : [])
  for (const role of specialists) review(run, role, 1, role === "transmission" ? "请注明输入端与输出端" : undefined)
  deliver(run, "transmission", 2)
  const text = teamMarkdown(parseTeamLedger({ schema: 1, runs: [run] })[0]!)
  for (const token of [
    "齿澜交付 1",
    "DEMO-B 第 1 页",
    "速比定义缺失",
    "请注明输入端与输出端",
    "齿澜交付 2",
    "第 2 稿 · 原岗整改",
    "对应稿件　draft-transmission-1",
    "上版稿件　draft-transmission-1　退回记录　review-transmission-1",
  ])
    expect(text).toContain(token)
  expect(text).toContain("第 2 稿 | 衡舟 | 待交叉复核")
  expect(text).not.toContain("资料验收通过")
})

it("shows a targeted chief return until that original owner submits another version", () => {
  const run = fixture()
  firstPass(run)
  append(run, {
    kind: "chief",
    version: 1,
    id: "final-1",
    owner: "chief",
    role: "chief",
    output: {
      kind: "chief",
      decision: "return",
      comment: "复查基准",
      returns: [{ role: "assembly", reason: "端点引用需一致" }],
    },
  })
  const current = teamMarkdown(parseTeamLedger({ schema: 1, runs: [run] })[0]!)
  expect(current).toContain("装配接口 | 合隼 | 端点引用需一致")
  expect(current).toContain("终审退回，待原岗整改")
  deliver(run, "assembly", 2)
  review(run, "assembly", 2)
  append(run, {
    kind: "chief",
    version: 2,
    id: "final-2",
    owner: "chief",
    role: "chief",
    output: {
      kind: "chief",
      decision: "accept",
      comment: "已复查基准",
      returns: [],
    },
  })
  run.status = "accepted"
  const text = teamMarkdown(parseTeamLedger({ schema: 1, runs: [run] })[0]!)
  expect(text).toContain("退回记录　final-1")
  expect(text).toContain("端点引用需一致")
  expect(text).toContain("draft-assembly-2 / review-assembly-2")
  expect(text).toContain("最近一次终审 · 第 2 轮 · 资料验收通过")
  expect(text).not.toContain("待原岗整改")
})

it("keeps incomplete, paused, failed and superseded attempts distinct from accepted work", () => {
  const run = fixture()
  expect(teamMarkdown(run)).toContain("尚无领取记录")
  run.tasks.push({ id: "first", kind: "work", role: "input", owner: "input", startedAt: base, version: 1 })
  expect(teamMarkdown(run)).toContain("已领取，未交回")
  expect(teamMarkdown(run)).toContain("结束　未结束")
  Object.assign(run.tasks[0], { error: "cancelled", endedAt: base + 100 })
  expect(teamMarkdown({ ...run, status: "paused", reason: "cancelled" })).toContain("已取消本轮执行")
  append(run, { id: "second", kind: "work", role: "input", owner: "input", version: 1, error: "timeout" })
  const blocked = teamMarkdown({ ...run, status: "blocked", reason: "limit" })
  for (const token of ["达到请求或稿次上限", "已取消本轮执行", "请求超时", "尚未验收"]) expect(blocked).toContain(token)
  expect(blocked).not.toContain("资料验收通过")
  expect(teamMarkdown({ ...run, status: "blocked", reason: "stale" })).toContain("历史快照")
})

it("escapes untrusted metadata, model output, bidi marks and links without adding new headings or table cells", () => {
  const value = "| [图纸](https://example.org)\n## 伪造结论\u202e <img> &#60; www.example.org"
  const run = { ...fixture(), goal: value, model: value, sourceLabel: value }
  append(run, {
    kind: "work",
    role: "drawing",
    owner: "drawing",
    version: 1,
    id: "draft",
    output: {
      kind: "work",
      deliverable: value,
      evidence: [value],
      unresolved: [value],
    },
  })
  const text = teamMarkdown(run)
  for (const token of ["| [图纸]", "https://", "\n## 伪造结论", "\u202e", "<img>", "www.example.org", run.modelBinding])
    expect(text).not.toContain(token)
  expect(text.match(/&#60;img&#62; &#38;&#35;60;/gu)).toHaveLength(6)
  expect(text).toContain("待解决 1 项")
})
