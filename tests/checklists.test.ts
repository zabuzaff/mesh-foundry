import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  canonicalChecklistJson,
  checklistDigest,
  verifiedChecklist,
} from "../server/checklists.js";
import { sceneLoomLibraryId, Store } from "../server/store.js";

function fixture(
  revision: number,
  sceneId = "studio",
  width = 1.5,
  pinnedRevision?: { projectId: string; assetId: string; revisionId: string },
) {
  const body = {
    format: "scene-rehearsal-approved-checklist",
    version: 1,
    units: { length: "meter", up: "Y", rotation: "euler-xyz-radians" },
    source: {
      loomProjectId: "game",
      storyboardId: "board",
      sceneId,
      loomContentRevision: 6,
      draftId: "8".repeat(64),
      sceneRevision: 3,
      checklistRevision: revision,
      contentDigest: checklistDigest({ revision, sceneId, width }),
    },
    approval: { approvedAt: "2026-11-25T00:00:00.000Z" },
    characterSpec: {
      id: "actor",
      version: 1,
      revision: "actor-r1",
      evidenceDigest: checklistDigest("actor"),
    },
    items: [
      { type: "space", id: "room", label: "Room", dimensions: [4, 3, 4] },
      {
        type: "asset",
        id: "bench-spec",
        label: "Bench requirement",
        assetId: "bench",
        name: "Bench",
        ...(pinnedRevision && { pinnedRevision }),
        dimensions: [width, 0.45, 0.5],
        pivot: { anchor: "base-center", position: [0, 0, 0] },
        clearances: [
          {
            id: "front",
            label: "Front",
            center: [0, 0, 1],
            size: [1, 1, 1],
            rotationEuler: [0, 0, 0],
          },
        ],
        scaleReference: { assetId: "actor", label: "Actor", height: 1.5 },
      },
      {
        type: "placement",
        id: "placed",
        label: "Bench by door",
        assetId: "bench",
        spaceId: "room",
        position: [1, 0, 0],
        rotationEuler: [0, 0, 0],
      },
      {
        type: "behavior",
        id: "sit",
        label: "Sit",
        name: "Sit",
        trigger: "At bench",
        pin: { type: "space", spaceId: "room" },
        anchor: { spaceId: "room", position: [1, 0.5, 0], facingYaw: 0 },
        pose: "seated",
        reachTargets: [],
        clearances: [
          { id: "seat", metric: "seatHeight", placementId: "placed", min: 0.4 },
        ],
        props: [],
        durationSeconds: 1,
        loop: { mode: "once" },
      },
    ],
  };
  return { ...body, specDigest: checklistDigest(body) };
}

test("C2 canonical encoding matches the three Rehearsal vectors", () => {
  const vectors = [
    [
      { z: 2, a: true },
      '{"a":true,"z":2}',
      "da052c406337c760913b699171f5fbe76c74cc8f0cc22403e1a44a6229f8fe3f",
    ],
    [
      {
        items: [{ z: "café ☕", a: [2, null, false] }],
        approval: { approvedAt: "2026-11-25T00:00:00.000Z" },
      },
      '{"approval":{"approvedAt":"2026-11-25T00:00:00.000Z"},"items":[{"a":[2,null,false],"z":"café ☕"}]}',
      "eb1afc3f65b686df4b8ee84c61e9eb046a50d17cff1a934f59cbe320ee1e8c3d",
    ],
    [
      { "2": -0, "10": 0.0000001, é: [1e21, 0.3] },
      '{"10":1e-7,"2":0,"é":[1e+21,0.3]}',
      "1a8914335224e5383781ac8e840d07063e053edfaca3b9539b610b0841da46fc",
    ],
  ] as const;
  for (const [input, canonical, digest] of vectors) {
    assert.equal(canonicalChecklistJson(input), canonical);
    assert.equal(checklistDigest(input), "sha256:" + digest);
  }
});

