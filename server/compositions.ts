import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import {
  partTransform,
  sameTransform,
} from "../shared/composition-placement.js";
import { isDeepStrictEqual } from "node:util";
import type {
  CompositionImpact,
  CompositionRevision,
  Project,
  PlacementTransform,
} from "../shared/schema.js";
import { sameRevisionPin } from "../shared/shared-revisions.js";
import { hash, inspectBytes } from "./files.js";

type Composition = NonNullable<Project["compositions"]>[number];
type Bake = NonNullable<CompositionRevision["bake"]>;
type Pin = CompositionRevision["parts"][number];

function matrixOf(transform: PlacementTransform) {
  return new Matrix4().compose(
    new Vector3(...transform.position),
    new Quaternion().setFromEuler(new Euler(...transform.rotationEuler, "XYZ")),
    new Vector3(...transform.scale),
  );
}

export function repinnedParts(
  parts: CompositionRevision["parts"],
  from: Pick<Pin, "assetId" | "revisionId">,
  to: Pick<Pin, "assetId" | "revisionId">,
  slotIds: string[],
) {
  const affected = parts
    .filter((part) => sameRevisionPin(part, from))
    .map(({ slotId }) => slotId)
    .sort();
  if (!affected.length || !isDeepStrictEqual(affected, [...slotIds].sort()))
    throw Error("Invalid composition repin slots");
  return parts.map((part) =>
    sameRevisionPin(part, from) ? { ...part, ...to } : part,
  );
}

export function validateCompositionImpact(
  compositions: Map<string, Composition>,
  impact: CompositionImpact[],
  pin: Pick<Pin, "assetId" | "revisionId">,
) {
  if (
    new Set(impact.map(({ compositionId }) => compositionId)).size !==
    impact.length
  )
    throw Error("Duplicate composition in shared impact");
  for (const entry of impact) {
    const revision = compositions
      .get(entry.compositionId)
      ?.revisions.find(({ id }) => id === entry.revisionId);
    if (!revision) throw Error("Shared impact must pin a composition revision");
    repinnedParts(revision.parts, pin, pin, entry.slotIds);
  }
}

