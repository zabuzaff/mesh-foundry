import { withCompositionSlots } from "./composition-fixture.js";
import sharp from "sharp";
import { legacyFixture } from "./legacy-fixture.js";
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { extractFamilyMeasurements } from "../server/family-measurements.js";
import { makeApp } from "../server/app.js";
import { sceneLoomLibraryId } from "../server/store.js";
import {
  checklistDigest,
  checklistRequests,
  verifiedChecklist,
} from "../server/checklists.js";
const capture = process.argv.includes("--capture");
const shots = capture
  ? await mkdtemp(join(tmpdir(), "mesh-foundry-glass-shots-"))
  : undefined;
if (shots) console.log("Glass studio screenshots:", shots);
const root = await mkdtemp(join(tmpdir(), "mesh-foundry-browser-"));
process.env.MESH_FOUNDRY_DATA_DIR = root;
const port = capture
  ? Number(process.env.MESH_FOUNDRY_CAPTURE_PORT ?? 4325)
  : 4324;
const url = `http://127.0.0.1:${port}`;
let service = await makeApp(root, port);
const fixture = resolve("artifacts/authoring-proof");
const files: { kind: "model" | "blend"; path: string }[] = [
  { kind: "model", path: join(fixture, "human.glb") },
  { kind: "blend", path: join(fixture, "human.blend") },
];
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  await service.app.listen({ host: "127.0.0.1", port });
  const legacy = await legacyFixture(
    "proof",
    "Authoring proof",
    "characters",
    "human",
    [
      { id: "base", stage: "study", summary: "Original palette", files },
      {
        id: "material-study",
        stage: "model",
        summary: "Material study",
        files: [
          { kind: "model", path: join(fixture, "human-edited.glb") },
          { kind: "blend", path: join(fixture, "human-edited.blend") },
        ],
      },
    ],
    1,
  );
  legacy.project.categories[0].name = "Characters";
  legacy.project.assets[0].name = "Human base";
  legacy.project.acceptance.push({
    revisionId: "base",
    at: new Date().toISOString(),
  });
  legacy.project.accepted.human = "base";
  const image = join(root, "study-sheet.png");
  await sharp({
    create: { width: 850, height: 480, channels: 3, background: "#ddd3bf" },
  })
    .composite([
      {
        input: Buffer.from(
          '<svg width="850" height="480"><g fill="none" stroke="#655b52" stroke-width="2"><path d="M65 350h720M65 170h720M250 95v265M600 95v265" stroke-dasharray="5 9"/><circle cx="250" cy="168" r="29"/><path d="M205 285q0-80 45-80t45 80m-60-22-10 80m40-80 10 80"/><circle cx="600" cy="168" r="29"/><path d="M570 285q0-80 30-80t30 80m-40-22-5 80m20-80 10 80"/></g><text x="68" y="77" fill="#4d4540" font-size="22">Human base · technical fixture</text></svg>',
        ),
      },
    ])
    .png()
    .toFile(image);
  async function seed(
    bundle: Awaited<ReturnType<typeof service.store.bundle>>,
    name: string,
  ) {
    if (!capture) return service.store.importBundle(bundle);
    const path = join(root, name + ".json");
    await writeFile(path, JSON.stringify(bundle));
    await promisify(execFile)(
      process.execPath,
      ["node_modules/tsx/dist/cli.mjs", "scripts/cli.ts", "import", path],
      {
        env: { ...process.env, MESH_FOUNDRY_DATA_DIR: root },
        timeout: 15000,
      },
    );
  }
  if (capture)
    await writeFile(
      join(root, "runtime.json"),
      JSON.stringify({ url, token: service.agentToken }),
      { mode: 0o600 },
    );
  await seed(legacy, "base");
  await service.store.apply("proof", {
    requestId: "glass-concept",
    expectedVersion: 1,
    operations: [
      {
        type: "revision.publish",
        id: "concept-proof",
        assetId: "human",
        stage: "sketch",
        summary: "A proportion study for the proof model.",
        files: [{ kind: "image", path: image }],
        fixture: true,
        toolVersions: {},
      },
      {
        type: "asset.create",
        asset: {
          id: "stool",
          name: "Studio stool",
          categoryId: "characters",
          purpose: "Composition fixture",
        },
      },
      {
        type: "revision.publish",
        id: "stool-concept",
        assetId: "stool",
        stage: "sketch",
        summary: "Seat proportions.",
        files: [{ kind: "image", path: image }],
        fixture: true,
        toolVersions: {},
      },
    ],
  });
  const libraryBundle = await service.store.bundle("proof");
  // Match the UI's stage and asset ordering after a real concept → model progression.
  const model = libraryBundle.project.revisions.splice(1, 1)[0];
  libraryBundle.project.revisions.splice(2, 0, model);
  const visualFixture = {
    ...libraryBundle,
    project: {
      ...libraryBundle.project,
      id: "glass-proof",
      name: "Glass studio proof",
    },
  };
  await seed(visualFixture, "glass");
  const fixtureProject = visualFixture.project.id;
  const openProject = await legacyFixture(
    "empty-studio",
    "Empty studio",
    "empty",
    "vacant",
    [],
  );
  openProject.project.categories = [];
  openProject.project.assets = [];
  await seed(openProject, "empty");

  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  context.setDefaultTimeout(12000);
  await context.addInitScript(() => {
    if (!localStorage.getItem("mf-project"))
      localStorage.setItem("mf-project", "glass-proof");
  });
  const page = await context.newPage();
  const errors: string[] = [],
    failed: string[] = [];
  let expected401 = false;
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (
      response.status() >= 400 &&
      !(expected401 && [401, 503].includes(response.status()))
    )
      failed.push(response.url());
  });
  async function shot(name: string) {
    if (shots) await page.screenshot({ path: join(shots, name + ".png") });
  }
  async function choose(label: string, value: string) {
    await page.getByRole("combobox", { name: label, exact: true }).click();
    await page.getByRole("option", { name: value, exact: true }).click();
  }
  async function checkCopy(label: string, expected: string[]) {
    await page.getByRole("button", { name: label, exact: true }).click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    for (const text of expected) assert(copied.includes(text), text);
    assert(!copied.includes(service.agentToken));
  }
  const nav = page.getByRole("navigation", { name: "Studio navigation" });
  const guardViewport = () =>
    expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
  const card = page.locator(".asset-card").filter({ hasText: "Human base" });
  const reviewTab = page.getByRole("tab", { name: /^Review/ });
  const revisionsTab = page.getByRole("tab", { name: "Revisions" });
  const filesTab = page.getByRole("tab", { name: "Files" });
  const feedback = page.getByRole("textbox", { name: "Feedback", exact: true });
  const play = page.getByRole("button", { name: "Play", exact: true });
  const pause = page.getByRole("button", { name: "Pause", exact: true });
  const switchStage = (name: string) =>
    page
      .getByRole("group", { name: "Stage", exact: true })
      .getByRole("button", { name: new RegExp(name + "$") });

  await page.goto(url);
  await expect(card).toBeVisible();
  await expect(nav.getByRole("button", { name: "Open asset" })).toBeDisabled();
  const navHome = nav.getByRole("button", { name: "Asset library" });
  await expect(navHome).toHaveAttribute("aria-current", "page");
  assert.notEqual(
    await navHome.evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgba(0, 0, 0, 0)",
  );
  await shot("01-library");
  await page.getByRole("button", { name: "Hide navigation" }).click();
  await expect(page.locator("#studio-rail")).toHaveJSProperty("inert", true);
  await expect(page.locator(".studio-canvas")).toHaveCSS("left", "8px");
  await shot("02-rail-hidden");
  await page.reload();
  await expect(page.locator("#studio-rail")).toHaveJSProperty("inert", true);
  await page.getByRole("button", { name: "Show navigation" }).click();
  await expect(navHome).toHaveAttribute("aria-current", "page");
  await nav.getByRole("button", { name: "How Foundry works" }).click();
  await expect(page.getByRole("dialog").locator("li")).toHaveCount(4);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    nav.getByRole("button", { name: "How Foundry works" }),
  ).toBeFocused();
  await navHome.focus();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("textbox", { name: "Search assets" });
  await expect(search).toBeFocused();
  await search.fill("missing");
  await expect(page.getByText("No assets match “missing”.")).toBeVisible();
  await search.fill("human");
  await page
    .getByRole("group", { name: "Filter assets" })
    .getByRole("button", { name: /Needs review/ })
    .click();
  await expect(
    card.locator(".track").getByText("Candidate").first(),
  ).toBeVisible();
  await expect(page.locator(".asset-card")).toHaveCount(1);
  await card.click();
  await expect(nav.getByRole("button", { name: "Open asset" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(switchStage("Model")).toHaveAttribute("aria-pressed", "true");
  const currentModel = page.getByRole("region", { name: "Current model" });
  const modelCanvas = currentModel.locator("canvas");
  await expect(currentModel.locator(".height-label")).toBeVisible();
  await choose("Animation clip", "walk");
  await play.click();
  const timeline = page.getByRole("slider", { name: "Animation time" });
  await expect
    .poll(async () => Number(await timeline.inputValue()))
    .toBeGreaterThan(0.2);
  await shot("03-model-mid-clip");
  await pause.click();
  const oldFrame = Math.round(Number(await timeline.inputValue()) * 24);
  await timeline.press("ArrowRight");
  assert.equal(
    Math.round(Number(await timeline.inputValue()) * 24),
    oldFrame + 1,
  );
  await timeline.press("ArrowLeft");
  assert.equal(Math.round(Number(await timeline.inputValue()) * 24), oldFrame);
  await page.getByRole("button", { name: "Front", exact: true }).press("Space");
  await expect(play).toBeVisible();
  await switchStage("Concept").click();
  await expect(page.locator(".concept-stage img")).toBeVisible();
  await shot("04-concept");
  await switchStage("Prototype").click();
  await expect(
    page.getByRole("region", { name: "Current model" }),
  ).toContainText("base");
  await switchStage("Model").click();
  const compare = page.getByRole("button", { name: "Compare", exact: true });
  await compare.click();
  await page
    .getByRole("dialog", { name: "Compare revision" })
    .getByRole("button", { name: /base/ })
    .click();
  await expect(page.locator(".workbench-views canvas")).toHaveCount(2);
  await expect(compare).toHaveAttribute("aria-pressed", "true");
  await shot("05-compare");
  await compare.click();
  await page.getByRole("button", { name: "Stop comparing" }).click();
  await expect(page.locator(".workbench-views canvas")).toHaveCount(1);
  await expect(compare).toHaveAttribute("aria-pressed", "false");

  const pin = page.getByRole("button", { name: "Pin feedback", exact: true });
  await pin.click();
  await expect(page.getByText(/Esc to cancel/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pin).toHaveAttribute("aria-pressed", "false");
  await filesTab.click();
  await pin.click();
  await shot("06-pin-mode");
  const box = (await modelCanvas.boundingBox())!;
  for (const y of [0.5, 0.45, 0.56, 0.37, 0.63]) {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * y);
    if (await page.getByText(/Pinned to /).count()) break;
  }
  await expect(feedback).toBeFocused();
  await feedback.fill("Adjust this hand.");
  await page
    .getByRole("button", { name: "Save feedback", exact: true })
    .click();
  const note = page
    .locator(".feedback-list article")
    .filter({ hasText: "Adjust this hand." });
  await expect(note.locator(".note-number")).toHaveText("1");
  assert((await service.store.read(fixtureProject)).feedback[0].pin);
  await shot("07-pin-saved");
  await reviewTab.press("ArrowRight");
  await expect(revisionsTab).toHaveAttribute("aria-selected", "true");
  await shot("08-revisions");
  await revisionsTab.press("ArrowRight");
  await expect(filesTab).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByRole("link", { name: /human-edited.glb/ }),
  ).toBeVisible();
  if (capture)
    await page
      .getByRole("button", { name: "Reference renders", exact: true })
      .click();
  await shot("09-files");

  // Leave the existing copy toast on screen while opening a real modal.
  const firstAction = page.getByRole("button", {
    name: "Copy developed model correction prompt",
  });
  await firstAction.click();
  await expect(
    page.getByRole("button", { name: "Copied", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Accept", exact: true }).click();
  const accept = page.getByRole("dialog", { name: "Accept this revision?" });
  await expect(accept).toContainText("Human base");
  await expect(accept).toContainText("material-study");
  await expect(accept).toContainText("Developed Model");
  const toast = page
    .locator("[data-sonner-toast]")
    .filter({ hasText: "Prompt copied" })
    .last();
  await expect(toast).toBeVisible();
  assert(
    Number(
      await toast.evaluate(
        (el) => getComputedStyle(el.closest("[data-sonner-toaster]")!).zIndex,
      ),
    ) > Number(await accept.evaluate((el) => getComputedStyle(el).zIndex)),
  );
  if (capture) await page.waitForTimeout(330);
  await shot("10-accept-with-toast");
  await accept.getByRole("button", { name: "Accept revision" }).click();
  await expect(
    page.getByText("Approved for Developed Model", { exact: true }),
  ).toBeVisible();
  assert.equal(
    (await service.store.read(fixtureProject)).accepted.human,
    "material-study",
  );

  // Check late responses, revision-specific drafts and owner session rotation.
  await reviewTab.click();
  await feedback.fill("Submitted draft");
  await page.route(
    `**/api/projects/${fixtureProject}/review`,
    async (route) => {
      const response = await route.fetch();
      await new Promise((done) => setTimeout(done, 450));
      await route.fulfill({ response });
    },
  );
  await page
    .getByRole("button", { name: "Save feedback", exact: true })
    .click();
  await feedback.fill("Newer unsaved draft");
  await expect(
    page.getByText("Submitted draft", { exact: true }),
  ).toBeVisible();
  await expect(feedback).toHaveValue("Newer unsaved draft");
  await page.unroute(`**/api/projects/${fixtureProject}/review`);
  await switchStage("Prototype").click();
  await expect(feedback).toHaveValue("");
  expected401 = true;
  await service.app.close();
  service = await makeApp(root, port);
  await service.app.listen({ host: "127.0.0.1", port });
  await feedback.fill("After restart");
  await page
    .getByRole("button", { name: "Save feedback", exact: true })
    .click();
  await expect(
    page.getByText("Studio reconnected. Your draft is preserved; save again."),
  ).toBeVisible();
  await expect(feedback).toHaveValue("After restart");
  await page
    .getByRole("button", { name: "Save feedback", exact: true })
    .click();
  await expect(page.getByText("After restart", { exact: true })).toBeVisible();
  expected401 = false;
  if (capture)
    await writeFile(
      join(root, "runtime.json"),
      JSON.stringify({ url, token: service.agentToken }),
      { mode: 0o600 },
    );

  await page.getByRole("button", { name: /Service status/ }).click();
  const servicePopover = page.getByRole("dialog", { name: "Service status" });
  await expect(servicePopover).toContainText("127.0.0.1:" + port);
  await expect(servicePopover).toContainText("Strict mode");
  await shot("13-service");
  await page.keyboard.press("Escape");

  if (capture) {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.reload();
    await expect(page.locator("#studio-rail")).toHaveJSProperty("inert", true);
    await expect(card).toBeVisible();
    await shot("14-phone-library");
    await card.click();
    await expect(currentModel.locator(".height-label")).toBeVisible();
    await guardViewport();
    await expect(switchStage("Concept")).toBeInViewport();
    await expect(
      page.getByRole("combobox", { name: "Asset", exact: true }),
    ).toHaveText(/Human base/);
    await shot("15-phone-workbench");
    await page.getByRole("button", { name: "Expand inspector" }).click();
    await expect(
      page.getByRole("button", { name: "Collapse inspector" }),
    ).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.reload();
  } else {
    await navHome.click();
    await search.fill("");
    await page.getByRole("button", { name: /^All / }).click();
  }
  const publish = (id: string, parentId?: string) => ({
    type: "revision.publish",
    id,
    assetId: "draft-fixture",
    stage: "sketch",
    summary: id,
    parentId,
    files: [{ kind: "image", path: image }],
    toolVersions: {},
  });
  const fixtureEdit = async (requestId: string, operations: unknown[]) =>
    service.store.apply(fixtureProject, {
      requestId,
      expectedVersion: (await service.store.read(fixtureProject)).version,
      operations,
    });
  await fixtureEdit("new-asset", [
    {
      type: "asset.create",
      asset: {
        id: "draft-fixture",
        categoryId: "characters",
        name: "Draft fixture",
        purpose: "",
      },
    },
  ]);
  await page
    .locator(".asset-card")
    .filter({ hasText: "Draft fixture" })
    .click();
  await expect(page.getByText("No revisions yet.")).toBeVisible();
  await fixtureEdit("new-revision", [publish("draft-first")]);
  await expect(feedback).toBeVisible();
  await feedback.fill("Keep this exact revision draft");
  await fixtureEdit("next-revision", [publish("draft-next", "draft-first")]);
  await revisionsTab.click();
  await expect(
    page
      .locator(".revision-timeline")
      .getByRole("button", { name: /draft-next/ }),
  ).toBeVisible();
  await expect(
    page.locator('.revision-timeline button[aria-current="true"]'),
  ).toContainText("draft-first");
  await reviewTab.click();
  await expect(feedback).toHaveValue("Keep this exact revision draft");
  await navHome.click();
  await choose("Project", "Empty studio");
  await expect(page.getByText("Your next idea starts here.")).toBeVisible();
  await nav.getByRole("button", { name: "Open asset" }).click();
  await expect(
    page.getByRole("combobox", { name: "Asset", exact: true }),
  ).toHaveText(/Draft fixture/);
  await navHome.click();
  await choose("Project", "Authoring proof");
  await nav.getByRole("button", { name: "Compositions", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "No compositions yet" }),
  ).toBeVisible();
  await shot("11-compositions-empty");
  await page.getByRole("button", { name: "Browse accepted assets" }).click();
  await page.getByRole("button", { name: /^All / }).click();
  await card.click();
  await switchStage("Model").click();
  await page.getByRole("button", { name: "Accept", exact: true }).click();
  await page
    .getByRole("button", { name: "Accept revision", exact: true })
    .click();
  await expect(
    page.getByText("Approved for Developed Model", { exact: true }),
  ).toBeVisible();
  console.log("Library, workbench, and session checks pass");
  const proof = await service.store.read("proof");
  const sharedCurrent = { assetId: "human", revisionId: "material-study" };
  await service.store.apply("proof", {
    requestId: "shared-browser-propose",
    expectedVersion: proof.version,
    operations: [
      ...["North", "South"].map((name) => ({
        type: "asset.create",
        asset: {
          id: name.toLowerCase(),
          name,
          categoryId: "characters",
          purpose: "",
          base: sharedCurrent,
        },
      })),
      {
        type: "shared.propose",
        amendment: {
          id: "browser-amendment",
          current: sharedCurrent,
          proposedRevisionId: "material-successor",
          invariantChange: "Preserve the base dimensions and rest pose.",
          rationale: "Refine the shared materials for seated scenes.",
        },
      },
    ],
  });
  await revisionsTab.click();
  await expect(page.getByText("Affects 2 variants")).toBeVisible();
  const amendmentPanel = page.locator(".shared-revisions");
  await amendmentPanel
    .getByRole("button", { name: "Approve amendment", exact: true })
    .click();
  await expect(page.getByText("Approved for build")).toBeVisible();
  await service.store.apply("proof", {
    requestId: "shared-browser-publish",
    expectedVersion: (await service.store.read("proof")).version,
    operations: [
      {
        type: "revision.publish",
        id: "material-successor",
        assetId: "human",
        parentId: "material-study",
        stage: "model",
        summary: "Shared successor",
        amendmentId: "browser-amendment",
        files,
        toolVersions: {},
      },
    ],
  });
  const repinAll = amendmentPanel.getByRole("button", {
    name: "Repin all 2 variants",
  });
  await expect(repinAll).toBeVisible();
  await amendmentPanel.scrollIntoViewIfNeeded();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await repinAll.click();
  await expect(page.getByText("0 variants remain pinned")).toBeVisible();
  const updatedProof = await service.store.read("proof");
  assert.deepEqual(updatedProof.sharedRepins?.[0].variantAssetIds, [
    "north",
    "south",
  ]);
  console.log("Shared revision approval and repinning checks pass");
  const compositionFixture = await service.store.bundle("proof");
  const checklistBody = {
    format: "scene-rehearsal-approved-checklist",
    version: 1,
    units: { length: "meter", up: "Y", rotation: "euler-xyz-radians" },
    source: {
      loomProjectId: "fixture-game",
      storyboardId: "fixture-board",
      sceneId: "fixture-office",
      loomContentRevision: 1,
      draftId: "8".repeat(64),
      sceneRevision: 1,
      checklistRevision: 1,
      contentDigest: checklistDigest("seat posture"),
    },
    characterSpec: {
      id: "proof-body",
      version: 1,
      revision: "base",
      evidenceDigest: checklistDigest("rig evidence"),
    },
    approval: { approvedAt: "2026-11-25T00:00:00.000Z" },
    items: [
      {
        type: "asset",
        id: "body-requirement",
        label: "Body requirement",
        assetId: "human",
        name: "Human base",
        dimensions: [0.5, 1.5, 0.5],
        pivot: { anchor: "base-center", position: [0, 0, 0] },
        clearances: [
          {
            id: "body-zone",
            label: "Body zone",
            center: [0, 1, 0],
            size: [1, 2, 1],
            rotationEuler: [0, 0, 0],
          },
        ],
        scaleReference: { assetId: "human", label: "Human base", height: 1.5 },
      },
      { type: "space", id: "office", label: "Office", dimensions: [4, 3, 4] },
      {
        type: "placement",
        id: "office-seat",
        label: "Office seat",
        assetId: "human",
        spaceId: "office",
        position: [0, 0, 0],
        rotationEuler: [0, 0, 0],
      },
      {
        type: "behavior",
        id: "reach",
        label: "Reach",
        name: "Reach",
        trigger: "When seated",
        pin: { type: "asset", assetId: "human", placementId: "office-seat" },
        anchor: { spaceId: "office", position: [0, 0, 0], facingYaw: 0 },
        pose: "sit",
        durationSeconds: 1,
        loop: { mode: "once" },
        reachTargets: [
          { id: "hand", channel: "rightHand", position: [0.3, 0.82, 0] },
        ],
        clearances: [],
        props: [],
      },
    ],
  };
  const checklist = verifiedChecklist({
    ...checklistBody,
    specDigest: checklistDigest(checklistBody),
  });
  const compositionProjectId = sceneLoomLibraryId(
    checklist.source.loomProjectId,
  );
  const requests = checklistRequests(checklist);
  Object.assign(compositionFixture.project, {
    id: compositionProjectId,
    name: "Composition proof",
    sceneLoomProjectId: checklist.source.loomProjectId,
    checklistImports: [checklist],
    conceptRequests: requests,
  });
  const pinnedModel = compositionFixture.project.revisions.find(
    ({ id }) => id === sharedCurrent.revisionId,
  )!;
  pinnedModel.conceptRequestId = requests[0].id;
  pinnedModel.sourceChecklist = requests[0].sourceChecklist;
  compositionFixture.project.accepted.human = pinnedModel.id;
  await seed(compositionFixture, "composition");
  const bakeFile = join(root, "browser-composition.glb");
  await writeFile(
    bakeFile,
    withCompositionSlots(
      await readFile(join(fixture, "human.glb")),
      ["seated-character", "fixture-prop"],
      "static-mesh",
    ),
  );
  const modelSourceHash = createHash("sha256")
    .update(await readFile(bakeFile))
    .digest("hex");
  const familyModelHash = compositionFixture.project.revisions
    .find(({ id }) => id === sharedCurrent.revisionId)!
    .files.find(({ kind }) => kind === "model")!.hash;
  const rig = await extractFamilyMeasurements(
    Buffer.from(compositionFixture.blobs[familyModelHash], "base64"),
    { requiredProperties: [], requiredBones: ["hips"] },
  );
  await service.store.apply(compositionProjectId, {
    requestId: "composition-browser-publish",
    expectedVersion: compositionFixture.project.version,
    operations: [
      {
        type: "family.declare",
        declaration: {
          id: "browser-family",
          revisionId: "browser-family-r1",
          name: "Browser family",
          base: sharedCurrent,
          basis: {
            version: 1,
            space: "asset-local-y-up-metres",
            method: "Fixture joint",
          },
          requiredProperties: [],
          requiredBones: Object.keys(rig.bones),
          baseline: {
            sourceHash: familyModelHash,
            properties: {},
            bones: {},
          },
        },
      },
      {
        type: "composition.publish",
        compositionId: "seated-worktable",
        name: "Seated worktable",
        revision: {
          id: "worktable-r1",
          game: {
            identity: "Fixture game",
            commit: "0123456789abcdef".repeat(2) + "01234567",
          },
          change: "Review the seated clip with the pinned body.",
          reason: "Check posture in context.",
          parts: [
            {
              slotId: "seated-character",
              ...sharedCurrent,
              specRequestId: requests[0].id,
            },
            { slotId: "fixture-prop", assetId: "human", revisionId: "base" },
          ],
          bake: {
            path: bakeFile,
            tool: "Blender fixture",
            reachFrames: {
              "seated-character": {
                placementId: "office-seat",
                pelvisBoneId: "hips",
                allowedReach: {
                  reach: {
                    rightHand: {
                      metres: 0.32,
                      basis: "Measured seated reach in the pinned fixture rig",
                    },
                  },
                },
                sceneToComposition: {
                  position: [0.1, 0, 0],
                  rotationEuler: [0, 0, 0],
                  scale: [1, 1, 1],
                },
              },
            },
            clips: updatedProof.revisions
              .find(({ id }) => id === "base")!
              .clips.map(({ name }) => ({
                name,
                source: "fixtures/motion.ts",
                sourceHash: modelSourceHash,
              })),
            measurements: [
              {
                id: "reach",
                value: 0.3,
                unit: "m",
                basis: "Fixture reach measurement",
              },
            ],
          },
        },
      },
    ],
  });
  await page.getByRole("button", { name: "Compositions", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "No compositions yet" }),
  ).toBeVisible();
  await checkCopy("Copy game bake prompt", [
    "Stage: combined-asset game bake",
    "New composition.",
    "the exact pinned Foundry parts and placements",
    "composition.publish",
    "Handoff: owner and game agent",
  ]);
  await choose("Project", "Composition proof");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(
    page.getByRole("heading", { name: "Seated worktable" }),
  ).toBeVisible();
  const stage = page.getByRole("region", { name: "Composition preview" });
  await expect(stage.locator("canvas")).toBeVisible();
  await expect(stage.getByRole("status")).toHaveCount(0);
  await expect(stage.getByRole("alert")).toHaveCount(0);
  await expect(
    page.getByText("Unknown · no live game comparison"),
  ).toBeVisible();
  await expect(
    page.getByText(modelSourceHash, { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByText(checklist.source.contentDigest, { exact: true }),
  ).toBeVisible();
  await checkCopy("Copy game bake prompt", [
    "Stage: combined-asset game bake",
    "exact parent revision worktable-r1",
    "seated-character",
    "fixture-prop",
    checklist.source.contentDigest,
    modelSourceHash,
    "one default-scene GLB root named for each slot",
    "Handoff: owner and game agent",
  ]);
  await choose("Animation clip", "walk");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  const animationTime = page.getByRole("slider", { name: "Animation time" });
  await expect
    .poll(async () => Number(await animationTime.inputValue()))
    .toBeGreaterThan(0.1);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Play", exact: true }),
  ).toBeVisible();
  await shot("12-composition-fixture");

  const placementEditor = page.getByRole("region", { name: "Edit placement" });
  const positionX = placementEditor
    .getByRole("group", { name: "Position (m)" })
    .getByRole("spinbutton", { name: "X" });
  await expect(
    placementEditor.getByText(/^Fail · 0.400 m to target · 0.320 m allowed/),
  ).toBeVisible();
  await positionX.fill("1.25");
  await expect(placementEditor).toContainText(/Fail · move bounds at least/);
  await positionX.fill("0.25");
  await expect(
    placementEditor.getByText(/^Pass · 0.150 m to target · 0.320 m allowed/),
  ).toBeVisible();
  await expect(
    placementEditor.getByText(/Pass · nearest bounds are/),
  ).toBeVisible();
  await placementEditor.getByRole("button", { name: "Save placement" }).click();
  await expect(
    page.getByText("Bake measurements are stale for this placement."),
  ).toBeVisible();
  const patch = page.getByRole("link", {
    name: "Apply to game · download patch",
  });
  const exported = JSON.parse(
    decodeURIComponent((await patch.getAttribute("href"))!.split(",")[1]),
  );
  assert.deepEqual(exported.overrides[0].position, [0.25, 0, 0]);

  const canvas = stage.locator("canvas");
  async function gizmoPoints(channel: number, edge = false) {
    // Clear hover colour before sampling the visible axes.
    await page.mouse.move(1, 1);
    await page.waitForTimeout(90);
    const pixels = await sharp(await canvas.screenshot())
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const points: { x: number; y: number }[] = [];
    for (let offset = 0; offset < pixels.data.length; offset += 4) {
      if (
        pixels.data[offset + channel] > 180 &&
        [0, 1, 2].every(
          (other) => other === channel || pixels.data[offset + other] < 80,
        )
      ) {
        points.push({
          x: (offset / 4) % pixels.info.width,
          y: Math.floor(offset / 4 / pixels.info.width),
        });
      }
    }
    assert.ok(points.length, "The gizmo axis should be visible");
    const fractions = edge ? [0.05, 0.25, 0.45, 0.65, 0.85, 0.95] : [0.5];
    if (edge) points.sort((a, b) => b.x - a.x || b.y - a.y);
    const bounds = (await canvas.boundingBox())!;
    return fractions.map((fraction) => {
      const axis = points[Math.floor(points.length * fraction)];
      return { x: bounds.x + axis.x, y: bounds.y + axis.y };
    });
  }
  const [start] = await gizmoPoints(0);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 45, start.y, { steps: 8 });
  await expect(positionX).not.toHaveValue("0.25");
  await expect(
    placementEditor.getByText(/^Pass · 0.150 m to target · 0.320 m allowed/),
  ).toHaveCount(0);
  await canvas.dispatchEvent("pointercancel", { pointerId: 1 });
  await page.mouse.up();
  await expect(positionX).toHaveValue("0.25");
  const afterCancel = await service.store.read(compositionProjectId);
  assert.equal(afterCancel.compositions![0].revisions.length, 2);

  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 45, start.y, { steps: 8 });
  await expect(positionX).not.toHaveValue("0.25");
  await page.mouse.up();
  await expect
    .poll(async () => {
      const project = await service.store.read(compositionProjectId);
      return project.compositions![0].revisions.length;
    })
    .toBe(3);
  for (const gesture of [
    {
      button: "Rotate",
      channel: 2,
      dx: 0,
      dy: 45,
      group: "Rotation (degrees)",
      axis: "Z",
      count: 4,
    },
    {
      button: "Scale",
      channel: 0,
      dx: 45,
      dy: 0,
      group: "Scale",
      axis: "X",
      count: 5,
    },
  ]) {
    await placementEditor.getByRole("button", { name: gesture.button }).click();
    const field = placementEditor
      .getByRole("group", { name: gesture.group, exact: true })
      .getByRole("spinbutton", { name: gesture.axis });
    const before = await field.inputValue();
    let changed = false;
    for (const handle of await gizmoPoints(gesture.channel, true)) {
      await page.mouse.move(handle.x, handle.y);
      await page.mouse.down();
      await page.mouse.move(handle.x + gesture.dx, handle.y + gesture.dy, {
        steps: 8,
      });
      if ((await field.inputValue()) !== before) {
        await page.mouse.up();
        changed = true;
        break;
      }
      await canvas.dispatchEvent("pointercancel", { pointerId: 1 });
      await page.mouse.up();
    }
    assert(
      changed,
      `The ${gesture.button} gizmo should change ${gesture.axis}`,
    );
    await expect
      .poll(async () => {
        const project = await service.store.read(compositionProjectId);
        return project.compositions![0].revisions.length;
      })
      .toBe(gesture.count);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await placementEditor.scrollIntoViewIfNeeded();
  await page.setViewportSize({ width: 1440, height: 900 });

  console.log("Composition placement and gizmo checks pass");
  const preview = await service.store.sharedAmendmentImpact(
    compositionProjectId,
    "browser-amendment",
  );
  await service.store.apply(
    compositionProjectId,
    {
      requestId: "composition-browser-repin",
      expectedVersion: preview.version,
      action: {
        type: "shared.repin",
        amendmentId: "browser-amendment",
        from: sharedCurrent,
        to: { assetId: "human", revisionId: "material-successor" },
        ...preview.impact,
      },
    },
    true,
  );
  await expect(stage.getByText("Bake out of date")).toBeVisible();
  const repinnedHead = (await service.store.read(compositionProjectId))
    .compositions![0].headRevisionId;
  await checkCopy("Copy game bake prompt", [
    "exact parent revision " + repinnedHead,
    "This head needs a fresh bake.",
    "Earlier decoded roots are historical context",
    "material-successor",
  ]);
  await expect(stage.locator("canvas")).toHaveCount(0);
  await expect(
    page.getByRole("group", { name: "Animation transport" }),
  ).toHaveCount(0);
  await expect(
    page.getByText("seated-character · human / material-successor"),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const revisionChoice = page.getByRole("combobox", {
    name: "Composition revision",
  });
  const viewBake = page.getByRole("button", {
    name: "View last baked revision",
  });
  await viewBake.focus();
  await page.keyboard.press("Enter");
  await expect(revisionChoice).toBeFocused();
  await expect(stage.getByText("Historical revision")).toBeVisible();
  await expect(stage.locator("canvas")).toBeVisible();
  await expect(stage.getByRole("status")).toHaveCount(0);
  await expect(
    page.getByText("seated-character · human / material-study"),
  ).toBeVisible();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await expect(
    page.getByText(checklist.source.contentDigest, { exact: true }),
  ).toBeVisible();
  await revisionChoice.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(revisionChoice).toBeFocused();
  await choose("Project", "Empty studio");
  await expect(
    page.getByRole("heading", { name: "No compositions yet" }),
  ).toBeVisible();
  await expect(stage).toHaveCount(0);
  const archiveFixture = await legacyFixture(
    "study-history-proof",
    "Study history proof",
    "Archive",
    "archived-prop",
    [
      { id: "inspect-first", stage: "study", files },
      {
        id: "inspect-second",
        stage: "study",
        files,
        summary: "Review the second placement study",
      },
    ],
  );
  archiveFixture.project.compositionHistory = {
    sourceProjectId: "historical-proof",
    revisions: archiveFixture.project.revisions,
    assets: archiveFixture.project.assets,
    decisions: [],
    feedback: [],
    acceptance: [],
    accepted: { "archived-prop": "inspect-second" },
    renderSets: [],
    handoffs: [],
  };
  archiveFixture.project.revisions = [];
  archiveFixture.project.assets = [];
  await seed(archiveFixture, "archive");
  await choose("Project", "Study history proof");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "View study history" }).click();
  await expect(
    page.getByRole("heading", { name: "Study history" }),
  ).toBeVisible();
  await expect(
    page.getByText("Selected in the original library."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Accept this revision" }),
  ).toHaveCount(0);
  const archiveDownload = page.waitForEvent("download");
  await page.getByRole("link", { name: "human.glb", exact: true }).click();
  assert.equal(
    createHash("sha256")
      .update(await readFile(await (await archiveDownload).path()))
      .digest("hex"),
    archiveFixture.project.compositionHistory.revisions[1].files[0].hash,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await choose("Archived study", "archived-prop · Legacy technical fixture");
  await expect(page.locator(".select-menu")).toHaveCount(0);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await page.getByRole("button", { name: "Back to compositions" }).click();
  await expect(
    page.getByRole("heading", { name: "No compositions yet" }),
  ).toBeVisible();
  assert.deepEqual(errors, []);
  assert.deepEqual(failed, []);
  console.log("Studio browser checks pass");
} finally {
  await browser?.close();
  await service.app.close();
  await rm(root, { recursive: true, force: true });
}
