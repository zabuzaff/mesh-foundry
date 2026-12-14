import type { ConceptRequest } from "../shared/checklists";
import type { CompositionRevision, Project } from "../shared/schema";
import { currentChecklist } from "../shared/checklist-identity";
import { placementBasis } from "../shared/composition-placement";
import {
  approvedRevision,
  isApproved,
  nextStage,
  type Revision,
} from "../shared/progression";
const stageNames = {
  sketch: "2D Concept",
  study: "3D Prototype",
  model: "Developed Model",
};
type Composition = NonNullable<Project["compositions"]>[number];

function familyInvariant(p: Project, r: Revision, review = false) {
  const variantPin = p.assets.find(({ id }) => id === r.assetId)?.base;
  const historicalReports = review
    ? (p.familyReviews ?? []).filter(
        ({ candidate }) => candidate.revisionId === r.id,
      )
    : [];
  const currentPin = variantPin ?? { assetId: r.assetId, revisionId: r.id };
  const declarations = (p.baseFamilies ?? []).flatMap(
    ({ revisionId, base, requiredProperties, requiredBones }) => {
      const current =
        base.assetId === currentPin.assetId &&
        base.revisionId === currentPin.revisionId;
      const recordedReports = historicalReports
        .filter(({ familyRevisionId }) => familyRevisionId === revisionId)
        .map(({ id }) => id);
      if (!current && !recordedReports.length) return [];
      return [
        {
          familyRevisionId: revisionId,
          base,
          requiredProperties,
          requiredBones,
          current,
          recordedReports,
        },
      ];
    },
  );
  if (!declarations.length) {
    return (p.baseFamilies ?? []).some(({ base }) => base.assetId === r.assetId)
      ? "This shared asset has family declarations on other revisions. Identify the applicable exact base and any approved amendment before making family claims."
      : "";
  }
  return `Base family invariants: ${JSON.stringify(declarations)}. Use the declaration's measurement basis and check declared scalar tolerances and each bone's ID, parent and rest position. Keep existing reports on their original pins. Compare new work to its current declared pin and report failed or missing measurements. A shared invariant change requires an owner-approved amendment with impact before building.`;
}

export function assetSpecText(
  p: Project,
  assetId: string,
  reviewer = false,
  revision?: Revision,
) {
  const request = p.conceptRequests?.find(
    ({ id }) => id === revision?.conceptRequestId,
  );
  const spec = request?.spec ?? p.assets.find((a) => a.id === assetId)?.spec;
  if (spec?.version === 2)
    return (
      "Pinned asset spec (metres, Y-up, XYZ Euler radians): " +
      JSON.stringify(spec) +
      "\nCheck dimensions, asset-local pivot and clearances against the stated scale reference. Use scene-space placements and behavior contracts as context for fit, reach and interaction."
    );

  if (!spec)
    return reviewer
      ? "No asset spec is recorded. Ask the owner for real-world dimensions and a scale-reference asset before making scale claims; do not invent them."
      : "No asset spec is recorded. Ask the owner for real-world dimensions in metres and a scale-reference asset before modeling; do not invent them.";
  const ref = spec.scaleReference?.asset;
  const known = ref ? p.assets.find((a) => a.id === ref) : undefined;
  const [w, h, d] = spec.dimensions;
  const scale = ref
    ? `Scale-reference asset: ${ref}${known ? ` (${known.name})` : " (not found in this project; ask the owner)"}${spec.scaleReference?.height ? `, reference height ${spec.scaleReference.height} m` : ""}.`
    : "No scale-reference asset is recorded; ask the owner for one before making scale claims.";
  return `Asset spec (version ${spec.version}, from Rehearsal; authoritative): ${JSON.stringify(spec)}
Model to these real-world dimensions in metres (width ${w}, height ${h}, depth ${d}), with the origin at pivot ${spec.pivot.anchor} (${spec.pivot.position.join(", ")}), honoring the clearance volumes (route clearances must stay empty), placementNotes, and interactive/animationClips needs. ${scale}${reviewer ? ` Verify real-world scale of the exported GLB against the spec dimensions${ref ? ` and against the scale-reference asset ${ref}` : ""} in the same units; report any mismatch, clearance intrusion, wrong pivot or missing clip as a finding.` : ref ? ` Check scale against ${ref} before publishing.` : ""}`;
}
function revisionSource(p: Project, r: Revision) {
  const files = r.files.map((f) => ({
    id: f.id,
    kind: f.kind,
    name: f.name,
    hash: f.hash,
    url: `/api/projects/${p.id}/revisions/${r.id}/files/${f.id}`,
  }));
  return `Selected source: project ${p.id}, asset ${r.assetId}, exact revision ${r.id}, stored stage ${r.stage}.
Source file manifest (resolve URLs against the running Mesh Foundry service; verify hashes): ${JSON.stringify(files)}`;
}
function prototypeInstructions(
  p: Project,
  r: Revision,
  carry?: ConceptRequest,
) {
  const imageCount = r.files.filter((file) => file.kind === "image").length;
  return `Download, verify, open, and use all ${imageCount} image files in the exact concept manifest. Use all eight full-asset views of an eight-view turnaround. Check proportions and depth in cardinal views and volume joins in diagonals. Use dedicated part drawings to model construction and fit. When views were inferred, follow the sketch parentId chain for this asset through any intervening detail or turnaround revisions. Verify its revision and file hashes against the project record. Let the original views govern conflicts and report unresolved design choices.

${carry ? "" : assetSpecText(p, r.assetId, false, r)}

Translate the selected design into real, rotatable 3D geometry in Blender.
1. Plain mannequin. Block out neutral proportions and main volumes. Overlay front and profile views to check silhouette and depth.
2. Main shapes. Fit silhouette-defining parts directly against the mannequin or main blockout. Keep meaningful parts separately editable. Check the assembled form against cardinal and diagonal references.
3. Details. Fit materials, accessories and other details to their landmarks. Then inspect the assembled result from the matched cameras and verify the proportions and silhouette.

Save editable checkpoints and matched clay renders for each pass. Reopen the Blender file and render the reimported GLB. Publish both files. Attach a labeled PNG comparison showing all three checkpoints as an image file on the same prototype revision.`;
}

