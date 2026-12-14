import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { legacyFixture } from "../scripts/legacy-fixture.js";
import { extractFamilyMeasurements } from "../server/family-measurements.js";
import { compareFamilyMeasurements } from "../shared/base-families.js";
import { Store } from "../server/store.js";

test("base family reports are computed from exact revision evidence and survive portable import", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mesh-foundry-family-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new Store(join(root, "original"));
  const copy = new Store(join(root, "copy"));
  await store.init();
  await copy.init();

  const fixture = await legacyFixture("game", "Game", "people", "base", [
    {
      id: "base-r1",
      stage: "model",
      files: [
        { kind: "model", path: resolve("artifacts/authoring-proof/human.glb") },
        {
          kind: "blend",
          path: resolve("artifacts/authoring-proof/human.blend"),
        },
      ],
    },
  ]);
  const base = { assetId: "base", revisionId: "base-r1" };
  const candidate = { assetId: "variant", revisionId: "variant-r1" };
  const baseRevision = fixture.project.revisions[0];
  fixture.project.assets.push({
    ...fixture.project.assets[0],
    id: candidate.assetId,
    base,
  });
  fixture.project.revisions.push({
    ...baseRevision,
    id: candidate.revisionId,
    assetId: candidate.assetId,
  });
  await store.importBundle(fixture);
  const sourceHash = baseRevision.files.find(
    ({ kind }) => kind === "model",
  )!.hash;
  const baseline = { sourceHash, properties: { pelvisHeight: 1 }, bones: {} };
  const derived = await extractFamilyMeasurements(
    Buffer.from(fixture.blobs[sourceHash], "base64"),
    {
      requiredProperties: ["height", "pivotX"],
      requiredBones: ["discover-names"],
    },
  );
  assert.equal(Object.keys(derived.bones).length, 14);
  const declaration = {
    id: "humans",
    revisionId: "humans-r1",
    name: "Humans",
    base,
    basis: {
      version: 1,
      space: "asset-local-y-up-metres",
      method: "Fixture landmarks",
    },
    requiredProperties: ["height", "pelvisHeight", "pivotX"],
    requiredBones: Object.keys(derived.bones),
    baseline,
  };
  const observation = {
    id: "pass",
    familyRevisionId: declaration.revisionId,
    candidate,
    measurements: { ...baseline, properties: { pelvisHeight: 1.02 } },
  };
  const fail = {
    ...observation,
    id: "fail",
    measurements: {
      ...baseline,
      properties: { height: derived.properties.height! + 0.001, width: 1 },
      bones: { hand: { parentId: null, position: [0, 1, 0] } },
    },
  };
  const input = (
    requestId: string,
    expectedVersion: number,
    operations: unknown[],
  ) => store.apply("game", { requestId, expectedVersion, operations });
  await assert.rejects(
    input("bad-base", 0, [
      {
        type: "family.declare",
        declaration: { ...declaration, requiredProperties: ["depth"] },
      },
    ]),
    /exactly the required measurements/,
  );
  await input("family-and-reviews", 0, [
    { type: "family.declare", declaration },
    { type: "family.review", observation },
    { type: "family.review", observation: fail },
  ]);
  const project = await store.read("game");
  const [passed, failed] = project.familyReviews!;
  assert.equal(passed.result.passed, true);
  assert.equal(failed.result.passed, false);
  assert.equal(failed.result.properties.height?.verdict, "mismatch");
  assert.equal(failed.result.properties.pelvisHeight?.verdict, "missing");
  assert.equal(
    failed.result.properties.height?.measured,
    derived.properties.height,
  );
  assert.equal(failed.result.properties.height?.provenance, "derived");
  assert.equal(
    failed.result.properties.pelvisHeight?.provenance,
    "agent-supplied",
  );
  assert.equal(passed.result.properties.pivotX?.verdict, "pass");
  assert.equal(failed.result.properties.width?.verdict, "extra");
  assert.deepEqual(failed.result.bones.hand, {
    verdict: "extra",
    provenance: "derived",
  });

  const family = project.baseFamilies![0];
  const name = family.requiredBones[0];
  const bone = derived.bones[name];
  const shiftedBone = (metres: number) => ({
    ...derived,
    bones: {
      ...derived.bones,
      [name]: {
        ...bone,
        position: [
          bone.position[0] + metres,
          bone.position[1],
          bone.position[2],
        ] as [number, number, number],
      },
    },
  });
  assert.equal(
    compareFamilyMeasurements(
      family,
      observation.measurements,
      shiftedBone(0.9e-6),
    ).passed,
    true,
  );
  assert.equal(
    compareFamilyMeasurements(
      family,
      observation.measurements,
      shiftedBone(1.1e-6),
    ).bones[name].verdict,
    "mismatch",
  );

  const sceneJson = Buffer.from(
    JSON.stringify({
      asset: { version: "2.0" },
      scenes: [{ nodes: [0] }],
      nodes: [{}],
    }),
  );
  const chunkLength = Math.ceil(sceneJson.length / 4) * 4;
  const noSkin = Buffer.alloc(20 + chunkLength, 0x20);
  noSkin.writeUInt32LE(0x46546c67, 0);
  noSkin.writeUInt32LE(2, 4);
  noSkin.writeUInt32LE(noSkin.length, 8);
  noSkin.writeUInt32LE(chunkLength, 12);
  noSkin.writeUInt32LE(0x4e4f534a, 16);
  sceneJson.copy(noSkin, 20);
  const unskinned = await extractFamilyMeasurements(noSkin, {
    ...family,
    requiredProperties: [],
  });
  assert.equal(
    compareFamilyMeasurements(
      family,
      { ...observation.measurements, bones: derived.bones },
      unskinned,
    ).bones[name].verdict,
    "missing",
  );

  await assert.rejects(
    input("bad-source", 1, [
      {
        type: "family.review",
        observation: {
          ...observation,
          id: "bad-source",
          measurements: { ...baseline, sourceHash: "0".repeat(64) },
        },
      },
    ]),
    /Measurement source must match/,
  );
  const bundle = await store.bundle("game");
  const mislabeled = structuredClone(bundle);
  mislabeled.project.familyReviews![0].result.properties.height!.provenance =
    "agent-supplied";
  await assert.rejects(
    copy.importBundle(mislabeled),
    /Stored family review does not match/,
  );
  const forged = structuredClone(bundle);
  forged.project.baseFamilies![0].derived.properties.height! += 0.01;
  for (const report of forged.project.familyReviews!)
    report.result = compareFamilyMeasurements(
      forged.project.baseFamilies![0],
      report.measurements,
      report.derived,
    );
  await assert.rejects(
    copy.importBundle(forged),
    /baseline differs from the pinned GLB/,
  );
  await copy.importBundle(bundle);
  assert.deepEqual(
    (await copy.read("game")).familyReviews,
    project.familyReviews,
  );

  // Reserve and approve a precise change before the successor enters the library.
  const changed = { assetId: base.assetId, revisionId: "base-r2" };
  const amendment = {
    id: "amendment",
    current: base,
    proposedRevisionId: changed.revisionId,
    invariantChange: "Adjust pelvis height",
    rationale: "Improve seated fit",
  };
  const publish = {
    type: "revision.publish",
    id: changed.revisionId,
    assetId: base.assetId,
    parentId: base.revisionId,
    stage: "model",
    summary: "New shared base",
    amendmentId: amendment.id,
    files: [
      { kind: "model", path: resolve("artifacts/authoring-proof/human.glb") },
      { kind: "blend", path: resolve("artifacts/authoring-proof/human.blend") },
    ],
    toolVersions: {},
  };
  await assert.rejects(
    input("bypass", 1, [{ ...publish, amendmentId: undefined }]),
    /requires owner approval/,
  );
  await input("propose", 1, [{ type: "shared.propose", amendment }]);
  await assert.rejects(
    input("premature", 2, [publish]),
    /requires owner approval/,
  );
  const ownerAction = (
    requestId: string,
    expectedVersion: number,
    action: unknown,
  ) => store.apply("game", { requestId, expectedVersion, action }, true);
  const approve = { type: "shared.approve", amendmentId: amendment.id };
  await assert.rejects(
    store.apply("game", {
      requestId: "agent",
      expectedVersion: 2,
      action: approve,
    }),
  );
  await ownerAction("approve", 2, approve);
  await input(
    "new-variants",
    3,
    ["variant-two", "variant-three"].map((id) => ({
      type: "asset.create",
      asset: { id, name: id, categoryId: "people", purpose: "", base },
    })),
  );
  await assert.rejects(input("stale-impact", 4, [publish]), /impact changed/);
  await ownerAction("reapprove", 4, approve);
  assert.deepEqual(
    (await store.read("game")).sharedAmendments![0].priorApprovals![0].impact
      .variantAssetIds,
    ["variant"],
  );
  await assert.rejects(
    input("same-batch-impact", 5, [
      publish,
      {
        type: "asset.create",
        asset: {
          id: "late-variant",
          name: "Late variant",
          categoryId: "people",
          purpose: "",
          base,
        },
      },
    ]),
    /impact changed/,
  );
  await input("publish", 5, [
    publish,
    {
      type: "family.declare",
      declaration: { ...declaration, base: changed, revisionId: "humans-r2" },
    },
  ]);
  await assert.rejects(
    input("duplicate-successor", 6, [
      {
        type: "family.declare",
        declaration: {
          ...declaration,
          base: changed,
          revisionId: "humans-duplicate",
        },
      },
    ]),
    /Duplicate family declaration/,
  );
  const repin = {
    type: "shared.repin",
    amendmentId: amendment.id,
    from: base,
    to: changed,
  };
  await assert.rejects(
    ownerAction("wrong-scope", 6, {
      ...repin,
      variantAssetIds: ["variant", "variant-two"],
    }),
    /one dependent or all/,
  );
  await assert.rejects(
    ownerAction("wrong-version", 5, { ...repin, variantAssetIds: ["variant"] }),
    /Project changed/,
  );
  await ownerAction("repin-one", 6, { ...repin, variantAssetIds: ["variant"] });
  const repinned = await store.read("game");
  assert.deepEqual(
    repinned.assets.find(({ id }) => id === candidate.assetId)?.base,
    changed,
  );
  assert.deepEqual(
    repinned.assets.find(({ id }) => id === "variant-two")?.base,
    base,
  );
  assert.equal(repinned.familyReviews!.length, 3);
  assert.equal(repinned.familyReviews![0].familyRevisionId, "humans-r1");
  assert.equal(repinned.familyReviews![2].familyRevisionId, "humans-r2");
  assert.equal(
    repinned.familyReviews![2].result.properties.height?.verdict,
    "pass",
  );
  assert.equal(
    repinned.familyReviews![2].result.properties.pelvisHeight?.verdict,
    "missing",
  );
  assert.deepEqual(repinned.acceptance, []);
  await ownerAction("repin-all", 7, {
    ...repin,
    variantAssetIds: ["variant-two", "variant-three"],
  });
  const allRepinned = await store.read("game");
  assert.equal(
    allRepinned.assets.filter(
      ({ base }) => base?.revisionId === changed.revisionId,
    ).length,
    3,
  );
  assert.equal(allRepinned.sharedRepins!.length, 2);
});
