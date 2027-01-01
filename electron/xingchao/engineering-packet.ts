import type { SizingInput } from "../../src/domain/xingchao/actuator-sizing.ts"
import type { EngineeringReceipt, EngineeringRequest } from "../../src/domain/xingchao/engineering.ts"

import { createHash } from "node:crypto"
import { isDeepStrictEqual } from "node:util"
import { z } from "zod"
import { sizeActuator, sizingFields, sizingDraft } from "../../src/domain/xingchao/actuator-sizing.ts"

const sha = z.string().regex(/^[0-9a-f]{64}$/)
const label = z
  .string()
  .min(1)
  .max(255)
  .refine((s) => s.trim() === s && !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\\/]/u.test(s))
const quantity = z.number().int().positive().max(500)
const inputs = z.strictObject(
  Object.fromEntries(Object.keys(sizingFields).map((key) => [key, z.string().max(32)])) as Record<
    keyof SizingInput,
    z.ZodString
  >,
)
const motionRequest = z.strictObject({
  axis: z.enum(["x", "y", "z"]),
  startMm: z.number().finite().min(-1_000_000).max(1_000_000),
  endMm: z.number().finite().min(-1_000_000).max(1_000_000),
  samples: z.number().int().min(2).max(501),
  movingInstances: z.array(label).max(500).optional(),
})
const toleranceRequest = z.strictObject({
  id: label,
  label,
  nominalMm: z.number().finite().min(-1_000_000).max(1_000_000),
  minusMm: z.number().finite().min(0).max(1_000_000),
  plusMm: z.number().finite().min(0).max(1_000_000),
  requiredClearanceMm: z.number().finite().min(0).max(1_000_000).optional(),
})
export const engineeringRequest = z.strictObject({
  inputs,
  demo: z.boolean(),
  configurations: z.array(label).min(1).max(100).optional(),
  motion: motionRequest.optional(),
  tolerances: z.array(toleranceRequest).max(100).optional(),
})
const clash = z.strictObject({ first: label, second: label, volumeMm3: z.number().positive().finite() })
const configuration = z.strictObject({
  name: label,
  active: z.boolean(),
  resolved: z.boolean(),
  needsRebuild: z.boolean(),
  componentCount: quantity,
  clashes: z.array(clash).max(2500),
  evidenceSha256: sha,
})
const motionSample = z.strictObject({
  index: z.number().int().min(0).max(500),
  positionMm: z.number().finite(),
  minClearanceMm: z.number().finite(),
  clashes: z.array(clash).max(2500),
  status: z.enum(["passed", "blocked"]),
  evidenceSha256: sha,
})
const motion = z.strictObject({
  axis: z.enum(["x", "y", "z"]),
  startMm: z.number().finite(),
  endMm: z.number().finite(),
  samples: z.number().int().min(2).max(501),
  movingInstances: z.array(label).max(500),
  minClearanceMm: z.number().finite(),
  maxInterferenceMm3: z.number().finite().nonnegative(),
  status: z.enum(["passed", "blocked"]),
  evidenceSha256: sha,
  points: z.array(motionSample).min(2).max(501),
})
const tolerance = z.strictObject({
  id: label,
  label,
  nominalMm: z.number().finite(),
  minusMm: z.number().finite().nonnegative(),
  plusMm: z.number().finite().nonnegative(),
  requiredClearanceMm: z.number().finite().nonnegative(),
  worstCaseClearanceMm: z.number().finite(),
  status: z.enum(["passed", "blocked"]),
  evidenceSha256: sha,
})
const evidence = z.strictObject({
  id: label,
  kind: z.enum(["configuration", "motion-sample", "tolerance-case", "file-fingerprint"]),
  status: z.enum(["passed", "blocked", "stale"]),
  sha256: sha,
})
export const engineeringSchema = z.strictObject({
  id: z.uuid(),
  createdAt: z.number().int().nonnegative().max(8_640_000_000_000_000),
  demo: z.boolean(),
  inputs,
  revision: z.string().regex(/^\d+(?:\.\d+){1,4}$/),
  configuration: label,
  configurations: z.array(configuration).min(1).max(100).optional(),
  motion: motion.optional(),
  tolerances: z.array(tolerance).max(100).optional(),
  evidence: z.array(evidence).max(1000).optional(),
  assemblySha256: sha,
  parts: z
    .array(
      z.strictObject({
        code: label,
        configuration: label,
        quantity,
        sha256: sha,
        instances: z.array(label).min(1).max(500),
      }),
    )
    .min(1)
    .max(500),
  clashes: z.array(clash).max(2500),
  files: z
    .array(z.strictObject({ name: label, sha256: sha, size: z.number().int().positive() }))
    .min(4)
    .max(8),
  digest: sha,
  issues: z.array(z.string().max(256)).max(6),
})
export type EngineeringFacts = Omit<EngineeringReceipt, "files" | "issues" | "stale" | "digest">
export const checksum = (content: Uint8Array | string) => createHash("sha256").update(content).digest("hex")
export function calculateDrive(request: EngineeringRequest) {
  const parsed = engineeringRequest.safeParse(request)
  if (!parsed.success) throw new Error("invalid")
  const { result } = sizeActuator(parsed.data.inputs)
  if (!result?.point) throw new Error("invalid")
  return { ...result, point: result.point }
}
function blockers(facts: EngineeringFacts) {
  const { point } = calculateDrive({ inputs: facts.inputs, demo: facts.demo })
  const issues: string[] = []
  if (point.forceDeltaN < 0) issues.push("稳态推力低于目标")
  if (point.speedDeltaMmS < 0) issues.push("稳态速度低于目标")
  if (point.ratioConflict) issues.push("当前工作点下的速比无交集")
  if (Math.abs(point.usefulW - point.transmittedW) > Math.max(1, point.transmittedW) * 1e-10)
    issues.push("功率复算不一致")
  if (facts.clashes.length) issues.push("存在实体干涉，需修改装配后重新检查")
  if (facts.configurations?.some((item) => !item.resolved || item.needsRebuild || item.clashes.length > 0))
    issues.push("存在配置未解析、待重建或干涉，需逐配置复核")
  if (
    facts.motion &&
    (facts.motion.status !== "passed" || facts.motion.points.some((point) => point.status !== "passed"))
  )
    issues.push("全行程运动包络存在阻断点，需整改后重新检查")
  if (facts.tolerances?.some((item) => item.status !== "passed")) issues.push("公差间隙复核存在阻断项，需补齐依据")
  if (facts.evidence?.some((item) => item.status !== "passed")) issues.push("工程证据链存在过期或阻断项")
  return issues
}
function csvCell(value: string) {
  const safe = /^[=+@-]/u.test(value.normalize("NFKC").trimStart()) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}