export function revisionAction(
  p: Project,
  r: Revision,
  advance = false,
  carry?: ConceptRequest,
  mode: "strict" | "development" = "strict",
) {
  const target = advance ? nextStage(r.stage) : r.stage;
  if (!target || (advance && mode === "strict" && !isApproved(p, r)))
    throw Error(`Approve exact revision ${r.id} before advancing`);
  const approvalInstruction =
    mode === "development"
      ? `Run npm run cli -- development-mode ${p.id} ${r.assetId} before work and publication. A live development result makes source approval advisory. For strict or Not live, require exact owner approval of ${r.id} before advancing. Keep the new revision a candidate for owner acceptance.`
      : `Verify the latest explicit owner approval for this asset's ${r.stage} stage still names exact revision ${r.id}; otherwise stop and ask the creator to approve it in Mesh Foundry. Never approve on the creator's behalf.`;
  return `Stage: ${stageNames[target]} (${target}).
${revisionSource(p, r)}
Reread current state before work and again before publication. ${advance ? approvalInstruction : "Improve this selected revision using the creator's direction and current feedback; approval is not required for revision work."}
${
  carry
    ? "The owner carried this exact source into checklist request " +
      carry.id +
      ". Set conceptRequestId to that ID when publishing. Build to this carried checklist spec: " +
      JSON.stringify(carry.spec)
    : ""
}
${!advance || target === "model" ? (carry ? "" : assetSpecText(p, r.assetId, false, r)) : ""}
${target === "sketch" ? "Compare proportions, scale reference, pivot, clearance and behavior affordances across all affected views." : "Measure dimensions, pivot, clearances and scale against the pinned spec. Verify relevant reach and interaction affordances and record the method, results and gaps."}
${familyInvariant(p, r)}
${!advance ? "Refine the selected work in its existing stage and preserve its design intent. If no direction was added, prioritize open feedback. If there is none, identify and make a useful bounded improvement consistent with confirmed decisions." : r.stage === "sketch" ? prototypeInstructions(p, r, carry) : "Download and refine the exact existing editable Blender source, geometry, recipes and textures listed above; do not recreate it from screenshots. Preserve the selected design and explain changes. Establish relevant production requirements with the creator (intended use, target environment, scale, geometry/material/texture budgets and export needs) before claiming readiness. Rigging and animation are needed only if the asset's intended use requires them."}
Publish a linked NEW revision for asset ${r.assetId}: revision.publish with a new id, parentId ${r.id}, stage ${target}. Preserve all previous revisions, source files, decisions and feedback. Explain changes and limitations in the summary. New revisions remain unapproved candidates. Stage approval never guarantees production readiness. Work only on this selected asset; do not advance other assets.
Handoff: ${target === "sketch" ? "owner for concept approval" : "the independent 3D reviewer, then the owner for acceptance"} in Mesh Foundry.`;
}
export function correctionAction(p: Project, r: Revision) {
  const open = p.feedback.filter((f) => f.revisionId === r.id && !f.resolved);
  return `${revisionAction(p, r)}
Download and refine the exact editable Blender source. Address the open findings below; reread the project and reconcile any changes to those findings before editing. Use the evidence paths when accessible and verify fixes from the stated views. Leave a finding open if the fix remains unverified. Keep the owner’s confirmed design choices. Record newly settled lasting project or asset choices as design decisions only when the owner confirms them; keep candidate defects in findings.
Open findings for ${r.id}: ${JSON.stringify(open)}`;
}

