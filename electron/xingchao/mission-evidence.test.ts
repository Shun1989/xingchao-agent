import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { expect, it, vi } from "vitest"
import { changedSeatGoal, reviewedSeatGoal, revisedDvpGoal, seatGoal } from "../../scripts/seat-handoff-fixture.ts"
import { originalFleetPack, validateContentPack } from "../../src/domain/xingchao/content-pack.ts"
import { draftMission } from "../../src/domain/xingchao/routing.ts"
import { buildRuntimeContentCatalog } from "../../src/domain/xingchao/runtime-catalog.ts"
import { indexRuntimeFleet, projectRuntimeFleetCatalog } from "../../src/domain/xingchao/runtime-fleet.ts"
import { loadActuatorLegionKnowledge } from "./actuator-knowledge.ts"
import { readEvidenceSelection } from "./evidence-files.ts"
import { evidenceDigest, maxEvidenceBytes } from "./evidence-history.ts"
import { MissionRunQueryService, MissionRunServiceImpl } from "./mission-service.ts"
import { emptyMissionRunState, parseMissionBackup } from "./mission-store.ts"

const pack = validateContentPack(
  JSON.parse(await readFile("content-packs/actuator-design-legion/manifest.json", "utf8")),
)
const fleet = projectRuntimeFleetCatalog(buildRuntimeContentCatalog(originalFleetPack, [pack]))
const knowledge = await loadActuatorLegionKnowledge(path.resolve("docs/actuator-design-legion"))
const samples = await Promise.all(
  ["01-initial", "02-correction", "03-retest", "04-correction", "05-retest", "06-review"].map(async (file) =>
    readFile("docs/examples/seat-evidence/" + file + ".json", "utf8"),
  ),
)

async function setup() {
  let state = emptyMissionRunState()
  const store = {
    read: async () => structuredClone(state),
    write: vi.fn(async (value: typeof state) => {
      state = structuredClone(value)
    }),
  }
  const actuatorKnowledge = vi.fn(async () => knowledge)
  const create = () =>
    new MissionRunServiceImpl({
      store,
      now: () => Date.UTC(2026, 11, 31, 4),
      runtimeFleet: async () => fleet,
      actuatorKnowledge,
    })
  const service = create()
  const admit = (goal: string) => service.admit({ mission: draftMission(goal, indexRuntimeFleet(fleet)) })
  const complete = async (goal: string) => {
    const { runId } = await admit(goal)
    await service.start({ runId, sessionId: "chat", generationId: runId })
    await service.settleChatTurn({
      sessionId: "chat",
      generationId: runId,
      outcome: "completed",
      reason: "message_completed",
    })
    return runId
  }
  await complete(seatGoal)
  await admit(changedSeatGoal)
  await complete(reviewedSeatGoal)
  const id = await complete(revisedDvpGoal)
  const inputs = samples.map((text) => text.replace("DEMO-PLAN-B-1", id))
  const pick = vi.fn(async (): Promise<{ text: string; verifiedPdf?: string } | null> => null)
  let saved = ""
  const query = new MissionRunQueryService(service, {
    save: async () => "cancelled",
    chooseBackup: async () => null,
    chooseTestEvidence: pick,
    saveTestFile: async (contents) => {
      saved = contents
      return "done"
    },
  })
  const load = async (text: string) => {
    pick.mockResolvedValueOnce({ text })
    return query.importTestEvidence(id)
  }
  return {
    id,
    inputs,
    store,
    admit,
    complete,
    query,
    service,
    create,
    pick,
    load,
    actuatorKnowledge,
    saved: () => saved,
  }
}

it("derives blank templates from current sample state, never rewrites a plan, and replays the closure", async () => {
  const { query, id, inputs, load, saved, service, create, store } = await setup()
  const notify = vi.fn()
  service.changed.on(notify)
  expect(await query.exportTestTemplate(id)).toBe("done")
  expect(JSON.parse(saved())).toMatchObject({
    planRunId: id,
    demo: true,
    kind: "initial",
    samples: Array(3).fill({ sampleId: "", measuredMm: "" }),
  })
  const next = [
    { kind: "correction", failureId: "DEMO-TR-01" },
    { kind: "retest", correctionId: "DEMO-CA-01" },
    { kind: "correction", failureId: "DEMO-RT-01" },
    { kind: "retest", correctionId: "DEMO-CA-02" },
    { kind: "review", retestId: "DEMO-RT-02", decision: "" },
  ]
  store.write.mockClear()
  for (const [i, text] of inputs.entries()) {
    expect(await load(text)).toBe("done")
    expect(await load(text)).toBe("duplicate")
    if (i < 5) {
      expect(await query.exportTestTemplate(id, "S2-003")).toBe("done")
      expect(JSON.parse(saved())).toMatchObject(next[i]!)
      expect(await query.exportTestTemplate(id, "S2-001")).toBe("sequence")
    }
  }
  expect(store.write).toHaveBeenCalledTimes(6)
  expect(notify).toHaveBeenCalledTimes(6)
  expect(await query.exportTestTemplate(id)).toBe("sequence")
  const run = (await create().list()).find((r) => r.runId === id)!
  expect(run.evidence).toMatchObject({ demo: true, status: "closed" })
  expect(run.evidence!.records).toHaveLength(6)
  expect(run.dvp!.plan!.report).toMatchObject({ status: "not-run", measured: null, approval: null, verdict: null })
  expect(run).not.toHaveProperty("evidenceSources")
  run.evidence!.samples[2]!.measuredMm = "999"
  expect(await query.exportTestEvidence(id)).toBe("done")
  expect(saved()).toContain("22.10")
  expect(saved()).toContain("20.60")
  expect(saved()).toContain("20.90")
})

