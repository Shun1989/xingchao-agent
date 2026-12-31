import type { DvpPlan } from "../../src/domain/xingchao/seat-dvp.ts"
import type {
  SampleTrace,
  TestEvidenceDocument,
  TestEvidenceRecord,
  TestEvidenceSummary,
} from "../../src/domain/xingchao/seat-evidence.ts"

import { z } from "zod"

const digest = z.string().regex(/^[0-9a-f]{64}$/)
const nonEmpty = z
  .string()
  .min(1)
  .max(500)
  .refine(
    (value) =>
      value.trim() === value &&
      !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value) &&
      !/^(?:待定|待补充|待填写|待确认|待提供|待验证|未填写|未知|无|不详|未测|暂无|[-—?？.]+|tbd|n\/?a|null|none|unknown|pending|undefined)$/iu.test(
        value.normalize("NFKC"),
      ),
  )
const id = nonEmpty.refine((value) => /^[\p{L}\p{N}][\p{L}\p{N}._:/-]{0,159}$/u.test(value))
const measurement = z.string().regex(/^(?:0|[1-9]\d{0,6})(?:\.\d{1,9})?$/)
const sample = z.strictObject({ sampleId: id, measuredMm: measurement })
const header = {
  schema: z.literal(1),
  planId: nonEmpty,
  planRunId: id,
  id,
  date: z.iso.date(),
  author: nonEmpty,
  reference: nonEmpty,
  pdfSha256: digest.optional(),
  demo: z.boolean(),
}
const setup = { configuration: nonEmpty, method: nonEmpty, equipment: nonEmpty, unit: z.literal("mm") }
const documentSchema = z.discriminatedUnion("kind", [
  z.strictObject({ ...header, kind: z.literal("initial"), ...setup, samples: z.array(sample).min(1).max(9999) }),
  z.strictObject({
    ...header,
    kind: z.literal("correction"),
    failureId: id,
    sampleId: id,
    cause: nonEmpty,
    action: nonEmpty,
  }),
  z.strictObject({
    ...header,
    kind: z.literal("retest"),
    correctionId: id,
    ...setup,
    samples: z.array(sample).length(1),
  }),
  z.strictObject({
    ...header,
    kind: z.literal("review"),
    retestId: id,
    sampleId: id,
    decision: z.enum(["accept", "return"]),
    comment: nonEmpty,
  }),
])
const recordSchema = z.strictObject({
  document: documentSchema,
  sha256: digest,
  importedAt: z.number().int().nonnegative(),
  sequence: z.number().int().positive(),
})

// JSON.parse has already checked syntax. A reviver alone cannot see duplicate
// members, including keys written using different Unicode escapes.
function checkObjectKeys(text: string): void {
  const objects: Set<string>[] = []
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "{") objects.push(new Set())
    if (text[i] === "}") objects.pop()
    if (text[i] !== '"') continue
    const start = i++
    for (; i < text.length && text[i] !== '"'; i++) if (text[i] === "\\") i++
    let next = i + 1
    while (next < text.length && /\s/u.test(text[next]!)) next++
    if (text[next] !== ":") continue
    const key = JSON.parse(text.slice(start, i + 1)) as string
    const keys = objects.at(-1)!
    // Zod silently discards __proto__ even on strict objects.
    if (key === "__proto__" || keys.has(key)) throw new Error("invalid")
    keys.add(key)
  }
}

export function parseEvidenceDocument(text: string): TestEvidenceDocument {
  try {
    const json = text.replace(/^\uFEFF/u, "")
    const data = JSON.parse(json)
    checkObjectKeys(json)
    return documentSchema.parse(data)
  } catch {
    // Never include raw document bytes, sample names or validator diagnostics in IPC errors.
    throw new Error("invalid")
  }
}

// Compare billionths of a millimetre without rounding at the tolerance limits.
function scaled(value: string): bigint {
  const [whole, fraction = ""] = value.split(".")
  return BigInt(whole + fraction.padEnd(9, "0"))
}

