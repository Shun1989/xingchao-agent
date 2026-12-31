import type { SizingInput } from "./actuator-sizing.ts"

export interface EngineeringRequest {
  inputs: SizingInput
  demo: boolean
}
export interface EngineeringReceipt {
  id: string
  createdAt: number
  demo: boolean
  inputs: SizingInput
  revision: string
  configuration: string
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
