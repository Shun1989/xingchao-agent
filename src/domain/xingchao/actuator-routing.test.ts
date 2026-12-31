import { readFileSync } from "node:fs"
import { expect, it } from "vitest"
import { actuatorAssignment, actuatorRules } from "./actuator-routing.ts"
import { originalFleetPack, validateContentPack } from "./content-pack.ts"
import { draftMission, recommendCrews } from "./routing.ts"
import { buildRuntimeContentCatalog } from "./runtime-catalog.ts"
import { indexRuntimeFleet, projectRuntimeFleetCatalog } from "./runtime-fleet.ts"

const manifest = JSON.parse(
  readFileSync(new URL("../../../content-packs/actuator-design-legion/manifest.json", import.meta.url), "utf8"),
)
const fleet = () =>
  indexRuntimeFleet(
    projectRuntimeFleetCatalog(buildRuntimeContentCatalog(originalFleetPack, [validateContentPack(manifest)])),
  )

const cases = [
  ["input", "执行器设计输入：整理工况和假设、风险登记"],
  ["transmission", "执行器齿轮传动：核对载荷谱、扭矩和速比"],
  ["modeling", "SolidWorks 参数化建模：完成模型重建"],
  ["assembly", "执行器装配和接口检查：核对干涉与配合间隙"],
  ["drawing", "执行器工程图与 BOM：检查物料清单和制造标注"],
  ["acceptance", "执行器验收与失败复盘：建立来源索引"],
] as const

it.each(cases)("selects the named professional for %s", (role, goal) => {
  const selected = actuatorAssignment(goal, fleet())
  expect(selected?.role).toBe(role)
  const mission = draftMission(goal, fleet())
  expect(mission.primaryCrewId).toBe("actuator-design-legion--actuator-legion")
  expect(mission.nodes.find((node) => node.id.endsWith("-execute"))?.agentId).toBe(selected?.agent.id)
})

it("keeps seat handoff and DVP&R routes ahead of specialist selection", () => {
  const f = fleet()
  const handoff = "座椅调节执行器需求交接\n项目：DEMO\n需求ID：S-1\n版本：A"
  const dvp = "座椅调节执行器 DVP&R 验证计划\nDV项：DEMO/S-1@A/DV-01"
  expect(actuatorAssignment(handoff, f)).toBeUndefined()
  expect(actuatorAssignment(dvp, f)).toBeUndefined()
  expect(recommendCrews(handoff, f).primary.id).toBe("actuator-design-legion--actuator-legion")
  expect(recommendCrews(dvp, f).primary.id).toBe("forge-vessel")
})

it("does not specialize unrelated wording, negated phrases, an absent pack or an old pack", () => {
  const f = fleet()
  expect(actuatorAssignment("写一篇执行器宣传文案，不做传动计算", f)).toBeUndefined()
  expect(actuatorAssignment("执行器任务，不涉及 SolidWorks 建模", f)).toBeUndefined()
  expect(
    actuatorAssignment(
      "执行器任务",
      indexRuntimeFleet(projectRuntimeFleetCatalog(buildRuntimeContentCatalog(originalFleetPack, []))),
    ),
  ).toBeUndefined()
  const old = structuredClone(manifest)
  old.version = "1.0.0"
  const oldFleet = indexRuntimeFleet(
    projectRuntimeFleetCatalog(buildRuntimeContentCatalog(originalFleetPack, [validateContentPack(old)])),
  )
  expect(actuatorAssignment("执行器齿轮传动和载荷谱核对", oldFleet)).toBeUndefined()
})

it("keeps the rule list explicit and all roles attached to a known legion member", () => {
  expect(actuatorRules.length).toBeGreaterThanOrEqual(40)
  const f = fleet()
  for (const [role] of actuatorRules) {
    const assignment = actuatorAssignment("执行器 " + actuatorRules.find((entry) => entry[0] === role)![1], f)
    expect(assignment?.role).toBe(role)
    expect(f.agentById.has(assignment!.agent.id)).toBe(true)
  }
})
