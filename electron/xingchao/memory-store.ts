import type { MemoryRecord, MemorySnapshot, MemoryState, MemoryVersion } from "../../src/domain/xingchao/memory.ts"

import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import { atomicWriteText } from "../atomic-file.ts"
import { isMissingFileError, logStoreReadFailure } from "../store-diagnostics.ts"

const id = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/)
const text = (max: number) => z.string().min(1).max(max)
const snapshot = z.strictObject({
  title: text(240),
  content: text(8_000),
  tags: z.array(text(80)).max(32),
  source: z.string().max(1_000).optional(),
})
const record = snapshot.extend({
  id,
  layer: z.enum(["identity", "project", "episodic", "semantic", "procedural"]),
  status: z.enum(["active", "deleted", "conflict"]),
  revision: z.number().int().positive(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  deletedAt: z.number().int().nonnegative().optional(),
  conflictOf: id.optional(),
})
const version = snapshot.extend({
  id,
  recordId: id,
  revision: z.number().int().positive(),
  action: z.enum(["created", "updated", "deleted", "conflict"]),
  status: z.enum(["active", "deleted", "conflict"]),
  at: z.number().int().nonnegative(),
  conflictOf: id.optional(),
})
const stateSchema = z.strictObject({
  version: z.literal(1),
  records: z.array(record).max(2_000),
  history: z.array(version).max(20_000),
})

export const emptyMemoryState = (): MemoryState => ({ version: 1, records: [], history: [] })

export function normalizeMemoryState(value: unknown): MemoryState {
  const state = stateSchema.parse(value)
  const ids = new Set<string>()
  for (const item of state.records) {
    if (ids.has(item.id)) throw new Error("Duplicate memory record id")
    ids.add(item.id)
    if (item.updatedAt < item.createdAt) throw new Error("Memory record timestamps are invalid")
  }
  const historyIds = new Set<string>()
  for (const item of state.history) {
    if (historyIds.has(item.id)) throw new Error("Duplicate memory version id")
    historyIds.add(item.id)
    if (!ids.has(item.recordId)) throw new Error("Memory version points to an unknown record")
  }
  return state
}

export interface MemoryStoreDeps {
  readText(filePath: string): Promise<string>
  writeText(filePath: string, content: string): Promise<void>
}

const defaultDeps: MemoryStoreDeps = {
  readText: (filePath) => readFile(filePath, "utf8"),
  writeText: (filePath, content) => atomicWriteText(filePath, content, { mode: 0o600 }),
}

export class MemoryStore {
  readonly #file: string
  readonly #deps: MemoryStoreDeps

  public constructor(userDataDirectory: string, deps: MemoryStoreDeps = defaultDeps) {
    this.#file = path.join(userDataDirectory, "xingchao-memory.json")
    this.#deps = deps
  }

  public async read(): Promise<MemoryState> {
    try {
      const raw = await this.#deps.readText(this.#file)
      return normalizeMemoryState(JSON.parse(raw))
    } catch (error) {
      if (isMissingFileError(error)) return emptyMemoryState()
      logStoreReadFailure("Long-term memory", this.#file, error)
      throw error
    }
  }

  public async write(state: MemoryState): Promise<void> {
    const validated = normalizeMemoryState(state)
    await this.#deps.writeText(this.#file, `${JSON.stringify(validated, null, 2)}\n`)
  }

  public static cloneSnapshot(record: MemoryRecord): MemorySnapshot {
    return {
      title: record.title,
      content: record.content,
      tags: [...record.tags],
      ...(record.source ? { source: record.source } : {}),
    }
  }

  public static versionFrom(
    record: MemoryRecord,
    action: MemoryVersion["action"],
    at: number,
    id = randomUUID(),
  ): MemoryVersion {
    return {
      ...MemoryStore.cloneSnapshot(record),
      id,
      recordId: record.id,
      revision: record.revision,
      action,
      status: record.status,
      at,
      ...(record.conflictOf ? { conflictOf: record.conflictOf } : {}),
    }
  }
}