export function validateCompositions(p: Project) {
  const compositions = new Map(
    (p.compositions ?? []).map((entry) => [entry.id, entry]),
  );
  if (compositions.size !== (p.compositions ?? []).length)
    throw Error("Duplicate composition ID");
  const requests = new Map(
    p.conceptRequests?.map((entry) => [entry.id, entry]),
  );
  const revisions = new Map(p.revisions.map((entry) => [entry.id, entry]));
  const repinRevisions = new Map<string, Set<string>>();
  for (const composition of compositions.values()) {
    let parent: CompositionRevision | undefined;
    const seen = new Set<string>();
    for (const revision of composition.revisions) {
      if (seen.has(revision.id) || revision.parentId !== parent?.id)
        throw Error("Composition history must form a single revision chain");
      seen.add(revision.id);
      if (parent && revision.game.identity !== parent.game.identity)
        throw Error("Composition game identity is immutable");
      const slots = new Set<string>();
      for (const part of revision.parts) {
        const assetRevision = revisions.get(part.revisionId);
        if (
          slots.has(part.slotId) ||
          assetRevision?.assetId !== part.assetId ||
          assetRevision.stage === "sketch" ||
          assetRevision.files.filter(({ kind }) => kind === "model").length !==
            1
        )
          throw Error(
            "Composition slots must uniquely pin exact 3D asset revisions",
          );
        slots.add(part.slotId);
        if (
          (part.specRequestId &&
            (part.legacySpec ||
              requests.get(part.specRequestId)?.assetId !== part.assetId)) ||
          (!revision.sharedRepinId &&
            assetRevision.conceptRequestId &&
            !part.specRequestId)
        )
          throw Error(
            "Composition spec must pin an imported request for the slot asset",
          );
      }
      for (const [slot, frame] of Object.entries(
        revision.bake?.reachFrames ?? {},
      )) {
        const part = revision.parts.find(({ slotId }) => slotId === slot);
        const request = part?.specRequestId && requests.get(part.specRequestId);
        if (
          !request ||
          !request.spec.placements.some(({ id }) => id === frame.placementId)
        )
          throw Error(
            "Reach frame must identify the slot's exact checklist placement",
          );
        for (const [behaviorId, channels] of Object.entries(
          frame.allowedReach ?? {},
        )) {
          const behavior = request.spec.behaviors.find(
            ({ id, pin }) =>
              id === behaviorId &&
              pin.type === "asset" &&
              pin.placementId === frame.placementId,
          );
          if (
            !behavior ||
            !Object.keys(channels).every((channel) =>
              behavior.reachTargets.some(
                (target) => target.channel === channel,
              ),
            )
          )
            throw Error(
              "Allowed reach must pin a checklist behavior and target channel in the slot placement",
            );
        }
      }
      if (revision.placementEdit) {
        const { slotId, bakeRevisionId } = revision.placementEdit;
        const basis = composition.revisions.find(
          ({ id }) => id === bakeRevisionId,
        );
        const bake = basis?.bake;
        const part = revision.parts.find((entry) => entry.slotId === slotId);
        const previous = parent?.parts.find((entry) => entry.slotId === slotId);
        if (
          !parent ||
          !previous ||
          !part?.placement ||
          !("rotationEuler" in part.placement) ||
          revision.sharedRepinId ||
          !bake?.slotRoots ||
          bakeRevisionId !==
            (parent.placementEdit?.bakeRevisionId ?? parent.id) ||
          !isDeepStrictEqual(revision.game, parent.game) ||
          !isDeepStrictEqual(
            revision.parts,
            parent.parts.map((entry) =>
              entry.slotId === slotId
                ? { ...entry, placement: part.placement }
                : entry,
            ),
          ) ||
          sameTransform(partTransform(previous, bake)!, part.placement) ||
          !isDeepStrictEqual(
            revision.bake,
            bake.independentRoots ? bake : undefined,
          )
        )
          throw Error("Invalid composition placement revision");
      } else if (revision.sharedRepinId) {
        const event = p.sharedRepins?.find(
          ({ id }) => id === revision.sharedRepinId,
        );
        const target = event?.compositions?.find(
          ({ compositionId }) => compositionId === composition.id,
        );
        if (
          !event ||
          !target ||
          !parent ||
          revision.bake ||
          target.revisionId !== parent.id ||
          target.successorRevisionId !== revision.id ||
          !isDeepStrictEqual(revision.game, parent.game) ||
          !isDeepStrictEqual(
            revision.parts,
            repinnedParts(parent.parts, event.from, event.to, target.slotIds),
          )
        )
          throw Error("Invalid composition shared repin revision");
        const verified = repinRevisions.get(event.id) ?? new Set<string>();
        verified.add(composition.id);
        repinRevisions.set(event.id, verified);
      } else {
        const bake = revision.bake;
        if (
          bake?.slotRoots &&
          (Object.keys(bake.slotRoots).length !== slots.size ||
            ![...slots].every((slot) => Object.hasOwn(bake.slotRoots!, slot)))
        )
          throw Error("Bake slot roots must match the revision pins");
        if (bake?.slotRoots)
          for (const part of revision.parts) {
            if (!part.placement) continue;
            const baked = matrixOf(bake.slotRoots[part.slotId]).elements;
            const declared = matrixOf(partTransform(part, bake)!).elements;
            if (baked.some((value, i) => Math.abs(value - declared[i]) > 1e-6))
              throw Error(
                "Published placement must match the decoded slot root",
              );
          }
        if (
          !bake ||
          new Set(bake.clips.map(({ name }) => name)).size !==
            bake.clips.length ||
          new Set(bake.measurements.map(({ id }) => id)).size !==
            bake.measurements.length
        )
          throw Error(
            "Composition bake requires unique clips and measurement IDs",
          );
        if (
          parent &&
          !isDeepStrictEqual(
            revision.parts
              .map(({ slotId, assetId, revisionId }) => ({
                slotId,
                assetId,
                revisionId,
              }))
              .sort((a, b) => a.slotId.localeCompare(b.slotId)),
            parent.parts
              .map(({ slotId, assetId, revisionId }) => ({
                slotId,
                assetId,
                revisionId,
              }))
              .sort((a, b) => a.slotId.localeCompare(b.slotId)),
          )
        )
          throw Error(
            "Composition publication must keep the head's exact part pins",
          );
      }
      parent = revision;
    }
    if (composition.headRevisionId !== parent?.id)
      throw Error("Composition head must reference the latest revision");
  }
  for (const amendment of p.sharedAmendments ?? []) {
    for (const impact of [
      amendment.initialImpact,
      amendment.approval?.impact,
      ...(amendment.priorApprovals ?? []).map(({ impact }) => impact),
    ])
      validateCompositionImpact(
        compositions,
        impact?.compositions ?? [],
        amendment.current,
      );
  }
  for (const event of p.sharedRepins ?? []) {
    const impact = event.compositions ?? [];
    validateCompositionImpact(compositions, impact, event.from);
    if (
      (!event.variantAssetIds.length && !impact.length) ||
      impact.length !== (repinRevisions.get(event.id)?.size ?? 0)
    )
      throw Error("Shared repin must record each dependent's successor");
  }
}

