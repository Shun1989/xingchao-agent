import type {
  AgentProfile,
  ModelAccessDecision,
  ModelAccessState,
  ModelProfile,
  ModelRequestRecord,
  ModelRouteCandidate,
  ModelRouteDecision,
  ModelUsageRecord,
  ProviderHealthEvent,
  PolicyRule,
  ProviderProfile,
} from "../../src/domain/xingchao/model-access.ts"

import { serviceName } from "../branding.ts"
import { defineService } from "../ipc/connection.ts"

export const ModelAccessService = defineService<{
  ServerEvents: { modelAccessChanged: { kind: string; id?: string } }
  ClientInvokes: {
    state(): Promise<ModelAccessState>
    listProviders(): Promise<ProviderProfile[]>
    listModels(): Promise<ModelProfile[]>
    listAgents(): Promise<AgentProfile[]>
    listPolicies(): Promise<PolicyRule[]>
    listRequests(taskId?: string): Promise<ModelRequestRecord[]>
    listUsage(taskId?: string): Promise<ModelUsageRecord[]>
    listHealthEvents(providerId?: string): Promise<ProviderHealthEvent[]>
    listRoutes(taskId?: string): Promise<ModelRouteDecision[]>
    upsertProvider(profile: ProviderProfile): Promise<ProviderProfile>
    upsertModel(profile: ModelProfile): Promise<ModelProfile>
    upsertAgent(profile: AgentProfile): Promise<AgentProfile>
    upsertPolicy(rule: PolicyRule): Promise<PolicyRule>
    evaluate(action: string, resource: string, agentProfileId?: string): Promise<ModelAccessDecision>
    recordRequest(record: ModelRequestRecord): Promise<ModelRequestRecord>
    recordUsage(record: ModelUsageRecord): Promise<ModelUsageRecord>
    recordHealth(event: ProviderHealthEvent): Promise<ProviderHealthEvent>
    route(input: { taskId?: string; agentProfileId?: string; requestedModelProfileId?: string; candidates?: ModelRouteCandidate[] }): Promise<ModelRouteDecision>
  }
}>(serviceName("model-access-service"), {
  state: true,
  listProviders: true,
  listModels: true,
  listAgents: true,
  listPolicies: true,
  listRequests: true,
  listUsage: true,
  listHealthEvents: true,
  listRoutes: true,
  upsertProvider: true,
  upsertModel: true,
  upsertAgent: true,
  upsertPolicy: true,
  evaluate: true,
  recordRequest: true,
  recordUsage: true,
  recordHealth: true,
  route: true,
})
export type ModelAccessService = typeof ModelAccessService
