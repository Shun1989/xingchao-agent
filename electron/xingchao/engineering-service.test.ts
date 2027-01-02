import type { TeamTask, TeamOutput, TeamRun } from "../../src/domain/xingchao/actuator-team.ts"
import type { EngineeringRequest } from "../../src/domain/xingchao/engineering.ts"
import type { NativeAssembly } from "./solidworks-bridge.ts"

import JSZip from "jszip"
import { mkdtemp, readFile, rm, writeFile, readdir } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, it, vi, expect } from "vitest"
import { sizingExample } from "../../src/domain/xingchao/actuator-sizing.ts"
import { originalFleetPack, validateContentPack } from "../../src/domain/xingchao/content-pack.ts"
import { buildRuntimeContentCatalog } from "../../src/domain/xingchao/runtime-catalog.ts"
import { projectRuntimeFleetCatalog } from "../../src/domain/xingchao/runtime-fleet.ts"
import { loadActuatorLegionKnowledge } from "./actuator-knowledge.ts"
import { buildEngineeringPacket, checksum, engineeringGoal, verifiedPacket } from "./engineering-packet.ts"
import { EngineeringService } from "./engineering-service.ts"
import { MissionRunQueryService, MissionRunServiceImpl } from "./mission-service.ts"
import { emptyMissionRunState } from "./mission-store.ts"
import { parseTeamOutput } from "./team-model.ts"
import { ActuatorTeamService, teamFiles } from "./team-service.ts"
import { parseTeamLedger } from "./team-state.ts"

const pack = validateContentPack(
  JSON.parse(await readFile("content-packs/actuator-design-legion/manifest.json", "utf8")),
)
const fleet = projectRuntimeFleetCatalog(buildRuntimeContentCatalog(originalFleetPack, [pack]))
const knowledge = await loadActuatorLegionKnowledge(path.resolve("docs/actuator-design-legion"))
const roots: string[] = []
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
})
const input: EngineeringRequest = { inputs: { ...sizingExample, targetN: "300" }, demo: true }

