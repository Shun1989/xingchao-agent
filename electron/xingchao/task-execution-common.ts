import type {
  CreateTaskExecutionSpaceInput,
  RequestTaskApprovalInput,
  TaskApprovalRequest,
  TaskApprovalStatus,
  TaskExecutionObservationKind,
  TaskExecutionScope,
  TaskExecutionSpace,
} from "../../src/domain/xingchao/task-execution.ts"

import { serviceName } from "../branding.ts"
import { defineService } from "../ipc/connection.ts"

export interface TaskExecutionObservation {
  taskId: string
  kind: TaskExecutionObservationKind
  status: string
  summary: string
  resource?: {
    id: string
    label: string
    revision?: string
    digest?: string
    count?: number
  }
}

export const TaskExecutionService = defineService<{
  ServerEvents: { taskExecutionChanged: { taskId: string; spaceId: string; state: string } }
  ClientInvokes: {
    create(input: CreateTaskExecutionSpaceInput): Promise<TaskExecutionSpace>
    get(spaceId: string): Promise<TaskExecutionSpace>
    list(taskId?: string): Promise<TaskExecutionSpace[]>
    touch(spaceId: string, scopeId?: string): Promise<TaskExecutionSpace>
    requestApproval(spaceId: string, input: RequestTaskApprovalInput): Promise<TaskApprovalRequest>
    decideApproval(
      spaceId: string,
      approvalId: string,
      status: Extract<TaskApprovalStatus, "approved" | "rejected">,
      actor: string,
      reason?: string,
    ): Promise<TaskExecutionSpace>
    takeover(spaceId: string, actor: string): Promise<TaskExecutionSpace>
    resume(spaceId: string, actor?: string): Promise<TaskExecutionSpace>
    pause(spaceId: string, reason?: string): Promise<TaskExecutionSpace>
    stop(spaceId: string, reason?: string): Promise<TaskExecutionSpace>
    release(spaceId: string, reason?: string): Promise<TaskExecutionSpace>
    releaseIdle(now?: number): Promise<TaskExecutionSpace[]>
    record(input: TaskExecutionObservation): Promise<void>
  }
}>(serviceName("task-execution-service"), {
  create: true,
  get: true,
  list: true,
  touch: true,
  requestApproval: true,
  decideApproval: true,
  takeover: true,
  resume: true,
  pause: true,
  stop: true,
  release: true,
  releaseIdle: true,
  record: true,
})
export type TaskExecutionService = typeof TaskExecutionService

export type TaskExecutionScopeView = Pick<TaskExecutionScope, "id" | "kind" | "label" | "permissions" | "summary">
