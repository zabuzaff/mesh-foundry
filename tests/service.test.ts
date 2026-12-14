import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { makeApp } from "../server/app";

test("service status reports stable startup metadata without a session", async () => {
  const root = await mkdtemp(join(tmpdir(), "mf-service-"));
  const port = 4325;
  const { app } = await makeApp(root, port);
  try {
    const get = () =>
      app.inject({
        url: "/api/service",
        headers: { host: "127.0.0.1:" + port },
      });
    const response = await get();
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["cache-control"], "no-store");
    const metadata = response.json();
    const head = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      encoding: "utf8",
    }).trim();
    const dirty = execFileSync("git", ["status", "--porcelain"], {
      encoding: "utf8",
    }).trim();
    assert.deepEqual(metadata, {
      address: "127.0.0.1",
      port,
      pid: process.pid,
      revision: head + (dirty ? "+uncommitted" : ""),
      dataRoot: root,
      startedAt: new Date(metadata.startedAt).toISOString(),
    });
    assert.deepEqual((await get()).json(), metadata);
  } finally {
    await app.close();
    await rm(root, { recursive: true, force: true });
  }
});
