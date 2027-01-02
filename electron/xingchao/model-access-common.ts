import type {
  AgentProfile,
  ModelAccessDecision,
  ModelAccessState,
  ModelProfile,
  ModelRequestRecord,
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
    upsertProvider(profile: ProviderProfile): Promise<ProviderProfile>
    upsertModel(profile: ModelProfile): Promise<ModelProfile>
    upsertAgent(profile: AgentProfile): Promise<AgentProfile>
    upsertPolicy(rule: PolicyRule): Promise<PolicyRule>
    evaluate(action: string, resource: string, agentProfileId?: string): Promise<ModelAccessDecision>
    recordRequest(record: ModelRequestRecord): Promise<ModelRequestRecord>
  }
}>(serviceName("model-access-service"), {
  state: true,
  listProviders: true,
  listModels: true,
  listAgents: true,
  listPolicies: true,
  listRequests: true,
  upsertProvider: true,
  upsertModel: true,
  upsertAgent: true,
  upsertPolicy: true,
  evaluate: true,
  recordRequest: true,
})
export type ModelAccessService = typeof ModelAccessService
