import JSZip from "jszip"
// Integration exercise for an already opened and saved SOLIDWORKS assembly.
// Only the two local fixture names below are eligible. No CAD commands come from the HTTP fixture.
import assert from "node:assert/strict"
import { once } from "node:events"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { loadActuatorLegionKnowledge } from "../electron/xingchao/actuator-knowledge.ts"
import { EngineeringService } from "../electron/xingchao/engineering-service.ts"
import { MissionRunQueryService, MissionRunServiceImpl } from "../electron/xingchao/mission-service.ts"
import { emptyMissionRunState } from "../electron/xingchao/mission-store.ts"
import { inspectSolidWorks } from "../electron/xingchao/solidworks-bridge.ts"
import { ActuatorTeamService, teamFiles } from "../electron/xingchao/team-service.ts"
import { sizeActuator, sizingExample } from "../src/domain/xingchao/actuator-sizing.ts"
import { originalFleetPack, validateContentPack } from "../src/domain/xingchao/content-pack.ts"
import { buildRuntimeContentCatalog } from "../src/domain/xingchao/runtime-catalog.ts"
import { projectRuntimeFleetCatalog } from "../src/domain/xingchao/runtime-fleet.ts"

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const [mode, ...args] = process.argv.slice(2)
assert.ok(
  (mode === "clear" || mode === "clash") && !args.length,
  "Use clear or clash for the independent local fixture.",
)
const folder = path.join(repo, "release", "beta11-native")
const file = path.join(folder, mode === "clear" ? "XC11_Clear.SLDASM" : "XC11_Clash.SLDASM")
const profile = await mkdtemp(path.join(tmpdir(), "xc-native-"))
let requests = 0,
  active = 0,
  peak = 0,
  expectedDigest = ""
