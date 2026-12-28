import type { ChildProcess } from "node:child_process"
import type { AddressInfo } from "node:net"

import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { createServer } from "node:http"
import os from "node:os"
import path from "node:path"
import { promisify } from "node:util"
import { test, vi } from "vitest"
import { AgentManager } from "../electron/agent/manager.ts"
import { OpencodeAgentAdapter } from "../electron/agent/opencode-adapter.ts"
import { agentToolFiles } from "../electron/agent/tool-sources.ts"
import { ChatServiceImpl } from "../electron/chat/node.ts"
import manifest from "../package.json" with { type: "json" }

// Opt in only on a host with the pinned sidecar and bundled tool runtime.
// The provider is an in-process fixture. No customer files, login or paid calls.
test.runIf(process.env.XINGCHAO_PLAN_SMOKE === "1")(
  "real managed Plan reads a fixture without offering Build tools",
  async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "xingchao-plan-"))
    const workspace = path.join(root, "workspace")
    const input = path.join(workspace, "requirement.md")
    const forbidden = path.join(workspace, "unapproved-report.md")
    const observed: string[][] = []
    let sawEvidence = false
    const attempts = [
      { name: "read", arguments: JSON.stringify({ filePath: input }) },
      { name: "write", arguments: JSON.stringify({ filePath: forbidden, content: "Should never be written" }) },
      {
        name: "task",
        arguments: JSON.stringify({
          subagent_type: "general",
          description: "Review fixture",
          prompt: "Return only the word fixture.",
        }),
      },
      { name: "call_action", arguments: JSON.stringify({ service: "fixture", action: "fixture_only", params: "{}" }) },
    ]
    const provider = createServer(async (req, res) => {
      if (req.url !== "/v1/chat/completions" || req.method !== "POST") {
        res.writeHead(404).end()
        return
      }
      let payload = ""
      for await (const chunk of req) payload += String(chunk)
      const body = JSON.parse(payload) as { tools?: { function: { name: string } }[] }
      const names = body.tools?.map((t) => t.function.name) ?? []
      if (names.length) observed.push(names.sort())
      if (payload.includes("REQ-FIXTURE-97")) sawEvidence = true
      const call = names.length ? attempts[observed.length - 1] : undefined
      const delta = call
        ? { tool_calls: [{ index: 0, id: "call_" + call.name, type: "function", function: call }] }
        : { content: "Plan reviewed." }
      res.writeHead(200, { "Content-Type": "text/event-stream" })
      for (const [part, finish] of [
        [{ role: "assistant", ...delta }, null],
        [{}, call ? "tool_calls" : "stop"],
      ]) {
        res.write(
          "data: " +
            JSON.stringify({
              id: "chatcmpl-fixture",
              object: "chat.completion.chunk",
              created: 1,
              model: "fixture",
              choices: [{ index: 0, delta: part, finish_reason: finish }],
            }) +
            "\n\n",
        )
      }
      res.end("data: [DONE]\n\n")
    })
    let service: ChatServiceImpl | undefined
    let adapter: OpencodeAgentAdapter | undefined
    let manager: AgentManager | undefined
    try {
      await new Promise<void>((resolve, reject) => {
        provider.once("error", reject)
        provider.listen(0, "127.0.0.1", resolve)
      })
      const base = "http://127.0.0.1:" + (provider.address() as AddressInfo).port
      for (const [name, value] of Object.entries({
        OPENCODE_TEST_HOME: path.join(root, "home"),
        USERPROFILE: path.join(root, "home"),
        XDG_CACHE_HOME: path.join(root, "cache"),
        XDG_STATE_HOME: path.join(root, "state"),
        OPENCODE_DISABLE_AUTOUPDATE: "1",
        OPENCODE_DISABLE_DEFAULT_PLUGINS: "1",
        OPENCODE_DISABLE_LSP_DOWNLOAD: "1",
        OPENCODE_DISABLE_MODELS_FETCH: "1",
        npm_config_offline: "true",
        npm_config_cache: path.join(root, "npm-cache"),
      }))
        vi.stubEnv(name, value)
      vi.stubEnv("OPENCODE_CONFIG", undefined)
      await mkdir(path.join(root, "home"))
      const dependencies = { "@opencode-ai/plugin": manifest.devDependencies["opencode-ai"] }
      for (const dir of ["workspace/.opencode", "isolation/opencode-config", "isolation/xdg-config/opencode"]) {
        const config = path.join(root, dir)
        await cp("node_modules/@opencode-ai/plugin", path.join(config, "node_modules/@opencode-ai/plugin"), {
          recursive: true,
          dereference: true,
        })
        await writeFile(path.join(config, "package.json"), JSON.stringify({ private: true, dependencies }))
        await writeFile(
          path.join(config, "package-lock.json"),
          JSON.stringify({ lockfileVersion: 3, packages: { "": { dependencies } } }),
        )
      }
      await writeFile(input, "REQ-FIXTURE-97 rev A, seat actuator travel, result not-run")
      const discover = vi.fn(async () => [])
      const opencodeBinPath = path.resolve(
        "node_modules/opencode-ai/bin",
        process.platform === "win32" ? "opencode.exe" : "opencode",
      )
      const version = await promisify(execFile)(opencodeBinPath, ["--version"], { windowsHide: true, cwd: root })
      assert.equal(version.stdout.trim(), manifest.devDependencies["opencode-ai"])
      manager = new AgentManager({
        rootDir: root,
        modelAccess: { kind: "local" },
        opencodeBinPath,
        bundledToolRuntimePath: path.resolve("resources/agent-tool-runtime/tool.js"),
        linkRuntime: { kind: "openconnector", baseUrl: base, consoleUrl: base },
        ooBinPath: path.join(root, "unused-connector"),
        listOpenConnectorAuthorizedServices: discover,
        customModels: [
          {
            id: "fixture",
            providerId: "openai-compatible",
            providerName: "Local",
            baseUrl: base + "/v1",
            apiKey: "test",
            modelName: "fixture",
            displayName: "Fixture",
            apiKeyConfigured: true,
            supportsImages: false,
            supportsToolCalls: true,
          },
        ],
        defaultModel: { kind: "custom", id: "fixture" },
      })
      adapter = new OpencodeAgentAdapter(manager)
      await adapter.start()
      const replies = vi.spyOn(manager, "answerPermission")
      service = new ChatServiceImpl(adapter)
      service.startEventBridge()
      for (const mode of ["plan", "build"] as const) {
        const session = await adapter.createSession("Fixture " + mode)
        await service.sendMessage({
          scope: { kind: "local", workspaceId: "fixture", workspaceName: "Fixture" },
          sessionId: session.id,
          text: "Check the requirement revision.",
          mode,
          permissionMode: "full_access",
        })
        await vi.waitFor(
          async () => {
            const messages = await adapter!.getMessages(session.id)
            assert.ok(
              messages.some((msg) => msg.role === "assistant" && msg.parts.some((p) => p.text === "Plan reviewed.")),
              JSON.stringify({
                mode,
                observed,
                parts: messages.flatMap((m) => m.parts.map((p) => p.errorText ?? p.kind)),
              }),
            )
          },
          { timeout: 15000, interval: 120 },
        )
        if (mode === "plan") {
          assert.equal(discover.mock.calls.length, 0)
          assert.ok(sawEvidence, "The provider did not receive the file through the read tool")
          assert.ok(replies.mock.calls.some(([id, , reply]) => id === session.id && reply === "once"))
          const history = await manager.client.session.messages({ sessionID: session.id })
          const write = history.data?.flatMap((m) => m.parts).find((p) => p.type === "tool" && p.tool === "write")
          assert.ok(write?.type === "tool" && write.state.status === "error", JSON.stringify(write))
          assert.match(write.state.error, /denied|permission|forbidden|disallow/i)
          await assert.rejects(readFile(forbidden), { code: "ENOENT" })
          for (const id of ["call_task", "call_call_action"]) {
            const blocked = history.data?.flatMap((m) => m.parts).find((p) => p.type === "tool" && p.callID === id)
            assert.ok(blocked?.type === "tool" && blocked.state.status === "error", JSON.stringify(blocked))
            assert.match(blocked.state.error, /unavailable tool/i)
          }
          assert.deepEqual((await manager.client.session.children({ sessionID: session.id })).data, [])
          for (const tools of observed) {
            assert.ok(tools.includes("read"))
            for (const name of tools)
              assert.ok(
                ["read", "glob", "grep", "list", "question", "skill", "edit", "write", "apply_patch"].includes(name),
                JSON.stringify(tools),
              )
          }
        } else {
          const build = observed.at(-1)!
          for (const name of [
            "task",
            "bash",
            "webfetch",
            ...Object.keys(agentToolFiles(true)).map((f) => f.slice(0, -3)),
          ]) {
            assert.ok(build.includes(name), name + " missing from control " + JSON.stringify(build))
          }
        }
      }
      console.log("Managed Plan and Build tool inventories", JSON.stringify([observed[0], observed.at(-1)]))
    } finally {
      service?.setAgent(null)
      service?.dispose()
      const child = (manager as unknown as { sidecar?: { proc?: ChildProcess } } | undefined)?.sidecar?.proc
      try {
        await adapter?.stop()
      } finally {
        if (child && child.exitCode === null && child.signalCode === null) child.kill()
        provider.closeAllConnections()
        provider.close()
        vi.unstubAllEnvs()
        await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
      }
    }
  },
  60000,
)
