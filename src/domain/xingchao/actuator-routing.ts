import type { RuntimeFleetIndex } from "./runtime-fleet.ts"

import { isManagedSeatGoal } from "./seat-dvp.ts"
import { legionCrew } from "./seat-handoff.ts"

export const actuatorRoles = {
  input: "actuator-captain",
  transmission: "transmission-specialist",
  modeling: "parametric-modeler",
  assembly: "assembly-inspector",
  drawing: "drawing-bom-specialist",
  acceptance: "acceptance-curator",
} as const
export type ActuatorRole = keyof typeof actuatorRoles
export type ActuatorRule = readonly [ActuatorRole, string]

// Accepted vocabulary. Reproduce the selection with scripts/tune-actuator-routing.ts.
export const actuatorRules: ActuatorRule[] = [
  ["input", "设计输入"],
  ["input", "需求澄清"],
  ["input", "工况和假设"],
  ["input", "设计目标"],
  ["input", "输入缺项"],
  ["input", "风险登记"],
  ["input", "需求变更"],
  ["transmission", "传动"],
  ["transmission", "齿轮"],
  ["transmission", "减速器"],
  ["transmission", "载荷谱"],
  ["transmission", "扭矩"],
  ["transmission", "速比"],
  ["transmission", "蜗杆"],
  ["transmission", "丝杠"],
  ["transmission", "电机匹配"],
  ["transmission", "耐久工况"],
  ["modeling", "solidworks"],
  ["modeling", "参数化建模"],
  ["modeling", "参数与特征"],
  ["modeling", "模型重建"],
  ["modeling", "三维模型"],
  ["modeling", "cad"],
  ["modeling", "step"],
  ["assembly", "装配"],
  ["assembly", "干涉"],
  ["assembly", "接口检查"],
  ["assembly", "组件核对"],
  ["assembly", "配合间隙"],
  ["assembly", "引用迁移"],
  ["drawing", "工程图"],
  ["drawing", "bom"],
  ["drawing", "物料清单"],
  ["drawing", "图纸"],
  ["drawing", "制造标注"],
  ["drawing", "零件明细"],
  ["drawing", "数量一致性"],
  ["acceptance", "验收"],
  ["acceptance", "失败复盘"],
  ["acceptance", "回归测试"],
  ["acceptance", "证据与验证"],
  ["acceptance", "经验复盘"],
  ["acceptance", "来源索引"],
  ["acceptance", "验证记录"],
  ["acceptance", "审查清单"],
]

const domain =
  /执行器|减速器|电动撑杆|座椅滑轨|传动机构|齿轮箱|电驱总成|丝杠副|蜗杆副|电动尾门|\b(?:actuators?|gearbox)\b/u
const unrelated =
  /翻译|润色|宣传文案|短视频|科普文章|销售文案|海报|面试题|岗位招聘|新闻稿|写一篇|写一首|utf-?8|字节序|游戏攻略|软件物料清单|\bsbom\b/u
const negative =
  /(?:不要|无需|暂不|不涉及|不含|不看|不查|不做|不用|不执行|勿做|排除|忽略|跳过|不考虑)[^，,；;。！？!\n]{0,12}$/u
const focus =
  /(?:只需|只做|只看|只查|只核对|仅做|重点|优先|任务是|交付物是|最终交付|改为|请先)[^，,；;。！？!\n]{0,12}$/u

/** Choose a named member, never an arbitrary agent mentioned in the goal or a content pack label. */
export function actuatorAssignment(
  goal: string,
  fleet: RuntimeFleetIndex,
  rules: readonly ActuatorRule[] = actuatorRules,
) {
  const crew = fleet.crewById.get(legionCrew)
  const origin = fleet.snapshot.sources.crews[legionCrew]
  if (
    !crew ||
    origin?.kind !== "installed" ||
    origin.packId !== "actuator-design-legion" ||
    origin.packVersion !== "1.0.1" ||
    isManagedSeatGoal(goal)
  )
    return
  const text = goal.normalize("NFKC").toLowerCase()
  if (unrelated.test(text)) return
  let best: { role: ActuatorRole; signal: string; score: number; at: number } | undefined
  for (const [role, signal] of rules) {
    if (!signal) continue
    for (let at = text.indexOf(signal); at >= 0; at = text.indexOf(signal, at + signal.length)) {
      if (/^[a-z]/u.test(signal) && /[a-z0-9]/u.test(text[at - 1] ?? "")) continue
      if (/[a-z]$/u.test(signal) && /[a-z0-9]/u.test(text[at + signal.length] ?? "")) continue
      const before = text.slice(Math.max(0, at - 20), at)
      if (negative.test(before)) continue
      const score = (focus.test(before) ? 10 : 0) + Math.min(signal.length, 4)
      if (!best || score > best.score || (score === best.score && at > best.at)) best = { role, signal, score, at }
    }
  }
  if (!best) return
  const id = origin.packId + "--" + actuatorRoles[best.role]
  const agent = fleet.agentById.get(id)
  const owner = fleet.snapshot.sources.agents[id]
  if (
    !agent ||
    !crew.memberIds.includes(id) ||
    agent.crewId !== crew.id ||
    owner?.kind !== origin.kind ||
    owner.packId !== origin.packId ||
    owner.packVersion !== origin.packVersion ||
    (best.role === "input" ? agent.role !== "captain" || id !== crew.captainId : agent.role !== "crew")
  )
    return
  // A lone "验收记录" or "建模" may specialize an already chosen Legion but must not claim a general task.
  return { role: best.role, signal: best.signal, agent, bonus: domain.test(text) ? 18 : 0 }
}
