import type { ModelRequestRecord } from "../../../src/domain/xingchao/model-access.ts"

import { createHash, randomUUID } from "node:crypto"

export interface ModelRequestLedgerSink {
  recordRequest(record: ModelRequestRecord): Promise<unknown>
}

export function modelInputDigest(input: string): string {
  return createHash("sha256").update(input).digest("hex")
}

export function modelRequestId(): string {
  return randomUUID()
}

export function modelFailureCode(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "")
  if (/(?:401|403|unauthori[sz]ed|forbidden|credential|api key|sign.?in|authentication)/iu.test(message))
    return "authentication_failed"
  if (/(?:429|quota|rate.?limit|credit|billing|budget)/iu.test(message)) return "quota_exhausted"
  if (/(?:context|token limit|unsupported|capability|tool.?call.*(?:not|unsupported)|model.*(?:not|unable))/iu.test(message))
    return "model_capability_insufficient"
  if (/(?:timeout|timed out|deadline|inactivity)/iu.test(message)) return "provider_timeout"
  if (/(?:connection|network|fetch|502|503|504|unavailable|overloaded|gateway)/iu.test(message))
    return "provider_unavailable"
  if (/(?:abort|cancel|stopped)/iu.test(message)) return "cancelled"
  return "provider_error"
}

export function modelRequestRecord(
  id: string,
  input: {
    agentProfileId: string
    providerId: string
    modelProfileId: string
    sessionId?: string
    taskId?: string
    parentRequestId?: string
    status: ModelRequestRecord["status"]
    requestedAt: number
    completedAt?: number
    inputDigest: string
    errorCode?: string
    blockedByPolicyId?: string
  },
): ModelRequestRecord {
  return {
    id,
    ...input,
    policyRevision: 0,
    toolCount: 0,
  }
}
