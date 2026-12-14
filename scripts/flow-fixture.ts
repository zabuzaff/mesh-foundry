import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import type { Page } from "@playwright/test";

const run = promisify(execFile);

export async function flowLoom(
  checkout: string,
  dataRoot: string,
  root: string,
  port: number,
  env: NodeJS.ProcessEnv,
  page: Page,
) {
  const { createApp } = await import(
    pathToFileURL(join(checkout, "server/app.ts")).href
  );
  const { app, token } = await createApp({
    root: dataRoot,
    port,
    serve: false,
  });
  const url = "http://127.0.0.1:" + port;
  const projectId = "three-tool-workshop";
  const sceneId = "bell-test";
  async function cli(...args: string[]) {
    const { stdout } = await run(
      process.execPath,
      [
        join(checkout, "node_modules/tsx/dist/cli.mjs"),
        join(checkout, "cli/index.ts"),
        ...args,
      ],
      { cwd: checkout, env, timeout: 20000 },
    );
    const result = JSON.parse(stdout);
    assert.equal(result.success, true, stdout);
    return result.data;
  }
  async function input(payload: unknown) {
    const path = join(root, "loom-" + randomUUID() + ".json");
    await writeFile(path, JSON.stringify(payload), { flag: "wx", mode: 0o600 });
    return path;
  }
  async function apply(target: string, operations: unknown[], dryRun = false) {
    const current = await cli("project", "read", target);
    const path = await input({
      schemaVersion: 1,
      projectId: target,
      requestId: randomUUID(),
      expectedContentRevision: current.contentRevision,
      operations,
    });
    return cli(
      "project",
      "apply",
      target,
      path,
      ...(dryRun ? ["--dry-run"] : []),
    );
  }
  try {
    await app.listen({ host: "127.0.0.1", port });
    await writeFile(
      join(dataRoot, "runtime.json"),
      JSON.stringify({ url, token }),
      { flag: "wx", mode: 0o600 },
    );
    await cli(
      "project",
      "create",
      await input({ id: projectId, title: "Three-tool workshop" }),
    );
    await apply(projectId, [
      {
        type: "scene.create",
        scene: {
          id: sceneId,
          title: "Bell test",
          description: "",
          notes: "",
          supportingAssetIds: [],
        },
      },
    ]);
    const named = await cli(
      "storyboard",
      "create",
      projectId,
      await input({ name: "Workshop day" }),
    );
    assert.notEqual(named.id, projectId);
    assert.equal(named.storyboard.projectId, projectId);

    await page.goto(url + "/api/session");
    await page.evaluate(async () => {
      const response = await fetch("/api/session");
      if (!response.ok)
        throw Error("Could not establish the isolated Loom owner session");
    });
    const optedIn = await page.evaluate(async (id) => {
      const response = await fetch("/api/projects/" + id + "/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ meshFoundryEnabled: true }),
      });
      return { status: response.status, body: await response.text() };
    }, named.id);
    assert.equal(optedIn.status, 200, optedIn.body);

    const storyboard = await cli("project", "read", named.id);
    assert.equal(storyboard.meshFoundryEnabled, true);
    return {
      source: {
        loomProjectId: projectId,
        storyboardId: storyboard.id as string,
        sceneId,
        loomContentRevision: storyboard.contentRevision as number,
      },
      async gate() {
        return cli("scene", "gates", storyboard.id, sceneId);
      },
      async prepareStart() {
        const text = "Synthetic workshop plan\n";
        const planPath = join(root, "plan.md");
        await writeFile(planPath, text);
        await apply(storyboard.id, [
          {
            type: "development.plan.set",
            plan: {
              repository: join(root, "fixture-game", ".git"),
              files: [
                {
                  path: "plan.md",
                  sha256: createHash("sha256").update(text).digest("hex"),
                },
              ],
              slices: [
                {
                  id: "workshop",
                  name: "Workshop",
                  sceneIds: [sceneId],
                  dependencies: [],
                },
              ],
            },
          },
        ]);
        const { development } = await cli("project", "read", storyboard.id);
        const planRevision = development.planRevision;
        await apply(storyboard.id, [
          {
            type: "development.plan.review",
            planRevision,
            review: {
              verdict: "ready",
              evidence: "Reviewed the synthetic workflow plan.",
            },
          },
        ]);
        return () =>
          apply(
            storyboard.id,
            [
              {
                type: "development.start",
                planRevision,
                sceneId,
                sliceId: "workshop",
                afterClaimId: null,
                claimId: "fixture-claim",
              },
            ],
            true,
          );
      },
      async development(enabled: boolean) {
        const result = await page.evaluate(
          async ({ id, enabled }) => {
            const path = "/api/projects/" + id + "/development-mode";
            const current = await fetch(path);
            const etag = current.headers.get("etag");
            if (!current.ok || !etag)
              throw Error("Could not read the isolated Loom mode");
            const changed = await fetch(path, {
              method: "PUT",
              headers: { "content-type": "application/json", "if-match": etag },
              body: JSON.stringify({ enabled }),
            });
            return { status: changed.status, body: await changed.text() };
          },
          { id: projectId, enabled },
        );
        assert.equal(result.status, 200, result.body);
      },
      close: () => app.close() as Promise<void>,
    };
  } catch (error) {
    await app.close();
    throw error;
  }
}
