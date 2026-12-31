import { Anchor, Check, Compass, ShipWheel } from "lucide-react"
import * as React from "react"
import { useFleetSkin } from "@/components/fleet-skin-context.ts"
import { useRuntimeFleet } from "@/components/runtime-fleet-context.ts"
import { useXingchaoTheme } from "@/components/xingchao-theme-context.ts"
import { useT } from "@/i18n"
import { cn } from "@/lib/utils"
import { fleetSkinAssetUrl } from "@/skins/fleet-skin-assets.ts"
import { isBuiltinFleetSkinId } from "@/skins/fleet-skins.ts"

export function FleetHarborRoute({ onOpenVoyage }: { onOpenVoyage: () => void }) {
  const t = useT()
  const runtimeFleet = useRuntimeFleet()
  const { activeCrewId, requestCrew, pendingCrewId, error, retry, preloadCrew } = useFleetSkin()
  const { theme } = useXingchaoTheme()
  const crews = runtimeFleet.snapshot.crews
  const activeCrew = runtimeFleet.index.crewById.get(activeCrewId) ?? runtimeFleet.index.crewById.get("watchtide")!
  const members = runtimeFleet.index.agentsForCrew(activeCrew.id)

  return (
    <div className="fleet-route xc-port h-full overflow-y-auto">
      <div className="fleet-page mx-auto grid max-w-[100rem] gap-8">
        <section className="fleet-hero fleet-page-hero xc-panorama overflow-hidden border">
          <div className="relative z-10 flex flex-col justify-center gap-5">
            <div className="xc-kicker flex items-center gap-2 text-sm">
              <Compass className="size-4" /> 星潮航局 · 舰队港口
            </div>
            <div>
              <h1 className="text-3xl font-semibold text-foreground">{activeCrew.name}</h1>
              <p className="mt-2 max-w-3xl text-base leading-7 text-muted-foreground">{activeCrew.description}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button className="fleet-button-primary" type="button" onClick={onOpenVoyage}>
                <ShipWheel className="size-4" /> 规划新航程
              </button>
              <span className="flex items-center gap-2 text-sm text-muted-foreground">
                {t("fleet.runtimeCount", {
                  crews: crews.length,
                  agents: runtimeFleet.snapshot.agents.length,
                })}
              </span>
              {crews.length !== 10 && <span className="text-xs text-muted-foreground">{t("fleet.builtinCount")}</span>}
            </div>
          </div>
        </section>

        <section>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold">选择主团</h2>
            </div>
            <span className="text-sm text-muted-foreground">当前：{theme.name}</span>
          </div>
          {runtimeFleet.status === "fallback" && (
            <p
              className="mb-4 rounded-lg border border-amber-400/40 bg-amber-50/70 px-4 py-3 text-sm text-amber-950"
              role="status"
            >
              {t("fleet.runtimeFallback")}
            </p>
          )}
          {error && (
            <div
              className="mb-4 flex items-center justify-between gap-4 rounded-lg border border-red-400/40 bg-red-950/20 px-4 py-3 text-sm"
              role="alert"
            >
              <span>{error}</span>
              <button
                className="shrink-0 underline underline-offset-4"
                type="button"
                data-captain-safe-control
                onClick={retry}
              >
                重试
              </button>
            </div>
          )}
          <div className="fleet-crew-grid">
            {crews.map((crew) => {
              const crewTheme = runtimeFleet.index.themeById.get(crew.themeId)!
              return (
                <button
                  data-crew-id={crew.id}
                  key={crew.id}
                  type="button"
                  aria-pressed={activeCrewId === crew.id}
                  onClick={() => requestCrew(crew.id)}
                  onPointerEnter={() => {
                    if (isBuiltinFleetSkinId(crew.id)) preloadCrew(crew.id)
                  }}
                  onFocus={() => {
                    if (isBuiltinFleetSkinId(crew.id)) preloadCrew(crew.id)
                  }}
                  className={cn("fleet-crew-card text-left", activeCrewId === crew.id && "is-active")}
                  style={
                    {
                      "--crew-color": crewTheme.primary,
                      "--crew-accent": crewTheme.accent,
                    } as React.CSSProperties
                  }
                >
                  <span className="xc-crest" aria-hidden="true">
                    {isBuiltinFleetSkinId(crew.id) ? (
                      <span style={{ maskImage: `url("${fleetSkinAssetUrl(`${crew.id}.crest`)}")` }} />
                    ) : (
                      <Anchor size={22} />
                    )}
                  </span>
                  <span className="min-w-0">
                    <strong className="block text-base">{crew.name}</strong>
                    <span className="mt-1 block text-xs leading-5 text-muted-foreground">{crew.domain}</span>
                  </span>
                  {activeCrewId === crew.id && <Check className="xc-selected" size={17} aria-hidden="true" />}
                  {pendingCrewId === crew.id && (
                    <span className="mt-2 block text-xs text-primary" role="status">
                      切换中
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </section>

        <section className="xc-roster">
          <article className="xc-team-profile">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground">
                <Anchor className="size-5" />
              </span>
              <div>
                <h2 className="text-xl font-semibold">{activeCrew.name}成员</h2>
                <p className="mt-1 text-sm text-muted-foreground">{activeCrew.motto}</p>
              </div>
            </div>
            <span className="text-sm text-muted-foreground">{activeCrew.routingSignals.slice(0, 3).join(" · ")}</span>
          </article>
          <div className="xc-members">
            {members.map((agent) => (
              <article data-agent-id={agent.id} key={agent.id} className="fleet-panel p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-primary">{agent.role === "captain" ? "船长" : "船员"}</p>
                    <h3 className="mt-1 text-lg font-semibold">{agent.name}</h3>
                    <p className="text-sm text-muted-foreground">{agent.title}</p>
                  </div>
                </div>
                <p className="mt-4 line-clamp-3 text-sm leading-6 text-muted-foreground">{agent.biography}</p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {agent.capabilities.map((capability) => (
                    <span key={capability.id} className="rounded bg-muted px-2 py-1 text-xs">
                      {capability.label}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
