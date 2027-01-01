import type {
  AppendTaskObservationInput,
  TaskControlRecord,
  TaskControlState,
  TaskObservationEvent,
  TaskResourceSnapshot,
} from "../../src/domain/xingchao/task-observability.ts"

import { serviceName } from "../branding.ts"
import { defineService } from "../ipc/connection.ts"

export const TaskObservabilityService = defineService<{
  ServerEvents: { taskObservabilityChanged: { taskId: string; sequence: number } }
  ClientInvokes: {
    list(taskId?: string): Promise<TaskObservationEvent[]>
    resources(taskId: string): Promise<TaskResourceSnapshot[]>
    control(taskId: string): Promise<TaskControlRecord>
    append(input: AppendTaskObservationInput): Promise<TaskObservationEvent>
    setControl(taskId: string, state: TaskControlState, reason?: string): Promise<TaskControlRecord>
    pause(taskId: string, reason?: string): Promise<TaskControlRecord>
    takeover(taskId: string, reason?: string): Promise<TaskControlRecord>
    resume(taskId: string): Promise<TaskControlRecord>
    stop(taskId: string, reason?: string): Promise<TaskControlRecord>
  }
}>(serviceName("task-observability-service"), {
  list: true,
  resources: true,
  control: true,
  append: true,
  setControl: true,
  pause: true,
  takeover: true,
  resume: true,
  stop: true,
})
export type TaskObservabilityService = typeof TaskObservabilityService
