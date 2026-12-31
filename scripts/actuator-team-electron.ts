import type { Specialist, TeamOutput, TeamRun, TeamTask } from "../src/domain/xingchao/actuator-team.ts"

import { app, session } from "electron"
import assert from "node:assert/strict"
import { once } from "node:events"
import { readFile, writeFile } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import { setTimeout as delay } from "node:timers/promises"
import { loadActuatorLegionKnowledge } from "../electron/xingchao/actuator-knowledge.ts"
import { MissionRunQueryService, MissionRunServiceImpl } from "../electron/xingchao/mission-service.ts"
import { MissionRunStore } from "../electron/xingchao/mission-store.ts"
import { ContentPackServiceImpl } from "../electron/xingchao/node.ts"
import { ContentPackRuntimeManager } from "../electron/xingchao/runtime-manager.ts"
import { ActuatorTeamService, teamFiles } from "../electron/xingchao/team-service.ts"
import { actuatorProjects } from "../src/domain/xingchao/actuator-desk.ts"
import { people, projectTeamGoal, reviewerOf, specialists } from "../src/domain/xingchao/actuator-team.ts"
import { draftMission } from "../src/domain/xingchao/routing.ts"
import { indexRuntimeFleet } from "../src/domain/xingchao/runtime-fleet.ts"
import { seatGoal, dvpGoal } from "./seat-handoff-fixture.ts"

const root = process.env["XINGCHAO_TEAM_ROOT"]!
const phase = process.env["XINGCHAO_TEAM_PHASE"]!
const appVersion = process.env["XINGCHAO_TEAM_VERSION"]!
if (!root || !["exercise", "reopen"].includes(phase) || !appVersion)
  throw new Error("Missing isolated team smoke configuration")
const profile = path.join(root, "profile")
app.setPath("userData", profile)

const peerReason = "请明确减速比方向，注明电机转角不能替代输出端实测。"
const finalReason = "请说明两个端点的装夹基准是否一致，补齐基准偏移处理。"
const descriptions: Record<Specialist, string> = {
  input: "常温空载时逐件核对直线输出端行程。20 ± 1 mm 对应 19 至 21 mm，含两端。禁止用多件平均值代替逐件结果。",
  transmission: "评估传动间隙对换向行程的影响。减速比的方向有待明确。",
  modeling: "将名义行程、公差和端点定义列为独立参数。原生模型、重建记录及版本映射须由项目提供，本次未操作 CAD。",
  assembly: "在直线输出端测量两个端点的位置，并记录夹具、载荷和测量方向。",
  drawing: "将样件配置、受控图号、版本与 BOM 数量逐一对应。计划三件不代表已经收件，图纸与实物尚需核验。",
  acceptance:
    "按计划对三件样件分别登记端点位置和有效行程。超差件保留原始记录，整改后复验并由独立人员复核。本例无实测读数。",
}
const approved: Record<Specialist, string> = {
  input: "逐件判据与名义行程及公差一致，保留未实测边界。",
  transmission: "已明确减速比方向和有效行程的测量端，不能以转角代替。",
  modeling: "参数定义和模型复开证据列为独立项目，未宣称已完成重建。",
  assembly: "端点测量步骤与直线输出端定义一致。仅核对所列步骤。",
  drawing: "清单区分计划样件与实际收件，还需项目图纸与数量核验。",
  acceptance: "单件超差、整改、复验和独立复核顺序明确，无实测结论。",
}

interface Prompt extends Pick<TeamTask, "kind" | "owner" | "role" | "version"> {
  taskId: string
  goal: string
  knowledge: { digest: string; excerpts: string[] }
  previous?: { taskId: string; version: number; deliverable: string }
  feedback?: { taskId: string; role: string; reason: string }
  submission?: { taskId: string; version: number; deliverable: string }
  submissions?: {
    owner: Specialist
    taskId: string
    version: number
    review: { taskId: string; role: string; decision: string }
  }[]
}

