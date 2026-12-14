# Progress and continuation

## 2026-11-05 — planning checkpoint

Completed: inspected empty Mesh Foundry checkout, read relevant fish.exe and Scene Loom guidance/manifests, reviewed “Plan Scene Loom storyboard studio” chat, captured owner workflow and authored planning documents. Project-bootstrap applied proportionately. No application code or extra capabilities added.

Owner agreed: Codex-led authoring, Blender usage, project/category/asset hierarchy, 2D → 3D study → model progression, animation workspace, neutral/walk/fishing-idle first trial, comparison and model-point feedback, persistent decisions and copy prompts.

Proposed, awaiting plan approval: implementation stack, .blend/GLB pipeline, JSON/local binary storage, immutable revisions, staged implementation and verification gates. No dependency/API versions have been verified for Mesh Foundry.

Impeccable's context launcher failed with permission denied; written guidance and the Scene Loom discussion informed the planning brief. No rendered UI or automated visual detector was run. There is no final visual approval.

Next: owner reviews docs/implementation-plan.md. After explicit implementation authorization, begin the authoring feasibility phase; inspect Blender and tool availability before installing anything. Settle backup/version-control policy before accumulating valuable assets.

Current checkout: /Users/zaffran/vibed/mesh-foundry. Moved here at the owner’s request, including the existing .git directory and all planning documents. No remote configured at inspection. No commit, push, deployment, application implementation or edits to sibling repositories performed.

## 2026-11-05 — phase 1 authoring proof

Owner authorized local implementation. Installed Blender 5.2.3 LTS with Homebrew; Node 22.21.1 verified. Added reproducible Blender source generation, a source-reopen/material-edit script, a minimal Three.js diagnostic viewer and exported-data/Chrome checks. Generated binary fixtures are ignored and remain separate from source control. No studio persistence or personal project data exists yet.

Verification: source reopened with 14 bones; original and edited GLBs carry all three named two-second clips and embedded resources; the shirt material differs after source editing. Chrome/WebGL loaded 19 skinned meshes at approximately 1.9 metres height. Walk and fishing idle move actual skinned vertices, neutral remains still, and loop-boundary displacement is zero. Browser page errors: none. Production build passes; npm audit reports zero vulnerabilities. Build warns about the diagnostic Three.js bundle size (~657 kB uncompressed); no performance acceptance is claimed.

A browser check found a one-frame start offset, corrected by authoring clips from frame zero. Captures inspected at artifacts/proof-walk.png and artifacts/proof-fishing.png. First independent read-only review identified missing export/runtime assertions; these were added and pass. Final independent source review found no remaining material phase-1 issue. Its minor endpoint-verification caveat was addressed by sampling non-looping clamped clips, so the endpoint assertion checks the final key rather than a wrapped start.

Limits: rough segmented, rigidly weighted geometry does not prove production-quality joint deformation. Fishing idle lacks rod/contact constraints. No character or motion is visually accepted. Studio design, categories, revision storage, annotations, comparison, variations, Scene Loom handoff and fish.exe import remain unimplemented.

Current owner review: phase 1 viewer at http://127.0.0.1:4322. The plan's gate is “Owner judges whether the loop is useful before expanding it.” Next implementation after that assessment is durable foundation/agent ingestion, then studio review; do not mistake this diagnostic page for the final interface. No commits, pushes, deployments or sibling-repository edits.

## 2026-11-05 — first integrated studio increment

Owner accepted the proof as a useful workflow and explicitly authorized continuation. That acceptance concerns the workflow, not the fixture's design. Implemented phase 2 durable foundation and the first phase 3 review workspace.

Implemented: strict schemas; atomic project publication; immutable owned file blobs; conflict detection and last-100-request replay receipts; source/GLB/image ingestion; local authenticated service and CLI; snapshots, corrupt/missing-primary recovery; portable small-project JSON bundles. UI: project/category/asset navigation, stage filtering, 2D image display, orbitable models, clip playback/scrubbing, shared camera/time comparison, neutral material, revision trail, pin/general feedback, current decisions/task, copy prompts and separate owner acceptance. Agent publishing cannot modify owner acceptance.

The implementation uses direct Three.js inside a lazy React viewer rather than React Three Fiber: the existing proven harness supplied the required orbit/picking/mixer functionality without another rendering abstraction. Removed unused Fiber/Drei packages. React/TypeScript/Vite, Motion, Fastify, Zod, sharp and local Fontsource Syne/DM Sans are pinned in the lockfile. Blender authors geometry/materials/rigs; the studio does not execute arbitrary Python.

Independent read-only review found and main agent fixed: bundle metadata MIME trust, failed-import residue, missing-primary recovery, cross-project late responses, draft attribution, missing-clip comparison labels, session restart credentials, exact source-file links, model texture disposal and live/late-save draft loss. Foundation regression suite includes those import/recovery/security cases. Expanded browser regression covers actual point pin persistence, linked comparison/playback, live publication preserving active revision/draft, late save preserving newer drafts, copied prompt data-root continuity, restart/retry, acceptance and narrow layout. Verification outcome is recorded after the final run below.

Scope still open: animation mode currently reviews reusable clips, not multi-asset compositions. No rendered reference-image presets/handoff, annotation snapshots/remapping, character variation production, accepted creative assets, fish.exe import, or mature large-asset packaging. .blend ingestion checks signature; external Blender reopen is still required to prove source validity. JSON bundles have a practical small-project size limit. Storage/backup/Git LFS policy must be settled before production assets accumulate.

Preview at http://127.0.0.1:4323 uses disposable /private/tmp/mesh-foundry-studio-review. Personal data is untouched. No commits, pushes, deployment or sibling-repository edits. Next: owner reviews the first studio workspace; continue with animation composition and render handoff, then the first actual creative asset loop and separately authorized game import. Do not represent this increment as completion of all five plan phases.

Final verification for this increment: production build/typecheck pass; all 8 foundation tests pass; expanded isolated Chrome workflow passes; dependency audit reports zero vulnerabilities. Desktop and 390px captures inspected. The Three.js chunk still triggers a size advisory (~591 kB raw); no target-device performance acceptance is claimed. Final independent review of the draft-preservation fixes found no remaining material issue within that scope. Formatting and document links checked before handoff.

## 2026-11-05 — studio motion correction

Owner found the first workspace too static. Replaced the token revision fade with a coherent UI motion layer: moving selection surfaces, unfolding clip library and inspector disclosures, animated comparison opening/closing, revision mask transitions and copy confirmation. Added the full preview transport (restart, frame stepping, speed, loop, timeline/readout, animated play/pause) using the existing Motion dependency. UI state and drafts stay mounted while disclosures close; inactive disclosure content is keyboard-inert. No source assets or acceptance state changed.

Independent review identified endpoint action pausing in Three.js; fixed by resetting the active action before absolute-time sampling. Browser regressions now compare actual canvas poses after endpoint→middle seeking, exercise stepping, non-loop completion/speed/restart, and verify panel toggles preserve drafts. Build/typecheck, expanded Chrome workflow, and rendered desktop/390px inspection pass. Final formatting check recorded at handoff. Existing storage checks remain applicable because no service/storage contract changed. Preview restarted to serve the current build. No commit or push.

## 2026-11-05 — cohesive control polish

Owner approved polish after a read-only comparison with Scene Loom. Replaced all four native selectors (project, comparison, clip, speed) with a shared themed, keyboard-accessible Radix-based component. Added raised animated menus, selected checks, contextual descriptions and consistent chevrons; quieted secondary actions and aligned control surfaces/hover/focus treatment while preserving primary Save feedback and explicit acceptance.

Independent read-only source review found an empty-sentinel collision with legal clip names and copy-icon styling leaking onto the project trigger; both fixed. Browser tests now operate real custom-menu options and check keyboard open/Escape focus restoration and narrow menu placement alongside the existing draft/pin/playback/restart/acceptance regressions. Typecheck/build and the custom-menu workflow pass; final format/narrow verification recorded at handoff. Actual menu and workspace captures inspected. No data contracts, accepted assets, sibling repositories, commits or publication changed.

## 2026-11-05 — Animation-to-Assets collapse correction

Fixed the stutter above the stage tabs: the clip library's bottom spacing now animates to zero with its height, instead of disappearing abruptly at unmount. Removed the toolbar's competing layout-position animation and the redundant clip-path wipe. Added a frame-sampled browser regression asserting the panel's removal does not cause a final spacing jump. No storage, source assets or acceptance changes.

## 2026-11-05 — example removal

Owner requested removing the example. Stopped the preview, verified authoring-proof was the only project and both revisions were unaccepted fixtures, then removed its project directory, backups and unreferenced imported blobs from the isolated preview library. Personal storage did not exist and was untouched. Retained reproducible test-fixture scripts. The client now falls back to an empty/remaining healthy project when a remembered project no longer exists, avoiding a stale project selection after removal.

## 2026-11-05 — review defect patches

Patched the three confirmed review findings. Shared blobs are now installed through a common write/fsync/atomic no-overwrite hard-link path for regular publication and bundle imports; verified existing blobs are reused. Interrupted staging writes leave existing project files intact and can be retried. All project-response setters reject lower versions for the same project, including polling, project-selection reads and post-save refreshes. Khronos glTF validation checks original GLB bytes before the Node geometry decoder strips materials/textures.

Added regression coverage for partial-write failure with existing shared files, clean import retry, invalid original texture/material references and atomic batch rejection, plus the delayed-old-response browser sequence that previously reverted a selected new revision and erased its draft. No accepted assets or user project data changed. Independent read-only assessment confirmed the fix paths and exact malformed-model rejection. No commit or push. The existing documented small-project bundle size limit is unchanged.

## 2026-11-05 — initial publication authorization

