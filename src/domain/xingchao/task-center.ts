export const taskStatuses = ["draft", "assigned", "executing", "reviewing", "rework", "accepted"] as const
export type TaskStatus = (typeof taskStatuses)[number]
export const assignmentStatuses = ["queued", "running", "submitted", "approved", "returned"] as const
export type AssignmentStatus = (typeof assignmentStatuses)[number]
export const taskActions = [
  "created",
  "assigned",
  "started",
  "submitted",
  "reviewed",
  "returned",
  "accepted",
  "team-bound",
  "team-synced",
] as const
export type TaskAction = (typeof taskActions)[number]

export interface TaskMemoryReference {
  id: string
  layer: "identity" | "project" | "episodic" | "semantic" | "procedural"
  revision: number
}

export interface TaskAssignment {
  id: string
  workerId: string
  title: string
  status: AssignmentStatus
  output?: string
  evidence?: string[]
  startedAt?: number
  submittedAt?: number
  reviewedAt?: number
  reviewComment?: string
}

export interface TaskAuditEvent {
  sequence: number
  at: number
  action: TaskAction
  actor: string
  details?: string
  assignmentId?: string
}

export interface TeamTaskEvidenceRecord {
  teamRunId: string
  teamTaskId: string
  kind: TeamTask["kind"]
  owner: string
  role: string
  version: number
  inputDigest?: string
  resultDigest?: string
  startedAt: number
  endedAt?: number
  at?: number
  status?: "running" | "submitted" | "approved" | "returned" | "accepted" | "failed"
  output?: TeamTask["output"]
  evidence?: string[]
  comment?: string
  error?: TeamTask["error"]
}

export interface TaskRecord {
  id: string
  title: string
  goal: string
  status: TaskStatus
  revision: number
  cycle: number
  memory: TaskMemoryReference[]
  assignments: TaskAssignment[]
  assignmentHistory: TaskAssignment[]
  teamRunId?: string
  teamStage?: "unbound" | "claimed" | "executing" | "reviewing" | "rework" | "accepted" | "blocked" | "paused"
  teamStatus?: "running" | "paused" | "accepted" | "blocked"
  teamChiefComment?: string
  teamEvidence?: TeamTaskEvidenceRecord[]
  acceptanceBlockReason?: string
  reworkReason?: string
  createdAt: number
  updatedAt: number
  events: TaskAuditEvent[]
  reviewer?: string
  acceptanceComment?: string
}

export interface TaskCenterState {
  version: 1
  nextSequence: number
  tasks: TaskRecord[]
}

export interface CreateTaskInput {
  id?: string
  title: string
  goal: string
  memory: TaskMemoryReference[]
  assignments?: TaskAssignmentInput[]
}

export interface TaskAssignmentInput {
  workerId: string
  title: string
}

export interface TaskReviewInput {
  assignmentId: string
  reviewer: string
  decision: "approve" | "return"
  comment: string
}
import type { TeamTask } from "./actuator-team.ts"
