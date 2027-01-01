import type { DvpPlan } from "../../src/domain/xingchao/seat-dvp.ts"
import type { TeamTaskEvidenceRecord } from "../../src/domain/xingchao/task-center.ts"
import type {
  DvpEvidenceDiff,
  DvpRetestLink,
  DvpTeamEvidenceSnapshot,
} from "../../src/domain/xingchao/team-evidence-dvp.ts"
import type { IConnectionService } from "../ipc/connection.ts"
import type { MissionRunSummary } from "./mission-common.ts"

import { readFile, stat } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import { attachDvpRetest, bindTeamEvidenceToDvp, diffDvpEvidence } from "../../src/domain/xingchao/team-evidence-dvp.ts"
import { atomicWriteText } from "../atomic-file.ts"
import { ConnectionService } from "../ipc/connection.ts"
import { ServiceEvent } from "../service-events.ts"
import { TeamEvidenceDvpService } from "./team-evidence-dvp-common.ts"

export interface TeamEvidenceDvpStore {
  read(): Promise<DvpTeamEvidenceSnapshot[]>
  write(snapshots: DvpTeamEvidenceSnapshot[]): Promise<void>
}

const digest = z.string().length(64)
const output = z.unknown()
const evidenceLink = z.strictObject({
  id: z.string().min(1).max(400),
  planId: z.string().min(1).max(400),
  planVersion: z.string().min(1).max(20),
  dvpItem: z.string().min(1).max(400),
  teamRunId: z.string().min(1).max(160),
  teamTaskId: z.string().min(1).max(160),
  kind: z.enum(["work", "review", "chief"]),
  owner: z.string().min(1).max(160),
  role: z.string().min(1).max(160),
  version: z.number().int().positive(),
  status: z.enum(["running", "submitted", "approved", "returned", "accepted", "failed"]).optional(),
  inputDigest: digest.optional(),
  resultDigest: digest.optional(),
  startedAt: z.number().int().nonnegative(),
  endedAt: z.number().int().nonnegative().optional(),
  output,
  evidence: z.array(z.string().min(1).max(500)).max(16),
  comment: z.string().max(3_000).optional(),
  error: z.enum(["interrupted", "cancelled", "model", "invalid", "timeout", "stale"]).optional(),
})
const retest = z.strictObject({
  id: z.string().min(1).max(400),
  planId: z.string().min(1).max(400),
  planVersion: z.string().min(1).max(20),
  sampleId: z.string().min(1).max(160),
  reportId: z.string().min(1).max(240),
  result: z.enum(["pass", "fail", "pending"]),
  note: z.string().min(1).max(3_000),
  at: z.number().int().nonnegative(),
  sourceDigest: digest.optional(),
})
const snapshot = z.strictObject({
  id: z.string().min(1).max(500),
  planId: z.string().min(1).max(400),
  planVersion: z.string().min(1).max(20),
  dvpItem: z.string().min(1).max(400),
  teamRunId: z.string().min(1).max(160),
  capturedAt: z.number().int().nonnegative(),
  links: z.array(evidenceLink).max(512),
  retests: z.array(retest).max(512),
})
const ledger = z.strictObject({ schema: z.literal(1), snapshots: z.array(snapshot).max(1024) })
const maxBytes = 16 * 1024 * 1024

export function teamEvidenceDvpFiles(profile: string): TeamEvidenceDvpStore {
  const file = path.join(profile, "xingchao-team-evidence-dvp.json")
  return {
    async read() {
      try {
        const info = await stat(file)
        if (!info.isFile() || info.size > maxBytes) throw new Error("storage")
        const parsed = ledger.parse(JSON.parse(await readFile(file, "utf8"))) as unknown as {
          schema: 1
          snapshots: DvpTeamEvidenceSnapshot[]
        }
        return parsed.snapshots
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return []
        throw new Error("storage")
      }
    },
    async write(snapshots) {
      const data = JSON.stringify(ledger.parse({ schema: 1, snapshots })) + "\n"
      if (Buffer.byteLength(data) > maxBytes) throw new Error("storage")
      await atomicWriteText(file, data, { mode: 0o600 })
    },
  }
}

