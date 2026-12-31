# Open-source research watch

## 2026-12-31 · From design references to reviewable plans

The [design decision record](design-review/selection.md) pins six Google, Material and Apple repositories to reviewed commit and license links. The application uses its own fleet assets and implementation. No sample app, icon collection, vendor brand or proprietary font was bundled.

The [Mr. Day One Chinese site](https://mrday.one/zh-CN) and first-party documentation were reachable on December 31. The [introduction](https://mrday.one/zh-CN/docs/introduction) describes documentation for desktop v0.14.28. The [changelog](https://mrday.one/zh-CN/changelog) listed v0.14.33 on December 26 and labels some features as upcoming. Observations below describe published product guidance. No vendor binary, code or service was used for acceptance.

| First-party reference                                                                                         | Decision and application                                                                                                                               | Acceptance or remaining gap                                                                                                         |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| [Plan and execution modes](https://mrday.one/zh-CN/docs/agent-modes)                                          | Keep the existing confirmation step. The host determines when a validation plan must stay in managed Plan.                                             | A Build request for the fixture must reach a restricted Plan tool inventory.                                                        |
| [Work progress](https://mrday.one/zh-CN/docs/watch-it-work)                                                   | Display who receives each item and show the exact engineering fields before dispatch.                                                                  | Chart tests check crew order and show missing fields. Per-node live status still needs a scheduler.                                 |
| [Expert teams](https://mrday.one/zh-CN/docs/team-view)                                                        | Borrow scoped responsibility and integrated review. Hand off the DV identifier from the design captain to the test engineer and requirements reviewer. | One host-generated plan and one review turn. No parallel model fan-out or automatic extra spend.                                    |
| [Reviewable changes](https://mrday.one/zh-CN) and [recovery](https://mrday.one/zh-CN/docs/stop-steer-recover) | Compare current inputs with the last accepted requirement for the same project and ID. Preserve historical receipts.                                   | The A → B comparison shows old and new travel. A pending B hides A as a current DV source. No automatic undo of files or approvals. |
| [Automatic checks](https://mrday.one/zh-CN/docs/auto-checks)                                                  | Validate inputs, identify missing evidence, recompute the receipt from the ledger, then verify the actual Markdown output.                             | Missing samples, altered verdicts and retired retries are negative cases. Reviewing a plan cannot produce measurements.             |
| [Approvals](https://mrday.one/zh-CN/docs/approvals) and [extensions](https://mrday.one/zh-CN/docs/extensions) | Keep tool authority in the host. Treat imported labels, methods and reference text as data.                                                            | No new tool grants or plugin execution. The document writer targets only the current private output directory.                      |

The [AIAG APQP overview](https://www.aiag.org/training-and-resources/manuals/details/APQP-3), [Adient Rev 7.0 §4.3](https://www.adient.com/wp-content/uploads/2022/02/Global-Supplier-Standards-Manual-Quality.pdf#page=4) and [Yanfeng Wuhu seating role](https://www.yanfeng.com/cn/engineer-design-147) were revisited for scope. Use revision-aware traceability. No internal PLUS approval matrix or customer-specific sample size is inferred. The [plan format](seat-dvp.md) is original and limited to seat adjuster output travel.

Evidence in this file is refreshed from first-party GitHub repository pages and the GitHub public API. Star counts are
snapshots, not popularity claims. No source code from the watched projects is copied into Xingchao Navigation.

## 2026-08-14 weekly scan

| Repository                                                          | Stars | License    | Latest push | Relevant design                                                                                                                                | Do not copy                                                        | Xingchao decision                                                                                                                        |
| ------------------------------------------------------------------- | ----: | ---------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [modelstudioai/openwork](https://github.com/modelstudioai/openwork) |    23 | Apache-2.0 | 2026-08-13  | Desktop shell and agent runtime have separate responsibilities; permission confirmation and workspace/session management are first-class.      | Product/provider-specific ModelStudio and Qwen integration.        | Keep Xingchao's Electron main-process security boundary and OpenCode adapter; use the same separation principle, not its implementation. |
| [OpenLoaf/OpenLoaf](https://github.com/OpenLoaf/OpenLoaf)           |    96 | AGPL-3.0   | 2026-05-14  | Secretary → project agent → worker hierarchy and project-scoped memory/skills make delegation ownership visible.                               | AGPL implementation and unbounded cross-project context injection. | Retain one chief assistant, exactly one primary crew, and at most two support crews; keep memory/tool authority explicit.                |
| [Orkas-AI/Orkas](https://github.com/Orkas-AI/Orkas)                 | 1,202 | MIT        | 2026-08-12  | Deferred recipient wake-up avoids agents executing before the commander's dispatch turn is complete; turn-based runaway guards are observable. | Self-modifying skill behavior without a reviewed package boundary. | Consider deferred dispatch for the live multi-crew runtime; require content packs to remain declarative and non-executable.              |

The current implementation slice adopts the shared principle that installable capability/content must cross a narrow,
auditable main-process boundary. Xingchao's implementation is original: it validates its own manifest, rejects unsafe ZIP
entries, requires SHA-256 coverage for every asset, stages writes, and atomically publishes an immutable `id/version`
directory.

## Star benchmark

Snapshot date: 2026-08-14 (GitHub public API).

| Compared object   | Confirmed official public main repository                                 |   Stars | Status                                                                                                                                                  |
| ----------------- | ------------------------------------------------------------------------- | ------: | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WorkBuddy         | N/A                                                                       |     N/A | Product name is identifiable, but no official open-source main repository was verified. Unrelated repositories using the same name were excluded.       |
| Hermes Agent      | [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) | 230,436 | Verified through the Nous Research organization and repository metadata; MIT.                                                                           |
| Deepseek Hareness | N/A                                                                       |     N/A | No official repository was verified; the supplied name may be misspelled.                                                                               |
| Alice Agent       | N/A                                                                       |     N/A | No official open-source product main repository was verified. `itshen/Alice_methodology` remains methodology-only and is not treated as product source. |

The effective stop threshold is therefore **230,436 Stars**, the highest value among confirmed official public main
repositories above. [Shun1989/xingchao-agent](https://github.com/Shun1989/xingchao-agent) has **0 Stars** in the same
snapshot. The threshold has not been reached, so the weekly iteration continues.

## Publication prerequisite status

- `origin`: `https://github.com/Shun1989/xingchao-agent.git`.
- `upstream`: fetch-only `https://github.com/oomol-lab/wanta.git`; push URL is disabled.
- `gh auth status`: authenticated as `Shun1989`; repository permission is `ADMIN`.
- The public repository exists with `origin` configured. Publication is permitted after the current change set passes its
  validation gates.

## 2026-08-14 continuation scan

| Repository                                                          |  Stars | License    | Latest push | Relevant design                                                                                                                                      | Xingchao decision                                                                                                                                  |
| ------------------------------------------------------------------- | -----: | ---------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| [aaif-goose/goose](https://github.com/aaif-goose/goose)             | 52,797 | Apache-2.0 | 2026-08-14  | Desktop, CLI, API, extensions, and custom distributions are separate surfaces; preconfigured capability does not require UI/runtime coupling.        | Keep 补给包 declarative and make the main process the only installation authority. Runtime activation remains a later, explicit adapter.           |
| [makecindy/cindy](https://github.com/makecindy/cindy)               |  2,067 | Apache-2.0 | 2026-08-14  | Memory, Skills, automation, MCP, and future plugins remain distinct concepts; its README explicitly marks the plugin marketplace as not yet shipped. | Do not label pack activation or a marketplace complete merely because package import UI exists.                                                    |
| [modelstudioai/openwork](https://github.com/modelstudioai/openwork) |     23 | Apache-2.0 | 2026-08-13  | The desktop shell owns permission confirmation, workspace state, previews, and user interaction while the Agent runtime stays separate.              | Keep archive selection and destructive removal confirmation in the Electron main-process service, returning only redacted pack summaries to React. |

Metadata was read from each repository's GitHub API record and first-party README. No source code was copied.

## 2026-08-21 weekly scan

Star snapshot date: 2026-08-21. Counts below come from first-party GitHub repository pages; GitHub abbreviates Apache
Maka's value on the page, so it is recorded as displayed rather than expanded into a fabricated exact count.

| Repository                                                | Stars | License           | Activity evidence                                                                  | Relevant design                                                                                                                  | Do not copy                                                                               | Xingchao decision                                                                                                                |
| --------------------------------------------------------- | ----: | ----------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| [limboo-ai/limboo](https://github.com/limboo-ai/limboo)   |    89 | MIT               | First-party page current on 2026-08-21; 181 commits and tagged desktop releases.   | Resume verifies repository reality before continuing; release artifacts carry checksums and public provenance attestations.      | Provider-specific Claude/Cursor adapters and its product-specific session implementation. | Treat clean, verified repository state as a publication prerequisite; retain Xingchao's existing runtime and adapter boundaries. |
| [vastsa/PI-Desktop](https://github.com/vastsa/PI-Desktop) |    50 | LGPL-3.0-or-later | First-party page current on 2026-08-21; 1,175 commits and cross-platform releases. | Renderer privileges stay narrow while a host core owns persistence, secrets, permissions, and workspace access.                  | LGPL implementation details, plugin APIs, and Pi-specific runtime behavior.               | Keep Electron main/preload IPC narrow; use only the boundary principle and original Xingchao implementation.                     |
| [apache/maka](https://github.com/apache/maka)             |  2.0k | Apache-2.0        | First-party page current on 2026-08-21; 3,634 commits; entered Apache incubation.  | Model messages, tool calls/results, permission decisions, and termination facts form an append-only, inspectable runtime record. | Incubating APIs and event schemas that are not yet stable contracts for Xingchao.         | Consider append-only mission events for future crash recovery; this week's slice only restores deterministic Git state.          |

No source code was copied. The implemented Git attributes policy is original and fixes a locally reproduced Windows
failure mode: Git reported 972 modified files even though their normalized blobs matched the index.

## Star benchmark refresh on 2026-08-21

| Compared object   | Confirmed official public main repository                                 |   Stars | Status                                                                                                             |
| ----------------- | ------------------------------------------------------------------------- | ------: | ------------------------------------------------------------------------------------------------------------------ |
| WorkBuddy         | N/A                                                                       |     N/A | Search did not verify an official open-source main repository; unrelated same-name repositories remain excluded.   |
| Hermes Agent      | [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) | 233,866 | Verified through the Nous Research organization and GitHub repository API at 2026-08-21 23:58 +08:00; MIT.         |
| Deepseek Hareness | N/A                                                                       |     N/A | No official repository was verified; the supplied name still appears misspelled or non-public.                     |
| Alice Agent       | N/A                                                                       |     N/A | No official open-source product main repository was verified; `itshen/Alice_methodology` remains methodology-only. |

The effective stop threshold is **233,866 Stars**. On 2026-08-21 at 23:58 +08:00, GitHub repository metadata reports
[Shun1989/xingchao-agent](https://github.com/Shun1989/xingchao-agent) at **0 Stars**. The threshold has not been reached,
so the weekly iteration continues.

## Publication prerequisite status on 2026-08-21

- `origin` remains `https://github.com/Shun1989/xingchao-agent.git`.
- `upstream` remains fetch-only; its push URL is `DISABLED`.
- `gh auth status` succeeds for `Shun1989`; repository metadata reports `viewerPermission: ADMIN` and confirms origin as
  `Shun1989/xingchao-agent`.
- The three audited local commits through `2977376d887952fe54e58b6f89257b458fc29db8` were fast-forward pushed to
  `origin/codex/xingchao-platform`. A read-only remote SHA check matched the local head; upstream remained untouched.

## Star benchmark and Runtime Fleet publication refresh on 2026-08-22

GitHub repository metadata was refreshed after Windows keyring authentication succeeded for `Shun1989`.

| Compared object   | Confirmed official public main repository                                 |   Stars | Status                                                                                                          |
| ----------------- | ------------------------------------------------------------------------- | ------: | --------------------------------------------------------------------------------------------------------------- |
| WorkBuddy         | N/A                                                                       |     N/A | Search returned guides, integrations, and third-party clones, but no verifiable official open-source main repo. |
| Hermes Agent      | [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) | 234,169 | Official Nous Research repository; MIT; pushed on 2026-08-22.                                                   |
| Deepseek Hareness | N/A                                                                       |     N/A | Exact-name repository search returned no results; the supplied name remains unverified or misspelled.           |
| Alice Agent       | N/A                                                                       |     N/A | Search returned unrelated small projects with no evidence of being the named product's official main repo.      |

The effective stop threshold is therefore **234,169 Stars**. GitHub reports
[Shun1989/xingchao-agent](https://github.com/Shun1989/xingchao-agent) at **0 Stars** on 2026-08-22, so the threshold has
not been reached.

Publication evidence for Runtime Fleet Activation:

- `gh auth status` succeeded for `Shun1989`; token scopes include `repo` and `workflow`.
- GitHub reports `viewerPermission: ADMIN`, default branch `codex/xingchao-platform`, and the expected project owner.
- A fresh focused matrix passed 16 test files / 100 tests before publication.
- Fetch reported 0 behind / 20 ahead; an ordinary non-force push advanced `origin/codex/xingchao-platform` from
  `253440c` through `04bbaa2be2102981d541decc7970ebdde9b81b1d`.
- The upstream push URL remained `DISABLED`; no Release, Prerelease, or installer was created or uploaded.

## 2026-08-25 focused review: MkThingsHQ/mkagent

Snapshot date: 2026-08-25. Evidence was read from the repository metadata, first-party README and architecture/security
documents, selected implementation and tests, release metadata, commit history, contributor API, and public Actions API.
No MkAgent or Craft source code was copied into Xingchao Navigation.

| Repository                                                  | Stars | License    | Activity and maturity evidence                                                                                                                                           |
| ----------------------------------------------------------- | ----: | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [MkThingsHQ/mkagent](https://github.com/MkThingsHQ/mkagent) |   165 | Apache-2.0 | Created 2026-08-09; latest push 2026-08-24; one visible contributor; one v0.1.0 release on 2026-08-10; the latest three CI runs were failing at the 2026-08-25 snapshot. |

MkAgent is a deliberately reduced, local-first Craft Agents distribution. Its `NOTICE` and upstream-sync documentation
pin the inherited Craft OSS baseline and separate unchanged reuse, deliberate Lite seams, and removed features. Its Bun
monorepo exposes Desktop, WebUI, and CLI through a shared server/protocol layer, while the Pi agent SDK runs in a separate
subprocess over JSONL stdio. Sessions use JSONL storage, per-session serialized writes, temporary-file replacement, and a
durability regression that requires a user message to reach disk before an acknowledgement is emitted.

### Xingchao adoption decision

1. **Adopt now as governance, not as a rewrite.** Add a pinned-Wanta lineage manifest and classify audited files as
   strict upstream reuse, Xingchao seam, or intentionally removed/owned behavior. Hash drift and require the appropriate
   regression group for each changed seam. This is the strongest immediate lesson because Xingchao is already a Wanta
   derivative and must survive future upstream syncs without losing security or branding boundaries.
2. **Use the event/durability ideas in Tasks 12–13.** Treat fleet selection, captain state, voice policy, permission
   decisions, rollback, and terminal outcomes as versioned runtime events. Do not acknowledge a user-visible committed
   choice until its persisted state is durable; restart tests must replay the same authoritative state.
3. **Keep a protocol-neutral runtime seam as a later extension point.** Shared DTOs and one runtime serving several
   clients are useful long-term, but WebUI/CLI are not part of the current deliverable. The immediate design should keep
   Electron UI, orchestration, persistence, and provider adapters separable without introducing Bun, Pi, or WebSocket RPC
   merely to resemble MkAgent.
4. **Retain process isolation as a provider hardening option.** A provider runtime subprocess can contain crashes and
   dependency conflicts, and a minimal IPC contract can narrow which code handles credentials even though the subprocess
   still receives them. Adopt it only when a second provider or unstable native/runtime dependency justifies the
   operational cost; do not replace the working Wanta/OpenCode kernel pre-emptively.
5. **Do not copy its weak or immature edges.** MkAgent's current main branch is not green, Windows/macOS packages are
   unsigned/ad-hoc signed, and public history is too short for production reliability claims. Its documented
   multi-window `latest writer wins` model is weaker than Xingchao's explicit producer/epoch rules; JSONL needs schema
   versioning, corruption reporting, locking, and compaction before it can be a durable Xingchao mission ledger. Path
   checks and destructive workspace handling must also be independently threat-modeled rather than inherited by trust.

Apache-2.0 permits compatible reuse when its terms and notices are preserved, but MkAgent itself carries attributed Craft
lineage. Xingchao will therefore absorb the design principles above and keep its implementation original unless a future
change has a specific, reviewed reason to import code with complete Apache/NOTICE attribution.

## 2026-08-28 weekly scan

Snapshot date: 2026-08-28. Metadata, README, latest release, and latest commit evidence came from each first-party GitHub
repository and API. No source code was copied into Xingchao Navigation.

| Repository                                                          |  Stars | License    | Activity evidence                                            | Relevant design                                                                                                                               | Do not copy                                                                          | Xingchao decision                                                                                                       |
| ------------------------------------------------------------------- | -----: | ---------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| [OpenHands/OpenHands](https://github.com/OpenHands/OpenHands)       | 85,331 | MIT        | v1.16.0 and commit `b50c60c` on 2026-08-27                   | One control surface can use local, container, VM, and remote Agent backends, but the README explicitly distinguishes unsandboxed host access. | Its cloud/enterprise topology and provider-specific automation integrations.         | Keep runtime location and authority explicit; external Skills must cross a fail-closed local filesystem boundary.       |
| [aaif-goose/goose](https://github.com/aaif-goose/goose)             | 53,586 | Apache-2.0 | v1.48.0 on 2026-08-27; latest commit `caf5951` on 2026-08-27 | Desktop, CLI, API, providers, MCP extensions, and custom distributions remain separately configurable surfaces.                               | Rust implementation, provider catalog, and distribution-specific extension behavior. | Preserve Xingchao's narrow Skill mirror adapter instead of coupling external Skill layout to the Agent runtime.         |
| [modelstudioai/openwork](https://github.com/modelstudioai/openwork) |     24 | Apache-2.0 | v0.2.1 and commit `27d65b7` on 2026-08-18                    | The desktop owns permission, workspace, preview, and session interaction while the Agent runtime owns execution progress.                     | ModelStudio/Qwen product coupling and its cloud-console path.                        | Retain the Electron main-process authority for filesystem mirroring and expose only diagnostics/status to the renderer. |

This week's implementation is original. The shared lesson adopted is architectural: extension content must be copied
through a bounded host-owned adapter, not trusted to reproduce arbitrary filesystem objects inside the runtime. Xingchao
materializes only in-root links, rejects escaping links and cycles, and publishes through a retry-bounded rollback path.

## Star benchmark refresh on 2026-08-28

| Compared object   | Confirmed official public main repository                                 |   Stars | Status                                                                                                                                            |
| ----------------- | ------------------------------------------------------------------------- | ------: | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| WorkBuddy         | N/A                                                                       |     N/A | Search found Tencent's benchmark plus third-party guides, mirrors, skins, and integrations, but no official open-source product main repository.  |
| Hermes Agent      | [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) | 237,379 | Official Nous Research repository; MIT; pushed on 2026-08-28.                                                                                     |
| Deepseek Hareness | N/A                                                                       |     N/A | The only exact-name result is an unverified personal zero-Star repository; the supplied name remains likely misspelled.                           |
| Alice Agent       | N/A                                                                       |     N/A | Search returned unrelated same-name personal and organization projects with no evidence identifying the named product's official main repository. |

The effective stop threshold is **237,379 Stars**. GitHub reports
[Shun1989/xingchao-agent](https://github.com/Shun1989/xingchao-agent) at **0 Stars** on 2026-08-28, so the weekly
iteration continues.

## Publication prerequisite status on 2026-08-28

- Windows keyring authentication succeeds for `Shun1989`; GitHub reports `viewerPermission: ADMIN` for the origin.
- `origin` is `https://github.com/Shun1989/xingchao-agent.git`; `upstream` remains fetch-only with push set to `DISABLED`.
- A fresh fetch reported the current branch 0 commits behind and 36 commits ahead before this weekly change.
- After all quality gates passed, commit `81340ec280e084dff17f9c64122b0f2d7369b4e1` was ordinary-pushed to
  `origin/codex/xingchao-platform`; no force push, merge, Release, or upstream write was performed.

## 2026-09-03 GitHub official API/repository snapshot

Snapshot date: 2026-09-03 (Asia/Shanghai). This is a frozen, auditable snapshot: the Stars values below are the
specified values for this date and must not be replaced by a later live API response. `HEAD` is the latest
default-branch commit date in the snapshot; release dates are publication dates. The repository and release links are
first-party GitHub sources. No source code was copied into Xingchao Navigation.

| Repository                                                    |  Stars | License    | HEAD       | Release                                                                            | Relevant design to borrow                                                                                                    | Do not copy                                                                                               | Xingchao adoption decision                                                                                                     |
| ------------------------------------------------------------- | -----: | ---------- | ---------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| [oomol-lab/wanta](https://github.com/oomol-lab/wanta)         |     70 | Apache-2.0 | 2026-09-02 | [v0.1.181](https://github.com/oomol-lab/wanta/releases/tag/v0.1.181), 2026-09-02   | A desktop host can own workspace, Skills, permissions, artifacts, runtime lifecycle, and capability-driven adapters.         | OOMOL-specific model/catalog/Console routing, provider behavior, and branding.                            | Keep Wanta as the sole host/runtime baseline; retain Xingchao's original seams and do not add a second host/runtime.           |
| [aaif-goose/goose](https://github.com/aaif-goose/goose)       | 53,854 | Apache-2.0 | 2026-09-02 | [v1.48.0](https://github.com/aaif-goose/goose/releases/tag/v1.48.0), 2026-08-27    | Extension governance: explicit MCP/extension surfaces, provider and distribution configuration, and capability ownership.    | Goose's Rust runtime, provider catalog, ACP/MCP implementation details, and custom-distribution behavior. | Borrow extension governance only; keep Xingchao's narrow main-process install/validation boundary and runtime adapter.         |
| [OpenHands/OpenHands](https://github.com/OpenHands/OpenHands) | 85,989 | MIT        | 2026-09-02 | [v1.16.0](https://github.com/OpenHands/OpenHands/releases/tag/v1.16.0), 2026-08-27 | A control center can make backend selection, agent work, automation, events, and delegated outcomes explicit and recordable. | Agent Canvas/Agent Server code, cloud/enterprise topology, and provider-specific automation integrations. | Borrow structured delegation records only; keep Wanta as the sole host/runtime and preserve the current IPC/adapter contracts. |
| [agno-agi/agno](https://github.com/agno-agi/agno)             | 42,018 | Apache-2.0 | 2026-09-02 | [v3.0.5](https://github.com/agno-agi/agno/releases/tag/v3.0.5), 2026-09-01         | AgentOS is a useful future control-plane reference for serving agents, teams/workflows, sessions, storage/traces, and RBAC.  | Agno's Python/AgentOS runtime, API/data model, deployment templates, and control-plane implementation.    | Future control-plane reference only; introduce no Agno runtime or dependency into the current Wanta baseline.                  |

### Frozen-source audit trail

The field mapping is `stargazers_count` → Stars, `license.spdx_id` → License, latest default-branch commit date →
HEAD, and release `published_at` → release date. The official metadata and release API records are:

- Wanta: [repository metadata API](https://api.github.com/repos/oomol-lab/wanta) and [v0.1.181 release API](https://api.github.com/repos/oomol-lab/wanta/releases/tags/v0.1.181).
- Goose: [repository metadata API](https://api.github.com/repos/aaif-goose/goose) and [v1.48.0 release API](https://api.github.com/repos/aaif-goose/goose/releases/tags/v1.48.0).
- OpenHands: [repository metadata API](https://api.github.com/repos/OpenHands/OpenHands) and [v1.16.0 release API](https://api.github.com/repos/OpenHands/OpenHands/releases/tags/v1.16.0).
- Agno: [repository metadata API](https://api.github.com/repos/agno-agi/agno) and [v3.0.5 release API](https://api.github.com/repos/agno-agi/agno/releases/tags/v3.0.5).

The confidence is high for the official repository identities, licenses, and release links. The 2026-09-03 Stars and
HEAD values are intentionally preserved as the supplied snapshot, not re-derived from a later response.

## Star benchmark refresh on 2026-09-03

The benchmark uses only a confirmed official public product repository. `N/A` is a deliberate unresolved result, not a
zero-star claim and not permission to substitute a similarly named project.

| Compared object   | Confirmed official public main repository                                 |   Stars | License    | Status                                                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------- | ------: | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| origin            | [Shun1989/xingchao-agent](https://github.com/Shun1989/xingchao-agent)     |       0 | Apache-2.0 | Origin baseline for comparison.                                                                                                                                 |
| WorkBuddy         | N/A                                                                       |     N/A | N/A        | Tencent's [workbuddy-bench](https://github.com/Tencent/workbuddy-bench) is a benchmark/evaluation framework, not the product's main repository; it is excluded. |
| Hermes Agent      | [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) | 240,115 | MIT        | Confirmed official public main repository; highest confirmed value in this snapshot.                                                                            |
| Deepseek Hareness | N/A                                                                       |     N/A | N/A        | The name cannot be confirmed. Do not replace it with `Harness` or any other similarly named project.                                                            |
| Alice Agent       | N/A                                                                       |     N/A | N/A        | No official open-source product main repository was confirmed under this name.                                                                                  |

The stop threshold is therefore **240,115 Stars**, the highest value among confirmed objects. The threshold is defined
by confirmed identity only; unresolved names do not raise or replace it.

## 2026-09-04 live API refresh

This refresh preserves the frozen 2026-09-03 snapshot above and records the current values returned by the official
GitHub repository and search APIs on 2026-09-04 (Asia/Shanghai). No watched-project source code was copied.

| Repository                                                    |  Stars | License    | Latest push | Current decision                                                                                                                         |
| ------------------------------------------------------------- | -----: | ---------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [oomol-lab/wanta](https://github.com/oomol-lab/wanta)         |     69 | Apache-2.0 | 2026-09-02  | Continue using Wanta as the sole desktop host/runtime baseline.                                                                          |
| [aaif-goose/goose](https://github.com/aaif-goose/goose)       | 53,901 | Apache-2.0 | 2026-09-04  | Retain only the extension-governance lesson; do not import its Rust runtime or provider implementation.                                  |
| [OpenHands/OpenHands](https://github.com/OpenHands/OpenHands) | 86,152 | MIT        | 2026-09-04  | Retain structured delegation/event-record ideas; do not copy Agent Server, cloud topology, or provider-specific automation code.         |
| [agno-agi/agno](https://github.com/agno-agi/agno)             | 42,046 | Apache-2.0 | 2026-09-04  | Keep as a future control-plane reference only; add no Python/AgentOS runtime or dependency to the current Electron/Wanta implementation. |

### Star benchmark refresh on 2026-09-04

| Compared object   | Confirmed official public main repository                                 |   Stars | Status                                                                                                                                                                   |
| ----------------- | ------------------------------------------------------------------------- | ------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| origin            | [Shun1989/xingchao-agent](https://github.com/Shun1989/xingchao-agent)     |       0 | Public Apache-2.0 origin; authenticated account `Shun1989` has push and administrator permission.                                                                        |
| WorkBuddy         | N/A                                                                       |     N/A | Exact-name search found guides, integrations, clones, and Tencent's unlicensed `workbuddy-bench`; the latter is an evaluation framework, not a public product main repo. |
| Hermes Agent      | [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) | 241,212 | Official Nous Research repository; MIT; pushed on 2026-09-04. This is the highest confirmed comparison value.                                                            |
| Deepseek Hareness | N/A                                                                       |     N/A | Exact-phrase search found only one unverified personal zero-Star repository. The supplied product identity remains unconfirmed and is not replaced with `Harness`.       |
| Alice Agent       | N/A                                                                       |     N/A | Search found several unrelated one-to-three-Star repositories, with no first-party evidence identifying the named product's official public main repository.             |

The effective stop threshold is therefore **241,212 Stars**. Origin remains at **0 Stars**, so the threshold has not
been reached and the weekly iteration continues. `N/A` remains an unresolved identity, never a zero-Star value.

### Publication prerequisite refresh on 2026-09-04

- `gh auth status` succeeds for `Shun1989`; token scopes include `repo` and `workflow`.
- `origin` is `https://github.com/Shun1989/xingchao-agent.git`; GitHub reports a public Apache-2.0 repository with
  `push: true` and `admin: true`.
- `upstream` fetches from `https://github.com/oomol-lab/wanta.git`, while its push URL remains `DISABLED`.
- The checked-out publication branch is `codex/xingchao-platform`. An ordinary push remains contingent on the final
  staged-diff audit and a fresh fetch/ahead-behind check; no Release or upstream write is authorized.

## Mission persistence research snapshot on 2026-09-05

The following values were read from GitHub's official repository APIs on 2026-09-05. These are dated observations,
not live 2026-09-06 counts. Official READMEs, license metadata and the linked implementation files informed the local
Mission lifecycle design; no source code was copied and no runtime dependency was added.

| Repository                                                   |   Stars | License    | Activity evidence                                                                                                                  | Adopted idea                                                                              | Not adopted                                                                          |
| ------------------------------------------------------------ | ------: | ---------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| [Goose](https://github.com/aaif-goose/goose)                 |  53,915 | Apache-2.0 | [Default-branch commit, September 4](https://github.com/aaif-goose/goose/commit/6d8152a99adbd149783d9d0cc2b43ce2755cca95)          | Versioned, host-owned session storage behind a manager boundary                           | Rust runtime, provider catalog or a storage-engine rewrite                           |
| [LangGraph](https://github.com/langchain-ai/langgraph)       |  41,065 | MIT        | [Default-branch commit, September 3](https://github.com/langchain-ai/langgraph/commit/81bf17b23123e4ef8b9d5f49fa09a0122fc2edd1)    | Separate conversation identity from execution attempt; explicitly order persisted changes | Python runtime, checkpoint replay or claims of automatic durable resume              |
| [Hermes Agent](https://github.com/NousResearch/hermes-agent) | 241,473 | MIT        | [Default-branch commit, September 4](https://github.com/NousResearch/hermes-agent/commit/f159e581c7afd22a5c94652c569e3859f1b994d2) | Idempotent terminal outcomes and explicit end reasons                                     | Transcript-based completion inference or defaulting unknown audit state to completed |

Primary implementation references:

- [Goose SessionManager](https://github.com/aaif-goose/goose/blob/6d8152a99adbd149783d9d0cc2b43ce2755cca95/crates/goose/src/session/session_manager.rs).
- [LangGraph checkpoint base](https://github.com/langchain-ai/langgraph/blob/81bf17b23123e4ef8b9d5f49fa09a0122fc2edd1/libs/checkpoint/langgraph/checkpoint/base/__init__.py).
- [Hermes session state](https://github.com/NousResearch/hermes-agent/blob/f159e581c7afd22a5c94652c569e3859f1b994d2/hermes_state_sessions.py).

### Benchmark and publication checkpoint

On 2026-09-05 origin `Shun1989/xingchao-agent` had **0 Stars** and confirmed `Shun1989` push/admin permission.
The effective benchmark was **241,473 Stars**, from the confirmed official Hermes repository. WorkBuddy remained
N/A (guides/clones and Tencent's evaluation repository are not the product main repository); the exact
`Deepseek Hareness` identity remained N/A; Alice Agent remained N/A because similarly named repositories did not
establish the intended product identity. N/A is not zero. The stop threshold was not met.

Sandboxed keyring access initially reported authentication failure; the explicit read-only host verification succeeded.
The only permitted push target remains project `origin`; Wanta upstream's push URL remains disabled. The local
2026-09-06 continuation stopped at the user's usage checkpoint without commit/push. Fresh permission, sync and Star
checks are required before the next Git delivery; this dated snapshot is not a current publication authorization check.

## Mission recovery delivery note on 2026-09-10

The local recovery interface now implements the session-bound, new-attempt retry model selected from the dated
research above. This delivery added no external runtime dependency and copied no watched-project source. It does not
change the benchmark snapshot or publication authorization: repository identity, permissions, branch synchronization
and current Stars still require a live refresh before any push or release decision.

## Git delivery prerequisite refresh on 2026-09-12

GitHub's authenticated API confirmed account `Shun1989`, origin `Shun1989/xingchao-agent`, push/admin permission
and 0 Stars. A fresh `git fetch origin` succeeded and the local branch had no divergence from
`origin/codex/xingchao-platform` before the delivery commit. Upstream's push URL remains `DISABLED`.
Comparison-project Star counts were not refreshed; older benchmark values above remain dated snapshots.
This check supports an ordinary project-origin code push only, not a Release or installer publication.

## 2026-10-09 weekly desktop-agent scan

Official repository metadata and README pages were checked on 2026-10-09 (Asia/Shanghai). No watched-project
source was copied and no dependency was added. The local `gh` credential was invalid during this scan, so this
research evidence does not authorize a write to origin.

| Repository                                                    |  Stars | License    | Activity evidence                                                                | Adopted idea                                                                  | Not adopted                                                  |
| ------------------------------------------------------------- | -----: | ---------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------ |
| [OpenHands/OpenHands](https://github.com/OpenHands/OpenHands) | 90,300 | MIT        | GitHub metadata reports push on 2026-10-08                                       | Keep execution records and delegation outcomes auditable at the host boundary | Agent Server/cloud topology and provider-specific automation |
| [aaif-goose/goose](https://github.com/aaif-goose/goose)       | 54,500 | Apache-2.0 | Official README describes a native desktop app, CLI, API, ACP and MCP extensions | Retain explicit extension governance and user-visible approval boundaries     | Rust runtime, provider catalog and extension implementations |
| [agno-agi/agno](https://github.com/agno-agi/agno)             | 42,613 | Apache-2.0 | GitHub metadata reports push on 2026-10-08                                       | Keep the control-plane idea as a future reference for observable team state   | Python AgentOS/runtime and a second orchestration stack      |

### Star benchmark refresh on 2026-10-09

| Compared object   | Confirmed official public main repository                                 |   Stars | License    | Status                                                                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------- | ------: | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| origin            | [Shun1989/xingchao-agent](https://github.com/Shun1989/xingchao-agent)     |     N/A | Apache-2.0 | Current value could not be verified because the authenticated GitHub CLI token is invalid and the repository API was unavailable in this environment.                           |
| WorkBuddy         | N/A                                                                       |     N/A | N/A        | Search still finds Tencent's product and unrelated guides, bridges and benchmarks, not an official public product-main repository.                                              |
| Hermes Agent      | [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) | 252,031 | MIT        | GitHub metadata reports a 2026-10-08 update; this is the highest confirmed value.                                                                                               |
| Deepseek Hareness | N/A                                                                       |     N/A | N/A        | Exact-name search did not establish an official public main repository; it is not replaced with similarly named projects.                                                       |
| Alice Agent       | N/A                                                                       |     N/A | N/A        | A newly visible `Stuko0/alice-agent` claims an Alice Agent but its relationship to the requested comparator cannot be established from first-party evidence, so it is excluded. |

The effective stop threshold is **252,031 Stars**. Origin's current Star count is **unverified**, not zero;
therefore the stop decision cannot be completed this week. Reauthenticate `gh`, then rerun the origin permission,
Star and divergence checks before any push or Release action.

## 2026-10-23 调研更新

通过 GitHub API 直接查询，确认了以下三个近期活跃、许可清晰、与 desktop AI agent 直接相关的仓库：

1. **OpenHands/OpenHands** (MIT，91,601 Stars)
   - **关键设计**：CLI + Web UI 混合架构；结构化提示模板；MCP 工具注册；代码生成与文件操作；任务依赖图；文档自动生成。
   - **可借鉴点**：任务依赖与调度逻辑、结构化输出解析、工具链集成模式、开发者体验优化。
   - **不可照搬**：不是原生桌面应用（主要 Web UI），侧重代码开发而非通用多领域交付。
   - **采纳决定**：参考其任务调度与工具注册设计，但保持星潮航局的桌面原生与航海世界观特色。

2. **aaif-goose/goose** (Apache-2.0，55,549 Stars)
   - **关键设计**：Rust 核心 + 前端；ACP 协议；MCP 支持；外部工具桥接；插件系统；安装/执行/编辑/测试闭环。
   - **可借鉴点**：多语言运行时隔离、事件驱动架构、工具桥接模式、插件扩展机制。
   - **不可照搬**：核心是代码建议与编辑 Agent，不提供多角色团队、主题切换或航海叙事。
   - **采纳决定**：借鉴其外部工具桥接与事件驱动架构，但保留星潮的团队主题与多领域执行边界。

3. **limboo-ai/limboo** (MIT，92 Stars)
   - **关键设计**：Electron 桌面应用；多 Agent 编排；项目上下文共享；GitLab/CI 集成；SQLite 数据层。
   - **可借鉴点**：桌面应用打包、项目上下文管理、Git 集成、CI/CD 流水线编排。
   - **不可照搬**：项目较小（92 Star），侧重于编码 Agent 而非通用多领域交付。
   - **采纳决定**：参考其项目上下文与 Git 集成模式，但保持星潮的十团六十人角色系统与航海世界观。

**已确认的官方公开主仓库停止阈值**：

- **NousResearch/hermes-agent**：MIT，256,281 Stars（2026-10-23）。当前唯一可确认的官方公开对标仓库。
- **WorkBuddy**：搜索结果显示多个第三方集成、指南、克隆仓库，无明确官方公开主仓库 → N/A。
- **Deepseek Hareness**：搜索仅得 `xytoki/dsh-cursor-agent` 等非官方仓库，无确认的官方公开主仓库 → N/A。
- **Alice Agent**：存在多个同名仓库（TraderAlice/OpenAlice、itshen/Alice_methodology 等），无法确认哪个为官方公开主仓库 → N/A。

**Star 口径**：星潮航局当前 Star 0（2026-10-23）。有效停止阈值为 256,281 Stars（Hermes Agent）。未达到阈值，自动化继续。

## 项目自身 Star 跟踪

| 日期           | 来源                                 | 当前 Stars | 备注                    |
| -------------- | ------------------------------------ | ---------- | ----------------------- |
| 2026-08-14     | `gh repo view` (Shun1989 token 有效) | 0          | 初始快照                |
| 2026-08-21     | `gh repo view` (token 失效)          | 未核验     | 沿用旧值 0 仅作过期参考 |
| 2026-08-22     | GitHub API 直读                      | 0          | 已验证                  |
| 2026-08-28     | GitHub API 直读                      | 0          | 已验证                  |
| 2026-10-09     | GitHub API 不可达                    | 未核验     | 不得沿用旧值            |
| 2026-10-16     | GitHub API 不可达                    | 未核验     | 不得沿用旧值            |
| **2026-10-23** | **GitHub API 直读**                  | **0**      | **已验证**              |

**阻塞**：本地 `gh` 默认令牌失效，CLI 网络访问被拦截；但 GitHub API 读取仍可用。不能推送或创建 Release，但可维持只读调研。

## 2026-10-30 weekly desktop-agent scan

本周先尝试按 Agent Reach 的 GitHub 路由执行，但本机未安装 `agent-reach`；`gh search` 同时因 DNS
无法连接 GitHub。随后以 GitHub 官方仓库页和 REST 元数据作只读交叉核验。没有复制任何代码、没有
新增依赖，也不把这次研究作为 origin 写权限证据。

| Repository                                                    |                    Stars (2026-10-30) | License    | Recent activity / examined official material                                                                                 | Adopted idea                                                                                                             | Not adopted                                                                    |
| ------------------------------------------------------------- | ------------------------------------: | ---------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| [OpenHands/OpenHands](https://github.com/OpenHands/OpenHands) |                                92,213 | MIT        | REST metadata: pushed 2026-10-30; official repository                                                                        | Keep host-side audit records and explicit tool-registration boundary                                                     | Its cloud/server topology and provider automation                              |
| [aaif-goose/goose](https://github.com/aaif-goose/goose)       |                  54.5k (page-rounded) | Apache-2.0 | Official README/release: native desktop, MCP/ACP; `v1.56.0` released 2026-10-23                                              | Preserve explicit extension ownership, concurrent-subagent limits and view-only session inspection as future design cues | Rust runtime, provider catalog and extension code                              |
| [limboo-ai/limboo](https://github.com/limboo-ai/limboo)       | N/A (current exact value unavailable) | MIT        | Official README: Electron/React/TypeScript local-first workspace, session-scoped worktrees and a typed main-process boundary | Keep the main-process ownership and session/worktree boundary as a design reference                                      | Its code, storage schema, installer/signing implementation and vendor adapters |

### Star benchmark refresh on 2026-10-30

| Compared object   | Confirmed official public main repository                                 |   Stars | License | Status                                                                                                                                                                                       |
| ----------------- | ------------------------------------------------------------------------- | ------: | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| origin            | `Shun1989/xingchao-agent`                                                 |     N/A | N/A     | `gh auth status` reports the default `Shun1989` token invalid; the unauthenticated repository endpoint was unavailable through this run's read channel. Do not treat the prior 0 as current. |
| WorkBuddy         | N/A                                                                       |     N/A | N/A     | Search found Tencent's product site and unrelated open-source `work-buddy`; neither establishes a confirmed official public product-main repository for this comparator.                     |
| Hermes Agent      | [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) | 258,474 | MIT     | GitHub REST metadata: pushed 2026-10-29. This is the highest confirmed comparator value.                                                                                                     |
| Deepseek Hareness | N/A                                                                       |     N/A | N/A     | Exact-name search did not establish an official public main repository.                                                                                                                      |
| Alice Agent       | N/A                                                                       |     N/A | N/A     | `Stuko0/alice-agent` is a visible MIT project, but its relationship to the requested comparator remains unconfirmed, so it is excluded.                                                      |

The effective stop threshold is **258,474 Stars**. Because origin's current value and authenticated write permission
were not verified, the stop decision and all push/Release actions remain blocked this week.

## 2026-11-13 weekly primary-source scan

Agent Reach's documented GitHub CLI route was attempted first. Sandboxed `gh` reported invalid credentials and could not connect. Outside that sandbox, Windows keyring authentication succeeded as Shun1989; REST and repository view worked. Public GitHub connector searches independently confirmed repository identities and recent pushes. The metadata below comes from authenticated `gh api repos/{owner}/{repo}` on 2026-11-13, not rounded README badges. No upstream implementation was copied and no dependency was added.

| Repository                                                    | Stars (2026-11-13) | License verified in root LICENSE | Recent push UTC     | Primary material / adoption decision                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------- | -----------------: | -------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [OpenHands/OpenHands](https://github.com/OpenHands/OpenHands) |             93,356 | MIT                              | 2026-11-13 01:29:17 | [README](https://github.com/OpenHands/OpenHands/blob/main/README.md), [self-hosting](https://github.com/OpenHands/OpenHands/blob/main/docs/SELF_HOSTING.md): adopt the review principle that an orchestration UI and transport authentication do not restrict the agent's host filesystem authority. Do not transplant its VM/public ingress, browser key storage or cloud deployment. |
| [aaif-goose/goose](https://github.com/aaif-goose/goose)       |             56,507 | Apache-2.0                       | 2026-11-13 02:45:01 | [README](https://github.com/aaif-goose/goose/blob/main/README.md), [custom distributions](https://github.com/aaif-goose/goose/blob/main/CUSTOM_DISTROS.md): retain configuration/recipes, extensions and core runtime as distinct layers. Defer implementation; do not import provider credentials, Rust core, telemetry or branding.                                                  |
| [limboo-ai/limboo](https://github.com/limboo-ai/limboo)       |                 92 | MIT                              | 2026-11-12 01:51:46 | [README](https://github.com/limboo-ai/limboo/blob/main/README.md), [architecture](https://github.com/limboo-ai/limboo/blob/main/docs/architecture/overview.md): adopt the host-owned state/permission boundary as a design criterion for the next planning slice. Do not port its manager hierarchy, database, installers or adapter code.                                             |

Read document blob identities: OpenHands README `32c308ddc1d5a9e82c72ccbae497395ac403e11c`, self-hosting `6adefbc04ea9795b1f18b60c8022dfb6ad76b2d5`; Goose README `44c960f0193de1ccd3a13721cfe2daf5e7707ac5`, custom distributions `9e555c0a05e4ef4a34ed9b3946fec89d7d3ce5ef`; Limboo README `f15162b1a3c0e0685c3daeec01616dfb9f816604`, architecture `93520273d9b64c3fa5dbdb8255dc8d76b234c851`. These identify reviewed documentation, not an independent audit of those implementations. Key implementation code and release assets were not audited this round.

### Refreshed Star stop condition

| Object            | Official public main repository                                           | Stars (2026-11-13) | Decision                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------- | -----------------: | ------------------------------------------------------------------------------------------------------------------------ |
| Xingchao origin   | [Shun1989/xingchao-agent](https://github.com/Shun1989/xingchao-agent)     |                  0 | Verified `viewerPermission=ADMIN`; keyring authentication valid                                                          |
| Hermes Agent      | [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) |            262,993 | Confirmed official public repository; REST license MIT                                                                   |
| WorkBuddy         | N/A                                                                       |                N/A | Fresh name search returned third-party gateways and unrelated projects, not a confirmed official product-main repository |
| Deepseek Hareness | N/A                                                                       |                N/A | Fresh exact-name search returned user projects mentioning the name; official public main repository not established      |
| Alice Agent       | N/A                                                                       |                N/A | Fresh name search returned multiple unrelated agents; no verified link to the requested comparator                       |

Effective threshold: **262,993**, the highest confirmed comparator. Origin **0 < 262,993**; continue weekly work. N/A entries are excluded, not treated as zero. Ordinary Git fetch and ls-remote both failed to connect to github.com:443 even with normal host permissions and per-command schannel. API access and ADMIN permission do not establish a fresh Git history check; pushing, tagging and Release publication remain blocked by Git transport, not by invalid real keyring credentials.

## 2026-11-20 weekly primary-source scan

GitHub API metadata and root licenses checked on 2026-11-20. The following decisions guide the planning boundary. Runtime implementation and release assets were outside this review.

| Repository                                          |  Stars | License    | Last push UTC | Reviewed design and adoption decision                                                                                                                                                   |
| --------------------------------------------------- | -----: | ---------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [OpenHands](https://github.com/OpenHands/OpenHands) | 93,860 | MIT        | 2026-11-20    | README and self-hosting guide. Treat interface, agent backend and execution authority as separate review points. VM and hosted deployment are outside the slice.                        |
| [Goose](https://github.com/aaif-goose/goose)        | 56,795 | Apache-2.0 | 2026-11-20    | README and custom distributions guide. Keep the planning interface separate from backend tool registration and permission requests. ACP migration and extension bundling are deferred.  |
| [Limboo](https://github.com/limboo-ai/limboo)       |     92 | MIT        | 2026-11-12    | README and architecture overview. Revalidate the execution context against the session's recorded state before acting. Storage schema and worktree orchestration are outside the slice. |

Origin showed 0 Stars and ADMIN permission. [Hermes Agent](https://github.com/NousResearch/hermes-agent) showed 264,779 Stars and sets the current stop threshold. WorkBuddy, Deepseek Hareness and Alice Agent were searched individually and are N/A because results did not establish an official public main repository for the requested comparator. The automation continues. Git fetch to origin timed out on port 443.

## 2026-11-27 weekly desktop-agent scan

Agent Reach's GitHub CLI route was attempted first, but `agent-reach` is not installed and `gh` cannot reach `api.github.com` here. Official GitHub repository pages were then read through a separate read-only web channel. No source code was copied and no dependency was added.

| Repository                                                  |    Stars (2026-11-27) | License    | Activity / primary material                                                                                                 | Adopted design idea                                                                | Not adopted                                                     |
| ----------------------------------------------------------- | --------------------: | ---------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| [anomalyco/opencode](https://github.com/anomalyco/opencode) | 227.9k (page-rounded) | MIT        | Official README/repository page; desktop beta, Build and Plan agents, and a general subagent                                | Make Plan-mode host enforcement agree with the visible Plan-mode promise           | Source, desktop packaging, and broader agent behavior           |
| [andyyaro/orkestra](https://github.com/andyyaro/orkestra)   |                    13 | Apache-2.0 | Official README/repository page: 126 commits, deterministic kernel, isolated worktrees, verification and independent review | A policy kernel decides after agent proposals; verified checks outrank self-report | Python runtime, scheduler, SQLite ledger, and adapters          |
| [Chethan616/Dex](https://github.com/Chethan616/Dex)         |                     9 | Apache-2.0 | Official README/repository page: Electron/React/TypeScript main-process broker, approvals and connectors                    | Keep approval and credential boundaries in the desktop host                        | Windows-control implementation, phone bridge and browser broker |

The November prototype used a project command classifier. Its read-only classification was insufficient for shell scripts with side effects. Beta.5 denies shell use throughout managed Plan, including commands labelled as reads. External agents retain their native policies.

### Star benchmark refresh on 2026-11-27

| Object            | Official public main repository                                           |                 Stars | Status                                                                                                                                |
| ----------------- | ------------------------------------------------------------------------- | --------------------: | ------------------------------------------------------------------------------------------------------------------------------------- |
| Xingchao origin   | `Shun1989/xingchao-agent`                                                 |                   N/A | Current count, write permission and Git transport are unverified: `gh auth status` reports invalid credentials and API access failed. |
| Hermes Agent      | [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) | 266.4k (page-rounded) | Official page, MIT, read on 2026-11-27; highest verifiable comparator.                                                                |
| WorkBuddy         | N/A                                                                       |                   N/A | No official public product-main repository reconfirmed.                                                                               |
| Deepseek Hareness | N/A                                                                       |                   N/A | Exact supplied identity remains unverified.                                                                                           |
| Alice Agent       | N/A                                                                       |                   N/A | No official public product-main repository reconfirmed.                                                                               |

The provisional stop threshold is **266.4k Stars (page-rounded)**. Because Xingchao's current Star count is unverified, the stop decision cannot be completed and no push, tag, or Release is authorized. N/A is excluded, never treated as zero.

## 2026-12-04 weekly evidence

GitHub API snapshot on December 4. OpenHands (MIT, 94,836 Stars, pushed December 4) separates agent orchestration from tool execution. Apply that separation to Plan policy at the tool boundary. Its execution environment stays upstream. Goose (Apache-2.0, 57,282 Stars, pushed December 3) exposes tools through extensions. Keep a per-tool capability inventory for acceptance, with live connector verification still pending. LangGraph (MIT, 45,796 Stars, pushed December 4) describes routing and orchestrator-worker workflows. Retain the existing Mission ledger and use explicit input revisions on a future handoff. This week adopts the tool-boundary decision and imports no upstream code.

- [OpenHands repository](https://github.com/OpenHands/OpenHands)
- [Goose repository](https://github.com/aaif-goose/goose)
- [LangGraph repository](https://github.com/langchain-ai/langgraph) and [official workflow patterns](https://docs.langchain.com/oss/python/langgraph/workflows-agents)

Star gate on December 4. Xingchao 0, Hermes Agent 268,116, official DeepSeek Harness 290,659. DeepSeek links the repository from its product page, resolving the saved “Hareness” spelling. Tencent WorkBuddy and Miyang Alice remain N/A for official product source. WorkBuddy Bench and Alice Methodology cover benchmarking and methods respectively.

- [DeepSeek Harness official entry](https://www.deepseek.com/harness/en/)
- [Hermes Agent](https://github.com/NousResearch/hermes-agent)
- [WorkBuddy Bench](https://github.com/Tencent/workbuddy-bench) and [Alice Methodology](https://github.com/itshen/Alice_methodology)

The [Mr. Day One Chinese site](https://mrday.one/zh-CN) was inaccessible from the available web reader. Task planning, expert aggregation, reviewable changes and execution followed by diagnosis and retest remain pending primary-source review. No feature adoption is attributed to the site.

[AIAG APQP third edition](https://www.aiag.org/training-and-resources/manuals/details/APQP-3) is the industry reference. [Yanfeng Global Automotive Interiors Rev 09, §3.3.1](https://www.yanfeng.com/sites/default/files/2022-01/supplier_standars_manual.pdf#page=19) applies to its supplier program management and references program-specific requirements. [Adient Global Supplier Standards Manual – Quality Rev 7.0, §4.3](https://www.adient.com/wp-content/uploads/2022/02/Global-Supplier-Standards-Manual-Quality.pdf#page=4) is an Adient supplier reference. Public sources reviewed do not establish the applicable Yanfeng Johnson Controls seating project PLUS version, gates, signatories or required DVP&R template. No new applicable revision was verified.

Original DVP&R handoff example for the future seat adjuster case. At design verification planning, the test engineer takes fictional requirement SEAT-ACT-01 rev A and sample configuration A, records an operating condition and a measurable travel criterion in mm, and asks system engineering to review traceability. The record needs a planned method, criterion, responsibility, configuration and evidence link. Missing requirement revision returns the plan for clarification. A complete plan with no test report stays pending verification. This is a document example only. Project-specific criteria, sign-off and actual test evidence are still required for acceptance.

## 2026-12-11 weekly primary-source scan

Agent Reach's documented GitHub route was attempted first, but the executable is not installed in this host. The fallback read-only web channel reached the official repository pages; no source code or dependency was copied. Star values below are page snapshots captured on 2026-12-11 and are not API-precision claims.

| Repository                                                          | Stars (2026-12-11) | License    | Primary material / adoption decision                                                                                                                         |
| ------------------------------------------------------------------- | -----------------: | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [OpenHands/OpenHands](https://github.com/OpenHands/OpenHands)       |              95.3k | MIT        | Official README/repository page. Keep orchestration, host authority and transport review as separate checks; do not copy its hosted deployment or runtime.   |
| [aaif-goose/goose](https://github.com/aaif-goose/goose)             |              57.5k | Apache-2.0 | Official README/repository page. Preserve extension/tool ownership as a design cue; do not import its Rust runtime, providers or telemetry.                  |
| [langchain-ai/langgraph](https://github.com/langchain-ai/langgraph) |              46.1k | MIT        | Official repository and workflow documentation. Retain explicit routing/orchestrator-worker handoff concepts for a future Mission node slice; no code reuse. |

Mr. Day One's Chinese entry page remained inaccessible through the available reader, so no capability is attributed to it this week. AIAG's APQP 3rd-edition page states that the revision adds sourcing, change management, program metrics, risk mitigation and gated management, while removing Control Plan content into a standalone document. Adient GSSM Rev 7.0 §4.3 states that all parts require APQP tracking unless waived in writing, names the supplier Advanced Quality Engineer/Operations Program Buyer as launch contacts, and says PLUS/CSR specifics must be agreed in the statement of work. These sources support a generic input/check-plan field for requirement version, gate, owner and evidence; they do not establish an Yanfeng Johnson Controls project-specific PLUS template or approval role.

### Star benchmark refresh

| Object            | Confirmed official public main repository                                 | Stars | Status                                                                                                      |
| ----------------- | ------------------------------------------------------------------------- | ----: | ----------------------------------------------------------------------------------------------------------- |
| Xingchao origin   | [Shun1989/xingchao-agent](https://github.com/Shun1989/xingchao-agent)     |     0 | Public page snapshot; current authenticated API/remote transport remains blocked in this run.               |
| Hermes Agent      | [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) |  270k | Official organization page snapshot; MIT.                                                                   |
| WorkBuddy         | N/A                                                                       |   N/A | No confirmed official public product-main repository.                                                       |
| Deepseek Hareness | N/A                                                                       |   N/A | Exact supplied name remains unverified; the official DeepSeek Harness link is a different spelling/product. |
| Alice Agent       | N/A                                                                       |   N/A | No confirmed official public product-main repository.                                                       |

The effective stop threshold is **270k Stars (page-rounded)**. Xingchao remains below it; continue weekly work. The current origin count and write transport must be refreshed before any push or Release decision.

## 2026-12-28 maintenance review

GitHub API snapshots on December 28 supersede the December 11 rounded comparison. [Xingchao](https://github.com/Shun1989/xingchao-agent) had 0 Stars. [Hermes Agent](https://github.com/NousResearch/hermes-agent) had 276,690. The [DeepSeek product page](https://www.deepseek.com/en/harness/) links to [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), resolving the recorded spelling “Hareness”. Its 301,166 Stars set the stop threshold. [Tencent WorkBuddy Bench](https://github.com/Tencent/workbuddy-bench) covers evaluation, and [Alice Methodology](https://github.com/itshen/Alice_methodology) describes engineering practice. Neither establishes a public product source repository. Both remain N/A and are excluded.

| Repository and primary evidence                                                                                                                                                                                                                       |  Stars | License and last push (UTC) | Decision for the seat actuator review                                                                                                                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -----: | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [OpenHands](https://github.com/OpenHands/OpenHands) and [component boundaries](https://github.com/OpenHands/OpenHands/blob/main/AGENTS.md)                                                                                                            | 96,521 | MIT core, Dec 28            | Separate dispatch from execution authority. Check tool exposure in the runtime and permission replies in the host. Leave their server and deployment model upstream.                                |
| [Goose](https://github.com/aaif-goose/goose) and [permission inspector](https://github.com/aaif-goose/goose/blob/main/crates/goose/src/permission/permission_inspector.rs)                                                                            | 58,284 | Apache-2.0, Dec 25          | Distinguish denial from requests for approval. A lost rejection must never offer a user grant. Keep the existing host policy instead of importing a Rust extension framework or its approval cache. |
| [LangGraph](https://github.com/langchain-ai/langgraph), [routing](https://docs.langchain.com/oss/python/langgraph/workflows-agents#routing) and [Send/Command](https://github.com/langchain-ai/langgraph/blob/main/libs/langgraph/langgraph/types.py) | 46,877 | MIT, Dec 27                 | Carry explicit work context to a downstream team. Defer dispatch until the receiving team can check the input revision and missing fields. No second graph runtime.                                 |

No third-party code or assets were imported. The [Mr. Day One Chinese entry](https://mrday.one/zh-CN) could not be retrieved by the web reader or direct HTTPS. No official changelog or capability delta was verified. Task planning, parallel investigation, reviewable changes and diagnosis followed by retest remain unverified as product features. The independent acceptance checks are a versioned plan, attributable expert evidence, a reviewable diff and an observed retest respectively.

### Seating evidence

- [AIAG APQP third edition](https://www.aiag.org/training-and-resources/manuals/details/APQP-3) discusses changes, risk, tracking and gates. Use the requirement revision and verification status as separate fields. These fields are project choices. The public overview supplies no seat-specific tolerances.
- [Johnson Controls Automotive Experience, July 2016, quality chapter](https://www.adient.com/wp-content/uploads/2021/11/NewGSSMSupplierQualityChapter4-v6CM-2-1.pdf#page=6) describes its historical supplier launch system. [Adient global supplier quality standard Rev 7.0 §4.3](https://www.adient.com/wp-content/uploads/2022/02/Global-Supplier-Standards-Manual-Quality.pdf#page=4) covers supplier APQP tracking, written exceptions and program-specific agreement. No newer applicable manual was verified.
- [Yanfeng seating design position 20262995](https://www.yanfeng.com/cn/engineer-design-147), Wuhu, China, posted in 2026, explicitly associates PLUS and customer requirements with seat development and identifies DVP and BOM work in the quotation phase. The posting supports separating planned validation from obtained results. It supplies no controlled Yanfeng Johnson Controls project version, mandatory gate list, template, signatories or release authority. Check the applicable statement of work and controlled customer procedure before assigning any of these.
