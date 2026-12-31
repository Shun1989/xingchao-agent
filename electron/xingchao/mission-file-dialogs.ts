import type { AppLocale } from "../app-locale.ts"
import type { MissionFileDialogs } from "./mission-service.ts"
import type { TeamConfirmation } from "./team-service.ts"

import { dialog } from "electron"
import { readFile, realpath, stat, writeFile } from "node:fs/promises"
import path from "node:path"
import { atomicWriteText } from "../atomic-file.ts"
import { readEvidenceSelection } from "./evidence-files.ts"
import { parseMissionBackup } from "./mission-store.ts"
import { parseEvidenceDocument } from "./seat-evidence.ts"

async function outsideProfile(file: string, userData: string) {
  const [parent, profile] = await Promise.all([realpath(path.dirname(file)), realpath(userData)])
  const relative = path.relative(profile, parent)
  if (!relative || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative)))
    throw new Error("Export must be outside application storage")
  return path.join(parent, path.basename(file))
}

export async function confirmTeamRun(info: TeamConfirmation, locale: AppLocale) {
  const zh = locale === "zh-CN"
  const result = await dialog.showMessageBox({
    type: "question",
    noLink: true,
    defaultId: 0,
    cancelId: 0,
    message: zh
      ? info.resume
        ? "继续六岗协作？"
        : "启动六岗并行协作？"
      : info.resume
        ? "Resume team review?"
        : "Start six specialist reviews?",
    buttons: zh ? ["取消", info.resume ? "确认继续" : "确认启动"] : ["Cancel", info.resume ? "Resume" : "Start"],
    detail: [
      info.model + " · " + info.origin,
      zh
        ? "最多再发 " + info.remaining + " 次请求，最多 4 路并行，按模型服务计费。"
        : "Up to " + info.remaining + " more requests, four at once. Provider charges may apply.",
      zh
        ? "以下目标、相关的公开知识摘录及本轮成果和复核意见将发送到上方服务。结果留在本机，模型无法调用工具。"
        : "The goal below, public guidance and relevant drafts and reviews go to this service. Results are stored locally. No tools are enabled.",
      "",
      info.goal,
    ].join("\n"),
  })
  return result.response === 1
}

