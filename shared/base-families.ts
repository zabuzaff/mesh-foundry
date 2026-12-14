import {
  familyProperties,
  type FamilyDeclaration,
  type FamilyMeasurementValues,
  type FamilyReview,
} from "./schema.js";

const derivedKeys = new Set([
  "width",
  "height",
  "depth",
  "pivotX",
  "pivotY",
  "pivotZ",
]);
const exportNoise = 1e-6;
type Bone = FamilyMeasurementValues["bones"][string];

function matchingBone(base: Bone, candidate: Bone) {
  return (
    base.parentId === candidate.parentId &&
    Math.hypot(
      base.position[0] - candidate.position[0],
      base.position[1] - candidate.position[1],
      base.position[2] - candidate.position[2],
    ) <= exportNoise
  );
}

export function compareFamilyMeasurements(
  family: FamilyDeclaration,
  submitted: FamilyMeasurementValues,
  derived: FamilyMeasurementValues,
): FamilyReview["result"] {
  const properties: FamilyReview["result"]["properties"] = {};
  const required = new Set(family.requiredProperties);
  for (const key of familyProperties) {
    const claim = submitted.properties[key];
    const fromGlb = derivedKeys.has(key);
    const baselineValues = fromGlb ? family.derived : family.baseline;
    const candidateValues = fromGlb ? derived : submitted;
    const baseline = baselineValues.properties[key] ?? null;
    const value = candidateValues.properties[key] ?? null;
    if (!required.has(key) && claim === undefined && value === null) continue;
    const tolerance =
      baseline === null
        ? null
        : baseline === 0
          ? 0.001
          : Math.abs(baseline) * 0.02;
    const difference =
      baseline === null || value === null ? null : value - baseline;
    const delta =
      difference !== null && Number.isFinite(difference) ? difference : null;
    let verdict: NonNullable<(typeof properties)[typeof key]>["verdict"];
    if (!required.has(key)) verdict = "extra";
    else if (value === null) verdict = "missing";
    else if (
      delta === null ||
      tolerance === null ||
      (!key.startsWith("pivot") && value <= 0) ||
      (fromGlb && claim !== undefined && Math.abs(value - claim) > exportNoise)
    )
      verdict = "mismatch";
    else
      verdict =
        Math.abs(delta) <= tolerance + Math.abs(baseline!) * Number.EPSILON
          ? "pass"
          : "mismatch";
    properties[key] = {
      baseline,
      measured: value,
      delta,
      tolerance,
      verdict,
      provenance: fromGlb ? "derived" : "agent-supplied",
    };
  }
  const boneIds = new Set(family.requiredBones);
  const bones: FamilyReview["result"]["bones"] = {};
  for (const key of new Set([
    ...boneIds,
    ...Object.keys(derived.bones),
    ...Object.keys(submitted.bones),
  ])) {
    const baseBone = family.derived.bones[key];
    const bone = derived.bones[key];
    const claim = submitted.bones[key];
    let verdict: (typeof bones)[string]["verdict"];
    if (!boneIds.has(key)) verdict = "extra";
    else if (!bone) verdict = "missing";
    else if (
      !baseBone ||
      !matchingBone(baseBone, bone) ||
      (claim && !matchingBone(bone, claim))
    )
      verdict = "mismatch";
    else verdict = "pass";
    bones[key] = { verdict, provenance: "derived" };
  }
  return {
    passed:
      Object.values(properties).every(({ verdict }) => verdict === "pass") &&
      Object.values(bones).every(({ verdict }) => verdict === "pass"),
    properties,
    bones,
  };
}
