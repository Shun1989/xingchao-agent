import type {
  CreateTaskInput,
  TaskAssignmentInput,
  TaskRecord,
  TaskReviewInput,
} from "../../src/domain/xingchao/task-center.ts"

import { serviceName } from "../branding.ts"
import { defineService } from "../ipc/connection.ts"

export interface TaskChangedEvent {
  id: string
  status: TaskRecord["status"]
  revision: number
  action: string
}

export const TaskCenterService = defineService<{
  ServerEvents: { taskChanged: TaskChangedEvent }
  ClientInvokes: {
    list(): Promise<TaskRecord[]>
    get(id: string): Promise<TaskRecord>
    create(input: CreateTaskInput): Promise<TaskRecord>
    assign(id: string, assignments: TaskAssignmentInput[], actor: string): Promise<TaskRecord>
    start(id: string, actor: string): Promise<TaskRecord>
    submit(id: string, assignmentId: string, output: string, evidence: string[], actor: string): Promise<TaskRecord>
    review(input: TaskReviewInput): Promise<TaskRecord>
    accept(id: string, reviewer: string, comment: string): Promise<TaskRecord>
  }
}>(serviceName("task-center-service"), {
  list: true,
  get: true,
  create: true,
  assign: true,
  start: true,
  submit: true,
  review: true,
  accept: true,
})
export type TaskCenterService = typeof TaskCenterService
