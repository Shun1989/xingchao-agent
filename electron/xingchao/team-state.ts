import type { Specialist, TeamRun, TeamTask } from "../../src/domain/xingchao/actuator-team.ts"

import { createHash } from "node:crypto"
import { z } from "zod"
import {
  maxTeamCalls,
  maxTeamParallel,
  maxTeamVersions,
  reviewerOf,
  specialists,
} from "../../src/domain/xingchao/actuator-team.ts"
import { isManagedSeatGoal } from "../../src/domain/xingchao/seat-dvp.ts"
import { engineeringSchema, engineeringGoal } from "./engineering-packet.ts"
import { validateTeamOutput } from "./team-model.ts"

const id = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/)
const digest = z.string().regex(/^[0-9a-f]{64}$/)
const clock = z.number().int().nonnegative().max(8_640_000_000_000_000)
const role = z.enum([...specialists, "chief"])
const failure = z.enum(["interrupted", "cancelled", "model", "invalid", "timeout", "stale", "budget"])
const safeLine = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .regex(/^[^\p{Cc}\p{Cf}\p{Cs}]+$/u)
export const teamRequest = z.strictObject({
  goal: z
    .string()
    .trim()
    .min(1)
    .max(4000)
    .refine((s) => !isManagedSeatGoal(s) && !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(s.replace(/[\n\r\t]/gu, ""))),
  sourceRunId: id.optional(),
})
const taskSchema = z.strictObject({
  inputDigest: digest,
  resultDigest: digest.optional(),
  id,
  role,
  owner: role,
  version: z.number().int().min(1).max(maxTeamVersions),
  kind: z.enum(["work", "review", "chief"]),
  startedAt: clock,
  endedAt: clock.optional(),
  output: z.unknown().optional(),
  error: failure.optional(),
})
const runSchema = teamRequest.extend({
  engineering: engineeringSchema.optional(),
  id,
  sourceLabel: safeLine.optional(),
  sourceDigest: digest.optional(),
  fleetRevision: z.string().min(1).max(4096),
  model: safeLine,
  modelBinding: digest,
  knowledgeDigest: digest,
  createdAt: clock,
  updatedAt: clock,
  status: z.enum(["running", "paused", "accepted", "blocked"]),
  reason: z.union([failure, z.literal("limit")]).optional(),
  tasks: z.array(taskSchema).max(maxTeamCalls),
})
export type Job = Pick<TeamTask, "kind" | "owner" | "role" | "version">
type Step = { jobs: Job[]; terminal?: "accepted" | "limit" }
const work = (owner: Specialist, version: number): Job => ({ kind: "work", owner, role: owner, version })
const review = (owner: Specialist, version: number): Job => ({
  kind: "review",
  owner,
  role: reviewerOf[owner],
  version,
})
const invalid = (): never => {
  throw new Error("invalid")
}
const equal = (a: Job, b: Job) =>
  a.kind === b.kind && a.role === b.role && a.owner === b.owner && a.version === b.version

const fingerprint = (fields: unknown[]) => createHash("sha256").update(JSON.stringify(fields)).digest("hex")

// Independent jobs have no ordering dependency on their peers. Bind only the
// exact drafts and decisions consumed by each claim, including returned work.
export function claimDigest(run: TeamRun, task: TeamTask, prior: TeamTask[]) {
  const completed = prior.filter((t) => t.output)
  const refs =
    task.kind === "chief"
      ? specialists.flatMap((owner) =>
          ["work", "review"].map((kind) => completed.findLast((t) => t.kind === kind && t.owner === owner)),
        )
      : task.kind === "review"
        ? [completed.findLast((t) => t.kind === "work" && t.owner === task.owner && t.version === task.version)]
        : task.version === 1
          ? []
          : [
              completed.findLast((t) => t.kind === "work" && t.owner === task.owner && t.version === task.version - 1),
              completed.findLast(
                (t) =>
                  (t.output?.kind === "review" && t.owner === task.owner && t.output.decision === "return") ||
                  (t.output?.kind === "chief" && t.output.returns.some((item) => item.role === task.owner)),
              ),
            ]
  if (refs.some((t) => !t?.resultDigest)) invalid()
  return fingerprint([
    run.id,
    run.goal,
    run.model,
    run.modelBinding,
    run.knowledgeDigest,
    run.fleetRevision,
    run.sourceRunId,
    run.sourceLabel,
    run.sourceDigest,
    ...(run.engineering ? [run.engineering.digest] : []),
    task.id,
    task.role,
    task.owner,
    task.kind,
    task.version,
    task.startedAt,
    refs.map((r) => [r!.id, r!.resultDigest]),
  ])
}

export function resultDigest(task: TeamTask) {
  return fingerprint([task.inputDigest, task.endedAt, task.output, task.error])
}

