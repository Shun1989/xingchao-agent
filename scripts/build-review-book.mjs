// Static, self-contained decision and verification viewer. No remote fonts or requests.
import assert from "node:assert/strict"
import { readFile, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"

const root = new URL("../", import.meta.url)
const read = (file) => readFile(new URL(file, root), "utf8")
const { version } = JSON.parse(await read("package.json"))
const decisions = (await read("docs/design-review/alternatives.md"))
  .split(/\r?\n/)
  .filter((line) => /^\|\s*\d{3}\s*\|/.test(line))
  .map((line) =>
    line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.replaceAll("**", "").trim()),
  )
assert.equal(decisions.length, 100)
const weights = [7, 5, 3, 2, 3]
for (const [i, row] of decisions.entries()) {
  assert.equal(row.length, 7)
  assert.equal(Number(row[0]), i + 1)
  assert.equal(
    row[4].split("/").reduce((sum, x, j) => sum + Number(x) * weights[j], 0),
    Number(row[5]),
  )
}
const report = await read("docs/software-review/results.md")
assert.ok(report.includes(version))
const checks = (await read("docs/software-review/checks.tsv"))
  .trimEnd()
  .split(/\r?\n/)
  .slice(1)
  .map((row) => row.split("\t"))
assert.ok(checks.length >= 600)
const passed = new Set([...report.matchAll(/\*\*(XC\d{3}) · 通过\*\*/g)].map((m) => m[1]))
assert.equal(passed.size, checks.length)
assert.ok(checks.every((row) => passed.has(row[0])))
const escape = (x) =>
  x.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;")
const entries = decisions
  .map(
    ([id, name, layout, action, rating, score, limit]) =>
      `<details data-group="设计"><summary><small>${id}</small><strong>${escape(name)}</strong><b>${score} 分</b></summary><section><p>${escape(layout)}</p><p>${escape(action)}</p><p>权衡　${escape(limit)}</p><p>连续性 / 追溯 / 可读 / 识别 / 兼容　${rating}</p></section></details>`,
  )
  .join("")
const tests = checks
  .map(
    ([id, group, question, file, title]) =>
      `<details data-group="${escape(group)}"><summary><small>${id}</small><strong>${escape(question)}</strong><b>通过</b></summary><section><p>${escape(group)}</p><p>${escape(title)}</p><code>${escape(file)}</code></section></details>`,
  )
  .join("")
const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>星潮航局 · 设计与验收手册</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#091723;color:#f0f6fb;font:16px/1.65 system-ui,"Microsoft YaHei",sans-serif}
main{max-width:1000px;margin:auto;padding:clamp(16px,4vw,50px)}header{border-bottom:1px solid #385268;padding-bottom:20px}
h1{font-size:clamp(26px,4vw,38px);margin:10px 0}p,small,code,output{color:#b6cada}p{margin:8px 0}b{color:#94e0da;font-size:14px}
nav{display:flex;flex-wrap:wrap;gap:8px;position:sticky;top:0;background:#091723;padding:18px 0;align-items:center}
button,input,select{background:#142c40;color:inherit;font:inherit;padding:8px 14px;min-height:44px;border:1px solid #476177;border-radius:9px;max-width:100%}
button[aria-pressed=true]{background:#98e2d9;color:#082134}input{flex:1 1 200px}summary,button,select{cursor:pointer}
summary{display:grid;grid-template-columns:4rem 1fr auto;gap:12px;padding:17px 6px;align-items:baseline}
details{border-bottom:1px solid #31495c;overflow-wrap:anywhere}details[open],summary:hover{background:#132a3b}
details[open] summary{color:#a3e9e1}section{padding:0 18px 15px clamp(15px,8vw,83px)}
small,code{font:14px/1.6 Consolas,monospace}strong{font-weight:550}output{display:block;margin-bottom:8px;font-size:14px}
:focus-visible{outline:3px solid #ffc567;outline-offset:2px} [hidden]{display:none}
@media(max-width:540px){summary{grid-template-columns:1fr auto}summary strong{grid-column:1/-1;grid-row:2}nav{position:static}}
</style><main><header><small>星潮航局　/　${version}</small><h1>设计与验收手册</h1>
<p>入选方案 001「静水航台」　98 分。以任务连续性、证据追溯、可读性、舰队识别和工程兼容性评选，权重依次为 35%、25%、15%、10%、15%。分数来自设计评估。</p>
<p>软件审查按独立行为问题计数。展开条目可查验收依据与测试文件。覆盖范围限于记录的测试，不含实物验证或安装器验收。</p></header>
<nav><button aria-pressed="true">100 套设计</button><button aria-pressed="false">${checks.length} 项审查</button>
<input type="search" placeholder="搜索编号、任务或风险" aria-label="搜索条目">
<select aria-label="审查领域" hidden><option value="">全部领域</option>${[...new Set(checks.map((r) => r[1]))].map((g) => "<option>" + escape(g) + "</option>").join("")}</select></nav>
<output aria-live="polite"></output><div id="choices">${entries}</div><div id="checks" hidden>${tests}</div></main>
<script>
const lists=[document.querySelector('#choices'),document.querySelector('#checks')],buttons=[...document.querySelectorAll('button')],search=document.querySelector('input'),group=document.querySelector('select')
let current=0
function refresh(){
 let count=0
 for(const row of lists[current].children){
  row.hidden=!!((current&&group.value&&group.value!==row.dataset.group)||!row.textContent.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase()))
  if(!row.hidden)count++
 }
 document.querySelector('output').textContent=count?'找到 '+count+' 项　·　点击条目展开详情':'未找到匹配条目，请调整关键词或领域。'
}
buttons.forEach((button,i)=>button.onclick=()=>{current=i;lists.forEach((list,j)=>{list.hidden=j!==i;buttons[j].setAttribute('aria-pressed',String(i===j))});group.hidden=!i;search.value='';refresh();window.scrollTo(0,0)})
search.oninput=group.onchange=refresh;refresh()
</script></html>`
const destination = new URL("release/source-preview-v" + version + "/Xingchao-review-" + version + ".html", root)
await writeFile(destination, html, { flag: "wx" })
console.log("Written", fileURLToPath(destination), decisions.length, checks.length)
