export const taskExecutionScopeKinds = ["browser", "desktop", "file"] as const
export type TaskExecutionScopeKind = (typeof taskExecutionScopeKinds)[number]

export const taskExecutionPermissions = ["read", "interact", "write", "external"] as const
export type TaskExecutionPermission = (typeof taskExecutionPermissions)[number]

export const taskExecutionStates = [
  "active",
  "awaiting-user",
  "paused",
  "released",
  "completed",
  "stopped",
] as const
export type TaskExecutionState = (typeof taskExecutionStates)[number]

export const taskApprovalStatuses = ["pending", "approved", "rejected", "expired"] as const
export type TaskApprovalStatus = (typeof taskApprovalStatuses)[number]

export const taskApprovalRisks = ["low", "medium", "high"] as const
export type TaskApprovalRisk = (typeof taskApprovalRisks)[number]

export interface TaskExecutionScope {
  id: string
  kind: TaskExecutionScopeKind
  label: string
  permissions: TaskExecutionPermission[]
  summary: string
}

export interface TaskApprovalRequest {
  id: string
  taskId: string
  spaceId: string
  scopeId: string
  operation: string
  label: string
  risk: TaskApprovalRisk
  status: TaskApprovalStatus
  requestedAt: number
  expiresAt: number
  decidedAt?: number
  decidedBy?: string
  reason?: string
}

export interface TaskExecutionSpace {
  id: string
  taskId: string
  title: string
  state: TaskExecutionState
  scopes: TaskExecutionScope[]
  activeScopeId?: string
  idleTimeoutMs: number
  lastActivityAt: number
  revision: number
  approvals: TaskApprovalRequest[]
  takeoverBy?: string
  takeoverAt?: number
  digest: string
}

export interface TaskExecutionStateStore {
  version: 1
  spaces: TaskExecutionSpace[]
}

export interface CreateTaskExecutionSpaceInput {
  taskId: string
  title: string
  scopes: TaskExecutionScope[]
  idleTimeoutMs?: number
}

export interface RequestTaskApprovalInput {
  scopeId: string
  operation: string
  label: string
  risk: TaskApprovalRisk
  ttlMs?: number
}

export type TaskExecutionObservationKind = "browser" | "file" | "engineering"
