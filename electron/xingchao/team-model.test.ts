import type { TeamOutput, TeamRun, TeamTask, Specialist } from "../../src/domain/xingchao/actuator-team.ts"
import type { TeamTarget } from "./team-model.ts"
import type { ServerResponse } from "node:http"

import { once } from "node:events"
import { createServer } from "node:http"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { reviewerOf, specialists } from "../../src/domain/xingchao/actuator-team.ts"
import { loadActuatorLegionKnowledge } from "./actuator-knowledge.ts"
import { parseTeamOutput, requestTeamOutput, validateTeamOutput } from "./team-model.ts"

const knowledge = await loadActuatorLegionKnowledge(path.resolve("docs/actuator-design-legion"))
const work: TeamOutput = {
  kind: "work",
  deliverable: "按同一工况核对技术输入",
  evidence: ["来源 DEMO §2"],
  unresolved: [],
}
const review: TeamOutput = { kind: "review", decision: "approve", comment: "符合输入依据" }
const chief: TeamOutput = { kind: "chief", decision: "accept", comment: "整合交接内容，六岗复核一致。", returns: [] }

function task(role: Specialist | "chief", kind: TeamTask["kind"] = "work", version = 1): TeamTask {
  return {
    id: kind + "-" + role + "-" + version,
    owner: role,
    role: kind === "review" && role !== "chief" ? reviewerOf[role] : role,
    version,
    kind,
    startedAt: 1,
  }
}

function done(owner: Specialist | "chief", output: TeamOutput, version = 1): TeamTask {
  return { ...task(owner, output.kind, version), endedAt: 2, output }
}

function run(tasks: TeamTask[] = []): TeamRun {
  return {
    id: "demo",
    goal: "核对演练执行器传动选型",
    knowledgeDigest: knowledge.digest,
    modelBinding: "private-model-binding",
    model: "mock",
    fleetRevision: "private-roster",
    sourceRunId: "private-run-id",
    sourceLabel: "DEMO@B",
    createdAt: 1,
    updatedAt: 1,
    status: "running",
    tasks,
  }
}

interface ApiCall {
  url: string
  auth?: string
  data: { kind: TeamTask["kind"]; role: string; owner: string; taskId: string; version: number }
  body: { model: string; messages: { role: string; content: string }[]; max_tokens: number }
}
const envelope = (content: string) =>
  JSON.stringify({ choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }] })

async function loopback<T>(
  reply: (call: ApiCall, res: ServerResponse) => void,
  exercise: (target: TeamTarget, calls: ApiCall[]) => Promise<T>,
) {
  const calls: ApiCall[] = []
  const server = createServer((req, res) => {
    let raw = ""
    req.setEncoding("utf8")
    req.on("data", (chunk) => {
      raw += chunk
    })
    req.on("end", () => {
      const body = JSON.parse(raw)
      const call = { url: req.url!, auth: req.headers.authorization, data: JSON.parse(body.messages[1].content), body }
      calls.push(call)
      reply(call, res)
    })
  })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  try {
    const address = server.address()
    if (!address || typeof address === "string") throw new Error("missing test port")
    return await exercise(
      {
        apiKey: "fixture-only-token",
        baseUrl: "http://127.0.0.1:" + address.port + "/v1/",
        modelName: "example",
        maxOutputTokens: 1234,
      },
      calls,
    )
  } finally {
    server.closeAllConnections()
    server.close()
  }
}

const invoke = (target: TeamTarget, job: TeamTask, tasks: TeamTask[] = [], signal = new AbortController().signal) =>
  requestTeamOutput(target, run(tasks), job, knowledge, signal)
const respond = (call: ApiCall, res: ServerResponse) => {
  const output = { work, review, chief }[call.data.kind]
  res.end(envelope(JSON.stringify({ taskId: call.data.taskId, ...output })))
}