export function workPrompt(
  repo: string,
  dataRoot: string,
  p: Project | null,
  assetId: string | undefined,
  r: Revision | undefined,
  action: string,
) {
  return `Work with Mesh Foundry project ${p?.id ?? "[choose project]"}${assetId ? `, asset ${assetId}` : ""}${r ? `, exact revision ${r.id}` : ""}.
Read ${repo}/docs/agent-interface.md. From ${repo}, set MESH_FOUNDRY_DATA_DIR to ${JSON.stringify(dataRoot)} and run npm --silent run cli -- read ${p?.id ?? "PROJECT_ID"}. Check current decisions, exact approvals, and source feedback. Use the current CLI schema for publication and keep credentials out of the output.
${action}
Preserve approved revisions and owner feedback; publish new candidates through the CLI. Do not approve work or modify game/Scene Loom projects without explicit instructions.\nOptional direction (leave blank to proceed from the saved context): `;
}

export function standardConceptPrompt(
  repo: string,
  dataRoot: string,
  project: Project | null,
  assetId?: string,
  request?: ConceptRequest,
) {
  const action = request
    ? "Build the one pending 2D Concept for asset " +
      request.assetId +
      ". Verify the exact request is current before work and publication. Publish a sketch candidate with conceptRequestId " +
      request.id +
      ".\nApproved checklist spec: " +
      JSON.stringify(request.spec)
    : assetId
      ? "Create a 2D Concept candidate for the selected asset. " +
        assetSpecText(project!, assetId)
      : project
        ? "Create one separate asset and its 2D Concept candidate in this project."
        : "Create a project and its first 2D Concept candidate.";
  return workPrompt(
    repo,
    dataRoot,
    project,
    request?.assetId ?? assetId,
    undefined,
    "Stage: 2D Concept (sketch). " +
      action +
      "\nCompare proportions, scale reference, pivot, clearances and behavior affordances across views against the supplied spec. Flag missing dimensions or consequential assumptions. Handoff: the owner in Mesh Foundry for 2D approval before 3D prototyping.",
  );
}

