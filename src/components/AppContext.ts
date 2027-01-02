import type { AttentionService } from "../../electron/attention/common.ts"
import type { AuthService } from "../../electron/auth/common.ts"
import type { BrowserService } from "../../electron/browser/common.ts"
import type { ChatService } from "../../electron/chat/common.ts"
import type { GitService } from "../../electron/git/common.ts"
import type { ConnectionClientService } from "../../electron/ipc/connection.ts"
import type { KnowledgeService } from "../../electron/knowledge/common.ts"
import type { LinkRuntimeService } from "../../electron/link-runtime/common.ts"
import type { ModelsService } from "../../electron/models/common.ts"
import type { SessionService } from "../../electron/session/common.ts"
import type { SettingsService } from "../../electron/settings/common.ts"
import type { SkillService } from "../../electron/skills/common.ts"
import type { UpdateService } from "../../electron/update/common.ts"
import type { ContentPackService } from "../../electron/xingchao/common.ts"
import type { MemoryService } from "../../electron/xingchao/memory-common.ts"
import type { MissionRunService } from "../../electron/xingchao/mission-common.ts"
import type { ModelAccessService } from "../../electron/xingchao/model-access-common.ts"
import type { TaskCenterService } from "../../electron/xingchao/task-center-common.ts"
import type { TaskContinuityService } from "../../electron/xingchao/task-continuity-common.ts"
import type { TaskExecutionService } from "../../electron/xingchao/task-execution-common.ts"
import type { TaskObservabilityService } from "../../electron/xingchao/task-observability-common.ts"
import type { TeamEvidenceDvpService } from "../../electron/xingchao/team-evidence-dvp-common.ts"

import * as React from "react"

export interface AppContextValue {
  attentionService: ConnectionClientService<AttentionService>
  browserService: ConnectionClientService<BrowserService>
  chatService: ConnectionClientService<ChatService>
  contentPackService: ConnectionClientService<ContentPackService>
  missionRunService: ConnectionClientService<MissionRunService>
  taskCenterService?: ConnectionClientService<TaskCenterService>
  teamEvidenceDvpService?: ConnectionClientService<TeamEvidenceDvpService>
  taskObservabilityService?: ConnectionClientService<TaskObservabilityService>
  taskExecutionService?: ConnectionClientService<TaskExecutionService>
  taskContinuityService?: ConnectionClientService<TaskContinuityService>
  modelAccessService?: ConnectionClientService<ModelAccessService>
  memoryService?: ConnectionClientService<MemoryService>
  gitService: ConnectionClientService<GitService>
  knowledgeService: ConnectionClientService<KnowledgeService>
  linkRuntimeService: ConnectionClientService<LinkRuntimeService>
  sessionService: ConnectionClientService<SessionService>
  skillService: ConnectionClientService<SkillService>
  modelsService: ConnectionClientService<ModelsService>
  settingsService: ConnectionClientService<SettingsService>
  authService: ConnectionClientService<AuthService>
  updateService: ConnectionClientService<UpdateService>
}

export const AppContext = React.createContext<AppContextValue | null>(null)

export function useAppContext(): AppContextValue {
  const ctx = React.useContext(AppContext)
  if (!ctx) {
    throw new Error("useAppContext must be used within AppContext.Provider")
  }
  return ctx
}

export function useChatService(): ConnectionClientService<ChatService> {
  return useAppContext().chatService
}

export function useContentPackService(): ConnectionClientService<ContentPackService> {
  return useAppContext().contentPackService
}

export function useMissionRunService(): ConnectionClientService<MissionRunService> {
  return useAppContext().missionRunService
}

export function useMemoryService(): ConnectionClientService<MemoryService> {
  const service = useAppContext().memoryService
  if (!service) throw new Error("Memory service is unavailable")
  return service
}

export function useTaskCenterService(): ConnectionClientService<TaskCenterService> {
  const service = useAppContext().taskCenterService
  if (!service) throw new Error("Task center service is unavailable")
  return service
}

export function useTeamEvidenceDvpService(): ConnectionClientService<TeamEvidenceDvpService> {
  const service = useAppContext().teamEvidenceDvpService
  if (!service) throw new Error("DVP evidence service is unavailable")
  return service
}

export function useTaskObservabilityService(): ConnectionClientService<TaskObservabilityService> {
  const service = useAppContext().taskObservabilityService
  if (!service) throw new Error("Task observability service is unavailable")
  return service
}

export function useTaskExecutionService(): ConnectionClientService<TaskExecutionService> {
  const service = useAppContext().taskExecutionService
  if (!service) throw new Error("Task execution service is unavailable")
  return service
}

export function useTaskContinuityService(): ConnectionClientService<TaskContinuityService> {
  const service = useAppContext().taskContinuityService
  if (!service) throw new Error("Task continuity service is unavailable")
  return service
}

export function useModelAccessService(): ConnectionClientService<ModelAccessService> {
  const service = useAppContext().modelAccessService
  if (!service) throw new Error("Model access service is unavailable")
  return service
}

export function useAttentionService(): ConnectionClientService<AttentionService> {
  return useAppContext().attentionService
}

export function useBrowserService(): ConnectionClientService<BrowserService> {
  return useAppContext().browserService
}

export function useSessionService(): ConnectionClientService<SessionService> {
  return useAppContext().sessionService
}

export function useGitService(): ConnectionClientService<GitService> {
  return useAppContext().gitService
}

export function useKnowledgeService(): ConnectionClientService<KnowledgeService> {
  return useAppContext().knowledgeService
}

export function useLinkRuntimeService(): ConnectionClientService<LinkRuntimeService> {
  return useAppContext().linkRuntimeService
}

export function useSkillService(): ConnectionClientService<SkillService> {
  return useAppContext().skillService
}

export function useModelsService(): ConnectionClientService<ModelsService> {
  return useAppContext().modelsService
}

export function useSettingsService(): ConnectionClientService<SettingsService> {
  return useAppContext().settingsService
}

export function useAuthService(): ConnectionClientService<AuthService> {
  return useAppContext().authService
}

export function useUpdateService(): ConnectionClientService<UpdateService> {
  return useAppContext().updateService
}
