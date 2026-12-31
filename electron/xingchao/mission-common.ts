import type { ProjectReminder } from "../../src/domain/xingchao/actuator-desk.ts"
import type { TeamRequest, TeamResult, TeamRun } from "../../src/domain/xingchao/actuator-team.ts"
import type {
  EngineeringRequest,
  EngineeringReceipt,
  EngineeringResult,
} from "../../src/domain/xingchao/engineering.ts"
import type { DvpReceipt } from "../../src/domain/xingchao/seat-dvp.ts"
import type { EvidenceFileResult, TestEvidenceSummary } from "../../src/domain/xingchao/seat-evidence.ts"
import type { SeatHandoff } from "../../src/domain/xingchao/seat-handoff.ts"
import type { Mission } from "../../src/domain/xingchao/types.ts"

import { serviceName } from "../branding.ts"
import { defineService } from "../ipc/connection.ts"

export type MissionRunStatus = "admitted" | "running" | "blocked" | "completed" | "failed" | "cancelled"

export type MissionRunEventType =
  | "mission-admitted"
  | "mission-started"
  | "mission-completed"
  | "mission-failed"
  | "mission-cancelled"
  | "mission-recovery-blocked"
  | "mission-handoff-blocked"

export type MissionRunReason =
  | "message_completed"
  | "send_failed"
  | "send_rejected"
  | "dispatch_not_direct"
  | "agent_error"
  | "system_interrupted"
  | "user_stopped"
  | "app_restarted"
  | "handoff_blocked"

export interface MissionRunEvent {
  userMessageId?: string
  generationId?: string
  at: number
  reason?: MissionRunReason
  sequence: number
  sessionId?: string
  status: MissionRunStatus
  type: MissionRunEventType
}

export interface MissionRunSummary {
  reminder?: ProjectReminder
  evidence?: TestEvidenceSummary
  dvp?: DvpReceipt
  dvpStale?: string
  handoff?: SeatHandoff
  supersededBy?: string
  userMessageId?: string
  persistencePending?: boolean
  attempt: number
  createdAt: number
  events: MissionRunEvent[]
  fleetRevision: string
  goal: string
  missionId: string
  runId: string
  sessionId?: string
  status: MissionRunStatus
  updatedAt: number
}

export interface AdmitMissionRunRequest {
  mission: Mission
}

export interface StartMissionRunRequest {
  userMessageId?: string
  generationId: string
  runId: string
  sessionId: string
}

export interface FailMissionDispatchRequest {
  reason: "send_failed" | "send_rejected" | "dispatch_not_direct"
  runId: string
}

export interface MissionRunChangedEvent {
  persistencePending?: boolean
  runId: string
  status: MissionRunStatus
}

export type MissionStorageStatus =
  | { state: "ready"; runCount: number; maxRuns: number; bytes: number; maxBytes: number; persistencePending: boolean }
  | { state: "corrupt" | "unavailable" }

export type MissionFileResult = "done" | "cancelled"

export type MissionRunService = typeof MissionRunService
export const MissionRunService = defineService<{
  ServerEvents: {
    engineeringChanged: { id: string }
    teamsChanged: { id: string }
    missionRunChanged: MissionRunChangedEvent
  }
  ClientInvokes: {
    collectEngineering(input: EngineeringRequest): Promise<EngineeringResult>
    listEngineering(): Promise<EngineeringReceipt[]>
    engineeringDamageCount(): Promise<number>
    exportEngineering(id: string): Promise<EngineeringResult>
    startEngineeringTeam(id: string): Promise<TeamResult>
    listTeams(): Promise<TeamRun[]>
    startTeam(input: TeamRequest): Promise<TeamResult>
    resumeTeam(id: string): Promise<TeamResult>
    stopTeam(id: string): Promise<TeamResult>
    exportTeam(id: string): Promise<TeamResult>
    list(): Promise<MissionRunSummary[]>
    retrySettlement(runId: string): Promise<void>
    storageStatus(): Promise<MissionStorageStatus>
    exportHistory(): Promise<MissionFileResult>
    restoreHistory(): Promise<MissionFileResult>
    importTestEvidence(runId: string): Promise<EvidenceFileResult>
    exportTestEvidence(runId: string): Promise<EvidenceFileResult>
    exportTestTemplate(runId: string, sampleId?: string): Promise<EvidenceFileResult>
    exportActuatorImpact(runId: string): Promise<EvidenceFileResult>
    exportActuatorBrief(runId: string): Promise<EvidenceFileResult>
    saveProjectReminder(runId: string, reminder: ProjectReminder): Promise<EvidenceFileResult>
  }
}>(serviceName("mission-run-service"), {
  collectEngineering: true,
  listEngineering: true,
  engineeringDamageCount: true,
  exportEngineering: true,
  startEngineeringTeam: true,
  listTeams: true,
  startTeam: true,
  resumeTeam: true,
  stopTeam: true,
  exportTeam: true,
  list: true,
  retrySettlement: true,
  storageStatus: true,
  exportHistory: true,
  restoreHistory: true,
  importTestEvidence: true,
  exportTestEvidence: true,
  exportTestTemplate: true,
  exportActuatorImpact: true,
  exportActuatorBrief: true,
  saveProjectReminder: true,
})