export function candidateReviewPrompt(
  repo: string,
  dataRoot: string,
  p: Project,
  prototype: Revision,
) {
  const ancestors = new Map(
    p.revisions
      .filter((r) => r.assetId === prototype.assetId)
      .map((r) => [r.id, r]),
  );
  let concept = ancestors.get(prototype.parentId ?? "");
  const parent = concept;
  const seen = new Set<string>([prototype.id]);
  while (concept && concept.stage !== "sketch" && !seen.has(concept.id)) {
    seen.add(concept.id);
    concept = ancestors.get(concept.parentId ?? "");
  }
  return `Stage: ${stageNames[prototype.stage]} review.
Independently review this Mesh Foundry ${prototype.stage === "model" ? "developed model" : "3D prototype"} as a professional 3D asset designer. Find material visual problems yourself, even if the owner has supplied no examples.
${revisionSource(p, prototype)}
${prototype.stage === "model" && parent && parent.stage !== "sketch" ? `Development reference: ${revisionSource(p, parent)}` : ""}
${concept?.stage === "sketch" ? revisionSource(p, concept) : "This candidate has no traceable sketch ancestor. Report the provenance gap and ask for the intended reference before making concept fidelity claims."}

Read ${repo}/AGENTS.md and ${repo}/docs/agent-interface.md. From ${repo}, set MESH_FOUNDRY_DATA_DIR to ${JSON.stringify(dataRoot)} and run npm --silent run cli -- read ${p.id}. Check the prototype lineage, approval history, decisions, and owner feedback. Verify downloaded file hashes using the local service. Use the linked concept and its detail sheets. If newer concept approval differs, report it without silently switching references. Follow the sketch ancestry to the original views where inferred angles disagree.

${assetSpecText(p, prototype.assetId, true, prototype)}
${familyInvariant(p, prototype, true)}
Record dimension, pivot and scale measurements and any tested clearance or reach against the pinned spec. Say which measurements could not be verified.

Load the exact published GLB. Inspect front, sides, back, and relevant three-quarter angles against matching reference views. Check silhouette, proportions, joins, part fit, and the exported colors and material assignments using the GLB's actual materials. Use neutral shading as an additional geometry check. Prioritize visible problems and distinguish observed appearance from suspected mesh causes and subjective preferences.

For every visual issue you recommend correcting, capture the exact exported GLB in the Mesh Foundry viewer or render it directly in Blender from the angle that best shows the issue. Save the original capture and an annotated PNG with a circle or arrow on the exact area. Use close-ups where helpful. Never use generated imagery, substitute geometry, or retouch the model pixels. Number the images SS1, SS2, and so on. Include a clickable local file link using the absolute path for each annotated PNG and show the image inline when supported. Caption each image with the view, what is wrong, and how to verify the fix. Show the corresponding reference beside the capture when helpful. If you cannot capture clear evidence, label the issue unverified.

Return a short verdict. Record each verified issue using finding.add in a Mesh Foundry CLI batch with the current expectedVersion and a fresh requestId. Set revisionId to ${prototype.id}; use a unique finding ID and include the observed issue, proposed fix, verification views and absolute evidence paths in text. Check existing findings to avoid duplicates. Leave geometry and owner acceptance unchanged.
Handoff: the asset builder for verified corrections and the owner for acceptance in Mesh Foundry.

Optional direction: `;
}

export function acceptedAssetHandoff(
  repo: string,
  dataRoot: string,
  p: Project,
) {
  const assets = p.assets.map((asset) => {
    const source = (stage: "study" | "model") => {
      const id = approvedRevision(p, asset.id, stage);
      const revision = p.revisions.find(
        (r) => r.id === id && r.assetId === asset.id,
      );
      const glb = revision?.files.find((file) => file.kind === "model");
      return revision && glb
        ? {
            revisionId: revision.id,
            hash: glb.hash,
            fixture: revision.fixture,
            sourceChecklist: revision.sourceChecklist ?? null,
            ownerCarries: (p.checklistCarries ?? []).flatMap((carry) => {
              if (carry.revisionId !== revision.id) return [];
              const request = p.conceptRequests?.find(
                ({ id }) => id === carry.requestId,
              );
              return request &&
                currentChecklist(
                  request.sourceChecklist,
                  p.checklistImports ?? [],
                )
                ? [
                    {
                      requestId: request.id,
                      sourceChecklist: request.sourceChecklist,
                    },
                  ]
                : [];
            }),
          }
        : null;
    };
    return {
      assetId: asset.id,
      name: asset.name,
      acceptedPrototype: source("study"),
      acceptedDevelopedModel: source("model"),
    };
  });
  if (
    !assets.some(
      (asset) => asset.acceptedPrototype || asset.acceptedDevelopedModel,
    )
  )
    return undefined;

  const manifest = {
    libraryId: p.id,
    libraryName: p.name,
    libraryVersion: p.version,
    sceneLoomProjectId: p.sceneLoomProjectId,
    savedScenePins: p.sceneLoomPins ?? [],
    assets,
  };
  return `Stage: accepted asset handoff to Scene Loom

Open the intended storyboard and scene in Scene Loom. Paste this handoff into the Codex chat working on that scene. Read the current storyboard and scene using the Scene Loom CLI project read and scene read commands, then run scene gates STORYBOARD_ID SCENE_ID to check acceptance live. Keep the handoff read-only in both apps. Report Not live if a required service cannot be reached.

Compare exact library, asset and revision IDs, GLB hashes, and the current approved checklist's storyboard, scene, revision and content digest. A revision must match the digest through its source checklist or an explicit owner carry. Exclude technical fixtures. An older approval alone cannot satisfy a new digest. Report missing or stale pins to the owner.

Verify the live storyboard-to-library mapping and the scene's selected assets. Read the current Foundry library through the supported CLI from ${repo} with MESH_FOUNDRY_DATA_DIR=${JSON.stringify(dataRoot)} and npm --silent run cli -- read ${p.id}. Verify each selected asset's exact owner-approved stage, revision and GLB hash. Treat the saved pins as mapping hints. Preserve an existing Loom pin when it still matches the current owner-approved revision for its stage and the GLB identity verifies. Keep a valid prototype pin even when a developed model also has approval. Flag missing approvals, stale or unmapped pins, and any proposed replacement for resolution before changing the scene list. If an unpinned selection has approvals at both 3D stages and the scene specifies neither stage, ask which source to pin.

Handoff: the Scene Loom agent and owner receive the verified scene asset inventory and any gaps. Scene placement, review and publication are separate actions.

${JSON.stringify(manifest, null, 2)}`;
}

