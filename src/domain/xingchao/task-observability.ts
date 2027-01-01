export const taskObservationKinds = [
  "mission",
  "team-run",
  "team-task",
  "dvp",
  "engineering",
  "browser",
  "file",
  "control",
] as const
export type TaskObservationKind = (typeof taskObservationKinds)[number]

export const taskControlStates = ["running", "paused", "awaiting-user", "stopped", "completed", "blocked"] as const
export type TaskControlState = (typeof taskControlStates)[number]

export interface TaskResourceSnapshot {
  id: string
  kind: "dvp" | "engineering" | "browser" | "file"
  label: string
  status?: string
  revision?: string
  digest?: string
  count?: number
}

export interface TaskObservationEvent {
  id: string
  taskId: string
  parentId?: string
  sequence: number
  at: number
  kind: TaskObservationKind
  actor: string
  sourceRevision?: string
  status: string
  blockReason?: string
  recoverAction?: string
  resource?: TaskResourceSnapshot
  summary: string
}

export interface TaskControlRecord {
  taskId: string
  state: TaskControlState
  reason?: string
  recoverAction?: string
  updatedAt: number
}

export interface TaskObservabilityState {
  version: 1
  nextSequence: number
  events: TaskObservationEvent[]
  controls: TaskControlRecord[]
}

export interface AppendTaskObservationInput {
  taskId: string
  parentId?: string
  kind: TaskObservationKind
  actor: string
  sourceRevision?: string
  status: string
  blockReason?: string
  recoverAction?: string
  resource?: TaskResourceSnapshot
  summary: string
}
