import { z } from "zod";
import { renderSet, handoff } from "./references.js";
import {
  approvedChecklist,
  assetSpecV2,
  conceptRequest,
  sourceChecklist,
} from "./checklists.js";
export const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/);
const text = z.string().max(20000);
const vec = z.tuple([
  z.number().finite(),
  z.number().finite(),
  z.number().finite(),
]);
export const pin = z
  .object({
    objectId: text,
    point: vec,
    camera: vec,
    target: vec,
    clip: text,
    time: z.number().min(0),
    imageId: id.optional(),
  })
  .strict();
export const file = z
  .object({
    id,
    kind: z.enum(["blend", "model", "image", "recipe", "texture"]),
    name: z.string().max(180),
    hash: z.string().regex(/^[a-f0-9]{64}$/),
    size: z.number().int().positive(),
    mime: z.string(),
  })
  .strict();
export const revision = z
  .object({
    id,
    assetId: id,
    parentId: id.optional(),
    stage: z.enum(["sketch", "study", "model"]),
    summary: text,
    createdAt: z.string(),
    files: z.array(file).min(1),
    clips: z.array(
      z.object({ name: text, duration: z.number().min(0) }).strict(),
    ),
    toolVersions: z.record(z.string(), z.string()),
    technical: z.enum(["decoded", "blender-verified"]),
    fixture: z.boolean(),
    sourceChecklist: sourceChecklist.optional(),
    conceptRequestId: id.optional(),
  })
  .strict();
const metres = z.number().finite().positive().max(10000);
const label = z.string().min(1).max(160);
const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const dims3 = z.tuple([metres, metres, metres]);
// Optional per-asset spec. Field names and units match Scene Rehearsal's
// scene-rehearsal-asset-spec pieces (metres, Y up, Euler XYZ radians).
const legacyAssetSpec = z
  .object({
    version: z.literal(1),
    dimensions: dims3,
    pivot: z
      .object({ anchor: z.enum(["base-center", "center"]), position: vec })
      .strict(),
    interactive: z.boolean(),
    animationClips: z.array(label).max(50).default([]),
    clearance: z
      .array(
        z
          .object({
            id: label,
            label,
            kind: z.enum(["authored", "route"]),
            center: vec,
            size: dims3,
            rotationEuler: vec,
            cue: z
              .object({ scenario: label, event: label })
              .strict()
              .optional(),
            intersectsPlaceholder: z.boolean(),
          })
          .strict(),
      )
      .max(200)
      .default([]),
    placementNotes: z.array(text).max(50).default([]),
    scaleReference: z
      .object({
        asset: id,
        label: label.optional(),
        height: metres.optional(),
      })
      .strict()
      .nullable(),
    source: z
      .object({
        draftId: sha256,
        storyboardId: label,
        sceneId: label,
        contentDigest: sha256,
      })
      .strict()
      .optional(),
  })
  .strict();
export const assetSpec = z.discriminatedUnion("version", [
  legacyAssetSpec,
  assetSpecV2,
]);
export type AssetSpec = z.infer<typeof assetSpec>;
// A whole scene-rehearsal-asset-spec document. Only the fields Foundry reads
// are checked; other fields (units, warnings, digests, piece cues) are ignored.
export const rehearsalExport = z
  .object({
    format: z.literal("scene-rehearsal-asset-spec"),
    version: z.literal(1),
    source: z
      .object({
        draftId: sha256,
        storyboardId: label,
        sceneId: label,
        contentDigest: sha256,
      })
      .passthrough(),
    scaleReference: z
      .object({ asset: id, label: label.optional(), height: metres.optional() })
      .passthrough()
      .nullable(),
    pieces: z.array(z.object({ id: z.string() }).passthrough()).max(500),
  })
  .passthrough();