export interface DvpEvidenceRetestInput extends Omit<DvpRetestLink, "id" | "planId" | "planVersion" | "dvpItem"> {}

export class TeamEvidenceDvpManager {
  public readonly changed = new ServiceEvent<DvpTeamEvidenceSnapshot>()
  #snapshots: DvpTeamEvidenceSnapshot[] | null = null
  #initialization: Promise<void> | null = null
  #queue: Promise<unknown> = Promise.resolve()
  readonly #store: TeamEvidenceDvpStore
  public constructor(store: TeamEvidenceDvpStore) {
    this.#store = store
  }
  async #ensure(): Promise<void> {
    if (!this.#initialization) this.#initialization = this.#store.read().then((items) => void (this.#snapshots = items))
    await this.#initialization
  }
  async #mutate<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.#queue.then(operation, operation)
    this.#queue = next.then(
      () => undefined,
      () => undefined,
    )
    return next
  }
  public async list(planId?: string): Promise<DvpTeamEvidenceSnapshot[]> {
    await this.#ensure()
    return structuredClone((this.#snapshots ?? []).filter((item) => !planId || item.planId === planId))
  }
  public async replay(id: string): Promise<DvpTeamEvidenceSnapshot> {
    await this.#ensure()
    const found = this.#snapshots!.find((item) => item.id === id)
    if (!found) throw new Error("DVP evidence snapshot not found")
    return structuredClone(found)
  }
  public async latestForTeamRun(teamRunId: string): Promise<DvpTeamEvidenceSnapshot | undefined> {
    await this.#ensure()
    const found = [...(this.#snapshots ?? [])]
      .filter((item) => item.teamRunId === teamRunId)
      .sort((left, right) => right.capturedAt - left.capturedAt)[0]
    return found ? structuredClone(found) : undefined
  }
  public async bind(
    plan: DvpPlan,
    teamRunId: string,
    records: readonly TeamTaskEvidenceRecord[],
    capturedAt = Date.now(),
  ): Promise<DvpTeamEvidenceSnapshot> {
    return this.#mutate(async () => {
      await this.#ensure()
      const previous = [...this.#snapshots!].reverse().find((item) => item.planId === plan.id)
      const snapshot = bindTeamEvidenceToDvp(plan, teamRunId, records, capturedAt, previous?.retests)
      this.#snapshots!.push(snapshot)
      await this.#store.write(this.#snapshots!)
      this.changed.emit(snapshot)
      return structuredClone(snapshot)
    })
  }
  public async diff(fromId: string | undefined, toId: string): Promise<DvpEvidenceDiff> {
    const after = await this.replay(toId)
    const before = fromId ? await this.replay(fromId) : undefined
    return diffDvpEvidence(before, after)
  }
  public async attachRetest(snapshotId: string, input: DvpEvidenceRetestInput): Promise<DvpTeamEvidenceSnapshot> {
    return this.#mutate(async () => {
      await this.#ensure()
      const index = this.#snapshots!.findIndex((item) => item.id === snapshotId)
      if (index < 0) throw new Error("DVP evidence snapshot not found")
      const updated = attachDvpRetest(this.#snapshots![index]!, input)
      this.#snapshots![index] = updated
      await this.#store.write(this.#snapshots!)
      this.changed.emit(updated)
      return structuredClone(updated)
    })
  }
  public async exportMarkdown(id: string): Promise<string> {
    const data = await this.replay(id)
    const history = (await this.list(data.planId)).sort((left, right) => left.capturedAt - right.capturedAt)
    const index = history.findIndex((item) => item.id === data.id)
    const previous = index > 0 ? history[index - 1] : undefined
    const diff = diffDvpEvidence(previous, data)
    const cell = (value: string) => value.replace(/[|\r\n]/gu, (char) => "&#" + char.charCodeAt(0) + ";")
    const lines = [
      "# DVP&R · TeamRun 证据链评审包",
      "",
      `计划　${cell(data.planId)} · P${cell(data.planVersion)} · ${cell(data.dvpItem)}`,
      `TeamRun　${cell(data.teamRunId)} · 快照　${new Date(data.capturedAt).toISOString()}`,
      "",
      "## TeamTask 逐项记录",
      "",
      "| TeamTask | 岗位 | 类型 | 稿次 | 状态 | inputDigest | resultDigest | 时间 |",
      "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for (const link of data.links) {
      lines.push(
        `| ${cell(link.teamTaskId)} | ${cell(link.owner)} | ${cell(link.kind)} | v${link.version} | ${cell(link.status ?? "未完成")} | ${cell(link.inputDigest ?? "")} | ${cell(link.resultDigest ?? "")} | ${new Date(link.endedAt ?? link.startedAt).toISOString()} |`,
      )
      if (link.output?.kind === "work")
        lines.push(`\n交付　${cell(link.output.deliverable)}\n依据　${link.evidence.map(cell).join("；")}`)
      if (link.output?.kind === "review" || link.output?.kind === "chief")
        lines.push(`\n意见　${cell(link.output.comment)}`)
    }
    lines.push("", "## 复验关联", "", "| 样件 | 报告 | 结果 | 说明 |", "| --- | --- | --- | --- |")
    for (const item of data.retests)
      lines.push(`| ${cell(item.sampleId)} | ${cell(item.reportId)} | ${item.result} | ${cell(item.note)} |`)
    lines.push(
      "",
      "## 版本差异",
      previous ? `对比快照　${cell(previous.id)} → ${cell(data.id)}` : "首次快照，无前版可比较。",
      `新增 ${diff.added.length} · 变更 ${diff.changed.length} · 移除 ${diff.removed.length} · 新增复验 ${diff.retestsAdded.length}`,
    )
    for (const item of diff.changed)
      lines.push(
        `变更　${cell(item.after.teamTaskId)} · v${item.before.version} → v${item.after.version} · ${cell(item.after.status ?? "未完成")}`,
      )
    lines.push("", "该包记录 TeamRun 回写和人工复验关联，不代表签核或制造放行。", "")
    return lines.join("\n")
  }
}

export class TeamEvidenceDvpQuery
  extends ConnectionService<typeof TeamEvidenceDvpService>
  implements IConnectionService<typeof TeamEvidenceDvpService>
{
  readonly #manager: TeamEvidenceDvpManager
  readonly #deps: {
    tasks: { get(id: string): Promise<{ teamRunId?: string; teamEvidence?: TeamTaskEvidenceRecord[] }> }
    missions(): Promise<MissionRunSummary[]>
  }
  public constructor(
    manager: TeamEvidenceDvpManager,
    deps: {
      tasks: { get(id: string): Promise<{ teamRunId?: string; teamEvidence?: TeamTaskEvidenceRecord[] }> }
      missions(): Promise<MissionRunSummary[]>
    },
  ) {
    super(TeamEvidenceDvpService)
    this.#manager = manager
    this.#deps = deps
  }
  public async listPlans() {
    return (await this.#deps.missions())
      .filter((run) => run.dvp?.decision === "planned" && run.dvp.plan)
      .map((run) => ({
        id: run.dvp!.plan!.id,
        planVersion: run.dvp!.plan!.input.计划版本,
        dvpItem: run.dvp!.plan!.input.DV项,
        sourceRunId: run.runId,
      }))
  }
  public list = (planId?: string) => this.#manager.list(planId)
  public replay = (id: string) => this.#manager.replay(id)
  public async bindTask(taskId: string, planId: string) {
    const task = await this.#deps.tasks.get(taskId)
    if (!task.teamRunId || !task.teamEvidence?.length) throw new Error("Task has no TeamRun evidence")
    const run = (await this.#deps.missions()).find((item) => item.dvp?.plan?.id === planId)
    const plan = run?.dvp?.decision === "planned" ? run.dvp.plan : undefined
    if (!plan) throw new Error("DVP plan not found")
    return this.#manager.bind(plan, task.teamRunId, task.teamEvidence)
  }
  public diff = (fromId: string | undefined, toId: string) => this.#manager.diff(fromId, toId)
  public attachRetest = (snapshotId: string, input: DvpEvidenceRetestInput) =>
    this.#manager.attachRetest(snapshotId, input)
  public exportMarkdown = (id: string) => this.#manager.exportMarkdown(id)
}
