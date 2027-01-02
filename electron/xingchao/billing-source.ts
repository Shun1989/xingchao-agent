import type {
  BillingPriceSnapshot,
  BillingQuotaSnapshot,
  BillingRefreshInput,
  BillingReconciliationRecord,
  BillingSourceAdapter,
  BillingSourceProfile,
  BillingSyncError,
} from "../../src/domain/xingchao/model-access.ts"

import { createHash } from "node:crypto"
import { z } from "zod"

const envelope = z.strictObject({
  revision: z.number().int().positive().optional(),
  capturedAt: z.number().int().nonnegative().optional(),
  idempotencyKey: z.string().min(1).max(240).optional(),
  prices: z
    .array(
      z.strictObject({
        id: z.string().min(1).max(160).optional(),
        modelProfileId: z.string().min(1).max(160).optional(),
        currency: z.string().min(1).max(16),
        inputMicrosPerToken: z.number().int().nonnegative().safe(),
        outputMicrosPerToken: z.number().int().nonnegative().safe(),
        effectiveAt: z.number().int().nonnegative().optional(),
        expiresAt: z.number().int().nonnegative().optional(),
        revision: z.number().int().positive().optional(),
        status: z.enum(["accepted", "superseded", "invalid"]).optional(),
      }),
    )
    .max(10_000)
    .default([]),
  quotas: z
    .array(
      z.strictObject({
        id: z.string().min(1).max(160).optional(),
        budgetId: z.string().min(1).max(160).optional(),
        modelProfileId: z.string().min(1).max(160).optional(),
        taskId: z.string().min(1).max(160).optional(),
        scope: z.enum(["provider", "model", "task", "account"]),
        limitMicros: z.number().int().nonnegative().safe().optional(),
        usedMicros: z.number().int().nonnegative().safe(),
        currency: z.string().min(1).max(16),
        resetAt: z.number().int().nonnegative().optional(),
        revision: z.number().int().positive().optional(),
        status: z.enum(["accepted", "superseded", "invalid"]).optional(),
      }),
    )
    .max(10_000)
    .default([]),
  reconciliations: z
    .array(
      z.strictObject({
        id: z.string().min(1).max(160),
        requestId: z.string().min(1).max(160).optional(),
        usageId: z.string().min(1).max(160).optional(),
        periodStart: z.number().int().nonnegative(),
        periodEnd: z.number().int().nonnegative(),
        expectedCostMicros: z.number().int().nonnegative().safe().optional(),
        billedCostMicros: z.number().int().nonnegative().safe().optional(),
        deltaMicros: z.number().safe().optional(),
        currency: z.string().min(1).max(16),
        usageCount: z.number().int().nonnegative().safe(),
        status: z.enum(["matched", "variance", "unavailable", "pending"]),
        sourceRevision: z.number().int().positive().optional(),
        at: z.number().int().nonnegative().optional(),
      }),
    )
    .max(10_000)
    .default([]),
  errors: z
    .array(
      z.strictObject({
        code: z.string().min(1).max(120),
        message: z.string().min(1).max(500),
        retryable: z.boolean(),
      }),
    )
    .max(100)
    .default([]),
})

export interface BillingSourceHttpOptions {
  getCredential?: (credentialRef: string) => Promise<string | undefined>
  fetchImpl?: typeof fetch
  maxResponseBytes?: number
}

const digest = (value: unknown): string => createHash("sha256").update(JSON.stringify(value)).digest("hex")

function error(code: string, message: string, at: number, retryable = true): BillingSyncError {
  return { code, message, at, retryable }
}

function ensureEndpoint(source: BillingSourceProfile): string {
  if (!source.endpoint) throw new Error("Billing source endpoint is not configured")
  const url = new URL(source.endpoint)
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new Error("Billing source endpoint protocol is invalid")
  return url.toString()
}

/**
 * Adapter for a provider billing endpoint that returns the normalized snapshot
 * envelope documented in Model-usage-pricing-guide.md. Secrets remain in the
 * callback closure and are never returned in errors or ledger records.
 */
