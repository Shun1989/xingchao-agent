import { describe, expect, it, vi } from "vitest"
import { MemoryServiceImpl } from "./memory-service.ts"
import { MemoryStore, emptyMemoryState } from "./memory-store.ts"

function harness() {
  let state = emptyMemoryState()
  const store = new MemoryStore("C:\\memory", {
    readText: async () => JSON.stringify(state),
    writeText: async (_file, text) => {
      state = JSON.parse(text) as typeof state
    },
  })
  return { service: new MemoryServiceImpl(store), state: () => state }
}

describe("MemoryServiceImpl", () => {
  it("supports all five layers and keeps append-only history across edits", async () => {
    const { service, state } = harness()
    for (const layer of ["identity", "project", "episodic", "semantic", "procedural"] as const) {
      const result = await service.upsert({ layer, title: layer, content: `${layer} content` })
      expect(result.status).toBe("created")
    }
    const project = (await service.list()).find((item) => item.layer === "project")!
    const edited = await service.upsert({
      id: project.id,
      expectedRevision: project.revision,
      layer: "project",
      title: "project v2",
      content: "updated",
    })
    expect(edited.status).toBe("updated")
    expect((await service.history(project.id)).map((item) => item.action)).toEqual(["created", "updated"])
    expect(state().records).toHaveLength(5)
  })

  it("turns stale edits into conflict branches and preserves the original", async () => {
    const { service } = harness()
    const created = await service.upsert({ layer: "project", title: "Original", content: "one" })
    if (created.status !== "created") throw new Error("expected create")
    await service.upsert({
      id: created.record.id,
      expectedRevision: 1,
      layer: "project",
      title: "Fresh",
      content: "two",
    })
    const conflict = await service.upsert({
      id: created.record.id,
      expectedRevision: 1,
      layer: "project",
      title: "Stale",
      content: "three",
    })
    expect(conflict.status).toBe("conflict")
    const rows = await service.list()
    expect(rows.find((item) => item.id === created.record.id)?.title).toBe("Fresh")
    expect(rows.some((item) => item.status === "conflict" && item.conflictOf === created.record.id)).toBe(true)
  })

  it("deletes as a tombstone and creates a conflict branch for stale deletes", async () => {
    const { service } = harness()
    const created = await service.upsert({ layer: "procedural", title: "Rule", content: "keep history" })
    if (created.status !== "created") throw new Error("expected create")
    const deleted = await service.remove(created.record.id, 1)
    expect(deleted.status).toBe("deleted")
    const stale = await service.remove(created.record.id, 1)
    expect(stale.status).toBe("conflict")
    expect((await service.history(created.record.id)).map((item) => item.action)).toEqual(["created", "deleted"])
  })

  it("emits a change event after durable mutations", async () => {
    const { service } = harness()
    const listener = vi.fn()
    service.changed.on(listener)
    await service.upsert({ layer: "identity", title: "Name", content: "Eric" })
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ layer: "identity", status: "active" }))
  })
})