export function specFromRehearsalExport(input: {
  export: unknown;
  pieceId: string;
}): z.infer<typeof legacyAssetSpec> {
  const exp = rehearsalExport.parse(input.export);
  const piece = exp.pieces.find((p) => p.id === input.pieceId);
  if (!piece) throw Error(`Rehearsal export has no piece "${input.pieceId}"`);
  const { source, scaleReference: ref } = exp;
  return legacyAssetSpec.parse({
    version: 1,
    dimensions: piece.dimensions,
    pivot: piece.pivot,
    interactive: piece.interactive,
    animationClips: piece.animationClips,
    clearance: piece.clearance,
    placementNotes: piece.placementNotes,
    scaleReference: ref && {
      asset: ref.asset,
      label: ref.label,
      height: ref.height,
    },
    source: {
      draftId: source.draftId,
      storyboardId: source.storyboardId,
      sceneId: source.sceneId,
      contentDigest: source.contentDigest,
    },
  });
}
export const familyProperties = [
  "width",
  "height",
  "depth",
  "pivotX",
  "pivotY",
  "pivotZ",
  "headHeight",
  "pelvisHeight",
  "thighLength",
  "shinLength",
  "upperArmLength",
  "forearmLength",
  "hipThickness",
  "shoulderWidth",
  "footLength",
  "seatHeight",
  "seatDepth",
  "topHeight",
  "undersideHeight",
  "kneeClearance",
] as const;
const familyProperty = z.enum(familyProperties);
const revisionPin = z.strictObject({ assetId: id, revisionId: id });
const measurementBasis = z.strictObject({
  version: z.literal(1),
  space: z.literal("asset-local-y-up-metres"),
  method: text.min(1),
});
const boneId = z
  .string()
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,159}$/)
  .refine((name) => !Object.hasOwn(Object.prototype, name));
const measurementValues = z.strictObject({
  properties: z.partialRecord(familyProperty, z.number().finite()),
  bones: z.record(
    boneId,
    z.strictObject({ parentId: boneId.nullable(), position: vec }),
  ),
});
const measurements = measurementValues.extend({ sourceHash: sha256 });
const familyDeclarationInput = z.strictObject({
  id,
  revisionId: id,
  name: label,
  base: revisionPin,
  basis: measurementBasis,
  requiredProperties: z.array(familyProperty),
  requiredBones: z.array(boneId),
  baseline: measurements,
});
const familyDeclaration = familyDeclarationInput.extend({
  derived: measurementValues,
});
const familyObservation = z.strictObject({
  id,
  familyRevisionId: id,
  candidate: revisionPin,
  measurements,
});
const measurementVerdict = z.enum(["pass", "missing", "extra", "mismatch"]);
const measurementProvenance = z.enum(["derived", "agent-supplied"]);
const familyReview = familyObservation.extend({
  derived: measurementValues,
  result: z.strictObject({
    passed: z.boolean(),
    properties: z.partialRecord(
      familyProperty,
      z.strictObject({
        baseline: z.number().nullable(),
        measured: z.number().nullable(),
        delta: z.number().nullable(),
        tolerance: z.number().nullable(),
        verdict: measurementVerdict,
        provenance: measurementProvenance,
      }),
    ),
    bones: z.record(
      boneId,
      z.strictObject({
        verdict: measurementVerdict,
        provenance: z.literal("derived"),
      }),
    ),
  }),
});
export type FamilyMeasurementValues = z.infer<typeof measurementValues>;
export type FamilyDeclaration = z.infer<typeof familyDeclaration>;
export type FamilyObservation = z.infer<typeof familyObservation>;
export type FamilyReview = z.infer<typeof familyReview>;

