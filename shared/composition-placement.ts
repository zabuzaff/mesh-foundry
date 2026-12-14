import type {
  CompositionRevision,
  PlacementTransform,
  Project,
} from "./schema.js";

type Composition = NonNullable<Project["compositions"]>[number];

export function partTransform(
  part: CompositionRevision["parts"][number],
  basis: NonNullable<CompositionRevision["bake"]>,
): PlacementTransform | undefined {
  const placement = part.placement;
  if (!placement) return basis.slotRoots?.[part.slotId];
  return {
    position: placement.position,
    rotationEuler:
      "rotationEuler" in placement
        ? placement.rotationEuler
        : placement.rotation,
    scale: placement.scale,
  };
}

export function sameTransform(a: PlacementTransform, b: PlacementTransform) {
  return (
    a.position.every((value, i) => value === b.position[i]) &&
    a.rotationEuler.every((value, i) => value === b.rotationEuler[i]) &&
    a.scale.every((value, i) => value === b.scale[i])
  );
}

export function placementBasis(
  composition: Composition,
  revision: CompositionRevision,
) {
  return revision.placementEdit
    ? composition.revisions.find(
        ({ id }) => id === revision.placementEdit!.bakeRevisionId,
      )
    : revision.bake
      ? revision
      : undefined;
}

export function placementPatch(
  projectId: string,
  composition: Composition,
  revision: CompositionRevision,
) {
  const basis = placementBasis(composition, revision);
  if (!revision.placementEdit || !basis?.bake?.slotRoots) return;
  const bake = basis.bake;
  const overrides = revision.parts.flatMap((part) => {
    const previous = bake.slotRoots![part.slotId];
    const next = partTransform(part, bake)!;
    if (sameTransform(previous, next)) return [];
    return [
      {
        slot: part.slotId,
        pin: { projectId, assetId: part.assetId, revisionId: part.revisionId },
        previous,
        ...next,
      },
    ];
  });
  return {
    compositionRevisionId: revision.id,
    expectedGameCommit: revision.game.commit,
    basis: {
      compositionId: composition.id,
      bakeRevisionId: basis.id,
      bakeHash: bake.file.hash,
      units: "metres",
      up: "Y",
      rotation: "XYZ Euler radians",
    },
    overrides,
  };
}
