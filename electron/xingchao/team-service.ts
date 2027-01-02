import type { TeamRequest, TeamResult, TeamRun, TeamTask } from "../../src/domain/xingchao/actuator-team.ts"
import type { RuntimeFleetSnapshot } from "../../src/domain/xingchao/runtime-fleet.ts"
import type { ActuatorKnowledgeBundle } from "./actuator-knowledge.ts"
import type { EngineeringService } from "./engineering-service.ts"
import type { MissionRunSummary } from "./mission-common.ts"
import type { ModelAccessManager } from "./model-access.ts"
import type { TeamTarget } from "./team-model.ts"

import { createHash, randomUUID } from "node:crypto"
import { readFile, stat } from "node:fs/promises"
import path from "node:path"
import { actuatorProjects } from "../../src/domain/xingchao/actuator-desk.ts"
import { actuatorRoles } from "../../src/domain/xingchao/actuator-routing.ts"
import { maxTeamCalls, maxTeamParallel, projectTeamGoal, specialists } from "../../src/domain/xingchao/actuator-team.ts"
import { legionCrew } from "../../src/domain/xingchao/seat-handoff.ts"
import { atomicWriteText } from "../atomic-file.ts"
import { ServiceEvent } from "../service-events.ts"
import { engineeringGoal } from "./engineering-packet.ts"
import { teamMarkdown } from "./team-export.ts"
import { requestTeamOutput, validateTeamOutput } from "./team-model.ts"
import { claimDigest, resultDigest, parseTeamLedger, teamRequest, teamStep } from "./team-state.ts"

type Failure = NonNullable<TeamTask["error"]>
export interface TeamPersistence {
  read(): Promise<unknown>
  write(runs: TeamRun[]): Promise<void>
}
const maxBytes = 32 * 1024 * 1024
export function teamFiles(profile: string): TeamPersistence {
  const file = path.join(profile, "actuator-team-runs.json")
  return {
    async read() {
      try {
        const info = await stat(file)
        if (!info.isFile() || info.size > maxBytes) throw new Error("storage")
        return JSON.parse(await readFile(file, "utf8"))
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return { schema: 1, runs: [] }
        throw new Error("storage")
      }
    },
    async write(runs) {
      const data = JSON.stringify({ schema: 1, runs }) + "\n"
      if (Buffer.byteLength(data) > maxBytes) throw new Error("storage")
      await atomicWriteText(file, data, { mode: 0o600 })
    },
  }
}
export interface TeamConfirmation {
  goal: string
  model: string
  origin: string
  remaining: number
  resume: boolean
}
export interface TeamDependencies {
  engineering?: Pick<EngineeringService, "verify">
  store: TeamPersistence
  fleet(): Promise<RuntimeFleetSnapshot>
  knowledge(): Promise<ActuatorKnowledgeBundle>
  missions(): Promise<MissionRunSummary[]>
  withMissions?<T>(read: (items: MissionRunSummary[]) => Promise<T>): Promise<T>
  target(): Promise<(TeamTarget & { id: string }) | undefined>
  confirm(details: TeamConfirmation): Promise<boolean>
  request?: typeof requestTeamOutput
  modelAccess?: Pick<ModelAccessManager, "state" | "route" | "recordRequest">
}
const hash = (data: unknown) => createHash("sha256").update(JSON.stringify(data)).digest("hex")
function projectBinding(runs: MissionRunSummary[], id: string) {
  const project = actuatorProjects(runs).find((p) => p.focus.runId === id)
  if (
    !project ||
    !project.handoff.delivery ||
    project.handoff.decision !== "accepted" ||
    project.focus.status !== "completed" ||
    project.focus.persistencePending ||
    project.source.persistencePending ||
    project.source.status !== "completed" ||
    project.source.supersededBy
  )
    return
  const goal = projectTeamGoal(project)
  return {
    sourceRunId: id,
    sourceLabel: project.planRun?.dvp?.plan?.id ?? project.handoff.delivery.designInputId,
    sourceDigest: hash([project.source.runId, id, goal, project.focus.evidence?.records.map((r) => r.sha256)]),
    goal,
    revision: project.focus.fleetRevision,
    knowledge: project.planRun?.dvp?.plan?.knowledgeBinding,
  }
}
function activeTeam(fleet: RuntimeFleetSnapshot) {
  const origin = fleet.sources.crews[legionCrew]
  const crew = fleet.crews.find((c) => c.id === legionCrew)
  return (
    origin?.kind === "installed" &&
    origin.packId === "actuator-design-legion" &&
    origin.packVersion === "1.0.1" &&
    crew?.memberIds.length === 6 &&
    specialists.every((r) => {
      const id = origin.packId + "--" + actuatorRoles[r]
      const member = fleet.sources.agents[id]
      return (
        crew.memberIds.includes(id) &&
        member?.kind === origin.kind &&
        member.packId === origin.packId &&
        member.packVersion === origin.packVersion &&
        fleet.agents.some(
          (a) =>
            a.id === id &&
            a.crewId === legionCrew &&
            (r === "input" ? a.role === "captain" && crew.captainId === id : a.role === "crew"),
        )
      )
    })
  )
}
function pause(run: TeamRun, reason: Failure) {
  run.updatedAt = Math.max(Date.now(), run.updatedAt)
  for (const task of run.tasks)
    if (task.endedAt === undefined) {
      task.endedAt = run.updatedAt
      task.error = reason
      task.resultDigest = resultDigest(task)
    }
  const exhausted = teamStep(run.tasks).terminal === "limit"
  run.status = exhausted ? "blocked" : "paused"
  run.reason = exhausted ? "limit" : reason
}

