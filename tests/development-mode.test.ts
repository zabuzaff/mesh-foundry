import assert from "node:assert/strict";
import { test } from "node:test";
import { legacyFixture } from "../scripts/legacy-fixture.js";
import { checklistDigest, verifiedChecklist } from "../server/checklists.js";
import { readDevelopmentMode } from "../server/development-mode.js";
import { notLive } from "../shared/progression.js";

test("mode follows exact current checklist scenes and rejects invalid Loom responses", async () => {
  const { project } = await legacyFixture(
    "proof",
    "Proof",
    "props",
    "chair",
    [],
  );
  project.sceneLoomProjectId = "loom-proof";
  function checklist(revision: number, listChair: boolean) {
    const body = {
      format: "scene-rehearsal-approved-checklist",
      version: 1,
      units: { length: "meter", up: "Y", rotation: "euler-xyz-radians" },
      source: {
        loomProjectId: "loom-proof",
        storyboardId: "proof-storyboard",
        sceneId: "office",
        loomContentRevision: 1,
        draftId: "a".repeat(64),
        sceneRevision: revision,
        checklistRevision: revision,
        contentDigest: checklistDigest(revision),
      },
      approval: { approvedAt: "2026-11-25T00:00:00.000Z" },
      items: listChair
        ? [
            {
              type: "asset",
              id: "chair-item",
              label: "Chair",
              assetId: "chair",
              name: "Chair",
              dimensions: [1, 1, 1],
              pivot: { anchor: "base-center", position: [0, 0, 0] },
              clearances: [],
              scaleReference: {
                assetId: "chair",
                label: "Fixture chair",
                height: 1,
              },
            },
          ]
        : [],
    };
    return verifiedChecklist({ ...body, specDigest: checklistDigest(body) });
  }
  project.checklistImports = [checklist(1, true)];
  const read = async (target: {
    projectId: string;
    storyboardId: string;
    sceneId?: string;
  }) => ({
    ...target,
    developmentStarted: true,
    ...(target.sceneId ? { strictOverride: true } : {}),
    effectiveMode: target.sceneId ? "strict" : "development",
    readAt: "2026-11-25T00:00:00.000Z",
  });
  const scope = new Set(["chair"]);
  assert.deepEqual(await readDevelopmentMode(project, read, scope), {
    live: true,
    effectiveMode: "strict",
  });
  assert.deepEqual(
    await readDevelopmentMode(
      project,
      async (target) => ({
        ...(await read(target)),
        storyboardId: "other-storyboard",
      }),
      scope,
    ),
    notLive,
  );
  assert.deepEqual(
    await readDevelopmentMode(
      project,
      async (target) => ({
        ...(await read(target)),
        effectiveMode: "development",
      }),
      scope,
    ),
    notLive,
  );
  assert.deepEqual(
    await readDevelopmentMode(
      project,
      async () => {
        throw Error("unavailable");
      },
      scope,
    ),
    notLive,
  );

  project.checklistImports.push(checklist(2, false));
  assert.deepEqual(await readDevelopmentMode(project, read, scope), {
    live: true,
    effectiveMode: "development",
  });
  assert.deepEqual(await readDevelopmentMode(project, read), {
    live: true,
    effectiveMode: "strict",
  });
});
