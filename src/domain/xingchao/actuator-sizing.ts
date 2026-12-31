/** Steady, motor-driven operation. Back-solving a requested point is not a backdrive model. */
export const sizingFields = {
  targetN: "目标推力（N）",
  targetMmS: "目标速度（mm/s）",
  ratio: "减速比 i（输入 / 输出）",
  leadMm: "导程（mm/rev）",
  gearPct: "减速器效率（%）",
  screwPct: "丝杠正向效率（%）",
  motorRpm: "电机工作转速（r/min）",
  torqueNm: "同点工作扭矩（N·m）",
} as const
export type SizingKey = keyof typeof sizingFields
export type SizingInput = Record<SizingKey, string>
export const sizingExample: SizingInput = {
  targetN: "400",
  targetMmS: "10",
  ratio: "20",
  leadMm: "4",
  gearPct: "80",
  screwPct: "35",
  motorRpm: "3000",
  torqueNm: "0.04",
}

type IssueMap = Partial<Record<SizingKey, string>>
interface MotorPoint {
  screwRpm: number
  screwTorqueNm: number
  forceN: number
  speedMmS: number
  forceDeltaN: number
  speedDeltaMmS: number
  forceMarginPct: number
  speedMarginPct: number
  motorW: number
  usefulW: number
  transmittedW: number
  minRatio: number
  maxRatio: number
  ratioConflict: boolean
}
export interface SizingResult {
  inputs: SizingInput
  totalEfficiency: number
  requiredRpm: number
  requiredTorqueNm: number
  requiredW: number
  point: MotorPoint | null
}

// Valid inputs have at most seven decimal places. Compare n × L with
// 60 × i × v before converting the signed difference to floating point.
// A generic tolerance would incorrectly pass a small but real deficit.
function speedAtPoint(inputs: SizingInput) {
  const scale = 10_000_000n
  const scaled = (value: string) => {
    const [integer, fraction = ""] = value.split(".")
    return BigInt(integer + fraction.padEnd(7, "0"))
  }
  const ratio = scaled(inputs.ratio)
  const actual = scaled(inputs.motorRpm) * scaled(inputs.leadMm)
  const target = 60n * scaled(inputs.targetMmS)
  const delta = actual - target * ratio
  const direct = target * scale
  const divisor = 60n * ratio * scale
  return {
    speedMmS: delta === 0n ? Number(inputs.targetMmS) : Number(actual) / Number(divisor),
    speedDeltaMmS: Number(delta) / Number(divisor),
    speedMarginPct: Number(delta * 100n) / Number(target * ratio),
    maxRatio: delta === 0n ? Number(inputs.ratio) : actual === direct ? 1 : Number(actual) / Number(direct),
    tooSlowAtDirectDrive: actual < direct,
  }
}

