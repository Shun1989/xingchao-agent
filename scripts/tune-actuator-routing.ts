import type { ActuatorRole, ActuatorRule } from "../src/domain/xingchao/actuator-routing.ts"

import assert from "node:assert/strict"
import { readFile, writeFile } from "node:fs/promises"
import { actuatorAssignment, actuatorRoles, actuatorRules } from "../src/domain/xingchao/actuator-routing.ts"
import { originalFleetPack, validateContentPack } from "../src/domain/xingchao/content-pack.ts"
import { draftMission } from "../src/domain/xingchao/routing.ts"
import { buildRuntimeContentCatalog } from "../src/domain/xingchao/runtime-catalog.ts"
import { indexRuntimeFleet, projectRuntimeFleetCatalog } from "../src/domain/xingchao/runtime-fleet.ts"
import { legionCrew } from "../src/domain/xingchao/seat-handoff.ts"

const manifest = JSON.parse(await readFile("content-packs/actuator-design-legion/manifest.json", "utf8"))
const fleet = indexRuntimeFleet(
  projectRuntimeFleetCatalog(buildRuntimeContentCatalog(originalFleetPack, [validateContentPack(manifest)])),
)

// Fixed examples and labels, independent of the shipped vocabulary. "none" means no named override.
type Label = ActuatorRole | "none"
const trainingGroups: Record<Label, string[]> = {
  input: [
    "座椅执行器先核对设计输入中欠缺的接口尺寸",
    "调节执行器需求澄清会需要哪些问题",
    "请把执行器工况和假设分栏记录",
    "执行器设计目标要从客户要求逐项提取",
    "帮我列执行器输入缺项与责任人",
    "智能执行器总体风险登记要逐条给出处置人",
    "重评执行器需求变更对接口的影响",
    "执行器不要做工程图，只做设计输入",
    "电动尾门机构先判断设计目标，暂不计算齿轮",
  ],
  transmission: [
    "比较这台执行器的两种传动路线",
    "座椅电动撑杆的齿轮怎样选材",
    "电动尾门减速器选型",
    "重新计算调节执行器的峰值载荷谱",
    "执行器输出扭矩需要保留单位",
    "座椅滑轨速比怎么拆分",
    "电动尾门蜗杆自锁条件有哪些",
    "执行器丝杠导程如何核算",
    "列执行器电机匹配时应核对的功率数据",
    "齿轮箱材料状态对许用值有什么影响",
    "验证执行器耐久工况是否覆盖堵转",
    "执行器有图纸，重点复核速比",
    "这套执行器只看扭矩，不用核对 BOM",
  ],
  modeling: [
    "在 SolidWorks 里构建执行器的导向套",
    "执行器壳体参数化建模分几步",
    "执行器壳体的参数与特征对应表",
    "执行器的模型重建失败如何找断掉的父引用",
    "座椅滑轨三维模型的特征树需整理",
    "执行器 CAD 环境下先复开再保存",
    "请检查执行器 STEP 转换的几何变化",
    "执行器齿轮完成后重点模型重建",
    "执行器不要做 BOM，只做参数化建模",
  ],
  assembly: [
    "核对执行器装配时从动件自由度",
    "执行器转到极限位置时有哪些干涉",
    "执行器壳体与端盖的接口检查",
    "执行器组件核对要按实例展开",
    "座椅滑轨配合间隙的公差叠加",
    "执行器异地复开与引用迁移",
    "执行器工程图稍后处理，优先核对装配",
    "执行器不做 CAD，只看干涉",
  ],
  drawing: [
    "输出执行器工程图中的未注公差",
    "对照执行器 BOM 的组件实例数量",
    "执行器物料清单按层级展开",
    "识别齿轮箱图纸中的版本差异",
    "核对执行器制造标注缺项",
    "减速器零件明细按图号汇总",
    "执行器各版本的数量一致性清单",
    "执行器不看装配，改为核对图纸",
    "执行器已有 CAD，最终交付 BOM",
  ],
  acceptance: [
    "整理执行器验收证据，列出未验证项",
    "执行器失效返修后的失败复盘",
    "执行器改进后安排回归测试",
    "执行器证据与验证状态分开列明",
    "执行器经验复盘，需要保留冲突",
    "执行器历史案例补充来源索引",
    "标出执行器验证记录里未覆盖的样件",
    "执行器项目收尾审查清单",
    "不要重复执行器建模，只需验收",
    "执行器有工程图，优先整理验证记录",
  ],
  none: [
    "写一篇执行器宣传文案",
    "执行器任务不做传动计算",
    "执行器暂不涉及 SolidWorks 建模",
    "座椅调节执行器需求交接\n项目：DEMO\n依据：传动",
    "座椅调节执行器 DVP&R 验证计划\n样件配置：执行器装配",
    "机械设计与开发负责人",
    "先看文件接口和通用状态，登记版本和条件",
    "汇报方案、安装流程和交付范围",
    "输出软件的回归报告",
    "分解工作清单并检查进度",
    "复核产品制造数量",
    "阶段结果需要审核",
    "估算数据模型和训练参数",
    "需要功率与性能对比",
    "将表格按明细汇总",
    "总成发布前核对零件资料",
  ],
}
const training = Object.entries(trainingGroups).flatMap(([role, examples]) =>
  examples.map((text, index) => ({ id: role + "-" + (index + 1), text, role })),
)
const groups: Record<ActuatorRole, string[]> = {
  input: ["设计输入", "需求澄清", "工况和假设", "设计目标", "输入缺项", "风险登记", "需求变更"],
  transmission: [
    "传动",
    "齿轮",
    "减速器",
    "载荷谱",
    "扭矩",
    "速比",
    "蜗杆",
    "丝杠",
    "电机匹配",
    "材料状态",
    "耐久工况",
  ],
  modeling: ["solidworks", "参数化建模", "参数与特征", "模型重建", "三维模型", "cad", "step"],
  assembly: ["装配", "干涉", "接口检查", "组件核对", "配合间隙", "引用迁移"],
  drawing: ["工程图", "bom", "物料清单", "图纸", "制造标注", "零件明细", "数量一致性"],
  acceptance: ["验收", "失败复盘", "回归测试", "证据与验证", "经验复盘", "来源索引", "验证记录", "审查清单"],
}
const terms = Object.entries(groups).flatMap(([role, signals]) =>
  signals.map((signal) => [role as ActuatorRole, signal] as const),
)
const alternatives: ActuatorRule[] = [
  ["input", "输入表格"],
  ["input", "负责人"],
  ["transmission", "电机"],
  ["transmission", "机械"],
  ["modeling", "模型"],
  ["modeling", "几何"],
  ["assembly", "检查"],
  ["assembly", "安装"],
  ["drawing", "数量"],
  ["drawing", "清单"],
  ["acceptance", "验证"],
  ["acceptance", "复核"],
  ["input", "开发"],
  ["transmission", "选型"],
  ["modeling", "设计"],
  ["assembly", "总成"],
  ["drawing", "文件"],
  ["acceptance", "结果"],
  ["input", "流程"],
  ["transmission", "性能"],
  ["modeling", "版本"],
  ["assembly", "接口"],
  ["drawing", "标注"],
  ["acceptance", "报告"],
  ["input", "方案"],
  ["transmission", "强度"],
  ["modeling", "参数"],
  ["assembly", "装配体"],
  ["drawing", "零件"],
  ["acceptance", "状态"],
  ["input", "任务"],
  ["transmission", "驱动"],
  ["modeling", "草图"],
  ["assembly", "配件"],
  ["drawing", "发布"],
  ["acceptance", "清单"],
  ["input", "范围"],
  ["transmission", "输出"],
  ["modeling", "特征"],
  ["assembly", "安装检查"],
  ["drawing", "图档"],
  ["acceptance", "复验"],
  ["input", "条件"],
  ["transmission", "电气"],
  ["modeling", "实体"],
  ["assembly", "配合"],
  ["drawing", "制造"],
  ["acceptance", "审核"],
  ["input", "交付"],
  ["transmission", "功率"],
  ["modeling", "可编辑"],
  ["assembly", "间隙"],
  ["drawing", "明细"],
  ["acceptance", "收口"],
]

