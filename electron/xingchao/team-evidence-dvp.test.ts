import type { DvpPlan } from "../../src/domain/xingchao/seat-dvp.ts"
import type { TeamTaskEvidenceRecord } from "../../src/domain/xingchao/task-center.ts"

import { describe, expect, it } from "vitest"
import { TeamEvidenceDvpManager } from "./team-evidence-dvp.ts"

const plan = {
  id: "P-01",
  input: { 计划版本: "1", DV项: "PRJ/REQ@A/DV-01" },
} as DvpPlan
const record = (id: string, version = 1): TeamTaskEvidenceRecord => ({
  teamRunId: "team-1",
  teamTaskId: id,
  kind: "work",
  owner: "transmission",
  role: "transmission",
  version,
  inputDigest: "a".repeat(64),
  resultDigest: "b".repeat(64),
  startedAt: 10,
  endedAt: 20,
  status: "submitted",
  output: { kind: "work", deliverable: "传动交付", evidence: ["依据"], unresolved: [] },
  evidence: ["依据"],
})

function fixture() {
  let snapshots: Awaited<ReturnType<ReturnType<typeof createStore>["read"]>> = []
  const store = {
    read: async () => structuredClone(snapshots),
    write: async (next: typeof snapshots) => {
      snapshots = structuredClone(next)
    },
  }
  return { manager: new TeamEvidenceDvpManager(store), read: () => snapshots }
}
function createStore() {
  return { read: async () => [], write: async (_next: unknown[]) => undefined }
}

describe("TeamEvidenceDvpManager", () => {
  it("binds versioned TeamTask evidence, diffs snapshots, and replays retest links", async () => {
    const { manager, read } = fixture()
    const first = await manager.bind(plan, "team-1", [record("work-1")], 100)
    const second = await manager.bind(plan, "team-1", [record("work-1", 2), record("review-1")], 200)
    const diff = await manager.diff(first.id, second.id)
    expect(diff.changed).toHaveLength(1)
    expect(diff.added).toHaveLength(1)
    expect((await manager.replay(first.id)).links[0]?.teamTaskId).toBe("work-1")
    const withRetest = await manager.attachRetest(second.id, {
      sampleId: "S-01",
      reportId: "R-01",
      result: "pass",
      note: "复验通过",
      at: 300,
    })
    expect(withRetest.retests).toHaveLength(1)
    expect(read()).toHaveLength(2)
    const markdown = await manager.exportMarkdown(withRetest.id)
    expect(markdown).toContain("DVP&R")
    expect(markdown).toContain("版本差异")
    expect(markdown).toContain("新增 1")
  })
})