async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), "xc-engineering-"))
  roots.push(root)
  const file = path.join(root, "private-assembly.SLDASM")
  const part = path.join(root, "private-shaft.SLDPRT")
  const support = path.join(root, "=private-bracket.SLDPRT")
  for (const f of [file, part, support]) await writeFile(f, "fixture-" + path.basename(f))
  const sw: NativeAssembly = {
    revision: "34.3.2",
    configuration: "private-assembly-config",
    path: file,
    clashes: [],
    components: [
      { instance: "private-shaft-1", path: part, configuration: "A" },
      { instance: "private-bracket-1", path: support, configuration: "private-layout" },
      { instance: "private-shaft-2", path: part, configuration: "A" },
      { instance: "private-shaft-3", path: part, configuration: "B" },
    ],
  }
  const inspect = vi.fn(async () => structuredClone(sw))
  let changeOnFinalLookup = false
  const eng = new EngineeringService(root, inspect)
  const confirm = vi.fn(async () => true)
  const calls = vi.fn(async (run: TeamRun, t: TeamTask): Promise<TeamOutput> => {
    const response =
      t.kind === "work"
        ? { kind: "work", deliverable: "演练摘要已核", evidence: [run.engineering!.digest], unresolved: [] }
        : t.kind === "review"
          ? { kind: "review", decision: "approve", comment: "核对一致" }
          : { kind: "chief", decision: "accept", comment: "工程包材料已核对", returns: [] }
    return parseTeamOutput(
      t,
      JSON.stringify({ taskId: t.id, ...response, packetDigest: run.engineering!.digest }),
      run.engineering!.digest,
    )
  })
  const missions = new MissionRunServiceImpl({
    runtimeFleet: async () => fleet,
    store: { read: async () => emptyMissionRunState(), write: async () => {} },
  })
  const create = () =>
    new ActuatorTeamService({
      engineering: eng,
      confirm,
      store: teamFiles(root),
      fleet: async () => fleet,
      knowledge: async () => knowledge,
      missions: async () => [],
      target: async () => {
        if (changeOnFinalLookup) sw.configuration = "changed-after-final"
        return {
          id: "local",
          modelName: "review-fixture",
          baseUrl: "https://demo.invalid",
          apiKey: "local-test-only",
        }
      },
      request: (_target, run, task) => calls(run, task),
    })
  const team = create()
  const choose = vi.fn(async (): Promise<string | null> => file)
  const save = vi.fn(async (_bytes: Uint8Array) => "done" as const)
  const ipc = new MissionRunQueryService(
    missions,
    { chooseAssembly: choose, saveEngineering: save, save: async () => "cancelled", chooseBackup: async () => null },
    team,
    eng,
  )
  const terminal = async () => {
    await vi.waitFor(async () => expect((await team.list())[0]?.status).not.toBe("running"), {
      timeout: 8000,
      interval: 10,
    })
    return (await team.list())[0]!
  }
  return {
    root,
    file,
    part,
    sw,
    inspect,
    eng,
    choose,
    ipc,
    save,
    confirm,
    team,
    calls,
    create,
    terminal,
    changeAfterLead: () => {
      changeOnFinalLookup = true
    },
  }
}
it("recalculates the drive, groups actual instances by file and configuration, and verifies all ZIP entries", async () => {
  const { root, ipc, save, part } = await fixture()
  expect(await ipc.collectEngineering(input)).toBe("done")
  const [receipt] = await ipc.listEngineering()
  expect(receipt!.issues).toEqual([])
  expect(receipt!.parts).toHaveLength(3)
  const shaft = receipt!.parts.find((row) => row.configuration === "A")!
  expect(shaft).toMatchObject({
    quantity: 2,
    instances: ["private-shaft-1", "private-shaft-2"],
    sha256: checksum(await readFile(part)),
  })
  expect(await ipc.exportEngineering(receipt!.id)).toBe("done")
  const zip = await JSZip.loadAsync(save.mock.calls[0]![0], { checkCRC32: true })
  expect(Object.keys(zip.files)).toHaveLength(6)
  for (const record of receipt!.files) {
    const bytes = await zip.file(record.name)!.async("nodebuffer")
    expect(checksum(bytes)).toBe(record.sha256)
    expect(bytes.length).toBe(record.size)
    expect(bytes.toString()).not.toContain(root)
  }
  expect(JSON.parse(await zip.file("01-transmission.json")!.async("string")).point.forceN).toBeCloseTo(351.8584, 4)
  expect(await zip.file("04-BOM.csv")!.async("string")).toContain("'=private-bracket")
  expect(zip.file("local-sources.json")).toBeNull()
  const reopened = new EngineeringService(root, async () => {
    throw new Error("should not use CAD to list")
  })
  expect(await reopened.list()).toEqual([receipt])
})

