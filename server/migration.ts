import { createHash } from "node:crypto";
import { constants, createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  open,
  readdir,
  realpath,
  rename,
  rm,
  rmdir,
  writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
} from "node:path";
import { z } from "zod";
import { id, project, type Project } from "../shared/schema.js";
import { verifyCompositionBake, compositionBakes } from "./compositions.js";
import { hash, inspectBytes } from "./files.js";
import { sceneLoomLibraryId, Store } from "./store.js";

const kairoProjectId = "kairo-research-1794453064025";
const kairoLibraryId = sceneLoomLibraryId(kairoProjectId);
const canonicalKairoStoryboardId =
  "storyboard_1a074ef0-9547-4a61-9c79-184dfc3de6d3";
const blobId = /^[a-f0-9]{64}$/;
const familyInputs = [
  "Choose the exact canonical researcher body mesh and rig revision and the exact Bun, Curls, Beard and Headphones variant revisions.",
  "Confirm the asset-local metre basis and landmarks for heights, limb lengths, hip thickness, shoulder width and foot length. Confirm the full 14-bone ID set and parentage.",
  "Approve the measured baseline and decide which variants to rebuild or keep separate when their measurements fail.",
];
type Options = {
  input: string;
  output: string;
  backup: string;
  apply?: string;
  studyManifest?: string;
};
type InventoryItem = { hash: string; size: number };
type Result = {
  source: string;
  destination?: string;
  status: "converted" | "preserved" | "history-only";
  archivedStudies?: string[];
  issues: string[];
};

const blockedName =
  /^(?:\.env(?:\..*)?|runtime\.json|service\.lock|.*(?:token|credentials?|secrets?)(?:[-_.].*)?)$/i;

function inside(path: string, root: string) {
  // macOS data paths can use aliases or case variants of the same directory.
  const folded = (value: string) => value.normalize("NFC").toLowerCase();
  const rel = relative(folded(root), folded(path));
  return (
    rel === "" || (!isAbsolute(rel) && rel !== ".." && !rel.startsWith("../"))
  );
}

async function exists(path: string) {
  return lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
    return undefined;
  });
}

async function guardedPaths(options: Options) {
  const protectedRoots = [
    join(homedir(), "Library", "Application Support"),
    process.env.MESH_FOUNDRY_DATA_DIR,
  ].filter((path): path is string => Boolean(path));
  for (const path of [...protectedRoots])
    protectedRoots.push(await realpath(path).catch(() => resolve(path)));

  async function canonical(path: string, writable = false) {
    if (!isAbsolute(path)) throw Error("Migration paths must be absolute");
    const absolute = resolve(path);
    if (
      protectedRoots.some(
        (root) => inside(absolute, root) || inside(root, absolute),
      )
    )
      throw Error(
        "Use a disposable copy outside live data roots and Application Support",
      );
    const resolved = writable
      ? join(await realpath(dirname(absolute)), basename(absolute))
      : await realpath(absolute);
    if (
      protectedRoots.some(
        (root) => inside(resolved, root) || inside(root, resolved),
      )
    )
      throw Error("A migration path aliases a live data root");
    return resolved;
  }

  const input = await canonical(options.input);
  const output = await canonical(options.output, true);
  const backup = await canonical(options.backup, true);
  const paths = [input, output, backup];
  if (paths.some((a, i) => paths.some((b, j) => i !== j && inside(a, b))))
    throw Error(
      "Input, output and backup must be separate, non-overlapping directories",
    );
  if ((await exists(output)) || (await exists(backup)))
    throw Error("Output and backup must be new paths");
  if (await exists(join(input, "service.lock")))
    throw Error(
      "Input contains a service lock. Use an offline disposable copy",
    );
  for (const directory of ["projects", "blobs"]) {
    const info = await exists(join(input, directory));
    if (!info?.isDirectory() || info.isSymbolicLink())
      throw Error(
        "Expected an independent Foundry data copy with projects and blobs directories",
      );
  }
  let studyIds: string[] | undefined;
  if (options.studyManifest) {
    if (blockedName.test(basename(options.studyManifest)))
      throw Error("Use a dedicated study manifest JSON file");
    const path = await canonical(options.studyManifest);
    const info = await lstat(path);
    if (blockedName.test(basename(path)) || !info.isFile() || info.nlink !== 1)
      throw Error("Use an independent study manifest JSON file");
    const manifest = await openCopyFile(path);
    try {
      studyIds = z
        .strictObject({ revisionIds: z.array(id).min(1) })
        .parse(JSON.parse(await manifest.readFile("utf8"))).revisionIds;
    } finally {
      await manifest.close();
    }
    if (new Set(studyIds).size !== studyIds.length)
      throw Error("Study manifest has duplicate revision IDs");
    studyIds.sort();
  }
  return { input, output, backup, studyIds };
}

