import type { AgentEvent } from "./contract/event.ts"
import type { AgentSendOptions, CancelAgentInput, PromptAgentInput } from "./contract/input.ts"
import type { ExternalAgentAdapterOptions } from "./external/adapter-base.ts"
import type { ExternalAgentRuntimeStatus } from "./external/status.ts"

import { afterEach, describe, expect, it, vi } from "vitest"
import { AGENT_PROFILES } from "./contract/profile.ts"
import { ExternalAgentAdapter } from "./external/adapter-base.ts"

class LedgerExternalAdapter extends ExternalAgentAdapter {
  public readonly kind = "claude-code" as const
  public readonly profile = AGENT_PROFILES["claude-code"]

  public constructor(options: ExternalAgentAdapterOptions) {
    super(options)
  }

  public emitForTest(event: AgentEvent): void {
    this.emit(event)
  }

  public runtimeStatus(): Promise<ExternalAgentRuntimeStatus> {
    return Promise.resolve({
      kind: "claude-code",
      displayName: "Claude Code",
      binary: { status: "detected", path: "claude" },
      login: { status: "logged_in" },
      loginHint: "",
    })
  }

  protected handleStart(): Promise<void> {
    return Promise.resolve()
  }

  protected handleStop(): Promise<void> {
    return Promise.resolve()
  }

  protected handlePrompt(_input: PromptAgentInput, _options?: AgentSendOptions): Promise<void> {
    return Promise.resolve()
  }

  protected handleCancel(_input: CancelAgentInput, _options?: AgentSendOptions): Promise<void> {
    return Promise.resolve()
  }
}

describe("agent usage ledger bridge", () => {
  const adapters: LedgerExternalAdapter[] = []

  afterEach(async () => {
    await Promise.all(adapters.splice(0).map((adapter) => adapter.stop()))
  })

  it("writes measured external usage and keeps the request token fields", async () => {
    const recordRequest = vi.fn(async () => undefined)
    const recordUsage = vi.fn(async () => undefined)
    const adapter = new LedgerExternalAdapter({ modelLedger: { recordRequest, recordUsage } })
    adapters.push(adapter)
    await adapter.start()
    await adapter.send({
      type: "prompt",
      sessionId: "wanta-ext:claude-code:11111111-1111-4111-8111-111111111111",
      text: "measure",
      agentModelId: "claude-sonnet",
    })

    adapter.emitForTest({
      event: "usageUpdated",
      data: {
        sessionId: "wanta-ext:claude-code:11111111-1111-4111-8111-111111111111",
        tokenUsage: { total: 42, input: 30, output: 12, reasoning: 0, cache: { read: 0, write: 0 } },
      },
    })
    await Promise.resolve()
    await Promise.resolve()

    expect(recordUsage).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: expect.any(String),
        providerId: "external:claude-code",
        modelProfileId: "claude-sonnet",
        inputTokens: 30,
        outputTokens: 12,
        costMicros: 0,
        currency: "UNKNOWN",
        status: "estimated",
        source: "agent-event:usageUpdated",
      }),
    )
    expect(recordRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: "external:claude-code",
        modelProfileId: "claude-sonnet",
        inputTokens: 30,
        outputTokens: 12,
      }),
    )
  })

  it("does not turn ACP context occupancy into billable token counts", async () => {
    const recordRequest = vi.fn(async () => undefined)
    const recordUsage = vi.fn(async () => undefined)
    const adapter = new LedgerExternalAdapter({ modelLedger: { recordRequest, recordUsage } })
    adapters.push(adapter)
    await adapter.start()
    await adapter.send({
      type: "prompt",
      sessionId: "wanta-ext:claude-code:22222222-2222-4222-8222-222222222222",
      text: "context only",
    })

    adapter.emitForTest({
      event: "usageUpdated",
      data: {
        sessionId: "wanta-ext:claude-code:22222222-2222-4222-8222-222222222222",
        tokenUsage: {
          total: 900,
          input: 0,
          output: 0,
          reasoning: 0,
          cache: { read: 0, write: 0 },
          contextWindow: 1000,
        },
      },
    })
    await Promise.resolve()
    await Promise.resolve()

    expect(recordUsage).not.toHaveBeenCalled()
    expect(recordRequest).toHaveBeenCalledWith(
      expect.not.objectContaining({ inputTokens: expect.anything(), outputTokens: expect.anything() }),
    )
  })
})
