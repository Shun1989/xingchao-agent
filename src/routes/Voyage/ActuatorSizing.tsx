import type { SizingInput, SizingKey, SizingResult } from "@/domain/xingchao/actuator-sizing.ts"

import * as React from "react"
import { EngineeringChecks } from "./EngineeringChecks.tsx"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  sizeActuator,
  sizingDraft,
  sizingExample,
  sizingFields,
  sizingNumber as n,
} from "@/domain/xingchao/actuator-sizing.ts"

const empty = Object.fromEntries(Object.keys(sizingFields).map((key) => [key, ""])) as SizingInput
const groups = [
  ["目标工作点", ["targetN", "targetMmS"]],
  ["传动链", ["ratio", "leadMm", "gearPct", "screwPct"]],
  ["候选电机 · 仅反求时两项均留空", ["motorRpm", "torqueNm"]],
] as const

export function ActuatorSizing({
  onDraft,
  hasDraft,
  onEngineeringStarted,
}: {
  onDraft: (text: string) => void
  hasDraft: boolean
  onEngineeringStarted?: () => void
}) {
  const id = React.useId()
  const [inputs, setInputs] = React.useState<SizingInput>(empty)
  const [demo, setDemo] = React.useState(false)
  const [visited, setVisited] = React.useState<Partial<Record<SizingKey, boolean>>>({})
  const { result, errors } = sizeActuator(inputs)
  const blank = Object.values(inputs).every((value) => !value.trim())
  const reset = (example: boolean) => {
    setInputs(example ? sizingExample : empty)
    setVisited({})
    setDemo(example)
  }
  return (
    <>
      <details className="min-w-0 space-y-4 border-t pt-3 text-sm leading-relaxed [overflow-wrap:anywhere] tabular-nums">
        <summary className="cursor-pointer rounded font-semibold focus-visible:ring-2 focus-visible:ring-ring">
          丝杠执行器选型初算
        </summary>
        <p>电机 → 减速器 → 丝杠。按匀速正驱、效率恒定估算。请用同一负载点的转速与扭矩，勿拼接空载转速与堵转扭矩。</p>
        <div className="flex flex-wrap items-center gap-3">
          {blank && !demo ? (
            <Button type="button" variant="outline" onClick={() => reset(true)}>
              填入演练示例
            </Button>
          ) : (
            <Button type="button" variant="outline" onClick={() => reset(false)}>
              清空初算
            </Button>
          )}
          {demo && <span>演练数据 · 修改后仍按演练处理，正式录入前请先清空。</span>}
        </div>
        {groups.map(([title, keys]) => (
          <fieldset key={title} className="min-w-0">
            <legend className="mb-2 font-medium">{title}</legend>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-3">
              {keys.map((key) => {
                const issue = visited[key] ? errors[key] : undefined
                const fieldId = id + "-" + key
                return (
                  <div key={key} className="min-w-0">
                    <label htmlFor={fieldId}>{sizingFields[key]}</label>
                    <Input
                      id={fieldId}
                      className="mt-1"
                      inputMode="decimal"
                      autoComplete="off"
                      value={inputs[key]}
                      required={key !== "motorRpm" && key !== "torqueNm"}
                      aria-invalid={!!issue}
                      aria-describedby={issue ? fieldId + "-issue" : undefined}
                      onBlur={() => setVisited((prev) => ({ ...prev, [key]: true }))}
                      onChange={(event) => setInputs({ ...inputs, [key]: event.target.value })}
                    />
                    {issue && (
                      <p className="mt-1 text-destructive" id={fieldId + "-issue"}>
                        {issue}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          </fieldset>
        ))}
        <div role="status" className="font-medium">
          {result ? (
            <>
              反求电机轴工作点约 {n(result.requiredRpm)} r/min · {n(result.requiredTorqueNm)} N·m ·{" "}
              {n(result.requiredW)} W
            </>
          ) : blank ? (
            "填写目标和传动链的六项数值即可反求电机需求。"
          ) : (
            "待补正　" + (Object.keys(errors) as SizingKey[]).map((key) => sizingFields[key]).join("、")
          )}
        </div>
        {result && <SizingDetails result={result} />}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            disabled={!result || hasDraft}
            onClick={() => {
              if (result && !hasDraft) onDraft(sizingDraft(result, demo))
            }}
          >
            起草传动复核任务
          </Button>
          <p className="text-muted-foreground">
            {hasDraft ? "目标框已有内容。请先保留或清空原稿。" : "仅填入目标框，确认执行前请核对输入和来源。"}
          </p>
        </div>
      </details>
      {onEngineeringStarted && <EngineeringChecks result={result} demo={demo} onStarted={onEngineeringStarted} />}
    </>
  )
}

function change(value: number) {
  return value === 0 ? "与目标相同" : value > 0 ? "高于目标 " + n(value) + "%" : "低于目标 " + n(-value) + "%"
}

function SizingDetails({ result }: { result: SizingResult }) {
  const { point: p, totalEfficiency } = result
  return (
    <>
      {p ? (
        <dl className="space-y-2 border-y py-3">
          <div>
            <dt className="font-medium">轴向推力 {n(p.forceN)} N</dt>
            <dd>
              {change(p.forceMarginPct)} · 差值 {n(p.forceDeltaN)} N
            </dd>
          </div>
          <div>
            <dt className="font-medium">直线速度 {n(p.speedMmS)} mm/s</dt>
            <dd>
              {change(p.speedMarginPct)} · 差值 {n(p.speedDeltaMmS)} mm/s
            </dd>
          </div>
          <div>
            <dt className="font-medium">固定电机工作点下的减速比范围</dt>
            <dd>
              推力要求 i ≥ {n(p.minRatio)}，速度要求 i ≤ {n(p.maxRatio)}。
              {p.ratioConflict ? "无交集，请复核电机工作点、效率和目标。" : "还需核对可选速比和实际效率。"}
            </dd>
          </div>
        </dl>
      ) : (
        <p>还未核对候选电机。填写同一工作点的转速与扭矩，可查看推力、速度余量和功率。</p>
      )}
      <details className="space-y-2">
        <summary className="cursor-pointer rounded font-medium focus-visible:ring-2 focus-visible:ring-ring">
          计算过程与依据
        </summary>
        <p>总效率 η = 减速器效率 × 丝杠正向效率 = {n(totalEfficiency * 100)}%。导程 L 用 mm/rev，扭矩 T 用 N·m。</p>
        <p>反求电机　n = 60vi / L，T = FL / (2000πηi)，轴功率 P = Fv / (1000η)。</p>
        {p && (
          <>
            <p>
              减速器输出　n / i = {n(p.screwRpm)} r/min，T × i × 减速器效率 = {n(p.screwTorqueNm)} N·m。
            </p>
            <p>丝杠输出　F = 2000π × 丝杠扭矩 × 丝杠正向效率 / L，v = 丝杠转速 × L / 60。余量为差值除以目标值。</p>
            <p>
              功率核对　电机轴 2πnT / 60 = {n(p.motorW)} W，乘总效率为 {n(p.transmittedW)} W。直线输出 Fv / 1000 ={" "}
              {n(p.usefulW)} W。
            </p>
          </>
        )}
        <p className="text-muted-foreground">
          依据为东方马达减速器输出关系与 THK B15-7
          正向推力公式。反求只计算所需电机工作点，不分析反驱、自锁或启动冲击。初算不代替实测和制造批准。
        </p>
      </details>
    </>
  )
}
