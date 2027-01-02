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
