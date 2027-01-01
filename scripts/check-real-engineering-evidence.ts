import { createHash } from "node:crypto"
import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"

const root = process.env["XINGCHAO_REAL_PROJECT_ROOT"]
if (!root || !path.isAbsolute(root)) throw new Error("Set XINGCHAO_REAL_PROJECT_ROOT to a local project directory")

const files = [
  "PROJECT_PLAN.md",
  "validation/GZ0000091_checks.json",
  "validation/engineering_calculations.json",
  "validation/source_orientation.json",
  "validation/interference_classification.json",
  "validation/thread_phase_probe.json",
]
const readJson = async (relative: string) => JSON.parse(await readFile(path.join(root, relative), "utf8")) as unknown
const digest = (value: Buffer) => createHash("sha256").update(value).digest("hex")
const hashes: Record<string, string> = {}
for (const relative of files) hashes[relative] = digest(await readFile(path.join(root, relative)))

const checks = (await readJson("validation/GZ0000091_checks.json")) as {
  id?: string
  rebuild_ok?: boolean
  components?: number
  bom_match?: boolean
  missing_references?: unknown[]
  interference_pairs?: number
}
const calculations = (await readJson("validation/engineering_calculations.json")) as Array<Record<string, unknown>>
const orientation = (await readJson("validation/source_orientation.json")) as Array<Record<string, unknown>>
const phase = (await readJson("validation/thread_phase_probe.json")) as Array<Record<string, unknown>>
const clearances = calculations
  .filter((item) => typeof item.name === "string" && ("min" in item || "max" in item))
  .map((item) => ({
    id: item.name,
    minMm: typeof item.min === "number" ? item.min : null,
    maxMm: typeof item.max === "number" ? item.max : null,
    unit: item.unit ?? null,
    scope: item.scope ?? null,
  }))

const report = {
  schema: 1,
  source: "local-real-project",
  projectId: checks.id ?? "unknown",
  sourceFiles: hashes,
  rebuildOk: checks.rebuild_ok === true,
  componentCount: checks.components ?? null,
  bomMatch: checks.bom_match === true,
  missingReferences: Array.isArray(checks.missing_references) ? checks.missing_references.length : null,
  staticInterferencePairs: checks.interference_pairs ?? null,
  configurations: orientation.map((item) => ({
    id: item.id ?? null,
    sourcePosition: item.source_position ?? null,
    strokeMm: item.source_stroke_mm ?? null,
    strokeMatch: item.stroke_match === true,
  })),
  clearanceCases: clearances,
  motionEvidence: phase.map((item) => ({
    phaseDeg: item.phase_deg ?? null,
    interferenceMm3: item.interference_mm3 ?? null,
    regions: item.regions ?? null,
  })),
  boundary: [
    "本报告只绑定本机已有验证文件的摘要和脱敏数值",
    "原始 CAD、绝对路径、物料号和原始 JSON 不进入仓库或模型请求",
    "既有证据中的未解决干涉、压配和理论估算保持原状态",
    "报告不把 CAD 复开、运动包络或公差计算自动升级为制造放行",
  ],
}

const destination = process.env["XINGCHAO_REAL_EVIDENCE_OUT"]
if (destination) await writeFile(destination, JSON.stringify(report, null, 2) + "\n", { flag: "wx", mode: 0o600 })
console.log(JSON.stringify(report))
