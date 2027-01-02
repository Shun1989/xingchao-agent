import type { TaskAuditEvent, TaskMemoryReference, TaskRecord, TaskStatus } from "@/domain/xingchao/task-center.ts"
import type { DvpEvidenceDiff, DvpTeamEvidenceSnapshot } from "@/domain/xingchao/team-evidence-dvp.ts"

export type TaskLifecycleStatus = TaskStatus
export type MemoryLayer = TaskMemoryReference["layer"]
export type { TaskMemoryReference, TaskRecord }

export type TaskLifecycleEvent = TaskAuditEvent

export type TaskLifecycleRecord = TaskRecord
export type TaskLifecycleFilter = "all" | TaskLifecycleStatus

export interface TaskObservationEvent {
  id: string
  kind: string
  actor?: string
  at: number
  status?: string
  detail?: string
  blockReason?: string
  recoverAction?: string
}

export interface TaskObservationResource {
  id: string
  kind: string
  label: string
  status?: string
  summary?: string
}

export interface TaskExecutionWorkspace {
  id: string
  kind: string
  label: string
  status?: string
  session?: string
  lastActivityAt?: number
}

export interface TaskOperationScope {
  id: string
  action: string
  target?: string
  access?: string
  status?: string
  summary?: string
}

export interface TaskApprovalStep {
  id: string
  label: string
  status: string
  required?: boolean
  reason?: string
  at?: number
}

export interface TaskIdleRelease {
  enabled: boolean
  state?: string
  timeoutSeconds?: number
  lastActivityAt?: number
  releasedAt?: number
  reason?: string
}

export interface TaskMemoryExplanation {
  id: string
  layer: string
  revision?: number
  label: string
  why: string
  impact?: string
  scope?: string
}

export interface TaskRhythmItem {
  id: string
  label: string
  status?: string
  dueAt?: number
  owner?: string
}

export interface TaskProjectRhythm {
  status: string
  nextAt?: number
  summary?: string
  items: TaskRhythmItem[]
}

export interface TaskProactiveReminder {
  id: string
  title: string
  status: string
  kind?: string
  dueAt?: number
  reason?: string
  action?: string
}

export interface TaskRelationshipReview {
  period: string
  summary: string
  completed: string[]
  open: string[]
  changes: string[]
  sourceCount?: number
}

export interface TaskModelAccessProvider {
  id: string
  label: string
  status?: string
  modelCount?: number
  failureReason?: string
  quotaRemaining?: number
  quotaLimit?: number
  costUnits?: number
}

export interface TaskModelAccessModel {
  id: string
  providerId?: string
  label: string
  status?: string
  capabilities: string[]
  contextWindow?: number
  failureReason?: string
}

export interface TaskModelAccessAgent {
  id: string
  label: string
  mode?: string
  modelId?: string
  status?: string
  permissions: string[]
}

export interface TaskModelAccessRequest {
  id: string
  status: string
  policyDecision?: string
  providerId?: string
  modelId?: string
  agentId?: string
  summary?: string
  at?: number
  routeDecision?: string
  fallbackFrom?: string
  errorCode?: string
  costUnits?: number
}

export interface TaskModelAccessRoute {
  id: string
  requestedModelId?: string
  selectedModelId?: string
  status: string
  reason?: string
  fallback?: boolean
  at?: number
  revision?: string | number
  budgetBlockReason?: string
  attempts: Array<{
    providerId?: string
    modelId?: string
    status: string
    reason?: string
  }>
}

export interface TaskModelAccessQuota {
  id: string
  providerId?: string
  status: string
  remaining?: number
  limit?: number
  resetAt?: number
}

export interface TaskModelAccessCost {
  id: string
  providerId?: string
  modelId?: string
  units?: number
  amount?: number
  currency?: string
  period?: string
  inputTokens?: number
  outputTokens?: number
  settlementStatus?: string
  usageQuality?: string
  priceVersion?: string
  source?: string
}

export interface TaskModelAccessPrice {
  id: string
  providerId?: string
  modelId?: string
  version?: string
  inputPerMillion?: number
  outputPerMillion?: number
  currency?: string
  status?: string
  source?: string
}

export interface TaskModelAccessBudget {
  id: string
  providerId?: string
  limit?: number
  used?: number
  remaining?: number
  currency?: string
  period?: string
  status?: string
  resetAt?: number
}

export interface TaskModelAccessSettlement {
  id: string
  requestId?: string
  providerId?: string
  modelId?: string
  amount?: number
  currency?: string
  status: string
  settledAt?: number
  reason?: string
}

export interface TaskModelAccessBillingSync {
  status: string
  source?: string
  at?: number
  recordCount?: number
  providerCount?: number
  message?: string
}

export interface TaskModelAccessBudgetAlert {
  id: string
  providerId?: string
  modelId?: string
  scope?: string
  severity?: string
  status?: string
  reason?: string
  remaining?: number
  limit?: number
  ratio?: number
}

