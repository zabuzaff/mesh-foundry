import type { AssetSpecV2, Checklist, SourceChecklist } from "./checklists.js";

export function checklistIdentity({ source }: Checklist): SourceChecklist {
  return {
    loomStoryboardId: source.storyboardId,
    sceneId: source.sceneId,
    checklistRevision: source.checklistRevision,
    digest: source.contentDigest,
  };
}

export function sameChecklistScene(a: SourceChecklist, b: SourceChecklist) {
  return a.loomStoryboardId === b.loomStoryboardId && a.sceneId === b.sceneId;
}
export function sameChecklist(a: SourceChecklist, b: SourceChecklist) {
  return (
    sameChecklistScene(a, b) &&
    a.checklistRevision === b.checklistRevision &&
    a.digest === b.digest
  );
}

export function currentChecklist(
  source: SourceChecklist,
  imports: Checklist[],
) {
  const current = imports
    .slice()
    .reverse()
    .find((entry) => sameChecklistScene(checklistIdentity(entry), source));
  return (
    current !== undefined && sameChecklist(checklistIdentity(current), source)
  );
}

export function assetLocalSpec(spec: AssetSpecV2 | undefined) {
  if (!spec) return undefined;
  return {
    dimensions: spec.dimensions,
    pivot: spec.pivot,
    clearances: spec.clearances,
    scaleReference: spec.scaleReference,
  };
}

// Compare asset-local build requirements without folding scene placements into identity.
export function matchingAssetSpec(left: AssetSpecV2, right: AssetSpecV2) {
  const normalized = (spec: AssetSpecV2) => {
    const local = assetLocalSpec(spec)!;
    return {
      ...local,
      clearances: [...local.clearances].sort((a, b) =>
        a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
      ),
    };
  };
  return JSON.stringify(normalized(left)) === JSON.stringify(normalized(right));
}
