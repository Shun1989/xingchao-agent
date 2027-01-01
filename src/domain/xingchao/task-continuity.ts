export const continuityReminderStatuses = ["pending", "dismissed", "completed"] as const
export type ContinuityReminderStatus = (typeof continuityReminderStatuses)[number]
export type ContinuityReminderSeverity = "info" | "attention" | "blocked"

export interface MemoryReferenceExplanation {
  id: string
  taskId: string
  memoryId: string
  layer: "identity" | "project" | "episodic" | "semantic" | "procedural"
  revision: number
  title: string
  reason: string
  impact: string
  allowedScopes: string[]
}

export interface ContinuityReminder {
  id: string
  taskId: string
  title: string
  detail: string
  severity: ContinuityReminderSeverity
  status: ContinuityReminderStatus
  dueAt?: number
  source: "dvp" | "engineering" | "task" | "memory"
  createdAt: number
}

export interface RelationshipReview {
  id: string
  taskId: string
  generatedAt: number
  summary: string
  completed: string[]
  openItems: string[]
  nextSteps: string[]
  memoryCount: number
  evidenceCount: number
}

export interface BrowserTaskBinding {
  sessionId: string
  taskId: string
  spaceId: string
  boundAt: number
  lastActionAt: number
}

export interface TaskContinuityState {
  version: 1
  explanations: MemoryReferenceExplanation[]
  reminders: ContinuityReminder[]
  reviews: RelationshipReview[]
  browserBindings: BrowserTaskBinding[]
}
