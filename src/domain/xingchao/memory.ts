export const memoryLayers = ["identity", "project", "episodic", "semantic", "procedural"] as const
export type MemoryLayer = (typeof memoryLayers)[number]

export const memoryStatuses = ["active", "deleted", "conflict"] as const
export type MemoryStatus = (typeof memoryStatuses)[number]

export const memoryActions = ["created", "updated", "deleted", "conflict"] as const
export type MemoryAction = (typeof memoryActions)[number]

export interface MemorySnapshot {
  title: string
  content: string
  tags: string[]
  source?: string
}

export interface MemoryRecord extends MemorySnapshot {
  id: string
  layer: MemoryLayer
  status: MemoryStatus
  revision: number
  createdAt: number
  updatedAt: number
  deletedAt?: number
  conflictOf?: string
}

export interface MemoryVersion extends MemorySnapshot {
  id: string
  recordId: string
  revision: number
  action: MemoryAction
  status: MemoryStatus
  at: number
  conflictOf?: string
}

export interface MemoryState {
  version: 1
  records: MemoryRecord[]
  history: MemoryVersion[]
}

export interface MemoryMutationInput {
  expectedRevision?: number
  layer: MemoryLayer
  title: string
  content: string
  tags?: string[]
  source?: string
}
