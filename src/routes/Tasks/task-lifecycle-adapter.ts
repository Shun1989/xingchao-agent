import type { ConnectionClientService } from "../../../electron/ipc/connection.ts"
import type { ModelAccessService } from "../../../electron/xingchao/model-access-common.ts"
import type { TaskCenterService } from "../../../electron/xingchao/task-center-common.ts"
import type { TaskContinuityService } from "../../../electron/xingchao/task-continuity-common.ts"
import type { TaskExecutionService } from "../../../electron/xingchao/task-execution-common.ts"
import type { TaskObservabilityService } from "../../../electron/xingchao/task-observability-common.ts"
import type { TeamEvidenceDvpService } from "../../../electron/xingchao/team-evidence-dvp-common.ts"
import type { TaskExecutionScope } from "../../../src/domain/xingchao/task-execution.ts"
import type { TaskLifecycleEvent } from "./task-lifecycle-model.ts"
import type { TaskLifecycleActions } from "./TaskLifecyclePanel.tsx"

/** Adapts the real TaskCenterService IPC contract to the lifecycle panel. */
export function createTaskLifecycleActions(
  service: ConnectionClientService<TaskCenterService>,
  dvpService: ConnectionClientService<TeamEvidenceDvpService>,
  observabilityService: ConnectionClientService<TaskObservabilityService>,
  executionService: ConnectionClientService<TaskExecutionService>,
  continuityService: ConnectionClientService<TaskContinuityService>,
  modelAccessService: ConnectionClientService<ModelAccessService>,
  actor = "澜汐",
): TaskLifecycleActions {
  return {
    list: () => service.invoke("list"),
    create: async (input) => {
      const task = await service.invoke("create", {
        title: input.title,
        goal: input.goal,
        memory: input.memoryRefs,
        assignments: input.assigneeIds.map((workerId) => ({ workerId, title: "执行任务" })),
      })
      await ensureExecutionSpace(executionService, task.id, input.title)
      return task
    },
    dispatch: (id, assigneeIds) =>
      service.invoke(
        "assign",
        id,
        assigneeIds.map((workerId) => ({ workerId, title: "执行任务" })),
        actor,
      ),
    startParallel: (id) => service.invoke("start", id, actor),
    submitAssignment: (id, assignmentId, output, evidence) =>
      service.invoke("submit", id, assignmentId, output, evidence, actor),
    reviewAssignment: (id, assignmentId, decision, comment) =>
      service.invoke("review", { assignmentId, reviewer: actor, decision, comment }),
    submitReview: (id) => service.invoke("get", id),
    returnForRework: async (id, reason) => {
      const task = await service.invoke("get", id)
      const assignment = task.assignments.find((item) => item.status === "submitted")
      if (!assignment) throw new Error("没有可复核的执行项")
      return service.invoke("review", {
        assignmentId: assignment.id,
        reviewer: actor,
        decision: "return",
        comment: reason,
      })
    },
    accept: (id, note) => service.invoke("accept", id, actor, note || "统一验收通过"),
    launchExperts: (id, sourceRunId) => service.invoke("launchExperts", id, sourceRunId),
    syncExperts: (id) => service.invoke("syncExperts", id),
    listExpertBindings: () => service.invoke("listExpertBindings"),
    stopExperts: (id) => service.invoke("stopExperts", id),
    resumeExperts: (id) => service.invoke("resumeExperts", id),
    listDvpPlans: () => dvpService.invoke("listPlans"),
    listDvpSnapshots: (planId) => dvpService.invoke("list", planId),
    bindDvp: (taskId, planId) => dvpService.invoke("bindTask", taskId, planId),
    diffDvp: (fromId, toId) => dvpService.invoke("diff", fromId, toId),
    attachDvpRetest: (snapshotId, input) => dvpService.invoke("attachRetest", snapshotId, input),
    exportDvp: (snapshotId) => dvpService.invoke("exportMarkdown", snapshotId),
    pauseTask: async (id) => {
      const space = await ensureExecutionSpace(executionService, id)
      await stopLinkedTeamRun(service, id)
      await executionService.invoke("pause", space.id, "用户暂停，已停止关联 TeamRun")
      await observabilityService.invoke("pause", id, "用户暂停，已停止关联 TeamRun")
    },
    takeoverTask: async (id) => {
      const space = await ensureExecutionSpace(executionService, id)
      await stopLinkedTeamRun(service, id)
      await executionService.invoke("takeover", space.id, actor)
      await observabilityService.invoke("takeover", id, "等待用户接管，已停止关联 TeamRun")
    },
    resumeTask: async (id) => {
      const space = await ensureExecutionSpace(executionService, id)
      await resumeLinkedTeamRun(service, id)
      await executionService.invoke("resume", space.id, actor)
      await observabilityService.invoke("resume", id)
    },
    stopTask: async (id) => {
      const space = await ensureExecutionSpace(executionService, id)
      await stopLinkedTeamRun(service, id)
      await executionService.invoke("stop", space.id, "用户停止，已停止关联 TeamRun")
      await observabilityService.invoke("stop", id, "用户停止，已停止关联 TeamRun")
    },
    approveExecutionStep: async (taskId, stepId) => {
      const space = await ensureExecutionSpace(executionService, taskId)
      await executionService.invoke("decideApproval", space.id, stepId, "approved", actor)
    },
    rejectExecutionStep: async (taskId, stepId, reason) => {
      const space = await ensureExecutionSpace(executionService, taskId)
      await executionService.invoke("decideApproval", space.id, stepId, "rejected", actor, reason)
    },
    releaseIdleExecution: async (taskId) => {
      const space = await ensureExecutionSpace(executionService, taskId)
      await executionService.invoke("release", space.id, "用户释放执行权")
    },
    bindBrowserTask: (taskId, sessionId) => continuityService.invoke("bindBrowser", taskId, sessionId),
    observe: async (id) => ({
      events: await observabilityService.invoke("list", id),
      resources: await observabilityService.invoke("resources", id),
      control: await observabilityService.invoke("control", id),
      ...(await executionObservation(executionService, id)),
      ...(await continuityObservation(continuityService, service, id)),
      modelAccess: await modelAccessObservation(modelAccessService, id),
    }),
    onChanged: (listener) => {
      const offTask = service.serverEvents.on("taskChanged", () => listener({} as TaskLifecycleEvent))
      const offObservation = observabilityService.serverEvents.on("taskObservabilityChanged", () =>
        listener({} as TaskLifecycleEvent),
      )
      const offExecution = executionService.serverEvents.on("taskExecutionChanged", () =>
        listener({} as TaskLifecycleEvent),
      )
      const offContinuity = continuityService.serverEvents.on("taskContinuityChanged", () =>
        listener({} as TaskLifecycleEvent),
      )
      return () => {
        offTask()
        offObservation()
        offExecution()
        offContinuity()
      }
    },
  }
}

