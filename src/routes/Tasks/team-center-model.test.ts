import type { MissionRunSummary } from "../../../electron/xingchao/mission-common.ts"
import type { TeamRun } from "@/domain/xingchao/actuator-team.ts"

import { expect, test } from "vitest"
import { buildTeamCenterItems, filterTeamCenterItems, teamProgress } from "./team-center-model.ts"

const mission = (status: MissionRunSummary["status"], updatedAt: number): MissionRunSummary => ({
  attempt: 1,
  createdAt: updatedAt - 10,
  events: [
    {
      at: updatedAt - 10,
      sequence: 1,
      status: "admitted",
      type: "mission-admitted",
    },
  ],
  fleetRevision: "fleet",
  goal: "Mission delivery",
  missionId: "mission-1",
  runId: "run-1",
  status,
  updatedAt,
})

const team = (status: TeamRun["status"] = "running"): TeamRun => ({
  createdAt: 10,
  fleetRevision: "fleet",
  goal: "Six role review",
  id: "team-1",
  knowledgeDigest: "a".repeat(64),
  model: "local",
  modelBinding: "b".repeat(64),
  status,
  tasks: [
    {
      endedAt: 12,
      id: "task-1",
      kind: "work",
      owner: "input",
      output: { kind: "work", deliverable: "draft", evidence: ["source"], unresolved: [] },
      role: "input",
      startedAt: 11,
      version: 1,
    },
  ],
  updatedAt: 20,
})

test("buildTeamCenterItems merges mission and team records by latest update", () => {
  const items = buildTeamCenterItems([mission("running", 15)], [team()])
  expect(items.map((item) => item.kind)).toEqual(["team", "mission"])
  expect(items[0]?.progressLabel).toContain("1/6")
  expect(items[1]?.status).toBe("running")
})

test("teamProgress counts unique completed roles and active jobs", () => {
  const value = teamProgress(team())
  expect(value).toEqual({ completed: 1, total: 6, active: 0 })
})

test("filterTeamCenterItems supports status and query filters", () => {
  const items = buildTeamCenterItems([mission("blocked", 15)], [team()])
  expect(filterTeamCenterItems(items, "blocked", "")).toHaveLength(1)
  expect(filterTeamCenterItems(items, "all", "six role")).toHaveLength(1)
})
