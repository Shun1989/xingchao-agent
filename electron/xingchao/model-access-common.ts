import type {
  AgentProfile,
  ModelAccessDecision,
  ModelAccessState,
  ModelProfile,
  ModelRequestRecord,
  ModelRouteCandidate,
  ModelRouteDecision,
  ModelUsageRecord,
  BillingBudgetAlert,
  BillingPriceSnapshot,
  BillingQuotaSnapshot,
  BillingReconciliationRecord,
  BillingRefreshInput,
  BillingSourceProfile,
  BillingSyncResult,
  CostSettlement,
  ProviderPricing,
  QuotaBudget,
  QuotaBudgetCheck,
  SettleUsageInput,
  ProviderHealthEvent,
  PolicyRule,
  ProviderProfile,
  RoutingGroup,
  ModelAdapterProfile,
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
    listRoutingGroups(): Promise<RoutingGroup[]>
    listAdapters(): Promise<ModelAdapterProfile[]>
    listRequests(taskId?: string): Promise<ModelRequestRecord[]>
    listBillingSources(providerId?: string): Promise<BillingSourceProfile[]>
    listBillingPriceSnapshots(sourceId?: string, providerId?: string): Promise<BillingPriceSnapshot[]>
    listBillingQuotaSnapshots(sourceId?: string, providerId?: string): Promise<BillingQuotaSnapshot[]>
    listBillingSyncs(sourceId?: string, providerId?: string): Promise<BillingSyncResult[]>
    listBillingReconciliations(providerId?: string, requestId?: string): Promise<BillingReconciliationRecord[]>
    listBillingBudgetAlerts(budgetId?: string, status?: BillingBudgetAlert["status"]): Promise<BillingBudgetAlert[]>
    listPricings(providerId?: string, modelProfileId?: string): Promise<ProviderPricing[]>
    listBudgets(providerId?: string, modelProfileId?: string, taskId?: string): Promise<QuotaBudget[]>
    listSettlements(taskId?: string, requestId?: string): Promise<CostSettlement[]>
    listUsage(taskId?: string): Promise<ModelUsageRecord[]>
    listHealthEvents(providerId?: string): Promise<ProviderHealthEvent[]>
    listRoutes(taskId?: string): Promise<ModelRouteDecision[]>
    upsertProvider(profile: ProviderProfile): Promise<ProviderProfile>
    upsertModel(profile: ModelProfile): Promise<ModelProfile>
    upsertAgent(profile: AgentProfile): Promise<AgentProfile>
    upsertPolicy(rule: PolicyRule): Promise<PolicyRule>
    upsertRoutingGroup(group: RoutingGroup): Promise<RoutingGroup>
    upsertAdapter(adapter: ModelAdapterProfile): Promise<ModelAdapterProfile>
    upsertBillingSource(source: BillingSourceProfile): Promise<BillingSourceProfile>
    upsertPricing(pricing: ProviderPricing): Promise<ProviderPricing>
    upsertBudget(budget: QuotaBudget): Promise<QuotaBudget>
    evaluate(action: string, resource: string, agentProfileId?: string): Promise<ModelAccessDecision>
    recordRequest(record: ModelRequestRecord): Promise<ModelRequestRecord>
    recordUsage(record: ModelUsageRecord): Promise<ModelUsageRecord>
    checkBudget(input: {
      providerId: string
      modelProfileId: string
      estimatedCostMicros: number
      taskId?: string
      currency?: string
    }): Promise<QuotaBudgetCheck>
    settleUsage(input: SettleUsageInput): Promise<CostSettlement>
    recordSettlement(settlement: CostSettlement): Promise<CostSettlement>
    refreshBilling(input: BillingRefreshInput): Promise<BillingSyncResult>
    recordBillingReconciliation(record: BillingReconciliationRecord): Promise<BillingReconciliationRecord>
    recordHealth(event: ProviderHealthEvent): Promise<ProviderHealthEvent>
    route(input: {
      taskId?: string
      agentProfileId?: string
      requestedModelProfileId?: string
      routingGroupId?: string
      adapterId?: string
      candidates?: ModelRouteCandidate[]
      estimatedCostMicros?: number
      currency?: string
    }): Promise<ModelRouteDecision>
  }
}>(serviceName("model-access-service"), {
  state: true,
  listProviders: true,
  listModels: true,
  listAgents: true,
  listPolicies: true,
  listRoutingGroups: true,
  listAdapters: true,
  listRequests: true,
  listBillingSources: true,
  listBillingPriceSnapshots: true,
  listBillingQuotaSnapshots: true,
  listBillingSyncs: true,
  listBillingReconciliations: true,
  listBillingBudgetAlerts: true,
  listPricings: true,
  listBudgets: true,
  listSettlements: true,
  listUsage: true,
  listHealthEvents: true,
  listRoutes: true,
  upsertProvider: true,
  upsertModel: true,
  upsertAgent: true,
  upsertPolicy: true,
  upsertRoutingGroup: true,
  upsertAdapter: true,
  upsertBillingSource: true,
  upsertPricing: true,
  upsertBudget: true,
  evaluate: true,
  recordRequest: true,
  recordUsage: true,
  checkBudget: true,
  settleUsage: true,
  recordSettlement: true,
  refreshBilling: true,
  recordBillingReconciliation: true,
  recordHealth: true,
  route: true,
})
export type ModelAccessService = typeof ModelAccessService