export interface TaskModelAccessReconciliation {
  status: string
  usageCount?: number
  settlementCount?: number
  unsettledCount?: number
  estimatedCount?: number
  rejectedCount?: number
  discrepancy?: number
  currency?: string
  source?: string
  message?: string
}

export interface TaskModelAccessSnapshot {
  providers: TaskModelAccessProvider[]
  models: TaskModelAccessModel[]
  agents: TaskModelAccessAgent[]
  requests: TaskModelAccessRequest[]
  routes: TaskModelAccessRoute[]
  quotas: TaskModelAccessQuota[]
  costs: TaskModelAccessCost[]
  prices: TaskModelAccessPrice[]
  budgets: TaskModelAccessBudget[]
  settlements: TaskModelAccessSettlement[]
  billingSync?: TaskModelAccessBillingSync
  budgetAlerts: TaskModelAccessBudgetAlert[]
  reconciliation?: TaskModelAccessReconciliation
}

export interface TaskObservationSnapshot {
  status?: string
  controlState?: string
  blocker?: string
  recoverAction?: string
  events: TaskObservationEvent[]
  resources: TaskObservationResource[]
  workspace?: TaskExecutionWorkspace
  scopes: TaskOperationScope[]
  approvals: TaskApprovalStep[]
  idleRelease?: TaskIdleRelease
  memoryExplanations: TaskMemoryExplanation[]
  rhythm?: TaskProjectRhythm
  reminders: TaskProactiveReminder[]
  relationshipReview?: TaskRelationshipReview
  modelAccess?: TaskModelAccessSnapshot
}

function observationText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined
}

function observationNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

function observationBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined
}