it("rejects mismatched provenance, duplicate IDs, future records and unauthenticated attachments without writing", async () => {
  const { load, inputs, store, query, id, actuatorKnowledge } = await setup()
  store.write.mockClear()
  const initial = inputs[0]!
  expect(await query.importTestEvidence(id)).toBe("cancelled")
  expect(await load(initial.replace(id, "another"))).toBe("mismatch")
  expect(await load(initial.replace("2026-12-20", "2027-01-01"))).toBe("invalid")
  expect(await load(initial.replace('"schema"', '"pdfSha256":"' + "a".repeat(64) + '","schema"'))).toBe("attachment")
  expect(await load(inputs[1]!)).toBe("sequence")
  actuatorKnowledge.mockResolvedValueOnce({ ...knowledge, digest: "changed" })
  expect(await load(initial)).toBe("stale")
  expect(store.write).not.toHaveBeenCalled()
  expect(await load(initial)).toBe("done")
  expect(await load(initial.replace("20.60", "22.60"))).toBe("conflict")
  expect(await load(inputs[1]!.replace("true", "false"))).toBe("mismatch")
  expect(store.write).toHaveBeenCalledTimes(1)
})

it("serializes concurrent admission and rolls back failed persistence before broadcasting", async () => {
  const { service, store, query, id, load, inputs } = await setup()
  const notify = vi.fn()
  service.changed.on(notify)
  store.write.mockRejectedValueOnce(new Error("internal path"))
  expect(await load(inputs[0]!)).toBe("unavailable")
  expect(notify).not.toHaveBeenCalled()
  expect((await query.list()).find((r) => r.runId === id)!.evidence).toBeUndefined()
  const submit = () => service.appendTestEvidence(id, { text: inputs[0]! })
  expect(await Promise.all([submit(), submit()])).toEqual(["done", "duplicate"])
  expect(notify).toHaveBeenCalledTimes(1)
})

it("rechecks revisions after a file dialog, preserves historical export and blocks a parallel run of P1", async () => {
  const { query, service, create, id, inputs, load, pick, admit, complete, saved } = await setup()
  expect(await load(inputs[0]!)).toBe("done")
  const second = await complete(revisedDvpGoal)
  expect(await query.exportTestTemplate(second)).toBe("conflict")
  await expect(service.appendTestEvidence(second, { text: inputs[0]!.replace(id, second) })).rejects.toThrow("conflict")
  pick.mockImplementationOnce(async () => {
    expect(await query.exportTestEvidence(id)).toBe("unavailable")
    await admit(revisedDvpGoal.replace("计划版本：1", "计划版本：2"))
    return { text: inputs[1]! }
  })
  expect(await query.importTestEvidence(id)).toBe("stale")
  expect(await query.exportTestTemplate(id)).toBe("stale")
  expect(await query.exportTestEvidence(id)).toBe("done")
  expect(saved()).toContain("历史快照")
  expect((await create().list()).find((r) => r.runId === id)?.evidence?.records).toHaveLength(1)
})

it("checks original bytes, import order and plan eligibility when restoring a backup", async () => {
  const { service, inputs, load } = await setup()
  expect(await load(inputs[0]!)).toBe("done")
  const backup = await service.exportHistory()
  const parsed = parseMissionBackup(backup)
  for (const patch of [
    { text: inputs[0]!.replace("20.60", "22.60") },
    { verifiedPdf: "0".repeat(64) },
    { sequence: 2 },
    { afterEvent: 1 },
    { afterEvent: parsed.nextSequence },
    { importedAt: 0 },
  ]) {
    const tampered = structuredClone(parsed)
    Object.assign(tampered.runs.at(-1)!.evidenceSources![0]!, patch)
    expect(() => parseMissionBackup(JSON.stringify(tampered))).toThrow("invalid")
  }
  parsed.runs[0]!.evidenceSources = parsed.runs.at(-1)!.evidenceSources
  expect(() => parseMissionBackup(JSON.stringify(parsed))).toThrow("invalid")
})

it("checks PDF bytes and preserves UTF-8 BOM, admitting only JSON and digests into history", async () => {
  const { inputs, id, query, pick, service } = await setup()
  const root = await mkdtemp(path.join(tmpdir(), "seat-test-"))
  try {
    const pdf = path.join(root, "source.pdf")
    const json = path.join(root, "source.json")
    const attachment = Buffer.from("%PDF-1.7\nfixture only\n%%EOF")
    const pdfSha256 = evidenceDigest(attachment)
    const text = "\ufeff" + JSON.stringify({ ...JSON.parse(inputs[0]!), demo: false, pdfSha256 })
    await writeFile(json, text)
    await writeFile(pdf, "wrong bytes")
    const read = () => readEvidenceSelection(json, async () => pdf)
    expect(await readEvidenceSelection(json, async () => null)).toBeNull()
    await expect(read()).rejects.toThrow("attachment")
    await writeFile(pdf, attachment)
    const selected = await read()
    expect(selected).toEqual({ text, verifiedPdf: pdfSha256 })
    pick.mockResolvedValueOnce(selected)
    expect(await query.importTestEvidence(id)).toBe("done")
    const backup = await service.exportHistory()
    expect(backup).toContain(evidenceDigest(Buffer.from(text)))
    expect(backup).not.toContain("source.pdf")
    expect(backup).not.toContain("fixture only")
    expect((await query.list()).find((r) => r.runId === id)?.evidence?.demo).toBe(false)
    for (const invalid of [Buffer.from([0xff]), Buffer.alloc(maxEvidenceBytes + 1), Buffer.alloc(0)]) {
      await writeFile(json, invalid)
      await expect(read()).rejects.toThrow("invalid")
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