/** Reconstruct the frontier from claims and immutable replies. Never trust a saved completion flag. */
export function teamStep(tasks: readonly TeamTask[]): Step {
  const revisions = new Map<Specialist, number>()
  let remaining = specialists.map((owner) => work(owner, 1))
  const claims: TeamTask[] = []
  let returns: Specialist[] = []
  let chiefVersion = 0
  let threshold = 0
  let terminal: Step["terminal"]
  for (const task of tasks) {
    if (terminal || task.startedAt < threshold || !remaining.some((job) => equal(task, job))) invalid()
    // A retry is eligible only once that exact claim was interrupted or failed.
    if (claims.some((t) => equal(t, task) && (t.endedAt === undefined || t.endedAt > task.startedAt))) invalid()
    claims.push(task)
    if (!task.output) continue
    remaining = remaining.filter((job) => !equal(task, job))
    const output = task.output
    if (output.kind !== task.kind) invalid()
    if (output.kind === "work") {
      revisions.set(task.owner as Specialist, task.version)
    } else if (output.kind === "review") {
      const candidate = claims.find(
        (t) => t.kind === "work" && t.owner === task.owner && t.version === task.version && t.output,
      )?.output
      if (candidate?.kind !== "work" || (candidate.unresolved.length && output.decision === "approve")) invalid()
      if (output.decision === "return") returns.push(task.owner as Specialist)
    } else {
      if (output.decision === "accept") {
        terminal = "accepted"
        continue
      }
      returns = output.returns.map((r) => r.role)
    }
    if (remaining.length) continue
    threshold = Math.max(...claims.map((t) => t.endedAt ?? 0))
    if (task.kind === "work") {
      remaining = specialists.flatMap((owner) => {
        const v = revisions.get(owner)!
        const reviewed = claims.some((t) => t.owner === owner && t.version === v && t.output?.kind === "review")
        return reviewed ? [] : [review(owner, v)]
      })
    } else if (returns.length) {
      remaining = specialists
        .filter((owner) => returns.includes(owner))
        .map((owner) => work(owner, revisions.get(owner)! + 1))
      if (remaining.some((j) => j.version > maxTeamVersions) || chiefVersion >= maxTeamVersions) terminal = "limit"
      returns = []
    } else {
      remaining = [{ kind: "chief", owner: "chief", role: "chief", version: ++chiefVersion }]
    }
  }
  const active = tasks.filter((t) => t.endedAt === undefined)
  if (!active.length && tasks.length >= maxTeamCalls && !terminal) terminal = "limit"
  return { terminal, jobs: terminal ? [] : remaining.filter((job) => !active.some((t) => equal(job, t))) }
}

export function parseTeamLedger(raw: unknown): TeamRun[] {
  const data = z.strictObject({ schema: z.literal(1), runs: z.array(runSchema).max(200) }).parse(raw)
  const ids = new Set<string>()
  let running = 0
  for (const row of data.runs) {
    if (ids.has(row.id) || row.createdAt > row.updatedAt) invalid()
    if (!!row.sourceRunId !== !!row.sourceLabel || !!row.sourceRunId !== !!row.sourceDigest) invalid()
    ids.add(row.id)
    const run = row as TeamRun
    if (run.engineering && (run.sourceRunId || run.goal !== engineeringGoal(run.engineering))) invalid()
    let last = row.createdAt
    for (const [index, t] of run.tasks.entries()) {
      if (ids.has(t.id) || t.startedAt < last || t.startedAt > row.updatedAt) invalid()
      last = t.startedAt
      ids.add(t.id)
      const inFlight = run.tasks.slice(0, index).filter((old) => old.endedAt === undefined || old.endedAt > t.startedAt)
      if (inFlight.length >= maxTeamParallel || inFlight.some((job) => job.role === t.role)) invalid()
      if (t.endedAt === undefined) {
        if (t.error || t.output !== undefined || t.resultDigest !== undefined || row.status !== "running") invalid()
      } else {
        if (t.endedAt < t.startedAt || t.endedAt > row.updatedAt || !!t.error === (t.output !== undefined)) invalid()
        if (t.output !== undefined) t.output = validateTeamOutput(t, t.output)
        if (t.resultDigest !== resultDigest(t)) invalid()
      }
      if (t.inputDigest !== claimDigest(run, t, run.tasks.slice(0, index))) invalid()
    }
    const { terminal } = teamStep(run.tasks)
    if (run.tasks.filter((t) => t.endedAt === undefined).length > maxTeamParallel) invalid()
    if (row.status === "running") {
      if (++running > 1 || row.reason || terminal) invalid()
    } else if (row.status === "accepted") {
      if (terminal !== "accepted" || row.reason) invalid()
    } else if (row.status === "blocked") {
      if (terminal !== "limit" || row.reason !== "limit") invalid()
    } else if (!row.reason || row.reason === "limit" || terminal) invalid()
  }
  return data.runs as TeamRun[]
}