export function taskObservation(task: TaskLifecycleRecord): TaskObservationSnapshot {
  const raw = task as unknown as Record<string, unknown>
  const source = recordObject(raw.observability ?? raw.observation ?? raw.taskObservation) ?? raw
  const control = recordObject(source.control ?? raw.control)
  const rawEvents = Array.isArray(source.events) ? source.events : []
  const rawResources = Array.isArray(source.resources) ? source.resources : []
  const rawWorkspace = recordObject(source.workspace ?? source.browserWorkspace ?? source.executionWorkspace)
  const rawScopes: unknown[] = Array.isArray(source.scopes)
    ? source.scopes
    : Array.isArray(source.operationScope)
      ? source.operationScope
      : []
  const rawApprovals: unknown[] = Array.isArray(source.approvals)
    ? source.approvals
    : Array.isArray(source.approvalSteps)
      ? source.approvalSteps
      : []
  const events = rawEvents
    .flatMap((value, index) => {
      const item = recordObject(value)
      if (!item) return []
      return [
        {
          id: observationText(item.id) ?? `event-${index + 1}`,
          kind: observationText(item.kind ?? item.type) ?? "event",
          ...(observationText(item.actor) ? { actor: observationText(item.actor) } : {}),
          at: observationNumber(item.at ?? item.timestamp ?? item.startedAt) ?? task.updatedAt,
          ...(observationText(item.status) ? { status: observationText(item.status) } : {}),
          ...(observationText(item.detail ?? item.details ?? item.message)
            ? { detail: observationText(item.detail ?? item.details ?? item.message) }
            : {}),
          ...(observationText(item.blockReason ?? item.reason)
            ? { blockReason: observationText(item.blockReason ?? item.reason) }
            : {}),
          ...(observationText(item.recoverAction ?? item.recovery)
            ? { recoverAction: observationText(item.recoverAction ?? item.recovery) }
            : {}),
        } satisfies TaskObservationEvent,
      ]
    })
    .sort((left, right) => left.at - right.at)
  const resources = rawResources.flatMap((value, index) => {
    const item = recordObject(value)
    if (!item) return []
    return [
      {
        id: observationText(item.id) ?? `resource-${index + 1}`,
        kind: observationText(item.kind ?? item.type) ?? "resource",
        label: observationText(item.label ?? item.name) ?? "未命名资源",
        ...(observationText(item.status) ? { status: observationText(item.status) } : {}),
        ...(observationText(item.summary ?? item.detail)
          ? { summary: observationText(item.summary ?? item.detail) }
          : {}),
      } satisfies TaskObservationResource,
    ]
  })
  const workspace = rawWorkspace
    ? {
        id: observationText(rawWorkspace.id) ?? "workspace",
        kind: observationText(rawWorkspace.kind ?? rawWorkspace.type) ?? "execution",
        label: observationText(rawWorkspace.label ?? rawWorkspace.name) ?? "执行任务空间",
        ...(observationText(rawWorkspace.status) ? { status: observationText(rawWorkspace.status) } : {}),
        ...(observationText(rawWorkspace.session ?? rawWorkspace.sessionId)
          ? { session: observationText(rawWorkspace.session ?? rawWorkspace.sessionId) }
          : {}),
        ...(observationNumber(rawWorkspace.lastActivityAt) !== undefined
          ? { lastActivityAt: observationNumber(rawWorkspace.lastActivityAt) }
          : {}),
      }
    : undefined
  const scopes = rawScopes.flatMap((value, index) => {
    const item = recordObject(value)
    if (!item) return []
    return [
      {
        id: observationText(item.id) ?? `scope-${index + 1}`,
        action: observationText(item.action ?? item.operation) ?? "操作",
        ...(observationText(item.target) ? { target: observationText(item.target) } : {}),
        ...(observationText(item.access ?? item.mode) ? { access: observationText(item.access ?? item.mode) } : {}),
        ...(observationText(item.status) ? { status: observationText(item.status) } : {}),
        ...(observationText(item.summary ?? item.detail)
          ? { summary: observationText(item.summary ?? item.detail) }
          : {}),
      } satisfies TaskOperationScope,
    ]
  })
  const approvals = rawApprovals.flatMap((value, index) => {
    const item = recordObject(value)
    if (!item) return []
    return [
      {
        id: observationText(item.id) ?? `approval-${index + 1}`,
        label: observationText(item.label ?? item.name) ?? "执行步骤",
        status: observationText(item.status) ?? "pending",
        ...(observationBoolean(item.required) !== undefined ? { required: observationBoolean(item.required) } : {}),
        ...(observationText(item.reason) ? { reason: observationText(item.reason) } : {}),
        ...(observationNumber(item.at ?? item.createdAt) !== undefined
          ? { at: observationNumber(item.at ?? item.createdAt) }
          : {}),
      } satisfies TaskApprovalStep,
    ]
  })
  const rawIdle = recordObject(source.idleRelease ?? source.idle ?? source.idlePolicy)
  const continuity = recordObject(source.continuity ?? source.projectContinuity ?? source.relationship)
  const rawMemoryExplanations: unknown[] = Array.isArray(source.memoryExplanations ?? continuity?.memoryExplanations)
    ? ((source.memoryExplanations ?? continuity?.memoryExplanations) as unknown[])
    : []
  const rawReminders: unknown[] = Array.isArray(source.reminders ?? continuity?.reminders)
    ? ((source.reminders ?? continuity?.reminders) as unknown[])
    : []
  const memoryExplanations = rawMemoryExplanations.flatMap((value, index) => {
    const item = recordObject(value)
    if (!item) return []
    const layer = observationText(item.layer) ?? "project"
    const id = observationText(item.id) ?? `memory-${index + 1}`
    const why = observationText(item.why ?? item.reason ?? item.explanation)
    if (!why) return []
    return [
      {
        id,
        layer,
        ...(typeof item.revision === "number" ? { revision: item.revision } : {}),
        label: observationText(item.label ?? item.name) ?? id,
        why,
        ...(observationText(item.impact) ? { impact: observationText(item.impact) } : {}),
        ...(observationText(item.scope) ? { scope: observationText(item.scope) } : {}),
      } satisfies TaskMemoryExplanation,
    ]
  })
  const rhythmRaw = recordObject(source.rhythm ?? continuity?.rhythm ?? source.projectRhythm)
  const rhythm = rhythmRaw
    ? {
        status: observationText(rhythmRaw.status) ?? "on-track",
        ...(observationNumber(rhythmRaw.nextAt) !== undefined ? { nextAt: observationNumber(rhythmRaw.nextAt) } : {}),
        ...(observationText(rhythmRaw.summary) ? { summary: observationText(rhythmRaw.summary) } : {}),
        items: (Array.isArray(rhythmRaw.items) ? rhythmRaw.items : []).flatMap((value, index) => {
          const item = recordObject(value)
          if (!item) return []
          return [
            {
              id: observationText(item.id) ?? `rhythm-${index + 1}`,
              label: observationText(item.label ?? item.title) ?? "项目节点",
              ...(observationText(item.status) ? { status: observationText(item.status) } : {}),
              ...(observationNumber(item.dueAt) !== undefined ? { dueAt: observationNumber(item.dueAt) } : {}),
              ...(observationText(item.owner) ? { owner: observationText(item.owner) } : {}),
            } satisfies TaskRhythmItem,
          ]
        }),
      }
    : undefined
  const reminders = rawReminders.flatMap((value, index) => {
    const item = recordObject(value)
    if (!item) return []
    return [
      {
        id: observationText(item.id) ?? `reminder-${index + 1}`,
        title: observationText(item.title ?? item.label) ?? "待办提醒",
        status: observationText(item.status) ?? "open",
        ...(observationText(item.kind) ? { kind: observationText(item.kind) } : {}),
        ...(observationNumber(item.dueAt) !== undefined ? { dueAt: observationNumber(item.dueAt) } : {}),
        ...(observationText(item.reason) ? { reason: observationText(item.reason) } : {}),
        ...(observationText(item.action) ? { action: observationText(item.action) } : {}),
      } satisfies TaskProactiveReminder,
    ]
  })
  const reviewRaw = recordObject(source.relationshipReview ?? continuity?.relationshipReview ?? source.review)
  const modelRaw = recordObject(source.modelAccess ?? source.modelAccessSnapshot)
  const modelAccess = modelRaw
    ? {
        providers: (Array.isArray(modelRaw.providers) ? modelRaw.providers : []).flatMap((value, index) => {
          const item = recordObject(value)
          if (!item) return []
          return [
            {
              id: observationText(item.id) ?? `provider-${index + 1}`,
              label: observationText(item.label ?? item.name) ?? "模型供应商",
              ...(observationText(item.status) ? { status: observationText(item.status) } : {}),
              ...(typeof item.modelCount === "number" ? { modelCount: item.modelCount } : {}),
              ...(observationText(item.failureReason ?? item.reason)
                ? { failureReason: observationText(item.failureReason ?? item.reason) }
                : {}),
              ...(typeof item.quotaRemaining === "number" ? { quotaRemaining: item.quotaRemaining } : {}),
              ...(typeof item.quotaLimit === "number" ? { quotaLimit: item.quotaLimit } : {}),
              ...(typeof item.costUnits === "number" ? { costUnits: item.costUnits } : {}),
            } satisfies TaskModelAccessProvider,
          ]
        }),
        models: (Array.isArray(modelRaw.models) ? modelRaw.models : []).flatMap((value, index) => {
          const item = recordObject(value)
          if (!item) return []
          return [
            {
              id: observationText(item.id) ?? `model-${index + 1}`,
              ...(observationText(item.providerId) ? { providerId: observationText(item.providerId) } : {}),
              label: observationText(item.label ?? item.name) ?? "模型",
              ...(observationText(item.status) ? { status: observationText(item.status) } : {}),
              capabilities: Array.isArray(item.capabilities)
                ? item.capabilities.filter((value): value is string => typeof value === "string").slice(0, 12)
                : [],
              ...(typeof item.contextWindow === "number" ? { contextWindow: item.contextWindow } : {}),
              ...(observationText(item.failureReason ?? item.reason)
                ? { failureReason: observationText(item.failureReason ?? item.reason) }
                : {}),
            } satisfies TaskModelAccessModel,
          ]
        }),
        agents: (Array.isArray(modelRaw.agents) ? modelRaw.agents : []).flatMap((value, index) => {
          const item = recordObject(value)
          if (!item) return []
          return [
            {
              id: observationText(item.id) ?? `agent-${index + 1}`,
              label: observationText(item.label ?? item.name) ?? "Agent",
              ...(observationText(item.mode) ? { mode: observationText(item.mode) } : {}),
              ...(observationText(item.modelId) ? { modelId: observationText(item.modelId) } : {}),
              ...(observationText(item.status) ? { status: observationText(item.status) } : {}),
              permissions: Array.isArray(item.permissions)
                ? item.permissions.filter((value): value is string => typeof value === "string").slice(0, 12)
                : [],
            } satisfies TaskModelAccessAgent,
          ]
        }),
        requests: (Array.isArray(modelRaw.requests) ? modelRaw.requests : []).flatMap((value, index) => {
          const item = recordObject(value)
          if (!item) return []
          return [
            {
              id: observationText(item.id) ?? `request-${index + 1}`,
              status: observationText(item.status) ?? "unknown",
              ...(observationText(item.policyDecision) ? { policyDecision: observationText(item.policyDecision) } : {}),
              ...(observationText(item.providerId) ? { providerId: observationText(item.providerId) } : {}),
              ...(observationText(item.modelId) ? { modelId: observationText(item.modelId) } : {}),
              ...(observationText(item.agentId) ? { agentId: observationText(item.agentId) } : {}),
              ...(observationText(item.summary) ? { summary: observationText(item.summary) } : {}),
              ...(typeof item.at === "number" ? { at: item.at } : {}),
              ...(observationText(item.routeDecision) ? { routeDecision: observationText(item.routeDecision) } : {}),
              ...(observationText(item.fallbackFrom) ? { fallbackFrom: observationText(item.fallbackFrom) } : {}),
              ...(observationText(item.errorCode) ? { errorCode: observationText(item.errorCode) } : {}),
              ...(typeof item.costUnits === "number" ? { costUnits: item.costUnits } : {}),
            } satisfies TaskModelAccessRequest,
          ]
        }),
        routes: (Array.isArray(modelRaw.routes) ? modelRaw.routes : []).flatMap((value, index) => {
          const item = recordObject(value)
          if (!item) return []
          return [
            {
              id: observationText(item.id) ?? `route-${index + 1}`,
              ...(observationText(item.requestedModelId)
                ? { requestedModelId: observationText(item.requestedModelId) }
                : {}),
              ...(observationText(item.selectedModelId)
                ? { selectedModelId: observationText(item.selectedModelId) }
                : {}),
              status: observationText(item.status) ?? "unknown",
              ...(observationText(item.reason) ? { reason: observationText(item.reason) } : {}),
              ...(typeof item.fallback === "boolean" ? { fallback: item.fallback } : {}),
              ...(typeof item.at === "number" ? { at: item.at } : {}),
              ...(typeof item.revision === "number" || typeof item.revision === "string"
                ? { revision: item.revision }
                : {}),
              ...(observationText(item.budgetBlockReason)
                ? { budgetBlockReason: observationText(item.budgetBlockReason) }
                : {}),
              attempts: Array.isArray(item.attempts)
                ? item.attempts.flatMap((attempt, attemptIndex) => {
                    const entry = recordObject(attempt)
                    if (!entry) return []
                    return [
                      {
                        ...(observationText(entry.providerId) ? { providerId: observationText(entry.providerId) } : {}),
                        ...(observationText(entry.modelId) ? { modelId: observationText(entry.modelId) } : {}),
                        status: observationText(entry.status) ?? `attempt-${attemptIndex + 1}`,
                        ...(observationText(entry.reason) ? { reason: observationText(entry.reason) } : {}),
                      },
                    ]
                  })
                : [],
            } satisfies TaskModelAccessRoute,
          ]
        }),
        quotas: (Array.isArray(modelRaw.quotas) ? modelRaw.quotas : []).flatMap((value, index) => {
          const item = recordObject(value)
          if (!item) return []
          return [
            {
              id: observationText(item.id) ?? `quota-${index + 1}`,
              ...(observationText(item.providerId) ? { providerId: observationText(item.providerId) } : {}),
              status: observationText(item.status) ?? "unknown",
              ...(typeof item.remaining === "number" ? { remaining: item.remaining } : {}),
              ...(typeof item.limit === "number" ? { limit: item.limit } : {}),
              ...(typeof item.resetAt === "number" ? { resetAt: item.resetAt } : {}),
            } satisfies TaskModelAccessQuota,
          ]
        }),
        costs: (Array.isArray(modelRaw.costs) ? modelRaw.costs : []).flatMap((value, index) => {
          const item = recordObject(value)
          if (!item) return []
          return [
            {
              id: observationText(item.id) ?? `cost-${index + 1}`,
              ...(observationText(item.providerId) ? { providerId: observationText(item.providerId) } : {}),
              ...(observationText(item.modelId) ? { modelId: observationText(item.modelId) } : {}),
              ...(typeof item.units === "number" ? { units: item.units } : {}),
              ...(typeof item.amount === "number" ? { amount: item.amount } : {}),
              ...(typeof item.inputTokens === "number" ? { inputTokens: item.inputTokens } : {}),
              ...(typeof item.outputTokens === "number" ? { outputTokens: item.outputTokens } : {}),
              ...(observationText(item.currency) ? { currency: observationText(item.currency) } : {}),
              ...(observationText(item.period) ? { period: observationText(item.period) } : {}),
              ...(observationText(item.settlementStatus)
                ? { settlementStatus: observationText(item.settlementStatus) }
                : {}),
              ...(observationText(item.usageQuality) ? { usageQuality: observationText(item.usageQuality) } : {}),
              ...(observationText(item.priceVersion) ? { priceVersion: observationText(item.priceVersion) } : {}),
              ...(observationText(item.source) ? { source: observationText(item.source) } : {}),
            } satisfies TaskModelAccessCost,
          ]
        }),
        prices: (Array.isArray(modelRaw.prices) ? modelRaw.prices : []).flatMap((value, index) => {
          const item = recordObject(value)
          if (!item) return []
          return [
            {
              id: observationText(item.id) ?? `price-${index + 1}`,
              ...(observationText(item.providerId) ? { providerId: observationText(item.providerId) } : {}),
              ...(observationText(item.modelId) ? { modelId: observationText(item.modelId) } : {}),
              ...(observationText(item.version) ? { version: observationText(item.version) } : {}),
              ...(typeof item.inputPerMillion === "number" ? { inputPerMillion: item.inputPerMillion } : {}),
              ...(typeof item.outputPerMillion === "number" ? { outputPerMillion: item.outputPerMillion } : {}),
              ...(observationText(item.currency) ? { currency: observationText(item.currency) } : {}),
              ...(observationText(item.status) ? { status: observationText(item.status) } : {}),
              ...(observationText(item.source) ? { source: observationText(item.source) } : {}),
            } satisfies TaskModelAccessPrice,
          ]
        }),
        budgets: (Array.isArray(modelRaw.budgets) ? modelRaw.budgets : []).flatMap((value, index) => {
          const item = recordObject(value)
          if (!item) return []
          return [
            {
              id: observationText(item.id) ?? `budget-${index + 1}`,
              ...(observationText(item.providerId) ? { providerId: observationText(item.providerId) } : {}),
              ...(typeof item.limit === "number" ? { limit: item.limit } : {}),
              ...(typeof item.used === "number" ? { used: item.used } : {}),
              ...(typeof item.remaining === "number" ? { remaining: item.remaining } : {}),
              ...(observationText(item.currency) ? { currency: observationText(item.currency) } : {}),
              ...(observationText(item.period) ? { period: observationText(item.period) } : {}),
              ...(observationText(item.status) ? { status: observationText(item.status) } : {}),
              ...(typeof item.resetAt === "number" ? { resetAt: item.resetAt } : {}),
            } satisfies TaskModelAccessBudget,
          ]
        }),
        settlements: (Array.isArray(modelRaw.settlements) ? modelRaw.settlements : []).flatMap((value, index) => {
          const item = recordObject(value)
          if (!item) return []
          return [
            {
              id: observationText(item.id) ?? `settlement-${index + 1}`,
              ...(observationText(item.requestId) ? { requestId: observationText(item.requestId) } : {}),
              ...(observationText(item.providerId) ? { providerId: observationText(item.providerId) } : {}),
              ...(observationText(item.modelId) ? { modelId: observationText(item.modelId) } : {}),
              ...(typeof item.amount === "number" ? { amount: item.amount } : {}),
              ...(observationText(item.currency) ? { currency: observationText(item.currency) } : {}),
              status: observationText(item.status) ?? "unavailable",
              ...(typeof item.settledAt === "number" ? { settledAt: item.settledAt } : {}),
              ...(observationText(item.reason) ? { reason: observationText(item.reason) } : {}),
            } satisfies TaskModelAccessSettlement,
          ]
        }),
        billingSync: (() => {
          const item = recordObject(modelRaw.billingSync ?? modelRaw.billing ?? modelRaw.billingSnapshot)
          if (!item) return undefined
          return {
            status: observationText(item.status) ?? "unavailable",
            ...(observationText(item.source) ? { source: observationText(item.source) } : {}),
            ...(typeof item.at === "number"
              ? { at: item.at }
              : typeof item.syncedAt === "number"
                ? { at: item.syncedAt }
                : {}),
            ...(typeof item.recordCount === "number" ? { recordCount: item.recordCount } : {}),
            ...(typeof item.providerCount === "number" ? { providerCount: item.providerCount } : {}),
            ...(observationText(item.message ?? item.reason)
              ? { message: observationText(item.message ?? item.reason) }
              : {}),
          } satisfies TaskModelAccessBillingSync
        })(),
        budgetAlerts: (Array.isArray(modelRaw.budgetAlerts) ? modelRaw.budgetAlerts : []).flatMap((value, index) => {
          const item = recordObject(value)
          if (!item) return []
          return [
            {
              id: observationText(item.id) ?? `budget-alert-${index + 1}`,
              ...(observationText(item.providerId) ? { providerId: observationText(item.providerId) } : {}),
              ...(observationText(item.modelId) ? { modelId: observationText(item.modelId) } : {}),
              ...(observationText(item.scope) ? { scope: observationText(item.scope) } : {}),
              ...(observationText(item.severity) ? { severity: observationText(item.severity) } : {}),
              ...(observationText(item.status) ? { status: observationText(item.status) } : {}),
              ...(observationText(item.reason) ? { reason: observationText(item.reason) } : {}),
              ...(typeof item.remaining === "number" ? { remaining: item.remaining } : {}),
              ...(typeof item.limit === "number" ? { limit: item.limit } : {}),
              ...(typeof item.ratio === "number" ? { ratio: item.ratio } : {}),
            } satisfies TaskModelAccessBudgetAlert,
          ]
        }),
        reconciliation: (() => {
          const item = recordObject(
            modelRaw.reconciliation ?? modelRaw.billingReconciliation ?? modelRaw.costReconciliation,
          )
          if (!item) return undefined
          return {
            status: observationText(item.status) ?? "unavailable",
            ...(typeof item.usageCount === "number" ? { usageCount: item.usageCount } : {}),
            ...(typeof item.settlementCount === "number" ? { settlementCount: item.settlementCount } : {}),
            ...(typeof item.unsettledCount === "number" ? { unsettledCount: item.unsettledCount } : {}),
            ...(typeof item.estimatedCount === "number" ? { estimatedCount: item.estimatedCount } : {}),
            ...(typeof item.rejectedCount === "number" ? { rejectedCount: item.rejectedCount } : {}),
            ...(typeof item.discrepancy === "number" ? { discrepancy: item.discrepancy } : {}),
            ...(observationText(item.currency) ? { currency: observationText(item.currency) } : {}),
            ...(observationText(item.source) ? { source: observationText(item.source) } : {}),
            ...(observationText(item.message ?? item.reason)
              ? { message: observationText(item.message ?? item.reason) }
              : {}),
          } satisfies TaskModelAccessReconciliation
        })(),
      }
    : undefined
  const relationshipReview = reviewRaw
    ? {
        period: observationText(reviewRaw.period) ?? "当前阶段",
        summary: observationText(reviewRaw.summary) ?? "暂无阶段摘要",
        completed: Array.isArray(reviewRaw.completed)
          ? reviewRaw.completed.filter((item): item is string => typeof item === "string")
          : [],
        open: Array.isArray(reviewRaw.open)
          ? reviewRaw.open.filter((item): item is string => typeof item === "string")
          : [],
        changes: Array.isArray(reviewRaw.changes)
          ? reviewRaw.changes.filter((item): item is string => typeof item === "string")
          : [],
        ...(typeof reviewRaw.sourceCount === "number" ? { sourceCount: reviewRaw.sourceCount } : {}),
      }
    : undefined
  const idleRelease = rawIdle
    ? {
        enabled: observationBoolean(rawIdle.enabled) ?? true,
        ...(observationText(rawIdle.state) ? { state: observationText(rawIdle.state) } : {}),
        ...(typeof rawIdle.timeoutSeconds === "number" && Number.isFinite(rawIdle.timeoutSeconds)
          ? { timeoutSeconds: rawIdle.timeoutSeconds }
          : {}),
        ...(observationNumber(rawIdle.lastActivityAt) !== undefined
          ? { lastActivityAt: observationNumber(rawIdle.lastActivityAt) }
          : {}),
        ...(observationNumber(rawIdle.releasedAt) !== undefined
          ? { releasedAt: observationNumber(rawIdle.releasedAt) }
          : {}),
        ...(observationText(rawIdle.reason) ? { reason: observationText(rawIdle.reason) } : {}),
      }
    : undefined
  return {
    ...(observationText(source.status) ? { status: observationText(source.status) } : {}),
    ...(observationText(control?.state) ? { controlState: observationText(control?.state) } : {}),
    ...(observationText(source.blocker ?? source.blockReason)
      ? { blocker: observationText(source.blocker ?? source.blockReason) }
      : {}),
    ...(observationText(source.recoverAction ?? source.recovery)
      ? { recoverAction: observationText(source.recoverAction ?? source.recovery) }
      : {}),
    events,
    resources,
    ...(workspace ? { workspace } : {}),
    scopes,
    approvals,
    ...(idleRelease ? { idleRelease } : {}),
    memoryExplanations,
    ...(rhythm ? { rhythm } : {}),
    reminders,
    ...(relationshipReview ? { relationshipReview } : {}),
    ...(modelAccess ? { modelAccess } : {}),
  }
}

