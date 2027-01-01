import type { SizingResult } from "@/domain/xingchao/actuator-sizing.ts"
import type { TeamResult } from "@/domain/xingchao/actuator-team.ts"
import type { EngineeringReceipt, EngineeringResult } from "@/domain/xingchao/engineering.ts"

import * as React from "react"
import { useMissionRunService } from "@/components/AppContext"
import { Button } from "@/components/ui/button"
import { sizeActuator, sizingFields, sizingNumber as n } from "@/domain/xingchao/actuator-sizing.ts"
import "./EngineeringChecks.css"

type Operation = "collect" | "export" | "start"
const failures: Record<Exclude<EngineeringResult | TeamResult, "done">, string> = {
  cancelled: "已取消操作。",
  unsupported: "请在已安装 SOLIDWORKS 的 Windows 电脑上检查已保存的平级装配。",
  invalid: "请核对工作点、文件格式和装配状态，再重新检查。",
  cad: "无法完成 SOLIDWORKS 检查。请确保所选装配已打开、保存并完全解析，且未包含子装配。",
  busy: "其他协作或文件操作正在进行，请稍后重试。",
  stale: "当前依据无法复核。请确认原装配仍已打开、配置未变并能读取原文件。必要时重新执行检查。",
  unavailable: "服务暂不可用，请检查当前军团、模型和工作环境。",
  storage: "工程文件读写失败，请检查目标目录、文件名和可用空间。",
  model: "请在设置中选用已配置的自定义模型。",
  limit: "已达到协作上限，请核对已有任务。",
}
const outcomes: Record<Operation, string> = {
  collect: "本机检查完成，请核对下方记录。",
  export: "已导出工程文件包。",
  start: "已发起六岗验收。",
}
const when = (time: number) => new Date(time).toLocaleString("zh-CN", { hour12: false })
const tag = (item: EngineeringReceipt) => (item.demo ? "演练" : "本机输入")
const requiredFiles = ["01-transmission.json", "02-model.json", "03-interference.json", "04-BOM.csv"]
function completeFiles(item: EngineeringReceipt) {
  return (
    item.files.length === requiredFiles.length &&
    requiredFiles.every((name) =>
      item.files.some(
        (file) =>
          file.name === name && Number.isSafeInteger(file.size) && file.size > 0 && /^[a-f0-9]{64}$/u.test(file.sha256),
      ),
    )
  )
}
function blocked(item: EngineeringReceipt) {
  const { result } = sizeActuator(item.inputs)
  const p = result?.point
  return (
    !!item.stale ||
    item.issues.length > 0 ||
    !!item.clashes.length ||
    !completeFiles(item) ||
    !item.parts.length ||
    !p ||
    p.forceDeltaN < 0 ||
    p.speedDeltaMmS < 0 ||
    p.ratioConflict
  )
}
function state(item: EngineeringReceipt) {
  return item.stale ? "已过期" : blocked(item) ? "待处理" : "可提交资料验收"
}

