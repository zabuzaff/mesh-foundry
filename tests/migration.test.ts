import assert from "node:assert/strict";
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  symlink,
  unlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { legacyFixture } from "../scripts/legacy-fixture.js";
import { makeApp } from "../server/app.js";
import { run } from "../server/references.js";
import { sceneLoomLibraryId, Store } from "../server/store.js";

const oldId =
  "scene-loom-6e02728c2523398103ff0475cb4ab97d84140806d22785121493258f954e9998";
const ownerProject = "kairo-research-1794453064025";
const canonical = "storyboard_1a074ef0-9547-4a61-9c79-184dfc3de6d3";

test("offline migration validates a dry run and preserves study history, live descendants and original backup", async (t) => {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), "foundry-migration-")),
  );
  t.after(() => rm(root, { recursive: true, force: true }));
  const input = join(root, "copy");
  const output = join(root, "output");
  const backup = join(root, "backup");
  const store = new Store(input);
  await store.init();
  const files = [
    {
      kind: "model" as const,
      path: resolve("artifacts/authoring-proof/human.glb"),
    },
    {
      kind: "blend" as const,
      path: resolve("artifacts/authoring-proof/human.blend"),
    },
  ];
  const fixture = await legacyFixture(
    oldId,
    "Synthetic Kairo study sample",
    "people",
    "bun",
    [
      { id: "inspect-1", stage: "study", files },
      { id: "live-model", stage: "model", files },
    ],
    216,
  );
  fixture.project.sceneLoomProjectId = ownerProject;
  fixture.project.sceneLoomPins = [
    { storyboardId: canonical, suggestionId: "live-suggestion" },
    {
      storyboardId: "storyboard_30ef8768-3742-4ea2-9f15-a96185dc3503",
      suggestionId: "alternate-suggestion",
    },
  ].map((pin) => ({
    ...pin,
    revisionId: "live-model",
    assetId: "bun",
    sceneIds: ["workbench"],
    generatedFromSceneId: "workbench",
    contentRevision: 3,
  }));
  const first = fixture.project.revisions[0];
  fixture.project.revisions[1].parentId = first.id;
  fixture.project.revisions.push(
    ...Array.from({ length: 82 }, (_, i) => ({
      ...first,
      id: `inspect-${i + 2}`,
    })),
  );
  fixture.project.accepted.bun = first.id;
  fixture.project.acceptance.push({
    revisionId: first.id,
    at: first.createdAt,
  });
  fixture.project.feedback.push({
    id: "inspect-note",
    revisionId: first.id,
    text: "Original study feedback",
    resolved: false,
    createdAt: first.createdAt,
  });
  fixture.project.decisions.push({
    id: "source-decision",
    scope: "bun",
    text: "Original rig",
    createdAt: first.createdAt,
  });
  for (const id of ["curls", "beard", "headphones"])
    fixture.project.assets.push({ ...fixture.project.assets[0], id, name: id });
  await store.importBundle(fixture);
  await store.importBundle(
    await legacyFixture("other", "Other project", "props", "prop", [
      { id: "other-prototype", stage: "study", files },
    ]),
  );
  await mkdir(join(store.path("other"), "backups"));
  await writeFile(
    join(store.path("other"), "backups", "old.json"),
    "synthetic old backup",
  );
  const invalid = join(store.path("broken"), "project.json");
  await mkdir(store.path("broken"));
  await writeFile(invalid, "invented unreadable record");
  await writeFile(join(input, "runtime.json"), "synthetic private runtime");

  async function cli(args: string[], env = process.env) {
    return JSON.parse(
      await run(
        process.execPath,
        [
          resolve("node_modules/tsx/dist/cli.mjs"),
          resolve("scripts/cli.ts"),
          "migrate",
          ...args,
        ],
        { env, timeout: 15000 },
      ),
    ).data;
  }
  const args = [input, "--output", output, "--backup", backup];
  await assert.rejects(
    cli([input, "--output", join(input, "subdir"), "--backup", backup]),
    /separate/,
  );
  const alias = join(root, "alias");
  await symlink(input, alias);
  await assert.rejects(
    cli([alias, "--output", output, "--backup", backup], {
      ...process.env,
      MESH_FOUNDRY_DATA_DIR: input,
    }),
    /aliases a live data root/,
  );

  const nestedLive = join(input, "nested-live");
  await mkdir(nestedLive);
  await assert.rejects(
    cli(args, { ...process.env, MESH_FOUNDRY_DATA_DIR: nestedLive }),
    /live data root/,
  );
  const lock = join(input, "service.lock");
  await writeFile(lock, "synthetic lock");
  await assert.rejects(cli(args), /contains a service lock/);
  await unlink(lock);
  const original = await readFile(join(store.path(oldId), "project.json"));
  const dry = await cli(args);
  assert.equal(dry.apply, false);
  assert.equal(
    dry.projects.find(({ source }: { source: string }) => source === oldId)
      .archivedStudies.length,
    83,
  );
  assert.ok(dry.researcherFamilyInputs.length);
  await assert.rejects(access(output));
  await assert.rejects(access(backup));
  assert.deepEqual(
    await readFile(join(store.path(oldId), "project.json")),
    original,
  );

  // A newer snapshot needs an exact manifest and must preserve unrelated prototypes.
  fixture.project.version++;
  fixture.project.revisions.push({ ...first, id: "other-kairo-prototype" });
  const changed = Buffer.from(JSON.stringify(fixture.project));
  await writeFile(join(store.path(oldId), "project.json"), changed);
  await assert.rejects(cli([...args, "--apply", dry.digest]), /digest differs/);
  const uncertain = await cli(args);
  assert.equal(
    uncertain.projects.find(
      ({ source }: { source: string }) => source === oldId,
    ).status,
    "history-only",
  );
  const manifest = join(root, "inspect.json");
  await writeFile(
    manifest,
    JSON.stringify({
      revisionIds: dry.projects.find(
        ({ source }: { source: string }) => source === oldId,
      ).archivedStudies,
    }),
  );
  const selected = [...args, "--study-manifest", manifest];
  const reviewed = await cli(selected);
  const report = await cli([...selected, "--apply", reviewed.digest]);
  assert.equal(report.apply, true);
  assert.equal(
    report.projects.find(
      ({ source }: { source: string }) => source === "broken",
    ).status,
    "history-only",
  );
  assert.deepEqual(
    await readFile(join(backup, "projects", oldId, "project.json")),
    changed,
  );
  assert.deepEqual(
    await readFile(join(store.path(oldId), "project.json")),
    changed,
  );
  assert.equal(
    await readFile(
      join(output, "migration-history/source/projects/broken/project.json"),
      "utf8",
    ),
    "invented unreadable record",
  );
  assert.equal(
    await readFile(
      join(output, "migration-history/source/projects/other/backups/old.json"),
      "utf8",
    ),
    "synthetic old backup",
  );
  await assert.rejects(
    access(join(output, "projects", "other", "backups", "old.json")),
  );
  await assert.rejects(access(join(backup, "runtime.json")));
  await assert.rejects(access(join(output, "runtime.json")));

  const service = await makeApp(output);
  t.after(() => service.app.close());
  const id = sceneLoomLibraryId(ownerProject);
  assert.equal(id, oldId);
  const migrated = await service.store.read(id);
  assert.equal(migrated.sceneLoomProjectId, ownerProject);
  assert.equal(migrated.compositionHistory?.canonicalStoryboardId, canonical);
  assert.deepEqual(
    migrated.sceneLoomPins?.map(({ storyboardId }) => storyboardId),
    [canonical],
  );
  assert.equal(
    report.projects.find(({ source }: { source: string }) => source === oldId)
      .destination,
    oldId,
  );
  assert.equal(migrated.compositionHistory?.sourceProjectId, oldId);
  assert.equal(migrated.compositionHistory?.revisions.length, 83);
  assert.deepEqual(
    migrated.revisions.map(({ id }) => id),
    ["live-model", "other-kairo-prototype"],
  );
  assert.equal(migrated.revisions[0].parentId, first.id);
  assert.equal(migrated.compositions, undefined);
  assert.deepEqual(
    migrated.assets.map(({ id }) => id),
    ["bun", "curls", "beard", "headphones"],
  );
  assert.deepEqual(migrated.accepted, {});
  assert.deepEqual(migrated.compositionHistory?.accepted, { bun: first.id });
  assert.equal(
    migrated.compositionHistory?.feedback[0].text,
    "Original study feedback",
  );
  assert.equal(
    (await service.store.read("other")).revisions[0].id,
    "other-prototype",
  );

  const file = first.files[0];
  const archiveRoute = `/api/projects/${id}/composition-history/${first.id}/files/${file.id}`;
  const get = (url: string) =>
    service.app.inject({ url, headers: { host: "127.0.0.1:4323" } });
  assert.equal(
    (await get(`/api/projects/${id}/revisions/${first.id}/files/${file.id}`))
      .statusCode,
    400,
  );
  const archive = await get(archiveRoute);
  assert.equal(archive.statusCode, 200);
  assert.equal(archive.headers["content-disposition"], "attachment");
  assert.deepEqual(
    archive.rawPayload,
    Buffer.from(fixture.blobs[file.hash], "base64"),
  );
  await assert.rejects(
    service.store.apply(
      id,
      {
        expectedVersion: migrated.version,
        requestId: "archive-accept",
        action: { type: "accept", revisionId: first.id },
      },
      true,
    ),
    /Revision not found/,
  );

  const portable = new Store(join(root, "portable"));
  await portable.init();
  await portable.importBundle(await service.store.bundle(id));
  assert.deepEqual(
    (await portable.read(id)).compositionHistory,
    migrated.compositionHistory,
  );
  await service.store.clearAssets(id, {
    expectedVersion: migrated.version,
    confirmProjectId: id,
  });
  assert.equal((await get(archiveRoute)).statusCode, 200);
});
