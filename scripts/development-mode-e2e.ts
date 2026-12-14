// Opt-in integration against Loom's real CLI and an isolated service.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, expect } from "@playwright/test";
import { makeApp } from "../server/app.js";
import { run } from "../server/references.js";
import { sceneLoomLibraryId } from "../server/store.js";
import { legacyFixture } from "./legacy-fixture.js";

const checkout = process.env.SCENE_LOOM_TEST_CHECKOUT;
if (!checkout || !isAbsolute(checkout))
  throw Error("Explicit absolute SCENE_LOOM_TEST_CHECKOUT required");
const root = await realpath(
  await mkdtemp(join(tmpdir(), "mesh-foundry-mode-")),
);
const loomRoot = join(root, "loom");
const foundryRoot = join(root, "foundry");
await mkdir(loomRoot);
process.env.SCENE_LOOM_CLI_DIR = checkout;
process.env.SCENE_LOOM_DATA_DIR = loomRoot;
process.env.MESH_FOUNDRY_DATA_DIR = foundryRoot;

async function port() {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const n = (server.address() as { port: number }).port;
  await new Promise<void>((done) => server.close(() => done()));
  return n;
}

const loomPort = await port();
const foundryPort = await port();
const origin = `http://127.0.0.1:${loomPort}`;
const foundryUrl = `http://127.0.0.1:${foundryPort}`;
const projectId = "mode-proof";
const libraryId = sceneLoomLibraryId(projectId);
const { createApp } = await import(
  pathToFileURL(join(checkout, "server/app.ts")).href
);
const loom = await createApp({ root: loomRoot, port: loomPort, serve: false });
const service = await makeApp(foundryRoot, foundryPort);
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  await loom.app.listen({ host: "127.0.0.1", port: loomPort });
  await service.app.listen({ host: "127.0.0.1", port: foundryPort });
  await writeFile(
    join(loomRoot, "runtime.json"),
    JSON.stringify({ url: origin, token: loom.token }),
    { mode: 0o600 },
  );
  await writeFile(
    join(foundryRoot, "runtime.json"),
    JSON.stringify({ url: foundryUrl, token: service.agentToken }),
    { mode: 0o600 },
  );

  await loom.store.create({ id: projectId, title: "Mode proof" });
  await loom.store.apply({
    schemaVersion: 1,
    projectId,
    requestId: "fixture-scenes",
    expectedContentRevision: 0,
    operations: ["office", "lab"].map((id) => ({
      type: "scene.create",
      scene: {
        id,
        title: id,
        description: "",
        notes: "",
        supportingAssetIds: [],
      },
    })),
  });
  const storyboard = await loom.store.createStoryboard(projectId, {
    name: "Mode board",
  });
  const browserHeaders = {
    host: `127.0.0.1:${loomPort}`,
    "sec-fetch-site": "same-origin",
    "sec-fetch-mode": "cors",
    "sec-fetch-dest": "empty",
  };
  const session = await loom.app.inject({
    url: "/api/session",
    headers: browserHeaders,
  });
  const cookie = [session.headers["set-cookie"]]
    .flat()
    .filter(Boolean)
    .map((value) => String(value).split(";")[0])
    .join("; ");
  async function setMode(target: string, enabled: boolean) {
    const headers = {
      host: browserHeaders.host,
      authorization: `Bearer ${loom.token}`,
    };
    const read = await loom.app.inject({ url: target, headers });
    assert.equal(read.statusCode, 200);
    const result = await loom.app.inject({
      method: "PUT",
      url: target,
      headers: {
        ...browserHeaders,
        cookie,
        origin,
        "if-match": read.headers.etag,
      },
      payload: { enabled },
    });
    assert.equal(result.statusCode, 200, result.body);
  }

  const proof = resolve("artifacts/authoring-proof");
  const files = [
    { kind: "model" as const, path: join(proof, "human.glb") },
    { kind: "blend" as const, path: join(proof, "human.blend") },
  ];
  const bundle = await legacyFixture(
    libraryId,
    "Mode proof",
    "people",
    "shared",
    [{ id: "shared-study", stage: "study", files }],
  );
  bundle.project.sceneLoomProjectId = projectId;
  bundle.project.assets.push({
    ...bundle.project.assets[0],
    id: "office-only",
    name: "Office only",
  });
  bundle.project.revisions.push({
    ...bundle.project.revisions[0],
    id: "office-study",
    assetId: "office-only",
  });
  await service.store.importBundle(bundle);

  async function mode(assetId?: string) {
    const args = assetId ? [assetId] : [];
    const output = await run(
      process.execPath,
      [
        resolve("node_modules/tsx/dist/cli.mjs"),
        resolve("scripts/cli.ts"),
        "development-mode",
        libraryId,
        ...args,
      ],
      { timeout: 15000 },
    );
    return JSON.parse(output).data;
  }
  const strict = { live: true, effectiveMode: "strict" };
  const development = { live: true, effectiveMode: "development" };
  const offline = { live: false, effectiveMode: "strict" };
  assert.deepEqual(await mode(), strict);
  await setMode(`/api/projects/${projectId}/development-mode`, true);
  assert.deepEqual(await mode(), development);
  assert.deepEqual(await mode("missing-asset"), offline);

  // Reopen with scene pins in a second isolated library copy before publishing.
  const pinnedRoot = join(root, "pinned");
  const pinned = await makeApp(pinnedRoot, foundryPort);
  try {
    bundle.project.sceneLoomPins = [
      {
        assetId: "shared",
        revisionId: "shared-study",
        sceneIds: ["office", "lab"],
        suggestionId: "shared",
      },
      {
        assetId: "office-only",
        revisionId: "office-study",
        sceneIds: ["office"],
        suggestionId: "office",
      },
    ].map((pin) => ({
      ...pin,
      storyboardId: storyboard.id,
      generatedFromSceneId: "office",
      contentRevision: storyboard.contentRevision,
    }));
    await pinned.store.importBundle(bundle);
    const lab = `/api/projects/${storyboard.id}/scenes/lab/development-mode`;
    await setMode(lab, true);
    assert.deepEqual(await pinned.store.developmentMode(libraryId), strict);
    assert.deepEqual(
      await pinned.store.developmentMode(libraryId, "shared"),
      strict,
    );
    assert.deepEqual(
      await pinned.store.developmentMode(libraryId, "office-only"),
      development,
    );

    const revision = (assetId: string, parentId: string) => ({
      type: "revision.publish",
      id: assetId + "-model",
      assetId,
      parentId,
      files,
      stage: "model",
      summary: "Development candidate",
      toolVersions: {},
    });
    const office = revision("office-only", "office-study");
    const shared = revision("shared", "shared-study");
    await assert.rejects(
      pinned.store.apply(libraryId, {
        requestId: "mixed",
        expectedVersion: 0,
        operations: [office, shared],
      }),
      /Approve exact revision office-study/,
    );
    assert.equal((await pinned.store.read(libraryId)).version, 0);
    await pinned.store.apply(libraryId, {
      requestId: "office",
      expectedVersion: 0,
      operations: [office],
    });
    await assert.rejects(
      pinned.store.apply(libraryId, {
        requestId: "strict",
        expectedVersion: 1,
        operations: [shared],
      }),
      /Approve exact revision shared-study/,
    );
    await setMode(lab, false);
    assert.deepEqual(
      await pinned.store.developmentMode(libraryId),
      development,
    );
    await pinned.store.apply(libraryId, {
      requestId: "shared",
      expectedVersion: 1,
      operations: [shared],
    });
    assert.deepEqual((await pinned.store.read(libraryId)).accepted, {});
  } finally {
    await pinned.app.close();
  }

  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(foundryUrl);
  await expect(
    page.getByRole("button", { name: "Service status · Live · Development" }),
  ).toBeVisible();
  await page.locator(".asset-card").first().click();
  await expect(
    page.getByRole("button", { name: "Copy developed model prompt" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Copy developed model prompt" })
    .click();
  assert.match(
    await page.evaluate(() => navigator.clipboard.readText()),
    /source approval advisory/,
  );

  await page.screenshot({
    path: "artifacts/studio-development-mode-desktop.png",
  });
  await loom.app.close();
  assert.deepEqual(await mode(), offline);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", {
      name: "Service status · Not live · strict mode",
    }),
  ).toBeVisible({ timeout: 20000 });
  await expect(
    page.getByRole("button", { name: "Copy developed model prompt" }),
  ).toHaveCount(0);
  await page.screenshot({
    path: "artifacts/studio-development-mode-narrow.png",
  });
  const foundryRead = await fetch(foundryUrl + "/agent/projects/" + libraryId, {
    headers: { authorization: `Bearer ${service.agentToken}` },
  });
  assert.equal(foundryRead.status, 200);
  const snapshot = await foundryRead.json();
  assert.deepEqual(snapshot.accepted, {});
  assert.equal(snapshot.revisions[0].id, "shared-study");
  console.log(
    "Real Scene Loom CLI, strict context aggregation and Foundry Chrome mode checks pass.",
  );
} finally {
  await browser?.close();
  await service.app.close();
  await loom.app.close();
  await rm(root, { recursive: true, force: true });
}