export function sizeActuator(raw: SizingInput): { errors: IssueMap; result: SizingResult | null } {
  const values = {} as Record<SizingKey, number>
  const inputs = {} as SizingInput
  const errors: IssueMap = {}
  const compare = !!(raw.motorRpm.trim() || raw.torqueNm.trim())
  for (const key of Object.keys(sizingFields) as SizingKey[]) {
    const text = raw[key].trim()
    inputs[key] = text
    const optional = key === "motorRpm" || key === "torqueNm"
    if (!text && optional && !compare) continue
    const value = Number(text)
    if (!text) errors[key] = optional ? "转速和扭矩须成对填写，或同时留空。" : "请补齐该项。"
    else if (!/^(?:\d{1,8}(?:\.\d{1,7})?|\.\d{1,7})$/u.test(text) || !(value > 0))
      errors[key] = "请输入正数，整数最多 8 位，小数最多 7 位。"
    else if ((key === "screwPct" || key === "gearPct") && value > 100) errors[key] = "效率必须大于 0 且不超过 100%。"
    else if (key === "ratio" && value < 1) errors[key] = "减速比至少为 1，直连填 1。"
    else values[key] = value
  }
  if (Object.keys(errors).length) return { errors, result: null }
  const { targetN, targetMmS, ratio, leadMm, gearPct, screwPct, motorRpm, torqueNm } = values
  const totalEfficiency = (gearPct / 100) * (screwPct / 100)
  const requiredRpm = (60 * targetMmS * ratio) / leadMm
  const requiredTorqueNm = (targetN * leadMm) / (2000 * Math.PI * ratio * totalEfficiency)
  const requiredW = (targetN * targetMmS) / 1000 / totalEfficiency
  const result: SizingResult = { inputs, totalEfficiency, requiredRpm, requiredTorqueNm, requiredW, point: null }
  if (compare) {
    const screwRpm = motorRpm / ratio
    const screwTorqueNm = torqueNm * ratio * (gearPct / 100)
    const forceN = (2000 * Math.PI * screwTorqueNm * (screwPct / 100)) / leadMm
    const { speedMmS, speedDeltaMmS, speedMarginPct, maxRatio, tooSlowAtDirectDrive } = speedAtPoint(inputs)
    const motorW = (torqueNm * 2 * Math.PI * motorRpm) / 60
    const minRatio = Math.max(1, (targetN * leadMm) / (2000 * Math.PI * torqueNm * totalEfficiency))
    const forceDeltaN = forceN - targetN
    result.point = {
      screwRpm,
      screwTorqueNm,
      forceN,
      speedMmS,
      forceDeltaN,
      speedDeltaMmS,
      forceMarginPct: (forceDeltaN / targetN) * 100,
      speedMarginPct,
      motorW,
      usefulW: (forceN * speedMmS) / 1000,
      transmittedW: motorW * totalEfficiency,
      minRatio,
      maxRatio,
      ratioConflict: minRatio === 1 ? tooSlowAtDirectDrive : minRatio > maxRatio,
    }
  }
  return { errors, result }
}

/** Retain signs for small deviations. Rounded display values never feed back into the calculation. */
export function sizingNumber(value: number): string {
  if (value === 0) return "0"
  if (Math.abs(value) < 0.0001 || Math.abs(value) >= 1e8) return value.toExponential(5)
  return String(Number(value.toPrecision(7)))
}

export function sizingDraft(result: SizingResult, example: boolean): string {
  const { inputs: i, point: p } = result
  const n = sizingNumber
  const lines = [
    "丝杠执行器选型初算 · 重点核对传动与扭矩",
    example ? "虚构示例或基于示例修改，仅供演练。" : "手工输入，来源与工作点待核。",
    "目标推力 " + i.targetN + " N，速度 " + i.targetMmS + " mm/s。",
    "输入转速 / 输出转速 i = " +
      i.ratio +
      "，减速器效率 " +
      i.gearPct +
      "%，丝杠正向效率 " +
      i.screwPct +
      "%，导程 " +
      i.leadMm +
      " mm/rev。",
    "按恒定正向效率反求电机轴同一工作点约 " +
      n(result.requiredRpm) +
      " r/min、" +
      n(result.requiredTorqueNm) +
      " N·m、" +
      n(result.requiredW) +
      " W。",
  ]
  if (p)
    lines.push(
      "候选电机轴 " +
        i.motorRpm +
        " r/min、" +
        i.torqueNm +
        " N·m。计算推力 " +
        n(p.forceN) +
        " N、速度 " +
        n(p.speedMmS) +
        " mm/s。",
      "推力余量 " +
        n(p.forceMarginPct) +
        "%，速度余量 " +
        n(p.speedMarginPct) +
        "%。" +
        (p.ratioConflict ? "固定电机工作点和效率下无可行减速比。" : "核对减速比与工作点。"),
      "机械功率校验 Fv / 1000 = " + n(p.usefulW) + " W，电机轴功率乘总效率 = " + n(p.transmittedW) + " W。",
    )
  else lines.push("未提供候选电机工作点，不得推断实际推力和速度余量。")
  lines.push(
    "请复核导程、单位、效率来源、转速与扭矩曲线、温升、载荷谱、加速及摩擦，列明缺项和验证建议。仅做稳态正驱分析，不代表实测、自锁、寿命或制造放行。",
  )
  return lines.join("\n")
}
