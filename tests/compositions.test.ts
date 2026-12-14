import { withCompositionSlots } from "../scripts/composition-fixture.js";
import { placementPatch } from "../shared/composition-placement.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { legacyFixture } from "../scripts/legacy-fixture.js";
import { makeApp } from "../server/app.js";
import { Store } from "../server/store.js";
import { hash, inspect } from "../server/files.js";

test("composition bakes and owner repins preserve exact history through persistence", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mesh-foundry-composition-"));
  const { app, store, agentToken } = await makeApp(join(root, "original"));
  t.after(async () => {
    await app.close();
    await rm(root, { recursive: true, force: true });
  });
  const copy = new Store(join(root, "copy"));
  await copy.init();
  const model = resolve("artifacts/authoring-proof/human.glb");
  const blend = resolve("artifacts/authoring-proof/human.blend");
  const files = [
    { kind: "model" as const, path: model },
    { kind: "blend" as const, path: blend },
  ];
  const fixture = await legacyFixture("game", "Game", "cast", "body", [
    { id: "body-r1", stage: "model", files },
  ]);
  const from = { assetId: "body", revisionId: "body-r1" };
  const to = { assetId: "body", revisionId: "body-r2" };
  fixture.project.accepted.body = from.revisionId;
  await store.importBundle(fixture);

  const bakePath = join(root, "bake.glb");
  const writeBake = async () =>
    writeFile(
      bakePath,
      withCompositionSlots(
        await readFile(resolve("artifacts/authoring-proof/human-edited.glb")),
        ["lead", "second"],
      ),
    );
  await writeBake();
  const bake = await inspect({ kind: "model", path: bakePath });
  assert.equal(fixture.blobs[bake.file.hash], undefined);
  const publish = {
    type: "composition.publish",
    compositionId: "seated",
    name: "Seated activity",
    revision: {
      id: "seated-r1",
      game: { identity: "fixture/game", commit: "a".repeat(40) },
      parts: [
        {
          slotId: "lead",
          ...from,
          placement: {
            position: [0, 0, 0],
            rotationEuler: [0, 0, 0],
            scale: [1, 1, 1],
            note: "Align lead",
          },
        },
        { slotId: "second", ...from },
      ],
      change: "First contextual bake",
      reason: "Review posture",
      bake: {
        path: bakePath,
        tool: "Fixture baker",
        clips: bake.clips.map(({ name }) => ({
          name,
          source: "clip.ts",
          sourceHash: hash("fixture source"),
        })),
        measurements: [
          { id: "reach", basis: "Fixture anchor sweep", unit: "m", value: 0.2 },
        ],
      },
    },
  };

  const http = (
    method: "GET" | "POST",
    url: string,
    payload?: object,
    token?: string,
  ) =>
    app.inject({
      method,
      url,
      ...(payload ? { payload } : {}),
      headers: {
        host: "127.0.0.1:4323",
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
    });
  const ownerToken = (await http("GET", "/api/session")).json().token;
  const apply = (
    requestId: string,
    expectedVersion: number,
    ...operations: unknown[]
  ) =>
    http(
      "POST",
      "/agent/projects/game/apply",
      { requestId, expectedVersion, operations },
      agentToken,
    );
  const owner = (requestId: string, expectedVersion: number, action: object) =>
    http(
      "POST",
      "/api/projects/game/review",
      { requestId, expectedVersion, action },
      ownerToken,
    );
  async function expect(
    response: ReturnType<typeof http>,
    status = 200,
    error?: RegExp,
  ) {
    const result = await response;
    assert.equal(result.statusCode, status, result.body);
    if (error) assert.match(result.json().error.message, error);
    return result;
  }
  await expect(
    apply("bad-spec", 0, {
      ...publish,
      revision: {
        ...publish.revision,
        parts: [
          { ...publish.revision.parts[0], specRequestId: "missing" },
          publish.revision.parts[1],
        ],
      },
    }),
    400,
    /spec must pin an imported request/,
  );
  await expect(
    apply("bad-clips", 0, {
      ...publish,
      revision: {
        ...publish.revision,
        bake: {
          ...publish.revision.bake,
          clips: publish.revision.bake.clips.slice(1),
        },
      },
    }),
    400,
    /source for each decoded/,
  );
  await assert.rejects(readFile(join(store.root, "blobs", bake.file.hash)), {
    code: "ENOENT",
  });
  const unmapped = structuredClone(publish);
  unmapped.revision.parts[1].slotId = "wrong";
  await expect(apply("bad-root", 0, unmapped), 400, /scene root named exactly/);
  const inconsistent = structuredClone(publish);
  inconsistent.revision.parts[0] = {
    ...inconsistent.revision.parts[0],
    placement: {
      position: [0.1, 0, 0],
      rotationEuler: [0, 0, 0],
      scale: [1, 1, 1],
      note: "Does not match the bake",
    },
  };
  await expect(
    apply("inconsistent-placement", 0, inconsistent),
    400,
    /placement.*root/i,
  );
  await expect(apply("publish", 0, publish));
  assert.equal(
    (await expect(apply("publish", 0, publish))).json().replayed,
    true,
  );
  await rm(bakePath);
  const original = (await store.read("game")).compositions![0].revisions[0];
  const bakeRoute = "/api/projects/game/compositions/seated/revisions/";
  assert.deepEqual(
    (await expect(http("GET", bakeRoute + "seated-r1/bake"))).rawPayload,
    bake.bytes,
  );

  const amendment = {
    id: "body-change",
    current: from,
    proposedRevisionId: to.revisionId,
    invariantChange: "Adjust the body",
    rationale: "Improve the seated fit",
  };
  await expect(apply("propose", 1, { type: "shared.propose", amendment }));
  const fetched = await expect(
    http("GET", "/api/projects/game/shared-amendments/body-change/impact"),
  );
  const impact = {
    variantAssetIds: [],
    compositions: [
      {
        compositionId: "seated",
        revisionId: "seated-r1",
        slotIds: ["lead", "second"],
      },
    ],
  };
  assert.deepEqual(fetched.json(), { version: 2, impact });
  await expect(
    owner("blind", 2, { type: "shared.approve", amendmentId: amendment.id }),
    409,
    /exact current/,
  );
  await expect(
    owner("approve", 2, {
      type: "shared.approve",
      amendmentId: amendment.id,
      impact,
    }),
  );
  await expect(
    apply("publish-successor", 3, {
      type: "revision.publish",
      ...{ id: to.revisionId, assetId: to.assetId },
      stage: "model",
      parentId: from.revisionId,
      summary: "Shared successor",
      files,
      amendmentId: amendment.id,
      toolVersions: {},
    }),
  );
  const action = {
    type: "shared.repin",
    amendmentId: amendment.id,
    from,
    to,
    ...impact,
  };
  await expect(
    http(
      "POST",
      "/agent/projects/game/apply",
      { requestId: "agent-repin", expectedVersion: 4, action },
      agentToken,
    ),
    400,
  );
  await expect(owner("stale-project", 3, action), 409, /Project changed/);
  await expect(
    owner("partial", 4, {
      ...action,
      compositions: [{ ...impact.compositions[0], slotIds: ["lead"] }],
    }),
    409,
    /current dependents/,
  );
  await expect(owner("repin", 4, action));

  const after = await store.read("game");
  const [first, next] = after.compositions![0].revisions;
  assert.deepEqual(first, original);
  assert.equal(next.parentId, first.id);
  assert.equal(next.bake, undefined);
  assert.ok(next.sharedRepinId);
  assert.deepEqual(
    next.parts,
    first.parts.map((part) => ({ ...part, ...to })),
  );
  assert.deepEqual(after.accepted, { body: from.revisionId });
  await expect(http("GET", bakeRoute + next.id + "/bake"), 400, /has no bake/);
  const bundle = await store.bundle("game");
  const brokenGraph = structuredClone(bundle);
  brokenGraph.project.compositions![0].revisions[1].parts[1].revisionId =
    from.revisionId;
  await assert.rejects(
    copy.importBundle(brokenGraph),
    /Invalid composition shared repin/,
  );
  const wrongClip = structuredClone(bundle);
  wrongClip.project.compositions![0].revisions[0].bake!.clips[0].duration += 1;
  await assert.rejects(copy.importBundle(wrongClip), /clip metadata mismatch/);
  const missingBake = structuredClone(bundle);
  delete missingBake.blobs[bake.file.hash];
  await assert.rejects(
    copy.importBundle(missingBake),
    /bake hash or size mismatch/,
  );
  await copy.importBundle(bundle);
  assert.deepEqual((await copy.read("game")).compositions, after.compositions);

  await writeBake();
  const rebake = {
    type: publish.type,
    compositionId: publish.compositionId,
    revision: {
      ...publish.revision,
      id: "seated-r2",
      parentId: next.id,
      parts: next.parts,
      game: { ...next.game, commit: "b".repeat(40) },
    },
  };
  await expect(
    apply("stale-head", 5, {
      ...rebake,
      revision: { ...rebake.revision, parentId: first.id },
    }),
    409,
    /Composition head changed/,
  );
  await expect(
    apply("agent-pin-change", 5, {
      ...rebake,
      revision: { ...rebake.revision, parts: first.parts },
    }),
    400,
    /exact part pins/,
  );
  await expect(apply("rebake", 5, rebake));
  const rebaked = (await store.read("game")).compositions![0].revisions.at(-1)!;
  assert.equal(rebaked.bake?.file.hash, bake.file.hash);
  assert.equal(rebaked.parentId, next.id);

  const beforeEdit = await store.read("game");
  const comp = beforeEdit.compositions![0];
  const head = comp.revisions.at(-1)!;
  const placement = {
    type: "composition.place",
    compositionId: comp.id,
    revisionId: head.id,
    slotId: "lead",
    placement: {
      position: [2, 0, 0],
      rotationEuler: [0, 0, 0],
      scale: [1, 1, 1],
      note: "Move lead",
    },
  };
  await expect(
    owner("stale-placement", beforeEdit.version - 1, placement),
    409,
  );
  await expect(
    owner("wrong-placement-head", beforeEdit.version, {
      ...placement,
      revisionId: first.id,
    }),
    409,
  );
  await expect(apply("agent-placement", beforeEdit.version, placement), 400);
  await expect(owner("owner-placement", beforeEdit.version, placement));
  assert.equal(
    (
      await expect(owner("owner-placement", beforeEdit.version, placement))
    ).json().replayed,
    true,
  );
  const edited = (await store.read("game")).compositions![0];
  const edit = edited.revisions.at(-1)!;
  assert.deepEqual(edited.revisions.slice(0, -1), comp.revisions);
  assert.equal(edit.bake!.file.hash, head.bake!.file.hash);
  assert.equal(edit.placementEdit!.bakeRevisionId, head.id);
  const patch = placementPatch("game", edited, edit)!;
  assert.equal(patch.expectedGameCommit, head.game.commit);
  assert.deepEqual(patch.overrides, [
    {
      slot: "lead",
      pin: { projectId: "game", ...to },
      previous: {
        position: [0, 0, 0],
        rotationEuler: [0, 0, 0],
        scale: [1, 1, 1],
      },
      position: [2, 0, 0],
      rotationEuler: [0, 0, 0],
      scale: [1, 1, 1],
    },
  ]);

  const portableEdit = await store.bundle("game");
  portableEdit.project.id = "portable-edit";
  await copy.importBundle(portableEdit);
  assert.deepEqual((await copy.read("portable-edit")).compositions![0], edited);

  const coupledId = "coupled";
  await writeFile(
    bakePath,
    withCompositionSlots(
      await readFile(resolve("artifacts/authoring-proof/human-edited.glb")),
      ["lead", "second"],
      "split-skin",
    ),
  );
  await expect(
    apply("coupled-bake", 7, { ...publish, compositionId: coupledId }),
  );
  const coupled = (await store.read("game")).compositions!.find(
    ({ id }) => id === coupledId,
  )!;
  assert.equal(coupled.revisions[0].bake!.independentRoots, false);
  await expect(
    owner("coupled-placement", 8, {
      ...placement,
      compositionId: coupledId,
      revisionId: coupled.headRevisionId,
    }),
  );
  const coupledEdited = (await store.read("game")).compositions!.find(
    ({ id }) => id === coupledId,
  )!;
  assert.equal(coupledEdited.revisions.at(-1)!.bake, undefined);
  assert.ok(
    placementPatch("game", coupledEdited, coupledEdited.revisions.at(-1)!),
  );

  const sharedCopy = structuredClone(bundle);
  sharedCopy.project.id = "second-game";
  const legacy = sharedCopy.project.compositions![0].revisions[0];
  delete legacy.bake!.slotRoots;
  delete legacy.bake!.independentRoots;
  const originalPlacement = legacy.parts[0].placement;
  assert.ok(originalPlacement && "rotationEuler" in originalPlacement);
  const { rotationEuler, ...legacyPlacement } = originalPlacement;
  legacy.parts[0].placement = { ...legacyPlacement, rotation: rotationEuler };
  sharedCopy.project.compositions![0].revisions[1].parts[0].placement =
    legacy.parts[0].placement;
  await store.importBundle(sharedCopy);

  const backups = await store.backups("game");
  const beforeRepin = (
    await Promise.all(
      backups.map(async (backupId) => ({
        backupId,
        version: JSON.parse(
          await readFile(join(store.path("game"), "backups", backupId), "utf8"),
        ).version,
      })),
    )
  ).find(({ version }) => version === 4)!;
  const restored = await store.restore("game", {
    backupId: beforeRepin.backupId,
    expectedVersion: 9,
  });
  assert.deepEqual(restored.compositions![0].revisions, [original]);
  await store.clearAssets("game", {
    expectedVersion: 10,
    confirmProjectId: "game",
  });
  assert.equal((await store.read("game")).compositions, undefined);
  assert.deepEqual(
    (await store.compositionBake("second-game", "seated", first.id)).bytes,
    bake.bytes,
  );
  await store.clearAssets("second-game", {
    expectedVersion: 5,
    confirmProjectId: "second-game",
  });
  await assert.rejects(readFile(join(store.root, "blobs", bake.file.hash)), {
    code: "ENOENT",
  });
});
