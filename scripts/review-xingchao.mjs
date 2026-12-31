// Regenerate the audited behavior matrix from a complete Vitest JSON report.
// Raw reporter output (machine paths, exception details, timings) never leaves the local machine.
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFile, readdir, stat, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript"

const root = fileURLToPath(new URL("../", import.meta.url))
const directory = path.join(root, "docs/software-review")
const read = (name) => readFile(path.join(directory, name), "utf8")
const version = JSON.parse(await readFile(path.join(root, "package.json"), "utf8")).version
const source = process.argv[2]
assert(source, "Supply a Vitest JSON report. See docs/software-review/README.md.")
const result = JSON.parse((await readFile(source, "utf8")).replace(/^\uFEFF/, ""))
assert(result.numTotalTests > 0 && Array.isArray(result.testResults), "No Vitest assertions ran.")
const reports = new Map()
for (const suite of result.testResults) {
  const key = path.relative(root, suite.name).replaceAll("\\", "/")
  assert(!reports.has(key), "Multiple reports for the same source")
  reports.set(key, suite.assertionResults)
}
// Follow vitest.config.ts. A successful focused test run is not a full-suite audit.
const expected = []
for (const folder of ["electron", "src", "scripts"]) {
  const pattern = folder === "src" ? /\.test\.tsx?$/ : /\.test\.ts$/
  for (const file of await readdir(path.join(root, folder), { recursive: true })) {
    if (pattern.test(file)) expected.push(folder + "/" + file.replaceAll("\\", "/"))
  }
}
const missing = expected.filter((file) => !reports.has(file))
const begun = new Date(result.startTime)
const stale = new Set()
for (const file of expected) {
  if ((await stat(path.join(root, file))).mtimeMs > begun.getTime()) stale.add(file)
}
const checks = (await read("checks.tsv"))
  .trimEnd()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => {
    const [id, group, question, file, title, ...more] = line.split("\t")
    assert(!more.length && /^XC\d{3}$/.test(id) && group && question.endsWith("？") && title)
    assert(/^(src|scripts|electron)\/[\w/-]+\.test\.tsx?$/.test(file), "Non-project test path")
    return { id, group, question, file, title }
  })
assert(checks.length >= 500)
for (const key of ["id", "question", "title"]) {
  assert.equal(new Set(checks.map((row) => row[key])).size, checks.length, "Duplicate " + key)
}

// Never resolve a case by substring, source line alone, or a different file with a similar name.
const declarations = new Map()
for (const file of new Set(checks.map((row) => row.file))) {
  const body = await readFile(path.join(root, file), "utf8")
  const tree = ts.createSourceFile(file, body, ts.ScriptTarget.Latest, true)
  const cases = new Map()
  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      ["test", "it"].includes(node.expression.text)
    ) {
      const [name, callback] = node.arguments
      if (
        name &&
        ts.isStringLiteralLike(name) &&
        callback &&
        /(?:assert[.(]|expect\(|assert\w+\()/u.test(callback.getText(tree))
      ) {
        const match = {
          line: tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1,
          digest: createHash("sha256").update(node.getText(tree).replaceAll("\r\n", "\n")).digest("hex"),
        }
        cases.set(name.text, cases.has(name.text) ? null : match)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(tree)
  declarations.set(file, cases)
}
const groups = new Map()
const digest = createHash("sha256")
let passed = 0,
  failed = 0,
  observed = 0
for (const row of checks) {
  const { id, group, question, file, title } = row
  const declaration = declarations.get(file).get(title)
  const evidence = (reports.get(file) || []).filter((a) => a.title === title)
  const bindingValid =
    declaration &&
    !stale.has(file) &&
    (file === "electron/agent/contract/contract.test.ts"
      ? ["opencode", "claude-code", "codex"].every((k) =>
          evidence.some((a) => a.ancestorTitles.includes("agent adapter contract: '" + k + "'")),
        )
      : evidence.length === 1)
  const status = evidence.some((a) => a.status === "failed")
    ? "失败"
    : !bindingValid
      ? "未匹配"
      : evidence.every((a) => a.status === "passed")
        ? "通过"
        : "未执行"
  if (status === "通过") passed++
  if (status === "失败") failed++
  observed += evidence.length
  const link = declaration
    ? "[测试 L" + declaration.line + "](../../" + file + "#L" + declaration.line + ")"
    : "声明待核对"
  const record = groups.get(group) || []
  record.push({ status, text: "- **" + id + " · " + status + "**　" + question + " " + link + "　" + title })
  groups.set(group, record)
  digest.update(JSON.stringify([row, declaration?.digest, status, evidence.length]) + "\n")
}
const incomplete = checks.length - passed - failed
const suiteOK =
  missing.length === 0 &&
  stale.size === 0 &&
  result.success === true &&
  result.numFailedTests === 0 &&
  !result.testResults.some((s) => s.status === "failed")
const lines = [
  "# 星潮航局 " + version + " · 软件行为审查",
  "",
  "测试开始时间为 " +
    begun.toISOString() +
    "。应有 " +
    expected.length +
    " 个测试文件，报告缺少 " +
    missing.length +
    " 个，运行开始后改动 " +
    stale.size +
    " 个。",
  "",
  "逐条核对 " +
    checks.length +
    " 个问题，覆盖 " +
    groups.size +
    " 个领域、" +
    declarations.size +
    " 个测试文件。通过 " +
    passed +
    " 项，失败 " +
    failed +
    " 项，未执行或未匹配 " +
    incomplete +
    " 项。共匹配 " +
    observed +
    " 次测试执行记录，跨适配器的同一问题只计一次。",
  "",
  "本次输入的 Vitest 报告" +
    (suiteOK ? "通过" : "未通过") +
    "，全套通过 " +
    result.numPassedTests +
    " 项，失败 " +
    result.numFailedTests +
    " 项，跳过 " +
    result.numPendingTests +
    " 项。清单与全套成绩分别计算。详见[审查范围、发现与复验方法](README.md)。",
  "",
  "审查清单、对应测试声明与结果的 SHA-256 为 `" + digest.digest("hex") + "`。该摘要不覆盖全部产品源码或外部运行环境。",
  "",
  "## 分域结果",
  "",
]
for (const [name, rows] of groups)
  lines.push("- " + name + "　" + rows.filter((r) => r.status === "通过").length + " / " + rows.length)
for (const [name, rows] of groups) lines.push("", "## " + name, "", ...rows.map((r) => r.text))
await writeFile(path.join(directory, "results.md"), lines.join("\n") + "\n", "utf8")
console.log(
  JSON.stringify({
    version,
    checks: checks.length,
    groups: groups.size,
    files: declarations.size,
    passed,
    failed,
    incomplete,
    observed,
    suiteOK,
  }),
)
if (!suiteOK || incomplete || failed) process.exitCode = 1
