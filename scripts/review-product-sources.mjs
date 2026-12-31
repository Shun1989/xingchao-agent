// Offline, reproducible retrieval over the same beta.8 snapshot used for both product reviews.
// Each query gets its own bounded Worker. Workers receive read-only inputs and never write reports.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFile, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads"

const base = "7fa62d97a7ad908bf79696327073cfbc752517d0"
const directory = new URL("../docs/product-benchmark/", import.meta.url)
const root = fileURLToPath(new URL("../", import.meta.url))
const hash = (value) => createHash("sha256").update(value).digest("hex")

// Cross-language concepts. The first phrase is the display label. A lexical match
// narrows down where a reviewer can look. It never establishes conformance.
const concepts = [
  "角色 岗位 人员 责任人 负责人 谁 交接人 captain role owner author agent",
  "编队 舰队 军团 主团 支援团 团队 岗位 crew legion fleet",
  "权限 授权 批准 确认 审批 许可 允许 放行 签字 签核 permission approve approval confirm authority",
  "编排 节点 分派 分工 前序 依赖 调度 dispatch route graph orchestration scheduler dependencies",
  "工具 连接 注册 求解器 内核 插件 接入 CAD tool runtime connector plugin",
  "项目 项目号 工程代号 project identity",
  "需求 目标 工况 handoff requirement input goal",
  "变更 修改 改动 调整 更正 修订 差异 changed affected change update diff",
  "版本 版次 同版 新版 旧版 升版 换版 基线 旧图 revision version snapshot",
  "过期 失效 替代 现行 作废 旧版 stale obsolete superseded supersede",
  "来源 出处 证据 依据 原件 引用 定位 参考 source evidence reference provenance",
  "知识 经验 方法库 资料 knowledge document sourceIds",
  "技能 技能包 方法 skill skills",
  "安装 选用 激活 选中 内容包 启用 installed selection selected pack install",
  "绑定 摘要 哈希 SHA SHA256 SHA-256 指纹 hash binding sha256 digest",
  "记忆 偏好 回忆 约定 记住 memory preference context",
  "设计 图纸 零件 设计岗 design part drawing geometry",
  "装配 干涉 组件 碰撞 配合 间隙 assembly contact interference clearance",
  "传动 计算 估算 重算 复算 齿轮 载荷 扭矩 转速 减速器 motor torque gear ratio load calculation transmission",
  "模型 建模 特征 SolidWorks CAD 重建 几何 复开 reopen model solid rebuild",
  "物料 BOM 清单 料号 数量 代号 parts quantity bom",
  "风险 假设 预期 未验证 assumption risk hypotheses",
  "计划 DVP DV 验证项 试验规划 plan dvp verification",
  "配置 设备 夹具 方法 校准 装夹 equipment configuration calibration method fixture",
  "行程 读数 测量 数值 实测 精度 尺寸 转角 判据 公差 上下限 单位 区间 travel measurement measured reading criterion limit tolerance unit",
  "样件 逐件 原件 样本 同件 一件 本件 单件 多件 sample specimen piece",
  "初测 初始 首轮 initial",
  "异常 超差 未关闭 未决 问题 失败 偏差 闭环 退回 failed failure unresolved open closed exception return",
  "整改 措施 原因 返修 返工 correction cause corrective action",
  "复验 重测 再验证 重新验证 retest recheck",
  "复核 评审 独立 复审 重评 签核 接收 核对人 处置 review reviewer independent decision accept",
  "附件 PDF 文件头 附件名 attachment pdf",
  "报告 记录单 单据 JSON 报表 清单 report json trace",
  "模板 空白 预填 草稿 draft template",
  "导入 装载 加载 读取 读入 数据源 import load read",
  "导出 另存 分享 外发 交付 输出 传出 文件包 export save markdown deliverable",
  "时间 日期 到期 截止 周期 定时 何时 提醒 通知 date time schedule reminder notification",
  "进度 步骤 事件 顺序 时间线 定位 状态 追溯 event status progress trace sequence",
  "界面 展示 提示 可见 颜色 看板 显示 页面 UI preview visible display view",
  "查找 筛选 条目 过滤 排序 分页 搜索 filter sort search page",
  "中断 重启 续办 恢复 掉电 异常退出 重开 崩溃 断开 restart recovery interrupted resume restore",
  "重试 重新提交 新尝试 补写 retry attempt repair",
  "备份 台账 损坏 历史记录 覆盖 丢失 backup history corrupt ledger",
  "并发 串行 同时 冲突 重复 再次 两次 竞争 concurrent serialize duplicate conflict race atomic",
  "取消 拒绝 撤回 终止 停止 撤销 删除 回退 cancel stop undo rollback reject deny remove",
  "隐私 本地 路径 目录 外部 敏感 客户 泄露 跨项目 private local path directory customer sensitive",
  "会话 对话 聊天 chat session conversation",
  "发布 推送 Git GitHub PR 标签 附件摘要 分支 提交号 源码 release publish tag branch push commit origin",
  "演练 示例 虚构 正式 demo fictional actual",
].map((rule) => {
  const words = rule.split(" ")
  return {
    name: words[0],
    pattern: new RegExp(words.map((w) => (/^[a-z]/i.test(w) ? "\\b" + w + "s?\\b" : w)).join("|"), "iu"),
  }
})

