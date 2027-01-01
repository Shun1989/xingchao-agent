import type { Specialist, TeamResult, TeamRun } from "./actuator-team.ts"
import type { TeamTaskEvidenceRecord } from "./task-center.ts"

export const teamTaskStages = [
  "unbound",
  "claimed",
  "executing",
  "reviewing",
  "rework",
  "accepted",
  "blocked",
  "paused",
] as const
export type TeamTaskStage = (typeof teamTaskStages)[number]

export interface TeamTaskExpertProgress {
  specialist: Specialist
  workTaskId?: string
  workVersion?: number
  workStatus: "queued" | "running" | "submitted" | "failed"
  reviewTaskId?: string
  reviewDecision?: "approve" | "return"
}

export interface TeamTaskBinding {
  taskId: string
  teamRunId: string
  taskRevision: number
  goal: string
  createdAt: number
  updatedAt: number
}

export interface TeamTaskProjection {
  binding: TeamTaskBinding
  stage: TeamTaskStage
  teamStatus: TeamRun["status"]
  teamReason?: TeamRun["reason"]
  claimedCount: number
  activeCount: number
  completedCount: number
  expertProgress: TeamTaskExpertProgress[]
  reviewCount: number
  returnedCount: number
  chiefDecision?: "accept" | "return"
  chiefComment?: string
  evidence: TeamTaskEvidenceRecord[]
  teamRunUpdatedAt: number
}

export interface TeamTaskLaunchResult {
  result: TeamResult
  projection?: TeamTaskProjection
}