describe("specialist output integrity", () => {
  it("checks the exact task, output kind, assigned reviewer and evidence shape before accepting a response", () => {
    const job = task("transmission")
    const valid = { ...work, taskId: job.id }
    expect(parseTeamOutput(job, JSON.stringify(valid))).toEqual(work)
    for (const candidate of [
      work,
      { ...valid, taskId: "other" },
      { ...valid, role: "assembly" },
      { ...valid, evidence: [] },
      { ...valid, evidence: ["TBD"] },
      { ...valid, deliverable: "\u202E伪造" },
      { ...valid, unresolved: [""] },
      { ...valid, deliverable: "a".repeat(3001) },
      { ...review, taskId: job.id },
    ])
      expect(() => parseTeamOutput(job, JSON.stringify(candidate))).toThrow(/^invalid$/)
    expect(() => validateTeamOutput({ ...task("drawing", "review"), role: "drawing" }, review)).toThrow("invalid")
    expect(() => validateTeamOutput(task("input"), { ...work, approval: true })).toThrow("invalid")
  })
  it("rejects duplicate, escaped and nested members as well as malformed, oversized or prefixed JSON", () => {
    const job = task("chief", "chief")
    const item = JSON.stringify({ taskId: job.id, ...chief })
    const returned = JSON.stringify({
      taskId: job.id,
      ...chief,
      decision: "return",
      returns: [{ role: "assembly", reason: "复查定位面" }],
    })
    for (const text of [
      "{}",
      "null",
      "answer " + item,
      item + item,
      item + " ".repeat(65537),
      item.replace("{", '{"task\\u0049d":"other",'),
      item.replace("{", '{"__proto__":{},'),
      returned.replace('"role":', '"role":"drawing","role":'),
      returned.replace('"role":', '"__proto__":1,"role":'),
    ])
      expect(() => parseTeamOutput(job, text)).toThrow(/^invalid$/)
    expect(validateTeamOutput(job, { ...chief, comment: '记录 {"label": "q"} 同一依据' })).toMatchObject({
      kind: "chief",
    })
  })
  it("requires explicit and unique rework recipients for a return and no recipients for acceptance", () => {
    const job = task("chief", "chief")
    const recipient = { role: "assembly", reason: "复查基准" }
    for (const item of [
      { ...chief, returns: [recipient] },
      { ...chief, decision: "return" },
      { ...chief, decision: "return", returns: [recipient, recipient] },
      { ...chief, decision: "return", returns: [{ ...recipient, role: "chief" }] },
      { ...chief, decision: "return", returns: [{ ...recipient, reason: "" }] },
    ])
      expect(() => validateTeamOutput(job, item)).toThrow("invalid")
    const candidate = {
      ...chief,
      decision: "return",
      returns: [recipient, { role: "drawing", reason: "核对图纸版次" }],
    }
    expect(validateTeamOutput(job, candidate)).toEqual(candidate)
  })
})

