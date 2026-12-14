import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";
import { flowLoom } from "./flow-fixture.js";
import { chromium, expect } from "@playwright/test";
import { makeApp } from "../server/app.js";
import { verifiedChecklist } from "../server/checklists.js";
import { sceneLoomLibraryId } from "../server/store.js";

const checkout = process.env.SCENE_REHEARSAL_TEST_CHECKOUT;
if (!checkout || !isAbsolute(checkout))
  throw Error(
    "Set SCENE_REHEARSAL_TEST_CHECKOUT to an absolute Scene Rehearsal checkout",
  );

const fullFlow = process.argv.includes("--flow");
const loomCheckout = process.env.SCENE_LOOM_TEST_CHECKOUT;
if (fullFlow && (!loomCheckout || !isAbsolute(loomCheckout)))
  throw Error(
    "Set SCENE_LOOM_TEST_CHECKOUT to an absolute Scene Loom checkout",
  );

async function freePort() {
  const reservation = createServer().listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const port = (reservation.address() as { port: number }).port;
  await new Promise<void>((resolve) => reservation.close(() => resolve()));
  return port;
}

const run = promisify(execFile);
const rehearsalNode = join(checkout, "node_modules/.bin/node");
const root = await mkdtemp(
  join(await realpath(tmpdir()), "foundry-checklist-e2e-"),
);
const rehearsalPort = await freePort();
const origin = "http://127.0.0.1:" + rehearsalPort;
const env = {
  ...process.env,
  SCENE_REHEARSAL_DATA_DIR: join(root, "rehearsal"),
  SCENE_REHEARSAL_PORT: String(rehearsalPort),
  SCENE_REHEARSAL_CHECKOUT: checkout,
  SCENE_LOOM_CLI_DIR: fullFlow ? loomCheckout! : join(root, "no-loom-checkout"),
  SCENE_LOOM_DATA_DIR: join(root, "loom"),
  MESH_FOUNDRY_DATA_DIR: join(root, "foundry"),
};
process.env.SCENE_LOOM_CLI_DIR = env.SCENE_LOOM_CLI_DIR;
process.env.SCENE_LOOM_DATA_DIR = env.SCENE_LOOM_DATA_DIR;
process.env.SCENE_REHEARSAL_CHECKOUT = env.SCENE_REHEARSAL_CHECKOUT;
process.env.SCENE_REHEARSAL_DATA_DIR = env.SCENE_REHEARSAL_DATA_DIR;
process.env.MESH_FOUNDRY_DATA_DIR = env.MESH_FOUNDRY_DATA_DIR;
const rehearsal = spawn(rehearsalNode, ["server.ts"], {
  cwd: checkout,
  env,
  stdio: ["ignore", "pipe", "pipe"],
});
const exited = new Promise<void>((resolve) =>
  rehearsal.once("close", () => resolve()),
);
rehearsal.stdout.resume();
let startupError = "";
rehearsal.once("error", (error) => {
  startupError = error.message;
});
rehearsal.stderr.setEncoding("utf8").on("data", (chunk: string) => {
  startupError = (startupError + chunk).slice(-4000);
});
let foundry: Awaited<ReturnType<typeof makeApp>> | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
let loom: Awaited<ReturnType<typeof flowLoom>> | undefined;
try {
  const start = Date.now();
  while (true) {
    if (
      !rehearsal.pid ||
      rehearsal.exitCode !== null ||
      Date.now() - start > 10000
    )
      throw Error("Isolated Rehearsal failed to start\n" + startupError);
    const status = await fetch(origin + "/api/status").catch(() => null);
    if (status?.ok) {
      const body = await status.json();
      assert.equal(body.pid, rehearsal.pid);
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const cli = (...args: string[]) =>
    run(rehearsalNode, ["cli.ts", ...args], {
      cwd: checkout,
      env,
      timeout: 10000,
    });
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 950 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  let draftPath = join(checkout, "fixtures/checklist-workshop.json");
  if (fullFlow) {
    await mkdir(env.SCENE_LOOM_DATA_DIR);
    loom = await flowLoom(
      loomCheckout!,
      env.SCENE_LOOM_DATA_DIR,
      root,
      await freePort(),
      env,
      await context.newPage(),
    );
    const draft = JSON.parse(await readFile(draftPath, "utf8"));
    draft.scene.plan = loom.source;
    draft.scene.checklist.items.push({
      type: "asset",
      id: "bell-spec",
      assetId: "bell",
      label: "Bench bell",
      name: "Bench bell",
      dimensions: [0.2, 0.2, 0.2],
      pivot: { anchor: "base-center", position: [0, 0, 0] },
      clearances: [],
      scaleReference: { assetId: "mechanic", label: "Mechanic", height: 1.6 },
    });
    draftPath = join(root, "rehearsal-draft.json");
    await writeFile(draftPath, JSON.stringify(draft), {
      flag: "wx",
      mode: 0o600,
    });
  }
  const published = await cli("publish", draftPath);
  const { revision } = JSON.parse(published.stdout);
  process.env.SCENE_REHEARSAL_URL = origin;
  const port = await freePort();
  const foundryUrl = "http://127.0.0.1:" + port;
  foundry = await makeApp(env.MESH_FOUNDRY_DATA_DIR, port);
  await foundry.app.listen({ host: "127.0.0.1", port });
  // Provide the CLI with the same discovery record as the production launcher.
  await writeFile(
    join(env.MESH_FOUNDRY_DATA_DIR, "runtime.json"),
    JSON.stringify({ url: foundryUrl, token: foundry.agentToken }),
    { flag: "wx", mode: 0o600 },
  );
  const page = await context.newPage();
  await page.goto(origin);
  // Get the same-origin owner session and use the review API with its browser cookie.
  const checklistPath = "/api/revision/" + revision + "/checklist/";
  const decide = async (action: string, body: object) =>
    page.evaluate(
      async ([path, data]) => {
        const session = await fetch("/api/session");
        if (!session.ok)
          throw Error("Could not establish Rehearsal owner session");
        return (
          await fetch(path, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(data),
          })
        ).status;
      },
      [checklistPath + action, body] as const,
    );
  const selectedIds = ["bench-by-door", "workshop", "bench-spec"];
  if (fullFlow) selectedIds.push("bell-spec");
  const initialVersion = selectedIds.length;
  if (fullFlow) {
    await page.goto(origin + "/revision/" + revision);
    const modernReview = page
      .getByRole("complementary", { name: "Scene inspector" })
      .getByRole("button", { name: "Review", exact: true });
    const dialog = page.getByRole("dialog", { name: "Scene checklist" });
    const region = page.getByRole("region", { name: "Scene checklist" });
    await modernReview.or(region).first().waitFor();
    if (await modernReview.isVisible()) await modernReview.click();
    const panel = dialog.or(region);
    for (const label of [
      "Workshop floor",
      "Workbench",
      "Bench by the door",
      "Bench bell",
    ]) {
      const choice = panel.getByRole("checkbox", { name: label, exact: true });
      await choice.click();
      await expect(choice).toBeChecked();
    }
    await panel
      .getByRole("button", { name: "Finalize selected suggestions" })
      .click();
    await expect(
      panel.getByText(/(?:Checklist finalized|Finalized ·)/),
    ).toBeVisible();
  } else {
    for (const [version, itemId] of selectedIds.entries())
      assert.equal(
        await decide("select", {
          itemId,
          selected: true,
          version,
          sceneRevision: 1,
        }),
        200,
      );
    assert.equal(
      await decide("finalize", { version: initialVersion, sceneRevision: 1 }),
      200,
    );
  }
  const exported = await cli("spec", revision);
  const checklist = verifiedChecklist(JSON.parse(exported.stdout));
  const pid = sceneLoomLibraryId(checklist.source.loomProjectId);
  const foundryCli = async (...args: string[]) => {
    const result = await run(
      process.execPath,
      ["--import", "tsx", "scripts/cli.ts", ...args],
      { env, timeout: 15000 },
    );
    return JSON.parse(result.stdout).data;
  };
  const projectPath = join(root, "foundry-project.json");
  await writeFile(
    projectPath,
    JSON.stringify({
      id: pid,
      sceneLoomProjectId: checklist.source.loomProjectId,
      name: "Checklist workshop",
    }),
    { flag: "wx", mode: 0o600 },
  );
  await foundryCli("create", projectPath);
  const batchPath = join(root, "import.json");
  const apply = async (
    requestId: string,
    expectedVersion: number,
    operations: unknown[],
  ) => {
    await writeFile(
      batchPath,
      JSON.stringify({ requestId, expectedVersion, operations }),
    );
    return foundryCli("apply", pid, batchPath);
  };
  const intake = (
    requestId: string,
    expectedVersion: number,
    snapshot = checklist,
  ) =>
    apply(requestId, expectedVersion, [
      { type: "checklist.import", checklist: snapshot },
    ]);
  await assert.rejects(
    intake("wrong-version", 1),
    (err: { code?: number; stderr?: string }) =>
      err.code === 1 && Boolean(err.stderr?.includes("Project changed")),
  );
  assert.equal((await intake("ingest-checklist", 0)).version, 1);
  const replay = await intake("replay-checklist", 0);
  assert.equal(replay.replayed, true);
  assert.equal(replay.version, 1);
  const [request] = (await foundry.store.read(pid)).conceptRequests!;
  assert.equal(request.assetId, "bench");
  assert.equal(request.spec.placements[0].id, "bench-by-door");
  await page.goto(foundryUrl);
  await page
    .locator(".asset-card")
    .filter({ hasText: /bench/i })
    .first()
    .click();
  await page.getByRole("tab", { name: "Revisions" }).click();
  await page.screenshot({
    path: "artifacts/studio-checklist-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const panel = page
    .locator(".workbench-inspector")
    .getByRole("button", { name: "Rehearsal concepts", exact: true });
  await expect(panel).toBeVisible();
  await page.getByRole("button", { name: "Expand inspector" }).click();
  await panel.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "artifacts/studio-checklist-narrow.png" });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await page
    .getByRole("button", { name: "Copy concept prompt", exact: true })
    .click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert(copied.includes(request.id));
  assert(copied.includes("bench-by-door"));
  assert(copied.includes("Stage: 2D Concept"));
  let currentVersion = 1;
  let startDevelopment: (() => Promise<{ warnings: string[] }>) | undefined;
  if (loom) {
    const image = join(root, "concept.png");
    await sharp({
      create: { width: 12, height: 12, channels: 3, background: "#42474e" },
    })
      .png()
      .toFile(image);
    const prototypeFiles = [
      { kind: "model", path: resolve("artifacts/authoring-proof/human.glb") },
      { kind: "blend", path: resolve("artifacts/authoring-proof/human.blend") },
    ];
    async function accept(revisionId: string, expectedVersion: number) {
      const status = await page.evaluate(
        async ({ pid, revisionId, expectedVersion }) => {
          const session = await fetch("/api/session");
          const { token } = await session.json();
          return (
            await fetch("/api/projects/" + pid + "/review", {
              method: "POST",
              headers: {
                "content-type": "application/json",
                authorization: "Bearer " + token,
              },
              body: JSON.stringify({
                requestId: "accept-" + revisionId,
                expectedVersion,
                action: { type: "accept", revisionId },
              }),
            })
          ).status;
        },
        { pid, revisionId, expectedVersion },
      );
      assert.equal(status, 200, "Synthetic owner acceptance for " + revisionId);
      return expectedVersion + 1;
    }
    assert.deepEqual(checklist.source.loomProjectId, loom.source.loomProjectId);
    assert.deepEqual(checklist.source.storyboardId, loom.source.storyboardId);
    assert.deepEqual(checklist.source.sceneId, loom.source.sceneId);
    const requests = (await foundryCli("read", pid))
      .conceptRequests as (typeof request)[];
    assert.deepEqual(
      requests.map(({ assetId }) => assetId),
      ["bench", "bell"],
    );
    for (const entry of requests) {
      const sketch = entry.assetId + "-concept";
      const prototype = entry.assetId + "-prototype";
      const base = {
        type: "revision.publish",
        assetId: entry.assetId,
        summary: "Synthetic workflow fixture",
        toolVersions: {},
      };
      currentVersion = (
        await apply("publish-" + sketch, currentVersion, [
          {
            ...base,
            id: sketch,
            stage: "sketch",
            conceptRequestId: entry.id,
            files: [{ kind: "image", path: image }],
          },
        ])
      ).version;
      currentVersion = await accept(sketch, currentVersion);
      currentVersion = (
        await apply("publish-" + prototype, currentVersion, [
          {
            ...base,
            id: prototype,
            stage: "study",
            parentId: sketch,
            files: prototypeFiles,
          },
        ])
      ).version;
      currentVersion = await accept(prototype, currentVersion);
    }
    const accepted = await loom.gate();
    assert.equal(accepted.mode, "strict", JSON.stringify(accepted));
    assert.equal(accepted.rehearsal, "approved", JSON.stringify(accepted));
    assert.equal(accepted.foundry, "accepted", JSON.stringify(accepted));
    assert.equal(accepted.blocked, false);
    assert.equal(accepted.checklist.digest, checklist.source.contentDigest);
    assert.deepEqual(
      accepted.assets.map(
        ({ revisionId }: { revisionId: string }) => revisionId,
      ),
      ["bench-prototype", "bell-prototype"],
    );
    console.log(
      "Three-tool flow: the named Loom storyboard reads both exact Foundry approvals live.",
    );
    startDevelopment = await loom.prepareStart();
    // Positive control: the same start passes before the checklist changes.
    const allowed = await startDevelopment();
    assert.doesNotMatch(allowed.warnings.join("\n"), /earlier checklist/);
  }
  await page.goto(origin);
  assert.equal(
    await decide("select", {
      itemId: "bench-by-door",
      selected: false,
      version: initialVersion + 1,
      sceneRevision: 1,
    }),
    200,
  );
  await assert.rejects(
    cli("spec", revision),
    (err: { code?: number }) => err.code === 4,
  );
  await assert.rejects(
    foundry.store.apply(
      pid,
      {
        requestId: "reopened-action",
        expectedVersion: currentVersion,
        action: { type: "checklist.use-spec", requestId: request.id },
      },
      true,
    ),
    /stale, unapproved, or unavailable/,
  );
  assert.equal(
    await decide("finalize", { version: initialVersion + 2, sceneRevision: 1 }),
    200,
  );
  const newer = verifiedChecklist(
    JSON.parse((await cli("spec", revision)).stdout),
  );
  assert.equal(newer.source.checklistRevision, 2);
  if (loom && startDevelopment) {
    const stale = await loom.gate();
    assert.equal(stale.rehearsal, "approved", JSON.stringify(stale));
    assert.equal(stale.foundry, "stale", JSON.stringify(stale));
    assert.equal(stale.mode, "strict");
    assert.equal(stale.blocked, true);
    assert.equal(stale.checklist.digest, newer.source.contentDigest);
    await assert.rejects(
      startDevelopment(),
      (error: { stdout?: string; stderr?: string }) =>
        /SCENE_GATE_BLOCKED/.test((error.stdout ?? "") + (error.stderr ?? "")),
    );
    await loom.development(true);
    const advisory = await loom.gate();
    assert.equal(advisory.mode, "development", JSON.stringify(advisory));
    assert.equal(advisory.foundry, "stale");
    assert.equal(advisory.blocked, false);
    const dryRun = await startDevelopment();
    assert.match(dryRun.warnings.join("\n"), /earlier checklist/);
    console.log(
      "Three-tool flow: the changed checklist is stale, blocks strict, and advises in development.",
    );
    await loom.development(false);
    await foundry.app.close();
    foundry = undefined;
    const offline = await loom.gate();
    assert.equal(offline.rehearsal, "approved");
    assert.equal(offline.mode, "strict");
    assert.equal(offline.foundry, "not-live", JSON.stringify(offline));
    assert.equal(offline.blocked, true);
    assert.match(offline.message, /Not live/);
    console.log(
      "Three-tool flow: a stopped Foundry service produces a strict Not live gate.",
    );
  } else {
    assert.equal(
      await decide("select", {
        itemId: "bench-by-door",
        selected: true,
        version: initialVersion + 3,
        sceneRevision: 1,
      }),
      200,
    );
    await assert.rejects(
      intake("reopened-checklist", currentVersion, newer),
      (err: { code?: number; stderr?: string }) =>
        err.code === 1 &&
        Boolean(err.stderr?.includes("stale, unapproved, or unavailable")),
    );
    assert.equal((await foundry.store.read(pid)).version, currentVersion);
    console.log(
      "Real Rehearsal CLI/owner export and Foundry concept intake pass",
    );
  }
} finally {
  const shutdown = await Promise.allSettled([
    browser?.close(),
    foundry?.app.close(),
    loom?.close(),
  ]);
  try {
    rehearsal.kill();
    await exited;
  } finally {
    await rm(root, { recursive: true, force: true });
  }
  const failures = shutdown.flatMap((result) =>
    result.status === "rejected" ? [result.reason] : [],
  );
  if (failures.length)
    throw new AggregateError(
      failures,
      "Isolated workflow service cleanup failed",
    );
}
