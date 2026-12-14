import { z } from "zod";

const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/);
const digest = z.string().regex(/^sha256:[a-f0-9]{64}$/);
const label = z.string().min(1).max(120);
const detail = z.string().min(1).max(2000);
const length = z.number().positive();
const vec = z.tuple([z.number(), z.number(), z.number()]);
const dimensions = z.tuple([length, length, length]);
const itemFields = { id, label };
const placementRef = { assetId: id, placementId: id };
const pinnedRevision = z.strictObject({
  projectId: id,
  assetId: id,
  revisionId: id,
});
const pivot = z.strictObject({
  anchor: z.enum(["base-center", "center", "custom"]),
  position: vec,
});
const clearance = z.strictObject({
  id,
  label,
  center: vec,
  size: dimensions,
  rotationEuler: vec,
});
const scaleReference = z.strictObject({ assetId: id, label, height: length });
const space = z.strictObject({
  ...itemFields,
  type: z.literal("space"),
  dimensions,
});
const asset = z.strictObject({
  ...itemFields,
  type: z.literal("asset"),
  assetId: id,
  name: label,
  dimensions,
  pivot,
  clearances: z.array(clearance).max(32),
  scaleReference,
  pinnedRevision: pinnedRevision.optional(),
});
const placement = z.strictObject({
  ...itemFields,
  type: z.literal("placement"),
  assetId: id,
  spaceId: id,
  position: vec,
  rotationEuler: vec,
});
const behavior = z.strictObject({
  ...itemFields,
  type: z.literal("behavior"),
  name: label,
  trigger: detail,
  pin: z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("space"), spaceId: id }),
    z.strictObject({ type: z.literal("asset"), ...placementRef }),
  ]),
  anchor: z.strictObject({ spaceId: id, position: vec, facingYaw: z.number() }),
  pose: id,
  reachTargets: z
    .array(
      z.strictObject({
        id,
        channel: z.enum(["leftHand", "rightHand", "eyes"]),
        position: vec,
      }),
    )
    .max(32),
  clearances: z
    .array(
      z
        .strictObject({
          id,
          metric: z.enum(["seatHeight", "deskUnderside"]),
          placementId: id,
          min: z.number().optional(),
          max: z.number().optional(),
        })
        .refine(
          ({ min, max }) =>
            (min !== undefined || max !== undefined) &&
            (min === undefined || max === undefined || min <= max),
        ),
    )
    .max(32),
  props: z
    .array(
      z.strictObject({ ...placementRef, action: z.enum(["hold", "touch"]) }),
    )
    .max(32),
  durationSeconds: length,
  loop: z.discriminatedUnion("mode", [
    z.strictObject({ mode: z.literal("once") }),
    z.strictObject({
      mode: z.literal("repeat"),
      count: z.number().int().positive().optional(),
      stopTrigger: detail.optional(),
    }),
  ]),
});
const characterSpec = z.strictObject({
  id,
  version: z.literal(1),
  revision: label,
  evidenceDigest: digest,
});
const checklistSource = z.strictObject({
  loomProjectId: id,
  storyboardId: id,
  sceneId: id,
  loomContentRevision: z.number().int().nonnegative(),
  draftId: z.string().regex(/^[a-f0-9]{64}$/),
  sceneRevision: z.number().int().nonnegative(),
  checklistRevision: z.number().int().positive(),
  contentDigest: digest,
});
export const approvedChecklist = z.strictObject({
  format: z.literal("scene-rehearsal-approved-checklist"),
  version: z.literal(1),
  units: z.strictObject({
    length: z.literal("meter"),
    up: z.literal("Y"),
    rotation: z.literal("euler-xyz-radians"),
  }),
  source: checklistSource,
  approval: z.strictObject({
    approvedAt: z.iso.datetime(),
    waivers: z.array(z.strictObject({ itemId: id, reason: detail })).optional(),
  }),
  characterSpec: characterSpec.optional(),
  items: z
    .array(z.discriminatedUnion("type", [space, asset, placement, behavior]))
    .max(256),
  specDigest: digest,
});

export const sourceChecklist = z.strictObject({
  loomStoryboardId: id,
  sceneId: id,
  checklistRevision: z.number().int().positive(),
  digest,
});
export const assetSpecV2 = z.strictObject({
  version: z.literal(2),
  dimensions,
  pivot,
  clearances: z.array(clearance).max(32),
  scaleReference,
  pinnedRevision: pinnedRevision.optional(),
  placements: z.array(placement),
  behaviors: z.array(behavior),
  spaces: z.array(space),
  scenePlacements: z.array(placement),
  characterSpec: characterSpec.optional(),
  sourceChecklist,
});
export const conceptRequest = z.strictObject({
  id,
  assetId: id,
  itemId: id,
  spec: assetSpecV2,
  sourceChecklist,
});
export type Checklist = z.infer<typeof approvedChecklist>;
export type ConceptRequest = z.infer<typeof conceptRequest>;
export type SourceChecklist = z.infer<typeof sourceChecklist>;
export type AssetSpecV2 = z.infer<typeof assetSpecV2>;
