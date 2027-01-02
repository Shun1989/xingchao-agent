import type { TeamRun } from "../../src/domain/xingchao/actuator-team.ts"
import type { EngineeringReceipt, EngineeringRequest } from "../../src/domain/xingchao/engineering.ts"
import type { NativeAssembly, NativeInspectionOptions } from "./solidworks-bridge.ts"

import JSZip from "jszip"
import { createHash, randomUUID } from "node:crypto"
import { lstat, mkdir, open, readFile, readdir, realpath, rename, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { isDeepStrictEqual } from "node:util"
import { z } from "zod"
import {
  buildEngineeringPacket,
  calculateDrive,
  checksum,
  engineeringRequest,
  verifiedPacket,
} from "./engineering-packet.ts"
import { teamMarkdown } from "./team-export.ts"

type Inspector = (file: string, options?: NativeInspectionOptions) => Promise<NativeAssembly>
const fileSchema = z.strictObject({
  path: z.string().max(4096),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  bytes: z.number().int().positive(),
  modified: z.number(),
})
type Source = z.infer<typeof fileSchema>
const sourceSchema = z.array(fileSchema).min(2).max(501)
const failure = (message = "stale"): never => {
  throw new Error(message)
}
function validPath(file: string, ext: string) {
  if (
    typeof file !== "string" ||
    !path.isAbsolute(file) ||
    path.extname(file).toLowerCase() !== ext ||
    file.startsWith("\\\\") ||
    file.startsWith("//") ||
    file.includes("\0") ||
    (process.platform === "win32" && file.slice(2).includes(":"))
  )
    failure()
}
async function regular(file: string) {
  const st = await lstat(file)
  if (!st.isFile() || st.size < 1 || path.relative(await realpath(file), path.resolve(file)) !== "") failure()
  return st
}
async function fingerprint(file: string): Promise<Source> {
  const before = await regular(file)
  if (before.size > 1024 * 1024 * 1024) failure("unsupported")
  const handle = await open(file, "r")
  try {
    const hash = createHash("sha256")
    const buffer = Buffer.allocUnsafe(256 * 1024)
    let pos = 0
    while (pos < before.size) {
      const read = await handle.read(buffer, 0, Math.min(buffer.length, before.size - pos), pos)
      if (!read.bytesRead) failure()
      hash.update(buffer.subarray(0, read.bytesRead))
      pos += read.bytesRead
    }
    const after = await handle.stat()
    const latest = await regular(file)
    for (const st of [after, latest])
      if (
        st.dev !== before.dev ||
        st.ino !== before.ino ||
        st.size !== before.size ||
        st.mtimeMs !== before.mtimeMs ||
        st.ctimeMs !== before.ctimeMs
      )
        failure()
    return { path: file, sha256: hash.digest("hex"), bytes: before.size, modified: before.mtimeMs }
  } finally {
    await handle.close()
  }
}
async function tiny(file: string) {
  const st = await regular(file)
  if (st.size > 8 * 1024 * 1024) failure("storage")
  return readFile(file)
}
function sortedModel(model: NativeAssembly) {
  const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
  return {
    ...model,
    components: [...model.components].sort((a, b) => byName(a.instance, b.instance)),
    clashes: model.clashes
      .map(({ first, second, volumeMm3 }) =>
        first > second ? { first: second, second: first, volumeMm3 } : { first, second, volumeMm3 },
      )
      .sort((a, b) => byName(a.first, b.first) || byName(a.second, b.second) || a.volumeMm3 - b.volumeMm3),
  }
}

export class EngineeringService {
  #damaged = 0
  get damageCount() {
    return this.#damaged
  }
  readonly #root: string
  readonly #inspect: Inspector
  #queue: Promise<void> = Promise.resolve()
  constructor(profile: string, inspect: Inspector) {
    this.#root = path.join(profile, "actuator-engineering")
    this.#inspect = inspect
  }
  #serial<T>(operation: () => Promise<T>): Promise<T> {
    const current = this.#queue.then(operation, operation)
    this.#queue = current.then(
      () => undefined,
      () => undefined,
    )
    return current
  }
  #directory(id: string) {
    if (!z.uuid().safeParse(id).success) failure("invalid")
    return path.join(this.#root, id)
  }
  async #snapshot(file: string, input: EngineeringRequest, id: string, createdAt: number) {
    validPath(file, ".sldasm")
    const assembly = await fingerprint(file)
    const model = sortedModel(
      await this.#inspect(file, {
        configurations: input.configurations,
        motion: input.motion
          ? {
              axis: input.motion.axis,
              startMm: input.motion.startMm,
              endMm: input.motion.endMm,
              samples: input.motion.samples,
              movingInstances: input.motion.movingInstances ?? [],
            }
          : undefined,
      }),
    )
    if (
      path.relative(file, model.path) !== "" ||
      model.components.length < 2 ||
      model.components.length > 500 ||
      model.clashes.length > 2500
    )
      failure("cad")
    const sources = new Map<string, Source>()
    const parts = new Map<string, EngineeringReceipt["parts"][number]>()
    let total = assembly.bytes
    for (const component of model.components) {
      validPath(component.path, ".sldprt")
      const full = path.resolve(component.path)
      const key = process.platform === "win32" ? full.toUpperCase() : full
      let source = sources.get(key)
      if (!source) {
        source = await fingerprint(full)
        total += source.bytes
        if (total > 2 * 1024 * 1024 * 1024) failure("unsupported")
        sources.set(key, source)
      }
      const group = JSON.stringify([key, component.configuration])
      let line = parts.get(group)
      if (!line) {
        line = {
          code: path.parse(full).name,
          configuration: component.configuration,
          quantity: 0,
          sha256: source.sha256,
          instances: [],
        }
        parts.set(group, line)
      }
      line.quantity++
      line.instances.push(component.instance)
    }
    const files = [assembly, ...sources.values()]
    await this.#checkFiles(files, false)
    type NativeExtras = {
      configurations?: Array<{
        name: string
        active: boolean
        components?: NativeAssembly["components"]
        clashes: NativeAssembly["clashes"]
        resolved?: boolean
        needsRebuild?: boolean
        componentCount?: number
        evidenceSha256?: string
      }>
      motion?: {
        axis: "x" | "y" | "z"
        startMm: number
        endMm: number
        samples: number
        movingInstances: string[]
        minClearanceMm: number
        maxInterferenceMm3?: number
        status?: "passed" | "blocked"
        evidenceSha256?: string
        points?: NonNullable<EngineeringReceipt["motion"]>["points"]
        samplesResult?: Array<{ positionMm: number; minClearanceMm: number; clashes: NativeAssembly["clashes"] }>
      }
      evidence?: EngineeringReceipt["evidence"]
    }
    const enriched = model as Omit<NativeAssembly, "configurations" | "motion"> & NativeExtras
    const configurations = enriched.configurations?.map(
      (item): NonNullable<EngineeringReceipt["configurations"]>[number] => {
        const value = {
          name: item.name,
          active: item.active,
          resolved: item.resolved ?? true,
          needsRebuild: item.needsRebuild ?? false,
          componentCount: item.componentCount ?? item.components?.length ?? 0,
          clashes: item.clashes.map((clash) => ({ ...clash })),
        }
        return { ...value, evidenceSha256: item.evidenceSha256 ?? checksum(JSON.stringify(value)) }
      },
    )
    const rawMotion = enriched.motion
    let motion: EngineeringReceipt["motion"] | undefined
    if (rawMotion?.points) {
      motion = {
        axis: rawMotion.axis,
        startMm: rawMotion.startMm,
        endMm: rawMotion.endMm,
        samples: rawMotion.samples,
        movingInstances: [...rawMotion.movingInstances],
        minClearanceMm: rawMotion.minClearanceMm,
        maxInterferenceMm3: rawMotion.maxInterferenceMm3 ?? 0,
        status:
          rawMotion.status ?? (rawMotion.points.every((point) => point.status === "passed") ? "passed" : "blocked"),
        evidenceSha256: rawMotion.evidenceSha256 ?? checksum(JSON.stringify(rawMotion.points)),
        points: rawMotion.points.map((point) => ({ ...point, clashes: point.clashes.map((clash) => ({ ...clash })) })),
      }
    } else if (rawMotion?.samplesResult) {
      const points = rawMotion.samplesResult.map((point, index) => ({
        index,
        positionMm: point.positionMm,
        minClearanceMm: point.minClearanceMm,
        clashes: point.clashes.map((clash) => ({ ...clash })),
        status: point.clashes.length === 0 ? ("passed" as const) : ("blocked" as const),
        evidenceSha256: checksum(JSON.stringify({ index, ...point })),
      }))
      motion = {
        axis: rawMotion.axis,
        startMm: rawMotion.startMm,
        endMm: rawMotion.endMm,
        samples: rawMotion.samples,
        movingInstances: [...rawMotion.movingInstances],
        minClearanceMm: rawMotion.minClearanceMm,
        maxInterferenceMm3: Math.max(0, ...points.flatMap((point) => point.clashes.map((clash) => clash.volumeMm3))),
        status: points.every((point) => point.status === "passed") ? "passed" : "blocked",
        evidenceSha256: checksum(JSON.stringify(points)),
        points,
      }
    }
    const tolerances = input.tolerances?.map((item) => {
      const worstCaseClearanceMm = item.nominalMm - item.minusMm - item.plusMm
      const requiredClearanceMm = item.requiredClearanceMm ?? 0
      const value = {
        ...item,
        requiredClearanceMm,
        worstCaseClearanceMm,
        status: worstCaseClearanceMm >= requiredClearanceMm ? ("passed" as const) : ("blocked" as const),
      }
      return { ...value, evidenceSha256: checksum(JSON.stringify(value)) }
    })
    const generatedEvidence = [
      ...(configurations ?? []).map((item) => ({
        id: "configuration-" + item.name,
        kind: "configuration" as const,
        status:
          item.resolved && !item.needsRebuild && item.clashes.length === 0 ? ("passed" as const) : ("blocked" as const),
        sha256: item.evidenceSha256,
      })),
      ...(motion?.points ?? []).map((item) => ({
        id: "motion-" + item.index,
        kind: "motion-sample" as const,
        status: item.status,
        sha256: item.evidenceSha256,
      })),
      ...(tolerances ?? []).map((item) => ({
        id: item.id,
        kind: "tolerance-case" as const,
        status: item.status,
        sha256: item.evidenceSha256,
      })),
    ]
    const evidence = enriched.evidence?.length ? enriched.evidence : generatedEvidence
    const packet = buildEngineeringPacket({
      id,
      createdAt,
      demo: input.demo,
      inputs: input.inputs,
      revision: model.revision,
      configuration: model.configuration,
      assemblySha256: assembly.sha256,
      parts: [...parts.values()],
      clashes: model.clashes,
      ...(configurations ? { configurations } : {}),
      ...(motion ? { motion } : {}),
      ...(tolerances ? { tolerances } : {}),
      ...(evidence.length ? { evidence } : {}),
    })
    return { ...packet, sources: files }
  }
  async #checkFiles(files: Source[], deep: boolean) {
    for (const [index, s] of files.entries()) {
      validPath(s.path, index ? ".sldprt" : ".sldasm")
      const st = await regular(s.path)
      if (st.size !== s.bytes || st.mtimeMs !== s.modified || (deep && (await fingerprint(s.path)).sha256 !== s.sha256))
        failure()
    }
  }
  async #load(id: string) {
    const dir = this.#directory(id)
    if (path.relative(dir, await realpath(dir)) !== "") failure("storage")
    const packet = verifiedPacket(JSON.parse((await tiny(path.join(dir, "manifest.json"))).toString("utf8")))
    if (packet.receipt.id !== id) failure("storage")
    for (const [name, bytes] of packet.contents) {
      const stored = await tiny(path.join(dir, name))
      if (!stored.equals(bytes)) failure("storage")
    }
    // Private source paths are deliberately kept outside the export set.
    const sources = sourceSchema.parse(JSON.parse((await tiny(path.join(dir, "local-sources.json"))).toString("utf8")))
    if (sources[0]!.sha256 !== packet.receipt.assemblySha256) failure("storage")
    for (const part of packet.receipt.parts)
      if (!sources.slice(1).some((s) => s.sha256 === part.sha256 && path.parse(s.path).name === part.code))
        failure("storage")
    for (const s of sources.slice(1))
      if (!packet.receipt.parts.some((p) => p.sha256 === s.sha256 && path.parse(s.path).name === p.code))
        failure("storage")
    return { ...packet, sources }
  }
  collect(input: EngineeringRequest, file: string) {
    return this.#serial(async () => {
      const parsed = engineeringRequest.safeParse(input)
      if (!parsed.success) throw new Error("invalid")
      calculateDrive(parsed.data)
      const id = randomUUID()
      const createdAt = Date.now()
      const result = await this.#snapshot(file, parsed.data, id, createdAt).catch((e: unknown) => {
        if (e instanceof Error && e.message === "unsupported") throw e
        throw new Error("cad")
      })
      await mkdir(this.#root, { recursive: true })
      if (path.relative(this.#root, await realpath(this.#root)) !== "") failure("storage")
      const stage = this.#directory(id) + ".partial"
      await mkdir(stage, { mode: 0o700 })
      try {
        const records = [
          ...result.contents.entries(),
          ["local-sources.json", Buffer.from(JSON.stringify(result.sources))] as const,
        ]
        for (const [name, data] of records) {
          const out = path.join(stage, name)
          await writeFile(out, data, { flag: "wx", mode: 0o600 })
          if (!(await tiny(out)).equals(data)) failure("storage")
        }
        await this.#checkFiles(result.sources, true)
        await rename(stage, this.#directory(id))
      } catch {
        await rm(stage, { recursive: true, force: true }).catch(() => undefined)
        failure("storage")
      }
      return result.receipt
    })
  }
  async list(): Promise<EngineeringReceipt[]> {
    const files = await readdir(this.#root, { withFileTypes: true }).catch((err: NodeJS.ErrnoException) => {
      if (err.code === "ENOENT") return []
      throw new Error("storage")
    })
    const results: EngineeringReceipt[] = []
    let damaged = 0
    for (const entry of files) {
      if (!entry.isDirectory() || !z.uuid().safeParse(entry.name).success) continue
      const data = await this.#load(entry.name).catch(() => undefined)
      if (!data) {
        damaged++
        continue
      }
      const current = await this.#checkFiles(data.sources, false).then(
        () => true,
        () => false,
      )
      results.push(current ? data.receipt : { ...data.receipt, stale: true })
    }
    this.#damaged = damaged
    return results.sort((a, b) => b.createdAt - a.createdAt)
  }
  /** Use a fresh CAD read at admission and lead review. Intermediate claims compare bytes on disk. */
  verify(id: string, depth: "metadata" | "files" | "live" = "files") {
    return this.#serial(async () => {
      const data = await this.#load(id)
      if (data.receipt.issues.length) failure()
      if (depth === "live") {
        const old = data.receipt
        const current = await this.#snapshot(
          data.sources[0]!.path,
          { demo: old.demo, inputs: old.inputs },
          old.id,
          old.createdAt,
        )
        if (!isDeepStrictEqual(current.receipt, old) || !isDeepStrictEqual(current.sources, data.sources)) failure()
      }
      await this.#checkFiles(data.sources, depth !== "metadata")
      return data.receipt
    }).catch(() => {
      throw new Error("stale")
    })
  }
  async archive(id: string, review?: TeamRun, dvpReview?: string, modelEvidence?: string) {
    const data = await this.#load(id)
    const zip = new JSZip()
    for (const [name, bytes] of data.contents) zip.file(name, bytes)
    const current = await this.#checkFiles(data.sources, true).then(
      () => true,
      () => false,
    )
    if (review && (review.engineering?.id !== id || review.engineering.digest !== data.receipt.digest)) failure("stale")
    if (review && review.status !== "running") {
      zip.file("05-team-review.md", teamMarkdown(review, !current || review.stale))
    }
    if (dvpReview) zip.file("06-dvp-team-evidence.md", Buffer.from(dvpReview, "utf8"))
    if (modelEvidence) zip.file("07-model-routing-budget.md", Buffer.from(modelEvidence, "utf8"))
    const note = [
      data.receipt.demo ? "演练资料" : "工程登记",
      current ? "导出时源文件摘要一致，装配状态以采集时为准。" : "历史快照，源文件已变更或无法访问。请重新采集。",
      ...data.receipt.issues,
      !review
        ? "未附团队验收结论。"
        : review.status === "running"
          ? "最近一次团队评审正在进行，未附结论。"
          : "随附最近一次团队记录，状态和未决项见 05-team-review.md。",
      dvpReview
        ? "随附同一 TeamRun 绑定的 DVP&R 证据快照，见 06-dvp-team-evidence.md。"
        : "未附 DVP&R TeamRun 证据快照。",
      modelEvidence
        ? "随附同一任务和 TeamRun 版本的模型路由、额度和人工接管证据，见 07-model-routing-budget.md。"
        : "未附模型路由、额度和人工接管证据。",
      "只检查所选配置的静态实体干涉。工作点由操作者输入，未验证其与装配的物理对应关系。",
      "零件文件基名不是受控物料号。不得将本包作为实物试验或制造放行的替代。",
      "包摘要 " + data.receipt.digest,
    ].join("\r\n")
    zip.file("README.txt", note + "\r\n")
    const bytes = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" })
    const check = await JSZip.loadAsync(bytes, { checkCRC32: true })
    for (const [name, expected] of data.contents)
      if (!(await check.file(name)!.async("nodebuffer")).equals(expected)) failure("storage")
    return bytes
  }
}