export interface TaskDvpHistoryView {
  snapshots: DvpTeamEvidenceSnapshot[]
  diffs: DvpEvidenceDiff[]
}

function recordObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

/** Reads optional DVP&R history fields without breaking tasks created before the bridge existed. */
export function taskDvpHistory(task: TaskLifecycleRecord): TaskDvpHistoryView {
  const raw = task as unknown as Record<string, unknown>
  const snapshotsRaw = raw.dvpEvidenceSnapshots ?? raw.dvpSnapshots ?? raw.dvpEvidenceHistory
  const snapshots = Array.isArray(snapshotsRaw)
    ? snapshotsRaw.filter((item): item is DvpTeamEvidenceSnapshot => {
        const value = recordObject(item)
        return Boolean(value?.id && value.planId && value.teamRunId && Array.isArray(value.links))
      })
    : []
  const diffsRaw = raw.dvpEvidenceDiffs ?? raw.dvpDiffs
  const diffs = Array.isArray(diffsRaw)
    ? diffsRaw.filter((item): item is DvpEvidenceDiff => {
        const value = recordObject(item)
        return Boolean(
          value?.toId && Array.isArray(value.added) && Array.isArray(value.changed) && Array.isArray(value.removed),
        )
      })
    : []
  return { snapshots, diffs }
}

