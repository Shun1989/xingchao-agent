import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { build } from "vite"
import config from "../electron-builder.ts"

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const options = process.argv.slice(2)
assert.ok(
  !options.length || (options.length === 1 && options[0] === "--example"),
  "Use --example to save the fictional handover.",
)
const appVersion = JSON.parse(await readFile(path.join(repo, "package.json"), "utf8")).version as string
const root = await mkdtemp(path.join(os.tmpdir(), "xingchao-team-"))
const executable = path.join(
  repo,
  ".electron-dist",
  process.platform === "win32"
    ? "electron.exe"
    : process.platform === "darwin"
      ? "Electron.app/Contents/MacOS/Electron"
      : "electron",
)

async function launch(phase: "exercise" | "reopen") {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    XINGCHAO_TEAM_ROOT: root,
    XINGCHAO_TEAM_VERSION: appVersion,
    XINGCHAO_TEAM_PHASE: phase,
  }
  delete env["ELECTRON_RUN_AS_NODE"]
  await new Promise<void>((resolve, reject) => {
    const args = [...(process.platform === "win32" ? ["--no-sandbox"] : []), path.join(root, "bundle/main.mjs")]
    const child = spawn(executable, args, { cwd: repo, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] })
    let logs = ""
    let expired = false
    const timer = setTimeout(() => {
      expired = true
      child.kill()
    }, 45000)
    child.stdout.on("data", (chunk) => {
      logs += String(chunk)
    })
    child.stderr.on("data", (chunk) => {
      logs += String(chunk)
    })
    child.once("error", (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.once("close", (code) => {
      clearTimeout(timer)
      if (code === 0 && !expired) resolve()
      else reject(new Error("Team smoke failed in " + phase + (expired ? " (timeout)" : "") + ": " + logs.slice(-2400)))
    })
  })
}

try {
  const mapping = config.extraResources.find((resource) => resource.to === "knowledge/actuator-design-legion/1.0.0")!
  const directory = path.join(root, mapping.to)
  await mkdir(directory, { recursive: true })
  await mkdir(path.join(root, "profile"))
  for (const name of mapping.filter!) await cp(path.join(repo, mapping.from, name), path.join(directory, name))
  await build({
    configFile: false,
    logLevel: "error",
    ssr: { noExternal: true },
    build: {
      outDir: path.join(root, "bundle"),
      target: "node22",
      ssr: path.join(repo, "scripts/actuator-team-electron.ts"),
      rollupOptions: { external: ["electron"], output: { entryFileNames: "main.mjs", format: "es" } },
    },
  })
  await launch("exercise")
  await launch("reopen")
  const result = JSON.parse(await readFile(path.join(root, "result.json"), "utf8"))
  assert.equal(result.requests, 18)
  assert.equal(result.peak, 4)
  const text = await readFile(path.join(root, "review.md"), "utf8")
  assert.equal(text.match(/^### \d+ · /gmu)?.length, 18)
  for (const token of [
    "全部为虚构演练",
    "DEMO/SEAT-97@A/DV-01/P1",
    "18 次尝试",
    "终审退回",
    "退回原岗",
    "传动选型 · 第 2 稿",
    "装配接口 · 第 2 稿",
    "第 2 轮 · 资料验收通过",
    "未执行实体试验",
  ])
    assert.ok(text.includes(token), token)
  assert.doesNotMatch(
    text,
    /file:\/\/|https?:|127\.0\.0\.1|localhost|[a-z]:[\\/]|[\\/]Users[\\/]|[\\/]home[\\/]|credential|bearer|apiKey|modelBinding|private-note/iu,
  )
  if (options.length) {
    assert.match(appVersion, /^\d+\.\d+\.\d+-beta\.\d+$/)
    const file = path.join(repo, "release", "source-preview-v" + appVersion, "Team-review-DEMO.md")
    await writeFile(file, text, { flag: "wx" })
    assert.equal(await readFile(file, "utf8"), text)
  }
  console.log(
    JSON.stringify({
      appVersion,
      ...result,
      launches: 2,
      restored: true,
      exported: true,
      example: !!options.length,
      externalProvider: false,
    }),
  )
} finally {
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