it("keeps multi-configuration, motion-envelope and tolerance evidence in a replayable packet", async () => {
  const { ipc, sw, save } = await fixture()
  const evidenceSha = "a".repeat(64)
  Object.assign(sw, {
    configurations: [
      {
        name: "private-assembly-config",
        active: true,
        resolved: true,
        needsRebuild: false,
        componentCount: 4,
        clashes: [],
        evidenceSha256: evidenceSha,
      },
      {
        name: "private-assembly-alt",
        active: false,
        resolved: true,
        needsRebuild: false,
        componentCount: 4,
        clashes: [],
        evidenceSha256: evidenceSha,
      },
    ],
    motion: {
      axis: "z",
      startMm: 0,
      endMm: 130,
      samples: 3,
      movingInstances: ["private-shaft-1"],
      minClearanceMm: 0.42,
      maxInterferenceMm3: 0,
      status: "passed",
      evidenceSha256: evidenceSha,
      points: [0, 65, 130].map((positionMm, index) => ({
        index,
        positionMm,
        minClearanceMm: 0.42,
        clashes: [],
        status: "passed",
        evidenceSha256: evidenceSha,
      })),
    },
    tolerances: [
      {
        id: "shaft-clearance",
        label: "轴套径向间隙",
        nominalMm: 0.12,
        minusMm: 0.02,
        plusMm: 0.03,
        requiredClearanceMm: 0.01,
        worstCaseClearanceMm: 0.07,
        status: "passed",
        evidenceSha256: evidenceSha,
      },
    ],
    evidence: [
      { id: "config-1", kind: "configuration", status: "passed", sha256: evidenceSha },
      { id: "motion-1", kind: "motion-sample", status: "passed", sha256: evidenceSha },
      { id: "tol-1", kind: "tolerance-case", status: "passed", sha256: evidenceSha },
    ],
  })
  const advanced = {
    ...input,
    configurations: ["private-assembly-config", "private-assembly-alt"],
    motion: { axis: "z" as const, startMm: 0, endMm: 130, samples: 3, movingInstances: ["private-shaft-1"] },
    tolerances: [
      {
        id: "shaft-clearance",
        label: "轴套径向间隙",
        nominalMm: 0.12,
        minusMm: 0.02,
        plusMm: 0.03,
        requiredClearanceMm: 0.01,
      },
    ],
  }
  expect(await ipc.collectEngineering(advanced)).toBe("done")
  const [receipt] = await ipc.listEngineering()
  expect(receipt!.configurations).toHaveLength(2)
  expect(receipt!.motion?.points).toHaveLength(3)
  expect(receipt!.tolerances?.[0]).toMatchObject({ id: "shaft-clearance", status: "passed" })
  expect(receipt!.evidence).toHaveLength(3)
  expect(receipt!.issues).toEqual([])
  expect(receipt!.files.map((file) => file.name)).toEqual([
    "01-transmission.json",
    "02-model.json",
    "03-interference.json",
    "04-BOM.csv",
    "05-motion-envelope.json",
    "06-clearance-tolerance.json",
    "07-evidence.json",
  ])
  expect(await ipc.exportEngineering(receipt!.id)).toBe("done")
  const zip = await JSZip.loadAsync(save.mock.calls[0]![0], { checkCRC32: true })
  expect(Object.keys(zip.files)).toHaveLength(9)
  expect(JSON.parse(await zip.file("05-motion-envelope.json")!.async("string")).points).toHaveLength(3)
  expect(JSON.parse(await zip.file("06-clearance-tolerance.json")!.async("string")).tolerances).toHaveLength(1)
  expect(JSON.parse(await zip.file("07-evidence.json")!.async("string")).evidence).toHaveLength(3)
})

it("rejects renderer paths, bad numeric inputs, empty motor data and cancelled selections before CAD", async () => {
  const { ipc, inspect, choose } = await fixture()
  expect(await ipc.collectEngineering({ ...input, path: "extra" } as EngineeringRequest)).toBe("invalid")
  for (const motorRpm of ["", "1e3", "-7", "NaN"]) {
    expect(await ipc.collectEngineering({ ...input, inputs: { ...input.inputs, motorRpm } })).toBe("invalid")
  }
  expect(choose).not.toHaveBeenCalled()
  choose.mockResolvedValueOnce(null)
  expect(await ipc.collectEngineering(input)).toBe("cancelled")
  expect(inspect).not.toHaveBeenCalled()
  expect(await ipc.listEngineering()).toHaveLength(0)
})