export function createHttpBillingSourceAdapter(options: BillingSourceHttpOptions = {}): BillingSourceAdapter {
  const fetchImpl = options.fetchImpl ?? fetch
  const maxResponseBytes = options.maxResponseBytes ?? 4 * 1024 * 1024
  return async (
    source,
    request,
  ): Promise<Pick<BillingRefreshInput, "priceSnapshots" | "quotaSnapshots" | "reconciliations" | "errors">> => {
    const at = request.at ?? Date.now()
    let endpoint: string
    try {
      endpoint = ensureEndpoint(source)
    } catch {
      return {
        errors: [error("endpoint-unavailable", "Billing source endpoint is not configured or invalid", at, false)],
      }
    }
    try {
      const headers: Record<string, string> = { Accept: "application/json" }
      if (source.credentialRef && options.getCredential) {
        const credential = await options.getCredential(source.credentialRef)
        if (!credential)
          return { errors: [error("source-needs-auth", "Billing source credential is unavailable", at, false)] }
        headers.Authorization = `Bearer ${credential}`
      }
      const response = await fetchImpl(endpoint, { method: "GET", headers, signal: AbortSignal.timeout(30_000) })
      const body = await response.text()
      if (new TextEncoder().encode(body).byteLength > maxResponseBytes)
        return { errors: [error("response-too-large", "Billing source response exceeded the safety limit", at, false)] }
      if (!response.ok) return { errors: [error(`http-${response.status}`, "Billing source request failed", at)] }
      let decoded: unknown
      try {
        decoded = JSON.parse(body)
      } catch {
        return { errors: [error("invalid-response", "Billing source response is not valid JSON", at, false)] }
      }
      const parsed = envelope.parse(decoded)
      const capturedAt = parsed.capturedAt ?? at
      const revision = parsed.revision ?? source.revision
      const prices: BillingPriceSnapshot[] = parsed.prices.map((item, index) => {
        const identity = item.id ?? `price-${revision}-${item.modelProfileId ?? "all"}-${index + 1}`
        const base = {
          id: identity,
          sourceId: source.id,
          providerId: source.providerId,
          ...(item.modelProfileId ? { modelProfileId: item.modelProfileId } : {}),
          currency: item.currency,
          inputMicrosPerToken: item.inputMicrosPerToken,
          outputMicrosPerToken: item.outputMicrosPerToken,
          effectiveAt: item.effectiveAt ?? capturedAt,
          ...(item.expiresAt !== undefined ? { expiresAt: item.expiresAt } : {}),
          capturedAt,
          revision: item.revision ?? revision,
          status: item.status ?? "accepted",
        } satisfies Omit<BillingPriceSnapshot, "digest">
        return { ...base, digest: digest(base) }
      })
      const quotas: BillingQuotaSnapshot[] = parsed.quotas.map((item, index) => {
        const identity = item.id ?? `quota-${revision}-${item.scope}-${index + 1}`
        const base = {
          id: identity,
          sourceId: source.id,
          ...(item.budgetId ? { budgetId: item.budgetId } : {}),
          providerId: source.providerId,
          ...(item.modelProfileId ? { modelProfileId: item.modelProfileId } : {}),
          ...(item.taskId ? { taskId: item.taskId } : {}),
          scope: item.scope,
          ...(item.limitMicros !== undefined ? { limitMicros: item.limitMicros } : {}),
          usedMicros: item.usedMicros,
          currency: item.currency,
          ...(item.resetAt !== undefined ? { resetAt: item.resetAt } : {}),
          capturedAt,
          revision: item.revision ?? revision,
          status: item.status ?? "accepted",
        } satisfies Omit<BillingQuotaSnapshot, "digest">
        return { ...base, digest: digest(base) }
      })
      const reconciliations: BillingReconciliationRecord[] = parsed.reconciliations.map((item) => {
        const base = {
          id: item.id,
          sourceId: source.id,
          providerId: source.providerId,
          ...(item.requestId ? { requestId: item.requestId } : {}),
          ...(item.usageId ? { usageId: item.usageId } : {}),
          periodStart: item.periodStart,
          periodEnd: item.periodEnd,
          ...(item.expectedCostMicros !== undefined ? { expectedCostMicros: item.expectedCostMicros } : {}),
          ...(item.billedCostMicros !== undefined ? { billedCostMicros: item.billedCostMicros } : {}),
          ...(item.deltaMicros !== undefined ? { deltaMicros: item.deltaMicros } : {}),
          currency: item.currency,
          usageCount: item.usageCount,
          status: item.status,
          sourceRevision: item.sourceRevision ?? revision,
          at: item.at ?? capturedAt,
        } satisfies Omit<BillingReconciliationRecord, "digest">
        return { ...base, digest: digest(base) }
      })
      return {
        ...(parsed.idempotencyKey ? {} : {}),
        priceSnapshots: prices,
        quotaSnapshots: quotas,
        reconciliations,
        errors: parsed.errors.map((item) => ({ ...item, at })),
      }
    } catch (caught) {
      if (caught instanceof z.ZodError)
        return { errors: [error("invalid-response", "Billing source response schema is invalid", at, false)] }
      return { errors: [error("source-request-failed", "Billing source request could not be completed", at)] }
    }
  }
}

export interface OomolInsightBillingOptions {
  baseUrl: string
  getSessionToken: () => Promise<string | undefined>
  fetchImpl?: typeof fetch
}

