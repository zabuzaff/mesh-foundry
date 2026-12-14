import { useState } from "react";
import { Box3, Euler, Matrix4, Quaternion, Vector3 } from "three";
import { partTransform, sameTransform } from "../shared/composition-placement";
import type {
  CompositionRevision,
  PlacementOverride,
  PlacementTransform,
  Project,
} from "../shared/schema";
import { StudioSelect } from "./Select";

const axisNames = ["x", "y", "z"] as const;
const reachLabels = {
  leftHand: "Left hand",
  rightHand: "Right hand",
  eyes: "Eyes",
};

function clearanceVerdict(zone: Box3, others: (Box3 | undefined)[]) {
  let closest = Infinity;
  for (const other of others) {
    if (!other) continue;
    const axes = axisNames.map((axis) =>
      Math.max(
        zone.min[axis] - other.max[axis],
        other.min[axis] - zone.max[axis],
      ),
    );
    const separation = Math.max(...axes);
    const distance =
      separation > 0
        ? Math.hypot(...axes.map((gap) => Math.max(gap, 0)))
        : separation;
    if (!Number.isFinite(distance)) return "Unknown";
    closest = Math.min(closest, distance);
  }
  if (closest < 0)
    return `Fail · move bounds at least ${(-closest).toFixed(3)} m apart`;
  if (closest === 0) return "Fail · bounds touch the zone";
  if (!others.length || others.some((other) => !other)) return "Unknown";
  return `Pass · nearest bounds are ${closest.toFixed(3)} m away`;
}

export type GizmoMode = "translate" | "rotate" | "scale";

export function transformMatrix(transform: PlacementTransform) {
  return new Matrix4().compose(
    new Vector3(...transform.position),
    new Quaternion().setFromEuler(new Euler(...transform.rotationEuler, "XYZ")),
    new Vector3(...transform.scale),
  );
}