const defaultScopes: TaskExecutionScope[] = [
  {
    id: "browser-main",
    kind: "browser" as const,
    label: "浏览器任务空间",
    permissions: ["read", "interact"],
    summary: "当前任务可见页面和浏览器交互",
  },
  {
    id: "desktop-main",
    kind: "desktop" as const,
    label: "桌面执行范围",
    permissions: ["read", "interact"],
    summary: "受控桌面操作范围",
  },
  {
    id: "file-review",
    kind: "file" as const,
    label: "工程评审文件",
    permissions: ["read", "write"],
    summary: "仅任务评审包和导出文件",
  },
]

async function ensureExecutionSpace(
  service: ConnectionClientService<TaskExecutionService>,
  taskId: string,
  title = "执行器研发任务",
) {
  const spaces = await service.invoke("list", taskId)
  return spaces[0] ?? service.invoke("create", { taskId, title, scopes: defaultScopes })
}

async function executionObservation(service: ConnectionClientService<TaskExecutionService>, taskId: string) {
  const space = await ensureExecutionSpace(service, taskId)
  return {
    workspace: {
      id: space.id,
      kind: "browser-desktop",
      label: space.title,
      status: space.state,
      lastActivityAt: space.lastActivityAt,
    },
    scopes: space.scopes.map((scope) => ({
      id: scope.id,
      action: scope.label,
      target: scope.kind,
      access: scope.permissions.join("+"),
      status: space.activeScopeId === scope.id ? space.state : "standby",
      summary: scope.summary,
    })),
    approvals: space.approvals,
    idleRelease: {
      enabled: true,
      state: space.state === "released" ? "released" : "monitoring",
      timeoutSeconds: Math.round(space.idleTimeoutMs / 1000),
      lastActivityAt: space.lastActivityAt,
    },
  }
}

