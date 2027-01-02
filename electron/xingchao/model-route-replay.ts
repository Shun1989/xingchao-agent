import type { ModelRouteCandidate, ModelRequestRecord } from "../../src/domain/xingchao/model-access.ts"

import { createHash } from "node:crypto"
import { ModelAccessManager } from "./model-access.ts"

export interface ModelRouteReplayExecution {
  inputTokens?: number
  outputTokens?: number
}

export interface ModelRouteReplayInput {
  taskId: string
  sessionId: string
  agentProfileId: string
  candidates: readonly ModelRouteCandidate[]
  input: string
  execute: (candidate: ModelRouteCandidate, requestId: string) => Promise<ModelRouteReplayExecution>
}

export interface ModelRouteReplayAttempt {
  candidate: ModelRouteCandidate
  routeId: string
  requestId: string
  status: "completed" | "failed"
  errorCode?: string
  inputTokens?: number
  outputTokens?: number
  usageId?: string
  settlementId?: string
}

export interface ModelRouteReplayResult {
  taskId: string
  status: "completed" | "failed"
  selected?: ModelRouteCandidate
  attempts: ModelRouteReplayAttempt[]
}

const digest = (value: string): string => createHash("sha256").update(value).digest("hex")

function errorCode(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "")
  if (/(?:auth|401|403|credential)/iu.test(message)) return "authentication_failed"
  if (/(?:quota|rate.?limit|budget|429)/iu.test(message)) return "quota_exhausted"
  if (/(?:timeout|network|unavailable|502|503|504)/iu.test(message)) return "provider_unavailable"
  if (/(?:capability|unsupported|context|token limit)/iu.test(message)) return "model_capability_insufficient"
  return "provider_error"
}

function requestRecord(
  id: string,
  input: {
    taskId: string
    sessionId: string
    agentProfileId: string
    providerId: string
    modelProfileId: string
    status: ModelRequestRecord["status"]
    requestedAt: number
    completedAt?: number
    inputDigest: string
    inputTokens?: number
    outputTokens?: number
    errorCode?: string
  },
): ModelRequestRecord {
  return { ...input, id, policyRevision: 0, toolCount: 0 }
}

/** Runs a bounded, replayable route fallback loop without sending model data to a new service. */
export async function replayModelRoute(
  manager: ModelAccessManager,
  input: ModelRouteReplayInput,
): Promise<ModelRouteReplayResult> {
  const inputDigest = digest(input.input)
  const attempts: ModelRouteReplayAttempt[] = []
  for (const [index, candidate] of input.candidates.entries()) {
    const route = await manager.route({
      taskId: input.taskId,
      agentProfileId: input.agentProfileId,
      candidates: [candidate],
    })
    if (!route.selected) continue
    const requestId = `route-replay-${input.taskId}-${inputDigest.slice(0, 12)}-${index + 1}`
    const requestedAt = Date.now()
    await manager.recordRequest(
      requestRecord(requestId, {
        taskId: input.taskId,
        sessionId: input.sessionId,
        agentProfileId: input.agentProfileId,
        providerId: candidate.providerId,
        modelProfileId: candidate.modelProfileId,
        status: "running",
        requestedAt,
        inputDigest,
      }),
    )
    try {
      const usage = await input.execute(candidate, requestId)
      const completedAt = Date.now()
      await manager.recordRequest(
        requestRecord(requestId, {
          taskId: input.taskId,
          sessionId: input.sessionId,
          agentProfileId: input.agentProfileId,
          providerId: candidate.providerId,
          modelProfileId: candidate.modelProfileId,
          status: "completed",
          requestedAt,
          completedAt,
          inputDigest,
          ...usage,
        }),
      )
      const usageId = `route-usage-${requestId}`
      const recordedUsage = await manager.recordUsage({
        id: usageId,
        requestId,
        taskId: input.taskId,
        providerId: candidate.providerId,
        modelProfileId: candidate.modelProfileId,
        at: completedAt,
        ...(usage.inputTokens !== undefined ? { inputTokens: usage.inputTokens } : {}),
        ...(usage.outputTokens !== undefined ? { outputTokens: usage.outputTokens } : {}),
        costMicros: 0,
        currency: "USD",
        status: "estimated",
        usageQuality: "actual",
        source: "route-replay",
      })
      const settlement = await manager.settleUsage({ usageId: recordedUsage.id, source: "route-replay" })
      attempts.push({
        candidate,
        routeId: route.id,
        requestId,
        status: "completed",
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        usageId,
        settlementId: settlement.id,
      })
      return { taskId: input.taskId, status: "completed", selected: candidate, attempts }
    } catch (error) {
      const code = errorCode(error)
      const completedAt = Date.now()
      await manager.recordRequest(
        requestRecord(requestId, {
          taskId: input.taskId,
          sessionId: input.sessionId,
          agentProfileId: input.agentProfileId,
          providerId: candidate.providerId,
          modelProfileId: candidate.modelProfileId,
          status: "failed",
          requestedAt,
          completedAt,
          inputDigest,
          errorCode: code,
        }),
      )
      await manager.recordHealth({
        id: `route-health-${requestId}`,
        providerId: candidate.providerId,
        at: completedAt,
        status: code === "quota_exhausted" ? "rate-limited" : code === "provider_unavailable" ? "down" : "degraded",
        reason: code,
      })
      attempts.push({ candidate, routeId: route.id, requestId, status: "failed", errorCode: code })
    }
  }
  return { taskId: input.taskId, status: "failed", attempts }
}