function respond(job: Prompt, calls: Prompt[]): TeamOutput {
  const { owner, kind, version } = job
  const find = (step: TeamTask["kind"], role: TeamTask["owner"], v: number) =>
    calls.find((t) => t.kind === step && t.owner === role && t.version === v)?.taskId
  if (kind === "chief") {
    assert.equal(owner, "chief")
    assert.equal(job.role, "chief")
    assert.equal(job.submissions?.length, 6)
    for (const who of specialists) {
      const row: NonNullable<Prompt["submissions"]>[number] = job.submissions!.find((item) => item.owner === who)!
      const latest = who === "transmission" || (who === "assembly" && version === 2) ? 2 : 1
      assert.equal(row.version, latest)
      assert.equal(row.taskId, find("work", who, latest))
      assert.equal(row.review.taskId, find("review", who, latest))
      assert.equal(row.review.role, reviewerOf[who])
      assert.equal(row.review.decision, "approve")
    }
    return version === 1
      ? {
          kind,
          decision: "return",
          comment: "传动定义已补正。装配测量步骤缺少统一基准，无法排除夹具漂移。",
          returns: [{ role: "assembly", reason: finalReason }],
        }
      : {
          kind,
          decision: "accept",
          comment:
            "六岗资料复核完成。传动定义与装夹基准均已补正。全部为虚构演练，回复来自本机模拟服务。未执行实体试验、CAD 重建或制造放行。",
          returns: [],
        }
  }
  assert.notEqual(owner, "chief")
  if (owner === "chief") throw new Error("Unexpected owner")
  if (kind === "review") {
    assert.equal(job.role, reviewerOf[owner])
    assert.equal(job.submission?.taskId, find("work", owner, version))
    assert.equal(job.submission?.version, version)
    if (owner === "transmission" && version === 1) return { kind, decision: "return", comment: peerReason }
    return {
      kind,
      decision: "approve",
      comment:
        owner === "assembly" && version === 2
          ? "复核两端同基准要求和零位漂移后的重测安排，已回应终审意见。"
          : approved[owner],
    }
  }
  assert.equal(job.role, owner)
  let deliverable = descriptions[owner]
  if (version === 1) {
    assert.equal(job.previous, undefined)
    assert.equal(job.feedback, undefined)
  } else {
    assert.ok(owner === "transmission" || owner === "assembly")
    assert.equal(version, 2)
    assert.equal(job.previous?.taskId, find("work", owner, 1))
    assert.equal(job.previous?.deliverable, descriptions[owner])
    const peer = owner === "transmission"
    assert.deepEqual(job.feedback, {
      taskId: peer ? find("review", owner, 1) : find("chief", "chief", 1),
      role: peer ? reviewerOf[owner] : "chief",
      reason: peer ? peerReason : finalReason,
    })
    deliverable = peer
      ? "减速比定义为电机输入转速除以输出转速。换向间隙会影响输出端行程，电机转角不能替代直线输出端实测。"
      : "两端使用同一夹具定位基准和同一位移计零位。记录测前测后零位，发现漂移时隔离该组数据，复核装夹并重新测量。"
  }
  return {
    kind,
    deliverable,
    evidence: ["演练资料 DEMO/SEAT-97 A 版 · 输入 I1，计划 P1"],
    unresolved: owner === "transmission" && version === 1 ? ["减速比方向待核对"] : [],
  }
}