/** Reads the already-configured OOMOL Insight balance and billing statistics. */
export function createOomolInsightBillingSourceAdapter(options: OomolInsightBillingOptions): BillingSourceAdapter {
  const fetchImpl = options.fetchImpl ?? fetch
  return async (source, request) => {
    const at = request.at ?? Date.now()
    const token = await options.getSessionToken()
    if (!token)
      return { errors: [error("source-needs-auth", "Configured OOMOL billing session is unavailable", at, false)] }
    const headers = { Accept: "application/json", Authorization: `Bearer ${token}` }
    const read = async (path: string): Promise<unknown> => {
      const response = await fetchImpl(new URL(path, options.baseUrl), {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(30_000),
      })
      if (response.status === 401) throw new Error("auth")
      if (!response.ok) throw new Error("http")
      return JSON.parse(await response.text())
    }
    try {
      const [balancePayload, billingPayload] = await Promise.all([
        read("/v1/balance/available"),
        read(`/v2/stats/billing?granularity=daily&startTime=${at - 30 * 24 * 60 * 60 * 1_000}&endTime=${at}`),
      ])
      const balance = unwrapData(balancePayload)
      const items = Array.isArray(balance?.items) ? balance.items : []
      const total =
        balance?.total && typeof balance.total === "object" ? (balance.total as Record<string, unknown>) : {}
      const first = items[0] && typeof items[0] === "object" ? (items[0] as Record<string, unknown>) : {}
      const original = numberValue(first.originalCredit ?? total.originalCredit)
      const current = numberValue(first.currentCredit ?? total.currentCredit)
      const quotaSnapshots: BillingQuotaSnapshot[] = []
      if (current !== undefined) {
        const limitMicros = original === undefined ? undefined : Math.max(0, Math.round(original * 1_000_000))
        const usedMicros = limitMicros === undefined ? 0 : Math.max(0, limitMicros - Math.round(current * 1_000_000))
        const base = {
          id: `oomol-balance-${at}`,
          sourceId: source.id,
          providerId: source.providerId,
          scope: "account" as const,
          ...(limitMicros !== undefined ? { limitMicros } : {}),
          usedMicros,
          currency: "USD",
          capturedAt: at,
          revision: source.revision,
          status: "accepted" as const,
        }
        quotaSnapshots.push({ ...base, digest: digest(base) })
      }
      const billing = unwrapData(billingPayload)
      const billingTotal =
        billing?.total && typeof billing.total === "object" ? (billing.total as Record<string, unknown>) : {}
      const billed = numberValue(billingTotal.totalCredit)
      const usageCount = numberValue(billingTotal.eventCount) ?? 0
      const reconciliationBase = {
        id: `oomol-billing-${at}`,
        sourceId: source.id,
        providerId: source.providerId,
        periodStart: at - 30 * 24 * 60 * 60 * 1_000,
        periodEnd: at,
        ...(billed !== undefined ? { billedCostMicros: Math.max(0, Math.round(billed * 1_000_000)) } : {}),
        currency: "USD",
        usageCount,
        status: "pending" as const,
        sourceRevision: source.revision,
        at,
      }
      const errors: BillingSyncError[] = [
        error("price-unavailable", "OOMOL Insight returned account billing totals but no per-model price", at, false),
      ]
      return {
        quotaSnapshots,
        reconciliations: [{ ...reconciliationBase, digest: digest(reconciliationBase) }],
        errors,
      }
    } catch (caught) {
      return {
        errors: [
          error(
            caught instanceof Error && caught.message === "auth" ? "source-needs-auth" : "source-request-failed",
            caught instanceof Error && caught.message === "auth"
              ? "Configured OOMOL billing session is invalid"
              : "Configured OOMOL billing endpoint could not be read",
            at,
            caught instanceof Error && caught.message !== "auth",
          ),
        ],
      }
    }
  }
}

function unwrapData(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && "data" in value && value.data && typeof value.data === "object")
    return value.data as Record<string, unknown>
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
}

function numberValue(value: unknown): number | undefined {
  const number = typeof value === "number" || typeof value === "string" ? Number(value) : Number.NaN
  return Number.isFinite(number) ? number : undefined
}

export interface BillingRefreshSchedulerOptions {
  listSources: () => Promise<readonly BillingSourceProfile[]>
  refresh: (sourceId: string) => Promise<unknown>
  now?: () => number
  tickMs?: number
}

export class BillingRefreshScheduler {
  private timer: ReturnType<typeof setInterval> | undefined
  private readonly inFlight = new Set<string>()
  private readonly options: Required<Pick<BillingRefreshSchedulerOptions, "now" | "tickMs">> &
    BillingRefreshSchedulerOptions
  public constructor(options: BillingRefreshSchedulerOptions) {
    this.options = { ...options, now: options.now ?? Date.now, tickMs: options.tickMs ?? 60_000 }
  }
  public start(): void {
    if (this.timer) return
    void this.tick()
    this.timer = setInterval(() => void this.tick(), this.options.tickMs)
    this.timer.unref?.()
  }
  public async tick(at = this.options.now()): Promise<void> {
    const sources = await this.options.listSources()
    await Promise.all(
      sources
        .filter((source) => source.enabled !== false && (source.status === "available" || source.status === "degraded"))
        .filter(
          (source) =>
            !source.lastSyncedAt || at - source.lastSyncedAt >= (source.refreshIntervalMs ?? 6 * 60 * 60 * 1_000),
        )
        .filter((source) => !this.inFlight.has(source.id))
        .map(async (source) => {
          this.inFlight.add(source.id)
          try {
            await this.options.refresh(source.id)
          } finally {
            this.inFlight.delete(source.id)
          }
        }),
    )
  }
  public dispose(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = undefined
  }
}
