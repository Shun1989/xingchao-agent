import type {
  DvpEvidenceDiff,
  DvpRetestLink,
  DvpTeamEvidenceSnapshot,
} from "../../src/domain/xingchao/team-evidence-dvp.ts"

import { serviceName } from "../branding.ts"
import { defineService } from "../ipc/connection.ts"

export interface DvpPlanOption {
  id: string
  planVersion: string
  dvpItem: string
  sourceRunId: string
}

export type DvpEvidenceResult = "done" | "stale" | "unavailable"

export const TeamEvidenceDvpService = defineService<{
  ServerEvents: { teamEvidenceDvpChanged: { snapshotId: string; taskId?: string } }
  ClientInvokes: {
    listPlans(): Promise<DvpPlanOption[]>
    list(planId?: string): Promise<DvpTeamEvidenceSnapshot[]>
    replay(id: string): Promise<DvpTeamEvidenceSnapshot>
    bindTask(taskId: string, planId: string): Promise<DvpTeamEvidenceSnapshot>
    diff(fromId: string | undefined, toId: string): Promise<DvpEvidenceDiff>
    attachRetest(
      snapshotId: string,
      input: Omit<DvpRetestLink, "id" | "planId" | "planVersion" | "dvpItem">,
    ): Promise<DvpTeamEvidenceSnapshot>
    exportMarkdown(id: string): Promise<string>
  }
}>(serviceName("team-evidence-dvp-service"), {
  listPlans: true,
  list: true,
  replay: true,
  bindTask: true,
  diff: true,
  attachRetest: true,
  exportMarkdown: true,
})
export type TeamEvidenceDvpService = typeof TeamEvidenceDvpService