const sharedAmendmentInput = z.strictObject({
  id,
  current: revisionPin,
  proposedRevisionId: id,
  invariantChange: text.trim().min(1),
  rationale: text.trim().min(1),
});
const compositionImpact = z.strictObject({
  compositionId: id,
  revisionId: id,
  slotIds: z.array(id).min(1),
});
const compositionRepin = compositionImpact.extend({ successorRevisionId: id });
const placementTransform = z.strictObject({
  position: vec,
  rotationEuler: vec,
  scale: vec.refine((scale) => scale.every((axis) => axis > 0)),
});
const placementOverride = placementTransform.extend({
  note: text.trim().min(1),
});
const compositionSlot = revisionPin.extend({
  slotId: id,
  specRequestId: id.optional(),
  placement: z
    .union([
      placementOverride,
      placementOverride.omit({ rotationEuler: true }).extend({ rotation: vec }),
    ])
    .optional(),
});
export type PlacementTransform = z.infer<typeof placementTransform>;
export type PlacementOverride = z.infer<typeof placementOverride>;
const bakedClip = z.strictObject({
  name: label,
  source: text.min(1),
  sourceHash: sha256,
});
const compositionCandidate = z.strictObject({
  id,
  parentId: id.optional(),
  parts: z.array(compositionSlot).min(1).max(100),
  game: z.strictObject({
    identity: text.min(1),
    commit: z.string().regex(/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/),
  }),
  change: text.min(1),
  reason: text.min(1),
});
const bakeInput = z.strictObject({
  path: z.string().min(1),
  tool: text.min(1),
  reachFrames: z
    .record(
      id,
      z.strictObject({
        placementId: id,
        pelvisBoneId: boneId.optional(),
        allowedReach: z
          .record(
            id,
            z.partialRecord(
              z.enum(["leftHand", "rightHand", "eyes"]),
              z.strictObject({
                metres: z.number().positive(),
                basis: text.min(1),
              }),
            ),
          )
          .optional(),
        sceneToComposition: placementTransform,
      }),
    )
    .optional(),
  clips: z.array(bakedClip).min(1).max(100),
  measurements: z
    .array(
      z.strictObject({
        id,
        basis: text.min(1),
        unit: label,
        value: z.number().finite(),
      }),
    )
    .max(100),
});
const compositionRevision = compositionCandidate.extend({
  parts: z
    .array(compositionSlot.extend({ legacySpec: legacyAssetSpec.optional() }))
    .min(1)
    .max(100),
  createdAt: z.string(),
  bake: bakeInput
    .omit({ path: true })
    .extend({
      slotRoots: z.record(id, placementTransform).optional(),
      independentRoots: z.boolean().optional(),
      file: file.extend({
        kind: z.literal("model"),
        mime: z.literal("model/gltf-binary"),
      }),
      clips: z
        .array(bakedClip.extend({ duration: z.number().positive() }))
        .min(1)
        .max(100),
    })
    .optional(),
  sharedRepinId: id.optional(),
  placementEdit: z.strictObject({ slotId: id, bakeRevisionId: id }).optional(),
});
const composition = z.strictObject({
  id,
  name: label,
  headRevisionId: id,
  revisions: z.array(compositionRevision).min(1),
});
export type CompositionRevision = z.infer<typeof compositionRevision>;
export type CompositionImpact = z.infer<typeof compositionImpact>;

const sharedImpact = z.strictObject({
  variantAssetIds: z.array(id),
  compositions: z.array(compositionImpact).optional(),
});
const sharedApproval = z.strictObject({ at: z.string(), impact: sharedImpact });
const sharedAmendment = sharedAmendmentInput.extend({
  createdAt: z.string(),
  initialImpact: sharedImpact,
  approval: sharedApproval.optional(),
  priorApprovals: z.array(sharedApproval).optional(),
});
const sharedRepin = z.strictObject({
  id,
  amendmentId: id,
  from: revisionPin,
  to: revisionPin,
  variantAssetIds: z.array(id),
  compositions: z.array(compositionRepin).optional(),
  at: z.string(),
});
export type SharedAmendment = z.infer<typeof sharedAmendment>;
export type SharedRepin = z.infer<typeof sharedRepin>;

export const asset = z
  .object({
    id,
    categoryId: id,
    name: z.string().min(1).max(160),
    purpose: text,
    spec: assetSpec.optional(),
    base: z.object({ assetId: id, revisionId: id }).strict().optional(),
  })
  .strict();