async function openCopyFile(path: string) {
  if ((await realpath(path)) !== path)
    throw Error("Migration copy cannot contain symlink aliases");
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  const stats = await file.stat();
  if (!stats.isFile() || stats.nlink !== 1) {
    await file.close();
    throw Error(
      "Migration requires independent regular copies, including blobs",
    );
  }
  return file;
}

async function fingerprint(path: string): Promise<InventoryItem> {
  const file = await openCopyFile(path);
  try {
    const sha = createHash("sha256");
    let size = 0;
    for await (const chunk of file.createReadStream({ autoClose: false })) {
      sha.update(chunk);
      size += chunk.length;
    }
    return { hash: sha.digest("hex"), size };
  } finally {
    await file.close();
  }
}

async function readVerified(
  root: string,
  path: string,
  files: Map<string, InventoryItem>,
) {
  const expected = files.get(path);
  if (!expected) throw Error(`Missing migration source ${path}`);
  const file = await openCopyFile(join(root, path));
  try {
    const bytes = await file.readFile();
    if (bytes.length !== expected.size || hash(bytes) !== expected.hash)
      throw Error(`Input changed during validation: ${path}`);
    return bytes;
  } finally {
    await file.close();
  }
}

async function inventory(root: string) {
  const files = new Map<string, InventoryItem>();
  let excluded = 0;
  async function walk(directory = "") {
    const entries = await readdir(join(root, directory), {
      withFileTypes: true,
    });
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (blockedName.test(entry.name)) {
        excluded++;
        continue;
      }
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await walk(path);
      else files.set(path, await fingerprint(join(root, path)));
    }
  }
  await walk();
  return { files, excluded };
}

function archiveKairo(
  p: Project,
  studyIds: string[] | undefined,
  issues: string[],
) {
  if (p.sceneLoomProjectId !== kairoProjectId)
    throw Error("Kairo source is missing its owning Loom project identity");
  if (p.compositionHistory)
    throw Error("Kairo already has composition history");
  const studies = p.revisions.filter(({ stage }) => stage === "study");
  if (!studyIds && (p.version !== 216 || studies.length !== 83))
    throw Error(
      "Kairo differs from the inventoried version 216 with 83 studies. Supply an exact inspect-study manifest",
    );
  const archiveSet = new Set(studyIds ?? studies.map(({ id }) => id));
  const revisions = studies.filter(({ id }) => archiveSet.has(id));
  if (revisions.length !== archiveSet.size)
    throw Error(
      "The inspect-study manifest contains a missing or non-study revision",
    );
  if (
    p.checklistImports?.length ||
    p.conceptRequests?.length ||
    p.checklistCarries?.length
  )
    throw Error(
      "Existing approved checklist digests cannot be reassigned to the canonical project",
    );
  const historical = ({ revisionId }: { revisionId: string }) =>
    archiveSet.has(revisionId);
  const assetIds = new Set(revisions.map(({ assetId }) => assetId));
  const renderSets = p.renderSets.filter(historical);
  const renders = new Set(renderSets.map(({ id }) => id));
  const oldHandoff = ({ renderSetId }: { renderSetId: string }) =>
    renders.has(renderSetId);

  p.compositionHistory = {
    sourceProjectId: p.id,
    canonicalStoryboardId: canonicalKairoStoryboardId,
    revisions,
    assets: p.assets.filter(({ id }) => assetIds.has(id)),
    decisions: p.decisions.filter(({ scope }) => !scope || assetIds.has(scope)),
    feedback: p.feedback.filter(historical),
    acceptance: p.acceptance.filter(historical),
    accepted: Object.fromEntries(
      Object.entries(p.accepted).filter(([, rid]) => archiveSet.has(rid)),
    ),
    renderSets,
    handoffs: p.handoffs.filter(oldHandoff),
  };
  p.revisions = p.revisions.filter(({ id }) => !archiveSet.has(id));
  const liveAssetIds = new Set(p.revisions.map(({ assetId }) => assetId));
  p.assets = p.assets.filter(
    ({ id }) => !assetIds.has(id) || liveAssetIds.has(id),
  );
  const retainedAssetIds = new Set(p.assets.map(({ id }) => id));
  p.decisions = p.decisions.filter(
    ({ scope }) => !scope || retainedAssetIds.has(scope),
  );
  p.feedback = p.feedback.filter((entry) => !historical(entry));
  p.acceptance = p.acceptance.filter((entry) => !historical(entry));
  p.accepted = Object.fromEntries(
    Object.entries(p.accepted).filter(([, rid]) => !archiveSet.has(rid)),
  );
  p.renderSets = p.renderSets.filter((entry) => !historical(entry));
  p.handoffs = p.handoffs.filter((entry) => !oldHandoff(entry));
  const retainedPins = (p.sceneLoomPins ?? []).filter(
    ({ storyboardId, revisionId }) =>
      storyboardId === canonicalKairoStoryboardId &&
      !archiveSet.has(revisionId),
  );
  for (const pin of p.sceneLoomPins ?? [])
    if (!retainedPins.includes(pin))
      issues.push(
        `Original Loom pin kept in source history: ${pin.storyboardId}/${pin.suggestionId}`,
      );
  p.sceneLoomPins = retainedPins;

  p.version++;
  p.receipts = [];
  return revisions.map(({ id }) => id);
}