it("keeps low force and overlapping solids as negative evidence and blocks paid review before confirmation", async () => {
  const { ipc, sw, calls, confirm, eng } = await fixture()
  expect(await ipc.collectEngineering({ inputs: sizingExample, demo: true })).toBe("done")
  sw.clashes = [{ first: "private-shaft-1", second: "private-bracket-1", volumeMm3: 5.5 }]
  expect(await ipc.collectEngineering(input)).toBe("done")
  const reports = await ipc.listEngineering()
  expect(reports.some((r) => r.issues.some((s) => s.includes("推力")))).toBe(true)
  expect(reports.some((r) => r.issues.some((s) => s.includes("干涉")))).toBe(true)
  for (const report of reports) {
    expect(await ipc.startEngineeringTeam(report.id)).toBe("stale")
    await expect(eng.verify(report.id)).rejects.toThrow("stale")
    expect(await ipc.exportEngineering(report.id)).toBe("done")
  }
  expect(calls).not.toHaveBeenCalled()
  expect(confirm).not.toHaveBeenCalled()
})
it("fails closed on missing, duplicated, unmatched and unsupported CAD data without a partial published packet", async () => {
  const { ipc, sw, inspect, root } = await fixture()
  const second = sw.components[1]!
  for (const invalid of [
    { ...sw, components: [] },
    { ...sw, components: [second, second] },
    { ...sw, components: [second, { ...sw.components[0]!, path: path.join(root, "missing.SLDPRT") }] },
    { ...sw, path: path.join(root, "other.SLDASM") },
    { ...sw, clashes: [{ first: second.instance, second: "other", volumeMm3: 1 }] },
    { ...sw, clashes: [{ first: second.instance, second: sw.components[0]!.instance, volumeMm3: 0 }] },
  ]) {
    inspect.mockResolvedValueOnce(invalid)
    expect(await ipc.collectEngineering(input)).toBe("cad")
  }
  expect(await ipc.listEngineering()).toHaveLength(0)
  expect(await readdir(root)).not.toContain("actuator-engineering")
})
it("rejects edited engineering packets, swapped raw files and forged ordinary team requests", async () => {
  const { eng, ipc, file, root, confirm } = await fixture()
  const receipt = await eng.collect(input, file)
  const original = structuredClone(receipt)
  receipt.parts[0]!.quantity = 999
  expect(() => verifiedPacket(receipt)).toThrow()
  expect(await ipc.startTeam({ goal: "skip", engineering: original } as { goal: string })).toBe("invalid")
  expect(await ipc.startEngineeringTeam("../outside")).toBe("stale")
  const report = path.join(root, "actuator-engineering", original.id, "04-BOM.csv")
  await writeFile(report, "forged BOM")
  expect(await ipc.startEngineeringTeam(original.id)).toBe("stale")
  expect(await ipc.exportEngineering(original.id)).toBe("storage")
  expect(confirm).not.toHaveBeenCalled()
})
it("checks the current SOLIDWORKS configuration again after consent and before any request", async () => {
  const { eng, ipc, file, sw, calls, confirm } = await fixture()
  const receipt = await eng.collect(input, file)
  confirm.mockImplementationOnce(async () => {
    sw.configuration = "different"
    return true
  })
  expect(await ipc.startEngineeringTeam(receipt.id)).toBe("stale")
  expect(calls).not.toHaveBeenCalled()
})
it("binds six authors, peers and the lead to one packet while excluding private names from the goal", async () => {
  const { eng, ipc, file, calls, terminal, create, team, save } = await fixture()
  const receipt = await eng.collect(input, file)
  expect(await ipc.startEngineeringTeam(receipt.id)).toBe("done")
  const run = await terminal()
  expect(run.status).toBe("accepted")
  expect(calls).toHaveBeenCalledTimes(13)
  for (const [snapshot] of calls.mock.calls) {
    expect(snapshot.goal).toBe(engineeringGoal(receipt))
    expect(snapshot.goal).not.toContain("private-")
    for (const record of receipt.files) expect(snapshot.goal).toContain(record.sha256)
  }
  expect((await create().list())[0]!.engineering).toEqual(receipt)
  expect(await team.markdown(run.id)).toContain(receipt.digest)
  expect(await ipc.exportEngineering(receipt.id)).toBe("done")
  const zip = await JSZip.loadAsync(save.mock.calls[0]![0], { checkCRC32: true })
  const review = await zip.file("05-team-review.md")!.async("string")
  expect(review).toContain(run.id)
  expect(review).toContain(receipt.digest)
  expect(review).not.toContain("private-shaft")
  const wrong = structuredClone(run)
  wrong.engineering!.inputs.targetN = "100"
  expect(() => parseTeamLedger({ schema: 1, runs: [wrong] })).toThrow()
  const task = run.tasks[0]!
  expect(() =>
    parseTeamOutput(task, JSON.stringify({ taskId: task.id, ...task.output, packetDigest: "stale" }), receipt.digest),
  ).toThrow("invalid")
})

