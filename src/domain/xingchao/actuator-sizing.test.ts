import { expect, it } from "vitest"
import manifest from "../../../content-packs/actuator-design-legion/manifest.json"
import { sizeActuator, sizingExample, sizingDraft, sizingNumber } from "./actuator-sizing.ts"
import { originalFleetPack, validateContentPack } from "./content-pack.ts"
import { draftMission } from "./routing.ts"
import { buildRuntimeContentCatalog } from "./runtime-catalog.ts"
import { indexRuntimeFleet, projectRuntimeFleetCatalog } from "./runtime-fleet.ts"
import { legionCrew } from "./seat-handoff.ts"

it("routes inverse and candidate worksheets to the transmission specialist without fabricating a managed receipt", () => {
  const catalog = buildRuntimeContentCatalog(originalFleetPack, [validateContentPack(manifest)])
  const fleet = indexRuntimeFleet(projectRuntimeFleetCatalog(catalog))
  for (const inputs of [sizingExample, { ...sizingExample, motorRpm: "", torqueNm: "" }]) {
    const mission = draftMission(sizingDraft(sizeActuator(inputs).result!, true), fleet)
    expect(mission.primaryCrewId).toBe(legionCrew)
    expect(mission.nodes.find((node) => node.id === legionCrew + "-execute")?.agentId).toBe(
      "actuator-design-legion--transmission-specialist",
    )
    expect(mission.status).toBe("awaiting-confirmation")
    expect(mission.approvals).toEqual([])
  }
})

it("converts lead and N m correctly through both lossy stages and detects a ratio conflict", () => {
  const { result } = sizeActuator(sizingExample)
  const p = result!.point!
  expect(result!.totalEfficiency).toBeCloseTo(0.28, 12)
  expect(result!.requiredRpm).toBe(3000)
  expect(result!.requiredTorqueNm).toBeCloseTo(0.04547284088, 9)
  expect(result!.requiredW).toBeCloseTo(100 / 7, 10)
  expect(p.screwRpm).toBe(150)
  expect(p.screwTorqueNm).toBeCloseTo(0.64, 12)
  expect(p.forceN).toBeCloseTo(351.8583772, 6)
  expect(p.forceDeltaN).toBeLessThan(0)
  expect(p.speedMmS).toBe(10)
  expect(p.speedMarginPct).toBe(0)
  expect(p.usefulW).toBeCloseTo(p.transmittedW, 12)
  expect(p.maxRatio).toBe(20)
  expect(p.minRatio).toBeGreaterThan(p.maxRatio)
  expect(p.ratioConflict).toBe(true)
})

it("permits inverse sizing before selecting a motor and withholds all candidate claims", () => {
  const { result } = sizeActuator({ ...sizingExample, motorRpm: "", torqueNm: "" })
  expect(result!.point).toBeNull()
  expect(result!.requiredRpm).toBe(3000)
  expect(sizingDraft(result!, false)).toContain("未提供候选电机")
  expect(sizingDraft(result!, false)).not.toContain("计算推力")
})

it("keeps a decimal speed exactly on target at direct drive and through a reduction without masking real shortfalls", () => {
  for (const [motorRpm, ratio] of [
    ["100", "1"],
    ["1000", "10"],
    ["125", "1.25"],
  ]) {
    const base = { ...sizingExample, targetN: "1", motorRpm, ratio, leadMm: "5.1000000" }
    const point = (targetMmS: string) => sizeActuator({ ...base, targetMmS }).result!.point!
    const onTarget = point("8.5")
    expect(onTarget).toMatchObject({
      speedMmS: 8.5,
      speedDeltaMmS: 0,
      speedMarginPct: 0,
      ratioConflict: false,
      maxRatio: Number(ratio),
    })
    const slower = point("8.5000001")
    expect(slower.speedDeltaMmS).toBeLessThan(0)
    expect(slower.speedMarginPct).toBeLessThan(0)
    expect(slower.ratioConflict).toBe(ratio === "1")
    const faster = point("8.4999999")
    expect(faster.speedDeltaMmS).toBeGreaterThan(0)
    expect(faster.speedMarginPct).toBeGreaterThan(0)
    expect(faster.ratioConflict).toBe(false)
  }
})

it("conserves mechanical power over a range of reductions and drive efficiencies", () => {
  for (const ratio of ["1", "1.5", "32", "107.4"])
    for (const gearPct of ["43.5", "87", "100"])
      for (const screwPct of ["25", "99", "100"]) {
        const result = sizeActuator({ ...sizingExample, ratio, gearPct, screwPct }).result!
        const point = result.point!
        expect(point.usefulW).toBeCloseTo(point.transmittedW, 10)
        expect((result.requiredTorqueNm * result.requiredRpm * Math.PI) / 30).toBeCloseTo(result.requiredW, 10)
        expect(point.forceN).toBeGreaterThan(0)
        expect(point.forceN / 400).toBeCloseTo(0.04 / result.requiredTorqueNm, 10)
        expect(point.speedMmS / 10).toBeCloseTo(3000 / result.requiredRpm, 10)
      }
})

it("reports excess force separately from a speed deficit and preserves tiny signed differences", () => {
  const result = sizeActuator({ ...sizingExample, ratio: "25", targetN: "300" }).result!
  expect(result.point!.forceMarginPct).toBeGreaterThan(0)
  expect(result.point!.speedMarginPct).toBe(-20)
  expect(result.point!.ratioConflict).toBe(false)
  expect(sizingNumber(-1e-10)).toMatch(/^-/)
  expect(sizingDraft(result, true)).toContain("虚构示例")
  expect(sizingDraft(result, true)).toContain("不代表实测")
})

it("rejects invalid values, mixed units and incomplete operating points without emitting stale results", () => {
  for (const input of [
    { targetN: "0" },
    { motorRpm: "" },
    { torqueNm: "" },
    { gearPct: "-1" },
    { ratio: "0.5" },
    { leadMm: "0" },
    { targetMmS: "1e5" },
    { targetN: "10 N" },
    { torqueNm: "0,1" },
    { gearPct: "101" },
    { screwPct: "100.01" },
    { motorRpm: "NaN" },
    { motorRpm: "Infinity" },
    { targetN: "   " },
    { targetN: "123456789" },
    { targetMmS: "0.00000001" },
  ]) {
    const check = sizeActuator({ ...sizingExample, ...input })
    expect(check.result).toBeNull()
    expect(Object.keys(check.errors)).toEqual(Object.keys(input))
  }
})
