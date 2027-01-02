export const modelAccessStatuses = ["available", "needs-auth", "unknown", "disabled"] as const
export type ModelAccessStatus = (typeof modelAccessStatuses)[number]
export const modelAccessModes = ["primary", "subagent", "all"] as const
export type ModelAccessMode = (typeof modelAccessModes)[number]
export const policyEffects = ["allow", "ask", "deny"] as const
export type PolicyEffect = (typeof policyEffects)[number]
export const modelRequestStatuses = ["pending", "running", "completed", "failed", "cancelled", "blocked"] as const
export type ModelRequestStatus = (typeof modelRequestStatuses)[number]
export const providerHealthStatuses = ["healthy", "degraded", "down", "rate-limited"] as const
export type ProviderHealthStatus = (typeof providerHealthStatuses)[number]
export type ModelRouteStatus =
  | "selected"
  | "capability-mismatch"
  | "needs-auth"
  | "quota-exhausted"
  | "provider-down"
  | "budget-exceeded"
  | "budget-unknown"

export interface ModelCapability {
  contextWindow?: number
  maxOutputTokens?: number
  toolCalls: boolean
  images: boolean
  reasoning: boolean
  streaming: boolean
  structuredOutput: boolean
}

export interface ProviderProfile {
  id: string
  displayName: string
  protocol: "openai-compatible" | "openai-responses" | "anthropic" | "google" | "local" | "opencode"
  endpointKind: "local" | "remote" | "gateway"
  baseUrl?: string
  credentialRef?: string
  status: ModelAccessStatus
  health?: ProviderHealthStatus
  priority?: number
  fallbackProviderIds?: string[]
  revision: number
  updatedAt: number
}

export interface ModelProfile {
  id: string
  providerId: string
  modelId: string
  displayName: string
  capability: ModelCapability
  status: ModelAccessStatus
  revision: number
  updatedAt: number
}

export interface AgentProfile {
  id: string
  displayName: string
  mode: ModelAccessMode
  modelProfileId: string
  systemRevision: string
  toolIds: string[]
  skillIds: string[]
  mcpIds: string[]
  maxSteps: number
  budgetUnits?: number
  revision: number
  updatedAt: number
}

export interface PolicyRule {
  id: string
  action: string
  resource: string
  effect: PolicyEffect
  agentProfileId?: string
  revision: number
  updatedAt: number
}

export interface ModelRequestRecord {
  id: string
  taskId?: string
  teamRunId?: string
  sessionId?: string
  parentRequestId?: string
  adapterId?: string
  routingGroupId?: string
  routingGroupRevision?: number
  agentProfileId: string
  providerId: string
  modelProfileId: string
  policyRevision: number
  status: ModelRequestStatus
  requestedAt: number
  completedAt?: number
  durationMs?: number
  inputDigest: string
  outputDigest?: string
  toolCount: number
  inputTokens?: number
  outputTokens?: number
  errorCode?: string
  blockedByPolicyId?: string
  routeId?: string
  attempt?: number
}

export interface ModelUsageRecord {
  id: string
  requestId: string
  taskId?: string
  providerId: string
  modelProfileId: string
  at: number
  inputTokens?: number
  outputTokens?: number
  costMicros: number
  currency: string
  status: "estimated" | "settled" | "rejected"
  /** Whether token counts came from a provider event or are only an estimate. */
  usageQuality?: "actual" | "estimated" | "unavailable"
  settlementId?: string
  source?: string
}

export const providerPricingStatuses = ["active", "stale", "unavailable"] as const
export type ProviderPricingStatus = (typeof providerPricingStatuses)[number]

/** A versioned price snapshot. Rates are integer micro-currency units per token. */
export interface ProviderPricing {
  id: string
  providerId: string
  modelProfileId?: string
  currency: string
  inputMicrosPerToken: number
  outputMicrosPerToken: number
  effectiveAt: number
  expiresAt?: number
  source: string
  revision: number
  status: ProviderPricingStatus
  billingSourceId?: string
  snapshotId?: string
  capturedAt?: number
}

export const quotaBudgetScopes = ["provider", "model", "task", "account"] as const
export type QuotaBudgetScope = (typeof quotaBudgetScopes)[number]
export const quotaBudgetStatuses = ["available", "exhausted", "unknown"] as const
export type QuotaBudgetStatus = (typeof quotaBudgetStatuses)[number]