/** -1 below the lower limit, 0 inside either inclusive bound, 1 above the upper limit. */
export function compareReading(value: string, limits: DvpPlan["limits"]): -1 | 0 | 1 {
  const reading = scaled(value)
  if (reading < scaled(limits.minimumMm)) return -1
  if (reading > scaled(limits.maximumMm)) return 1
  return 0
}

function identity(value: string): string {
  return value.normalize("NFKC").toUpperCase()
}

export function replayEvidence(
  plan: DvpPlan,
  planRunId: string,
  records: readonly TestEvidenceRecord[],
): TestEvidenceSummary {
  if (!records.length) throw new Error("invalid")
  const checked = z.array(recordSchema).safeParse(records)
  if (!checked.success) throw new Error("invalid")
  const history = checked.data
  const demo = history[0]!.document.demo
  const inRange = (value: string) => compareReading(value, plan.limits) === 0
  const samples = new Map<string, { trace: SampleTrace; date: string }>()
  const documents = new Map<string, TestEvidenceDocument>()
  const ids = new Set<string>()
  const hashes = new Set<string>()
  for (const [index, record] of history.entries()) {
    const doc = record.document
    if (record.sequence !== index + 1 || (index && record.importedAt < history[index - 1]!.importedAt))
      throw new Error("sequence")
    if (doc.planId !== plan.id || doc.planRunId !== planRunId || doc.demo !== demo) throw new Error("mismatch")
    if (ids.has(identity(doc.id)) || hashes.has(record.sha256)) throw new Error("conflict")
    if ((index === 0) !== (doc.kind === "initial")) throw new Error("sequence")
    ids.add(identity(doc.id))
    hashes.add(record.sha256)
    documents.set(doc.id, doc)

    if (doc.kind === "initial" || doc.kind === "retest") {
      if (
        doc.configuration !== plan.input.样件配置 ||
        doc.method !== plan.input.方法依据 ||
        doc.equipment !== plan.input.测量设备
      )
        throw new Error("mismatch")
    }
    if (doc.kind === "initial") {
      if (doc.samples.length !== Number(plan.input.样件数量)) throw new Error("mismatch")
      const sampleIds = new Set<string>()
      for (const reading of doc.samples) {
        const key = identity(reading.sampleId)
        if (sampleIds.has(key)) throw new Error("conflict")
        sampleIds.add(key)
        const trace: SampleTrace = {
          ...reading,
          lastId: doc.id,
          status: inRange(reading.measuredMm) ? "within-limits" : "needs-correction",
        }
        samples.set(reading.sampleId, { trace, date: doc.date })
      }
      continue
    }

    const sampleId = doc.kind === "retest" ? doc.samples[0]!.sampleId : doc.sampleId
    const state = samples.get(sampleId)
    if (!state) throw new Error("mismatch")
    const { trace } = state
    if (doc.date < state.date) throw new Error("sequence")
    state.date = doc.date
    if (doc.kind === "correction") {
      if (trace.status !== "needs-correction" || doc.failureId !== trace.lastId) throw new Error("sequence")
      trace.status = "needs-retest"
    } else if (doc.kind === "retest") {
      if (trace.status !== "needs-retest" || doc.correctionId !== trace.lastId) throw new Error("sequence")
      trace.measuredMm = doc.samples[0]!.measuredMm
      trace.status = inRange(trace.measuredMm) ? "needs-review" : "needs-correction"
    } else {
      const previous = documents.get(trace.lastId)!
      if (trace.status !== "needs-review" || previous.kind !== "retest" || doc.retestId !== previous.id)
        throw new Error("sequence")
      const correction = documents.get(previous.correctionId)!
      if ([previous.author, correction.author].some((author) => identity(author) === identity(doc.author)))
        throw new Error("conflict")
      if (doc.decision === "return") {
        // The new action references the rejected retest, not the review itself.
        trace.status = "needs-correction"
        continue
      }
      trace.status = "closed"
    }
    trace.lastId = doc.id
  }
  const traces = Array.from(samples.values(), ({ trace }) => trace)
  const open = traces.some((t) => t.status !== "within-limits" && t.status !== "closed")
  return {
    records: history,
    samples: traces,
    demo,
    status: open ? "open" : traces.some((t) => t.status === "closed") ? "closed" : "within-limits",
  }
}