function classify(text) {
  const normalized = text.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ")
  return concepts.filter((c) => c.pattern.test(normalized)).map((c) => c.name)
}

const x = "electron/xingchao/"
const ui = "src/routes/Voyage/"
const policy = "docs/weekly-release-policy.md"
const receipt = "docs/weekly-reports/2026-12-31-beta8.md"
const manifest = "content-packs/actuator-design-legion/manifest.json"
// Correct indirect starting points without editing either original questionnaire.
// The release policy governs the maintainer. It does not constrain the general Git adapter.
const corrections = {
  MD032: [ui + "index.tsx", "待补正", "界面预检后仍须核主进程的实际退回"],
  MD033: [ui + "index.tsx", "inputFields.filter", "另核同项目与同需求的筛选"],
  MD046: [ui + "MissionHistory.tsx", "history.items.slice", "按任务分页不代表按项目汇总"],
  MD052: [ui + "MissionHistory.tsx", "计划已登记", "计划登记、对话执行与实物试验须分别核对"],
  MD078: [x + "seat-handoff.ts", "!isDeepStrictEqual(input, old.input)", "应另核不同版次与退回重交"],
  MD094: ["docs/actuator-design-legion/knowledge.md", "SRC-INPUT-01", "方法文档无法证明单元格联动"],
  MD105: [ui + "MissionHistory.tsx", "计划已过期", "需另验跨版样件清单和复用决定"],
  MD106: [ui + "index.tsx", "const templates", "可填模板不证明已受控审批"],
  MD117: [x + "seat-evidence.ts", "comment: nonEmpty", "复核单意见不能直接定位段落"],
  MD157: [x + "seat-dvp.ts", "verdict: null", "草案保留空值，实测另行登记"],
  MD159: [x + "seat-evidence.ts", 'kind: z.literal("initial")', "严格字段仅核结构，未验证原件内容"],
  MD167: [
    x + "mission-service.test.ts",
    "same active run for an identical",
    "重复提交同一任务与重新生成新任务须分开验证",
  ],
  MD182: [ui + "index.tsx", "登记行程需求", "模板入口不代表已安装专业技能"],
  MD209: [ui + "MissionHistory.tsx", "...run.events", "本地事件不能代替外部系统回执"],
  MD259: ["src/routes/Chat/artifact-spreadsheet-preview.ts", "spreadsheetPreviewSheets", "预览结果不能证明公式重算"],
  MD270: [x + "seat-dvp.ts", "function dvpStaleReason", "台账升版检查不能证明外部工作簿自动监听"],
  MD271: [policy, "Never publish to Wanta upstream", "维护流程约束，不证明通用 Git 适配器拒绝其他远端"],
  MD272: [policy, "draft's tag/commit", "需查对应发布的分支和标签回执"],
  MD273: [policy, "SHA-256 checksums", "校验清单列四份交付件，清单自身摘要由发布平台另列"],
  MD274: [x + "mission-service.ts", "return evidenceMarkdown", "需将实际下载件和重建文件对照"],
  MD275: [policy, "move existing tags", "维护约定，未检查远端历史"],
  MD276: [ui + "index.tsx", "PlanReview", "需求对照与 Git 提交前审阅是两个环节"],
  MD277: [x + "mission-evidence.test.ts", "preserves historical export", "另查文件系统上的离线快照是否被改写"],
  MD279: [x + "seat-handoff.ts", "registerHandoff", "复核回执不等于合并请求审批"],
  MD280: [manifest, "传动选型与计算专家", "只定位岗位，未核验计算结果与提交摘要的关联"],
  MD281: [policy, "private paths", "人工审阅要求不能证明自动阻止上传"],
  MD282: [x + "seat-evidence-export.ts", "演练数据", "演练标记不证明来源真实"],
  MD283: [receipt, "使用边界", "需复查实际公开的版本说明"],
  MD284: [receipt, "inlineDynamicImports", "仅当次构建记录"],
  MD285: [policy, "Desktop installers", "安装器另有验收规则，未证实实际安装升级"],
  MD290: [manifest, "总设计与需求负责人", "静态职责不能证明插件可增加岗位"],
  MD292: ["src/styles/stillwater.css", "data-fleet-contrast", "仍须检查渲染后对比度和缩放"],
  MD296: [ui + "TestEvidence.tsx", "select-all", "全选样式不代表一键复制成功"],
  MD297: [ui + "TestEvidence.tsx", "导出初测模板", "无读数时区分初测模板和追溯报告两个入口"],
}

