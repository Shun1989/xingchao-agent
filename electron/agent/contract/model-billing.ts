import type { CostSettlement, ModelRequestRecord, ModelUsageRecord } from "../../../src/domain/xingchao/model-access.ts"

export type ModelBillingEventKind =
  | "request-started"
  | "request-completed"
  | "request-failed"
  | "request-cancelled"
  | "request-blocked"
  | "usage-observed"
  | "cost-settled"
  | "cost-unavailable"

export interface ModelBillingTimelineEvent {
  id: string
  at: number
  kind: ModelBillingEventKind
  requestId: string
  parentRequestId?: string
  providerId: string
  modelProfileId: string
  source: string
  status: string
  inputTokens?: number
  outputTokens?: number
  costMicros?: number
  currency?: string
  usageQuality?: ModelUsageRecord["usageQuality"]
  usageId?: string
  settlementId?: string
  pricingId?: string
  budgetId?: string
  errorCode?: string
}

/**
 * A read-only projection for task timelines and billing audits.
 *
 * The projection keeps provider evidence linked through requestId and usageId.
 * It never derives token counts or prices. Missing settlement data is emitted
 * as `cost-unavailable` only when the settlement ledger explicitly reports
 * `unavailable`.
 */
export interface ModelBillingTimelineInput {
  requests: readonly ModelRequestRecord[]
  usage: readonly ModelUsageRecord[]
  settlements: readonly CostSettlement[]
}

const terminalKinds: Record<ModelRequestRecord["status"], ModelBillingEventKind | undefined> = {
  pending: undefined,
  running: undefined,
  completed: "request-completed",
  failed: "request-failed",
  cancelled: "request-cancelled",
  blocked: "request-blocked",
}

const eventOrder: Record<ModelBillingEventKind, number> = {
  "request-started": 0,
  "usage-observed": 1,
  "request-completed": 2,
  "request-failed": 2,
  "request-cancelled": 2,
  "request-blocked": 2,
  "cost-settled": 3,
  "cost-unavailable": 3,
}

function requestEvent(request: ModelRequestRecord): ModelBillingTimelineEvent {
  return {
    id: "billing-request-started:" + request.id,
    at: request.requestedAt,
    kind: "request-started",
    requestId: request.id,
    ...(request.parentRequestId ? { parentRequestId: request.parentRequestId } : {}),
    providerId: request.providerId,
    modelProfileId: request.modelProfileId,
    source: "model-request-ledger",
    status: request.status,
  }
}

function terminalEvent(request: ModelRequestRecord): ModelBillingTimelineEvent | undefined {
  const kind = terminalKinds[request.status]
  if (!kind || request.completedAt === undefined) return undefined
  return {
    id: "billing-" + kind + ":" + request.id,
    at: request.completedAt,
    kind,
    requestId: request.id,
    ...(request.parentRequestId ? { parentRequestId: request.parentRequestId } : {}),
    providerId: request.providerId,
    modelProfileId: request.modelProfileId,
    source: "model-request-ledger",
    status: request.status,
    ...(request.errorCode ? { errorCode: request.errorCode } : {}),
  }
}

function usageEvent(item: ModelUsageRecord): ModelBillingTimelineEvent {
  return {
    id: "billing-usage:" + item.id,
    at: item.at,
    kind: "usage-observed",
    requestId: item.requestId,
    providerId: item.providerId,
    modelProfileId: item.modelProfileId,
    source: item.source ?? "model-usage-ledger",
    status: item.status,
    ...(item.inputTokens !== undefined ? { inputTokens: item.inputTokens } : {}),
    ...(item.outputTokens !== undefined ? { outputTokens: item.outputTokens } : {}),
    costMicros: item.costMicros,
    currency: item.currency,
    ...(item.usageQuality ? { usageQuality: item.usageQuality } : {}),
    usageId: item.id,
    ...(item.settlementId ? { settlementId: item.settlementId } : {}),
  }
}

function settlementEvent(
  item: CostSettlement,
  usageById: ReadonlyMap<string, ModelUsageRecord>,
): ModelBillingTimelineEvent {
  const usage = usageById.get(item.usageId)
  const unavailable = item.status === "unavailable"
  return {
    id: "billing-settlement:" + item.id,
    at: item.settledAt ?? usage?.at ?? 0,
    kind: unavailable ? "cost-unavailable" : "cost-settled",
    requestId: item.requestId,
    providerId: item.providerId,
    modelProfileId: item.modelProfileId,
    source: item.source,
    status: item.status,
    ...(item.inputTokens !== undefined ? { inputTokens: item.inputTokens } : {}),
    ...(item.outputTokens !== undefined ? { outputTokens: item.outputTokens } : {}),
    ...(item.totalCostMicros !== undefined ? { costMicros: item.totalCostMicros } : {}),
    ...(item.currency ? { currency: item.currency } : {}),
    usageId: item.usageId,
    settlementId: item.id,
    ...(item.pricingId ? { pricingId: item.pricingId } : {}),
    ...(item.budgetId ? { budgetId: item.budgetId } : {}),
    ...(item.errorCode ? { errorCode: item.errorCode } : {}),
  }
}

export function projectModelBillingTimeline(input: ModelBillingTimelineInput): ModelBillingTimelineEvent[] {
  const usageById = new Map(input.usage.map((item) => [item.id, item]))
  const events: ModelBillingTimelineEvent[] = []

  for (const request of input.requests) {
    events.push(requestEvent(request))
    const terminal = terminalEvent(request)
    if (terminal) events.push(terminal)
  }
  for (const item of input.usage) events.push(usageEvent(item))
  for (const item of input.settlements) events.push(settlementEvent(item, usageById))

  return events.sort(
    (left, right) =>
      left.at - right.at || eventOrder[left.kind] - eventOrder[right.kind] || left.id.localeCompare(right.id),
  )
}