async function run() {
  await app.whenReady()
  session.defaultSession.webRequest.onBeforeRequest((_details, callback) => callback({ cancel: true }))
  const depot = new ContentPackServiceImpl({
    runtimeManager: new ContentPackRuntimeManager({ appVersion, userDataDirectory: profile }),
    selectArchivePath: async () => undefined,
    confirmRemoval: async () => false,
    confirmSelection: async () => true,
  })
  if (phase === "exercise") {
    const installed = await depot.installLegion()
    assert.equal(installed.agentCount, 6)
    assert.equal(await depot.setSelection({ id: installed.id, version: installed.version, selected: true }), true)
  }
  const fleet = () => depot.runtimeFleet()
  const roster = indexRuntimeFleet(await fleet())
  const knowledge = () => loadActuatorLegionKnowledge(path.join(root, "knowledge/actuator-design-legion/1.0.0"))
  const digest = (await knowledge()).digest
  const manager = new MissionRunServiceImpl({
    store: new MissionRunStore(profile),
    runtimeFleet: fleet,
    actuatorKnowledge: knowledge,
  })
  if (phase === "exercise") {
    for (const goal of [
      seatGoal,
      dvpGoal.replace("示例座椅滑轨总成 S1", "全部为虚构演练，使用本机模拟服务 · 滑轨 S1"),
    ]) {
      const { runId } = await manager.admit({ mission: draftMission(goal, roster) })
      await manager.start({ runId, sessionId: "demo", generationId: runId })
      await manager.settleChatTurn({
        sessionId: "demo",
        generationId: runId,
        outcome: "completed",
        reason: "message_completed",
      })
    }
    const [project] = actuatorProjects(await manager.list())
    await manager.saveProjectReminder(project!.source.runId, { text: "private-note", pinned: false, revision: 0 })
  }
  const [project] = actuatorProjects(await manager.list())
  assert.ok(project?.planRun?.dvp?.plan)
  const goal = projectTeamGoal(project)
  assert.ok(goal.includes("全部为虚构演练"))
  const calls: Prompt[] = []
  const serving = new Set<string>()
  let peak = 0
  let failure: unknown
  let release!: () => void
  const firstWave = new Promise<void>((resolve) => {
    release = resolve
  })
  const server = createServer(async (req, res) => {
    try {
      assert.equal(phase, "exercise")
      assert.equal(req.method, "POST")
      assert.equal(req.url, "/v1/chat/completions")
      let raw = ""
      req.setEncoding("utf8")
      for await (const chunk of req) raw += chunk
      const body = JSON.parse(raw)
      assert.equal(body.messages.length, 2)
      assert.equal(body.tools, undefined)
      assert.equal(body.model, "demo-local")
      assert.ok(!raw.includes("private-note"))
      const job: Prompt = JSON.parse(body.messages[1].content)
      assert.equal(job.goal, goal)
      assert.equal(job.knowledge.digest, digest)
      assert.ok(job.knowledge.excerpts.length)
      assert.ok(body.messages[0].content.includes(people[job.role]))
      assert.ok(!calls.some((t) => t.taskId === job.taskId))
      assert.ok(!serving.has(job.role))
      const output = respond(job, calls)
      calls.push(job)
      serving.add(job.role)
      peak = Math.max(peak, serving.size)
      assert.ok(peak <= 4)
      // Do not answer the initial requests until all four have actually reached the HTTP boundary.
      if (serving.size === 4) release()
      await firstWave
      await delay(job.role === "input" ? 35 : 12)
      serving.delete(job.role)
      res.writeHead(200, { "Content-Type": "application/json" })
      res.end(
        JSON.stringify({
          choices: [
            {
              finish_reason: "stop",
              message: { role: "assistant", content: JSON.stringify({ taskId: job.taskId, ...output }) },
            },
          ],
        }),
      )
    } catch (error) {
      failure ??= error
      release()
      res.writeHead(500).end()
    }
  })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const address = server.address()
  assert.ok(address && typeof address !== "string")
  const origin = "http://127.0.0.1:" + address.port
  let confirmations = 0
  const team = new ActuatorTeamService({
    store: teamFiles(profile),
    fleet,
    knowledge,
    missions: () => manager.list(),
    withMissions: (read) => manager.withMissionSnapshot(read),
    target: async () => ({
      id: "demo",
      modelName: "demo-local",
      baseUrl: origin + "/v1",
      apiKey: "fixture-placeholder",
    }),
    confirm: async (info) => {
      assert.equal(info.goal, goal)
      assert.equal(info.origin, origin)
      assert.equal(info.remaining, 39)
      confirmations++
      return phase === "exercise"
    },
  })
  const query = new MissionRunQueryService(
    manager,
    {
      save: async () => "cancelled",
      chooseBackup: async () => null,
      saveTestFile: async (text, template, purpose) => {
        assert.equal(phase, "reopen")
        assert.equal(purpose, "team")
        assert.equal(template, false)
        assert.ok(!text.includes("fixture-placeholder"))
        await writeFile(path.join(root, "review.md"), text, { flag: "wx" })
        return "done"
      },
    },
    team,
  )
  try {
    if (phase === "exercise") {
      assert.equal(await query.startTeam({ goal, sourceRunId: project.focus.runId }), "done")
      let run: TeamRun | undefined
      for (let i = 0; i < 500; i++) {
        if (failure) throw failure
        run = (await query.listTeams())[0]
        if (run?.status !== "running") break
        await delay(40)
      }
      if (failure) throw failure
      assert.equal(run?.status, "accepted", String(run?.reason) + " after " + calls.length + " loopback requests")
      assert.ok(run)
      assert.equal(confirmations, 1)
      assert.equal(calls.length, 18)
      assert.equal(peak, 4)
      assert.equal(run.tasks.length, calls.length)
      assert.equal(run.tasks.filter((t) => t.error || !t.endedAt).length, 0)
      assert.equal(run.tasks.filter((t) => t.output?.kind === "review" && t.output.decision === "return").length, 1)
      assert.equal(run.tasks.filter((t) => t.output?.kind === "chief" && t.output.decision === "return").length, 1)
      assert.deepEqual(
        run.tasks.filter((t) => t.kind === "work" && t.version === 2).map((t) => t.owner),
        ["transmission", "assembly"],
      )
      for (const { taskId, role, owner, kind, version } of calls) {
        const stored: TeamTask = run.tasks.find((t) => t.id === taskId)!
        assert.match(stored.inputDigest!, /^[0-9a-f]{64}$/)
        assert.match(stored.resultDigest!, /^[0-9a-f]{64}$/)
        assert.deepEqual([stored.role, stored.owner, stored.kind, stored.version], [role, owner, kind, version])
      }
      await writeFile(path.join(root, "snapshot.json"), JSON.stringify(run), { flag: "wx" })
      await writeFile(
        path.join(root, "result.json"),
        JSON.stringify({ peak, requests: calls.length, peerReturns: 1, chiefReturns: 1, status: run.status }),
        { flag: "wx" },
      )
    } else {
      const [restored] = await query.listTeams()
      assert.ok(restored)
      assert.deepEqual(restored, JSON.parse(await readFile(path.join(root, "snapshot.json"), "utf8")))
      assert.equal(await query.exportTeam(restored.id), "done")
      const text = await readFile(path.join(root, "review.md"), "utf8")
      for (const item of [
        ...restored.tasks.flatMap((t) => [t.id, t.inputDigest!, t.resultDigest!]),
        peerReason,
        finalReason,
      ])
        assert.ok(text.includes(item), item)
      assert.ok(!text.includes(restored.modelBinding))
      assert.equal(confirmations, 0)
      assert.equal(calls.length, 0)
    }
  } finally {
    query.dispose()
    team.dispose()
    depot.dispose()
    server.close()
    server.closeAllConnections()
  }
}

run()
  .then(() => app.exit(0))
  .catch((error: unknown) => {
    console.error(error)
    app.exit(1)
  })
