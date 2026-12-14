import type { Project, SharedAmendment } from "./schema.js";

export function sharedVariantIds(p: Project, pin: SharedAmendment["current"]) {
  return p.assets
    .filter(
      ({ base }) =>
        base?.assetId === pin.assetId && base.revisionId === pin.revisionId,
    )
    .map(({ id }) => id)
    .sort();
}

export function sameRevisionPin(
  a: SharedAmendment["current"],
  b: SharedAmendment["current"],
) {
  return a.assetId === b.assetId && a.revisionId === b.revisionId;
}

export function sharedSuccessor(p: Project, amendment: SharedAmendment) {
  return p.revisions.find(
    ({ id, assetId, parentId, stage }) =>
      id === amendment.proposedRevisionId &&
      assetId === amendment.current.assetId &&
      parentId === amendment.current.revisionId &&
      stage !== "sketch",
  );
}

export function sharedCompositionImpact(
  p: Project,
  pin: SharedAmendment["current"],
) {
  return (p.compositions ?? [])
    .flatMap((composition) => {
      const head = composition.revisions.at(-1)!;
      const slotIds = head.parts
        .filter((part) => sameRevisionPin(part, pin))
        .map(({ slotId }) => slotId)
        .sort();
      return slotIds.length
        ? [{ compositionId: composition.id, revisionId: head.id, slotIds }]
        : [];
    })
    .sort((a, b) => a.compositionId.localeCompare(b.compositionId));
}

export function sharedImpact(p: Project, pin: SharedAmendment["current"]) {
  const compositions = sharedCompositionImpact(p, pin);
  return {
    variantAssetIds: sharedVariantIds(p, pin),
    ...(compositions.length ? { compositions } : {}),
  };
}