export function PlacementEditor({
  revision,
  project,
  basis,
  slot,
  onSlot,
  draft,
  saved,
  bounds,
  onDraft,
  mode,
  onMode,
  busy,
  onSave,
}: {
  revision: CompositionRevision;
  project: Project;
  basis: NonNullable<CompositionRevision["bake"]>;
  slot: string;
  onSlot: (slot: string) => void;
  draft: PlacementTransform;
  saved: Record<string, PlacementTransform>;
  bounds?: Map<string, Box3>;
  onDraft: (draft: PlacementTransform) => void;
  mode: GizmoMode;
  onMode: (mode: GizmoMode) => void;
  busy: boolean;
  onSave: (placement: PlacementOverride) => void;
}) {
  const [note, setNote] = useState("");
  const part = revision.parts.find(({ slotId }) => slotId === slot)!;
  const current = partTransform(part, basis)!;
  const spec = project.conceptRequests?.find(
    ({ id }) => id === part.specRequestId,
  )?.spec;
  const reachFrame =
    basis.reachFrames && Object.hasOwn(basis.reachFrames, slot)
      ? basis.reachFrames[slot]
      : undefined;
  const pelvis =
    reachFrame &&
    [
      ...(project.baseFamilies ?? [])
        .filter(({ base }) => base.revisionId === part.revisionId)
        .map(({ derived }) => derived.bones),
      ...(project.familyReviews ?? [])
        .filter(({ candidate }) => candidate.revisionId === part.revisionId)
        .map(({ derived }) => derived.bones),
    ]
      .map((bones) =>
        Object.entries(bones).filter(([id]) =>
          reachFrame.pelvisBoneId
            ? id === reachFrame.pelvisBoneId
            : id.toLowerCase() === "pelvis",
        ),
      )
      .find((matches) => matches.length === 1)?.[0][1];
  const origin = pelvis
    ? new Vector3(...pelvis.position).applyMatrix4(transformMatrix(draft))
    : undefined;
  const targets =
    reachFrame &&
    spec?.behaviors
      .filter(
        ({ pin }) =>
          pin.type === "asset" &&
          pin.assetId === part.assetId &&
          pin.placementId === reachFrame.placementId,
      )
      .flatMap((behavior) =>
        behavior.reachTargets.map((target) => ({ behavior, target })),
      );
  const reachMatrix =
    reachFrame && transformMatrix(reachFrame.sceneToComposition);
  const volumes = spec?.clearances;
  const otherBounds = revision.parts
    .filter(({ slotId }) => slotId !== slot)
    .map(({ slotId }) =>
      bounds?.get(slotId)?.clone().applyMatrix4(transformMatrix(saved[slotId])),
    );
  const valid =
    draft.scale.every((x) => x > 0) &&
    [...draft.position, ...draft.rotationEuler, ...draft.scale].every(
      Number.isFinite,
    );
  const change = !sameTransform(current, draft);
  function commit(transform: PlacementTransform) {
    onSave({
      ...transform,
      note: note.trim() || "Adjust composition placement",
    });
  }

  return (
    <section
      className="composition-inspector-section placement-editor"
      aria-label="Edit placement"
    >
      <h2>Placement</h2>
      <StudioSelect
        label="Placement slot"
        value={slot}
        onChange={onSlot}
        options={revision.parts.map(({ slotId }) => ({
          value: slotId,
          label: slotId,
        }))}
      />
      {basis.independentRoots && (
        <div className="placement-modes">
          {(["translate", "rotate", "scale"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              disabled={busy}
              onClick={() => onMode(value)}
            >
              {{ translate: "Move", rotate: "Rotate", scale: "Scale" }[value]}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (valid && change && !busy) commit(draft);
        }}
      >
        {(["position", "rotationEuler", "scale"] as const).map((key) => (
          <fieldset key={key} disabled={busy}>
            <legend>
              {
                {
                  position: "Position (m)",
                  rotationEuler: "Rotation (degrees)",
                  scale: "Scale",
                }[key]
              }
            </legend>
            <div className="placement-axes">
              {(["X", "Y", "Z"] as const).map((axis, index) => (
                <label key={axis}>
                  {axis}
                  <input
                    type="number"
                    step="any"
                    required
                    value={
                      Number.isFinite(draft[key][index])
                        ? Number(
                            (
                              draft[key][index] *
                              (key === "rotationEuler" ? 180 / Math.PI : 1)
                            ).toPrecision(12),
                          )
                        : ""
                    }
                    onChange={(event) => {
                      const vector = [...draft[key]];
                      vector[index] =
                        event.currentTarget.valueAsNumber *
                        (key === "rotationEuler" ? Math.PI / 180 : 1);
                      onDraft({ ...draft, [key]: vector });
                    }}
                  />
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <label className="placement-note">
          Note
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Optional for numeric edits"
            maxLength={4000}
          />
        </label>
        <button disabled={!valid || !change || busy}>Save placement</button>
      </form>
      <h3>Live placement estimates</h3>
      <dl className="composition-facts">
        {valid && origin && reachMatrix && targets?.length ? (
          targets.map(({ behavior, target }) => {
            const point = new Vector3(...target.position).applyMatrix4(
              reachMatrix,
            );
            const distance = origin.distanceTo(point);
            const limits = reachFrame?.allowedReach;
            const limit =
              limits && Object.hasOwn(limits, behavior.id)
                ? limits[behavior.id][target.channel]
                : undefined;
            const localDistance = point
              .applyMatrix4(transformMatrix(draft).invert())
              .distanceTo(new Vector3(...pelvis!.position));
            const allowed =
              limit &&
              (localDistance > 1e-12
                ? limit.metres * (distance / localDistance)
                : limit.metres);
            const measured =
              Number.isFinite(distance) && Number.isFinite(localDistance);
            const verdict =
              measured && limit
                ? localDistance <= limit.metres
                  ? "Pass"
                  : "Fail"
                : "Unknown";
            return (
              <div key={behavior.id + "/" + target.id}>
                <dt>
                  {behavior.name} · {reachLabels[target.channel]}
                </dt>
                <dd>
                  {verdict}
                  {measured && ` · ${distance.toFixed(3)} m to target`}
                  {measured &&
                    (allowed !== undefined && Number.isFinite(allowed)
                      ? ` · ${allowed.toFixed(3)} m allowed`
                      : " · no measured limit")}
                  {limit && (
                    <small className="placement-basis">{limit.basis}</small>
                  )}
                </dd>
              </div>
            );
          })
        ) : (
          <>
            <dt>Reach</dt>
            <dd>Unknown</dd>
          </>
        )}
        {valid && volumes?.length ? (
          volumes.map((volume) => {
            const half = new Vector3(...volume.size).multiplyScalar(0.5);
            const local = transformMatrix({
              position: volume.center,
              rotationEuler: volume.rotationEuler,
              scale: [1, 1, 1],
            });
            const box = new Box3(half.clone().negate(), half).applyMatrix4(
              transformMatrix(draft).multiply(local),
            );
            return (
              <div key={volume.id}>
                <dt>{volume.label} clearance</dt>
                <dd>{clearanceVerdict(box, otherBounds)}</dd>
              </div>
            );
          })
        ) : (
          <>
            <dt>Clearance</dt>
            <dd>Unknown</dd>
          </>
        )}
      </dl>
      <p>
        Reach estimates use a measured radius. Clearance uses rest-pose bounds.
        Clip sweep evidence is recorded separately.
      </p>
    </section>
  );
}