export interface TaskEvidenceChainEntry {
  id: string
  kind: string
  owner?: string
  version?: number
  status?: string
  at?: number
  inputDigest?: string
  resultDigest?: string
  output?: string
  comment?: string
  evidence: string[]
}

export const lifecycleStatusLabel: Record<TaskLifecycleStatus | "all", string> = {
  all: "全部",
  draft: "草稿",
  assigned: "已分派",
  executing: "并行执行",
  reviewing: "待复核",
  rework: "整改中",
  accepted: "已验收",
}

export const memoryLayerLabel: Record<MemoryLayer, string> = {
  identity: "身份",
  project: "项目",
  episodic: "事件",
  semantic: "语义",
  procedural: "流程",
}

function objectValue(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined
}

function numberValue(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

function firstString(source: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = stringValue(source[key])
    if (value) return value
  }
  return undefined
}

/** Reads the versioned TeamRun reconciliation ledger while remaining compatible with older task records. */
export function taskEvidenceChain(task: TaskLifecycleRecord): TaskEvidenceChainEntry[] {
  const raw = task as unknown as Record<string, unknown>
  const container = objectValue(raw.reconciliation ?? raw.teamReconciliation ?? raw.evidenceChain ?? raw.teamEvidence)
  const values = Array.isArray(container)
    ? container
    : Array.isArray(container?.items)
      ? container.items
      : Array.isArray(raw.reconciliationItems)
        ? raw.reconciliationItems
        : []
  return values
    .map((value, index) => {
      const item = objectValue(value)
      if (!item) return null
      const output = objectValue(item.output)
      const evidenceSource = Array.isArray(item.evidence)
        ? item.evidence
        : Array.isArray(output?.evidence)
          ? output.evidence
          : []
      const evidence = evidenceSource.filter(
        (entry): entry is string => typeof entry === "string" && entry.trim().length > 0,
      )
      const comment = firstString(item, ["comment", "reason", "reviewComment"]) ?? stringValue(output?.comment)
      const decision = firstString(item, ["status", "decision"]) ?? stringValue(output?.decision)
      const deliverable =
        firstString(item, ["output", "deliverable"]) ?? stringValue(output?.deliverable) ?? stringValue(output?.kind)
      return {
        id: firstString(item, ["id", "teamTaskId", "taskId"]) ?? `evidence-${index + 1}`,
        kind: firstString(item, ["kind", "type", "phase"]) ?? "record",
        ...(firstString(item, ["owner", "role", "specialist"])
          ? { owner: firstString(item, ["owner", "role", "specialist"]) }
          : {}),
        ...(numberValue(item.version) !== undefined ? { version: numberValue(item.version) } : {}),
        ...(decision ? { status: decision } : {}),
        ...(numberValue(item.at ?? item.endedAt ?? item.startedAt) !== undefined
          ? { at: numberValue(item.at ?? item.endedAt ?? item.startedAt) }
          : {}),
        ...(firstString(item, ["inputDigest"]) ? { inputDigest: firstString(item, ["inputDigest"]) } : {}),
        ...(firstString(item, ["resultDigest"]) ? { resultDigest: firstString(item, ["resultDigest"]) } : {}),
        ...(comment ? { comment } : {}),
        ...(deliverable ? { output: deliverable } : {}),
        evidence,
      } satisfies TaskEvidenceChainEntry
    })
    .filter((entry): entry is TaskEvidenceChainEntry => entry !== null)
    .sort((left, right) => (right.at ?? 0) - (left.at ?? 0) || (right.version ?? 0) - (left.version ?? 0))
}

