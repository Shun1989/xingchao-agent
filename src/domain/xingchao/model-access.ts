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
  healthEvents: ProviderHealthEvent[]
  routes: ModelRouteDecision[]
}

export interface ModelAccessDecision {
  effect: PolicyEffect
  policyId?: string
  revision: number
}