const candidates = [...terms, ...alternatives]
assert.equal(new Set(candidates.map(([role, signal]) => role + "/" + signal)).size, 100)
assert.equal(candidates.length, 100)
assert.equal(new Set(training.map((row) => row.text)).size, training.length)
const evaluate = (rules: readonly ActuatorRule[]) =>
  training
    .filter((row) => (actuatorAssignment(row.text, fleet, rules)?.role ?? "none") === row.role)
    .map((row) => row.id)
const accepted: ActuatorRule[] = []
let current = evaluate(accepted)
const baselineTrain = current.length
const rows = ["轮次\t候选信号\t目标职责\t采纳前正确数\t候选正确数\t新增命中案例\t退步案例\t决策\t依据"]
for (const [i, rule] of candidates.entries()) {
  const next = evaluate([...accepted, rule])
  const fixed = next.filter((id) => !current.includes(id))
  const lost = current.filter((id) => !next.includes(id))
  const adopt = next.length > current.length && !lost.length
  rows.push(
    [
      i + 1,
      rule[1],
      rule[0],
      current.length,
      next.length,
      fixed.join(",") || "-",
      lost.join(",") || "-",
      adopt ? "accepted" : "rejected",
      lost.length ? "已有正确案例退步" : adopt ? "有增益且无退步" : "无新增正确案例",
    ].join("\t"),
  )
  if (adopt) {
    accepted.push(rule)
    current = next
  }
}
assert.deepEqual(accepted, actuatorRules, "Production vocabulary must equal the selected rules")