const bytes = (value: unknown) => Buffer.from(JSON.stringify(value, null, 2) + "\n", "utf8")
const csv = (rows: string[][]) =>
  Buffer.from("\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n", "utf8")
export function buildEngineeringPacket(facts: EngineeringFacts) {
  const { id, createdAt, demo, revision, configuration, assemblySha256 } = facts
  // Use the schema's canonical key order for both file generation and later replay.
  const parts = engineeringSchema.shape.parts.parse(facts.parts)
  const clashes = engineeringSchema.shape.clashes.parse(facts.clashes)
  const configurations = facts.configurations
    ? engineeringSchema.shape.configurations.parse(facts.configurations)
    : undefined
  const motion = facts.motion ? engineeringSchema.shape.motion.parse(facts.motion) : undefined
  const tolerances = facts.tolerances ? engineeringSchema.shape.tolerances.parse(facts.tolerances) : undefined
  const evidence = facts.evidence ? engineeringSchema.shape.evidence.parse(facts.evidence) : undefined
  const drive = calculateDrive({ inputs: facts.inputs, demo })
  const issues = blockers(facts)
  const instances = new Set<string>()
  const distinct = new Set<string>()
  for (const part of parts) {
    const key = JSON.stringify([part.code.toUpperCase(), part.configuration.toUpperCase()])
    if (distinct.has(key) || part.instances.length !== part.quantity) throw new Error("invalid")
    distinct.add(key)
    for (const name of part.instances) {
      if (instances.has(name)) throw new Error("invalid")
      instances.add(name)
    }
  }
  if (instances.size < 2 || instances.size > 500) throw new Error("invalid")
  for (const c of clashes)
    if (c.first === c.second || !instances.has(c.first) || !instances.has(c.second)) throw new Error("invalid")
  const flag = demo ? "演练" : "工程登记"
  const header = { schema: 1, id, createdAt, demo, assemblySha256 }
  const contents = new Map<string, Buffer>([
    [
      "01-transmission.json",
      bytes({
        ...header,
        owner: "transmission",
        method: "constant-efficiency-forward-v1",
        ...drive,
        calculation: sizingDraft(drive, demo),
        issues: issues.filter((i) => !i.includes("干涉")),
      }),
    ],
    [
      "02-model.json",
      bytes({
        ...header,
        owner: "modeling",
        system: "SOLIDWORKS",
        revision,
        configuration,
        instanceCount: instances.size,
        parts,
        ...(configurations ? { configurations } : {}),
      }),
    ],
    [
      "03-interference.json",
      bytes({
        ...header,
        owner: "assembly",
        configuration,
        scope: "static solid interference only",
        unit: "mm^3",
        count: clashes.length,
        clashes,
        ...(configurations ? { configurations } : {}),
        ...(motion ? { motion } : {}),
        ...(tolerances ? { tolerances } : {}),
      }),
    ],
    [
      "04-BOM.csv",
      csv([
        [
          "来源",
          "检查编号",
          "行号",
          "零件文件基名",
          "引用配置",
          "数量",
          "实例名 (JSON)",
          "零件 SHA-256",
          "装配 SHA-256",
        ],
        ...parts.map((p, i) => [
          flag,
          id,
          String(i + 1),
          p.code,
          p.configuration,
          String(p.quantity),
          JSON.stringify(p.instances),
          p.sha256,
          assemblySha256,
        ]),
      ]),
    ],
  ])
  if (motion) contents.set("05-motion-envelope.json", bytes({ schema: 1, id, createdAt, owner: "assembly", ...motion }))
  if (tolerances)
    contents.set("06-clearance-tolerance.json", bytes({ schema: 1, id, createdAt, owner: "assembly", tolerances }))
  if (evidence) contents.set("07-evidence.json", bytes({ schema: 1, id, createdAt, owner: "quality", evidence }))
  const files = Array.from(contents, ([name, data]) => ({ name, sha256: checksum(data), size: data.length }))
  const canonical = {
    id,
    createdAt,
    demo,
    inputs: drive.inputs,
    revision,
    configuration,
    ...(configurations ? { configurations } : {}),
    ...(motion ? { motion } : {}),
    ...(tolerances ? { tolerances } : {}),
    ...(evidence ? { evidence } : {}),
    assemblySha256,
    parts,
    clashes,
    files,
    issues,
  }
  const digest = checksum(bytes(canonical))
  const receipt = engineeringSchema.parse({ ...canonical, digest })
  contents.set("manifest.json", bytes(receipt))
  return { receipt, contents }
}
/** Replay the calculations and regenerate every byte, rather than trusting saved conclusions. */
export function verifiedPacket(value: unknown) {
  const parsed = engineeringSchema.parse(value)
  const packet = buildEngineeringPacket(parsed)
  if (!isDeepStrictEqual(packet.receipt, parsed)) throw new Error("invalid")
  return packet
}