type Active = { id: string; controller: AbortController }
type Binding = Awaited<ReturnType<ActuatorTeamService["resolve"]>>

export class ActuatorTeamService {
  readonly changed = new ServiceEvent<{ id: string }>()
  readonly #deps: TeamDependencies
  #runs?: TeamRun[]
  #tail: Promise<void> = Promise.resolve()
  #active?: Active
  #starting = false
  #disposed = false
  constructor(deps: TeamDependencies) {
    this.#deps = deps
  }

  #queue<T>(op: () => Promise<T>): Promise<T> {
    const next = this.#tail.then(op, op)
    this.#tail = next.then(
      () => undefined,
      () => undefined,
    )
    return next
  }

  async #read() {
    if (this.#runs) return this.#runs
    try {
      const runs = parseTeamLedger(await this.#deps.store.read())
      const interrupted = runs.find((r) => r.status === "running")
      if (interrupted) {
        pause(interrupted, "interrupted")
        await this.#deps.store.write(runs)
      }
      this.#runs = runs
      return runs
    } catch {
      throw new Error("storage")
    }
  }

  async #commit(run: TeamRun) {
    const next = [run, ...(this.#runs ?? []).filter((item) => item.id !== run.id)]
    try {
      parseTeamLedger({ schema: 1, runs: [run] })
      if (next.length > 200) throw new Error("storage")
      await this.#deps.store.write(next)
    } catch {
      this.#active?.controller.abort()
      this.#active = undefined
      this.#runs = undefined
      this.changed.emit({ id: run.id })
      throw new Error("storage")
    }
    this.#runs = next
    if (run.status !== "running" && this.#active?.id === run.id) this.#active = undefined
    this.changed.emit({ id: run.id })
  }

  async resolve(input: TeamRequest) {
    const fleet = await this.#deps.fleet()
    if (!activeTeam(fleet)) throw new Error("stale")
    const knowledge = await this.#deps.knowledge()
    const binding = input.sourceRunId ? projectBinding(await this.#deps.missions(), input.sourceRunId) : undefined
    if (
      input.sourceRunId &&
      (!binding ||
        binding.goal !== input.goal ||
        binding.revision !== fleet.revision ||
        (binding.knowledge && !binding.knowledge.endsWith("sha256:" + knowledge.digest)))
    )
      throw new Error("stale")
    const target = await this.#deps.target()
    if (!target?.apiKey || !target.modelName) throw new Error("model")
    const endpoint = new URL(target.baseUrl)
    if (
      endpoint.username ||
      endpoint.password ||
      endpoint.search ||
      endpoint.hash ||
      (endpoint.protocol !== "https:" &&
        !(endpoint.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname)))
    )
      throw new Error("model")
    const metadata = {
      goal: input.goal,
      fleetRevision: fleet.revision,
      knowledgeDigest: knowledge.digest,
      model: target.modelName,
      modelBinding: hash([target.id, target.baseUrl, target.modelName, target.maxOutputTokens]),
      ...(binding
        ? { sourceRunId: binding.sourceRunId, sourceDigest: binding.sourceDigest, sourceLabel: binding.sourceLabel }
        : {}),
    }
    return { metadata, target, origin: endpoint.origin, knowledge }
  }

  async #bound(run: TeamRun): Promise<Binding> {
    const env = await this.resolve({ goal: run.goal, sourceRunId: run.sourceRunId })
    if (
      env.metadata.fleetRevision !== run.fleetRevision ||
      env.metadata.modelBinding !== run.modelBinding ||
      env.metadata.knowledgeDigest !== run.knowledgeDigest ||
      env.metadata.sourceDigest !== run.sourceDigest
    )
      throw new Error("stale")
    return env
  }
  async #engineering(run: TeamRun, depth: "live" | "files" | "metadata") {
    const ref = run.engineering
    if (!ref) return
    const checked = await this.#deps.engineering?.verify(ref.id, depth)
    if (!checked || checked.digest !== ref.digest || engineeringGoal(checked) !== run.goal) throw new Error("stale")
  }
  // Keep the final decision ordered with changes to its source. A network
  // request is never awaited while the Mission write queue is held.
  async #atSource<T>(run: TeamRun, operation: () => Promise<T>): Promise<T> {
    const source = run.sourceRunId
    if (!source) return operation()
    const check = async (items: MissionRunSummary[]) => {
      if (projectBinding(items, source)?.sourceDigest !== run.sourceDigest) throw new Error("stale")
      return operation()
    }
    return this.#deps.withMissions ? this.#deps.withMissions(check) : check(await this.#deps.missions())
  }
  async list() {
    const runs = await this.#queue(async () => structuredClone(await this.#read()))
    if (runs.some((r) => r.sourceRunId)) {
      const missions = await this.#deps.missions().catch(() => [])
      const groups = actuatorProjects(missions)
      const current = new Map(
        groups.map((project) => [project.focus.runId, projectBinding(project.runs, project.focus.runId)]),
      )
      for (const run of runs)
        if (run.sourceRunId && current.get(run.sourceRunId)?.sourceDigest !== run.sourceDigest) run.stale = true
    }
    for (const run of runs)
      if (run.engineering) {
        try {
          await this.#engineering(run, "metadata")
        } catch {
          run.stale = true
        }
      }
    return runs
  }
  async markdown(id: string) {
    const run = (await this.list()).find((r) => r.id === id)
    if (!run || run.status === "running") throw new Error("stale")
    if (run.engineering)
      try {
        await this.#engineering(run, "files")
      } catch {
        run.stale = true
      }
    return teamMarkdown(run, run.stale)
  }
  start(input: TeamRequest) {
    return this.#launch(input)
  }
  startEngineering(id: string) {
    if (typeof id !== "string" || !id) return Promise.resolve("invalid" as const)
    return this.#launch(undefined, undefined, id)
  }
  resume(id: string) {
    if (typeof id !== "string" || !id) return Promise.resolve("invalid" as const)
    return this.#launch(undefined, id)
  }
  async #launch(input?: TeamRequest, id?: string, packetId?: string): Promise<TeamResult> {
    if (this.#starting || this.#active || this.#disposed) return "busy"
    this.#starting = true
    try {
      const runs = await this.#queue(() => this.#read())
      let run: TeamRun
      let binding: Binding
      if (id) {
        const previous = runs.find((r) => r.id === id)
        if (!previous || previous.status !== "paused") return previous?.status === "blocked" ? "limit" : "stale"
        run = structuredClone(previous)
        await this.#engineering(run, "files")
        binding = await this.#bound(run)
      } else {
        const packet = packetId ? await this.#deps.engineering?.verify(packetId, "files") : undefined
        if (packetId && !packet) return "stale"
        const parsed = teamRequest.safeParse(packet ? { goal: engineeringGoal(packet) } : input)
        if (!parsed.success) return "invalid"
        if (runs.length >= 200) return "storage"
        binding = await this.resolve(parsed.data)
        const now = Date.now()
        run = {
          ...binding.metadata,
          ...(packet ? { engineering: packet } : {}),
          id: randomUUID(),
          createdAt: now,
          updatedAt: now,
          status: "running",
          tasks: [],
        }
      }
      if (
        !(await this.#deps.confirm({
          model: run.model,
          origin: binding.origin,
          goal: run.goal,
          resume: !!id,
          remaining: maxTeamCalls - run.tasks.length,
        }))
      )
        return "cancelled"
      await this.#engineering(run, "live")
      const fresh = await this.#bound(run)
      if (this.#disposed || binding.target.apiKey !== fresh.target.apiKey) return "stale"
      run.status = "running"
      delete run.reason
      run.updatedAt = Math.max(run.updatedAt, Date.now())
      const active = { id: run.id, controller: new AbortController() }
      await this.#queue(async () => {
        if (this.#disposed) throw new Error("stale")
        this.#active = active
        await this.#commit(run)
      })
      if (active.controller.signal.aborted || this.#disposed) return "cancelled"
      void this.#execute(active, fresh).catch((error: unknown) =>
        this.#halt(active, error instanceof Error && error.message === "stale" ? "stale" : "interrupted"),
      )
      return "done"
    } catch (error) {
      const message = error instanceof Error ? error.message : ""
      return message === "stale" || message === "storage" || message === "model" ? message : "unavailable"
    } finally {
      this.#starting = false
    }
  }

  async #execute(active: Active, approved: Binding) {
    let firstBatch = true
    const inFlight = new Set<Promise<void>>()
    while (this.#active === active && !active.controller.signal.aborted) {
      const current = this.#runs!.find((r) => r.id === active.id)!
      const env = await this.#bound(current).catch(() => null)
      if (!env || env.target.apiKey !== approved.target.apiKey) {
        await this.#halt(active, "stale")
        return
      }
      const batch = await this.#queue(async () => {
        if (this.#active !== active || active.controller.signal.aborted) return
        // A peer may have finished while we were rechecking the active model.
        // Always claim against the last committed revision inside the queue.
        const run = structuredClone(this.#runs!.find((r) => r.id === active.id)!)
        const jobs = teamStep(run.tasks).jobs.slice(
          0,
          Math.min(maxTeamParallel - inFlight.size, maxTeamCalls - run.tasks.length),
        )
        if (!jobs.length) return { run, tasks: [] }
        run.updatedAt = Math.max(Date.now(), run.updatedAt)
        const tasks = jobs.map((job) => {
          const task = { ...job, id: randomUUID(), startedAt: run.updatedAt }
          return { ...task, inputDigest: claimDigest(run, task, run.tasks) }
        })
        run.tasks.push(...tasks)
        await this.#commit(run)
        return { run, tasks }
      })
      if (!batch) return
      if (batch.tasks.length) {
        await this.#engineering(batch.run, firstBatch || batch.tasks[0]?.kind === "chief" ? "live" : "metadata")
        firstBatch = false
      }
      if (batch.tasks.length)
        await this.#atSource(batch.run, async () => {
          for (const task of batch.tasks) {
            const call = this.#dispatch(active, batch.run, task, env)
            inFlight.add(call)
            void call.then(
              () => inFlight.delete(call),
              () => inFlight.delete(call),
            )
          }
        })
      if (inFlight.size) await Promise.race(inFlight)
    }
  }

  async #dispatch(active: Active, snapshot: TeamRun, task: TeamTask, env: Binding) {
    const signal = active.controller.signal
    if (this.#disposed || signal.aborted || this.#active !== active) return
    const requestId = `team-${snapshot.id}-${task.id}`
    const requestedAt = Date.now()
    let modelProfileId: string | undefined
    let providerId: string | undefined
    try {
      if (this.#deps.modelAccess) {
        const state = await this.#deps.modelAccess.state()
        const model = state.models.find(
          (item) =>
            item.modelId === env.target.modelName || item.id === env.target.id || item.id === `custom/${env.target.id}`,
        )
        if (model) {
          modelProfileId = model.id
          providerId = model.providerId
          const price = state.pricings
            .filter(
              (item) =>
                item.providerId === model.providerId &&
                (!item.modelProfileId || item.modelProfileId === model.id) &&
                item.status === "active",
            )
            .sort((left, right) => right.effectiveAt - left.effectiveAt)[0]
          const estimatedCostMicros = price
            ? (env.target.maxOutputTokens ?? 4_096) * price.outputMicrosPerToken
            : undefined
          const route = await this.#deps.modelAccess.route({
            taskId: snapshot.id,
            agentProfileId: `team:${task.role}`,
            adapterId: "teamrun",
            requestedModelProfileId: model.id,
            candidates: [{ providerId: model.providerId, modelProfileId: model.id }],
            ...(estimatedCostMicros !== undefined ? { estimatedCostMicros, currency: price?.currency } : {}),
          })
          if (!route.selected) {
            const blocked = route.attempts.find((attempt) => attempt.status !== "selected")
            throw new Error(
              blocked?.reason === "budget-exceeded" || blocked?.reason === "budget-unknown"
                ? "budget"
                : "model_route_unavailable",
            )
          }
        }
        if (modelProfileId && providerId)
          await this.#deps.modelAccess.recordRequest({
            id: requestId,
            taskId: snapshot.id,
            teamRunId: snapshot.id,
            sessionId: snapshot.id,
            agentProfileId: `team:${task.role}`,
            adapterId: "teamrun",
            providerId,
            modelProfileId,
            policyRevision: 0,
            status: "running",
            requestedAt,
            inputDigest: task.inputDigest ?? createHash("sha256").update(task.id).digest("hex"),
            toolCount: 0,
          })
      }
      const request = this.#deps.request ?? requestTeamOutput
      const output = validateTeamOutput(
        task,
        await request(env.target, structuredClone(snapshot), { ...task }, env.knowledge, signal),
      )
      if (signal.aborted || this.#active !== active) return
      if (this.#deps.modelAccess && modelProfileId && providerId)
        await this.#deps.modelAccess.recordRequest({
          id: requestId,
          taskId: snapshot.id,
          teamRunId: snapshot.id,
          sessionId: snapshot.id,
          agentProfileId: `team:${task.role}`,
          adapterId: "teamrun",
          providerId,
          modelProfileId,
          policyRevision: 0,
          status: "completed",
          requestedAt,
          completedAt: Date.now(),
          inputDigest: task.inputDigest ?? createHash("sha256").update(task.id).digest("hex"),
          toolCount: 0,
        })
      if (task.kind === "chief") {
        const latest = await this.#bound(snapshot).catch(() => null)
        if (!latest || latest.target.apiKey !== env.target.apiKey) throw new Error("stale")
      }
      await this.#queue(async () => {
        if (this.#active !== active || signal.aborted) return
        const run = structuredClone(this.#runs!.find((r) => r.id === active.id)!)
        const claimed = run.tasks.find((t) => t.id === task.id)!
        if (claimed.endedAt !== undefined) return
        const work = run.tasks.find(
          (t) => t.kind === "work" && t.owner === task.owner && t.version === task.version && t.output,
        )?.output
        if (
          output.kind === "review" &&
          output.decision === "approve" &&
          work?.kind === "work" &&
          work.unresolved.length
        ) {
          output.decision = "return"
          output.comment = Array.from("主机拦截：本版仍有未决项。原复核意见：" + output.comment)
            .slice(0, 600)
            .join("")
            .trimEnd()
        }
        run.updatedAt = Math.max(Date.now(), run.updatedAt)
        claimed.endedAt = run.updatedAt
        claimed.output = output
        claimed.resultDigest = resultDigest(claimed)
        const { terminal } = teamStep(run.tasks)
        if (terminal === "accepted") run.status = "accepted"
        else if (terminal === "limit") {
          run.status = "blocked"
          run.reason = "limit"
        }
        if (task.kind === "chief")
          await this.#atSource(run, async () => {
            await this.#engineering(run, "live")
            if (!signal.aborted && this.#active === active) await this.#commit(run)
          })
        else await this.#commit(run)
      })
    } catch (error) {
      const reason = error instanceof Error ? error.message : ""
      if (this.#deps.modelAccess && modelProfileId && providerId)
        await this.#deps.modelAccess
          .recordRequest({
            id: requestId,
            taskId: snapshot.id,
            teamRunId: snapshot.id,
            sessionId: snapshot.id,
            agentProfileId: `team:${task.role}`,
            providerId,
            modelProfileId,
            policyRevision: 0,
            status: "failed",
            requestedAt,
            completedAt: Date.now(),
            inputDigest: task.inputDigest ?? createHash("sha256").update(task.id).digest("hex"),
            toolCount: 0,
            errorCode: reason === "budget" ? "budget_exceeded" : reason || "team_model_failed",
          })
          .catch(() => undefined)
      await this.#halt(
        active,
        reason === "budget"
          ? "budget"
          : reason === "timeout" || reason === "invalid" || reason === "stale"
            ? reason
            : "model",
        task.id,
      )
    }
  }
  async #halt(active: Active, reason: Failure, failedId?: string): Promise<TeamResult> {
    if (active !== this.#active) return "stale"
    active.controller.abort()
    try {
      return await this.#queue(async () => {
        if (this.#active !== active) return "stale"
        const run = structuredClone(this.#runs!.find((r) => r.id === active.id)!)
        const interrupted = run.tasks.filter((t) => t.endedAt === undefined)
        pause(run, reason)
        if (failedId)
          for (const task of interrupted)
            if (task.id !== failedId) {
              task.error = "interrupted"
              task.resultDigest = resultDigest(task)
            }
        await this.#commit(run)
        return "done"
      })
    } catch {
      return "storage"
    }
  }
  async stop(id: string): Promise<TeamResult> {
    return this.#active && this.#active.id === id ? this.#halt(this.#active, "cancelled") : "stale"
  }
  interrupt() {
    if (this.#active) void this.#halt(this.#active, "interrupted")
  }
  dispose() {
    this.#disposed = true
    this.interrupt()
  }
}
