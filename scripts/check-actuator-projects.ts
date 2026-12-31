// Reproducible multi-project acceptance. Fixture facts never leave this process.
import assert from "node:assert/strict"
import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { loadActuatorLegionKnowledge } from "../electron/xingchao/actuator-knowledge.ts"
import { MissionRunQueryService, MissionRunServiceImpl } from "../electron/xingchao/mission-service.ts"
import { emptyMissionRunState, parseMissionBackup } from "../electron/xingchao/mission-store.ts"
import { actuatorProjects, nextDraft } from "../src/domain/xingchao/actuator-desk.ts"
import { sizeActuator, sizingExample, sizingDraft } from "../src/domain/xingchao/actuator-sizing.ts"
import { originalFleetPack, validateContentPack } from "../src/domain/xingchao/content-pack.ts"
import { draftMission } from "../src/domain/xingchao/routing.ts"
import { buildRuntimeContentCatalog } from "../src/domain/xingchao/runtime-catalog.ts"
import { indexRuntimeFleet, projectRuntimeFleetCatalog } from "../src/domain/xingchao/runtime-fleet.ts"
import { seatGoal, dvpGoal } from "./seat-handoff-fixture.ts"

const manifest = validateContentPack(
  JSON.parse(await readFile("content-packs/actuator-design-legion/manifest.json", "utf8")),
)
const fleet = projectRuntimeFleetCatalog(buildRuntimeContentCatalog(originalFleetPack, [manifest]))
const roster = indexRuntimeFleet(fleet)
const knowledge = await loadActuatorLegionKnowledge(path.resolve("docs/actuator-design-legion"))
const report = ["场景\t行程 mm\t公差 mm\t初测件数\t超差方向\t停留位置\t升版方式\t历史未结件数\t现行待办\t结果"]
const lengths = [0.1, 1, 5, 10, 15, 20, 22, 60, 120, 250]
const paths = [
  "初测均在区间",
  "初测超差",
  "整改待复验",
  "复验仍超差",
  "复验待复核",
  "复核退回",
  "复核关闭",
  "二次整改",
  "二次复验",
  "二次复核关闭",
]
for (const [i, travel] of lengths.entries())
  for (const [j, stage] of paths.entries()) {
    const scenario = "CASE-" + String(i * 10 + j + 1).padStart(3, "0")
    const count = 1 + i
    const delta = travel === 0.1 ? 0.01 : (i + 1) / 10
    const sign = (i + j) % 2 ? 1 : -1
    const fail = (travel + sign * (delta + 0.001)).toFixed(3)
    const sizing = sizeActuator({ ...sizingExample, leadMm: String(i + 1), ratio: String(j + 1) }).result!
    assert.ok(Math.abs(sizing.point!.transmittedW - sizing.point!.usefulW) < 1e-9)
    assert.equal(
      draftMission(sizingDraft(sizing, true), roster).nodes[1]!.agentId,
      "actuator-design-legion--transmission-specialist",
    )
    let state = emptyMissionRunState()
    const store = {
      read: async () => structuredClone(state),
      write: async (next: typeof state) => {
        state = structuredClone(next)
      },
    }
    let serial = 0
    const create = () =>
      new MissionRunServiceImpl({
        store,
        now: () => Date.UTC(2026, 11, 31, 4),
        createRunId: () => scenario + "-" + ++serial,
        runtimeFleet: async () => fleet,
        actuatorKnowledge: async () => knowledge,
      })
    const manager = create()
    const admit = (goal: string) => manager.admit({ mission: draftMission(goal, roster) })
    const complete = async (goal: string) => {
      const { runId } = await admit(goal)
      await manager.start({ runId, sessionId: "demo", generationId: runId })
      await manager.settleChatTurn({
        sessionId: "demo",
        generationId: runId,
        outcome: "completed",
        reason: "message_completed",
      })
      return runId
    }
    const sourceGoal = seatGoal
      .replace("项目：DEMO", "项目：" + scenario)
      .replace("行程：20", "行程：" + travel)
      .replace("公差：1", "公差：" + delta)
    const sourceId = await complete(sourceGoal)
    const planId = await complete(dvpGoal.replace("DEMO/", scenario + "/").replace("样件数量：3", "样件数量：" + count))
    const project = async () => actuatorProjects(await manager.list())[0]!
    await manager.saveProjectReminder(sourceId, { text: "private-" + scenario, pinned: true, revision: 0 })
    const initialTemplate = JSON.parse(await manager.testEvidenceFile(planId, true))
    const base = { date: "2026-12-25", author: "演练员", reference: "演练表 " + scenario }
    const initial = {
      ...initialTemplate,
      ...base,
      id: "I-1",
      samples: Array.from({ length: count }, (_, idx) => ({
        sampleId: "S-" + idx,
        measuredMm: idx === 0 && j ? fail : (travel + (idx % 2 ? delta : -delta)).toFixed(3),
      })),
    }
    const enter = async (value: unknown) => manager.appendTestEvidence(planId, { text: JSON.stringify(value) })
    await assert.rejects(enter({ ...initial, planRunId: "another-run" }), /mismatch/)
    assert.equal(await enter(initial), "done")
    assert.equal(await enter(initial), "duplicate")
    const step = async (kind: string, id: string, extra: Record<string, unknown>) => {
      const template = JSON.parse(await manager.testEvidenceFile(planId, true, "S-0"))
      assert.equal(template.kind, kind)
      assert.equal(await enter({ ...template, ...base, id, ...extra }), "done")
    }
    const correction = (id: string) =>
      step("correction", id, { cause: "夹具定位", action: "重置止挡", author: "工艺员" })
    const retest = (id: string, value: string) =>
      step("retest", id, { samples: [{ sampleId: "S-0", measuredMm: value }] })
    const review = (id: string, decision: string) =>
      step("review", id, { decision, comment: "核对本轮原始记录", author: "复核员" })
    if (j >= 2) await correction("C-1")
    if (j >= 3) await retest("T-1", j === 3 || j >= 7 ? fail : String(travel))
    if (j === 5 || j === 6) await review("R-1", j === 5 ? "return" : "accept")
    if (j >= 7) await correction("C-2")
    if (j >= 8) await retest("T-2", String(travel))
    if (j === 9) await review("R-2", "accept")
    const expected = [
      "archive",
      "correct",
      "retest",
      "correct",
      "verify",
      "correct",
      "archive",
      "retest",
      "verify",
      "archive",
    ][j]
    const old = await project()
    assert.equal(old.action, expected, scenario)
    const unresolved = expected === "archive" ? 0 : 1
    assert.equal(old.openSamples, unresolved)
    const revise = (i + j) % 2 === 0
    if (revise) {
      const change = nextDraft(old, "revise")!
        .replace("输入版本：", "输入版本：I2")
        .replace("依据：", "依据：DEMO-R2")
        .replace("未决项：", "未决项：无")
      assert.equal((await admit(change)).handoff?.decision, "review-required")
      const reviewDraft = nextDraft(await project(), "next")!
      assert.ok(!reviewDraft.includes("同意接收"))
      await complete(
        reviewDraft
          .replace("复核人：", "复核人：复核员")
          .replace("复核依据：", "复核依据：DEMO-CR")
          .replace("复核结论：", "复核结论：同意接收"),
      )
    } else await complete(nextDraft(old, "replan")! + "2027-02-17")
    await assert.rejects(enter(initial), /stale/)
    state = parseMissionBackup(await manager.exportHistory())
    const restarted = create()
    const current = actuatorProjects(await restarted.list())[0]!
    assert.equal(current.action, revise ? "plan" : "measure")
    assert.equal(current.openSamples, 0)
    assert.equal(current.source.reminder?.text, "private-" + scenario)
    let file = ""
    const query = new MissionRunQueryService(restarted, {
      chooseBackup: async () => null,
      save: async () => "cancelled",
      saveTestFile: async (contents) => {
        file = contents
        return "done"
      },
    })
    assert.equal(await query.exportActuatorImpact(planId), "done")
    assert.ok(
      file.includes("未关闭 " + unresolved + " 件") && file.includes("S-0") && !file.includes("private-" + scenario),
    )
    assert.equal(await query.exportActuatorBrief(current.source.runId), "done")
    assert.ok(file.includes("历史未结 " + unresolved + " 件次") && !file.includes("private-" + scenario))
    query.dispose()
    report.push(
      [
        scenario,
        travel,
        delta,
        count,
        j ? (sign > 0 ? "上" : "下") : "边界",
        stage,
        revise ? "需求" : "计划",
        unresolved,
        revise ? "编制计划" : "导入初测",
        "通过",
      ].join("\t"),
    )
  }
assert.equal(report.length, 101)
const destination = "docs/product-benchmark/project-runs.tsv"
const output = report.join("\n") + "\n"
if (process.argv.includes("--write")) await writeFile(destination, output, "utf8")
else assert.equal((await readFile(destination, "utf8")).replaceAll("\r\n", "\n"), output)
console.log(
  "100 isolated actuator workflows passed: 10 travel targets, 10 evidence paths, 50 requirement and 50 plan changes.",
)