async function verifyProject(
  store: Store,
  p: Project,
  files: Map<string, InventoryItem>,
) {
  store.validate(p);
  await store.verifyFamilySources(p, (digest) =>
    readVerified(store.root, join("blobs", digest), files),
  );
  const decoded = new Map<string, Awaited<ReturnType<typeof inspectBytes>>>();
  for (const file of store.files(p)) {
    const path = join("blobs", file.hash);
    const entry = files.get(path);
    if (!entry || entry.hash !== file.hash || entry.size !== file.size)
      throw Error(`Missing or corrupt blob ${file.hash}`);
    const key = file.kind + "/" + file.hash;
    let result = decoded.get(key);
    if (!result) {
      result = await inspectBytes(
        file.kind,
        await readVerified(store.root, path, files),
      );
      decoded.set(key, result);
    }
    const mime = "mime" in file ? file.mime : "image/png";
    if (result.mime !== mime)
      throw Error(`File type mismatch for ${file.hash}`);
  }
  for (const revision of [
    ...p.revisions,
    ...(p.compositionHistory?.revisions ?? []),
  ])
    for (const model of revision.files.filter(({ kind }) => kind === "model"))
      if (
        JSON.stringify(decoded.get("model/" + model.hash)?.clips) !==
        JSON.stringify(revision.clips)
      )
        throw Error(
          `Recorded clip metadata differs from the GLB in ${revision.id}`,
        );
  for (const bake of compositionBakes(p))
    await verifyCompositionBake(
      bake,
      await readVerified(store.root, join("blobs", bake.file.hash), files),
    );
}

async function reserveAndPublish(staged: string, target: string) {
  await mkdir(target, { mode: 0o700 });
  try {
    await rename(staged, target);
  } catch (error) {
    await rmdir(target).catch(() => {});
    throw error;
  }
}