export function compositionBakes(p: Project) {
  return (p.compositions ?? []).flatMap(({ revisions }) =>
    revisions.flatMap(({ bake }) => (bake ? [bake] : [])),
  );
}

export async function verifyCompositionBake(bake: Bake, bytes: Buffer) {
  if (bytes.length !== bake.file.size || hash(bytes) !== bake.file.hash)
    throw Error("Composition bake hash or size mismatch");
  const actual = await inspectBytes("model", bytes);
  const reported = bake.clips.map(({ name, duration }) => ({ name, duration }));
  if (
    bake.slotRoots &&
    !isDeepStrictEqual(inspectSlotRoots(bytes, Object.keys(bake.slotRoots)), {
      slotRoots: bake.slotRoots,
      independentRoots: bake.independentRoots,
    })
  )
    throw Error("Composition bake slot mapping mismatch");
  if (!isDeepStrictEqual(actual.clips, reported))
    throw Error("Composition bake clip metadata mismatch");
}

export function inspectSlotRoots(bytes: Buffer, slotIds: string[]) {
  const doc = JSON.parse(
    bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)),
  );
  const roots: number[] = doc.scenes[doc.scene ?? 0]?.nodes ?? [];
  const names = roots.map((index) => doc.nodes[index].name);
  if (
    names.length !== slotIds.length ||
    new Set(names).size !== names.length ||
    !slotIds.every((id) => names.includes(id))
  )
    throw Error(
      "Bake requires one scene root named exactly for each composition slot",
    );

  const owners = new Map<number, number>();
  function visit(index: number, root: number) {
    owners.set(index, root);
    for (const child of doc.nodes[index].children ?? []) visit(child, root);
  }
  for (const root of roots) visit(root, root);
  const independentRoots = [...owners].every(([index, root]) => {
    const skin = doc.skins?.[doc.nodes[index].skin];
    return (
      !skin || skin.joints.every((joint: number) => owners.get(joint) === root)
    );
  });
  const slotRoots = Object.fromEntries(
    roots.map((index) => {
      const node = doc.nodes[index];
      const position = new Vector3(...(node.translation ?? [0, 0, 0]));
      const rotation = new Quaternion(...(node.rotation ?? [0, 0, 0, 1]));
      const scale = new Vector3(...(node.scale ?? [1, 1, 1]));
      if (node.matrix) {
        const matrix = new Matrix4().fromArray(node.matrix);
        matrix.decompose(position, rotation, scale);
        const recomposed = new Matrix4().compose(position, rotation, scale);
        if (
          matrix.elements.some(
            (value, i) => Math.abs(value - recomposed.elements[i]) > 1e-6,
          )
        )
          throw Error("Composition slot roots need decomposable transforms");
      }
      if (scale.toArray().some((value) => value <= 0))
        throw Error("Composition slot roots need positive scale");
      const euler = new Euler().setFromQuaternion(rotation, "XYZ");
      return [
        node.name,
        {
          position: position.toArray().map((value) => value || 0),
          rotationEuler: [euler.x || 0, euler.y || 0, euler.z || 0],
          scale: scale.toArray().map((value) => value || 0),
        },
      ];
    }),
  );
  return { slotRoots, independentRoots };
}