// Evaluate only after all decisions are final. Exercise full mission assembly, not just keyword matching.
const holdout: Record<ActuatorRole, string[]> = {
  input: [
    "针对右侧执行器补全输入缺项，列出判据责任方",
    "先把两版滑轨执行器的需求变更拉通，忽略验收",
    "客户改了行程，请更新执行器设计输入及其文档依据",
  ],
  transmission: ["给新执行器做双级速比校核", "模块化执行器的蜗杆效率怎么评估", "从座椅滑轨电流推算扭矩边界"],
  modeling: [
    "锁体执行器 CAD 几何如何保持参数关联",
    "执行器导向板改厚后安排模型重建",
    "用 ＳＯＬＩＤＷＯＲＫＳ 规划座椅执行器输出轴",
  ],
  assembly: [
    "执行器箱盖与轴承外圈之间有没有干涉",
    "更改调节执行器之后安排接口检查",
    "这是执行器 BOM，重点排查装配偏移",
  ],
  drawing: [
    "请针对执行器梳理制造标注的遗漏",
    "电动尾门驱动端的ＢＯＭ和用量请分层列出",
    "从最新执行器三维模型中梳理零件明细",
  ],
  acceptance: ["电动撑杆更改后核对回归测试的证据", "对执行器低温失效进行失败复盘", "减速器开发收尾，整理验证记录"],
}
const evaluations = ["样本\t期望职责\t实际专员\t通过\t任务"]
let passed = 0
for (const [role, texts] of Object.entries(holdout))
  for (const [index, text] of texts.entries()) {
    assert.ok(!training.some((sample) => sample.text === text))
    const mission = draftMission(text, fleet)
    const actual = mission.nodes.find((node) => node.id === legionCrew + "-execute")?.agentId
    const ok =
      mission.primaryCrewId === legionCrew &&
      actual === "actuator-design-legion--" + actuatorRoles[role as ActuatorRole]
    if (ok) passed++
    evaluations.push([role + "-" + (index + 1), role, actual ?? "无", ok ? "是" : "否", text].join("\t"))
  }
const total = evaluations.length - 1
assert.equal(total, 18)
const markdown = [
  "# 执行器专业舰队路由调优记录",
  "",
  "本次在执行器设计军团 1.0.1 上逐轮试用 100 条候选词。每轮用完整人工编写样本核对专员意图和无需指定专员的场景。候选要增加正确案例数且不损失任何原有正确项才采纳。下一轮沿用已采纳的规则。脚本校验最终词表与应用内实际词表完全一致。",
  "",
  "初始分数只衡量新规则能否准确指名专员或正确保持原路由。空词表均保持原路由，因此初始分数对应无需指名的场景数。原应用会把普通任务交给名单内首位专员。初始分数不能解释为旧版整体准确率。",
  "",
  "| 评估范围 | 结果 |",
  "| --- | ---: |",
  "| 规则调优轮数 | 100 |",
  "| 初始意图命中 | " + baselineTrain + " / " + training.length + " |",
  "| 最终意图命中 | " + current.length + " / " + training.length + " |",
  "| 采纳 / 拒绝 | " + accepted.length + " / " + (100 - accepted.length) + " |",
  "| 保留任务的主团和执行节点同时正确 | " + passed + " / " + total + " |",
  "",
  "保留任务只在规则确定后运行，覆盖需求、传动、建模、装配、工程图与 BOM、验收复盘六种职责。实测使用当前航海图草案生成函数。样本为手工编写，无法证明所有自然语言、复杂否定及多意图均被正确识别。每次普通任务仍只选一名军团执行人。需求交接与 DVP&R 继续由专用流程处理。未启动模型、CAD 或实物试验。",
  "",
  "[逐轮反馈](routing-iterations.tsv) · [保留任务与实际分派](routing-holdout.tsv) · [训练案例与复算脚本](../../scripts/tune-actuator-routing.ts)",
  "",
  "在仓库根目录运行 node.exe --experimental-strip-types scripts/tune-actuator-routing.ts 重建结果。",
  "",
]
await writeFile("docs/product-benchmark/routing-iterations.tsv", rows.join("\n") + "\n", "utf8")
await writeFile("docs/product-benchmark/routing-holdout.tsv", evaluations.join("\n") + "\n", "utf8")
await writeFile("docs/product-benchmark/routing.md", markdown.join("\n"), "utf8")
console.log(
  JSON.stringify({
    rounds: candidates.length,
    accepted: accepted.length,
    baselineTrain,
    train: current.length,
    totalTrain: training.length,
    passed,
    total,
  }),
)
assert.equal(passed, total, "Review the held-out routing failures before publication")