it("writes the DVP&R TeamRun review package into the engineering ZIP", async () => {
  const { eng, file } = await fixture()
  const receipt = await eng.collect(input, file)
  const zip = await JSZip.loadAsync(
    await eng.archive(
      receipt.id,
      undefined,
      "# DVP&R 快照\nTeamTask work-1\n复验通过",
      "# 模型路由、额度与人工接管证据\nTeamRun team-1 v3\nroute-1\n人工接管",
    ),
    {
      checkCRC32: true,
    },
  )
  expect(await zip.file("06-dvp-team-evidence.md")!.async("string")).toContain("TeamTask work-1")
  expect(await zip.file("07-model-routing-budget.md")!.async("string")).toContain("route-1")
  expect(await zip.file("README.txt")!.async("string")).toContain("06-dvp-team-evidence.md")
  expect(await zip.file("README.txt")!.async("string")).toContain("07-model-routing-budget.md")
})
it("adds model routing and takeover evidence to the engineering ZIP", async () => {
  const { eng, file } = await fixture()
  const receipt = await eng.collect(input, file)
  const zip = await JSZip.loadAsync(
    await eng.archive(receipt.id, undefined, undefined, "# 模型路由证据\nTeamRun team-1\n预算门禁\n人工接管"),
    { checkCRC32: true },
  )
  expect(await zip.file("07-model-routing-budget.md")!.async("string")).toContain("预算门禁")
})
it("does not accept a changed part even if the final model returned an approval", async () => {
  const { eng, ipc, file, part, calls, terminal } = await fixture()
  const receipt = await eng.collect(input, file)
  const delegate = calls.getMockImplementation()!
  calls.mockImplementation(async (run, task) => {
    const result = await delegate(run, task)
    if (task.kind === "chief") await writeFile(part, "new revision")
    return result
  })
  expect(await ipc.startEngineeringTeam(receipt.id)).toBe("done")
  const stopped = await terminal()
  expect(stopped).toMatchObject({ status: "paused", reason: "stale", stale: true })
  expect(stopped.tasks.at(-1)?.output).toBeUndefined()
  expect(await ipc.resumeTeam(stopped.id)).toBe("stale")
  expect((await ipc.listEngineering())[0]?.stale).toBe(true)
  expect(await ipc.exportEngineering(receipt.id)).toBe("done")
})

it("rechecks the running CAD configuration after the lead replies and the model is resolved", async () => {
  const { eng, ipc, file, calls, terminal, changeAfterLead } = await fixture()
  const receipt = await eng.collect(input, file)
  const delegate = calls.getMockImplementation()!
  calls.mockImplementation(async (run, task) => {
    const result = await delegate(run, task)
    if (task.kind === "chief") changeAfterLead()
    return result
  })
  expect(await ipc.startEngineeringTeam(receipt.id)).toBe("done")
  const stopped = await terminal()
  expect(stopped).toMatchObject({ status: "paused", reason: "stale" })
  expect(stopped.tasks.at(-1)).toMatchObject({ role: "chief", error: "stale" })
})

it("isolates corrupted snapshots without preventing further checks or verified exports", async () => {
  const { eng, ipc, file, root } = await fixture()
  const bad = await eng.collect(input, file)
  const folder = path.join(root, "actuator-engineering", bad.id)
  await writeFile(path.join(folder, "manifest.json"), "{bad")
  expect(await ipc.collectEngineering(input)).toBe("done")
  const items = await ipc.listEngineering()
  expect(items).toHaveLength(1)
  expect(await ipc.engineeringDamageCount()).toBe(1)
  expect(await ipc.exportEngineering(items[0]!.id)).toBe("done")
  expect(await readFile(path.join(folder, "manifest.json"), "utf8")).toBe("{bad")
})
it("normalizes input object key order before hashing both the model snapshot and BOM", async () => {
  const { eng, file } = await fixture()
  const r = await eng.collect(input, file)
  const mixed = r.parts.map(({ code, quantity, instances, configuration, sha256 }) => ({
    code,
    quantity,
    instances,
    configuration,
    sha256,
  }))
  const packet = buildEngineeringPacket({ ...r, parts: mixed })
  expect(packet.receipt).toEqual(r)
  expect(verifiedPacket(packet.receipt).receipt.digest).toBe(r.digest)
})
