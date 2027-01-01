import type { MemoryLayer, MemoryRecord, MemoryVersion } from "../../src/domain/xingchao/memory.ts"

import { serviceName } from "../branding.ts"
import { defineService } from "../ipc/connection.ts"

export interface MemoryMutationRequest {
  id?: string
  expectedRevision?: number
  layer: MemoryLayer
  title: string
  content: string
  tags?: string[]
  source?: string
}

export type MemoryMutationResult =
  | { status: "created" | "updated"; record: MemoryRecord }
  | { status: "conflict"; record: MemoryRecord; conflictOf: string; current: MemoryRecord }
  | { status: "deleted"; record: MemoryRecord }

export const MemoryService = defineService<{
  ServerEvents: { memoryChanged: { id: string; layer: MemoryLayer; status: MemoryRecord["status"] } }
  ClientInvokes: {
    list(): Promise<MemoryRecord[]>
    history(id: string): Promise<MemoryVersion[]>
    upsert(input: MemoryMutationRequest): Promise<MemoryMutationResult>
    remove(id: string, expectedRevision: number): Promise<MemoryMutationResult>
  }
}>(serviceName("memory-service"), {
  list: true,
  history: true,
  upsert: true,
  remove: true,
})
export type MemoryService = typeof MemoryService