export const decision = z
  .object({
    id,
    scope: id.optional(),
    text: text.min(1),
    supersedes: id.optional(),
    createdAt: z.string(),
  })
  .strict();
export const feedback = z
  .object({
    id,
    revisionId: id,
    text: text.min(1),
    pin: pin.optional(),
    origin: z.literal("agent-review").optional(),
    resolved: z.boolean(),
    createdAt: z.string(),
  })
  .strict();
export const sceneLoomTarget = z.strictObject({
  projectId: id,
  storyboardId: id,
});
export const sceneLoomGeneration = sceneLoomTarget.extend({
  sceneId: id,
  contentRevision: z.number().int().nonnegative(),
});
const sceneLoomPin = z.strictObject({
  storyboardId: id,
  suggestionId: id,
  sceneIds: z.array(id).min(1),
  generatedFromSceneId: id,
  contentRevision: z.number().int().nonnegative(),
  assetId: id,
  revisionId: id,
});
const acceptanceEvent = z.strictObject({
  revisionId: id,
  previousRevisionId: id.optional(),
  at: z.string(),
});
const compositionHistory = z.strictObject({
  sourceProjectId: id,
  canonicalStoryboardId: id.optional(),
  revisions: z.array(revision.refine((entry) => entry.stage === "study")),
  assets: z.array(asset),
  decisions: z.array(decision),
  feedback: z.array(feedback),
  acceptance: z.array(acceptanceEvent),
  accepted: z.record(z.string(), id),
  renderSets: z.array(renderSet),
  handoffs: z.array(handoff),
});

export const project = z
  .object({
    schemaVersion: z.literal(1),
    id,
    name: z.string().min(1).max(160),
    brief: text,
    currentTask: text,
    sceneLoomProjectId: id.optional(),
    sceneLoomPins: z.array(sceneLoomPin).optional(),
    version: z.number().int().nonnegative(),
    updatedAt: z.string(),
    categories: z.array(
      z.object({ id, name: z.string().min(1).max(160) }).strict(),
    ),
    assets: z.array(asset),
    revisions: z.array(revision),
    decisions: z.array(decision),
    feedback: z.array(feedback),
    acceptance: z.array(acceptanceEvent),
    accepted: z.record(z.string(), id),
    renderSets: z.array(renderSet).default([]),
    handoffs: z.array(handoff).default([]),
    baseFamilies: z.array(familyDeclaration).optional(),
    familyReviews: z.array(familyReview).optional(),
    sharedAmendments: z.array(sharedAmendment).optional(),
    sharedRepins: z.array(sharedRepin).optional(),
    compositions: z.array(composition).optional(),
    compositionHistory: compositionHistory.optional(),
    checklistImports: z.array(approvedChecklist).optional(),
    conceptRequests: z.array(conceptRequest).optional(),
    checklistCarries: z
      .array(
        z.strictObject({
          id,
          requestId: id,
          revisionId: id,
          at: z.string(),
        }),
      )
      .optional(),
    receipts: z
      .array(
        z
          .object({
            requestId: id,
            digest: z.string(),
            version: z.number().int(),
          })
          .strict(),
      )
      .max(100),
  })
  .strict();
export type Project = z.infer<typeof project>;
export const upload = z
  .object({
    kind: z.enum(["blend", "model", "image", "recipe", "texture"]),
    path: z.string().min(1),
  })
  .strict();
