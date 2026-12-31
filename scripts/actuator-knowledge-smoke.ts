import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { build } from "vite"
import config from "../electron-builder.ts"
import { buildActuatorLegionArchive } from "./build-actuator-legion-pack.ts"

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const root = await mkdtemp(path.join(os.tmpdir(), "xingchao-actuator-electron-"))
try {
  const mapping = config.extraResources.find((resource) => resource.to === "knowledge/actuator-design-legion/1.0.0")!
  const knowledge = path.join(root, mapping.to)
  await mkdir(knowledge, { recursive: true })
  for (const filename of mapping.filter!)
    await cp(path.join(repo, mapping.from, filename), path.join(knowledge, filename))
  await writeFile(
    path.join(root, "pack.xcp"),
    await buildActuatorLegionArchive(
      JSON.parse(await readFile(path.join(repo, "content-packs/actuator-design-legion/manifest.json"), "utf8")),
    ),
  )
  const appVersion = JSON.parse(await readFile(path.join(repo, "package.json"), "utf8")).version as string
  await build({
    configFile: false,
    logLevel: "error",
    ssr: { noExternal: true },
    build: {
      outDir: path.join(root, "bundle"),
      target: "node22",
      ssr: path.join(repo, "scripts/actuator-knowledge-electron.ts"),
      rollupOptions: { external: ["electron"], output: { entryFileNames: "main.mjs", format: "es" } },
    },
  })
  for (const phase of ["seed", "retry", "verification", "evidence", "reopen", "reassess"]) {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      XINGCHAO_KNOWLEDGE_SMOKE_ROOT: root,
      XINGCHAO_KNOWLEDGE_SMOKE_PHASE: phase,
      XINGCHAO_KNOWLEDGE_SMOKE_VERSION: appVersion,
    }
    delete env["ELECTRON_RUN_AS_NODE"]
    await new Promise<void>((resolve, reject) => {
      const executable = path.join(
        repo,
        ".electron-dist",
        process.platform === "win32"
          ? "electron.exe"
          : process.platform === "darwin"
            ? "Electron.app/Contents/MacOS/Electron"
            : "electron",
      )
      const args = [...(process.platform === "win32" ? ["--no-sandbox"] : []), path.join(root, "bundle/main.mjs")]
      const child = spawn(executable, args, { cwd: repo, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] })
      let output = ""
      child.stdout.on("data", (data) => {
        output += String(data)
      })
      child.stderr.on("data", (data) => {
        output += String(data)
      })
      const timeout = setTimeout(() => {
        child.kill()
        reject(new Error(`Knowledge smoke timed out: ${phase}`))
      }, 30_000)
      child.once("error", (error) => {
        clearTimeout(timeout)
        reject(error)
      })
      child.once("exit", (code) => {
        clearTimeout(timeout)
        if (code === 0) resolve()
        else reject(new Error(`Knowledge smoke failed: ${phase}: ${output}`))
      })
    })
  }
  const result = JSON.parse(await readFile(path.join(root, "result.json"), "utf8"))
  assert.equal(result.appVersion, appVersion)
  assert.equal(result.crews, 11)
  assert.equal(result.sourceIds, 14)
  assert.equal(result.documents, 5)
  assert.equal(result.attempts, 2)
  assert.equal(result.sameKnowledge, true)
  assert.equal(result.cadExecuted, false)
  const verification = JSON.parse(await readFile(path.join(root, "verification.json"), "utf8"))
  assert.deepEqual(verification, { version: "DEMO/SEAT-97@B/DV-01/P1", result: "not-run", sameReceipt: true })
  const trace = await readFile(path.join(root, "trace.md"), "utf8")
  const impact = await readFile(path.join(root, "impact.md"), "utf8")
  const brief = await readFile(path.join(root, "brief.md"), "utf8")
  for (const value of ["P1", "P2", "20.60", "20.90", "22.10", "DEMO-RV-01"]) assert.ok(impact.includes(value), value)
  for (const value of ["P2", "导入初测", "历史变更", "行程与传动", "验证与复盘"])
    assert.ok(brief.includes(value), value)
  for (const item of ["演练数据", "S2-003", "20.60", "20.90", "22.10", "DEMO-RV-01", "异常已复核关闭"])
    assert.ok(trace.includes(item), item)
  console.log(
    JSON.stringify({
      ...result,
      verification,
      evidence:
        "six isolated Electron launches; bundled team; 6 demo records; P1 closure preserved, P2 pending, local note recovered; impact and handover exported; no provider or CAD invoked",
    }),
  )
} finally {
  await rm(root, { recursive: true, force: true })
}
