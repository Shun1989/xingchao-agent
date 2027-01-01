import type { TeamRun } from "./actuator-team.ts"
import type { TaskRecord, TeamTaskEvidenceRecord } from "./task-center.ts"

export function reconcileTeamRunEvidence(
  teamRun: TeamRun,
  existing: readonly TeamTaskEvidenceRecord[] = [],
): TeamTaskEvidenceRecord[] {
  const records = new Map(existing.map((record) => [record.teamTaskId, structuredClone(record)]))
  for (const task of teamRun.tasks) {
    const output = task.output
    const evidence = output?.kind === "work" ? output.evidence : undefined
    const comment = output && (output.kind === "review" || output.kind === "chief") ? output.comment : undefined
    const status = task.error
      ? "failed"
      : !output
        ? "running"
        : output.kind === "work"
          ? "submitted"
          : output.kind === "review"
            ? output.decision === "approve"
              ? "approved"
              : "returned"
            : output.decision === "accept"
              ? "accepted"
              : "returned"
    records.set(task.id, {
      teamRunId: teamRun.id,
      teamTaskId: task.id,
      kind: task.kind,
      owner: task.owner,
      role: task.role,
      version: task.version,
      ...(task.inputDigest ? { inputDigest: task.inputDigest } : {}),
      ...(task.resultDigest ? { resultDigest: task.resultDigest } : {}),
      startedAt: task.startedAt,
      ...(task.endedAt !== undefined ? { endedAt: task.endedAt } : {}),
      at: task.endedAt ?? task.startedAt,
      status,
      ...(task.output ? { output: structuredClone(task.output) } : {}),
      ...(evidence ? { evidence: [...evidence] } : {}),
      ...(comment ? { comment } : {}),
      ...(task.error ? { error: task.error } : {}),
    })
  }
  return [...records.values()].sort(
    (left, right) => left.startedAt - right.startedAt || left.teamTaskId.localeCompare(right.teamTaskId),
  )
}

export function teamEvidenceForTask(task: TaskRecord): readonly TeamTaskEvidenceRecord[] {
  return task.teamEvidence ?? []
}
