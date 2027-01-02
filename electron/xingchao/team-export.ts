import type { Specialist, TeamRun, TeamTask } from "../../src/domain/xingchao/actuator-team.ts"

import {
  currentTask,
  jobNames,
  maxTeamCalls,
  maxTeamParallel,
  maxTeamVersions,
  people,
  reviewerOf,
  specialists,
} from "../../src/domain/xingchao/actuator-team.ts"

const outcomes: Record<TeamRun["status"], string> = {
  running: "协作进行中，尚未验收",
  paused: "协作已暂停，尚未验收",
  blocked: "协作受阻，尚未验收",
  accepted: "澜汐已验收本次六岗资料",
}

const reasons: Record<NonNullable<TeamRun["reason"]>, string> = {
  cancelled: "已取消本轮执行",
  interrupted: "执行中断",
  invalid: "返回格式或内容未通过校验",
  model: "模型请求失败",
  timeout: "请求超时",
  stale: "任务依据或配置已变化",
  limit: "达到请求或稿次上限",
  budget: "模型预算门禁阻断",
}

// Keep all caller-supplied fields inert, including GFM links, bidi overrides and new table rows.
function literal(text: string): string {
  return text
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ")
    .replace(/[\\`*_[\]{}()<>|&~#!$]|:(?=\/\/)|\.(?=[a-zA-Z])|@(?=[^\s/]*\.)/gu, (c) => "&#" + c.charCodeAt(0) + ";")
}

// A fixed quote prefix and an escaped first marker preserve the original
// line structure without allowing a generated paragraph to become document chrome.
function body(text: string) {
  return text
    .split(/\r\n?|\n|\p{Zl}|\p{Zp}/u)
    .map(
      (line) =>
        "> " +
        literal(line.trimStart()).replace(
          /^(?:[+=-]|\d+[.)](?=\s))/u,
          (marker) => marker.slice(0, -1) + "&#" + marker.charCodeAt(marker.length - 1) + ";",
        ),
    )
    .join("\n")
}

function table(header: string[], rows: string[][]) {
  return [header, header.map(() => "---"), ...rows].map((row) => "| " + row.map(literal).join(" | ") + " |").join("\n")
}

function result(task: TeamTask) {
  if (task.error) return reasons[task.error]
  const value = task.output
  if (!value) return "已领取，未交回"
  if (value.kind === "work") return value.unresolved.length ? "已交稿，有未决项" : "已交稿"
  if (value.kind === "review") return value.decision === "approve" ? "复核通过" : "退回原岗"
  return value.decision === "accept" ? "资料验收通过" : "终审退回"
}

function summaryRow(run: TeamRun, owner: Specialist): string[] {
  const work = currentTask(run, owner, "work")
  const peer = currentTask(run, owner, "review")
  const chief = currentTask(run, "chief", "chief")
  const output = work?.output
  const version = work ? "第 " + work.version + " 稿" : "未领取"
  let status = work ? result(work) : "待领取"
  if (work && output?.kind === "work") {
    status = peer && peer.version === work.version ? result(peer) : "待交叉复核"
    if (output.unresolved.length > 0) status = "待解决 " + output.unresolved.length + " 项"
    if (
      chief?.output?.kind === "chief" &&
      chief.output.returns.some((item) => item.role === owner) &&
      run.tasks.indexOf(chief) > run.tasks.indexOf(work)
    )
      status = "终审退回，待原岗整改"
  }
  return [jobNames[owner], people[owner], version, people[reviewerOf[owner]], status, work?.id ?? "—"]
}

// Explicit links by host task IDs survive a change in display order or a failed attempt.
function references(before: TeamTask[], task: TeamTask): string[] {
  if (task.kind === "chief")
    return [
      "送审稿件　" +
        specialists
          .map((owner) => {
            const work = before.findLast((t) => t.kind === "work" && t.owner === owner && t.output)
            const peer = before.findLast(
              (t) => t.kind === "review" && t.owner === owner && t.version === work?.version && t.output,
            )
            return people[owner] + " " + literal(work?.id ?? "未交稿") + " / " + literal(peer?.id ?? "未复核")
          })
          .join("，"),
    ]
  const version = task.kind === "review" ? task.version : task.version - 1
  if (!version) return []
  const work = before.findLast((t) => t.kind === "work" && t.owner === task.owner && t.version === version && t.output)
  if (!work) return []
  if (task.kind === "review") return ["对应稿件　" + literal(work.id)]
  const returned = before
    .slice(before.indexOf(work) + 1)
    .findLast(
      (t) =>
        (t.owner === task.owner &&
          t.version === version &&
          t.output?.kind === "review" &&
          t.output.decision === "return") ||
        (t.output?.kind === "chief" && t.output.returns.some((item) => item.role === task.owner)),
    )
  return ["上版稿件　" + literal(work.id) + "　退回记录　" + literal(returned?.id ?? "未登记")]
}

function details(task: TeamTask): string[] {
  const value = task.output
  if (!value) return []
  if (value.kind === "work") {
    return [
      "成果\n\n" + body(value.deliverable),
      value.evidence.length
        ? "依据与来源\n\n" + value.evidence.map((e) => "- " + literal(e)).join("\n")
        : "依据与来源　未登记",
      value.unresolved.length
        ? "未决项\n\n" + value.unresolved.map((issue) => "- " + literal(issue)).join("\n")
        : "未决项　该稿未列出未决项",
    ]
  }
  if (value.kind === "review") return ["复核意见\n\n" + body(value.comment)]
  const rows = ["终审意见\n\n" + body(value.comment)]
  if (value.returns.length)
    rows.push(
      table(
        ["整改岗位", "原负责人", "退回原因"],
        value.returns.map((item) => [jobNames[item.role], people[item.role], item.reason]),
      ),
    )
  return rows
}

/** Consume a validated snapshot in host admission order. Never serialize model bindings or free-form runtime errors. */
export function teamMarkdown(run: TeamRun, stale = false): string {
  const historical = stale || run.stale || run.reason === "stale"
  const chief = currentTask(run, "chief", "chief")
  const lines = [
    "# 智能执行器 · 六岗协作评审包",
    historical
      ? "**历史快照 · 任务依据或配置已变化，请按现行版本重新评审。**"
      : "**台账快照 · 使用前请核对项目与依据版本。**",
    (historical ? "原任务状态　" : "当前状态　") +
      outcomes[run.status] +
      (run.reason ? " · " + reasons[run.reason] : ""),
    "任务目标\n\n" + body(run.goal),
    ...(run.engineering
      ? [
          "## 四岗工程文件",
          (run.engineering.demo ? "**演练工程包**" : "**工程登记**") + "　" + literal(run.engineering.id),
          "绑定摘要　" + run.engineering.digest,
          table(
            ["本机岗位", "文件", "字节数", "SHA-256"],
            run.engineering.files.map((f, i) => [
              ["传动计算", "模型快照", "静态干涉", "BOM"][i]!,
              f.name,
              String(f.size),
              f.sha256,
            ]),
          ),
          "本机按原始文件重新核验。模型只收到脱敏摘要，回复须对应同一工程包。选型参数由操作者提供，未验证与模型几何、驱动或材料的一致性。",
        ]
      : []),
    "验收范围仅限工程资料。模型所列依据仍需核对原件。此记录不证明 CAD 已重建、台架已实测、客户已签核或取得制造放行。",
    "## 澜汐统一验收",
    ...(chief?.output?.kind === "chief"
      ? ["最近一次终审 · 第 " + chief.version + " 轮 · " + result(chief) + " · " + literal(chief.id), ...details(chief)]
      : [chief ? result(chief) + "，本轮尚无终审结论。" : "待六岗交稿并完成交叉复核。"]),
    "## 六岗最新进度",
    table(
      ["工作归属", "原负责人", "最新稿次", "指定复核人", "该稿状态", "最新领取编号"],
      specialists.map((owner) => summaryRow(run, owner)),
    ),
    "## 任务与成本核对",
    table(
      ["追溯项", "台账记录"],
      [
        ["团队任务", run.id],
        ["项目来源", run.sourceLabel ?? (run.sourceRunId ? "见来源任务" : "独立目标")],
        ["来源任务", run.sourceRunId ?? "未绑定"],
        ["来源摘要", run.sourceDigest ?? "未绑定"],
        ["编队版本", run.fleetRevision],
        ["知识摘要", run.knowledgeDigest],
        ["模型", run.model],
        ["创建时间（UTC）", new Date(run.createdAt).toISOString()],
        ["最后更新（UTC）", new Date(run.updatedAt).toISOString()],
      ],
    ),
    "已登记 " +
      run.tasks.length +
      " 次尝试，包含重试和中断。每次协作最多 " +
      maxTeamCalls +
      " 次请求、同时最多 " +
      maxTeamParallel +
      " 个，每岗最多 " +
      maxTeamVersions +
      " 稿。实际用量及费用以模型服务商账单为准。",
    "## 逐次交付与整改记录",
    "按领取顺序排列。工作稿次归原岗位，复核人只对相应稿次给出意见。退回后请对照同一岗位后续稿件。时间均为 UTC。",
  ]
  if (!run.tasks.length) lines.push("尚无领取记录。")
  for (const [index, task] of run.tasks.entries()) {
    const step =
      task.kind === "chief"
        ? "澜汐终审 · 第 " + task.version + " 轮"
        : (task.owner === "chief" ? "总助理" : jobNames[task.owner]) +
          " · 第 " +
          task.version +
          " 稿 · " +
          (task.kind === "review" ? "交叉复核" : task.version > 1 ? "原岗整改" : "独立交付")
    lines.push(
      "### " + (index + 1) + " · " + step + " · " + result(task),
      "任务编号　" + literal(task.id) + "　归属　" + people[task.owner] + "　执行　" + people[task.role],
      "领取　" +
        new Date(task.startedAt).toISOString() +
        "　结束　" +
        (task.endedAt === undefined ? "未结束" : new Date(task.endedAt).toISOString()),
      ...references(run.tasks.slice(0, index), task),
      ...(task.inputDigest ? ["输入绑定 SHA-256　" + task.inputDigest] : []),
      ...(task.resultDigest ? ["结果绑定 SHA-256　" + task.resultDigest] : []),
      ...(task === chief && task.output ? ["意见和退回明细见上方「澜汐统一验收」。"] : details(task)),
    )
  }
  return lines.join("\n\n") + "\n"
}