export function lifecycleProgress(task: Pick<TaskLifecycleRecord, "status" | "assignments">): number {
  if (task.status === "accepted") return 100
  const totalWorkers = task.assignments.length
  const completedWorkers = task.assignments.filter(
    (assignment) => assignment.status === "submitted" || assignment.status === "approved",
  ).length
  if (totalWorkers <= 0) return task.status === "draft" ? 0 : 25
  const workerProgress = Math.round((Math.min(completedWorkers, totalWorkers) / totalWorkers) * 75)
  const stageProgress =
    task.status === "draft" ? 0 : task.status === "assigned" ? 10 : task.status === "executing" ? 25 : 75
  return Math.min(99, workerProgress + stageProgress)
}

export function filterLifecycleTasks(
  tasks: readonly TaskLifecycleRecord[],
  filter: TaskLifecycleFilter,
  query: string,
): TaskLifecycleRecord[] {
  const needle = query.trim().toLocaleLowerCase()
  return tasks
    .filter((task) => filter === "all" || task.status === filter)
    .filter((task) => {
      if (!needle) return true
      const memory = task.memory.map((ref) => `${ref.layer} ${ref.id}`).join(" ")
      const workers = task.assignments.map((assignment) => `${assignment.workerId} ${assignment.title}`).join(" ")
      return `${task.title} ${task.goal} ${workers} ${memory}`.toLocaleLowerCase().includes(needle)
    })
    .sort((left, right) => right.updatedAt - left.updatedAt)
}

export function nextLifecycleActions(
  task: TaskLifecycleRecord,
): Array<"dispatch" | "startParallel" | "submitReview" | "returnForRework" | "accept"> {
  switch (task.status) {
    case "draft":
      return ["dispatch"]
    case "assigned":
      return ["startParallel"]
    case "executing":
      return task.assignments.length > 0 &&
        task.assignments.every((assignment) => assignment.status === "submitted" || assignment.status === "approved")
        ? ["submitReview"]
        : []
    case "reviewing":
      return ["returnForRework", "accept"]
    case "rework":
      return ["startParallel"]
    default:
      return []
  }
}
