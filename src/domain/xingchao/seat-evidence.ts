/** Shared contract only. The main process verifies documents and derives each status. */
export type TestEvidenceDocument = {
  schema: 1
  planId: string
  planRunId: string
  id: string
  date: string
  author: string
  reference: string
  pdfSha256?: string
  demo: boolean
} & (
  | { kind: "initial"; configuration: string; method: string; equipment: string; unit: "mm"; samples: SampleReading[] }
  | { kind: "correction"; failureId: string; sampleId: string; cause: string; action: string }
  | {
      kind: "retest"
      correctionId: string
      configuration: string
      method: string
      equipment: string
      unit: "mm"
      samples: SampleReading[]
    }
  | { kind: "review"; retestId: string; sampleId: string; decision: "accept" | "return"; comment: string }
)

export interface SampleReading {
  sampleId: string
  measuredMm: string
}

export interface TestEvidenceRecord {
  document: TestEvidenceDocument
  sha256: string
  importedAt: number
  sequence: number
}

export interface SampleTrace {
  sampleId: string
  measuredMm: string
  status: "within-limits" | "needs-correction" | "needs-retest" | "needs-review" | "closed"
  lastId: string
}

export interface TestEvidenceSummary {
  records: TestEvidenceRecord[]
  samples: SampleTrace[]
  status: "open" | "within-limits" | "closed"
  demo: boolean
}

export type EvidenceFileResult =
  | "done"
  | "cancelled"
  | "duplicate"
  | "invalid"
  | "stale"
  | "conflict"
  | "mismatch"
  | "sequence"
  | "unavailable"
  | "attachment"