export interface QuotaBudget {
  id: string
  providerId?: string
  modelProfileId?: string
  taskId?: string
  scope: QuotaBudgetScope
  limitMicros?: number
  usedMicros: number
  currency: string
  resetAt?: number
  status: QuotaBudgetStatus
  source: string
  revision: number
  updatedAt: number
  billingSourceId?: string
  snapshotId?: string
  alertStatus?: BudgetAlertStatus
  alertUpdatedAt?: number
}

export const budgetAlertStatuses = ["normal", "warning", "critical", "exhausted", "unknown"] as const
export type BudgetAlertStatus = (typeof budgetAlertStatuses)[number]

export const billingSourceKinds = ["provider-api", "gateway-billing", "manual-import"] as const
export type BillingSourceKind = (typeof billingSourceKinds)[number]
export const billingSourceStatuses = ["available", "degraded", "needs-auth", "disabled", "unknown"] as const
export type BillingSourceStatus = (typeof billingSourceStatuses)[number]

export interface BillingSourceProfile {
  id: string
  providerId: string
  displayName: string
  kind: BillingSourceKind
  status: BillingSourceStatus
  revision: number
  updatedAt: number
  endpoint?: string
  credentialRef?: string
  refreshIntervalMs?: number
  enabled?: boolean
  lastSyncedAt?: number
}

export const billingSnapshotStatuses = ["accepted", "superseded", "invalid"] as const
export type BillingSnapshotStatus = (typeof billingSnapshotStatuses)[number]

export interface BillingPriceSnapshot {
  id: string
  sourceId: string
  providerId: string
  modelProfileId?: string
  currency: string
  inputMicrosPerToken: number
  outputMicrosPerToken: number
  effectiveAt: number
  expiresAt?: number
  capturedAt: number
  revision: number
  status: BillingSnapshotStatus
  digest: string
}

export interface BillingQuotaSnapshot {
  id: string
  sourceId: string
  budgetId?: string
  providerId?: string
  modelProfileId?: string
  taskId?: string
  scope: QuotaBudgetScope
  limitMicros?: number
  usedMicros: number
  currency: string
  resetAt?: number
  capturedAt: number
  revision: number
  status: BillingSnapshotStatus
  digest: string
}

export interface BillingSyncError {
  code: string
  message: string
  at: number
  retryable: boolean
}

export const billingSyncStatuses = ["succeeded", "partial", "failed", "skipped"] as const
export type BillingSyncStatus = (typeof billingSyncStatuses)[number]

export interface BillingSyncResult {
  id: string
  sourceId: string
  providerId: string
  idempotencyKey: string
  startedAt: number
  completedAt: number
  status: BillingSyncStatus
  priceSnapshotIds: string[]
  quotaSnapshotIds: string[]
  reconciliationIds: string[]
  errors: BillingSyncError[]
  sourceRevision: number
  digest: string
}

export const billingReconciliationStatuses = ["matched", "variance", "unavailable", "pending"] as const
export type BillingReconciliationStatus = (typeof billingReconciliationStatuses)[number]

export interface BillingReconciliationRecord {
  id: string
  sourceId: string
  providerId: string
  requestId?: string
  usageId?: string
  periodStart: number
  periodEnd: number
  expectedCostMicros?: number
  billedCostMicros?: number
  deltaMicros?: number
  currency: string
  usageCount: number
  status: BillingReconciliationStatus
  sourceRevision: number
  at: number
  digest: string
}

export interface BillingBudgetAlert {
  id: string
  budgetId: string
  sourceId?: string
  providerId?: string
  modelProfileId?: string
  status: BudgetAlertStatus
  usedMicros?: number
  limitMicros?: number
  remainingMicros?: number
  thresholdMicros?: number
  currency: string
  at: number
  digest: string
}

export interface BillingRefreshInput {
  sourceId: string
  idempotencyKey?: string
  at?: number
  priceSnapshots?: BillingPriceSnapshot[]
  quotaSnapshots?: BillingQuotaSnapshot[]
  reconciliations?: BillingReconciliationRecord[]
  errors?: BillingSyncError[]
}

