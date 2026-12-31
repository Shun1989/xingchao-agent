import type { DvpPlan } from "../../src/domain/xingchao/seat-dvp.ts"
import type { TestEvidenceRecord, TestEvidenceSummary } from "../../src/domain/xingchao/seat-evidence.ts"
import type { PersistedMissionRun, PersistedMissionRunState } from "./mission-store.ts"

import { createHash } from "node:crypto"
import { z } from "zod"
import { dvpStaleReason } from "./seat-dvp.ts"
import { parseEvidenceDocument, replayEvidence } from "./seat-evidence.ts"

export const maxEvidenceBytes = 2 * 1024 * 1024
export const evidenceSourceSchema = z
  .object({
    // Keep the original UTF-8 bytes round-trippable. Never put file paths or PDF bytes in a receipt.
    text: z.string().min(1).max(maxEvidenceBytes),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    importedAt: z.number().int().nonnegative().max(8_640_000_000_000_000),
    utcOffsetMinutes: z
      .number()
      .int()
      .min(-12 * 60)
      .max(14 * 60),
    sequence: z.number().int().positive(),
    afterEvent: z.number().int().positive(),
    verifiedPdf: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .optional(),
  })
  .strict()

type EvidenceSource = z.infer<typeof evidenceSourceSchema>
export const evidenceDigest = (bytes: string | Uint8Array) => createHash("sha256").update(bytes).digest("hex")

export function evidenceRecord(source: EvidenceSource): TestEvidenceRecord {
  const { text, sha256, importedAt, sequence, verifiedPdf } = source
  if (Buffer.byteLength(text) > maxEvidenceBytes || evidenceDigest(text) !== sha256) throw new Error("invalid")
  const document = parseEvidenceDocument(text)
  if (document.pdfSha256 !== verifiedPdf) throw new Error("attachment")
  // Use the host's original local calendar date even after a move across time zones.
  const localDay = new Date(importedAt + source.utcOffsetMinutes * 60_000).toISOString().slice(0, 10)
  if (document.date > localDay) throw new Error("invalid")
  return { document, sha256, importedAt, sequence }
}

export function evidenceSummary(run: PersistedMissionRun): TestEvidenceSummary | undefined {
  if (!run.evidenceSources) return
  if (!run.dvp?.plan || run.status !== "completed") throw new Error("stale")
  return replayEvidence(run.dvp.plan, run.runId, run.evidenceSources.map(evidenceRecord))
}

export function verifyEvidenceHistory(state: PersistedMissionRunState) {
  const plans = new Set<string>()
  for (const run of state.runs) {
    if (!run.evidenceSources) continue
    const plan = run.dvp?.plan
    if (!plan || plans.has(plan.id)) throw new Error("conflict")
    plans.add(plan.id)
    let previous = run.events.at(-1)!.sequence
    for (const item of run.evidenceSources) {
      if (item.afterEvent < previous || item.afterEvent >= state.nextSequence || item.importedAt < run.updatedAt)
        throw new Error("sequence")
      previous = item.afterEvent
    }
    // Later revisions do not invalidate a historical import. A revision already
    // present at the last import would also have retired every subsequent step.
    if (
      dvpStaleReason(
        plan,
        state.runs.filter((r) => r.events[0]!.sequence <= previous),
      )
    )
      throw new Error("stale")
    evidenceSummary(run)
  }
}

export function evidenceTemplate(plan: DvpPlan, runId: string, evidence?: TestEvidenceSummary, sampleId?: string) {
  const common = {
    schema: 1,
    planId: plan.id,
    planRunId: runId,
    id: "",
    date: "",
    author: "",
    reference: "",
    demo: evidence?.demo ?? true,
  }
  const settings = {
    configuration: plan.input.样件配置,
    method: plan.input.方法依据,
    equipment: plan.input.测量设备,
    unit: "mm",
  }
  if (!evidence) {
    if (sampleId !== undefined) throw new Error("mismatch")
    return {
      ...common,
      kind: "initial",
      ...settings,
      samples: Array.from({ length: Number(plan.input.样件数量) }, () => ({ sampleId: "", measuredMm: "" })),
    }
  }
  const sample = evidence.samples.find((s) =>
    sampleId !== undefined ? s.sampleId === sampleId : s.status.startsWith("needs-"),
  )
  if (!sample) throw new Error("sequence")
  switch (sample.status) {
    case "needs-correction":
      return {
        ...common,
        kind: "correction",
        failureId: sample.lastId,
        sampleId: sample.sampleId,
        cause: "",
        action: "",
      }
    case "needs-retest":
      return {
        ...common,
        kind: "retest",
        correctionId: sample.lastId,
        ...settings,
        samples: [{ sampleId: sample.sampleId, measuredMm: "" }],
      }
    case "needs-review":
      return {
        ...common,
        kind: "review",
        retestId: sample.lastId,
        sampleId: sample.sampleId,
        decision: "",
        comment: "",
      }
    default:
      throw new Error("sequence")
  }
}