Owner authorized committing and pushing the reviewed studio source and documentation to https://github.com/zabuzaff/mesh-foundry. Verified the target is the owner's empty private repository. Runtime libraries, generated models, source binaries, screenshots, local project data and credentials remain excluded. Local Git uses the same repository-specific SSH identity configuration as Scene Loom; global SSH configuration is unchanged. This authorization does not include deployment or acceptance of any visual asset.

## 2026-11-05 — reference-render handoff planning

New request: prepare a bounded implementation-ready plan before implementing Foundry → Scene Loom reference renders. Both main checkouts were clean at inspection. Read both repository guides and agent interfaces and checked Scene Loom's supporting-image/patch/receipt contracts: supporting images max 30; scene.patch supports partial fields; image imports deduplicate exact bytes; content/layout revisions are separate; dry-run precedes publication; request receipts cover the latest 100 successful batches.

Recorded the proposal in the existing implementation plan: exact GLB revision → versioned neutral front/side/three-quarter renders → owner selection → existing Scene Loom CLI image imports and supporting-only scene.patch → durable provenance/retry reconciliation. Proposed material choices: render pinned GLB rather than potentially divergent .blend; rest-state scope; provenance in Foundry/PNG metadata with visible acceptance labels; do not mutate existing scene notes. Plan approval is pending. No application implementation or Scene Loom files/data changed.

First real intended target is fish-exe/startup-journey, but it remains explicitly unauthorized until the owner requests the real handoff. Plan/implementation testing must use separate absolute temporary data roots and synthetic scene IDs; no personal storyboard access is necessary. No fish.exe work, commits, pushes or deployment authorized for this request.

## 2026-11-05 — handoff plan approved; continue in new chat

Owner explicitly approved the bounded reference-render handoff plan and requested implementation continue in a new Mesh Foundry chat. Implement the approved section of docs/implementation-plan.md and preserve the three existing uncommitted planning-document changes. No further plan approval is needed within that scope. Inspect actual checkout and both agent interfaces first; use isolated libraries, the existing themed controls, meaningful end-to-end tests and one focused read-only reviewer. Real fish-exe/startup-journey handoff, fish.exe edits, commits, pushes and deployment remain unauthorized. This chat performs only approval recording and chat creation; implementation belongs to the new chat.

## 2026-11-05 — reference rendering and explicit Scene Loom transfer

Implemented the approved local scope in the existing checkout, preserving the three planning-document edits. Added backward-compatible renderSets/handoffs storage, immutable pinned source/output hashes, recorded neutral/rest preset, real fixed-purpose Blender generation, UTF-8 PNG provenance and visible acceptance footers, themed main-worktable three-view review/selection, explicit destination preview, and durable existing-CLI handoff journals. Source revisions and acceptance remain unchanged. New CLI schemas/commands and operator configuration are documented in docs/agent-interface.md.

Independent read-only review found and main agent fixed persisted executable-path trust, imported GLB lights contaminating the fixed preset, long storage locks during rendering, and asymmetric projected framing. Actual rendered inspection also caught hidden Blender bone-display meshes inflating the bounds; those helpers are excluded. Blender 5.2's removed legacy compositor API is handled by flattening the transparent intermediate in sharp to the recorded opaque grey. Animation channels are removed before import so first-clip evaluation cannot replace declared rest transforms. No arbitrary asset scripts execute.

Verification checkpoint: 14 storage/job/security tests and typecheck pass. Real Blender 5.2.3 output and unchanged Scene Loom CLI have passed isolated source-byte integrity, selected front/three-quarter-only attachment, preservation of scene fields/layout/connections, replay/history, lost import/apply responses, concurrent note/support/layout edits, restart after downstream commit before Foundry receipt, invalid target, unavailable CLI, rejected image, 30-image capacity, newer-revision pinning and portable bundle round-trip. Chrome desktop/narrow review passed and captures were inspected. Final cancellation/framing regression and baseline browser/format verification are recorded below after completion.

No personal Foundry/Scene Loom library was read or modified. Synthetic destination isolated-ref-test/reference-destination is deliberately different from fish-exe/startup-journey. Temporary libraries/services are cleaned by the integration harness; ignored artifacts retain diagnostic captures. No Scene Loom source/schema, fish.exe, commits, pushes or deployment. All creative assets/reference quality remain unaccepted; real transfer still requires an explicit owner request.

Final verification: typecheck/production build, format check, all 14 automated storage/job/security tests, baseline studio Chrome regressions and the expanded real Blender/Scene Loom CLI/Chrome integration pass. The final integration additionally cancels a real Blender process while an ordinary CLI project write succeeds, preserves the previous completed set, and verifies both CLI and browser cancellation of a prepared handoff leave Scene Loom content unchanged. Corrected centred framing and full identity footers are captured in ignored artifacts/reference-{front,right-side,three-quarter}.png, reference-manifest.json and reference-ui-{desktop,narrow}.png. Independent final read-only verdict confirms all four findings resolved and no material regression within that review scope; current render and desktop/narrow captures were inspected. Scene Loom checkout remains clean. Existing Three.js bundle-size warning persists; no performance or visual acceptance is implied. Remaining owner judgments: creative/reference quality and any future real destination transfer, which is still not performed.

## 2026-11-05 — rebuilt asset 404 correction

Owner's browser loaded current index.html but received 404 for both hashed JS/CSS assets. The static plugin was configured with wildcard:false, registering only files present at startup. Switched to per-request wildcard resolution so newly rebuilt filenames are served. Added an isolated regression that starts the app, introduces new hashed files/index afterward, checks both asset types and preserves API/agent authentication routing. The already-running server requires one restart to load this server-code change. No project library access or changes.

## 2026-11-05 — restore/job and handoff-preview review patches

Patched the three follow-up findings. Reference work now registers a per-project activity guard through the storage queue; restore rejects while that project's job is active without blocking normal writes or other projects. Missing/changed render and handoff journals fail explicitly instead of assigning array index -1. Restore and portable import immediately mark detached running renders interrupted, preserving completed sets/provenance. Handoff UI filters to the selected set and identifies its exact source revision/set and acceptance snapshot.

Added gated regressions for restore during rendering/import, ordinary writes/other-project restore while a handoff is active, guard release after success/failure, missing-journal rejection before downstream apply, and restore/import of running snapshots without a service restart. All 19 tests and typecheck pass. Focused independent read-only review confirms these fixes with no material regression within its scope. Real isolated Blender/CLI/browser source-switch regression and final verification are recorded below after completion. No personal libraries, commits, pushes or deployment; the owner's studio is not started or managed by these checks.

Final patch verification: all 19 tests, typecheck, production build, format/diff checks, baseline studio Chrome regression and real isolated Blender/Scene Loom CLI/browser integration pass. Browser regression switches from the prepared handoff's source set to another set, asserts no old handoffs/Send controls remain, then switches back and verifies the pinned identity. Current desktop/narrow diagnostic captures are updated; desktop source labels were visually inspected. Temporary integration libraries/services cleaned up normally. Existing Three.js bundle-size warning remains. Owner's studio process and personal libraries were not accessed or restarted.

## 2026-11-06 — Scene Loom UI system alignment

Owner requested full Scene Loom UI direction while retaining Mesh Foundry's product context. Read Scene Loom's current source/design and inspected its disposable After Hours captures. Applied its exact core tokens and locally hosted Syne Variable/DM Sans Variable fonts (with licenses), expressive 800-weight wordmark, neutral secondary typography, studio header, quiet controls, raised menus, 10px review surfaces, feedback/acceptance inspector, transport, reference panels, error/toast treatment and artwork-led empty state. Asset/revision, playback, annotations, acceptance and reference-transfer behavior remain intact. No service/storage contracts or personal libraries changed; Scene Loom source was read-only. Existing repository guidance remains sufficient; no capabilities/dependencies added.

Verification: production build/typecheck, all 19 repository tests, baseline and expanded isolated Chrome checks (including exact tokens, font availability, empty states, keyboard menus and 390px overflow), and real isolated Blender/Scene Loom CLI/Chrome reference integration pass. Actual desktop/narrow comparison, menus and reference panels were inspected. Read-only independent review found selected-text contrast; corrected to Scene Loom's exact accent/on-accent pairing. Final verification/capture and reviewer verdict recorded below. Impeccable context/detector could not run: launcher lacks execute permission and its engine is not installed; written guidance and rendered review used without claiming automated certification. Existing Three.js chunk-size warning remains. DESIGN.md refresh choice requested under the skill's existing-file workflow; awaiting owner response. No commit, push, deployment or asset acceptance.

Final correction verification: rebuilt production assets, reran expanded Chrome checks successfully, and passed formatting/diff checks. Desktop/narrow empty states, loaded variable fonts, project menu and reference panels were inspected. No functional blockers found. Design-document choice remains pending; current implementation tokens in client/tokens.css are the exact Scene Loom reference palette.

Reviewer verdict pass scored the contrast correction resolved. A desktop empty-state capture had a transient duplicate-header artifact immediately after viewport resizing; added a bounded settle before that capture, reran Chrome checks successfully, and visually verified the clean recapture. Other reviewed desktop/narrow/menu/reference captures were coherent. Documentation choice is the only pending workflow item.

## 2026-11-06 — design-system documentation refreshed

Owner selected “Refresh it to match Scene Loom” for the existing design brief. Refreshed DESIGN.md to document the implemented After Hours system, replacing superseded palette/font proposals while retaining asset-review, annotation, playback, reference and acceptance constraints. Added token frontmatter and .impeccable/design.json with observed motion/elevation/breakpoints and component previews. Palette values were checked against client/tokens.css; documentation reflects current CSS and the completed rendered verification. Earlier pending-choice notes above are now resolved. No application behavior changed, and no new creative acceptance, commit, push or deployment is implied.