async function questionnaire(name, prefix) {
  const [header, ...lines] = (await readFile(new URL(name + "-views.tsv", directory), "utf8"))
    .replace(/^\uFEFF/u, "")
    .trimEnd()
    .split(/\r?\n/)
  assert.equal(header.split("\t").length, 8)
  assert.equal(lines.length, 300)
  return lines.map((line, i) => {
    const [id, axis, scene, question, source, verdict, path, note, ...extra] = line.split("\t")
    assert.equal(id, prefix + String(i + 1).padStart(3, "0"))
    assert(
      extra.length === 0 &&
        [axis, scene, question, source, verdict, path, note].every((value) => value?.trim() === value && value),
    )
    assert(question.endsWith("？") && !/[\p{Cc}\p{Cf}]/u.test(line.replaceAll("\t", "")))
    const url = new URL(source)
    assert(url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash)
    assert(
      prefix === "AL"
        ? ["alice.fans", "account.alice.fans", "github.com"].includes(url.hostname)
        : url.hostname === "mrday.one",
    )
    if (url.hostname === "github.com")
      assert(
        url.pathname.startsWith("/itshen/Alice_methodology/blob/1864ab2601fe2dfbcac15c89fbc4ac94eeeb3253/chapters/"),
      )
    assert(/^(?:src|electron|content-packs|scripts|docs)\/[\w/-]+(?:\.test)?\.(?:tsx?|md|json|css)$/u.test(path), id)
    return {
      id,
      axis,
      scene,
      question,
      path,
      note,
      source,
      verdict,
      alice: prefix === "AL",
      key: hash(line).slice(0, 16),
    }
  })
}