/** The entire outbound projection is shown in the confirmation dialog. No native labels or paths. */
export function engineeringGoal(receipt: EngineeringReceipt) {
  const { receipt: r } = verifiedPacket(receipt)
  if (r.issues.length) throw new Error("stale")
  const drive = calculateDrive({ inputs: r.inputs, demo: r.demo })
  const count = r.parts.reduce((n, p) => n + p.quantity, 0)
  const quantities = r.parts.map((p, i) => "P" + String(i + 1).padStart(3, "0") + "×" + p.quantity)
  return [
    "请六岗复核以下本机生成的工程文件摘要。仅验收资料和已执行检查，不得宣称实物、整机设计或生产合格。",
    r.demo ? "演练记录，仅作软件验证。" : "工程记录。工作点由操作者提供，尚未证明与模型实际尺寸、材料或电机曲线一致。",
    "工程包 SHA-256 " + r.digest,
    "齿澜 · " + sizingDraft(drive, r.demo),
    "构棱 · SOLIDWORKS " + r.revision + "，已读取保存的平级装配及引用配置。装配 SHA-256 " + r.assemblySha256,
    "合隼 · 当前配置静态实体干涉 " +
      r.clashes.length +
      " 项。" +
      (r.configurations ? "已绑定 " + r.configurations.length + " 个配置。" : "") +
      (r.motion ? "全行程运动包络 " + r.motion.points.length + " 个采样点。" : "未验证全行程。") +
      (r.tolerances ? "公差间隙案例 " + r.tolerances.length + " 项。" : "未绑定公差间隙案例。"),
    "图衡 · 按零件文件与配置合并，" +
      r.parts.length +
      " 行、" +
      count +
      " 件，匿名数量 " +
      quantities.slice(0, 60).join("、") +
      (quantities.length > 60 ? "（仅列前 60 行，余项见本机 BOM）" : ""),
    ...r.files.map((f) => f.name + " · " + f.size + " B · SHA-256 " + f.sha256),
    "各岗只能引用以上摘要、公开方法和可复算结果。最终验收须说明覆盖范围与缺证。",
  ].join("\n")
}
