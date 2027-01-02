import type { CostSettlement, ModelRequestRecord, ModelUsageRecord } from "../../src/domain/xingchao/model-access.ts"

import { describe, expect, it } from "vitest"
import { projectModelBillingTimeline } from "./contract/model-billing.ts"

const request: ModelRequestRecord = {
  id: "req-1",
  agentProfileId: "claude-code",
  providerId: "external:claude-code",
  modelProfileId: "claude-sonnet",
  policyRevision: 1,
  status: "completed",
  requestedAt: 100,
  completedAt: 140,
  inputDigest: "a".repeat(64),
  toolCount: 0,
}

const usage: ModelUsageRecord = {
  id: "usage-1",
  requestId: "req-1",
  providerId: "external:claude-code",
  modelProfileId: "claude-sonnet",
  at: 120,
  inputTokens: 300,
  outputTokens: 40,
  costMicros: 0,
  currency: "UNKNOWN",
  status: "estimated",
  usageQuality: "actual",
  source: "agent-event:usageUpdated",
}

const settlement: CostSettlement = {
  id: "settlement-1",
  requestId: "req-1",
  usageId: "usage-1",
  providerId: "external:claude-code",
  modelProfileId: "claude-sonnet",
  currency: "USD",
  status: "unavailable",
  source: "pricing-ledger:no-active-price",
  errorCode: "pricing_unavailable",
  settledAt: 150,
}

describe("model billing timeline projection", () => {
  it("keeps request, measured usage, and unavailable settlement linked and ordered", () => {
    const events = projectModelBillingTimeline({
      requests: [request],
      usage: [usage],
      settlements: [settlement],
    })

    expect(events.map((event) => event.kind)).toEqual([
      "request-started",
      "usage-observed",
      "request-completed",
      "cost-unavailable",
    ])
    expect(events[1]).toMatchObject({
      requestId: "req-1",
      usageId: "usage-1",
      providerId: "external:claude-code",
      modelProfileId: "claude-sonnet",
      source: "agent-event:usageUpdated",
      usageQuality: "actual",
      inputTokens: 300,
      outputTokens: 40,
      costMicros: 0,
    })
    expect(events[3]).toMatchObject({
      requestId: "req-1",
      usageId: "usage-1",
      settlementId: "settlement-1",
      kind: "cost-unavailable",
      source: "pricing-ledger:no-active-price",
      errorCode: "pricing_unavailable",
    })
  })

  it("does not invent terminal or settlement events for incomplete records", () => {
    const events = projectModelBillingTimeline({
      requests: [{ ...request, status: "running", completedAt: undefined }],
      usage: [],
      settlements: [],
    })

    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({
      kind: "request-started",
      requestId: "req-1",
      source: "model-request-ledger",
    })
  })
})
