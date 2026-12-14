import { withCompositionSlots } from "./composition-fixture.js";
import type { Project } from "../shared/schema.js";
import sharp from "sharp";
import { legacyFixture } from "./legacy-fixture.js";
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm, mkdir, readFile, writeFile } from "node:fs/promises";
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
const root = await mkdtemp(join(tmpdir(), "mesh-foundry-browser-"));
const port = 4324,
  url = `http://127.0.0.1:${port}`;
let service = await makeApp(root, port);
const fixture = resolve("artifacts/authoring-proof");
const files: { kind: "model" | "blend"; path: string }[] = [
  { kind: "model", path: join(fixture, "human.glb") },
  { kind: "blend", path: join(fixture, "human.blend") },
];
const legacy = await legacyFixture(
  "proof",
  "Authoring proof",
  "characters",
  "human",
  [
    { id: "base", stage: "study", summary: "Original palette", files },
    {
      id: "material-study",
      stage: "study",
      summary: "Material study",
      files: [
        { kind: "model", path: join(fixture, "human-edited.glb") },
        { kind: "blend", path: join(fixture, "human-edited.blend") },
      ],
    },
  ],
  1,
);
legacy.project.assets[0].name = "Human base";
legacy.project.assets[0].purpose =
  "Editable human and motion study. Technical fixture.";