/** Runtime-only adapter. Credentials stay inside the adapter and are never persisted or sent over IPC. */
export type BillingSourceAdapter = (
  source: BillingSourceProfile,
  request: BillingRefreshInput,
) => Promise<Pick<BillingRefreshInput, "priceSnapshots" | "quotaSnapshots" | "reconciliations" | "errors">>

export const costSettlementStatuses = ["estimated", "settled", "unavailable", "rejected"] as const
export type CostSettlementStatus = (typeof costSettlementStatuses)[number]

export interface CostSettlement {
  id: string
  requestId: string
  usageId: string
  providerId: string
  modelProfileId: string
  inputTokens?: number
  outputTokens?: number
  pricingId?: string
  inputCostMicros?: number
  outputCostMicros?: number
  totalCostMicros?: number
  currency: string
  status: CostSettlementStatus
  source: string
  settledAt?: number
  errorCode?: string
  budgetId?: string
}

export interface QuotaBudgetCheck {
  allowed: boolean
  reason: "within-budget" | "budget-exceeded" | "budget-unknown" | "budget-exhausted"
  remainingMicros?: number
  budgetId?: string
}

export interface SettleUsageInput {
  usageId: string
  pricingId?: string
  source?: string
  at?: number
}

export interface ProviderHealthEvent {
  id: string
  providerId: string
  at: number
  status: ProviderHealthStatus
  reason?: string
}

export interface ModelRouteCandidate {
  modelProfileId: string
  providerId: string
}

export const modelAdapterKinds = ["chat", "opencode", "acp", "external", "local"] as const
export type ModelAdapterKind = (typeof modelAdapterKinds)[number]

export interface ModelAdapterProfile {
  id: string
  displayName: string
  kind: ModelAdapterKind
  protocol: ProviderProfile["protocol"]
  runtimeVersion: string
  routingGroupId?: string
  status: ModelAccessStatus
  revision: number
  updatedAt: number
}

export interface RoutingGroupRequirements {
  contextWindow?: number
  maxOutputTokens?: number
  toolCalls?: boolean
  images?: boolean
  reasoning?: boolean
  streaming?: boolean
  structuredOutput?: boolean
}

/** Versioned, ordered model candidates shared by multiple Agent adapters. */
export interface RoutingGroup {
  id: string
  displayName: string
  candidates: ModelRouteCandidate[]
  requirements?: RoutingGroupRequirements
  timeoutMs?: number
  maxRetries?: number
  fallbackPolicy: "ordered" | "fail-fast"
  revision: number
  updatedAt: number
}

export interface ModelRouteDecision {
  id: string
  taskId?: string
  agentProfileId?: string
  routingGroupId?: string
  routingGroupRevision?: number
  adapterId?: string
  requestedModelProfileId?: string
  selected?: ModelRouteCandidate
  status: "selected" | "unavailable"
  attempts: Array<{ candidate: ModelRouteCandidate; status: ModelRouteStatus; reason?: string }>
  budget?: QuotaBudgetCheck
  at: number
}

export interface ModelRouteEventInput {
  taskId: string
  kind: "team-run" | "control"
  actor: string
  status: string
  blockReason?: string
  recoverAction?: string
  summary: string
}

export interface ModelRouteEventSink {
  append(input: ModelRouteEventInput): Promise<unknown>
}

export interface ModelAccessState {
  version: 1
  providers: ProviderProfile[]
  models: ModelProfile[]
  agents: AgentProfile[]
  policies: PolicyRule[]
  routingGroups: RoutingGroup[]
  adapters: ModelAdapterProfile[]
  requests: ModelRequestRecord[]
  usage: ModelUsageRecord[]
  pricings: ProviderPricing[]
  budgets: QuotaBudget[]
  settlements: CostSettlement[]
  billingSources: BillingSourceProfile[]
  billingPriceSnapshots: BillingPriceSnapshot[]
  billingQuotaSnapshots: BillingQuotaSnapshot[]
  billingSyncs: BillingSyncResult[]
  billingReconciliations: BillingReconciliationRecord[]
  billingBudgetAlerts: BillingBudgetAlert[]
  healthEvents: ProviderHealthEvent[]
  routes: ModelRouteDecision[]
}

export interface ModelAccessDecision {
  effect: PolicyEffect
  policyId?: string
  revision: number
}
