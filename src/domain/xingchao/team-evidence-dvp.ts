import type { DvpPlan } from "./seat-dvp.ts"
import type { TeamTaskEvidenceRecord } from "./task-center.ts"

export interface DvpTeamEvidenceLink {
  id: string
  planId: string
  planVersion: string
  dvpItem: string
  teamRunId: string
  teamTaskId: string
  kind: TeamTaskEvidenceRecord["kind"]
  owner: string
  role: string
  version: number
  status?: TeamTaskEvidenceRecord["status"]
  inputDigest?: string
  resultDigest?: string
  startedAt: number
  endedAt?: number
  output?: TeamTaskEvidenceRecord["output"]
  evidence: string[]
  comment?: string
  error?: TeamTaskEvidenceRecord["error"]
}

export interface DvpRetestLink {
  id: string
  planId: string
  planVersion: string
  sampleId: string
  reportId: string
  result: "pass" | "fail" | "pending"
  note: string
  at: number
  sourceDigest?: string
}

export interface DvpTeamEvidenceSnapshot {
  id: string
  planId: string
  planVersion: string
  dvpItem: string
  teamRunId: string
  capturedAt: number
  links: DvpTeamEvidenceLink[]
  retests: DvpRetestLink[]
}

export interface DvpEvidenceDiff {
  fromId?: string
  toId: string
  added: DvpTeamEvidenceLink[]
  changed: { before: DvpTeamEvidenceLink; after: DvpTeamEvidenceLink }[]
  removed: DvpTeamEvidenceLink[]
  retestsAdded: DvpRetestLink[]
}

function linkId(planId: string, teamRunId: string, teamTaskId: string): string {
  return `${planId}::${teamRunId}::${teamTaskId}`
}

function stableLink(plan: DvpPlan, record: TeamTaskEvidenceRecord): DvpTeamEvidenceLink {
  return {
    id: linkId(plan.id, record.teamRunId, record.teamTaskId),
    planId: plan.id,
    planVersion: plan.input.计划版本,
    dvpItem: plan.input.DV项,
    teamRunId: record.teamRunId,
    teamTaskId: record.teamTaskId,
    kind: record.kind,
    owner: record.owner,
    role: record.role,
    version: record.version,
    ...(record.status ? { status: record.status } : {}),
    ...(record.inputDigest ? { inputDigest: record.inputDigest } : {}),
    ...(record.resultDigest ? { resultDigest: record.resultDigest } : {}),
    startedAt: record.startedAt,
    ...(record.endedAt !== undefined ? { endedAt: record.endedAt } : {}),
    ...(record.output ? { output: structuredClone(record.output) } : {}),
    evidence: [...(record.evidence ?? (record.output?.kind === "work" ? record.output.evidence : []))],
    ...((record.comment ??
    (record.output?.kind === "review" || record.output?.kind === "chief" ? record.output.comment : undefined))
      ? { comment: record.comment ?? (record.output as { comment: string }).comment }
      : {}),
    ...(record.error ? { error: record.error } : {}),
  }
}

export function bindTeamEvidenceToDvp(
  plan: DvpPlan,
  teamRunId: string,
  records: readonly TeamTaskEvidenceRecord[],
  capturedAt: number,
  existingRetests: readonly DvpRetestLink[] = [],
): DvpTeamEvidenceSnapshot {
  const links = records
    .filter((record) => record.teamRunId === teamRunId)
    .map((record) => stableLink(plan, record))
    .sort((left, right) => left.startedAt - right.startedAt || left.teamTaskId.localeCompare(right.teamTaskId))
  return {
    id: `${plan.id}::${teamRunId}::${capturedAt}`,
    planId: plan.id,
    planVersion: plan.input.计划版本,
    dvpItem: plan.input.DV项,
    teamRunId,
    capturedAt,
    links,
    retests: [...structuredClone(existingRetests)],
  }
}

export function diffDvpEvidence(
  before: DvpTeamEvidenceSnapshot | undefined,
  after: DvpTeamEvidenceSnapshot,
): DvpEvidenceDiff {
  const oldById = new Map((before?.links ?? []).map((link) => [link.id, link]))
  const newById = new Map(after.links.map((link) => [link.id, link]))
  const added: DvpTeamEvidenceLink[] = []
  const changed: DvpEvidenceDiff["changed"] = []
  for (const [id, link] of newById) {
    const old = oldById.get(id)
    if (!old) added.push(link)
    else if (JSON.stringify(old) !== JSON.stringify(link)) changed.push({ before: old, after: link })
  }
  const removed = [...oldById].filter(([id]) => !newById.has(id)).map(([, link]) => link)
  const oldRetests = new Set((before?.retests ?? []).map((retest) => retest.id))
  return {
    ...(before ? { fromId: before.id } : {}),
    toId: after.id,
    added,
    changed,
    removed,
    retestsAdded: after.retests.filter((retest) => !oldRetests.has(retest.id)),
  }
}

export function attachDvpRetest(
  snapshot: DvpTeamEvidenceSnapshot,
  input: Omit<DvpRetestLink, "id" | "planId" | "planVersion" | "dvpItem">,
): DvpTeamEvidenceSnapshot {
  const retest: DvpRetestLink = {
    ...input,
    id: `${snapshot.id}::retest::${input.sampleId}::${input.reportId}`,
    planId: snapshot.planId,
    planVersion: snapshot.planVersion,
  }
  return {
    ...structuredClone(snapshot),
    retests: [...snapshot.retests.filter((item) => item.id !== retest.id), retest],
  }
}
