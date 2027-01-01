import type { SizingInput } from "./actuator-sizing.ts"

export interface EngineeringRequest {
  inputs: SizingInput
  demo: boolean
  configurations?: string[]
  motion?: {
    axis: "x" | "y" | "z"
    startMm: number
    endMm: number
    samples: number
    movingInstances?: string[]
  }
  tolerances?: {
    id: string
    label: string
    nominalMm: number
    minusMm: number
    plusMm: number
    requiredClearanceMm?: number
  }[]
}
export interface EngineeringConfiguration {
  name: string
  active: boolean
  resolved: boolean
  needsRebuild: boolean
  componentCount: number
  clashes: { first: string; second: string; volumeMm3: number }[]
  evidenceSha256: string
}
export interface EngineeringMotionSample {
  index: number
  positionMm: number
  minClearanceMm: number
  clashes: { first: string; second: string; volumeMm3: number }[]
  status: "passed" | "blocked"
  evidenceSha256: string
}
export interface EngineeringMotionEnvelope {
  axis: "x" | "y" | "z"
  startMm: number
  endMm: number
  samples: number
  movingInstances: string[]
  minClearanceMm: number
  maxInterferenceMm3: number
  status: "passed" | "blocked"
  evidenceSha256: string
  points: EngineeringMotionSample[]
}
export interface EngineeringToleranceCase {
  id: string
  label: string
  nominalMm: number
  minusMm: number
  plusMm: number
  requiredClearanceMm: number
  worstCaseClearanceMm: number
  status: "passed" | "blocked"
  evidenceSha256: string
}
export interface EngineeringEvidence {
  id: string
  kind: "configuration" | "motion-sample" | "tolerance-case" | "file-fingerprint"
  status: "passed" | "blocked" | "stale"
  sha256: string
}
export interface EngineeringReceipt {
  id: string
  createdAt: number
  demo: boolean
  inputs: SizingInput
  revision: string
  configuration: string
  configurations?: EngineeringConfiguration[]
  motion?: EngineeringMotionEnvelope
  tolerances?: EngineeringToleranceCase[]
  evidence?: EngineeringEvidence[]
  assemblySha256: string
  parts: { code: string; configuration: string; quantity: number; sha256: string; instances: string[] }[]
  clashes: { first: string; second: string; volumeMm3: number }[]
  files: { name: string; sha256: string; size: number }[]
  digest: string
  issues: string[]
  stale?: boolean
}
export type EngineeringResult =
  | "done"
  | "cancelled"
  | "invalid"
  | "unavailable"
  | "busy"
  | "stale"
  | "unsupported"
  | "storage"
  | "cad"
  | "model"