test("checklist intake resolves exact current revisions and explicit spec conflicts", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "foundry-checklist-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  let live = true;
  let readCount = 0;
  const store = new Store(root, undefined, async () => {
    readCount++;
    if (!live) throw Error("Rehearsal checklist reopened");
  });
  await store.init();
  const pid = sceneLoomLibraryId("game");
  await store.create({ id: pid, sceneLoomProjectId: "game", name: "Game" });
  const apply = (
    requestId: string,
    expectedVersion: number,
    operations: unknown[],
  ) => store.apply(pid, { requestId, expectedVersion, operations });
  const intake = (
    requestId: string,
    expectedVersion: number,
    checklist: unknown,
  ) =>
    apply(requestId, expectedVersion, [
      { type: "checklist.import", checklist },
    ]);
  const owner = (requestId: string, expectedVersion: number, action: unknown) =>
    store.apply(pid, { requestId, expectedVersion, action }, true);
  const first = fixture(2);
  await assert.rejects(
    intake("tampered", 0, {
      ...first,
      approval: { approvedAt: "2026-11-25T00:00:01.000Z" },
    }),
    /specDigest mismatch/,
  );
  await intake("intake", 0, first);
  const project = await store.read(pid);
  assert.equal(project.conceptRequests?.length, 1);
  const original = project.conceptRequests![0];
  assert.equal(original.spec.version, 2);
  assert.equal(original.spec.placements[0].id, "placed");
  assert.equal(original.spec.behaviors[0].id, "sit");
  assert.equal(original.sourceChecklist.digest, first.source.contentDigest);
  assert.equal((await intake("same", 0, first)).replayed, true);
  assert.equal((await intake("old", 0, fixture(1))).replayed, true);
  assert.equal(readCount, 1);
  await assert.rejects(
    intake("diverged", 1, fixture(2, "studio", 1.9)),
    /different digest/,
  );
  const sharp = (await import("sharp")).default;
  const fixtureImage = join(root, "concept.png");
  await sharp({
    create: { width: 2, height: 2, channels: 3, background: "#000" },
  })
    .png()
    .toFile(fixtureImage);

  const publish = {
    type: "revision.publish",
    id: "concept-r1",
    assetId: "bench",
    stage: "sketch",
    summary: "Spec sketch",
    conceptRequestId: original.id,
    files: [{ kind: "image", path: fixtureImage }],
    toolVersions: {},
  };

  live = false;
  await assert.rejects(apply("stale-live", 1, [publish]), /reopened/);
  live = true;
  await apply("publish", 1, [publish]);
  assert.deepEqual(
    (await store.read(pid)).revisions[0].sourceChecklist,
    original.sourceChecklist,
  );
  await owner("accept", 2, { type: "accept", revisionId: publish.id });

  const next = fixture(3, "studio", 1.5, {
    projectId: pid,
    assetId: publish.assetId,
    revisionId: publish.id,
  });
  await intake("next", 3, next);
  const fresh = (await store.read(pid)).conceptRequests![1];
  await assert.rejects(
    apply("stale-request", 4, [{ ...publish, id: "late-sketch" }]),
    /stale/,
  );
  await owner("carry", 4, {
    type: "checklist.carry",
    requestId: fresh.id,
    revisionId: publish.id,
  });
  const carried = await store.read(pid);
  assert.equal(carried.checklistCarries?.[0].revisionId, publish.id);
  assert.equal(carried.acceptance.length, 1);
  assert.equal(carried.revisions[0].sourceChecklist?.checklistRevision, 2);

  await intake("other-scene", 5, fixture(1, "annex", 1.9));
  const conflicted = (await store.read(pid)).conceptRequests![2];
  const other = {
    ...publish,
    id: "concept-annex",
    conceptRequestId: conflicted.id,
  };
  await assert.rejects(
    apply("conflict", 6, [other]),
    /Resolve the asset spec conflict/,
  );
  await owner("choose-spec", 6, {
    type: "checklist.use-spec",
    requestId: conflicted.id,
  });
  await apply("publish-annex", 7, [other]);
  const final = await store.read(pid);
  assert.equal(final.assets.length, 1);
  assert.equal(final.assets[0].spec?.dimensions[0], 1.9);
  assert.equal(final.revisions[1].sourceChecklist?.sceneId, "annex");
  await owner("accept-annex", 8, { type: "accept", revisionId: other.id });

  const portable = new Store(join(root, "portable"));
  await portable.init();
  const bundle = await store.bundle(pid);
  const wrongPin = structuredClone(bundle);
  wrongPin.project.checklistCarries![0].revisionId = other.id;
  await assert.rejects(
    portable.importBundle(wrongPin),
    /carry-forward history/,
  );

  const fixtureCarry = structuredClone(bundle);
  fixtureCarry.project.revisions[0].fixture = true;
  await assert.rejects(
    portable.importBundle(fixtureCarry),
    /carry-forward history/,
  );
  await portable.importBundle(bundle);
  const { specDigest, ...body } = first;
  assert.throws(
    () =>
      verifiedChecklist({
        ...body,
        items: body.items.filter(({ id }) => id !== "room"),
        specDigest: checklistDigest({
          ...body,
          items: body.items.filter(({ id }) => id !== "room"),
        }),
      }),
    /selected asset and space/,
  );
});