// Read a bounded public snapshot from Git. No arbitrary paths from the TSV are opened on disk.
function snapshot(rows) {
  const paths = Array.from(
    new Set([
      ...rows.map((r) => r.path),
      ...Object.values(corrections).map((r) => r[0]),
      "docs/seat-dvp.md",
      "docs/seat-handoff.md",
      "docs/seat-evidence.md",
      "docs/implementation-status.md",
      "docs/planning-skill-bridge.md",
      "docs/weekly-release-policy.md",
      "src/domain/xingchao/seat-dvp.ts",
      "src/domain/xingchao/routing-runtime.test.ts",
      "src/domain/xingchao/actuator-legion.test.ts",
      "electron/chat/planning-skill-context.test.ts",
      x + "runtime-manager.test.ts",
      x + "mission-store.test.ts",
      x + "actuator-knowledge.test.ts",
      x + "mission-knowledge.test.ts",
      x + "mission-service.test.ts",
      x + "mission-backup.test.ts",
      x + "seat-handoff.test.ts",
      x + "mission-evidence.test.ts",
      ui + "MissionHistory.test.tsx",
      ui + "MissionStorage.test.tsx",
    ]),
  ).sort()
  const result = execFileSync("git", ["cat-file", "--batch"], {
    cwd: root,
    input: paths.map((name) => base + ":" + name + "\n").join(""),
    maxBuffer: 16 * 1024 * 1024,
  })
  let cursor = 0
  return paths.map((path) => {
    const end = result.indexOf(10, cursor)
    const [, kind, length] = result.subarray(cursor, end).toString().split(" ")
    assert(kind === "blob" && Number.isSafeInteger(Number(length)), "Missing beta.8 file: " + path)
    cursor = end + 1 + Number(length)
    const body = result.subarray(end + 1, cursor).toString("utf8")
    assert.equal(result[cursor++], 10)
    const lines = body.split(/\r?\n/)
    return {
      path,
      kind: /\.test\.tsx?$/.test(path)
        ? "测试"
        : path.endsWith(".md")
          ? "文档"
          : path.endsWith(".json")
            ? "角色声明"
            : "实现",
      lines,
    }
  })
}

function query(row, files) {
  const { id, question, axis, scene, note, verdict, alice } = row
  const fix = corrections[id]
  const target = files.find((f) => f.path === (fix?.[0] ?? row.path))
  const anchor = fix?.[1] ?? (alice ? note : null)
  const anchorLine = anchor ? target.lines.findIndex((line) => line.includes(anchor)) : -1
  assert(!anchor || anchorLine >= 0, id + " has an unresolved anchor")
  const cues = new Set(classify(question))
  const action = alice ? verdict : note
  const expansion = new Set(classify(scene + " " + axis + " " + action))
  const weights = new Map([...expansion].map((label) => [label, 1]))
  for (const label of classify(action)) weights.set(label, 2)
  for (const label of cues) weights.set(label, 5)
  // Prefer a line where concepts co-occur, without borrowing a hit from distant parts of a file.
  function search(corpus, initial) {
    let best = null
    for (const file of corpus) {
      if (initial && anchor) continue
      const pool = file.rows
      for (const { position, topics } of pool) {
        const direct = topics.filter((topic) => cues.has(topic))
        const related = topics.filter((topic) => weights.has(topic))
        if (initial ? !direct.length : !related.length) continue
        const score =
          related.reduce((total, topic) => total + weights.get(topic), 0) * 10 +
          (file.kind === "测试" ? 3 : file.kind === "实现" ? 2 : 1)
        if (!best || score > best.score) best = { file, position, score, direct, related }
      }
    }
    return best
  }
  const start = anchor
    ? { file: target, position: anchorLine, direct: classify(target.lines[anchorLine]).filter((t) => cues.has(t)) }
    : search([target], true)
  const paths = files.filter((f) => f !== target)
  const nearby = paths.filter((f) => f.kind === (target.kind === "测试" ? "实现" : "测试"))
  // If the opposite evidence type misses the question, widen the vocabulary to the task
  // and its stated gap, and the sources to contracts / engineering and release guidance.
  let candidate = search(nearby, false)
  const widen = !candidate || candidate.direct.length < Math.min(2, Math.max(1, cues.size))
  if (widen) candidate = search(paths, false)
  const shared = candidate?.direct ?? []
  const hit = shared.length ? "命中问题概念" : candidate ? "仅场景关联" : "无后续命中"
  const reason =
    fix?.[2] ??
    (alice
      ? "需验证操作目标「" + verdict + "」"
      : verdict === "已有依据"
        ? "需复核所述依据「" + note + "」"
        : verdict + " · " + note)
  const locator = (link) => (link ? link.file.path + "#L" + (link.position + 1) : "—")
  return {
    id,
    key: row.key,
    source: start ? locator(start) : target.path,
    secondary: locator(candidate),
    mode: fix ? "校正引用" : anchor ? "锚点命中" : start ? "文件内匹配" : "仅文件名",
    strategy: widen ? "扩展场景" : "跨类型",
    kind: candidate?.file.kind ?? "无",
    hit,
    matched: (shared.length ? shared : (candidate?.related ?? [])).slice(0, 5).join("、") || "—",
    reason,
  }
}