## 2026-11-06 — revision selection visibility correction

Patched the confirmed review finding: resting revision-trail buttons now use the card surface while the active selection retains surface-hover. Hover behavior remains consistent. Isolated Chrome computed styles confirm distinct selected/resting backgrounds (#282e38 versus #20242b). Production build/typecheck, studio browser workflows, formatting and diff checks pass; refreshed comparison capture inspected. Main-agent review used for this one-line styling correction. No storage, acceptance or source-asset changes; no commit or push.

## 2026-11-07 — asset stage terminology and authorized Pondshift reset

Updated stage display labels to 2D Concepts, 3D Prototypes and Developed Models,
with concise explanations and an explicit separation of owner acceptance from
development stage. Stored sketch/study/model values remain compatible. Updated
revision labels, empty stage messages and copied stage prompts as well.

Added authenticated CLI/service clear-assets with exact project confirmation,
optimistic version checking, global active-reference-job exclusion, project-wide
decision preservation, and removal of asset review/reference history and target
backups/recovery copies. Shared blobs are removed only after scanning all other
project metadata copies; a durable cleanup manifest supports interrupted cleanup.
No Scene Loom mutations occur. Existing repository guidance was sufficient; no
additional tools/dependencies or guidance changes were needed.

At the owner's explicit request, restarted the service safely with its existing
operator settings and cleared Pondshift through the supported CLI. Verified
Pondshift version 7 exists with zero assets, revisions, feedback, acceptance,
render sets and handoffs. Its name, brief, categories and currentTask match the
pre-reset state. Both existing decisions were asset-scoped and were removed;
there were no project-wide decisions. Removed 17 unreferenced content-addressed
blobs and target history copies. No other projects were present. Service remains
available at http://127.0.0.1:4323. Source files outside service-owned storage
were not altered.

Verification: build/typecheck, all 20 tests (including isolated reset, version,
confirmation, active-job and shared-blob coverage), isolated Chrome workflows,
formatting and diff checks pass. Desktop and 390px renders inspected. Independent
read-only review identified shared-job exclusion, empty-stage copy and cleanup
retry resilience; all corrected and reviewer confirmed no remaining blockers.
Impeccable launcher lacked execute permission; written guidance and rendered
review used, without automated certification. Existing build chunk-size warning
remains. No commit, push, deployment or creative acceptance.

## 2026-11-07 — creator-controlled asset progression

Added Copy 3D prototype prompt for selected concepts and Copy developed model
prompt for selected prototypes, gated by explicit approval of that exact revision.
Unavailable actions identify the revision requiring approval. Copy revision prompt
works for every selected stage without requiring approval. Empty 3D stages direct
the creator to the preceding revision instead of offering an unguarded prompt.
Selecting another asset resets the stage filter to avoid hiding its selection.
Copy actions only write clipboard text; they neither generate nor send messages.

Inspected acceptance: owner review already accepts every stage, but its current
pointer is per asset. Reused existing immutable acceptance history to resolve the
latest approval per asset/stage, retaining legacy pointer support and unchanged
schemas/stored stage values. Accepting another stage preserves earlier approval;
accepting another revision in the same stage supersedes that stage's selection.
Reference snapshots use the same rule while retaining model/non-fixture guards.
No approval implies production readiness or automatically approves new work.

Service publication now requires concepts as roots, same-asset parent links for
3D revisions, adjacent stages for advancement, and exact source approval for
cross-stage transitions. Same-stage improvement needs no approval. Existing
projects/backups/imports remain readable; 3D-only assets can be refined through
same-stage parent links. Legacy regression fixtures now load through portable
imports instead of relying on the newly prohibited unlinked 3D publication path.

Prompts specify project/asset/revision IDs, immutable source manifests and hashes,
fresh decisions/feedback/approval checks, linked new candidates and source
preservation. Concepts request faithful real geometry plus clarification of
consequential unknowns. Model development refines editable source, explains
changes, establishes intended production requirements and treats rigging/animation
as conditional. Prompts and toast support any compatible local agent harness.
Updated product and agent-interface guidance. Scene Loom's separate storyboard
asset-list/concept batch workflow was not changed.

Verification: build/typecheck, all 21 storage/security/progression tests, expanded
isolated Chrome workflows and real isolated Blender/Scene Loom CLI/Chrome handoff
integration pass. Coverage includes exact and superseded approvals, independent
assets, skipped/unlinked stages, legacy revision work, same-stage unapproved
improvement, source manifests, revision prompts at every stage, clipboard-only
behavior, retained history and narrow overflow. Desktop/narrow progression renders
inspected. Independent read-only review identified empty-stage, generic prompt
scope and root-stage bypasses; all corrected and final review found no blockers.
Impeccable written guidance/rendered review used; launcher remains unavailable,
with no automated certification claimed. Existing chunk-size warning remains.

Safely restarted Mesh Foundry with existing operator settings after confirming no
active jobs. All project metadata matched before/after restart; Pondshift remains
at zero assets. Service is running on loopback port 4323. Tests used disposable
libraries only. No personal asset mutation, Scene Loom personal data change,
commit, push, deployment or new creative acceptance.

## 2026-11-07 — review findings patched

Fixed empty-stage live refresh: a waiting stage resolves its first matching new
revision and pins it, so subsequent publications do not steal the selection.
Expanded the Chrome progression flow to wait on the empty prototype stage during
publication, verify the viewer appears automatically, then publish a second
prototype and verify the first stays selected.

Preserved legacy pointer approvals after later owner actions by consulting saved
previousRevisionId only when the stage has no explicit acceptance event. Explicit
newer same-stage approval still wins. Added regression coverage for pointer moves,
portable round trips and subsequent supersession without changing stored data.

Render/handoff work directories now live under jobs/projects/PROJECT_ID before
source/output writes. Asset clearing removes only its project's namespace while
retaining other projects' work and the existing active-job guard. Old unscoped
render-/handoff- folders cannot be attributed safely from identical source hashes;
they remain untouched and are reported as unattributedJobDirectories. Regression
coverage checks owned cleanup, foreign/shared-source preservation, unknown legacy
folders and active-job rejection. The live library has zero old unscoped job
folders, so there is no outstanding historical cleanup there.

Verification: build/typecheck, all 23 tests, expanded isolated Chrome workflow,
real isolated Blender/Scene Loom CLI/browser integration, formatting and diff
checks pass. Narrow rendered result inspected. Independent read-only review
confirmed all three fixes with no remaining blockers; rejected hash-based legacy
attribution was removed before completion. Safely restarted the service with its
operator settings preserved and verified identical project metadata. Pondshift
remains at zero assets. No personal asset changes, commit, push or deployment.

## Incoming Scene Loom asset handoff — 2026-11-12

Mesh Foundry resolves one library per stable Scene Loom project ID. The
read-only lookup checks the exact storyboard's live setting. A scoped apply
batch can reuse an existing revision or publish a 2D concept with its
suggestion pin in one commit. Pins retain the storyboard, suggestion, linked
scenes and reviewed source revision. Publishing on a different storyboard
preserves existing pins. Older projects remain readable.

The isolated real Scene Loom CLI run (`test:references -- --incoming-only`)
covered Baseline and a named copy, shared suggestions, repeated lookup and
batch replay, reuse, independent pins, and switching the toggle off before
publication. All 23 local tests passed. The integration guide records the
Scene Loom work still needed for copied prompts, draft suggestions and result
writeback. No personal data or Scene Loom source was changed.

Review follow-up: scoped generation permits only category creation, asset
creation, concept publication and suggestion pins. The service checks live
source eligibility before installing new blobs and again before committing
metadata. The inbound integration covers rejected unrelated operations and
verifies that a disabled target leaves the blob directory unchanged.

## Scene Rehearsal prompt — 2026-11-12

The developed model review copies a source-pinned handoff prompt for the
current model-stage approval, including when another stage holds the asset's
latest acceptance. The prompt identifies the library and exact GLB, requires
live acceptance and embedded clip verification, and describes draft publication
with owner review. The checked Scene Rehearsal CLI can publish drafts, while
asset import requires an owner session. The prompt stops at that blocker until
Scene Rehearsal provides an authorized agent import workflow.

The isolated Chrome check exercises the real clipboard with a fictional
asset before acceptance, after model acceptance, and after a prototype
acceptance. It verifies the exact payload against the fixture GLB and checks
that copying leaves project state unchanged and makes no external requests.
The live Kairo handoff remains pending agent import support.

Review fixes: the copy action waits for the session's source library path and
reads exact animation names from the hash-verified GLB. Missing names are
represented as null and flagged as incompatible with Scene Rehearsal import.
The isolated browser test held the session response and checked the clipboard
against a modified fixture with both named and unnamed animations. The build,
all 23 tests, formatting, and browser checks passed. The local Mesh Foundry
service was restarted and its project metadata matched before and after.

## Per-asset turnaround prompt — 2026-11-14

Assets with an approved 2D concept expose Copy turnaround prompt in asset
review, including while reviewing a 3D revision. The prompt pins the current
concept-stage approval and requests a linked sketch candidate with aligned
orthographic front, side and back views. The selected 3D revision supplies
feedback context. Copying is clipboard-only and approval remains an owner action.

The production build, 23 unit tests, formatting check and isolated Chrome
assertions passed. Reviewed desktop concept and narrow prototype captures.

## Curls authoring proof — 2026-11-14

Added an experimental Blender-backed glasses fitting command and local
comparison framing. A 0.025-unit setback moved only the five frame meshes
after reopening the edited source. The side profile sits closer to the face,
but mesh intersection checks found more rim overlap with the nose. Keep this
output as proof of the edit and inspection loop. A fitted candidate needs
local rim or bridge shaping before owner review.

The follow-up adds shared depth relief to the inner rims and bridge. At
0.025 setback and 0.05 relief, the reopened Blender mesh had zero rim–nose
surface intersections versus 30 overlapping face pairs per rim in the
original. Bridge contact and the front projection were preserved.

Published the corrected fit as the unapproved
`kairo-researcher-curls-glasses-fit-study-1` child of
`kairo-researcher-curls-study-1`. Added a local wrapper for hash verification,
fitting, matched views, and a contact report. The owner still reviews visual fit
before accepting the study.

## Curls hair proof — 2026-11-14

Published `kairo-researcher-curls-hair-fit-study-1` as an unapproved child of
the glasses-fit study. The pinned Blender operation varies curl heights,
scales and tilt while protecting the glasses-adjacent fringe. The initial
pass obscured a rim, which was caught and corrected in matched renders. This
is a Curls-specific visual experiment with editable rounded hair volumes.

## Curls elbow proof — 2026-11-14

The local `scripts/test-curls-elbow.py` operation pins the hair-fit Blender
source by hash and tests one weighted sleeve with an upper-arm and forearm
chain. The editable Blender source stores neutral at frame 1 and a 90-degree
bend at frame 25. Both static GLB poses were baked after reopening the source,
and baked vertices were checked against the evaluated rig. Matched renders
show a continuous sleeve with a rounded elbow and abbreviated forearm.
The live study-stage acceptance still pointed to the original prototype,
so the proof remains local and the project review state was left intact.

The owner found the bent forearm too short in profile. A local follow-up
raised the elbow pivot from 0.79 to 0.85 and narrowed the weight blend
from 0.24 to 0.15. The matched profile shows clearer forearm reach, with
a visible crease on the inside of the sleeve. The tuned proof stays local.

The tuned elbow was sampled through a bend and release in a matched profile.
Frame 13 captures the 45-degree pose. The cuff reads as continuous at the
midpoint; the inner crease is most visible near full flexion. The experimental
elbow command supports `--loop --elbow-z .85 --blend-width .15` for the
editable loop and baked neutral, midpoint and full-bend poses.

## Curls seated proof — 2026-11-14

Added a local Blender proof with a pelvis and two weighted leg chains on
the tuned elbow rig. Both feet stayed on the ground after GLB reimport
once evaluated transforms were baked into the static exports. Matched
neutral and seated views show a compact silhouette and a visible inside
knee pinch. A chair contact check and trouser deformation tuning remain
before this is useful as a seated candidate.

Added an optional seated trouser shape key. The profile has less hip bulk,
while the inside knee still pinches. The standing GLB vertex positions
matched the baseline within one millionth of a Blender unit. This remains a
local correction proof.

Added optional `--knee-relief .65` to the seated trouser correction. Matched
renders show a softer inside fold at the tested bend with some creasing
remaining. All 38,153 exported standing vertex positions matched the
slimmer-hip baseline exactly.

A local diagnostic chair checked the corrected seated pose against a support
surface. Both soles were at ground height in the imported GLB. The chair
seat was fitted to the rear trouser surface at 0.123 Blender units, producing
a very low seat. This demonstrates contact at that height. A fixed production
chair still needs a separate clearance and pose-fit check.

A local fixed-chair trial narrowed the shoes by 11% and shortened them by
15% around the ankle. Both soles stayed at ground height after GLB import.
The chair seat was fixed at 0.18 Blender units. The trousers still dip
below the seat plane within the seat footprint, so this trial does not
establish a clean seated fit.

Two fixed-chair pose variants raised the knee pivot to 0.44 and 0.46
Blender units, with matching pelvis drops to preserve ground contact.
Both exported poses held both soles at ground level, but the lowest
trouser vertices in the seat footprint still reached approximately
0.122 against the 0.18 seat plane. Neither variant replaces the baseline.

The 25-degree forward shin trial kept the slimmer shoes level by rotating
the feet back and compensating for the lost vertical shin reach. Reimported
soles remained grounded. On the fixed 0.18 seat, trouser–seat surface
overlap fell from 268 to 184 face pairs and concentrated at the front lip.
This remains a local pose variant with residual intersection.

The upright-shin pose with slimmer shoes was tested against a shallower
0.18-unit seat. Moving the front lip from Y=-0.07 to Y=0.035 eliminated
detected trouser–seat surface crossings and kept both soles grounded.
The lowest trouser vertex over the revised seat was at Z=0.262, so
this clearance check still leaves a support gap.

A raised rear cushion filled the support gap on the shallow diagnostic
chair while retaining the fixed 0.18-unit frame and upright shins. The
cushion reached the lowest trouser vertex over its footprint, the seat
base registered zero surface crossings, and both imported soles stayed
grounded. This is a chair fitted to the local proof pose.

Compared the upright, slim-shoe Curls pose against the unscaled swivel
chair from the hash-verified research desk kit study. The proposed chair
was selected as a plausible office reference. At the test placement its
seat top was Z=0.5525, roughly 0.291 units above the diagnostic cushion
support. The trousers intersected the seat. Neither asset was changed.

The unscaled desk swivel chair was tested with upright shins and slim shoes
on a temporary footrest. An offset of -0.12 in Y and about +0.281 in Z
cleared the rounded seat in the surface overlap check. The footrest top
was set to the imported sole height. The backpack was outside the fit
criteria. The test stayed local.

## Repeatable chair-fit check — 2026-11-14

The local chair-fit command checks hash-pinned GLBs and reports
trouser–cushion surface crossings and sole support. The supported desk
pose returned zero crossings and both soles supported. The earlier
pose returned 230 crossings. The same command on the window nook rattan
chair found 732 crossings at the tested placement. The second chair
needs its own placement. All tests were local.

## Bun reference study — 2026-11-14

The live project `scene-loom-6e02728c2523398103ff0475cb4ab97d84140806d22785121493258f954e9998`
at version 47 contains asset `kairo-researcher-bun` with one concept,
`kairo-researcher-bun-turnaround-1`. Its single PNG
(`f_ad6b745dce9e2d517c25`, SHA-256
`ad6b745dce9e2d517c258edd35cf85cb1f898ac862f749ecbe9fb75ddd9d21aa`)
was hash-verified and inspected. It contains front, right and back views.
Its summary describes extraction from an approved group sheet. The Bun
revision itself has no accepted pointer or approval event. No owner
decision or personal project data was changed.

The concept viewer now browses every image on the existing revision
manifest. The detailed concept prompt pins the approved sketch and asks
for eight ordered image files as an unapproved linked revision. Prototype
advancement still requires approval of the exact sketch and the prompt
requires every source image.

Record the baseline from the original sheet after the owner approves it
and before the eight-view revision supersedes it. Use separate modeling
sessions with the same agent model, Blender version, starting conditions,
time budget, and modeling brief; keep the baseline agent blind to the
extra angles and the eight-view agent blind to the baseline mesh. Keep
both models as unapproved prototypes with their exact source links.
Before the second run, check the eight images together against the
original: align the ground, eye and shoulder heights; check how the side
and diagonals carry the bun attachment, hairline, glasses temples and
overall straps. Record inferred features and any contradictions for
owner approval. Render both prototypes using the same orthographic
angles, framing, scale, baseline and lighting. Compare head and bun
silhouette, face and glasses placement, and body proportions; distinguish
ambiguity resolved by the reference from clear shapes missed in modeling.
The trial is pending; there is no fidelity result yet.

Implementation verification: production build and all 23 automated tests
passed. Chrome exercised single-sheet compatibility, all eight picker
entries, exact revision approval, and the copied manifest. Desktop and
narrow captures were reviewed. Independent review caught repeated file
IDs for identical bytes and unconditional orthographic guidance for
arbitrary eight-image sets; the picker now uses manifest position and
the guidance applies to orthographic sets.

## Mannequin-first prototype prompt — 2026-11-15

Bun's local staged trial exposed pelvis and foot placement errors at the
mannequin checkpoint. The main shapes pass improved fringe continuity
and the final head revision corrected the nape and glasses in profile.
The owner chose to adopt the workflow after reviewing Bun.

The prototype prompt now asks for a plain mannequin, main shapes, and
details, with editable checkpoints and matched clay renders. It keeps
the approved concept manifest pinned and uses every image. Original
views govern conflicts with inferred angles. Final Blender and GLB
verification and owner review are part of the prompt.

## Optional detail references and part fitting — 2026-11-15

The detailed concept prompt keeps the eight full-asset views first and
requests named detail images only when they answer a modeling or fit
question. The prototype prompt uses the full-asset views to establish
proportions and the detail images to clarify construction. It asks the
agent to fit separately editable parts directly against the main form
and review them assembled from the matched cameras. The owner plans to
test the updated workflow on Bun.

The Bun detail trial exposed a mismatch in the crop-first instructions:
the agent supplied seven enlarged crops. The prompt now asks for
dedicated drawings of parts that benefit from separate modeling.
Crops can support the drawings, and the approved full-asset views
govern how the parts look together.

The prototype review button copies a read-only brief pinned to the selected
prototype and its linked concept. The reviewer inspects the exported GLB
and returns numbered annotated captures for visible findings, plus a
correction prompt when warranted. The owner decides what to send back.

## Kairo Scene 1 office shell fit — 2026-11-15

Published unapproved model candidate `kairo-office-shell-scene1-fit-model-1`
at library version 98, parented to the still-approved
`kairo-office-shell-cozy-study-1`. Fit reference: Scene Rehearsal quiet
revision `5c3d7ec43862858f5ed32117241564460d96b15d330cbcce655eda59d727e366`.
Reopened the editable Blender source and checked the reimported GLB: a
continuous 11.60 × 8.40 m slab and 0.95 × 1.80 m landing at floor zero,
with a clear 1.80 × 2.30 m portal including trim and glass checks.
Export: 83,560 triangles, 18 materials, one embedded 1024 × 1024 texture,
5,410,140 bytes. Collision and final runtime budgets await assembled
desk and prop validation. No downstream project was modified.

Published the SS1–SS4 correction as unapproved model candidate
`kairo-office-shell-scene1-fit-model-2` at library version 99, linked
directly to the same approved study. Reimport confirmed the specified
portal position and clear approach volume. Closed window and pillar
joins, separated overlapping eave surfaces, removed the compressed
corner parapet and reused slate on the slab sides. Published eight
GLB verification views and the measurements. The corrected GLB has
82,048 triangles, 18 materials and one 1024 × 1024 embedded texture.

## Standalone copy prompts — 2026-11-16

All work opens the selected revision in its stage. Each stage puts one primary
action beside the revision identity, with other actions under More actions.
Project actions owns Copy new concept prompt. The default worktable task
summary was removed.

Independent prototype and developed model reviews retain numbered annotated
GLB evidence and save verified issues through `finding.add`. Correction
prompts include open findings and owner feedback for the selected revision
only, and create a new unapproved candidate. Creative direction is optional.
The owner still accepts the exact revision in Foundry.

Build, 23 automated tests, formatting, and the isolated Chrome fixture checks
passed. Chrome checked stage navigation from an older prototype, concept
creation and advancement prompts, both standalone correction prompts, and the
existing Scene Rehearsal clipboard action. Desktop and 390 px captures were
inspected. Independent review caught selection and loading edge cases that
were fixed before the final browser run.

Per the owner's instruction, Scene Loom record reading, linked fit prompts and
the rehearsal-linked correction fixture are deferred until the documented
contract arrives. The live Kairo desk kit and personal libraries were untouched.

## Rehearsal linked copy prompts — 2026-11-16

Implemented the finalized Scene Loom lookup and writeback contract. The
optional asset link pins the owning project, storyboard, scene and requirement.
Foundry reads the active record through the configured Scene Loom CLI and
copies the measurement basis, rehearsal head, exact source, required checks
and current candidate evidence. Copying refreshes the record and stops if the
result changed. Superseded revisions and stale reviews show recovery actions.

Model development and correction prompts specify candidate writeback. Review
prompts preserve Foundry findings and specify candidate review writeback.
The fit prompt pins the exact owner accepted model, import identity and
rehearsal head, then specifies fit evidence writeback.

The build, automated tests and isolated browser fixture passed. The fixture
used the real Scene Loom CLI and confirmed that linked correction includes
the exact measured requirements and both apps' findings. It checked fit
prompt identity, stale data at copy time, manual refresh and navigation back
to the exact linked candidate. It did not run a live fit check or touch Kairo.

Follow-up review fixes bind clipboard preflight to the Foundry project version
as well as the Scene Loom snapshot. A developed successor can copy a writeback
prompt to recover after a publication succeeds but recording fails. The
isolated Chrome fixture resolved a finding during copy and verified that the
clipboard stayed unchanged. It also verified that the recovery prompt pins
the existing successor and its parent. Build and formatting passed.

Project actions and revision actions now share the studio's menu treatment.
The next revision action uses the quieter raised control style. Inspected
desktop and 390 px renders, and verified menu dismissal, keyboard focus and
clipboard behavior through the isolated Chrome and Scene Loom fixtures.

## Scene Loom accepted-asset sync handoff — 2026-11-17

Foundry now copies one read-only source inventory from Project actions. It
includes exact stage approvals and GLB hashes, and directs Codex to verify live
scene selections in Loom. Linked assets use the same independent builder,
review and correction actions as other assets. The legacy rehearsal link and
read endpoints remain supported.

For Cozy 3D scene `office`, the live Loom brief had 17 selected or optional
Foundry sources, all pinned to currently accepted prototypes in Kairo library
version 110. Foundry also held accepted developed models for the office shell
(model 2), desk kit (model 1) and Market Desk (model 1). The Market Desk
arrow-gap finding was open. The shared researcher rig was explicitly excluded,
and Loom identified the Practice Account ledger as missing. No acceptance,
feedback, revision or scene records were changed.

Verified the build, 23 unit tests, the Chrome clipboard suite with an isolated
Loom service, legacy rehearsal and clip reads, and read-only copying against
live Kairo.

## Rehearsal fit loop retired; asset spec intake — 2026-11-22

Per the owner's 2026-11-17 decision, Scene Rehearsal only locks placeholder
placement and issues per-asset specs. Removed the rehearsal read endpoint,
the Scene Loom rehearsal lookup (`rehearsalContext`), `shared/rehearsal.ts`
and the linked browser fixture. Kept the deprecated `rehearsal.link` operation
and `rehearsal` asset field so stored projects still load, plus all historical
revisions (including `*-scene1-fit-model-N`), the accepted-asset sync handoff
and reference handoff features. Added the versioned optional asset `spec`
(`asset.spec` operation, documented in docs/agent-interface.md). The 3D
prototype prompt and reviewer prompt include it and require scale
verification against the scale-reference asset; without one they tell the
agent to ask rather than invent dimensions.

## Retired rehearsal.link and asset.rehearsal — 2026-11-22

Removed the `rehearsal.link` operation, the `rehearsalLink` schema and the `rehearsal` asset field. Projects that still carry the field load normally: it is dropped on read and disappears at the next save. Library data was not edited.

## Asset spec aligned with Rehearsal export — 2026-11-22

`asset.spec` now uses Rehearsal's names and units (`dimensions` [w,h,d], `pivot {anchor, position}`, `clearance[]`, `placementNotes[]`, `scaleReference {asset, label?, height?}`, optional `source`) and accepts `fromRehearsalExport {export, pieceId}`. Version stays 1: the previous shape (`dimensionsMetres`, `clearances`, `anchor`) was never populated, but any project that did store it would now fail to load; none known. Prompts, tests and docs updated.

## Workflow redesign — slice 2a: base family review

The `workflow-redesign` branch starts from local main at `711c847`.
Project batches can declare a family against an exact 3D base revision and
record comparison reports for an exact variant revision. The service checks
source hashes, family membership at submission, declared scalar tolerances
and exact bone IDs, parent IDs and rest positions. It records missing, extra
and mismatched measurements as failed checks. Report inputs and verdicts
survive portable export/import and preserve the original base reference.

Typecheck, 26 tests, production build, formatting and diff checks passed.
The focused read-only review led to positive dimensional validation, a
3D-stage requirement, and preserving historical reports independently of
future changes to a variant's current base pin. The build emitted a bundle
size advisory. Verification used isolated fixtures. The service compares
reviewer-supplied measurements. Geometry extraction, live Kairo measurement,
browser review, amendment previews and repinning were outside this checkpoint.

### Slice 2a-ii — authoritative GLB measurements

The service now derives dimensions, origin and joint positions from each
pinned GLB on declaration and report submission. Dimensions use transformed
vertices in the default scene. Joint positions come from named active-skin
nodes in the exported rest pose. Agent landmark values and GLB-derived values
carry separate provenance in the report. Conflicting submitted values fail.
Bone identity and parentage remain exact, with a 1 μm positional allowance
for export noise. Restore and portable import verify stored derivations
against the pinned bytes. The revised fixture exercises a real 14-bone GLB,
a missing skin, noise on either side of the cutoff, mislabeled provenance
and a forged derived snapshot.

### Slice 2b — owner-approved shared revisions and variant repins

Agents can reserve a shared successor with its current revision, proposed
invariant change and rationale. The owner approves the displayed list of
affected variants in the browser. The service checks that approval against
the exact publication and the final impact list in the atomic batch.
Publishing the successor leaves earlier pins in place. The owner can move
one listed variant or all remaining variants at the current project version.
Repin events preserve the old pin and prior approvals, automatically rerun
GLB measurements for the new family declaration, and leave new landmark
evidence pending where needed.

The read-only review identified a gap when a later operation adds a variant
in the same publication batch and an ambiguity when a family has duplicate
declarations for the same base pin. The final staged graph is now checked
and family/base pairs are unique. Regression tests cover both cases as well
as owner authorization, stale versions, reapproval, one/all repins and
history preservation. Composition impact and bake staleness will be tied
to exact composition pins in slice 3.

### Slice 1 — approved checklist concept intake

Foundry imports finalized Rehearsal checklists through the versioned batch
interface. It verifies the canonical digest and live checklist, creates
one spec-backed concept request per ticked asset, and pins resulting revisions
to their source. Replayed and older checklists leave the project unchanged.
The owner can resolve conflicting build specs and carry an exact eligible
approval forward. Portable import and restore reject carry history that
targets a fixture or a revision different from the checklist pin.

The studio uses one standard concept prompt and keeps 3D review available.
Browser checklist comparisons now use schema-free helpers. The production
build no longer emits Zod annotation warnings. Vite still advises on the
main and Three.js chunk sizes.

Typecheck, build, all 28 tests, formatting and diff checks passed. The real
Rehearsal integration used its pinned Node runtime and canonical temporary
data paths. It verified owner finalization, CLI export, Foundry intake,
clipboard contents and rejection after reopening. Desktop and 390 px
captures were inspected. The Impeccable detector returned advisory findings
only. Verification used temporary libraries. The full three-tool game trial
and Loom's checklist acceptance gate remain later work.

## Workflow redesign — slice 3a: composition storage

Foundry now stores a stable composition ID and a linear revision history per
project. Each published bake pins 3D asset revisions and their relevant
specs, placement overrides, a game commit, clip provenance and measurements.
The service validates and owns the GLB, with revision-scoped reads and
historical blob retention across backup, restore and portable transfer.

Shared amendment previews include exact composition heads and affected
slots. Owner repin writes a new revision that needs a fresh bake and retains
earlier bake evidence on its original revision. The owner API requires the
current project version and exact composition impact. Browser controls for
composition impact and the combined-asset worktable follow in slice 3b.

Independent review identified a missing stage check for sketches with GLBs
and a gap in spec pinning. Composition slots now require a study or model
with a single GLB. Checklist-backed revisions require an imported spec pin
on bake publication, and legacy specs are snapshotted when applicable.

Typecheck, build, all 29 tests, formatting and diff checks, Chrome regression,
and the real Rehearsal and Foundry CLI checklist integration passed. The
composition fixture covered owner/agent separation, stale versions and heads,
rebakes, historical bake reads, portable integrity, restore and shared blob
retention. Vite repeated its existing chunk-size advisory. Verification used
isolated data and the existing technical animation fixtures.

The separate real Scene Loom reference-transfer check rendered the pinned
GLB, then failed at the first send with `INVALID_ASSET_KIND`. The existing
Foundry reference import sends a path alone and the Scene Loom attachment
rule already present in its committed baseline requires `project-image`.
The transfer path is outside this slice and was reported for coordination.

## Workflow redesign — slice 3b: read-only composition worktable

The project-level Compositions view adds historical revision selection,
orbit preview and the existing clip transport. Provenance shows exact part
and spec pins, game commit, bake hash, clip sources and recorded measurements.
A repin head shows that the bake is out of date and links to the last baked
revision. Live game drift is shown as unknown because the worktable has no
game-side comparison source. The browser reads project and bake records
without publishing changes.

Build, typecheck, 29 unit tests, formatting and diff checks, and the real
Chrome regression passed. Inspected 1440 px playback and 390 px history and
repin captures. The independent review's two findings were resolved and
confirmed in a follow-up. Historical shortcut activation restores keyboard
focus to the revision selector, and the browser fixture verifies the exact
checklist digest on the latest bake and its historical revision. The
Impeccable detector returned 46 advisories and zero blocking findings.
Vite retained its chunk-size advisory.

## Workflow redesign — slice 3c: composition placement

The owner can adjust the placement of a pinned part with numeric fields
or a move, rotate and scale gizmo. A save or completed drag records one
composition revision. Canceled drags leave the previous draft and
revision intact. New bakes validate exact slot root names and placement
agreement. Independent roots can preview overrides on the historical
bake with stale measurements. Coupled roots require a fresh bake.
Older unmapped bakes remain viewable. The downloaded game patch carries
the original bake, exact pin, expected game commit and prior and new
transforms.

Live reach uses the measured rest pelvis joint and an explicit checklist
scene alignment. Clearance shows asset-local zones transformed into
composition space. Missing inputs show Unknown. The read-only review
caught capture loss and invalid drafts during drag, inherited keys in
reach frames, and legacy clearances using world space. It verified the
fixes.

Build, typecheck, all 29 tests, Chrome regression, formatting and diff
checks passed. Chrome verified numeric save, transient gizmo updates to
reach, canceled drag, committed drag, and patch export. Inspected
1440 px desktop and 390 px narrow captures. Impeccable reported
46 advisories and zero anti-patterns. Vite retained its chunk-size
advisory. All tests used isolated fixtures. No patch was applied to a
game and no real clip sweep evidence was produced.

### Slice 3c review follow-up

Placement now reports Pass, Fail or Unknown. Reach compares the aligned
target against a measured limit for that behavior and target channel.
Clearance reports the nearest rest-pose bounds or how far the boxes
must move apart. Rotation fields display degrees. Revision selection
shows the revision number and change, with the ID in the menu details.

Chrome verified both reach and clearance verdicts, live translation and
cancellation, rotation and scaling, and the desktop and 390 px layouts.
Build, 29 tests, formatting and diff checks passed. Impeccable reported
46 advisories and zero anti-patterns.

## Workflow redesign — slice 4: live development mode

Foundry reads Loom's switch through its configured CLI. The studio
shows the selected asset's mode or the project mode in Compositions.
It uses current checklist scenes and explicit Loom pins. The strictest
affected scene wins, and an unavailable or invalid read uses strict
mode with a Not live label.

A live development read makes parent-stage approval advisory, while
exact revision ancestry, checklist verification, owner acceptance and
shared-amendment approval retain their existing rules. Multi-asset
publication resolves mode on the final staged project. Loom's live
acceptance consumer keeps the existing Foundry agent project response.

Build, typecheck, all 30 tests, formatting, diff, full Chrome, the real
Loom CLI development-mode integration and the real Rehearsal checklist
integration passed. Inspected 1440 px live and 390 px offline captures.
Impeccable reported 46 advisories and zero anti-patterns. The integration
used synthetic libraries and verified the unchanged Foundry acceptance
response. It did not run Loom's full in-game acceptance gate.

## Workflow redesign — slice 5: stage prompts

The standard concept, stage revisions, corrections and independent 3D
reviews name their stage, measurable checks and handoff. Compositions
offers Copy game bake prompt for initial and existing builds, including
fresh bakes after a repin. It carries the exact part and spec pins,
placements, game commit and clip provenance. The accepted asset handoff
carries checklist lineage and explicit owner carries and directs the
receiving agent to Loom's live scene gate.

Build, typecheck, all 30 unit tests, formatting, diff, Chrome clipboard
checks and the real Rehearsal checklist integration passed. Inspected
desktop and 390 px composition captures. Impeccable reported 46
advisories and zero anti-patterns. No game clips were baked for this
prompt-only slice.

## Workflow redesign — slice 5b: Loom reference transfer

Foundry imports rendered PNGs using Loom's `project-image` classification.
A resumed transfer with a previously unclassified image retries the same
bytes and verifies the original ID before attaching the image. The real
Blender, Loom CLI and Chrome integration passed, including legacy resume,
source hash integrity, additive attachment, retries and concurrent
changes. The fixture uses Loom's browser owner session for its settings.
Production build, 30 tests, formatting and diff checks passed. Both
libraries and all destinations were synthetic.

## Workflow redesign — slice 6: offline migration and study history

The offline migration previews a plan and binds apply to its digest.
It refuses protected roots, aliases, active locks and overlapping
paths. It verifies project structure and owned bytes, publishes an
independent backup before new output, and preserves unconvertible
source metadata separately. Kairo keeps its owning Loom project and library
ID. The archive records the canonical named storyboard separately.
The inventoried 83 study records move into read-only Compositions
history, with exact files, decisions, feedback and approvals. Surviving
models keep their historical parent IDs. A changed inventory requires
an exact inspect-study manifest. Researcher bodies remain separate.

Invented fixtures verified dry-run, digest mismatch, alias and lock
rejection, automatic inventory and exact manifest paths, independent
backup, raw-history reporting, preserved prototypes, portable archive
round-trip, and archive downloads after clearing live assets. Chrome
verified archive selection, exact download and read-only controls.
Build, typecheck, all 31 tests, formatting and diff checks passed.
No personal library was accessed. The owner still needs to identify
the canonical body/rig and exact variants and approve the measurement
basis, landmarks and decisions on failed variants before a family
declaration can be made.

## Sigil Riposte spell projectile prototype — 2026-11-27

Published `spell-projectile-study-v1` (parent: approved concept
`spell-projectile-concept-v1`) as an unapproved candidate with Fire, Water and
Nature in one GLB and a 1.2 s `spell-loop`. Sources, scripts and evidence are in
ignored `artifacts/spell-projectile-study/`. Blender reopen, GLB validation and
size checks passed; the studio viewer shows all three. Not device or in-game
tested. Independent 3D review and owner acceptance remain.

## Sigil Riposte spell projectile correction — 2026-11-27

Published unapproved candidate `spell-projectile-study-v2` (parent study v1):
dark outline, bright rear cores and Fire fixes. Review findings 01-05 resolved
against builder renders; 06 (head depth) stays open for the developed model.
Recorded owner decisions on no element symbols and 0.44 m as maximum head-on
size. Water droplets reach 0.245 m off axis. Evidence is in ignored
`artifacts/spell-projectile-study/v2/`. Independent review, owner acceptance and
device/arena testing remain.

## Sigil Riposte arena floor prototype — 2026-11-28

Published `arena-floor-study-v1` (parent: approved concept
`arena-floor-concept-v1`) as an unapproved candidate: 8 x 0.1 x 12 m slab,
top-face pivot, 12 triangles, one material. Sources, scripts and evidence are in
ignored `artifacts/arena-floor-study/`. Blender reopen, GLB reimport and size
checks passed. Behind-player renders use an assumed camera, lighting and test
backdrops: spells stay distinct, incoming Fire is about 2:1 luminance contrast
against the floor near contact, and the opponent is faint on a light backdrop.
Independent 3D review, owner acceptance and device testing remain.

## Sigil Riposte 3D arena entry concept intake — 2026-12-03

Verified the live Rehearsal HTTP 200 snapshot against the exact supplied
revision 2 checklist, spec digest
`sha256:e7bbbebde557ff28446504ab970a82127c94674b325f104ef8fbe0f1c030b426`.
Imported it with a single-operation version-checked CLI batch into the
`sigil_riposte_3d` library. Published four unapproved sketch candidates:
`clearing-ground-concept-r2-v1`, `forest-clump-concept-r2-v1`,
`default-female-noodle-mage-concept-r2-v1` and
`default-male-noodle-mage-concept-r2-v1`. The library is at version 2.

Ground and forest sheets use built-in imagegen. Mage candidates preserve
hash-verified front, side and rear-side images from female study v5 and male
study v2 as visual references only, with new-rig requirements recorded.
No geometry, rigs or prior approvals were transferred. Exact checklist
lineage and all 12 owned publication files were read back and hash-checked.
Evidence, prompts and per-asset static envelope checks are in ignored
`artifacts/arena-entry-concepts-r2/`. The character evidence record matches
the checklist identity and has no measured reach or clearance limits.
New-rig motion, pose sweeps and ragdoll remain unverified. No waivers were
recorded. Owner concept review remains; no game or Loom data was changed.

### New mage concept sheets — 2026-12-03

Published `default-female-noodle-mage-concept-r2-v2` and
`default-male-noodle-mage-concept-r2-v2`, each linked to its selected v1
sketch. Both are new built-in imagegen sheets guided by the owner-designated
Sigil Riposte frame: rounded soft-shaded volumes, fuller limbs and hands,
flowing hair/cape/sash, distinct female locks/short shorts and male short
pointed hair/longer shorts. Each sheet includes front, side, back,
three-quarter, neutral A-pose and body/secondary-chain rig overlay panels.

Visually inspected both sheets. Verified source manifest hashes before work,
then read back both publications and all six owned file hashes. Asset specs,
checklist lineage, source revisions, feedback and approvals were preserved.
Library version is 3; both successors remain unapproved sketches. Exact
3D fit, numeric reach, motion and ragdoll are unverified. Sheets, prompts and
review notes are in ignored `artifacts/mage-concepts-r2-v2/`. No 3D or game
work was performed.

## Female noodle mage 3D prototype — 2026-12-03

Published unapproved `default-female-noodle-mage-study-r2-v1` in the
`sigil_riposte_3d` library, parent exact approved sketch
`default-female-noodle-mage-concept-r2-v2`. Verified the current explicit
approval before work and publication. Opened and hash-checked the v2 sheet
and all v1 parent references. Sources and evidence are in ignored
`artifacts/female-mage-study-r2/`. No application implementation changed.

Three scripted editable Blender checkpoints, a connected organic body,
generic 55-joint skin with hair/cape/sash chains and seven deformation/hand
clips. Export: 18,428 triangles, 9,264 vertices, six materials/draw calls.
Reopened source; reimported/rendered GLB; original-byte Khronos validation
zero errors/warnings; Chrome/three.js zero non-finite nodes. Measured pinned
dimensions/pivot, 209 individual joint samples, 24 Hz clips, reach and
proposed clearance. Phone evidence at 1 px/pt: near 144 pt, far 67 pt, plus
a 69 pt sample. Ragdoll capsules/limits remain unverified design intent.

Independent read-only review confirmed repairs to disconnected skin, hand
curl and tunic/shorts layering. Deep knee folds at 120 degrees, simplified
hair/cape and constrained side depth remain study limits. Close-up hand
folds are angular. Three open findings preserve those gaps on the candidate.
All 28 owned attachments were read back/hash-checked; library version 8.
Previous revisions, owner approvals/feedback, specs and other assets were
preserved. Owner acceptance remains; no game or Scene Loom changes.

## Female noodle mage concept-fit correction — 2026-12-03

Published unaccepted `default-female-noodle-mage-study-r2-v2`, parent exact
`default-female-noodle-mage-study-r2-v1`. Before-edit cardinal overlays and
landmark differences recorded, then three editable checkpoints. Broader
head/hair, lower larger eyes, chunky limbs, soft mittens, fitted cape, wider
shorts/rounded boots, two flowing sash tails and the sheet's pastel palette.
Evidence and scripts: ignored `artifacts/female-mage-study-r2-v2/`.

Approximate fixed-height silhouette overlap: front 69.5 → 77.5%, side
50.0 → 52.9%, back 71.5 → 83.3%. Side remains low because of pinned depth,
source pose/camera differences and simplified hair; no visual pass claimed.
All 55 joint names/parents/rest matrices and seven sampled clip transforms
remain exactly unchanged. Export: 14,920 triangles, 7,510 vertices, six
materials/draw calls; validator zero errors/warnings; zero non-finite nodes.
Reopened/reimported source/export; final-only joint sweeps and clip sampling,
normalized four-influence weights, one skin component, lower-body territory
audit, joint-plane sections and reach/envelope checks recorded.

Independent review identified and guided fixes for cast skin shards, cape
intersections, scalp edge, thumb and joint fit. Reviewer hit usage limit
after flagging heels, so the final heel-only repair was reviewed locally.
431 sampled skin vertices stay inside boots in rest/cast/step/knee120 poses.
Deep knee folds, side fidelity and final independent review remain gaps.
All 25 owned attachments were hash-checked; version 9 preserves previous
revisions, approvals, decisions, feedback and other assets. Actual Foundry
viewer fetched exact GLB `fe97c6b06401cd8b3bf5a9e344b760adda02dbc5e9d8e863717a037bcc212654`,
rendered and changed pose during cast playback with no viewer/page errors.
No owner acceptance or game/Scene Loom changes. Stopped after viewer check.

## Female noodle mage flowing-hair correction — 2026-12-03

Published `default-female-noodle-mage-study-r2-v3` as an unaccepted study child of exact r2-v2, selected asset only. Captured unchanged parent baseline overlays and landmark differences first, then saved three scripted Blender checkpoints. Corrected the prior opposite-facing side camera; unchanged parent side IoU is54.1%, not52.9%. Final manual-trace fixed-scale overlap79.3%front/71.0%side/81.2%back falls short of requested85%; recorded explicit fidelity finding and remaining pose/body-depth/hair-contour differences. No visual acceptance claimed.

Closed continuous scalp exposes forehead and removes striped cheek layer; layered hair and wide two-tail sash flow rearward. Owner-authorized accessory depth allowance recorded as asset decision. Thicker tapered limbs, rounder face/gold eyes, short flared tunic, rounded cape/mitten/boot shapes; hidden shorts waistband and smooth weights eliminate step-side notch/skin strip; hidden heel skin clearance repaired. Final14,934triangles/7,497vertices/6materials and drawcalls, one skinned mesh and55generic joints. All rest matrices and seven clips sampled24Hz match parent exactly. Final GLB body bounds fit pinned reference box within100µm; accessory-inclusive depth0.537m, crown≈0.76mm above1.750m numeric reference in default skin state (body remains inside). Root/pivot unchanged; seven sampled clips fit footwork envelope. Final-only26joint-axis sweeps/209samples; step hem checked all25frames front/diagonal, other clips start/mid/end. All final eight views, matched source/model, textured/neutral closeups, sweeps and exact69/144pt comparison regenerated from final GLB. Reopened source, reimported export; Khronos0errors/0warnings and three.js0nonfinite nodes.

Independent read-only reviewer assessed exact final GLB `0e33ad99420dc5bbe23043dcaf0e1ddf52af726c9442fa3c3a35df4d663ec2b5`, verified all four r2v2 findings materially resolved and no new blocking regression. Remaining deep120degree knee crease, simplified hair/cape and silhouette target gap remain explicit. All29owned attachments hash-verified; all prior revisions/owner approvals/source files preserved. Actual Foundry viewer fetched exact published GLB hash, rendered candidate and forward_cast playback, zero alerts/page errors. Then CLI marked only hair-hood01/hair-flow02/boot-edge03/hip-notch04 resolved. Final project version12; accepted pointer stays approved concept v2, no study acceptance. No other assets/game/Scene Loom edits. Stopped after requested viewer/resolution handoff. Evidence/scripts under `artifacts/female-mage-study-r2-v3`.

## Clearing ground revision-3 prototype — 2026-12-03

Published unaccepted `clearing-ground-study-r3-v1`, parent exact accepted
`clearing-ground-concept-r3-v1`, in the `sigil_riposte_3d` library at version18.
Inherited exact concept request `concept-7de05548ec7b6c015532acd826f0c351ac869acf4ecbcbf323b5ffec91ae1f1e`
and checklist3 digest `sha256:0b8562b8e166737882ef3ff633ed8286e124c5ad319a52b970c601a6bf47e101`.
Only clearing-ground was authored; forest-clump revisions, owner approvals,
previous sources and feedback remain unchanged. No application implementation,
Scene Loom or game data changes. Artifacts: ignored `artifacts/clearing-ground-study-r3-v1/`.

Closed256-segment circular disk, Ø20m,0.1m thick, topY=0/bottomY=-0.1,
identity root matching centered-box local pivot[0,0.05,0]. Flat unobstructed
floor with packed original1024px olive-earth colour texture and two rough
PBR material primitives;1024triangles,2drawcalls. Blue-hour lighting is review
context in Blender/renders, excluded from the GLB. Three editable checkpoints
and matched clay evidence; shape stays fixed and details are material only.
Same-camera concept comparison uses an explicitly estimated oblique camera
plus orthographic top/edge views; exact original camera is unavailable.

Reopened source and re-exported byte-identical GLB; rendered exact reimported
export. Bounds20x0.10000000149x20m, topY=0, welded manifold0bad edges,
max polygon radial inset0.753mm. Khronos0errors/0warnings, one harmless unused
edge-UV informational note. Chrome/WebGL loaded embedded texture/orbit views,
zero nonfinite vertices/page errors. Independent read-only final-byte review
found no blocking defect after correcting initial cloudy palette and mismatched
comparison framing. Residual softer mottling, estimated camera, missing exact
character measurement evidence, game collision/import, target-device performance
and in-game lighting remain unverified/owner judgments; two open findings on
this revision preserve those limits. No behavior/reach/contact/pose-clearance
or waiver data in this request; no motion authored.

Final GLB SHA-256 `f34b2d52abeb46959cea33db30080086224dc261df3ad86a25f00005e88b7b53`;
Blender source `55ee384ca4dda2abe84f0c4abd35cf558109a43cff7d613e8cb253f1f849b653`.
All23owned attachments downloaded/hash-verified. Actual Foundry viewer fetched
and rendered this exact GLB with zero page errors/alerts. Owner acceptance
remains on the concept; prototype awaits owner review before further work.

Actual viewer screenshot inspection also exposed Foundry's built-in10m grid
atY=0 coplanar with the required ground surface, causing a central preview
artifact. Grid is created by `client/Viewer.tsx`, absent from GLB and clean
Blender/isolated Chrome renders. Recorded open finding
`ground-r3-v1-viewer-grid-overlap` at project version19; no viewer code or
asset transform was changed to conceal it. Use attached comparison renders
for unobstructed surface review. This is a preview limitation, not an
additional exported mesh. Owner review remains pending.

## Forest clump revision-3 prototype — 2026-12-03

Published unaccepted `forest-clump-study-r3-v1`, parent exact accepted
`forest-clump-concept-r3-v1`, at library version 21. Inherited request
`concept-74b82ecac84b74a3fc61779f3461277baec35b2816dddc68c6bf0245cb058079`
and checklist 3 digest
`sha256:0b8562b8e166737882ef3ff633ed8286e124c5ad319a52b970c601a6bf47e101`.
Clearing-ground asset, specs, revisions and accepted pointer were verified
unchanged. All owner approvals, earlier sources and feedback preserved. No
application implementation, Scene Loom or game data changes. Artifacts under
ignored `artifacts/forest-clump-study-r3-v1/`.

Three staggered trees, tapered branches and chunky faceted olive crowns.
Exact 3 × 6 × 3 m bounds, roots Y=0, top Y=6; identity root corresponding to
centered-placeholder pivot [0,-3,0]. All three footings planar. 23 editable
source parts, temporary copies joined for GLB only. 1,320 triangles, 3,420
exported vertices, one opaque vertex-colour material/primitive/draw call,
backface culling and no textures. Four uninstanced copies cost 5,280 triangles
and four draw calls for these assets alone; actual phone performance remains
unmeasured. Overlapping closed canopy lobes and branch insertions intentional,
not a watertight union. No audience, ground, characters, props or motion.

Reopened Blender source re-exports byte-identical GLB. Source/export bounds
match; welded-edge checks pass. Every complete projected triangle checked at
all four approved zero-rotation cardinal placements at 13.5 m: minimum radius
12.0002719134 m, all inside the 30 × 8 × 30 m envelope. This static margin is
nearly zero; future wind/deformation or transform changes need fresh checks.
All 11 terminal wood-cap vertex sets enter same-tree convex foliage volumes.
Khronos zero errors/warnings/informational issues; Chrome/WebGL confirms one
draw call, vertex colours, backface culling, zero nonfinite vertices/errors.

Exact accepted concept and parent sources downloaded/hash-verified. Three
editable checkpoints and clay comparison, same-metre-scale estimated cardinal
and diagonal concept comparisons, eight model views, blue-hour and annotated
four-placement evidence attached. Source side illustration does not fill its
declared width; rear/depth and cameras inferred. Independent read-only review
guided fixes to a bare rear twig, clipped diagnostic framing, backface culling
and misleading temporary export metadata; final-byte review found no blocker.
Open findings preserve rounder/regular crown interpretation, uncalibrated
cameras, near-zero static boundary margin and unverified wind/game/collision/
LOD/phone performance and game lighting. Placeholder reference height only;
no exact character measurement pin or behavior/clearance contracts/waivers.

Final GLB SHA-256
`081a4cc8ce2ca4345b9950c8344b19881a1ac3de3b17b379b0f6ab9496ce10c2`;
Blender source
`ebd9cbe9c0b727098503e8b8b3a3d99da78af69e6047e6bb37e1549462308424`.
All 25 owned attachments downloaded/hash-verified. Actual Foundry viewer
fetched and rendered the exact published GLB, no page errors/alerts. Prototype
remains unaccepted for owner review; no clearing-ground or other-asset work.

## Arena entry checklist 4 concept intake — 2026-12-03

Verified Rehearsal outside the sandbox: HTTP 200, checklist revision 4,
content digest `sha256:b5bd962bb137036bf9cb9c86ae7a250b96d5b5db5d373daad3879a2731930887`,
spec digest `sha256:859321778b73fb78ff3be98647a0c9fb5770e8341a698c713093d84fed5aa734`.
Exact asset, space and placement items match checklist 3; only envelope source
metadata/approval/digest differ. Layout/camera changes are owner context, not
full-scene camera data in this asset-only snapshot. Imported as the sole
`checklist.import` operation, omitting `sceneLoom`, at expected version 22;
result version 23.

Published unaccepted `clearing-ground-concept-r4-v1` and
`forest-clump-concept-r4-v1`, parented to their respective r3 concepts, using
unchanged downloaded/hash-verified artwork. Current version 24. Derived r4
requests are `concept-8c9bbc5b50cad411fd4b827c1b45254ffa3b5d088d1e50e146c3da81819c54b8`
and `concept-a86f42d87521c2acea5fc763c9444d218353a44133c3b26bcf66c9c3cec4c30b`.
Verified exact r4 lineage, image hashes and all four owned attachments by
readback. Dimensions, local pivots, selected transforms, envelope radius and
placeholder height rechecked; no behavior contracts, exact character evidence
pin or waivers in this snapshot. No new motion or camera/occlusion claims.
Previous asset specs, prototypes, approvals, feedback and decisions preserved.

NEXT STEP IS CONDITIONAL: owner must accept BOTH new r4 concepts in Foundry
before either r4 prototype is published. User already authorized the later
republication after this condition, with no rebuilding. Reread current version
and exact concept-stage acceptance before publication. Use
`clearing-ground-study-r4-v1` / `forest-clump-study-r4-v1`, parented to the new
r4 concepts; omit explicit `conceptRequestId` on the study operations so the
service inherits their r4 lineage. Publish as unaccepted; do not carry or
transfer old approval. Existing r3 study acceptance is independent of a later
concept accepted pointer; verify stage-specific approval/history, not just
the single asset pointer, when identifying accepted original r3 sources.

Accepted r3 GLB and main Blender source downloaded directly from Foundry and
hash-verified against exact original pins, with bytes staged under ignored
`artifacts/arena-entry-intake-r4/source/`. Reuse manifest and reports are in
`artifacts/arena-entry-intake-r4/`. Ground GLB
`f34b2d52abeb46959cea33db30080086224dc261df3ad86a25f00005e88b7b53`,
main .blend `55ee384ca4dda2abe84f0c4abd35cf558109a43cff7d613e8cb253f1f849b653`;
forest GLB `081a4cc8ce2ca4345b9950c8344b19881a1ac3de3b17b379b0f6ab9496ce10c2`,
main .blend `ebd9cbe9c0b727098503e8b8b3a3d99da78af69e6047e6bb37e1549462308424`.
Reverify staged bytes against accepted r3 manifests before the conditional
publication. Do not rebuild or edit embedded r3 binary provenance: r4 lineage
belongs to the new Foundry revision wrapper. Preserve existing findings and
make clear prior validation is reused, not fresh game/camera certification.
No r4 prototypes have been published at this checkpoint.

## Identical revision-4 prototype republication — 2026-12-03

Owner accepted both r4 concepts; verified live Foundry state at version 26:
current sketch-stage approvals name `clearing-ground-concept-r4-v1` and
`forest-clump-concept-r4-v1`, with r3 studies still the current approved study
revisions. Reverified HTTP 200 revision-4 Rehearsal snapshot and required spec
digest. Original accepted-r3 owned GLB/main Blender bytes freshly downloaded
and compared with staged files: all four SHA-256 hashes match the exact pins
recorded above. No Blender execution, rebuilding, binary edits or new renders.

Published `clearing-ground-study-r4-v1` and `forest-clump-study-r4-v1` as
UNACCEPTED prototypes, each parented to its accepted r4 concept. Requests and
checklist 4 lineage inherited from the parent by omitting explicit study
`conceptRequestId`; embedded r3 metadata stays byte-identical source provenance.
Result version 27. Each revision contains the unchanged GLB and main editable
Blender file plus an r4 reuse report. Original findings and reused validation
limits are preserved in the reports and new review findings; no fresh game,
layout/camera, collision, motion or phone validation is claimed.

Readback verified exact parent/request/checklist linkage, decoded status and
unaccepted state; all six new owned attachments downloaded/hash-verified.
Both model/source pairs equal the original accepted-r3 hashes. All older
revisions, feedback, decisions, asset specs and owner acceptance records are
unchanged. Evidence and mutation input remain in ignored
`artifacts/arena-entry-intake-r4/`. Both new prototypes await owner review;
no acceptance transferred automatically.

## Glass studio build 01 — 2026-12-14

Rebuilt the studio around the approved vvd mockup with the shared glass shell,
asset library, staged workbench, playback dock, revision inspector and
composition workspace. Generated the workshop backdrop and stored the WebP
and full-quality PNG in public. The viewer uses Rehearsal stage lighting and
measures model height from the loaded geometry.

Reusable clips are in the dock and revision prompts are in the inspector
actions. Feedback resolution continues through the existing agent operation.
The only server addition is the read-only service metadata endpoint. Review
and composition data still use the existing routes and schemas.

Reviewed the approved mockup in Chrome and inspected 15 renders from a
disposable Foundry library seeded through the CLI. A pre-existing service
occupied the requested screenshot port 4325, so capture ran on port 4326 and
the temporary instance was stopped. Screenshots cover desktop library and
workbench states, the service and acceptance dialogs, compositions and the
375 × 812 phone layout. The independent review prompted targeted changes to
revision locking, rail return, shortcut handling, clip defaults and linked
service liveness.

Verification passed for typecheck, 32 unit tests, formatting, the production
build and the port 4324 browser suite. Isolated checklist intake, the full
three-tool workflow, Development mode and real reference rendering and handoff
also passed. Vite reported a bundle-size warning.