export async function migrateLibrary(options: Options) {
  const paths = await guardedPaths(options);
  const { files, excluded } = await inventory(paths.input);
  const sourceDigest = hash(JSON.stringify({ paths, files: [...files] }));

  const store = new Store(paths.input);
  const projects = new Map<string, Project>();
  const bySource = new Map<string, Result>();
  const rawHistory = new Set<string>();
  const projectFolders = await readdir(join(paths.input, "projects"));
  for (const source of projectFolders.sort()) {
    const location = join("projects", source, "project.json");
    const issues: string[] = [];
    try {
      if (!files.has(location)) throw Error("No readable project.json");
      const raw = JSON.parse(
        (await readVerified(paths.input, location, files)).toString("utf8"),
      );
      const oldAssets = Array.isArray(raw?.assets) ? raw.assets : [];
      for (const asset of oldAssets) {
        if (
          asset &&
          typeof asset === "object" &&
          Object.hasOwn(asset, "rehearsal")
        ) {
          issues.push(
            `Retired Rehearsal link preserved in source history for asset ${String(asset.id)}`,
          );
          delete asset.rehearsal;
        }
      }
      const p = project.parse(raw);
      if (p.id !== source)
        throw Error("Stored project identity differs from its folder");
      if (source === kairoLibraryId) store.validate(p);
      const archivedStudies =
        source === kairoLibraryId
          ? archiveKairo(p, paths.studyIds, issues)
          : undefined;
      await verifyProject(store, p, files);
      projects.set(p.id, p);
      bySource.set(source, {
        source,
        destination: p.id,
        status: archivedStudies || issues.length ? "converted" : "preserved",
        archivedStudies,
        issues,
      });
      if (archivedStudies || issues.length) rawHistory.add(source);
    } catch (error) {
      rawHistory.add(source);
      bySource.set(source, {
        source,
        status: "history-only",
        issues: [
          ...issues,
          error instanceof Error ? error.message : String(error),
        ],
      });
    }
  }
  if (paths.studyIds && !bySource.has(kairoLibraryId))
    throw Error(
      "The inspect-study manifest is only for the inventoried Kairo library",
    );

  const moved = [...files.keys()].flatMap((path) => {
    const [area, source, entry] = path.split("/");
    if (
      area === "blobs" &&
      !entry &&
      blobId.test(source) &&
      files.get(path)?.hash === source
    )
      return [];
    if (
      area === "projects" &&
      !rawHistory.has(source) &&
      entry === "project.json"
    )
      return [];
    return [path];
  });
  const digest = hash(
    JSON.stringify({
      sourceDigest,
      projects: [...bySource.values()],
      output: [...projects.values()],
      moved,
    }),
  );
  if (options.apply !== undefined && options.apply !== digest)
    throw Error(
      "Migration digest differs. Rerun the dry run and review its report",
    );
  const report = {
    apply: options.apply !== undefined,
    digest,
    input: paths.input,
    output: paths.output,
    backup: paths.backup,
    privateOrRuntimeEntriesExcluded: excluded,
    projects: [...bySource.values()],
    sourceFilesRetainedAsHistory: moved,
    researcherFamilyInputs: bySource.has(kairoLibraryId) ? familyInputs : [],
  };
  if (options.apply === undefined) return report;

  const backupStage = await mkdtemp(
    join(dirname(paths.backup), ".foundry-backup-"),
  );
  let outputStage: string | undefined;
  try {
    outputStage = await mkdtemp(
      join(dirname(paths.output), ".foundry-migration-"),
    );
    for (const [path, original] of files) {
      const target = join(backupStage, path);
      await mkdir(dirname(target), { recursive: true });
      const originalFile = await openCopyFile(join(paths.input, path));
      try {
        await pipeline(
          originalFile.createReadStream({ autoClose: false }),
          createWriteStream(target, { flags: "wx", mode: 0o600 }),
        );
      } finally {
        await originalFile.close();
      }
      const backupEntry = await fingerprint(target);
      if (
        backupEntry.hash !== original.hash ||
        backupEntry.size !== original.size
      )
        throw Error("Input changed during backup. Review a fresh dry run");
    }
    const again = await inventory(paths.input);
    if (
      hash(JSON.stringify({ paths, files: [...again.files] })) !== sourceDigest
    )
      throw Error("Input changed during backup. Review a fresh dry run");
    for (const dir of ["projects", "blobs"])
      await mkdir(join(outputStage, dir));
    const history = new Set(moved);
    for (const path of files.keys()) {
      if (!history.has(path) && /^projects\/[^/]+\/project\.json$/.test(path))
        continue;
      const target = join(
        outputStage,
        history.has(path) ? "migration-history/source" : "",
        path,
      );
      await mkdir(dirname(target), { recursive: true });
      await copyFile(join(backupStage, path), target);
    }
    for (const p of projects.values()) {
      const target = join(outputStage, "projects", p.id, "project.json");
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, JSON.stringify(p, null, 2) + "\n", {
        flag: "wx",
        mode: 0o600,
      });
    }
    await writeFile(
      join(outputStage, "migration-report.json"),
      JSON.stringify(report, null, 2) + "\n",
      { mode: 0o600 },
    );
    await mkdir(join(backupStage, "projects"), { recursive: true });
    await mkdir(join(backupStage, "blobs"), { recursive: true });
    await reserveAndPublish(backupStage, paths.backup);
    await reserveAndPublish(outputStage, paths.output);
    return report;
  } finally {
    await rm(backupStage, { recursive: true, force: true });
    if (outputStage) await rm(outputStage, { recursive: true, force: true });
  }
}
