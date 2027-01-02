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
export type ModelRouteStatus = "selected" | "capability-mismatch" | "needs-auth" | "quota-exhausted" | "provider-down"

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
  sessionId?: string
  parentRequestId?: string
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
}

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

export interface ModelRouteDecision {
  id: string
  taskId?: string
  agentProfileId?: string
  requestedModelProfileId?: string
  selected?: ModelRouteCandidate
  status: "selected" | "unavailable"
  attempts: Array<{ candidate: ModelRouteCandidate; status: ModelRouteStatus; reason?: string }>
  at: number
}

export interface ModelAccessState {
  version: 1
  providers: ProviderProfile[]
  models: ModelProfile[]
  agents: AgentProfile[]
  policies: PolicyRule[]
  requests: ModelRequestRecord[]
  usage: ModelUsageRecord[]
  pricings: ProviderPricing[]
  budgets: QuotaBudget[]
  settlements: CostSettlement[]
  healthEvents: ProviderHealthEvent[]
  routes: ModelRouteDecision[]
}

export interface ModelAccessDecision {
  effect: PolicyEffect
  policyId?: string
  revision: number
}