export const operation = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("composition.publish"),
    compositionId: id,
    name: label.optional(),
    revision: compositionCandidate.extend({
      parts: z
        .array(
          compositionSlot.extend({ placement: placementOverride.optional() }),
        )
        .min(1)
        .max(100),
      bake: bakeInput,
    }),
  }),
  z
    .object({
      type: z.literal("category.create"),
      id,
      name: z.string().min(1).max(160),
    })
    .strict(),
  z
    .object({
      type: z.literal("asset.create"),
      asset: asset.extend({ spec: legacyAssetSpec.optional() }),
    })
    .strict(),
  z.strictObject({
    type: z.literal("checklist.import"),
    checklist: approvedChecklist,
  }),
  z.strictObject({
    type: z.literal("shared.propose"),
    amendment: sharedAmendmentInput,
  }),
  z.strictObject({
    type: z.literal("family.declare"),
    declaration: familyDeclarationInput,
  }),
  z.strictObject({
    type: z.literal("family.review"),
    observation: familyObservation,
  }),
  z
    .object({
      type: z.literal("revision.publish"),
      id,
      assetId: id,
      parentId: id.optional(),
      stage: z.enum(["sketch", "study", "model"]),
      summary: text,
      files: z.array(upload).min(1).max(30),
      toolVersions: z.record(z.string(), z.string()),
      amendmentId: id.optional(),
      conceptRequestId: id.optional(),
      fixture: z.boolean().default(false),
    })
    .strict(),
  z
    .object({
      type: z.literal("decision.add"),
      id,
      scope: id.optional(),
      text: text.min(1),
      supersedes: id.optional(),
    })
    .strict(),
  sceneLoomPin
    .omit({
      storyboardId: true,
      generatedFromSceneId: true,
      contentRevision: true,
    })
    .extend({ type: z.literal("scene-loom.pin") }),
  z.strictObject({
    type: z.literal("scene-loom.unpin"),
    storyboardId: id,
    suggestionId: id,
  }),
  z.object({ type: z.literal("task.set"), text }).strict(),
  z
    .strictObject({
      type: z.literal("asset.spec"),
      assetId: id,
      spec: legacyAssetSpec.nullable().optional(),
      fromRehearsalExport: z
        .object({ export: z.unknown(), pieceId: z.string().min(1).max(200) })
        .strict()
        .optional(),
    })
    .refine(
      (op) =>
        (op.spec !== undefined) !== (op.fromRehearsalExport !== undefined),
      {
        message: "asset.spec needs exactly one of spec or fromRehearsalExport",
      },
    ),
  z.strictObject({
    type: z.literal("finding.add"),
    id,
    revisionId: id,
    text: text.min(1),
  }),
  z.object({ type: z.literal("feedback.resolve"), id }).strict(),
]);
export const batch = z
  .object({
    requestId: id,
    expectedVersion: z.number().int().nonnegative(),
    sceneLoom: sceneLoomGeneration.optional(),
    operations: z.array(operation).min(1).max(100),
  })
  .strict();
export const review = z
  .object({
    requestId: id,
    expectedVersion: z.number().int().nonnegative(),
    action: z.discriminatedUnion("type", [
      z.strictObject({
        type: z.literal("composition.place"),
        compositionId: id,
        revisionId: id,
        slotId: id,
        placement: placementOverride,
      }),
      z.strictObject({
        type: z.literal("shared.approve"),
        amendmentId: id,
        impact: sharedImpact.optional(),
      }),
      z.strictObject({
        type: z.literal("shared.repin"),
        amendmentId: id,
        from: revisionPin,
        to: revisionPin,
        variantAssetIds: z.array(id),
        compositions: z.array(compositionImpact).optional(),
      }),
      z.strictObject({ type: z.literal("checklist.use-spec"), requestId: id }),
      z.strictObject({
        type: z.literal("checklist.carry"),
        requestId: id,
        revisionId: id,
      }),
      z.object({ type: z.literal("accept"), revisionId: id }).strict(),
      z
        .object({
          type: z.literal("feedback"),
          revisionId: id,
          text: text.min(1),
          pin: pin.optional(),
        })
        .strict(),
    ]),
  })
  .strict();
export type OwnerReviewAction = z.infer<typeof review>["action"];
export const createProject = z
  .object({
    id,
    name: z.string().min(1).max(160),
    brief: text.default(""),
    sceneLoomProjectId: id.optional(),
  })
  .strict();