function selectFiles(row, files) {
  const topics = row.question + " " + row.scene + " " + (row.alice ? row.verdict : row.note)
  const primary = corrections[row.id]?.[0] ?? row.path
  const family = [
    [/weekly-|^electron\/git\//, /weekly-|implementation-status|^electron\/git\//],
    [
      /runtime-manager|routing\.ts|routing-runtime/,
      /runtime-manager|routing-runtime|actuator-legion|implementation-status/,
    ],
    [/planning-skill/, /planning-skill|managed-plan|mission-knowledge/],
    [
      /actuator-design-legion|actuator-knowledge/,
      /actuator-design-legion|actuator-legion|actuator-knowledge|mission-knowledge|implementation-status/,
    ],
    [/seat-handoff/, /seat-handoff|seat-dvp|Voyage\/index|mission-service/],
    [/seat-dvp/, /seat-dvp|seat-handoff|mission-evidence|managed-plan|Voyage\/index/],
    [/evidence|TestEvidence|file-dialogs/, /evidence|TestEvidence|file-dialogs|MissionHistory|mission-service/],
    [
      /mission-store|mission-backup|MissionStorage/,
      /mission-store|mission-backup|MissionStorage|mission-service|mission-evidence/,
    ],
    [/Voyage\//, /Voyage\/|seat-handoff|seat-dvp|mission-service|mission-evidence/],
  ].find(([start]) => start.test(primary))?.[1]
  if (family) return files.filter((f) => f.path === primary || family.test(f.path))
  const patterns = [/seat-handoff|actuator-legion|routing-runtime/]
  if (/样件|报告|复核|异常|试验|实测|收件|整改|单位|PDF|设备|计划|验证|DV|复验|判据|行程/i.test(topics))
    patterns.push(/seat-dvp|seat-evidence|evidence-|mission-evidence|TestEvidence|mission-file-dialogs/)
  if (
    /协作|装配|供应商|建模|传动|BOM|选型|模型|资料|技能|图纸|文件|知识|来源|工具|绑定|授权|团队|CAD|设计/i.test(topics)
  )
    patterns.push(
      /actuator-knowledge|actuator-design-legion|planning-skill|mission-knowledge|implementation-status|runtime-manager/,
    )
  if (/导出|提交|审批|确认|发布|交付|推送|版本|文件|同意|权限|签核|批准|升级|写入/.test(topics))
    patterns.push(/weekly-release|weekly-reports|managed-plan|mission-file-dialogs|seat-evidence-export/)
  if (
    /并发|调度|状态|历史|取消|回执|恢复|备份|重启|接手|变更|升版|超时|中断|同一|记录|定位|失败|续办|原件|过期|提醒|跟进/.test(
      topics,
    )
  )
    patterns.push(/mission-store|mission-service|mission-backup|MissionHistory|MissionStorage|implementation-status/)
  return files.filter(
    (f) => f.path === (corrections[row.id]?.[0] ?? row.path) || patterns.some((pattern) => pattern.test(f.path)),
  )
}

async function review() {
  const args = process.argv.slice(2)
  assert(
    args.length <= 1 && args.every((a) => a === "--check"),
    "Usage: node scripts/review-product-sources.mjs [--check]",
  )
  const rows = [...(await questionnaire("alice", "AL")), ...(await questionnaire("dayone", "MD"))]
  assert.equal(new Set(rows.map((r) => r.question.normalize("NFKC").replace(/\s+/g, ""))).size, rows.length)
  const files = snapshot(rows)
  for (const file of files) {
    file.rows = file.lines.flatMap((line, position) => {
      if (!line.trim() || /^\s*(?:import |\/\/|\*|[{}]+$)/u.test(line)) return []
      const topics = classify(line)
      return topics.length ? [{ position, topics }] : []
    })
  }
  const results = Array.from({ length: rows.length })
  let next = 0
  async function runNext() {
    while (next < rows.length) {
      const index = next++
      const row = rows[index]
      const selected = selectFiles(row, files)
      const work = selected.map((f) => ({
        path: f.path,
        kind: f.kind,
        rows: f.rows,
        lines: f.path === (corrections[row.id]?.[0] ?? row.path) ? f.lines : [],
      }))
      const result = await new Promise((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: { row, files: work } })
        let answer
        worker.once("message", (value) => {
          answer = value
        })
        worker.once("error", reject)
        worker.once("exit", (code) => {
          if (code !== 0 || !answer || answer.id !== row.id || answer.key !== row.key)
            reject(new Error("Incomplete query " + row.id))
          else resolve(answer)
        })
      })
      for (const location of [result.source, result.secondary]) {
        if (location === "—") continue
        const [name, line] = location.split("#L")
        const source = files.find((f) => f.path === name)
        assert(source && (!line || source.lines[Number(line) - 1]?.trim()), row.id + " has an invalid reference")
      }
      results[index] = result
    }
  }
  await Promise.all(Array.from({ length: 4 }, runNext))
  assert.equal(new Set(results.map((r) => r.id)).size, 600)
  const fields = ["id", "key", "source", "mode", "strategy", "secondary", "kind", "hit", "matched", "reason"]
  const report =
    [
      "编号\t问题行摘要前16位\t基线定位\t定位依据\t后续策略\t候选定位\t候选类型\t关联程度\t词项\t未证实边界",
      ...results.map((r) => fields.map((field) => r[field]).join("\t")),
    ].join("\n") + "\n"
  assert(!/(?:[a-z]:[\\/]|file:\/\/|\/Users\/|\/home\/|[\\/]\.\.[\\/])/iu.test(report))
  const out = new URL("evidence.tsv", directory)
  if (args.includes("--check"))
    assert(
      (await readFile(out, "utf8")).replaceAll("\r\n", "\n") === report,
      "Evidence has drifted. Inspect the inputs and regenerate.",
    )
  else await writeFile(out, report)
  const count = (field) =>
    Object.fromEntries(
      [...new Set(results.map((r) => r[field]))].map((k) => [k, results.filter((r) => r[field] === k).length]),
    )
  console.log(
    JSON.stringify({
      base,
      workers: results.length,
      concurrency: 4,
      sources: files.length,
      distinctUrls: new Set(rows.map((r) => r.source)).size,
      primary: count("mode"),
      strategy: count("strategy"),
      secondary: count("kind"),
      match: count("hit"),
      sha256: hash(report),
    }),
  )
}

if (isMainThread) await review()
else parentPort.postMessage(query(workerData.row, workerData.files))
