import { createHash } from "node:crypto";
import { checklistIdentity } from "../shared/checklist-identity.js";
import {
  approvedChecklist,
  type Checklist,
  type ConceptRequest,
} from "../shared/checklists.js";

export function canonicalChecklistJson(value: unknown): string {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  )
    return JSON.stringify(value);
  if (Array.isArray(value))
    return "[" + value.map(canonicalChecklistJson).join(",") + "]";
  if (
    typeof value === "object" &&
    value &&
    Object.getPrototypeOf(value) === Object.prototype
  )
    return (
      "{" +
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(
          ([key, entry]) =>
            JSON.stringify(key) + ":" + canonicalChecklistJson(entry),
        )
        .join(",") +
      "}"
    );
  throw Error("Value is not finite JSON");
}

export const checklistDigest = (value: unknown) =>
  "sha256:" +
  createHash("sha256").update(canonicalChecklistJson(value)).digest("hex");

export function verifiedChecklist(input: unknown): Checklist {
  const parsed = approvedChecklist.parse(input);
  const { specDigest, ...body } = parsed;
  if (checklistDigest(body) !== specDigest)
    throw Error("Approved checklist specDigest mismatch");
  const assets = body.items.filter((item) => item.type === "asset");
  const spaces = body.items.filter((item) => item.type === "space");
  const placements = body.items.filter((item) => item.type === "placement");
  const behaviors = body.items.filter((item) => item.type === "behavior");
  const unique = (ids: string[]) => new Set(ids).size === ids.length;
  if (
    !unique(body.items.map(({ id }) => id)) ||
    !unique(assets.map(({ assetId }) => assetId))
  )
    throw Error("Checklist item and project asset IDs must be unique");
  const hasSpace = (id: string) => spaces.some((item) => item.id === id);
  for (const item of assets) {
    if (item.pinnedRevision && item.pinnedRevision.assetId !== item.assetId)
      throw Error("Checklist pin must identify its asset");
    if (!unique(item.clearances.map(({ id }) => id)))
      throw Error("Duplicate asset clearance ID");
  }
  for (const item of placements)
    if (
      !hasSpace(item.spaceId) ||
      !assets.some(({ assetId }) => assetId === item.assetId)
    )
      throw Error("Placement requires a selected asset and space");
  if (Boolean(behaviors.length) !== Boolean(body.characterSpec))
    throw Error(
      "Character evidence is required exactly when behavior is selected",
    );
  for (const item of behaviors) {
    const inSpace = (id: string, assetId?: string) =>
      placements.some(
        (placed) =>
          placed.id === id &&
          placed.spaceId === item.anchor.spaceId &&
          (!assetId || placed.assetId === assetId),
      );
    const pin = item.pin;
    if (
      !hasSpace(item.anchor.spaceId) ||
      (pin.type === "space"
        ? pin.spaceId !== item.anchor.spaceId
        : !inSpace(pin.placementId, pin.assetId)) ||
      item.props.some(
        ({ placementId, assetId }) => !inSpace(placementId, assetId),
      ) ||
      item.clearances.some(({ placementId }) => !inSpace(placementId)) ||
      !unique(item.reachTargets.map(({ id }) => id)) ||
      !unique(item.clearances.map(({ id }) => id))
    )
      throw Error(
        "Behavior requires selected references and unique check IDs in its space",
      );
  }
  const waivers = body.approval.waivers ?? [];
  if (
    !unique(waivers.map(({ itemId }) => itemId)) ||
    waivers.some(({ itemId }) => !behaviors.some(({ id }) => id === itemId))
  )
    throw Error("Checklist waivers must identify selected behaviors");
  return parsed;
}

export function checklistRequests(checklist: Checklist): ConceptRequest[] {
  const sourceChecklist = checklistIdentity(checklist);
  const placements = checklist.items.filter(
    (item) => item.type === "placement",
  );
  const spaces = checklist.items.filter((item) => item.type === "space");
  return checklist.items
    .filter((item) => item.type === "asset")
    .map((item) => {
      const ownPlacements = placements.filter(
        ({ assetId }) => assetId === item.assetId,
      );
      const ownIds = new Set(ownPlacements.map(({ id }) => id));
      const behaviors = checklist.items
        .filter((entry) => entry.type === "behavior")
        .filter(
          (entry) =>
            (entry.pin.type === "asset" &&
              entry.pin.assetId === item.assetId) ||
            entry.props.some(({ assetId }) => assetId === item.assetId) ||
            entry.clearances.some(({ placementId }) => ownIds.has(placementId)),
        );
      const linkedIds = new Set(
        behaviors.flatMap((entry) => [
          ...(entry.pin.type === "asset" ? [entry.pin.placementId] : []),
          ...entry.props.map(({ placementId }) => placementId),
          ...entry.clearances.map(({ placementId }) => placementId),
        ]),
      );
      const spaceIds = new Set([
        ...ownPlacements.map(({ spaceId }) => spaceId),
        ...behaviors.map(({ anchor }) => anchor.spaceId),
      ]);
      return {
        id:
          "concept-" +
          checklistDigest({ sourceChecklist, itemId: item.id }).slice(7),
        assetId: item.assetId,
        itemId: item.id,
        sourceChecklist,
        spec: {
          version: 2,
          dimensions: item.dimensions,
          pivot: item.pivot,
          clearances: item.clearances,
          scaleReference: item.scaleReference,
          ...(item.pinnedRevision
            ? { pinnedRevision: item.pinnedRevision }
            : {}),
          placements: ownPlacements,
          behaviors,
          spaces: spaces.filter(({ id }) => spaceIds.has(id)),
          scenePlacements: placements.filter(
            ({ id }) => linkedIds.has(id) && !ownIds.has(id),
          ),
          ...(behaviors.length && checklist.characterSpec
            ? { characterSpec: checklist.characterSpec }
            : {}),
          sourceChecklist,
        },
      };
    });
}

export async function readCurrentChecklist(
  checklist: Checklist,
  origin: string | undefined,
) {
  if (!origin || !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(origin))
    throw Error(
      "Configure a loopback SCENE_REHEARSAL_URL to verify approved checklists",
    );
  const query = new URLSearchParams({
    scene: checklist.source.draftId,
    expect: checklist.source.contentDigest,
  });
  const response = await fetch(origin + "/api/spec?" + query, {
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    cache: "no-store",
  });
  if (!response.ok)
    throw Error("Rehearsal checklist is stale, unapproved, or unavailable");
  const current = verifiedChecklist(await response.json());
  if (current.specDigest !== checklist.specDigest)
    throw Error(
      "Current Rehearsal export differs from the submitted checklist",
    );
}