describe("isolated team model requests", () => {
  it("runs overlapping requests with separate role contexts and never sends credentials in the body, tools or unrelated drafts", async () => {
    const pending: [ApiCall, ServerResponse][] = []
    await loopback(
      (call, res) => {
        pending.push([call, res])
        if (pending.length === 4) for (const pair of pending) respond(...pair)
      },
      async (target, calls) => {
        const other = done("acceptance", { ...work, deliverable: "unrelated confidential finding" })
        const results = await Promise.all(
          specialists.slice(0, 4).map((role) => invoke(target, task(role), [other], AbortSignal.timeout(3000))),
        )
        expect(results).toEqual([work, work, work, work])
        expect(new Set(calls.map((c) => c.data.taskId))).toHaveLength(4)
        expect(new Set(calls.map((c) => c.body.messages[0].content))).toHaveLength(4)
        for (const { url, auth, data, body } of calls) {
          expect(auth).toBe("Bearer " + target.apiKey)
          expect(url).toBe("/v1/chat/completions")
          expect(body.max_tokens).toBe(1234)
          expect(body.messages.map((m) => m.role)).toEqual(["system", "user"])
          expect(body).not.toHaveProperty("tools")
          expect(data).toMatchObject({ role: data.owner, goal: run().goal, version: 1, sourceLabel: "DEMO@B" })
          const wire = JSON.stringify(body)
          expect(wire).toContain("sourceId: SRC-")
          for (const secret of [
            target.apiKey,
            "private-model-binding",
            "private-roster",
            "private-run-id",
            "unrelated confidential finding",
          ])
            expect(wire).not.toContain(secret)
        }
      },
    )
  })
  it("sends only the matching submission to a peer and keeps the assigned reviewer's return for the next version", async () => {
    const former = done("modeling", work)
    const correction = done("modeling", { ...review, decision: "return", comment: "复查壁厚" })
    const other = done("assembly", { ...work, deliverable: "unrelated assembly" })
    await loopback(respond, async (target, calls) => {
      await invoke(target, task("modeling", "review"), [former, other])
      expect(calls[0].data).toMatchObject({ submission: { taskId: former.id, ...work } })
      await invoke(target, task("modeling", "work", 2), [former, other, correction])
      expect(calls[1].data).toMatchObject({
        previous: { taskId: former.id, ...work },
        feedback: { role: "drawing", reason: "复查壁厚" },
      })
      expect(JSON.stringify(calls)).not.toContain("unrelated assembly")
      await expect(invoke(target, task("modeling", "review", 2), [former])).rejects.toThrow("invalid")
      await expect(invoke(target, task("modeling", "review"), [former, task("modeling", "work", 2)])).rejects.toThrow(
        "invalid",
      )
      await expect(invoke(target, task("modeling", "work", 2), [former])).rejects.toThrow("invalid")
      await expect(
        invoke(target, task("modeling", "work", 2), [former, { ...correction, role: "assembly" }]),
      ).rejects.toThrow("invalid")
      expect(calls).toHaveLength(2)
    })
  })
  it("includes six current approved versions for the chief and targets only the original recipient on corrective work", async () => {
    const v1 = done("drawing", { ...work, deliverable: "obsolete drawing" })
    const tasks = [
      v1,
      done("drawing", { ...review, decision: "return", comment: "版本不符" }),
      ...specialists.flatMap((owner) => {
        const version = owner === "drawing" ? 2 : 1
        return [done(owner, work, version), done(owner, review, version)]
      }),
    ]
    await loopback(respond, async (target, calls) => {
      expect(await invoke(target, task("chief", "chief"), tasks)).toEqual(chief)
      const data = calls[0].data
      expect(data).toMatchObject({
        submissions: specialists.map((owner) => ({
          owner,
          version: owner === "drawing" ? 2 : 1,
          review: { role: reviewerOf[owner], decision: "approve" },
        })),
      })
      expect(JSON.stringify(data)).not.toContain("obsolete drawing")
      const rejected = done("chief", {
        ...chief,
        decision: "return",
        returns: [
          { role: "input", reason: "private action" },
          { role: "drawing", reason: "重查图号" },
        ],
      })
      await invoke(target, task("drawing", "work", 3), [...tasks, rejected])
      expect(calls[1].data).toMatchObject({ feedback: { reason: "重查图号", role: "chief" }, previous: { version: 2 } })
      expect(JSON.stringify(calls[1].data)).not.toContain("private action")
      await expect(invoke(target, task("chief", "chief"), tasks.slice(0, -1))).rejects.toThrow("invalid")
      await expect(
        invoke(target, task("chief", "chief"), [
          ...tasks.slice(0, -2),
          done("acceptance", { ...work, unresolved: ["缺项"] }),
          done("acceptance", review),
        ]),
      ).rejects.toThrow("invalid")
      expect(calls).toHaveLength(2)
    })
  })
  it("does not follow redirects or expose provider errors, malformed envelopes, tool requests or overlong chunks", async () => {
    const callbacks: ((call: ApiCall, res: ServerResponse) => void)[] = [
      (_call, res) => res.writeHead(307, { Location: "/do-not-follow" }).end(),
      (_call, res) => res.writeHead(401).end("secret-upstream-message"),
      (_call, res) => res.end("not-json"),
      (_call, res) => res.end('{"choices":[],"choices":[]}'),
      (_call, res) => {
        res.write("a".repeat(130000))
        res.end("b".repeat(150000))
      },
      (_call, res) => res.end("a".repeat(300000)),
      (call, res) =>
        res.end(envelope(JSON.stringify({ taskId: call.data.taskId, ...work })).replace('"stop"', '"length"')),
      (call, res) =>
        res.end(
          envelope(JSON.stringify({ taskId: call.data.taskId, ...work })).replace(
            '"content":',
            '"tool_calls":[{}],"content":',
          ),
        ),
      (_call, res) => res.end(Buffer.from([0xff])),
    ]
    await loopback(
      (call, res) => callbacks.shift()!(call, res),
      async (target, calls) => {
        const count = callbacks.length
        for (let i = 0; i < count; i++) {
          await expect(invoke(target, task("input"))).rejects.toThrow(i < 2 ? /^model$/ : /^invalid$/)
        }
        expect(calls).toHaveLength(count)
      },
    )
  })
  it("rejects a reflected credential even when encoded and accepts an empty tool list", async () => {
    await loopback(
      (call, res) => {
        const content = JSON.stringify({
          ...work,
          taskId: call.data.taskId,
          deliverable: call.data.role === "modeling" ? "fixture-only-token" : work.deliverable,
        })
        res.end(
          envelope(content.replace("fixture-only-token", "fixture-only-\\u0074oken")).replace(
            '"content":',
            '"tool_calls":[],"content":',
          ),
        )
      },
      async (target) => {
        await expect(invoke(target, task("modeling"))).rejects.toThrow(/^invalid$/)
        expect(await invoke(target, task("input"))).toEqual(work)
      },
    )
  })
  it("cancels in-flight HTTP reads and distinguishes deadlines from user cancellation", async () => {
    const cancel = new AbortController()
    await loopback(
      (_call, res) => {
        res.write("partial")
        cancel.abort()
      },
      async (target, calls) => {
        await expect(invoke(target, task("input"), [], cancel.signal)).rejects.toThrow(/^cancelled$/)
        await expect(invoke(target, task("input"), [], cancel.signal)).rejects.toThrow(/^cancelled$/)
        await expect(
          invoke(target, task("input"), [], AbortSignal.abort(new DOMException("timeout", "TimeoutError"))),
        ).rejects.toThrow(/^timeout$/)
        expect(calls).toHaveLength(1)
      },
    )
  })
})
