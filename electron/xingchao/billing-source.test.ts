import type { BillingSourceProfile } from "../../src/domain/xingchao/model-access.ts"

import { describe, expect, it, vi } from "vitest"
import {
  BillingRefreshScheduler,
  createHttpBillingSourceAdapter,
  createOomolInsightBillingSourceAdapter,
} from "./billing-source.ts"

const source: BillingSourceProfile = {
  id: "billing-provider",
  providerId: "provider-a",
  displayName: "Provider billing",
  kind: "provider-api",
  status: "available",
  endpoint: "https://billing.example.test/snapshot",
  credentialRef: "custom-provider",
  revision: 3,
  updatedAt: 1,
  refreshIntervalMs: 100,
  enabled: true,
}

describe("billing source runtime adapter", () => {
  it("normalizes provider snapshots without returning the credential", async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.headers).toMatchObject({ Authorization: "Bearer test-secret", Accept: "application/json" })
      return new Response(
        JSON.stringify({
          revision: 7,
          capturedAt: 20,
          idempotencyKey: "invoice-7",
          prices: [
            { modelProfileId: "provider-a/model", currency: "USD", inputMicrosPerToken: 2, outputMicrosPerToken: 4 },
          ],
          quotas: [{ scope: "provider", limitMicros: 1_000, usedMicros: 800, currency: "USD" }],
          reconciliations: [
            {
              id: "invoice-7",
              periodStart: 1,
              periodEnd: 20,
              billedCostMicros: 120,
              currency: "USD",
              usageCount: 2,
              status: "matched",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      )
    })
    const adapter = createHttpBillingSourceAdapter({
      fetchImpl: fetchImpl as typeof fetch,
      getCredential: async (ref) => (ref === "custom-provider" ? "test-secret" : undefined),
    })
    const result = await adapter(source, { sourceId: source.id, at: 20 })
    expect(result.errors).toEqual([])
    expect(result.priceSnapshots?.[0]).toMatchObject({
      sourceId: source.id,
      providerId: source.providerId,
      modelProfileId: "provider-a/model",
      revision: 7,
      status: "accepted",
    })
    expect(result.quotaSnapshots?.[0]).toMatchObject({ providerId: source.providerId, usedMicros: 800 })
    expect(result.reconciliations?.[0]).toMatchObject({
      sourceId: source.id,
      providerId: source.providerId,
      status: "matched",
    })
    expect(JSON.stringify(result)).not.toContain("test-secret")
  })

  it("keeps authentication and malformed responses unavailable", async () => {
    const fetchImpl = vi.fn(async () => new Response("not-json", { status: 200 }))
    const adapter = createHttpBillingSourceAdapter({
      fetchImpl: fetchImpl as typeof fetch,
      getCredential: async () => undefined,
    })
    await expect(
      adapter({ ...source, credentialRef: "missing" }, { sourceId: source.id, at: 20 }),
    ).resolves.toMatchObject({
      errors: [{ code: "source-needs-auth" }],
    })
    await expect(
      adapter({ ...source, credentialRef: undefined }, { sourceId: source.id, at: 20 }),
    ).resolves.toMatchObject({
      errors: [{ code: "invalid-response" }],
    })
  })
})

describe("billing refresh scheduler", () => {
  it("refreshes due sources once and skips disabled or in-flight sources", async () => {
    let now = 1_000
    const refresh = vi.fn(async () => undefined)
    const scheduler = new BillingRefreshScheduler({
      now: () => now,
      listSources: async () => [
        source,
        { ...source, id: "fresh", lastSyncedAt: 950 },
        { ...source, id: "disabled", enabled: false },
      ],
      refresh,
    })
    await scheduler.tick()
    expect(refresh).toHaveBeenCalledTimes(1)
    now = 2_000
    await scheduler.tick()
    expect(refresh).toHaveBeenCalledTimes(3)
    scheduler.dispose()
  })
})

describe("configured OOMOL Insight replay", () => {
  it("replays balance and billing totals and blocks missing per-model pricing", async () => {
    const adapter = createOomolInsightBillingSourceAdapter({
      baseUrl: "https://insight.example.test",
      getSessionToken: async () => "session-fixture",
      fetchImpl: (async (url: string | URL) => {
        if (String(url).includes("balance/available"))
          return new Response(JSON.stringify({ items: [{ originalCredit: "10", currentCredit: "7.5" }] }), {
            status: 200,
          })
        return new Response(JSON.stringify({ total: { totalCredit: "2.5", eventCount: 4 } }), { status: 200 })
      }) as typeof fetch,
    })
    const result = await adapter(
      { ...source, id: "oomol-insight", providerId: "oomol-insight", endpoint: "https://insight.example.test" },
      { sourceId: "oomol-insight", at: 100 },
    )
    expect(result.quotaSnapshots?.[0]).toMatchObject({ limitMicros: 10_000_000, usedMicros: 2_500_000 })
    expect(result.reconciliations?.[0]).toMatchObject({ billedCostMicros: 2_500_000, usageCount: 4, status: "pending" })
    expect(result.errors).toMatchObject([{ code: "price-unavailable" }])
  })

  it("blocks the OOMOL replay when the configured session is missing", async () => {
    const adapter = createOomolInsightBillingSourceAdapter({
      baseUrl: "https://insight.example.test",
      getSessionToken: async () => undefined,
    })
    await expect(adapter(source, { sourceId: source.id, at: 100 })).resolves.toMatchObject({
      errors: [{ code: "source-needs-auth" }],
    })
  })
})
