import type { ModelRequestRecord, ModelUsageRecord } from "../../../src/domain/xingchao/model-access.ts"

import { createHash, randomUUID } from "node:crypto"

export interface ModelRequestLedgerSink {
  recordRequest(record: ModelRequestRecord): Promise<unknown>
  /** Persist measured provider usage. Cost remains zero/estimated until pricing settlement runs. */
  recordUsage?(record: ModelUsageRecord): Promise<unknown>
}

/**
 * Convert a normalized usage event into the append/upsert shape accepted by
 * the model-access ledger. The agent contracts expose token counts only, so we
 * deliberately keep cost at zero and currency unknown. A later pricing pass
 * must settle this row before it is treated as billable.
 */
export function modelUsageRecord(
  request: {
    id: string
    taskId?: string
    providerId: string
    modelProfileId: string
  },
  usage: { input?: number; output?: number },
  at = Date.now(),
): ModelUsageRecord {
  const inputTokens = usage.input !== undefined && usage.input > 0 ? usage.input : undefined
  const outputTokens = usage.output !== undefined && usage.output > 0 ? usage.output : undefined
  return {
    id: `usage-${request.id}`,
    requestId: request.id,
    ...(request.taskId ? { taskId: request.taskId } : {}),
    providerId: request.providerId,
    modelProfileId: request.modelProfileId,
    at,
    ...(inputTokens !== undefined ? { inputTokens } : {}),
    ...(outputTokens !== undefined ? { outputTokens } : {}),
    costMicros: 0,
    currency: "UNKNOWN",
    status: "estimated",
    usageQuality: inputTokens !== undefined || outputTokens !== undefined ? "actual" : "unavailable",
    source: "agent-event:usageUpdated",
  }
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
  if (
    /(?:context|token limit|unsupported|capability|tool.?call.*(?:not|unsupported)|model.*(?:not|unable))/iu.test(
      message,
    )
  )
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
    adapterId?: string
    routingGroupId?: string
    routingGroupRevision?: number
    status: ModelRequestRecord["status"]
    requestedAt: number
    completedAt?: number
    inputDigest: string
    errorCode?: string
    blockedByPolicyId?: string
    inputTokens?: number
    outputTokens?: number
    toolCount?: number
  },
): ModelRequestRecord {
  return {
    id,
    ...input,
    policyRevision: 0,
    toolCount: input.toolCount ?? 0,
    ...(input.inputTokens !== undefined ? { inputTokens: input.inputTokens } : {}),
    ...(input.outputTokens !== undefined ? { outputTokens: input.outputTokens } : {}),
  }
}
