import type {
  BrowserTaskBinding,
  ContinuityReminder,
  MemoryReferenceExplanation,
  RelationshipReview,
} from "../../src/domain/xingchao/task-continuity.ts"

import { serviceName } from "../branding.ts"
import { defineService } from "../ipc/connection.ts"

export const TaskContinuityService = defineService<{
  ServerEvents: { taskContinuityChanged: { taskId: string } }
  ClientInvokes: {
    explain(taskId: string): Promise<MemoryReferenceExplanation[]>
    listReminders(taskId?: string): Promise<ContinuityReminder[]>
    refreshReminders(taskId: string): Promise<ContinuityReminder[]>
    dismissReminder(id: string): Promise<ContinuityReminder>
    review(taskId: string): Promise<RelationshipReview>
    bindBrowser(taskId: string, sessionId: string): Promise<BrowserTaskBinding>
    browserBinding(sessionId: string): Promise<BrowserTaskBinding | null>
  }
}>(serviceName("task-continuity-service"), {
  explain: true,
  listReminders: true,
  refreshReminders: true,
  dismissReminder: true,
  review: true,
  bindBrowser: true,
  browserBinding: true,
})
export type TaskContinuityService = typeof TaskContinuityService