export function gameBakePrompt(
  repo: string,
  dataRoot: string,
  p: Project,
  composition?: Composition,
  head?: CompositionRevision,
) {
  const basis = composition && head && placementBasis(composition, head)?.bake;
  const parts = head?.parts.map(
    ({ slotId, assetId, revisionId, specRequestId, placement, legacySpec }) => {
      const revision = p.revisions.find(({ id }) => id === revisionId);
      const request = p.conceptRequests?.find(({ id }) => id === specRequestId);
      return {
        slotId,
        projectId: p.id,
        assetId,
        revisionId,
        placement: placement && {
          position: placement.position,
          rotationEuler:
            "rotationEuler" in placement
              ? placement.rotationEuler
              : placement.rotation,
          scale: placement.scale,
          note: placement.note,
        },
        bakedRoot: basis?.slotRoots?.[slotId],
        modelHash: revision?.files.find(({ kind }) => kind === "model")?.hash,
        specRequestId,
        sourceChecklist: request?.sourceChecklist,
        spec: request?.spec ?? legacySpec,
      };
    },
  );
  const prior =
    composition &&
    head &&
    (basis ??
      composition.revisions
        .slice()
        .reverse()
        .find(({ bake }) => bake)?.bake);
  const source =
    composition && head
      ? `Composition ${composition.id}, exact parent revision ${head.id}. Reread the head before publishing. Preserve each slot's exact part pin and placement unless the owner has approved a change. Last recorded game identity and commit: ${JSON.stringify(head.game)}. Pinned parts: ${JSON.stringify(parts)}. Last bake clip sources: ${JSON.stringify(prior?.clips ?? [])}.${!head.bake ? ` This head needs a fresh bake. Earlier decoded roots are historical context: ${JSON.stringify(prior?.slotRoots ?? {})}.` : ""}`
      : "New composition. Ask the owner for the game checkout, the clip set, and the exact pinned Foundry parts and placements before baking. Choose stable composition and slot IDs with the game agent.";
  return workPrompt(
    repo,
    dataRoot,
    p,
    undefined,
    undefined,
    `Stage: combined-asset game bake.
${source}
Use the game's own clips at the verified Git commit. Record their source locators and hashes. Bake them over the pinned shared base, props and furniture, using the actual game placements plus any recorded Foundry overrides. Preserve the game's clip source and keep geometry edits in the asset workflow. Report game-to-pin drift and resolve it with the owner before replacing pins.
Measure exact pin and GLB hash agreement, one default-scene GLB root named for each slot, Y-up metres, XYZ rotations and transform agreement. Check declared reach and clearance through the relevant clip sweep, record method and sample resolution, and report failed or unknown checks. Verify clip names and durations after decoding the self-contained GLB. Include reachFrames from the exact checklist placement and measured scene alignment when available.
Publish through composition.publish with a unique new revision ID and the exact parent when present. Supply a composition name on the first publication. Record the game identity and full Git commit, exact slot and spec pins, bake path, clip provenance, measurements and change reason.
Handoff: owner and game agent review the new bake in Mesh Foundry Compositions.`,
  );
}