export function EngineeringChecks({
  result,
  demo,
  onStarted,
}: {
  result: SizingResult | null
  demo: boolean
  onStarted: () => void
}) {
  const service = useMissionRunService()
  const [items, setItems] = React.useState<EngineeringReceipt[]>([])
  const [selected, setSelected] = React.useState("")
  const [failed, setFailed] = React.useState(false)
  const [damaged, setDamaged] = React.useState(0)
  const [loading, setLoading] = React.useState(true)
  const [busy, setBusy] = React.useState<Operation | null>(null)
  const [configurationText, setConfigurationText] = React.useState("")
  const [motionAxis, setMotionAxis] = React.useState<"x" | "y" | "z">("z")
  const [motionStart, setMotionStart] = React.useState("")
  const [motionEnd, setMotionEnd] = React.useState("")
  const [motionSamples, setMotionSamples] = React.useState("")
  const [movingInstances, setMovingInstances] = React.useState("")
  const [toleranceText, setToleranceText] = React.useState("")
  const [message, setMessage] = React.useState<{ text: string; error: boolean } | null>(null)
  const generation = React.useRef(0)
  const mounted = React.useRef(false)
  const locked = React.useRef(false)
  const refresh = React.useCallback(async () => {
    const id = ++generation.current
    try {
      const next = await service.invoke("listEngineering")
      if (!mounted.current || generation.current !== id) return
      const damageCount = await service.invoke("engineeringDamageCount")
      if (mounted.current && generation.current === id) {
        setItems([...next].sort((a, b) => b.createdAt - a.createdAt))
        setDamaged(damageCount)
        setFailed(false)
      }
    } catch {
      if (mounted.current && generation.current === id) setFailed(true)
    } finally {
      if (mounted.current && generation.current === id) setLoading(false)
    }
  }, [service])
  React.useEffect(() => {
    mounted.current = true
    const off = service.serverEvents.on("engineeringChanged", () => void refresh())
    void refresh()
    return () => {
      mounted.current = false
      ++generation.current
      off()
    }
  }, [service, refresh])
  const item = items.find((row) => row.id === selected) ?? items[0]
  const ready = !!result?.point
  const differs =
    !!item &&
    !!result?.point &&
    (demo !== item.demo ||
      (Object.keys(sizingFields) as (keyof typeof sizingFields)[]).some(
        (key) => Number(result.inputs[key]) !== Number(item.inputs[key]),
      ))
  const disabled = failed || loading || !!busy
  const run = async (op: Operation) => {
    if (locked.current || disabled) return
    if (op === "collect" ? !ready : !item || (op === "start" && blocked(item))) return
    locked.current = true
    setBusy(op)
    setMessage(null)
    try {
      const configurations = configurationText
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)
      const start = Number(motionStart)
      const end = Number(motionEnd)
      const samples = Number(motionSamples)
      const motion =
        motionStart.trim() &&
        motionEnd.trim() &&
        Number.isFinite(start) &&
        Number.isFinite(end) &&
        Number.isInteger(samples)
          ? {
              axis: motionAxis,
              startMm: start,
              endMm: end,
              samples,
              movingInstances: movingInstances
                .split(",")
                .map((value) => value.trim())
                .filter(Boolean),
            }
          : undefined
      const tolerances = toleranceText
        .split(";")
        .map((entry) => entry.trim())
        .filter(Boolean)
        .map((entry) => {
          const [id, label, nominal, minus, plus, required] = entry.split("|").map((value) => value.trim())
          return {
            id,
            label,
            nominalMm: Number(nominal),
            minusMm: Number(minus),
            plusMm: Number(plus),
            ...(required ? { requiredClearanceMm: Number(required) } : {}),
          }
        })
      const reply =
        op === "collect"
          ? await service.invoke("collectEngineering", {
              inputs: result!.inputs,
              demo,
              ...(configurations.length ? { configurations } : {}),
              ...(motion ? { motion } : {}),
              ...(tolerances.length ? { tolerances } : {}),
            })
          : op === "start"
            ? await service.invoke("startEngineeringTeam", item!.id)
            : await service.invoke("exportEngineering", item!.id)
      if (!mounted.current) return
      if (reply === "done") {
        setMessage({ text: outcomes[op], error: false })
        if (op === "collect") {
          setSelected("")
          await refresh()
        }
        if (op === "start") onStarted()
      } else {
        setMessage({ text: failures[reply], error: reply !== "cancelled" })
        if (reply === "stale") await refresh()
      }
    } catch {
      if (mounted.current) setMessage({ text: "操作未完成，请刷新记录后核对。", error: true })
    } finally {
      locked.current = false
      if (mounted.current) setBusy(null)
    }
  }
  return (
    <details className="xc-engineering">
      <summary>工程文件检查与验收{items.length > 0 && <span> · {items.length} 条记录</span>}</summary>
      <div className="xc-eng-body">
        <section aria-label="新建工程检查" className="xc-eng-collect">
          <div>
            <h3>本机工程检查</h3>
            <p>
              在 SOLIDWORKS 中打开、完全解析并保存平级装配。选择对应的 .SLDASM 文件，检查当前配置的静态干涉并生成
              BOM。检查过程仅在本机运行。
            </p>
            <details className="xc-eng-advanced">
              <summary>扩展验收参数</summary>
              <label>
                配置名称（逗号分隔，留空为当前配置）
                <input
                  value={configurationText}
                  onChange={(event) => setConfigurationText(event.target.value)}
                  placeholder="Default,130L"
                />
              </label>
              <label>
                运动轴
                <input
                  value={motionAxis}
                  maxLength={1}
                  onChange={(event) => {
                    const value = event.target.value.toLowerCase()
                    if (value === "x" || value === "y" || value === "z") setMotionAxis(value)
                  }}
                  aria-label="运动轴"
                />
              </label>
              <label>
                运动起点 / 终点 / 采样数
                <input
                  value={motionStart}
                  onChange={(event) => setMotionStart(event.target.value)}
                  placeholder="例如 0"
                  inputMode="decimal"
                />
                <input
                  value={motionEnd}
                  onChange={(event) => setMotionEnd(event.target.value)}
                  placeholder="例如 130"
                  inputMode="decimal"
                />
                <input
                  value={motionSamples}
                  onChange={(event) => setMotionSamples(event.target.value)}
                  placeholder="例如 9"
                  inputMode="numeric"
                />
              </label>
              <label>
                运动实例（逗号分隔）
                <input
                  value={movingInstances}
                  onChange={(event) => setMovingInstances(event.target.value)}
                  placeholder="例如 Slider-1"
                />
              </label>
              <label>
                公差案例（id|名称|名义|负偏差|正偏差|要求间隙，用分号分隔）
                <input
                  value={toleranceText}
                  onChange={(event) => setToleranceText(event.target.value)}
                  placeholder="shaft|轴套间隙|0.12|0.02|0.03|0.01"
                />
              </label>
              <p className="xc-eng-muted">
                运动采样使用显式平移参数，公差项使用最坏情况算术。两者都必须保留工程依据，不能替代运动仿真或实测。
              </p>
            </details>
            {result?.point ? (
              <p className="xc-eng-current">
                本次工作点 · {demo ? "演练" : "手工输入"} · 推力 {n(result.point.forceN)} N · 速度{" "}
                {n(result.point.speedMmS)} mm/s
              </p>
            ) : (
              <p className="xc-eng-current">
                请先在上方「丝杠执行器选型初算」填齐目标、传动链及候选电机的同点转速和扭矩。
              </p>
            )}
          </div>
          <Button type="button" disabled={!ready || disabled} onClick={() => void run("collect")}>
            {busy === "collect" ? "正在检查装配…" : "连接 SOLIDWORKS 并执行工程检查"}
          </Button>
        </section>
        <div className="xc-eng-controls">
          {item ? (
            <label>
              检查记录
              <select
                className="fleet-input"
                value={item.id}
                disabled={!!busy}
                onChange={(e) => {
                  setSelected(e.target.value)
                  setMessage(null)
                }}
              >
                {items.map((row, index) => (
                  <option key={row.id} value={row.id}>
                    #{items.length - index} · {when(row.createdAt)} · {tag(row)} · {state(row)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p>{loading ? "正在读取本机记录…" : failed ? "记录不可用" : "暂无检查记录"}</p>
          )}
          <Button type="button" variant="outline" disabled={loading || !!busy} onClick={() => void refresh()}>
            刷新检查记录
          </Button>
        </div>
        {failed && (
          <p role="alert" className="xc-attention">
            读取失败。已显示的历史可能过期，请刷新后再操作。
          </p>
        )}
        {!failed && damaged > 0 && (
          <p role="alert" className="xc-attention">
            已跳过 {damaged} 条损坏的工程记录。请保留原始工程文件，必要时重新检查。其他记录仍可使用。
          </p>
        )}
        {item && <EngineeringSnapshot key={item.id} item={item} />}
        {item && (
          <>
            {differs && (
              <p className="xc-attention">
                上方初算与所选记录不同。导出和验收使用所选记录。若要采用当前工作点，请重新检查。
              </p>
            )}
            <p>
              发起六岗验收前需确认。所选模型将收到计算数值、数量、匿名行号和摘要，可能计费。原始文件、路径和零件名称留在本机。
              {item.parts.length > 60 && "匿名数量仅列前 60 行，完整明细见本机 BOM。"}
            </p>
            <div className="xc-eng-actions">
              <Button type="button" disabled={disabled || blocked(item)} onClick={() => void run("start")}>
                {busy === "start" ? "等待确认…" : "发起六岗资料验收"}
              </Button>
              <Button type="button" variant="outline" disabled={disabled} onClick={() => void run("export")}>
                {busy === "export" ? "正在导出…" : "导出工程文件 ZIP"}
              </Button>
            </div>
          </>
        )}
        {message && <p role={message.error ? "alert" : "status"}>{message.text}</p>}
      </div>
    </details>
  )
}

function EngineeringSnapshot({ item }: { item: EngineeringReceipt }) {
  const { inputs, parts, files, clashes } = item
  const p = sizeActuator(inputs).result?.point
  return (
    <section className="xc-eng-snapshot" aria-label="所选检查快照">
      <div className="xc-eng-heading">
        <h3>
          {tag(item)} · {state(item)}
        </h3>
        <span>{when(item.createdAt)}</span>
      </div>
      <p>
        检查编号　<code>{item.id}</code>
      </p>
      <p>
        SOLIDWORKS {item.revision} · 配置 {item.configuration} · {parts.reduce((sum, row) => sum + row.quantity, 0)} 件
        · {parts.length} 行 BOM · {clashes.length} 对静态干涉
      </p>
      {item.configurations && (
        <p>
          配置复核 {item.configurations.length} 个 ·{" "}
          {
            item.configurations.filter(
              (configuration) => configuration.resolved && !configuration.needsRebuild && !configuration.clashes.length,
            ).length
          }{" "}
          个通过
        </p>
      )}
      {item.motion && (
        <p>
          运动包络 {item.motion.startMm}–{item.motion.endMm} mm · {item.motion.points.length} 点 · 最小间隙{" "}
          {n(item.motion.minClearanceMm)} mm · {item.motion.status === "passed" ? "通过" : "阻断"}
        </p>
      )}
      {item.tolerances && (
        <p>
          公差间隙 {item.tolerances.length} 项 ·{" "}
          {item.tolerances.filter((tolerance) => tolerance.status === "passed").length} 项通过
        </p>
      )}
      {item.demo && <p className="xc-attention">演练记录，仅验证流程，不作为正式工程验收依据。</p>}
      {item.stale && <p className="xc-attention">来源或文件已变化。此快照仅供追溯，请重新检查。</p>}
      {!completeFiles(item) && (
        <p className="xc-attention">传动计算、模型快照、干涉报告和 BOM 必须齐全，请重新检查。</p>
      )}
      {blocked(item) && !item.stale && !item.issues.length && completeFiles(item) && (
        <p className="xc-attention">当前记录未满足提交条件。请补齐文件、核对工作点并处理干涉后重新检查。</p>
      )}
      {item.issues.length > 0 && (
        <ul className="list-disc pl-5">
          {item.issues.map((issue, i) => (
            <li key={i}>{issue}</li>
          ))}
        </ul>
      )}
      {p && (
        <div className="xc-eng-criteria">
          <p>
            推力 {n(p.forceN)} N · 目标 ≥ {inputs.targetN} N · {p.forceDeltaN < 0 ? "不足" : "达到目标"}
          </p>
          <p>
            速度 {n(p.speedMmS)} mm/s · 目标 ≥ {inputs.targetMmS} mm/s · {p.speedDeltaMmS < 0 ? "不足" : "达到目标"}
          </p>
        </div>
      )}
      <details>
        <summary>本次计算输入与结果</summary>
        <dl className="xc-eng-fields">
          {(Object.keys(sizingFields) as (keyof typeof sizingFields)[]).map((key) => (
            <div key={key}>
              <dt>{sizingFields[key]}</dt>
              <dd>{inputs[key]}</dd>
            </div>
          ))}
        </dl>
        {p && (
          <p>
            轴功率 {n(p.motorW)} W · 经传动后 {n(p.transmittedW)} W · 直线输出 {n(p.usefulW)} W
          </p>
        )}
      </details>
      {clashes.length > 0 && (
        <details open>
          <summary>静态干涉明细 · {clashes.length} 对</summary>
          <ul className="xc-eng-list">
            {clashes.map((entry, i) => (
              <li key={i}>
                {entry.first} ↔ {entry.second}　{n(entry.volumeMm3)} mm³
              </li>
            ))}
          </ul>
        </details>
      )}
      {item.motion && (
        <details open={item.motion.status === "blocked"}>
          <summary>全行程运动包络 · {item.motion.points.length} 个采样点</summary>
          <p>
            轴 {item.motion.axis.toUpperCase()} · 运动实例 {item.motion.movingInstances.join("、")} · 最大干涉{" "}
            {n(item.motion.maxInterferenceMm3)} mm³
          </p>
          <ul className="xc-eng-list">
            {item.motion.points.map((point) => (
              <li key={point.index}>
                #{point.index + 1} · {n(point.positionMm)} mm · 最小间隙 {n(point.minClearanceMm)} mm ·{" "}
                {point.status === "passed" ? "通过" : "阻断（" + point.clashes.length + " 对干涉）"}
              </li>
            ))}
          </ul>
        </details>
      )}
      {item.tolerances && (
        <details>
          <summary>公差间隙复核 · {item.tolerances.length} 项</summary>
          <ul className="xc-eng-list">
            {item.tolerances.map((tolerance) => (
              <li key={tolerance.id}>
                {tolerance.label} · 最坏间隙 {n(tolerance.worstCaseClearanceMm)} mm · 要求 ≥{" "}
                {n(tolerance.requiredClearanceMm)} mm · {tolerance.status === "passed" ? "通过" : "阻断"}
              </li>
            ))}
          </ul>
        </details>
      )}
      {item.evidence && (
        <details>
          <summary>可追溯证据 · {item.evidence.length} 项</summary>
          <ul className="xc-eng-list">
            {item.evidence.map((entry) => (
              <li key={entry.id}>
                {entry.id} · {entry.kind} · {entry.status} · <code>{entry.sha256}</code>
              </li>
            ))}
          </ul>
        </details>
      )}
      <details>
        <summary>零件与 BOM · {parts.length} 行</summary>
        <p>零件代号取自文件名，不代表受控物料号。展开代号查看实例及文件摘要。</p>
        <div className="xc-eng-scroll" role="region" aria-label="装配零件明细" tabIndex={0}>
          <table>
            <caption className="sr-only">当前配置的平级零件与装配实例</caption>
            <thead>
              <tr>
                <th scope="col">零件代号</th>
                <th scope="col">配置</th>
                <th scope="col">数量</th>
              </tr>
            </thead>
            <tbody>
              {parts.map((part, i) => (
                <tr key={i}>
                  <th scope="row">
                    <details>
                      <summary>
                        <span className="xc-eng-muted">{"P" + String(i + 1).padStart(3, "0")} </span>
                        {part.code}
                      </summary>
                      <p>实例　{part.instances.join("、")}</p>
                      <p>
                        SHA-256　<code>{part.sha256}</code>
                      </p>
                    </details>
                  </th>
                  <td>{part.configuration}</td>
                  <td>{part.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <details>
        <summary>工程文件与 SHA-256 · {files.length} 份</summary>
        <ul className="xc-eng-list">
          <li>
            检查摘要　<code>{item.digest}</code>
          </li>
          <li>
            装配文件　<code>{item.assemblySha256}</code>
          </li>
          {files.map((file) => (
            <li key={file.name}>
              {file.name} · {file.size.toLocaleString("zh-CN")} 字节　<code>{file.sha256}</code>
            </li>
          ))}
        </ul>
      </details>
      <p className="xc-eng-muted">此处为所选记录的工作点。静态检查仅覆盖当时配置，不能代替全行程复核或制造批准。</p>
    </section>
  )
}
