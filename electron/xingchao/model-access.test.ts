import type {
  AgentProfile,
  ModelAccessState,
  ModelProfile,
  PolicyRule,
  ProviderProfile,
} from "../../src/domain/xingchao/model-access.ts"

import { describe, expect, it } from "vitest"
import { ModelAccessManager } from "./model-access.ts"

const provider: ProviderProfile = {
  id: "local",
  displayName: "Local gateway",
  protocol: "openai-compatible",
  endpointKind: "local",
  status: "available",
  revision: 1,
  updatedAt: 1,
}
const model: ModelProfile = {
  id: "local/coder",
  providerId: "local",
  modelId: "coder",
  displayName: "Coder",
  capability: {
    contextWindow: 1000,
    toolCalls: true,
    images: false,
    reasoning: true,
    streaming: true,
    structuredOutput: true,
  },
  status: "available",
  revision: 1,
  updatedAt: 1,
}
const agent: AgentProfile = {
  id: "explore",
  displayName: "Explore",
  mode: "subagent",
  modelProfileId: model.id,
  systemRevision: "r1",
  toolIds: ["read"],
  skillIds: [],
  mcpIds: [],
  maxSteps: 8,
  revision: 1,
  updatedAt: 1,
}
function fixture() {
  let state: ModelAccessState = { version: 1, providers: [], models: [], agents: [], policies: [], requests: [] }
  const manager = new ModelAccessManager({
    read: async () => structuredClone(state),
    write: async (value) => void (state = structuredClone(value)),
  })
  return { manager, read: () => state }
}
describe("ModelAccessManager", () => {
  it("persists provider, model and agent contracts", async () => {
    const { manager } = fixture()
    await manager.upsertProvider(provider)
    await manager.upsertModel(model)
    await manager.upsertAgent(agent)
    expect((await manager.state()).agents[0]).toMatchObject({ id: "explore", modelProfileId: "local/coder" })
  })
  it("evaluates last matching policy by action and resource", async () => {
    const { manager } = fixture()
    const deny: PolicyRule = {
      id: "deny-push",
      action: "shell",
      resource: "git push *",
      effect: "deny",
      revision: 1,
      updatedAt: 1,
    }
    await manager.upsertPolicy(deny)
    expect((await manager.evaluate("shell", "git push origin")).effect).toBe("deny")
    expect((await manager.evaluate("shell", "git status")).effect).toBe("ask")
  })
  it("records a request ledger and keeps sensitive values out", async () => {
    const { manager } = fixture()
    await expect(
      manager.recordRequest({
        id: "r1",
        agentProfileId: "explore",
        providerId: "local",
        modelProfileId: "local/coder",
        policyRevision: 1,
        status: "completed",
        requestedAt: 1,
        inputDigest: "a".repeat(64),
        toolCount: 1,
        errorCode: "timeout",
      }),
    ).resolves.toMatchObject({ id: "r1" })
    await expect(
      manager.recordRequest({
        id: "r2",
        agentProfileId: "explore",
        providerId: "C:\\private",
        modelProfileId: "local/coder",
        policyRevision: 1,
        status: "failed",
        requestedAt: 1,
        inputDigest: "a".repeat(64),
        toolCount: 0,
      }),
    ).rejects.toThrow()
  })
})