async function continuityObservation(
  continuity: ConnectionClientService<TaskContinuityService>,
  tasks: ConnectionClientService<TaskCenterService>,
  taskId: string,
) {
  const [explanations, existingReminders, review, task] = await Promise.all([
    continuity.invoke("explain", taskId),
    continuity.invoke("listReminders", taskId),
    continuity.invoke("review", taskId),
    tasks.invoke("get", taskId),
  ])
  const reminders = existingReminders.length ? existingReminders : await continuity.invoke("refreshReminders", taskId)
  return {
    continuity: {
      memoryExplanations: explanations.map((item) => ({
        id: item.id,
        layer: item.layer,
        revision: item.revision,
        label: item.title,
        why: item.reason,
        impact: item.impact,
        scope: item.allowedScopes.join("、"),
      })),
      rhythm: {
        status: task.status,
        summary: review.summary,
        items: reminders.map((item) => ({
          id: item.id,
          label: item.title,
          status: item.status,
          ...(item.dueAt !== undefined ? { dueAt: item.dueAt } : {}),
        })),
      },
      reminders: reminders.map((item) => ({
        id: item.id,
        title: item.title,
        status: item.status,
        kind: item.source,
        dueAt: item.dueAt,
        reason: item.detail,
        action: item.severity === "blocked" ? "进入整改" : "查看时间线",
      })),
      relationshipReview: {
        period: new Date(review.generatedAt).toLocaleDateString("zh-CN"),
        summary: review.summary,
        completed: review.completed,
        open: review.openItems,
        changes: review.nextSteps,
        sourceCount: review.memoryCount + review.evidenceCount,
      },
    },
  }
}