let goal = ""
const server = createServer(async (req, res) => {
  try {
    let raw = ""
    req.setEncoding("utf8")
    for await (const piece of req) raw += piece
    const api = JSON.parse(raw)
    const command = JSON.parse(api.messages[1].content)
    assert.equal(req.url, "/v1/chat/completions")
    assert.equal(api.tools, undefined)
    assert.equal(command.goal, goal)
    assert.equal(command.packetDigest, expectedDigest)
    assert.ok(!/XC11_|[A-Z]:\\|\.SLDASM|\.SLDPRT|(?:localhost|127\.0\.0\.1)/iu.test(raw))
    requests++
    active++
    peak = Math.max(peak, active)
    const { kind, taskId, packetDigest, owner } = command
    const model = {
      input: "核查目标为 300 N、10 mm/s，仅评审本次虚构资料。",
      transmission: "按给定匀速工作点和效率复算约 351.86 N、10 mm/s，未评估瞬态。",
      modeling: "已核对装配与配置摘要，未接收原生几何。",
      assembly: "当前配置的静态检查未报告实体重叠，仍需独立验证行程及间隙。",
      drawing: "BOM 合并后 3 行共 4 件，待核对正式图号与受控版次。",
      acceptance: "四个文件由主进程核对，资料验收不能替代试验批准。",
    }
    const response =
      kind === "work"
        ? { deliverable: model[owner as keyof typeof model], evidence: ["本机工程包 " + packetDigest], unresolved: [] }
        : kind === "review"
          ? { decision: "approve", comment: "演练复核，已收到对应稿件与工程摘要。" }
          : {
              decision: "accept",
              comment: "本机模拟服务的演练结论。已核对六份审核记录与同一份工程摘要，未验证实物或授予制造放行。",
              returns: [],
            }
    if (kind === "chief") assert.equal(command.submissions.length, 6)
    if (kind === "review") assert.equal(command.submission.version, 1)
    await new Promise((resolve) => setTimeout(resolve, 45))
    active--
    res.setHeader("content-type", "application/json")
    res.end(
      JSON.stringify({
        choices: [
          {
            finish_reason: "stop",
            message: { role: "assistant", content: JSON.stringify({ taskId, kind, packetDigest, ...response }) },
          },
        ],
      }),
    )
  } catch {
    res.writeHead(400)
    res.end()
  }
})
try {
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const address = server.address()
  assert.ok(address && typeof address !== "string")
  const pack = validateContentPack(
    JSON.parse(await readFile(path.join(repo, "content-packs/actuator-design-legion/manifest.json"), "utf8")),
  )
  const fleet = projectRuntimeFleetCatalog(buildRuntimeContentCatalog(originalFleetPack, [pack]))
  const knowledge = await loadActuatorLegionKnowledge(path.join(repo, "docs/actuator-design-legion"))
  const manager = new MissionRunServiceImpl({
    runtimeFleet: async () => fleet,
    store: { read: async () => emptyMissionRunState(), write: async () => {} },
  })
  let inspections = 0
  const engineering = new EngineeringService(profile, async (selected) => {
    assert.equal(selected, file)
    inspections++
    return inspectSolidWorks(path.join(repo, "resources/engineering"), selected)
  })
  const create = () =>
    new ActuatorTeamService({
      store: teamFiles(profile),
      engineering,
      missions: () => manager.list(),
      knowledge: async () => knowledge,
      fleet: async () => fleet,
      target: async () => ({
        id: "loopback",
        modelName: "local-demo",
        baseUrl: "http://127.0.0.1:" + address.port + "/v1",
        apiKey: "not-a-real-credential",
      }),
      confirm: async (info) => {
        goal = info.goal
        return true
      },
    })
  const team = create()
  const query = new MissionRunQueryService(
    manager,
    {
      chooseAssembly: async () => file,
      chooseBackup: async () => null,
      save: async () => "cancelled",
      saveEngineering: async (bytes) => {
        const zip = await JSZip.loadAsync(bytes, { checkCRC32: true })
        assert.equal(Object.keys(zip.files).length, mode === "clash" ? 6 : 7)
        if (mode === "clear") assert.ok((await zip.file("05-team-review.md")!.async("string")).includes(expectedDigest))
        assert.ok(!zip.file("local-sources.json"))
        const report = JSON.parse(await zip.file("manifest.json")!.async("string"))
        assert.equal(report.digest, expectedDigest)
        const bom = await zip.file("04-BOM.csv")!.async("string")
        assert.equal(bom.trim().split(/\r?\n/u).length, 4)
        await writeFile(path.join(folder, mode + "-engineering.zip"), bytes, { flag: "wx" })
        return "done"
      },
    },
    team,
    engineering,
  )
  const inputs = { ...sizingExample, targetN: "300" }
  const drive = sizeActuator(inputs).result!.point!
  assert.ok(Math.abs(drive.forceN - 351.858377) < 0.00001 && drive.speedMmS === 10)
  assert.equal(await query.collectEngineering({ demo: true, inputs }), "done")
  const [receipt] = await query.listEngineering()
  assert.ok(receipt)
  expectedDigest = receipt.digest
  assert.deepEqual(receipt.parts.map((p) => p.quantity).sort(), [1, 1, 2])
  assert.equal(receipt.files.length, 4)
  if (mode === "clash") {
    assert.equal(receipt.clashes.length, 1)
    assert.ok(Math.abs(receipt.clashes[0]!.volumeMm3 - (16 * 14 - 16 * Math.PI)) < 0.01)
    assert.equal(await query.startEngineeringTeam(receipt.id), "stale")
    assert.equal(requests, 0)
  } else {
    assert.deepEqual(receipt.clashes, [])
    assert.equal(await query.startEngineeringTeam(receipt.id), "done")
    const until = Date.now() + 300000
    let run = (await query.listTeams())[0]!
    while (run.status === "running" && Date.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, 500))
      run = (await query.listTeams())[0]!
    }
    assert.equal(run.status, "accepted", run.reason)
    assert.equal(requests, 13)
    assert.ok(peak >= 2 && peak <= 4)
    assert.equal(inspections, 5)
    const reloaded = create()
    const latest = (await reloaded.list())[0]!
    assert.deepEqual(latest, run)
    const markdown = await reloaded.markdown(run.id)
    assert.ok(markdown.includes(expectedDigest) && !markdown.includes(folder))
    for (const item of receipt.files) assert.ok(markdown.includes(item.sha256))
    await writeFile(path.join(folder, "clear-review.md"), markdown, { flag: "wx" })
    reloaded.dispose()
  }
  assert.equal(await query.exportEngineering(receipt.id), "done")
  query.dispose()
  console.log(
    JSON.stringify({
      mode,
      revision: receipt.revision,
      count: receipt.parts.length,
      instances: receipt.parts.reduce((n, r) => n + r.quantity, 0),
      volume: receipt.clashes.map((c) => c.volumeMm3),
      inspections,
      requests,
      peak,
      packet: expectedDigest,
    }),
  )
} finally {
  server.closeAllConnections()
  server.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 3 })
}
