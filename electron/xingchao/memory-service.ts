import type { MemoryLayer, MemoryRecord, MemoryVersion } from "../../src/domain/xingchao/memory.ts"
import type { IConnectionService } from "../ipc/connection.ts"
import type { MemoryMutationRequest, MemoryMutationResult } from "./memory-common.ts"

import { randomUUID } from "node:crypto"
import { ConnectionService } from "../ipc/connection.ts"
import { ServiceEvent } from "../service-events.ts"
import { MemoryService } from "./memory-common.ts"
import { MemoryStore } from "./memory-store.ts"

const now = () => Date.now()
const cleanTags = (tags: string[] | undefined) =>
  [...new Set((tags ?? []).map((tag) => tag.trim()).filter(Boolean))].slice(0, 32)

export class MemoryServiceImpl {
  public readonly changed = new ServiceEvent<{ id: string; layer: MemoryLayer; status: MemoryRecord["status"] }>()
  readonly #store: MemoryStore
  #state: Awaited<ReturnType<MemoryStore["read"]>> | null = null
  #initialization: Promise<void> | null = null
  #queue: Promise<unknown> = Promise.resolve()

  public constructor(store: MemoryStore) {
    this.#store = store
  }

  async #ensure(): Promise<void> {
    if (!this.#initialization) this.#initialization = this.#store.read().then((state) => void (this.#state = state))
    await this.#initialization
  }

  async #mutate<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.#queue.then(operation, operation)
    this.#queue = next.then(
      () => undefined,
      () => undefined,
    )
    return next
  }

  public async list(): Promise<MemoryRecord[]> {
    await this.#ensure()
    return [...this.#state!.records].sort((a, b) => b.updatedAt - a.updatedAt)
  }

  public async history(id: string): Promise<MemoryVersion[]> {
    await this.#ensure()
    return this.#state!.history
      .filter((item) => item.recordId === id)
      .sort((a, b) => a.revision - b.revision || a.at - b.at)
  }

  public async upsert(input: MemoryMutationRequest): Promise<MemoryMutationResult> {
    return this.#mutate(async () => {
      await this.#ensure()
      const state = this.#state!
      const at = now()
      const current = input.id ? state.records.find((item) => item.id === input.id) : undefined
      const snapshot = {
        title: input.title.trim(),
        content: input.content.trim(),
        tags: cleanTags(input.tags),
        ...(input.source?.trim() ? { source: input.source.trim() } : {}),
      }
      if (current && input.expectedRevision !== undefined && input.expectedRevision !== current.revision) {
        const conflict: MemoryRecord = {
          ...snapshot,
          id: randomUUID(),
          layer: input.layer,
          status: "conflict",
          revision: 1,
          createdAt: at,
          updatedAt: at,
          conflictOf: current.id,
        }
        state.records.push(conflict)
        state.history.push(MemoryStore.versionFrom(conflict, "conflict", at))
        await this.#store.write(state)
        this.changed.emit({ id: conflict.id, layer: conflict.layer, status: conflict.status })
        return { status: "conflict", record: conflict, conflictOf: current.id, current }
      }
      if (current) {
        const updated: MemoryRecord = {
          ...current,
          ...snapshot,
          status: current.status === "deleted" ? "active" : current.status,
          revision: current.revision + 1,
          updatedAt: at,
          deletedAt: undefined,
        }
        const index = state.records.findIndex((item) => item.id === current.id)
        state.records[index] = updated
        state.history.push(MemoryStore.versionFrom(updated, "updated", at))
        await this.#store.write(state)
        this.changed.emit({ id: updated.id, layer: updated.layer, status: updated.status })
        return { status: "updated", record: updated }
      }
      const created: MemoryRecord = {
        ...snapshot,
        id: input.id ?? randomUUID(),
        layer: input.layer,
        status: "active",
        revision: 1,
        createdAt: at,
        updatedAt: at,
      }
      state.records.push(created)
      state.history.push(MemoryStore.versionFrom(created, "created", at))
      await this.#store.write(state)
      this.changed.emit({ id: created.id, layer: created.layer, status: created.status })
      return { status: "created", record: created }
    })
  }

  public async remove(id: string, expectedRevision: number): Promise<MemoryMutationResult> {
    return this.#mutate(async () => {
      await this.#ensure()
      const state = this.#state!
      const current = state.records.find((item) => item.id === id)
      if (!current) throw new Error("Memory record not found")
      if (expectedRevision !== current.revision) {
        const at = now()
        const conflict: MemoryRecord = {
          ...MemoryStore.cloneSnapshot(current),
          id: randomUUID(),
          layer: current.layer,
          status: "conflict",
          revision: 1,
          createdAt: at,
          updatedAt: at,
          conflictOf: current.id,
        }
        state.records.push(conflict)
        state.history.push(MemoryStore.versionFrom(conflict, "conflict", at))
        await this.#store.write(state)
        this.changed.emit({ id: conflict.id, layer: conflict.layer, status: conflict.status })
        return { status: "conflict", record: conflict, conflictOf: current.id, current }
      }
      const at = now()
      const deleted: MemoryRecord = {
        ...current,
        status: "deleted",
        revision: current.revision + 1,
        updatedAt: at,
        deletedAt: at,
      }
      state.records[state.records.findIndex((item) => item.id === id)] = deleted
      state.history.push(MemoryStore.versionFrom(deleted, "deleted", at))
      await this.#store.write(state)
      this.changed.emit({ id: deleted.id, layer: deleted.layer, status: deleted.status })
      return { status: "deleted", record: deleted }
    })
  }
}

export class MemoryServiceQuery
  extends ConnectionService<typeof MemoryService>
  implements IConnectionService<typeof MemoryService>
{
  readonly #manager: MemoryServiceImpl
  public constructor(manager: MemoryServiceImpl) {
    super(MemoryService)
    this.#manager = manager
  }
  public list = () => this.#manager.list()
  public history = (id: string) => this.#manager.history(id)
  public upsert = (input: MemoryMutationRequest) => this.#manager.upsert(input)
  public remove = (id: string, expectedRevision: number) => this.#manager.remove(id, expectedRevision)
  public get changed() {
    return this.#manager.changed
  }
}