async function modelAccessObservation(service: ConnectionClientService<ModelAccessService>, taskId: string) {
  const [state, requests, usage, health, routes] = await Promise.all([
    service.invoke("state"),
    service.invoke("listRequests", taskId),
    service.invoke("listUsage", taskId),
    service.invoke("listHealthEvents"),
    service.invoke("listRoutes", taskId),
  ])
  const dynamicState = state as unknown as Record<string, unknown>
  const dynamicRecords = (...keys: string[]): Record<string, unknown>[] => {
    for (const key of keys) {
      const value = dynamicState[key]
      if (Array.isArray(value))
        return value.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    }
    return []
  }
  const prices = dynamicRecords("pricings", "prices", "pricing", "priceCatalog").map((item) => ({
    ...item,
    ...(typeof item.modelProfileId === "string" && item.modelId === undefined ? { modelId: item.modelProfileId } : {}),
    ...(typeof item.revision === "number" && item.version === undefined ? { version: `r${item.revision}` } : {}),
    ...(typeof item.inputMicrosPerToken === "number" && item.inputPerMillion === undefined
      ? { inputPerMillion: item.inputMicrosPerToken }
      : {}),
    ...(typeof item.outputMicrosPerToken === "number" && item.outputPerMillion === undefined
      ? { outputPerMillion: item.outputMicrosPerToken }
      : {}),
  }))
  const budgets = dynamicRecords("budgets", "quotaBudgets", "budgetLedger")
  const normalizedBudgets = budgets.map((item) => ({
    ...item,
    ...(typeof item.limitMicros === "number" && item.limit === undefined ? { limit: item.limitMicros } : {}),
    ...(typeof item.usedMicros === "number" && item.used === undefined ? { used: item.usedMicros } : {}),
    ...(typeof item.limitMicros === "number" && typeof item.usedMicros === "number" && item.remaining === undefined
      ? { remaining: Math.max(0, item.limitMicros - item.usedMicros) }
      : {}),
  }))
  const settlements = dynamicRecords("settlements", "costSettlements", "settlementLedger").map((item) => ({
    ...item,
    ...(typeof item.modelProfileId === "string" && item.modelId === undefined ? { modelId: item.modelProfileId } : {}),
    ...(typeof item.totalCostMicros === "number" && item.amount === undefined
      ? { amount: item.totalCostMicros / 1_000_000 }
      : {}),
  }))
  return {
    providers: state.providers.map((provider) => ({
      id: provider.id,
      label: provider.displayName,
      status: provider.status,
      modelCount: state.models.filter((model) => model.providerId === provider.id).length,
    })),
    models: state.models.map((model) => ({
      id: model.id,
      providerId: model.providerId,
      label: model.displayName,
      status: model.status,
      contextWindow: model.capability.contextWindow,
      capabilities: [
        model.capability.toolCalls ? "tools" : undefined,
        model.capability.images ? "vision" : undefined,
        model.capability.reasoning ? "reasoning" : undefined,
        model.capability.streaming ? "streaming" : undefined,
        model.capability.structuredOutput ? "structured" : undefined,
      ].filter((value): value is string => Boolean(value)),
    })),
    agents: state.agents.map((agent) => ({
      id: agent.id,
      label: agent.displayName,
      mode: agent.mode,
      modelId: agent.modelProfileId,
      permissions: [...agent.toolIds, ...agent.skillIds, ...agent.mcpIds],
    })),
    requests: requests
      .slice(-8)
      .reverse()
      .map((request) => ({
        id: request.id,
        status: request.status,
        providerId: request.providerId,
        modelId: request.modelProfileId,
        agentId: request.agentProfileId,
        policyDecision: request.blockedByPolicyId ? "deny" : undefined,
        at: request.requestedAt,
      })),
    routes: routes
      .slice(-8)
      .reverse()
      .map((route) => ({
        id: route.id,
        requestedModelId: route.requestedModelProfileId,
        selectedModelId: route.selected?.modelProfileId,
        status: route.status,
        fallback: route.attempts.some((attempt) => attempt.status !== "selected"),
        reason: route.attempts.find((attempt) => attempt.status !== "selected")?.reason,
        at: route.at,
      })),
    quotas: health
      .slice(-8)
      .reverse()
      .map((event) => ({
        id: event.id,
        providerId: event.providerId,
        status: event.status,
        reason: event.reason,
      })),
    costs: usage
      .slice(-8)
      .reverse()
      .map((item) => ({
        id: item.id,
        providerId: item.providerId,
        modelId: item.modelProfileId,
        units: (item.inputTokens ?? 0) + (item.outputTokens ?? 0),
        inputTokens: item.inputTokens,
        outputTokens: item.outputTokens,
        amount: item.costMicros / 1_000_000,
        currency: item.currency,
        period: item.status,
        settlementStatus: item.status,
        ...(typeof item.usageQuality === "string" ? { usageQuality: item.usageQuality } : {}),
      })),
    prices: prices.slice(-8).reverse(),
    budgets: normalizedBudgets.slice(-8).reverse(),
    settlements: settlements.slice(-8).reverse(),
  }
}

async function stopLinkedTeamRun(service: ConnectionClientService<TaskCenterService>, taskId: string): Promise<void> {
  try {
    await service.invoke("stopExperts", taskId)
  } catch (error) {
    if (!(error instanceof Error) || !/no TeamRun|no TeamRun binding|unavailable/iu.test(error.message)) throw error
  }
}

async function resumeLinkedTeamRun(service: ConnectionClientService<TaskCenterService>, taskId: string): Promise<void> {
  try {
    await service.invoke("resumeExperts", taskId)
  } catch (error) {
    if (!(error instanceof Error) || !/no TeamRun|no TeamRun binding|unavailable/iu.test(error.message)) throw error
  }
}