legacy.project.decisions.push({
  id: "fixture-status",
  text: "Technical fixtures, not accepted character designs.",
  createdAt: new Date().toISOString(),
});
await service.store.importBundle(legacy);
await service.app.listen({ host: "127.0.0.1", port });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  context.setDefaultTimeout(10000);
  const page = await context.newPage(),
    errors: string[] = [],
    failed: string[] = [];
  let expected401 = false;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400 && !(expected401 && [401, 503].includes(r.status())))
      failed.push(r.url());
  });
  async function choose(label: string, value: string) {
    await page.getByRole("combobox", { name: label, exact: true }).click();
    await page.getByRole("option", { name: value, exact: true }).click();
  }
  await page.goto(url);
  await page
    .getByRole("heading", { name: "Human base", exact: true })
    .waitFor();
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(700);
  await page.evaluate(() => document.fonts.ready);
  assert.deepEqual(
    await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return {
        ground: style.getPropertyValue("--ground").trim(),
        accent: style.getPropertyValue("--accent").trim(),
        wordmark: getComputedStyle(document.querySelector(".brand")!)
          .fontWeight,
        displayLoaded: document.fonts.check('800 28px "Syne Variable"'),
        uiLoaded: document.fonts.check('400 13px "DM Sans Variable"'),
      };
    }),
    {
      ground: "#101215",
      accent: "#abbcff",
      wordmark: "800",
      displayLoaded: true,
      uiLoaded: true,
    },
  );
  const projectMenu = page.getByRole("combobox", {
    name: "Project",
    exact: true,
  });
  await projectMenu.focus();
  await page.keyboard.press("ArrowDown");
  await page.getByRole("listbox").waitFor();
  await page.screenshot({
    path: "artifacts/studio-project-menu.png",
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  await expect(projectMenu).toBeFocused();
  await choose("Compare revision", "base");
  await page.locator("canvas").nth(1).waitFor();
  await choose("Animation clip", "walk");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForTimeout(450);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  const timeline = page.getByLabel("Animation time");
  await timeline.press("End");
  await page.waitForTimeout(120);
  const endPose = await page.locator("canvas").first().screenshot();
  await timeline.press("Home");
  for (let i = 0; i < 12; i++) await timeline.press("ArrowRight");
  await page.waitForTimeout(120);
  const middlePose = await page.locator("canvas").first().screenshot();
  assert(
    !endPose.equals(middlePose),
    "End-to-middle seeking must change the actual model pose",
  );
  await page.getByRole("button", { name: "Next frame", exact: true }).click();
  const next = Number(await timeline.inputValue());
  await page
    .getByRole("button", { name: "Previous frame", exact: true })
    .click();
  assert(Number(await timeline.inputValue()) < next);
  await page
    .getByRole("button", { name: "Restart animation", exact: true })
    .click();
  await expect(timeline).toHaveValue("0");
  await choose("Playback speed", "2×");
  await page
    .getByRole("button", { name: "Loop playback", exact: true })
    .click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Pause", exact: true }).waitFor();
  await expect(
    page.getByRole("button", { name: "Play", exact: true }),
  ).toBeVisible({ timeout: 4000 });
  assert.equal(Number(await timeline.inputValue()), 2);
  await page
    .getByRole("button", { name: "Restart animation", exact: true })
    .click();
  await choose("Playback speed", "1×");
  await page
    .getByRole("button", { name: "Loop playback", exact: true })
    .click();
  await page.getByRole("button", { name: "Animation", exact: true }).click();
  await page.getByRole("region", { name: "Animation takes" }).waitFor();
  await page.waitForTimeout(400);
  await page.evaluate(
    `window.collapseSamples=[];window.collapseDone=new Promise(resolve=>{const start=performance.now();function sample(){window.collapseSamples.push({present:!!document.querySelector('.clip-library'),y:document.querySelector('.review-toolbar').getBoundingClientRect().top});if(performance.now()-start<650)requestAnimationFrame(sample);else resolve();}requestAnimationFrame(sample);});void 0;`,
  );
  await page.getByRole("button", { name: "Assets", exact: true }).click();
  await page.evaluate(() => (window as any).collapseDone);
  const samples = await page.evaluate(
    () => (window as any).collapseSamples as { present: boolean; y: number }[],
  );
  const removed = samples.findIndex(
    (sample, index) =>
      index > 0 && !sample.present && samples[index - 1].present,
  );
  assert(removed > 0, "Clip panel must complete its exit");
  assert(
    Math.abs(samples[removed].y - samples[removed - 1].y) < 3,
    "Panel unmount must not cause a spacing jump",
  );

  await expect(
    page.getByRole("region", { name: "Animation takes" }),
  ).toHaveCount(0);
  await mkdir("artifacts", { recursive: true });
  await page.screenshot({
    path: "artifacts/studio-comparison.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Pin feedback", exact: true }).click();
  const box = (await page.locator("canvas").first().boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.5);
  await page.getByText(/Pinned to /).waitFor();
  const feedback = page.getByLabel("Feedback", { exact: true });
  await feedback.fill("Adjust this hand.");
  await page
    .getByRole("button", { name: "Save feedback", exact: true })
    .click();
  await page.getByText("Adjust this hand.", { exact: true }).waitFor();
  await page.reload();
  await page.getByText("Adjust this hand.", { exact: true }).waitFor();
  assert((await service.store.read("proof")).feedback[0].pin);
  await feedback.fill("Draft must survive live publication");
  const decisions = page.getByRole("button", {
    name: "Design decisions",
    exact: true,
  });
  await decisions.click();
  await expect(decisions).toHaveAttribute("aria-expanded", "false");
  await expect(feedback).toHaveValue("Draft must survive live publication");
  await decisions.click();
  const current = await service.store.read("proof");
  await service.store.apply("proof", {
    requestId: "live",
    expectedVersion: current.version,
    operations: [
      {
        type: "revision.publish",
        id: "live-candidate",
        assetId: "human",
        stage: "study",
        parentId: "base",
        summary: "Live publication",
        files,
        toolVersions: { Blender: "5.2.3" },
        fixture: true,
      },
    ],
  });
  await page.getByRole("button", { name: /live-candidate/ }).waitFor();
  await expect(feedback).toHaveValue("Draft must survive live publication");
  await expect(page.locator(".stage-label").first()).toContainText(
    "material-study",
  );
  await page
    .getByRole("button", { name: "3D Prototypes", exact: true })
    .click();
  await page.getByRole("button", { name: "More actions", exact: true }).click();
  await page
    .getByRole("menuitem", { name: "Copy revision prompt", exact: true })
    .click();
  const prompt = await page.evaluate(() => navigator.clipboard.readText());
  assert(prompt.includes(root));
  assert(prompt.includes("material-study"));
  assert(!prompt.includes(service.agentToken));
  let releaseOld!: () => void,
    signalCaptured!: () => void,
    held = false;
  const oldBlocked = new Promise<void>((resolve) => (releaseOld = resolve)),
    captured = new Promise<void>((resolve) => (signalCaptured = resolve));
  await page.route("**/api/projects/proof", async (route) => {
    if (held) return route.continue();
    held = true;
    const response = await route.fetch();
    signalCaptured();
    await oldBlocked;
    await route.fulfill({ response });
  });
  await captured;
  const beforeNew = await service.store.read("proof");
  await service.store.apply("proof", {
    requestId: "out-of-order",
    expectedVersion: beforeNew.version,
    operations: [
      {
        type: "revision.publish",
        id: "newer-candidate",
        assetId: "human",
        stage: "study",
        parentId: "base",
        summary: "Newer revision",
        files,
        toolVersions: { Blender: "5.2.3" },
        fixture: true,
      },
    ],
  });
  await page.getByRole("button", { name: /newer-candidate/ }).click();
  await feedback.fill("Preserve draft across stale refresh");
  releaseOld();
  await page.waitForTimeout(250);
  await expect(feedback).toHaveValue("Preserve draft across stale refresh");
  await expect(page.locator(".stage-label").first()).toContainText(
    "newer-candidate",
  );
  await page.unroute("**/api/projects/proof");
  await feedback.fill("Submitted draft");
  await page.route("**/api/projects/proof/review", async (route) => {
    const res = await route.fetch();
    await new Promise((r) => setTimeout(r, 450));
    await route.fulfill({ response: res });
  });
  await page
    .getByRole("button", { name: "Save feedback", exact: true })
    .click();
  await feedback.fill("Newer unsaved draft");
  await page.getByText("Submitted draft", { exact: true }).waitFor();
  await expect(feedback).toHaveValue("Newer unsaved draft");
  await page.unroute("**/api/projects/proof/review");
  await page
    .locator(".revision-trail button")
    .filter({ has: page.getByText("base", { exact: true }) })
    .click();
  await expect(feedback).toHaveValue("");
  // A real service restart rotates review credentials; first save refreshes the
  // session while preserving the draft, then an explicit retry succeeds.
  expected401 = true;
  await service.app.close();
  service = await makeApp(root, port);
  await service.app.listen({ host: "127.0.0.1", port });
  await feedback.fill("After restart");
  await page
    .getByRole("button", { name: "Save feedback", exact: true })
    .click();
  await page
    .getByText("Studio reconnected. Your draft is preserved; save again.")
    .waitFor();
  await expect(feedback).toHaveValue("After restart");
  await page
    .getByRole("button", { name: "Save feedback", exact: true })
    .click();
  await page.getByText("After restart", { exact: true }).waitFor();
  expected401 = false;
  await page
    .getByRole("button", { name: "Accept this revision", exact: true })
    .click();
  await page.getByRole("button", { name: "Accepted", exact: true }).waitFor();
  assert.equal((await service.store.read("proof")).accepted.human, "base");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({
    path: "artifacts/studio-narrow.png",
    fullPage: true,
  });
  await page.getByRole("combobox", { name: "Project", exact: true }).click();
  const menuBounds = (await page.getByRole("listbox").boundingBox())!;
  assert(menuBounds.x >= 0 && menuBounds.x + menuBounds.width <= 390);
  await page.screenshot({
    path: "artifacts/studio-menu-narrow.png",
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  await service.store.create({ id: "empty-studio", name: "Empty studio" });
  await page.reload();
  await choose("Project", "Empty studio");
  await page
    .getByRole("heading", { name: "Your next idea starts here." })
    .waitFor();
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({
    path: "artifacts/studio-empty-narrow.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.waitForTimeout(350);
  await page.screenshot({
    path: "artifacts/studio-empty-desktop.png",
    fullPage: true,
  });
  // Full creator progression, exercised only in this temporary library.
  const imagePath = join(root, "concept.png");
  await sharp({
    create: { width: 32, height: 32, channels: 4, background: "#abbcff" },
  })
    .png()
    .toFile(imagePath);
  await service.store.apply("empty-studio", {
    requestId: "concept-seed",
    expectedVersion: 0,
    operations: [
      { type: "category.create", id: "props", name: "Props" },
      {
        type: "asset.create",
        asset: {
          id: "crate",
          categoryId: "props",
          name: "Crate",
          purpose: "Progression fixture",
        },
      },
      {
        type: "revision.publish",
        id: "concept-r1",
        assetId: "crate",
        stage: "sketch",
        summary: "Concept fixture",
        files: [{ kind: "image", path: imagePath }],
        toolVersions: {},
        fixture: true,
      },
    ],
  });
  await page.getByRole("heading", { name: "Crate", exact: true }).waitFor();
  const prototypeCopy = page.getByRole("button", {
    name: "Copy 3D prototype prompt",
    exact: true,
  });
  const turnaroundCopy = page.getByRole("menuitem", {
    name: "Copy detailed 2D concept prompt",
    exact: true,
  });
  await expect(turnaroundCopy).toHaveCount(0);
  await expect(prototypeCopy).toHaveCount(0);
  await page
    .getByRole("button", { name: "Open in 2D Concepts", exact: true })
    .click();
  await expect(page.locator(".revision-actions")).toContainText("concept-r1");
  let writes = 0;
  page.on("request", (req) => {
    if (req.method() !== "GET") writes++;
  });
  const checkCopy = async (
    label: string,
    expected: string[],
    menu = "More actions",
  ) => {
    const before = await service.store.read("empty-studio"),
      beforeWrites = writes;
    const button = page.getByRole("button", { name: label, exact: true });
    const item = page
      .locator('.action-menu[data-state="open"]')
      .getByRole("menuitem", { name: label, exact: true });
    if (await button.isVisible()) {
      await button.click();
    } else {
      if (!(await item.isVisible())) {
        await page.getByRole("button", { name: menu, exact: true }).click();
      }
      await item.click();
      await expect(page.getByRole("menu")).toHaveCount(0);
    }
    const text = await page.evaluate(() => navigator.clipboard.readText());
    for (const value of expected) assert(text.includes(value), value);
    assert(!text.includes(service.agentToken));
    assert.equal(writes, beforeWrites);
    assert.deepEqual(await service.store.read("empty-studio"), before);
  };
  const projectActions = page.getByRole("button", {
    name: "Project actions",
    exact: true,
  });
  await projectActions.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("menuitem", { name: "Copy concept prompt" }),
  ).toBeFocused();
  await page.screenshot({
    path: "artifacts/studio-project-actions.png",
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await expect(projectActions).toBeFocused();
  await projectActions.click();

  await checkCopy("Copy concept prompt", [
    "project empty-studio",
    "Create one separate asset",
  ]);
  assert(
    !(await page.evaluate(() => navigator.clipboard.readText())).includes(
      "exact revision concept-r1",
    ),
  );
  await expect(
    page.getByRole("heading", { name: "Next on the worktable" }),
  ).toHaveCount(0);
  await checkCopy("Copy concept revision prompt", [
    "concept-r1",
    "stage sketch",
    "Stage: 2D Concept (sketch)",
    "Compare proportions, scale reference, pivot, clearance",
    "Handoff: owner for concept approval",
    "approval is not required for revision work",
  ]);
  await page
    .getByRole("button", { name: "3D Prototypes", exact: true })
    .click();
  await expect(
    page.getByText(
      "Select and approve an exact 2D Concept revision, then use its advancement prompt.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Copy stage prompt", exact: true }),
  ).toHaveCount(0);
  await expect(prototypeCopy).toHaveCount(0);
  await page.getByRole("button", { name: "2D Concepts", exact: true }).click();
  await page
    .getByRole("button", { name: "Accept this revision", exact: true })
    .click();
  await expect(prototypeCopy).toBeEnabled();
  await page.getByRole("button", { name: "More actions", exact: true }).click();
  await page.getByRole("menu").screenshot({
    path: "artifacts/studio-revision-actions.png",
    animations: "disabled",
  });
  await expect(turnaroundCopy).toHaveCount(0);
  await expect(
    page.getByRole("menuitem", {
      name: /3D detailed|concept (correction|review)/i,
    }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await checkCopy("Copy 3D prototype prompt", [
    "empty-studio",
    "crate",
    "concept-r1",
    "concept.png",
    "real, rotatable 3D geometry",
    "parentId concept-r1, stage study",
    root,
  ]);
  await page.screenshot({
    path: "artifacts/studio-concept-progression.png",
    fullPage: true,
  });
  // Wait on the empty destination stage while the agent publishes.
  await page
    .getByRole("button", { name: "3D Prototypes", exact: true })
    .click();
  await service.store.apply("empty-studio", {
    requestId: "prototype",
    expectedVersion: (await service.store.read("empty-studio")).version,
    operations: [
      {
        type: "revision.publish",
        id: "prototype-r1",
        parentId: "concept-r1",
        assetId: "crate",
        stage: "study",
        summary: "Prototype fixture",
        files,
        toolVersions: {},
        fixture: true,
      },
    ],
  });
  await expect(page.locator(".stage-label").first()).toContainText(
    "prototype-r1",
  );
  await expect(page.locator(".stage-empty")).toHaveCount(0);
  await expect(page.locator("canvas").first()).toBeVisible();
  // Once the arriving revision is selected, later candidates must not steal it.
  await service.store.apply("empty-studio", {
    requestId: "prototype-revision",
    expectedVersion: (await service.store.read("empty-studio")).version,
    operations: [
      {
        type: "revision.publish",
        id: "prototype-r2",
        parentId: "prototype-r1",
        assetId: "crate",
        stage: "study",
        summary: "Alternate prototype",
        files,
        toolVersions: {},
        fixture: true,
      },
    ],
  });
  await page
    .locator(".revision-trail button")
    .filter({ has: page.getByText("prototype-r2", { exact: true }) })
    .waitFor();
  await expect(page.locator(".stage-label").first()).toContainText(
    "prototype-r1",
  );
  await page.getByRole("button", { name: "All work", exact: true }).click();
  await page
    .getByRole("button", { name: "Open in 3D Prototypes", exact: true })
    .click();
  await page.locator(".asset-item.selected").click();
  await expect(page.locator(".revision-actions")).toContainText("prototype-r1");
  const developedCopy = page.getByRole("button", {
    name: "Copy developed model prompt",
    exact: true,
  });
  await expect(developedCopy).toHaveCount(0);
  assert.equal(
    (await service.store.read("empty-studio")).accepted.crate,
    "concept-r1",
  );
  await checkCopy("Copy 3D prototype review prompt", [
    "exact revision prototype-r1",
    "exact revision concept-r1",
    "capture the exact exported GLB",
    "Stage: 3D Prototype review",
    "Record dimension, pivot and scale measurements",
    "Handoff: the asset builder",
    "Number the images SS1, SS2",
    "clickable local file link using the absolute path",
    "finding.add",
    "Set revisionId to prototype-r1",
    "Optional direction",
    root,
  ]);
  await checkCopy("Copy revision prompt", [
    "parentId prototype-r1, stage study",
  ]);
  await service.store.apply("empty-studio", {
    requestId: "review-fixture",
    expectedVersion: (await service.store.read("empty-studio")).version,
    operations: [
      {
        type: "finding.add",
        id: "prototype-fit",
        revisionId: "prototype-r1",
        text: "SS1: Round the left join. Verify in profile.",
      },
      {
        type: "finding.add",
        id: "other-fit",
        revisionId: "prototype-r2",
        text: "Different candidate only.",
      },
    ],
  });
  await page
    .getByText("SS1: Round the left join. Verify in profile.", { exact: true })
    .waitFor();
  await checkCopy("Copy 3D prototype correction prompt", [
    "parentId prototype-r1, stage study",
    "SS1: Round the left join.",
    "Optional direction",
  ]);
  assert(
    !(await page.evaluate(() => navigator.clipboard.readText())).includes(
      "Different candidate only.",
    ),
  );
  await page
    .getByRole("button", { name: "Accept this revision", exact: true })
    .click();
  await expect(developedCopy).toBeEnabled();
  await checkCopy("Copy developed model prompt", [
    "prototype-r1",
    "human.blend",
    "do not recreate it from screenshots",
    "production requirements",
    "parentId prototype-r1, stage model",
  ]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({
    path: "artifacts/studio-prototype-progression-narrow.png",
    fullPage: true,
  });
  const originalGlb = await readFile(files[0].path);
  const originalJsonEnd = 20 + originalGlb.readUInt32LE(12);
  const embedded = JSON.parse(
    originalGlb.toString("utf8", 20, originalJsonEnd),
  );
  delete embedded.animations[0].name;
  const json = JSON.stringify(embedded);
  const jsonBytes = Buffer.from(json);
  const paddedJson = Buffer.alloc(Math.ceil(jsonBytes.length / 4) * 4, 32);
  jsonBytes.copy(paddedJson);
  const glb = Buffer.concat([
    originalGlb.subarray(0, 20),
    paddedJson,
    originalGlb.subarray(originalJsonEnd),
  ]);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(paddedJson.length, 12);
  const modelPath = join(root, "unnamed-clip.glb");
  await writeFile(modelPath, glb);
  await service.store.apply("empty-studio", {
    requestId: "developed",
    expectedVersion: (await service.store.read("empty-studio")).version,
    operations: [
      {
        type: "revision.publish",
        id: "model-r1",
        parentId: "prototype-r1",
        assetId: "crate",
        stage: "model",
        summary: "Developed fixture",
        files: [{ kind: "model", path: modelPath }, files[1]],
        toolVersions: {},
        fixture: true,
      },
    ],
  });
  const model = (await service.store.read("empty-studio")).revisions.find(
    (r) => r.id === "model-r1",
  )!;
  const modelFile = model.files.find((file) => file.kind === "model")!;
  const clipResponse = await fetch(
    `${url}/api/projects/empty-studio/revisions/model-r1/files/${modelFile.id}/clips`,
  );
  assert.equal(clipResponse.status, 200);
  assert.deepEqual(await clipResponse.json(), {
    hash: createHash("sha256").update(glb).digest("hex"),
    clips: embedded.animations.map(
      (animation: { name?: string }) => animation.name ?? null,
    ),
  });
  await page
    .locator(".revision-trail button")
    .filter({ has: page.getByText("model-r1", { exact: true }) })
    .click();
  await expect(developedCopy).toHaveCount(0);
  await checkCopy("Copy developed model review prompt", [
    "exact revision model-r1",
    "finding.add",
  ]);
  await service.store.apply("empty-studio", {
    requestId: "model-review-fixture",
    expectedVersion: (await service.store.read("empty-studio")).version,
    operations: [
      {
        type: "finding.add",
        id: "model-fit",
        revisionId: "model-r1",
        text: "SS1: Remove the visible seam. Verify in three-quarter view.",
      },
    ],
  });
  await page
    .getByText("SS1: Remove the visible seam. Verify in three-quarter view.", {
      exact: true,
    })
    .waitFor();
  await checkCopy("Copy developed model correction prompt", [
    "parentId model-r1, stage model",
    "SS1: Remove the visible seam.",
  ]);
  await expect(
    page.getByRole("button", { name: "Accept this revision", exact: true }),
  ).toBeEnabled();
  await page
    .locator(".revision-trail button")
    .filter({ has: page.getByText("concept-r1", { exact: true }) })
    .click();
  await expect(prototypeCopy).toBeEnabled();
  const selectRevision = (id: string) =>
    page
      .locator(".revision-trail button")
      .filter({ has: page.getByText(id, { exact: true }) })
      .click();
  await selectRevision("model-r1");
  const syncLabel = "Copy accepted asset handoff";
  const syncCopy = page.getByRole("menuitem", { name: syncLabel, exact: true });
  await projectActions.click();
  const readManifest = async () => {
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    return JSON.parse(clipboard.slice(clipboard.indexOf("\n{") + 1));
  };
  const payload = [
    "Stage: accepted asset handoff to Scene Loom",
    "Paste this handoff into the Codex chat",
    "Scene Loom CLI project read and scene read",
    "Keep the handoff read-only in both apps.",
    "current approved checklist",
    "scene gates STORYBOARD_ID SCENE_ID",
    "Handoff: the Scene Loom agent and owner",
    "Keep a valid prototype pin even when a developed model also has approval.",
    "ask which source to pin",
    "read empty-studio",
    JSON.stringify(root),
  ];
  await checkCopy(syncLabel, payload, "Project actions");
  assert.equal(
    (await readManifest()).assets.find(
      ({ assetId }: { assetId: string }) => assetId === "crate",
    ).acceptedDevelopedModel,
    null,
  );
  await page
    .getByRole("button", { name: "Accept this revision", exact: true })
    .click();
  await expect
    .poll(async () => (await service.store.read("empty-studio")).accepted.crate)
    .toBe("model-r1");
  await page
    .getByRole("button", { name: "Developed Models", exact: true })
    .click();
  await selectRevision("model-r1");
  await checkCopy(syncLabel, payload, "Project actions");
  await expect(
    page.getByText("Handoff copied. Paste into your Scene Loom Codex chat."),
  ).toBeVisible();
  const manifest = await readManifest();
  assert.equal(manifest.libraryId, "empty-studio");
  assert.deepEqual(
    manifest.assets.find(
      ({ assetId }: { assetId: string }) => assetId === "crate",
    ).acceptedDevelopedModel,
    {
      revisionId: "model-r1",
      hash: createHash("sha256").update(glb).digest("hex"),
      fixture: true,
      sourceChecklist: null,
      ownerCarries: [],
    },
  );
  await projectActions.click();
  await expect(syncCopy).toBeVisible();
  await page.screenshot({ path: "artifacts/studio-loom-sync-narrow.png" });
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "All work", exact: true }).click();
  await selectRevision("prototype-r2");
  await page
    .getByRole("button", { name: "Accept this revision", exact: true })
    .click();
  await expect
    .poll(async () => (await service.store.read("empty-studio")).accepted.crate)
    .toBe("prototype-r2");
  await page
    .getByRole("button", { name: "Developed Models", exact: true })
    .click();
  await selectRevision("model-r1");
  await checkCopy(syncLabel, payload, "Project actions");
  assert.deepEqual(
    (await readManifest()).assets.find(
      ({ assetId }: { assetId: string }) => assetId === "crate",
    ).acceptedDevelopedModel,
    manifest.assets.find(
      ({ assetId }: { assetId: string }) => assetId === "crate",
    ).acceptedDevelopedModel,
  );
  const imageNames = [
    "front",
    "front-right",
    "right",
    "back-right",
    "back",
    "back-left",
    "left",
    "front-left",
    "detail-hinge-profile",
  ];
  const viewFiles = await Promise.all(
    imageNames.map(async (angle, index) => {
      const path = join(root, angle + ".png");
      await sharp({
        create: {
          width: 80,
          height: 100,
          channels: 3,
          background: { r: 60 + (index % 7) * 20, g: 110, b: 145 },
        },
      })
        .png()
        .toFile(path);
      return { kind: "image" as const, path };
    }),
  );
  await service.store.apply("empty-studio", {
    requestId: "detailed-concept",
    expectedVersion: (await service.store.read("empty-studio")).version,
    operations: [
      {
        type: "revision.publish",
        id: "concept-r2",
        parentId: "concept-r1",
        assetId: "crate",
        stage: "sketch",
        summary: "Eight orthographic image fixtures and one detail",
        files: viewFiles,
        toolVersions: {},
        fixture: true,
      },
    ],
  });
  await page.getByRole("button", { name: "2D Concepts", exact: true }).click();
  await selectRevision("concept-r2");
  await expect(prototypeCopy).toHaveCount(0);
  const conceptManifest = (
    await service.store.read("empty-studio")
  ).revisions.find((revision) => revision.id === "concept-r2")?.files;
  assert(conceptManifest);
  assert.equal(conceptManifest[0].id, conceptManifest[7].id);
  const picker = page.getByRole("combobox", { name: "Concept image" });
  for (const angle of [...imageNames.slice(1), imageNames[0]]) {
    await picker.click();
    await page
      .getByRole("option", { name: angle + ".png", exact: true })
      .click();
    const image = page.getByRole("img", { name: angle + ".png", exact: true });
    const file: Project["revisions"][number]["files"][number] =
      conceptManifest[imageNames.indexOf(angle)];
    assert.equal(file.name, angle + ".png");
    await expect(image).toHaveAttribute(
      "src",
      `/api/projects/empty-studio/revisions/concept-r2/files/${file.id}`,
    );
    await expect(image).toBeVisible();
    await expect
      .poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBe(80);
  }
  await picker.click();
  await page.screenshot({
    path: "artifacts/studio-eight-view-narrow.png",
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({
    path: "artifacts/studio-eight-view-desktop.png",
    fullPage: true,
  });
  await selectRevision("concept-r1");
  await expect(picker).toHaveCount(0);
  await expect(prototypeCopy).toBeEnabled();
  await selectRevision("concept-r2");
  await page
    .getByRole("button", { name: "Accept this revision", exact: true })
    .click();
  await expect(prototypeCopy).toBeEnabled();
  await checkCopy("Copy 3D prototype prompt", [
    "exact revision concept-r2",
    "use all 9 image files",
    "Use all eight full-asset views",
    "proportions and depth in cardinal views",
    "volume joins in diagonals",
    "Use dedicated part drawings to model construction and fit",
    "follow the sketch parentId chain for this asset",
    "parentId concept-r2, stage study",
    ...imageNames.map((angle) => angle + ".png"),
  ]);
  await selectRevision("concept-r1");
  await expect(prototypeCopy).toHaveCount(0);
  await expect(turnaroundCopy).toHaveCount(0);
  await checkCopy("Copy concept revision prompt", [
    "parentId concept-r1, stage sketch",
  ]);
  assert.equal((await service.store.read("empty-studio")).revisions.length, 5);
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
  await choose("Project", "Authoring proof");
  await page.getByRole("button", { name: "All work", exact: true }).click();
  await selectRevision("material-study");
  await page.locator("canvas").waitFor();
  await expect(
    page.getByText(
      "Prompt copied. Paste into Codex and send. Direction is optional.",
    ),
  ).toBeHidden();
  await expect(page.getByText("Affects 2 variants")).toBeVisible();
  const amendmentPanel = page.locator(".shared-revisions");
  await page.screenshot({
    path: "artifacts/studio-shared-desktop.png",
    fullPage: true,
  });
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
        stage: "study",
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
  await page.setViewportSize({ width: 390, height: 844 });
  await amendmentPanel.scrollIntoViewIfNeeded();
  await amendmentPanel.screenshot({
    path: "artifacts/studio-shared-narrow.png",
  });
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
  await service.store.importBundle(compositionFixture);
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
  await choose("Project", "Authoring proof");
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
  await page.getByRole("button", { name: "Compositions", exact: true }).click();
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
  await checkCopy(
    syncLabel,
    [
      "Stage: accepted asset handoff to Scene Loom",
      checklist.source.contentDigest,
      pinnedModel.id,
    ],
    "Project actions",
  );
  assert.deepEqual(
    (await readManifest()).assets.find(
      ({ assetId }: { assetId: string }) => assetId === "human",
    ).acceptedPrototype.sourceChecklist,
    requests[0].sourceChecklist,
  );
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
  await page.screenshot({
    path: "artifacts/studio-composition-desktop.png",
    fullPage: true,
  });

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
  await page.screenshot({
    path: "artifacts/studio-composition-placement-desktop.png",
    fullPage: true,
  });

  const canvas = stage.locator("canvas");
  async function gizmoPoint(channel: number, edge = false) {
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
    const axis = edge
      ? points.sort((a, b) => b.x - a.x)[Math.floor(points.length * 0.05)]
      : points[Math.floor(points.length / 2)];
    const bounds = (await canvas.boundingBox())!;
    return { x: bounds.x + axis.x, y: bounds.y + axis.y };
  }
  const start = await gizmoPoint(0);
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
    const handle = await gizmoPoint(gesture.channel, true);
    await page.mouse.move(handle.x, handle.y);
    await page.mouse.down();
    await page.mouse.move(handle.x + gesture.dx, handle.y + gesture.dy, {
      steps: 8,
    });
    await expect(field).not.toHaveValue(before);
    await page.mouse.up();
    await expect
      .poll(async () => {
        const project = await service.store.read(compositionProjectId);
        return project.compositions![0].revisions.length;
      })
      .toBe(gesture.count);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await placementEditor.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "artifacts/studio-composition-placement-narrow.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 900 });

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
  await page.screenshot({
    path: "artifacts/studio-composition-stale-narrow.png",
    fullPage: true,
  });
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
  await page.screenshot({
    path: "artifacts/studio-composition-history-narrow.png",
    fullPage: true,
  });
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
  await service.store.importBundle(archiveFixture);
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
  await page.screenshot({
    path: "artifacts/studio-study-history-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await choose("Archived study", "archived-prop · Legacy technical fixture");
  await expect(page.locator(".select-menu")).toHaveCount(0);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await page.screenshot({
    path: "artifacts/studio-study-history-narrow.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Back to compositions" }).click();
  await expect(
    page.getByRole("heading", { name: "No compositions yet" }),
  ).toBeVisible();
  assert.deepEqual(errors, []);
  assert.deepEqual(failed, []);
  await writeFile(
    "artifacts/studio-browser.json",
    JSON.stringify(
      {
        errors,
        failed,
        comparison: true,
        persistedPin: true,
        liveDraftPreserved: true,
        lateSaveDraftPreserved: true,
        restart: true,
        promptDataRoot: true,
        acceptance: true,
        creatorProgression: true,
        clipboardOnly: true,
        narrowOverflow: false,
      },
      null,
      2,
    ),
  );
  console.log("Studio browser checks pass");
} finally {
  await browser.close();
  await service.app.close();
  await rm(root, { recursive: true, force: true });
}