export function createMissionFileDialogs(userData: string, locale: () => AppLocale): MissionFileDialogs {
  return {
    async chooseAssembly() {
      if (process.platform !== "win32") throw new Error("unsupported")
      const zh = locale() === "zh-CN"
      const result = await dialog.showOpenDialog({
        title: zh ? "选择 SOLIDWORKS 中已打开、已保存的装配体" : "Choose a saved assembly already open in SOLIDWORKS",
        properties: ["openFile"],
        filters: [{ name: "SOLIDWORKS", extensions: ["sldasm"] }],
      })
      if (result.canceled || !result.filePaths[0]) return null
      const answer = await dialog.showMessageBox({
        type: "question",
        defaultId: 0,
        cancelId: 0,
        noLink: true,
        message: zh ? "读取当前配置并检查静态干涉？" : "Read this configuration and check static interference?",
        detail:
          result.filePaths[0] +
          "\n" +
          (zh
            ? "将读取已解析的本地零件，计算摘要并生成本机工程文件。不会保存或重建模型，不会向模型服务发送内容。"
            : "This reads resolved local parts and creates a local engineering packet. No model rebuild, CAD save or network submission."),
        buttons: zh ? ["取消", "执行检查"] : ["Cancel", "Run checks"],
      })
      return answer.response === 1 ? result.filePaths[0] : null
    },
    async saveEngineering(bytes) {
      const result = await dialog.showSaveDialog({
        title:
          locale() === "zh-CN"
            ? "另存工程文件包（含零件名，使用新文件名）"
            : "Save engineering ZIP with part names to a new file",
        defaultPath: "Actuator-engineering-" + Date.now() + ".zip",
        filters: [{ name: "ZIP", extensions: ["zip"] }],
      })
      if (result.canceled || !result.filePath) return "cancelled"
      if (path.extname(result.filePath).toLowerCase() !== ".zip") throw new Error("invalid")
      await writeFile(await outsideProfile(result.filePath, userData), bytes, { flag: "wx", mode: 0o600 })
      return "done"
    },
    async save(contents) {
      const zh = locale() === "zh-CN"
      const picked = await dialog.showSaveDialog({
        title: zh ? "导出任务记录备份" : "Export mission history backup",
        defaultPath: `mission-history-${new Date().toISOString().slice(0, 10)}.json`,
        filters: [{ name: "JSON", extensions: ["json"] }],
      })
      if (picked.canceled || !picked.filePath) return "cancelled"
      await atomicWriteText(await outsideProfile(picked.filePath, userData), contents, { mode: 0o600 })
      return "done"
    },
    async saveTestFile(contents, template, purpose) {
      const zh = locale() === "zh-CN"
      const extension = template ? "json" : "md"
      const prefix =
        purpose === "team"
          ? "Actuator-team-"
          : purpose === "impact"
            ? "DVP-R-impact-"
            : purpose === "brief"
              ? "Actuator-review-"
              : template
                ? "DVP-R-input-"
                : "DVP-R-trace-"
      const result = await dialog.showSaveDialog({
        title: zh ? "另存工程文件（请使用新文件名）" : "Save engineering record to a new file",
        defaultPath: prefix + Date.now() + "." + extension,
        filters: [{ name: template ? "JSON" : "Markdown", extensions: [extension] }],
      })
      if (result.canceled || !result.filePath) return "cancelled"
      if (path.extname(result.filePath).toLowerCase() !== "." + extension) throw new Error("invalid")
      await writeFile(await outsideProfile(result.filePath, userData), contents, { flag: "wx", mode: 0o600 })
      return "done"
    },
    async chooseTestEvidence() {
      const zh = locale() === "zh-CN"
      const choose = async (pdf: boolean) => {
        const picked = await dialog.showOpenDialog({
          title: pdf
            ? zh
              ? "选择报告对应的原始 PDF"
              : "Select the referenced PDF"
            : zh
              ? "选择试验、整改或复核记录"
              : "Select a test, correction or review record",
          properties: ["openFile"],
          filters: [{ name: pdf ? "PDF" : "JSON", extensions: [pdf ? "pdf" : "json"] }],
        })
        return picked.canceled ? null : (picked.filePaths[0] ?? null)
      }
      const file = await choose(false)
      if (!file) return null
      const picked = await readEvidenceSelection(file, () => choose(true))
      if (!picked) return null
      const doc = parseEvidenceDocument(picked.text)
      const kind = { initial: "初测", correction: "整改", retest: "复验", review: "复核" }[doc.kind]
      const subject =
        "samples" in doc
          ? doc.samples
              .slice(0, 5)
              .map((s) => s.sampleId + " · " + s.measuredMm + " mm")
              .join(", ") +
            " (" +
            doc.samples.length +
            ")"
          : doc.sampleId
      const confirmation = await dialog.showMessageBox({
        type: "question",
        defaultId: 0,
        cancelId: 0,
        noLink: true,
        buttons: zh ? ["取消", "确认追加"] : ["Cancel", "Append"],
        message: zh
          ? `追加${doc.demo ? "演练" : "正式"}${kind}记录？`
          : `Append ${doc.demo ? "demo" : "actual"} ${doc.kind} record?`,
        detail: [
          doc.planId,
          doc.planRunId,
          doc.id + " · " + doc.date + " · " + doc.author,
          subject,
          doc.kind === "review" ? doc.decision + " · " + doc.comment : doc.reference,
          picked.verifiedPdf ? "PDF SHA-256 " + picked.verifiedPdf : zh ? "未附 PDF" : "No PDF attached",
          zh
            ? "JSON 原文保存在本机任务台账中，导出历史时会包含这些数据。PDF 只核对摘要，不复制文件。"
            : "Local history and its backups include the JSON. Only the PDF digest is retained.",
        ].join("\n"),
      })
      return confirmation.response === 1 ? picked : null
    },
    async chooseBackup() {
      const zh = locale() === "zh-CN"
      const picked = await dialog.showOpenDialog({
        title: zh ? "选择任务记录备份" : "Choose mission history backup",
        properties: ["openFile"],
        filters: [{ name: "JSON", extensions: ["json"] }],
      })
      if (picked.canceled || !picked.filePaths[0]) return null
      const file = picked.filePaths[0]
      const info = await stat(file)
      if (!info.isFile() || info.size > 16 * 1024 * 1024) throw new Error("Invalid backup file")
      const text = await readFile(file, "utf8")
      const snapshot = parseMissionBackup(text)
      const confirmation = await dialog.showMessageBox({
        type: "warning",
        defaultId: 0,
        cancelId: 0,
        noLink: true,
        buttons: zh ? ["取消", "恢复备份"] : ["Cancel", "Restore backup"],
        message: zh
          ? `恢复这份备份中的 ${snapshot.runs.length} 条任务记录？`
          : `Restore ${snapshot.runs.length} mission records from this backup?`,
        detail: zh
          ? "当前损坏文件会先原样保留在应用数据目录。备份之后的记录不会自动补回，未完成任务会标记为中断，不会自动执行。备份含任务记录和已导入的试验 JSON 原文，不含 PDF 原件、对话或 API Key。"
          : "The damaged file will be preserved in application storage. Later records cannot be recreated. Unfinished runs will be blocked. Backups include mission records and imported test JSON. Original PDFs, chats and API keys are excluded.",
      })
      return confirmation.response === 1 ? text : null
    },
  }
}
