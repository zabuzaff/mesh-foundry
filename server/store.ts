import {
  partTransform,
  placementBasis,
  sameTransform,
} from "../shared/composition-placement.js";
import {
  mkdir,
  mkdtemp,
  link,
  readFile,
  writeFile,
  rename,
  readdir,
  copyFile,
  unlink,
  open,
  rm,
} from "node:fs/promises";
import { join, isAbsolute } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  id,
  project,
  createProject,
  batch,
  review,
  type Project,
  type FamilyDeclaration,
  type OwnerReviewAction,
  type SharedAmendment,
  type SharedRepin,
  revision,
  sceneLoomTarget,
  specFromRehearsalExport,
} from "../shared/schema.js";
import { inspect, hash, inspectBytes } from "./files.js";
import { compareFamilyMeasurements } from "../shared/base-families.js";
import { extractFamilyMeasurements } from "./family-measurements.js";
import {
  sameRevisionPin,
  sharedSuccessor,
  sharedImpact,
} from "../shared/shared-revisions.js";
import {
  approvedRevision,
  checkPublication,
  notLive,
} from "../shared/progression.js";
import {
  readDevelopmentMode,
  type ReadDevelopmentMode,
} from "./development-mode.js";
import {
  checklistIdentity,
  currentChecklist,
  matchingAssetSpec,
  sameChecklist,
  sameChecklistScene,
} from "../shared/checklist-identity.js";
import type { Checklist, ConceptRequest } from "../shared/checklists.js";
import { checklistRequests, verifiedChecklist } from "./checklists.js";
import {
  compositionBakes,
  inspectSlotRoots,
  repinnedParts,
  validateCompositions,
  verifyCompositionBake,
} from "./compositions.js";
export class Conflict extends Error {}
const now = () => new Date().toISOString();
export const sceneLoomLibraryId = (projectId: string) =>
  "scene-loom-" + hash(id.parse(projectId));

type ReadSceneLoom = (target: z.infer<typeof sceneLoomTarget>) => Promise<{
  contentRevision: number;
  sceneIds: string[];
}>;

export class Store {
  private queue: Promise<unknown> = Promise.resolve();
  private referenceJobs = new Map<string, number>();
  constructor(
    public root: string,
    private readSceneLoom?: ReadSceneLoom,
    private verifyCurrentChecklist?: (checklist: Checklist) => Promise<void>,
    private readLoomDevelopmentMode?: ReadDevelopmentMode,
  ) {
    if (!isAbsolute(root)) throw Error("Data directory must be absolute");
  }
  async init() {
    await mkdir(join(this.root, "projects"), { recursive: true, mode: 0o700 });
    await mkdir(join(this.root, "blobs"), { recursive: true, mode: 0o700 });
  }
  serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn);
    this.queue = next.catch(() => {});
    return next;
  }
  // Acquire/release through the same queue as restore; work itself does not hold
  // the storage lock, so feedback and unrelated project writes stay available.
  async withReferenceJob<T>(pid: string, work: () => Promise<T>): Promise<T> {
    id.parse(pid);
    await this.serial(async () => {
      this.referenceJobs.set(pid, (this.referenceJobs.get(pid) ?? 0) + 1);
    });
    try {
      return await work();
    } finally {
      await this.serial(async () => {
        const remaining = (this.referenceJobs.get(pid) ?? 1) - 1;
        if (remaining) this.referenceJobs.set(pid, remaining);
        else this.referenceJobs.delete(pid);
      });
    }
  }
  interruptDetachedRenders(p: Project, reason: string) {
    for (const render of p.renderSets)
      if (render.status === "running") {
        render.status = "interrupted";
        render.error = reason + " Use a new request ID to rerender.";
      }
  }
  path(pid: string) {
    return join(this.root, "projects", id.parse(pid));
  }
  async read(pid: string) {
    const raw = JSON.parse(
      await readFile(join(this.path(pid), "project.json"), "utf8"),
    );
    // Retired: assets once carried a Scene Rehearsal fit link. Drop it on read.
    for (const a of raw?.assets ?? [])
      if (a && typeof a === "object") delete a.rehearsal;
    const p = project.parse(raw);
    this.validate(p);
    if (p.id !== pid) throw Error("Project identity mismatch");
    return p;
  }
  async list() {
    const rows = [];
    for (const pid of (await readdir(join(this.root, "projects"))).filter(
      (n) => !n.startsWith("."),
    )) {
      try {
        const p = await this.read(pid);
        rows.push({
          id: pid,
          name: p.name,
          version: p.version,
          sceneLoomProjectId: p.sceneLoomProjectId,
          status: "ready",
        });
      } catch {
        rows.push({ id: pid, name: pid, status: "unreadable" });
      }
    }
    return rows;
  }
  private validateChecklists(p: Project) {
    const requests = new Map<string, ConceptRequest>();
    const heads = new Map<string, number>();
    for (const entry of p.checklistImports ?? []) {
      const checklist = verifiedChecklist(entry);
      if (checklist.source.loomProjectId !== p.sceneLoomProjectId)
        throw Error("Checklist belongs to a different Loom project");
      const key =
        checklist.source.storyboardId + ":" + checklist.source.sceneId;
      if (checklist.source.checklistRevision <= (heads.get(key) ?? 0))
        throw Error("Checklist import history is out of order");
      heads.set(key, checklist.source.checklistRevision);
      for (const request of checklistRequests(checklist))
        requests.set(request.id, request);
    }
    const stored = p.conceptRequests ?? [];
    if (
      stored.length !== requests.size ||
      new Set(stored.map(({ id }) => id)).size !== stored.length ||
      stored.some(
        (entry) =>
          !isDeepStrictEqual(requests.get(entry.id), entry) ||
          !p.assets.some(({ id }) => id === entry.assetId),
      )
    )
      throw Error("Concept requests must match the imported checklist");
    for (const { spec } of stored) {
      const pin = spec.pinnedRevision;
      if (
        pin &&
        (pin.projectId !== p.id ||
          !p.revisions.some(
            ({ id, assetId }) =>
              id === pin.revisionId && assetId === pin.assetId,
          ))
      )
        throw Error("Checklist asset pin is missing from this Foundry library");
    }
    for (const asset of p.assets) {
      const spec = asset.spec;
      if (
        spec?.version === 2 &&
        !stored.some(
          (entry) =>
            entry.assetId === asset.id && isDeepStrictEqual(entry.spec, spec),
        )
      )
        throw Error("Asset spec v2 must point to an imported concept request");
    }
    for (const revision of p.revisions) {
      if (!revision.sourceChecklist && !revision.conceptRequestId) continue;
      const request = requests.get(revision.conceptRequestId ?? "");
      if (
        !revision.sourceChecklist ||
        request?.assetId !== revision.assetId ||
        !sameChecklist(revision.sourceChecklist, request.sourceChecklist)
      )
        throw Error("Revision must match its concept request and checklist");
    }
    const carryRequests = new Set<string>();
    for (const carry of p.checklistCarries ?? []) {
      const request = requests.get(carry.requestId);
      const revision = p.revisions.find(({ id }) => id === carry.revisionId);
      if (
        !request ||
        request.assetId !== revision?.assetId ||
        revision.fixture ||
        (request.spec.pinnedRevision &&
          request.spec.pinnedRevision.revisionId !== revision.id) ||
        carryRequests.has(carry.requestId) ||
        !(
          p.accepted[request.assetId] === carry.revisionId ||
          p.acceptance.some(
            (event) =>
              event.revisionId === carry.revisionId ||
              event.previousRevisionId === carry.revisionId,
          )
        )
      )
        throw Error("Invalid checklist carry-forward history");
      carryRequests.add(carry.requestId);
    }
  }

  private requireConceptRequest(
    p: Project,
    reqId: string,
    assetId?: string,
    checkSpec = true,
  ) {
    const request = p.conceptRequests?.find(({ id }) => id === reqId);
    if (
      !request ||
      (assetId && request.assetId !== assetId) ||
      !currentChecklist(request.sourceChecklist, p.checklistImports ?? [])
    )
      throw new Conflict(
        "Concept request is missing, stale, or belongs to another asset",
      );
    const spec = p.assets.find(({ id }) => id === request.assetId)?.spec;
    if (
      checkSpec &&
      (spec?.version !== 2 || !matchingAssetSpec(spec, request.spec))
    )
      throw new Conflict(
        "Resolve the asset spec conflict in the studio before publishing or carrying forward",
      );
    return request;
  }

  private importChecklist(p: Project, checklist: Checklist) {
    const requests = checklistRequests(checklist);
    const categoryId = "rehearsal-assets";
    if (
      requests.some(
        (request) => !p.assets.some(({ id }) => id === request.assetId),
      ) &&
      !p.categories.some(({ id }) => id === categoryId)
    )
      p.categories.push({ id: categoryId, name: "Rehearsal assets" });
    for (const request of requests) {
      const asset = p.assets.find(({ id }) => id === request.assetId);
      if (asset) {
        if (!asset.spec) asset.spec = request.spec;
      } else {
        const item = checklist.items.find(({ id }) => id === request.itemId)!;
        p.assets.push({
          id: request.assetId,
          name: item.type === "asset" ? item.name : item.label,
          purpose: item.label,
          categoryId,
          spec: request.spec,
        });
      }
    }
    (p.checklistImports ??= []).push(checklist);
    (p.conceptRequests ??= []).push(...requests);
  }

  private requireSharedAmendment(p: Project, id: string) {
    const amendment = p.sharedAmendments?.find((entry) => entry.id === id);
    if (!amendment) throw Error("Shared amendment not found");
    return amendment;
  }

  private validateSharedRevisions(p: Project) {
    const proposals = p.sharedAmendments ?? [];
    const targets = new Set(proposals.map((entry) => entry.proposedRevisionId));
    if (targets.size !== proposals.length)
      throw Error("Proposed shared revision IDs must be unique");
    for (const amendment of proposals) {
      if (
        !p.revisions.some(
          (r) =>
            r.id === amendment.current.revisionId &&
            r.assetId === amendment.current.assetId &&
            r.stage !== "sketch",
        )
      )
        throw Error("Shared amendment must pin an existing 3D revision");
      if (
        p.revisions.some((r) => r.id === amendment.proposedRevisionId) &&
        (!amendment.approval || !sharedSuccessor(p, amendment))
      )
        throw Error("Proposed revision must belong to its approved amendment");
      for (const impact of [
        amendment.initialImpact,
        amendment.approval?.impact,
        ...(amendment.priorApprovals ?? []).map(({ impact }) => impact),
      ]) {
        const ids = impact?.variantAssetIds ?? [];
        if (
          new Set(ids).size !== ids.length ||
          ids.some(
            (id) =>
              id === amendment.current.assetId ||
              !p.assets.some((asset) => asset.id === id),
          )
        )
          throw Error("Invalid shared amendment impact");
      }
    }

    const latest = new Map<string, SharedRepin["to"]>();
    for (const event of p.sharedRepins ?? []) {
      const amendment = this.requireSharedAmendment(p, event.amendmentId);
      if (
        !amendment.approval ||
        !sharedSuccessor(p, amendment) ||
        !sameRevisionPin(event.from, amendment.current) ||
        event.to.assetId !== amendment.current.assetId ||
        event.to.revisionId !== amendment.proposedRevisionId
      )
        throw Error("Invalid historical shared repin");
      if (new Set(event.variantAssetIds).size !== event.variantAssetIds.length)
        throw Error("Duplicate shared repin dependent");
      for (const assetId of event.variantAssetIds) {
        const previous = latest.get(assetId);
        if (
          assetId === event.from.assetId ||
          (previous && !sameRevisionPin(previous, event.from))
        )
          throw Error("Invalid variant repin history");
        latest.set(assetId, event.to);
      }
    }
    for (const [assetId, expected] of latest) {
      const actual = p.assets.find((asset) => asset.id === assetId)?.base;
      if (!actual || !sameRevisionPin(actual, expected))
        throw Error("Variant base disagrees with repin history");
    }
  }

  private checkSharedPublication(
    p: Project,
    op: {
      id: string;
      assetId: string;
      parentId?: string;
      stage: string;
      amendmentId?: string;
    },
  ) {
    const reservation = p.sharedAmendments?.find(
      (entry) => entry.proposedRevisionId === op.id,
    );
    if (op.stage === "sketch" && !op.amendmentId && !reservation) return;
    const shared =
      p.assets.some(({ base }) => base?.assetId === op.assetId) ||
      p.compositions?.some(({ revisions }) =>
        revisions.at(-1)?.parts.some(({ assetId }) => assetId === op.assetId),
      ) ||
      p.baseFamilies?.some((family) => family.base.assetId === op.assetId) ||
      p.sharedAmendments?.some((entry) => entry.current.assetId === op.assetId);
    if (!shared && !reservation && !op.amendmentId) return;
    if (
      !reservation?.approval ||
      op.amendmentId !== reservation.id ||
      op.assetId !== reservation.current.assetId ||
      op.parentId !== reservation.current.revisionId ||
      op.stage === "sketch"
    )
      throw Error(
        "Shared 3D publication requires owner approval of the exact amendment",
      );
    if (
      !isDeepStrictEqual(
        sharedImpact(p, reservation.current),
        reservation.approval.impact,
      )
    )
      throw new Conflict(
        "Shared amendment impact changed; review and approve it again",
      );
  }

  async sharedAmendmentImpact(pid: string, amendmentId: string) {
    const p = await this.read(pid);
    const amendment = this.requireSharedAmendment(p, amendmentId);
    return { version: p.version, impact: sharedImpact(p, amendment.current) };
  }

  private async applySharedOwnerAction(
    p: Project,
    action: Extract<
      OwnerReviewAction,
      { type: "shared.approve" | "shared.repin" }
    >,
    load: (digest: string) => Promise<Buffer>,
  ) {
    const amendment = this.requireSharedAmendment(p, action.amendmentId);
    const impact = sharedImpact(p, amendment.current);
    const successor = sharedSuccessor(p, amendment);
    if (action.type === "shared.approve") {
      if (successor) throw Error("The approved shared revision already exists");
      if (
        (impact.compositions?.length || action.impact) &&
        !isDeepStrictEqual(action.impact, impact)
      )
        throw new Conflict("Confirm the exact current shared amendment impact");
      if (amendment.approval)
        (amendment.priorApprovals ??= []).push(amendment.approval);
      amendment.approval = { at: now(), impact };
      return;
    }
    if (
      !amendment.approval ||
      !successor ||
      !sameRevisionPin(action.from, amendment.current) ||
      action.to.assetId !== successor.assetId ||
      action.to.revisionId !== successor.id
    )
      throw Error(
        "Repin must match the approved and published shared revisions",
      );
    const compositionTargets = action.compositions ?? [];
    const available = impact.compositions ?? [];
    const selected = action.variantAssetIds.length + compositionTargets.length;
    const matches = compositionTargets.every((target) =>
      available.some(
        (entry) =>
          entry.compositionId === target.compositionId &&
          entry.revisionId === target.revisionId &&
          isDeepStrictEqual(entry.slotIds, [...target.slotIds].sort()),
      ),
    );
    if (
      new Set(action.variantAssetIds).size !== action.variantAssetIds.length ||
      action.variantAssetIds.some(
        (assetId) => !impact.variantAssetIds.includes(assetId),
      ) ||
      new Set(compositionTargets.map(({ compositionId }) => compositionId))
        .size !== compositionTargets.length ||
      !matches ||
      (selected !== 1 &&
        (selected === 0 ||
          selected !== impact.variantAssetIds.length + available.length))
    )
      throw new Conflict(
        "Repin one dependent or all current dependents from the preview",
      );

    const successors = (
      action.variantAssetIds.length ? (p.baseFamilies ?? []) : []
    )
      .filter((family) => sameRevisionPin(family.base, amendment.current))
      .map((family) => {
        const next = p.baseFamilies?.find(
          (entry) =>
            entry.id === family.id && sameRevisionPin(entry.base, action.to),
        );
        if (!next)
          throw Error("Declare the successor family before repinning variants");
        return next;
      });
    for (const assetId of action.variantAssetIds) {
      const asset = p.assets.find((entry) => entry.id === assetId)!;
      asset.base = action.to;
      const variants = p.revisions.filter(
        (entry) => entry.assetId === assetId && entry.stage !== "sketch",
      );
      const revisionIds = new Set([
        variants.at(-1)?.id,
        approvedRevision(p, assetId, "study"),
        approvedRevision(p, assetId, "model"),
      ]);
      for (const revision of variants.filter(({ id }) => revisionIds.has(id))) {
        const sourceHash = revision.files.find(
          (file) => file.kind === "model",
        )!.hash;
        const candidate = { assetId, revisionId: revision.id };
        for (const family of successors) {
          // The new basis may differ. Request new landmark evidence even when the GLB is unchanged.
          const measurements = { sourceHash, properties: {}, bones: {} };
          const derived = await this.deriveFamily(
            p,
            family,
            candidate,
            sourceHash,
            load,
          );
          (p.familyReviews ??= []).push({
            id: randomUUID(),
            familyRevisionId: family.revisionId,
            candidate,
            measurements,
            derived,
            result: compareFamilyMeasurements(family, measurements, derived),
          });
        }
      }
    }
    const repinId = randomUUID();
    const at = now();
    const compositions = compositionTargets.map((target) => {
      const composition = p.compositions!.find(
        ({ id }) => id === target.compositionId,
      )!;
      const parent = composition.revisions.at(-1)!;
      const successorRevisionId = randomUUID();
      composition.revisions.push({
        id: successorRevisionId,
        parentId: parent.id,
        game: parent.game,
        parts: repinnedParts(
          parent.parts,
          action.from,
          action.to,
          target.slotIds,
        ),
        change: "Repin shared part to " + action.to.revisionId,
        reason: amendment.rationale,
        createdAt: at,
        sharedRepinId: repinId,
      });
      composition.headRevisionId = successorRevisionId;
      return { ...target, successorRevisionId };
    });
    (p.sharedRepins ??= []).push({
      id: repinId,
      amendmentId: amendment.id,
      from: action.from,
      to: action.to,
      variantAssetIds: action.variantAssetIds,
      ...(compositions.length ? { compositions } : {}),
      at,
    });
  }

  private familySource(
    p: Project,
    pin: { assetId: string; revisionId: string },
    sourceHash: string,
  ) {
    const revision = p.revisions.find((entry) => entry.id === pin.revisionId);
    if (
      revision?.assetId !== pin.assetId ||
      revision.stage === "sketch" ||
      !revision.files.some(
        (file) => file.kind === "model" && file.hash === sourceHash,
      )
    )
      throw Error(
        "Measurement source must match the owned GLB on the pinned revision",
      );
  }

  private async deriveFamily(
    p: Project,
    family: Pick<FamilyDeclaration, "requiredProperties" | "requiredBones">,
    pin: { assetId: string; revisionId: string },
    sourceHash: string,
    load: (digest: string) => Promise<Buffer>,
  ) {
    this.familySource(p, pin, sourceHash);
    const bytes = await load(sourceHash);
    if (hash(bytes) !== sourceHash)
      throw Error("Measurement source blob hash mismatch");
    return extractFamilyMeasurements(bytes, family);
  }

  async verifyFamilySources(
    p: Project,
    load: (digest: string) => Promise<Buffer>,
  ) {
    const families = new Map(
      (p.baseFamilies ?? []).map((family) => [family.revisionId, family]),
    );
    for (const family of families.values()) {
      const derived = await this.deriveFamily(
        p,
        family,
        family.base,
        family.baseline.sourceHash,
        load,
      );
      if (!isDeepStrictEqual(family.derived, derived))
        throw Error("Stored family baseline differs from the pinned GLB");
    }
    for (const review of p.familyReviews ?? []) {
      const family = families.get(review.familyRevisionId)!;
      const derived = await this.deriveFamily(
        p,
        family,
        review.candidate,
        review.measurements.sourceHash,
        load,
      );
      if (!isDeepStrictEqual(review.derived, derived))
        throw Error("Stored family review differs from the pinned GLB");
    }
  }

  private validateFamilies(p: Project) {
    const families = new Map(
      (p.baseFamilies ?? []).map((family) => [family.revisionId, family]),
    );
    if (families.size !== (p.baseFamilies?.length ?? 0))
      throw Error("Duplicate base family revision ID");

    const familyPins = new Set<string>();
    for (const family of families.values()) {
      const key = family.id + ":" + family.base.revisionId;
      if (familyPins.has(key))
        throw Error("Duplicate family declaration for the base revision");
      familyPins.add(key);
      this.familySource(p, family.base, family.baseline.sourceHash);
      const properties = new Set(family.requiredProperties);
      const bones = new Set(family.requiredBones);
      if (
        (!properties.size && !bones.size) ||
        properties.size !== family.requiredProperties.length ||
        bones.size !== family.requiredBones.length ||
        !compareFamilyMeasurements(family, family.baseline, family.derived)
          .passed
      )
        throw Error(
          "Family baseline must contain exactly the required measurements",
        );
      for (const boneId of bones) {
        const visited = new Set([boneId]);
        let parent = family.derived.bones[boneId].parentId;
        while (parent !== null) {
          if (!bones.has(parent) || visited.has(parent))
            throw Error("Invalid family rest-bone hierarchy");
          visited.add(parent);
          parent = family.derived.bones[parent].parentId;
        }
      }
    }

    for (const review of p.familyReviews ?? []) {
      const family = families.get(review.familyRevisionId);
      if (!family)
        throw Error("Review must reference an existing family revision");
      if (review.candidate.assetId === family.base.assetId)
        throw Error("Candidate must be a different asset from the family base");
      this.familySource(p, review.candidate, review.measurements.sourceHash);
      if (
        !isDeepStrictEqual(
          review.result,
          compareFamilyMeasurements(
            family,
            review.measurements,
            review.derived,
          ),
        )
      )
        throw Error("Stored family review does not match the measurements");
    }
  }

  validate(p: Project) {
    if (
      p.sceneLoomProjectId &&
      p.id !== sceneLoomLibraryId(p.sceneLoomProjectId)
    )
      throw Error("Incorrect Scene Loom library ID");
    const pins = new Set<string>();
    for (const pin of p.sceneLoomPins ?? []) {
      if (!p.sceneLoomProjectId)
        throw Error("Scene Loom pins require a linked library");
      const key = pin.storyboardId + ":" + pin.suggestionId;
      if (pins.has(key)) throw Error("Duplicate Scene Loom suggestion pin");
      pins.add(key);
      if (
        new Set(pin.sceneIds).size !== pin.sceneIds.length ||
        !pin.sceneIds.includes(pin.generatedFromSceneId)
      )
        throw Error("Invalid linked scene IDs");
      if (
        !p.revisions.some(
          (r) => r.id === pin.revisionId && r.assetId === pin.assetId,
        )
      )
        throw Error("Scene Loom pin must reference an existing asset revision");
    }

    for (const entries of [
      p.categories,
      p.assets,
      p.revisions,
      p.decisions,
      p.feedback,
      p.familyReviews ?? [],
      p.sharedAmendments ?? [],
      p.sharedRepins ?? [],
    ])
      if (new Set(entries.map((e) => e.id)).size !== entries.length)
        throw Error("Duplicate record ID");
    this.validateChecklists(p);
    this.validateSharedRevisions(p);
    validateCompositions(p);
    this.validateFamilies(p);
    for (const a of p.assets) {
      if (!p.categories.some((c) => c.id === a.categoryId))
        throw Error("Missing category");
      if (
        a.base &&
        !p.revisions.some(
          (r) => r.id === a.base!.revisionId && r.assetId === a.base!.assetId,
        )
      )
        throw Error("Missing base revision");
    }
    const history = p.compositionHistory;
    const archived = history?.revisions ?? [];
    const revisions = [...p.revisions, ...archived];
    if (new Set(revisions.map(({ id }) => id)).size !== revisions.length)
      throw Error("Duplicate live and archived revision ID");
    if (history) {
      const studies = new Map(archived.map((entry) => [entry.id, entry]));
      const assetIds = new Set(history.assets.map(({ id }) => id));
      if (
        assetIds.size !== history.assets.length ||
        archived.some((entry) => !assetIds.has(entry.assetId)) ||
        [...history.acceptance, ...history.feedback].some(
          ({ revisionId }) => !studies.has(revisionId),
        ) ||
        Object.entries(history.accepted).some(
          ([assetId, revisionId]) =>
            studies.get(revisionId)?.assetId !== assetId,
        )
      )
        throw Error("Invalid composition study history");
    }
    for (const r of revisions) {
      if (r.stage === "sketch" && !r.files.some((f) => f.kind === "image"))
        throw Error("Sketch requires image");
      if (
        r.stage !== "sketch" &&
        (!r.files.some((f) => f.kind === "model") ||
          !r.files.some((f) => f.kind === "blend"))
      )
        throw Error("3D revision requires model/source");
      if (
        !(archived.includes(r) ? history!.assets : p.assets).some(
          (a) => a.id === r.assetId,
        )
      )
        throw Error("Missing asset");
      if (
        !archived.includes(r) &&
        r.parentId &&
        !revisions.some(
          (s) =>
            s.id === r.parentId && s.assetId === r.assetId && s.id !== r.id,
        )
      )
        throw Error("Invalid parent revision");
    }
    const renderSets = [...p.renderSets, ...(history?.renderSets ?? [])];
    const handoffs = [...p.handoffs, ...(history?.handoffs ?? [])];
    for (const rs of renderSets) {
      const rev = (p.renderSets.includes(rs) ? p.revisions : archived).find(
        (r) => r.id === rs.revisionId && r.assetId === rs.assetId,
      );
      if (
        !rev ||
        !rev.files.some((f) => f.id === rs.modelFileId && f.kind === "model") ||
        JSON.stringify(rs.sources) !==
          JSON.stringify(rev.files.map((f) => ({ id: f.id, hash: f.hash })))
      )
        throw Error("Invalid render provenance");
      if (
        rs.status === "completed" &&
        (rs.outputs.length !== 3 ||
          new Set(rs.outputs.map((o) => o.view)).size !== 3 ||
          !rs.resolved)
      )
        throw Error("Incomplete render set");
    }
    for (const h of handoffs)
      if (
        !(p.handoffs.includes(h) ? p.renderSets : history!.renderSets).some(
          (r) => r.id === h.renderSetId && r.status === "completed",
        )
      )
        throw Error("Missing handoff render set");
    for (const entries of [renderSets, handoffs])
      if (new Set(entries.map((e) => e.id)).size !== entries.length)
        throw Error("Duplicate reference ID");
    for (const [aid, rid] of Object.entries(p.accepted))
      if (!p.revisions.some((r) => r.id === rid && r.assetId === aid))
        throw Error("Invalid accepted reference");
    for (const f of p.feedback)
      if (!p.revisions.some((r) => r.id === f.revisionId))
        throw Error("Missing feedback revision");
    for (const d of p.decisions) {
      if (d.scope && !p.assets.some((a) => a.id === d.scope))
        throw Error("Missing decision asset");
      if (
        d.supersedes &&
        ![...p.decisions, ...(history?.decisions ?? [])].some(
          (s) => s.id === d.supersedes && s.id !== d.id,
        )
      )
        throw Error("Missing superseded decision");
    }
    for (const event of p.acceptance)
      if (!p.revisions.some((r) => r.id === event.revisionId))
        throw Error("Missing accepted revision");
  }
  async atomic(path: string, value: unknown) {
    const tmp = path + "." + randomUUID() + ".tmp";
    const f = await open(tmp, "wx", 0o600);
    try {
      await f.writeFile(JSON.stringify(value, null, 2) + "\n");
      await f.sync();
    } finally {
      await f.close();
    }
    await rename(tmp, path);
  }
  async publishNew(p: Project) {
    this.validate(p);
    const staging = join(this.root, "projects", ".staging-" + randomUUID());
    await mkdir(staging);
    try {
      await this.atomic(join(staging, "project.json"), p);
      await rename(staging, this.path(p.id));
    } catch (e) {
      await rm(staging, { recursive: true, force: true });
      throw e;
    }
  }
  async save(p: Project, previous?: Project) {
    project.parse(p);
    this.validate(p);
    if (previous) {
      await mkdir(join(this.path(p.id), "backups"), { recursive: true });
      await this.atomic(
        join(this.path(p.id), "backups", `${Date.now()}-${randomUUID()}.json`),
        previous,
      );
    }
    await this.atomic(join(this.path(p.id), "project.json"), p);
  }
  async create(input: unknown) {
    return this.serial(async () => {
      const d = createProject.parse(input);
      try {
        await readFile(join(this.path(d.id), "project.json"));
        throw Error("Project already exists");
      } catch (e: any) {
        if (e.code !== "ENOENT") throw e;
      }
      const p: Project = {
        schemaVersion: 1,
        ...d,
        currentTask: "",
        version: 0,
        updatedAt: now(),
        categories: [],
        assets: [],
        revisions: [],
        decisions: [],
        feedback: [],
        accepted: {},
        acceptance: [],
        receipts: [],
        renderSets: [],
        handoffs: [],
      };
      await this.publishNew(p);
      return p;
    });
  }
  async developmentMode(pid: string, assetId?: string) {
    const project = await this.read(pid);
    if (assetId && !project.assets.some(({ id }) => id === assetId))
      return notLive;
    return readDevelopmentMode(
      project,
      this.readLoomDevelopmentMode,
      assetId ? new Set([assetId]) : undefined,
    );
  }
  async apply(pid: string, input: unknown, owner = false) {
    return this.serial(async () => {
      const data = owner ? review.parse(input) : batch.parse(input);
      const previous = await this.read(pid);
      const digest = hash(JSON.stringify(data));
      const receipt = previous.receipts.find(
        (r) => r.requestId === data.requestId,
      );
      if (receipt) {
        if (receipt.digest !== digest)
          throw new Conflict(
            "Request ID was already used with different input",
          );
        return { version: receipt.version, replayed: true };
      }
      const imports =
        "operations" in data
          ? data.operations.filter((op) => op.type === "checklist.import")
          : [];
      if (imports.length) {
        if (
          !("operations" in data) ||
          data.operations.length !== 1 ||
          data.sceneLoom
        )
          throw Error("Checklist import must be its own batch");
        const checklist = verifiedChecklist(imports[0].checklist);
        if (checklist.source.loomProjectId !== previous.sceneLoomProjectId)
          throw Error("Checklist belongs to a different Loom project");
        const incoming = checklistIdentity(checklist);
        const head = (previous.checklistImports ?? [])
          .slice()
          .reverse()
          .find((entry) =>
            sameChecklistScene(checklistIdentity(entry), incoming),
          );
        if (head) {
          const latest = checklistIdentity(head);
          if (
            incoming.checklistRevision < latest.checklistRevision ||
            (incoming.checklistRevision === latest.checklistRevision &&
              incoming.digest === latest.digest)
          )
            return { version: previous.version, replayed: true };
          if (incoming.checklistRevision === latest.checklistRevision)
            throw new Conflict(
              "Checklist revision was already imported with a different digest",
            );
        }
      }
      if (previous.version !== data.expectedVersion)
        throw new Conflict(
          "Project changed; read current state and retry with a new request ID",
        );
      if (
        "operations" in data &&
        data.operations.some((op) => op.type === "scene-loom.unpin") &&
        (data.sceneLoom ||
          data.operations.some((op) => op.type !== "scene-loom.unpin"))
      )
        throw Error(
          "Scene Loom unpin must be its own batch without a generation target",
        );
      const publicationAssets = new Set(
        "operations" in data
          ? data.operations.flatMap((op) =>
              op.type === "revision.publish" ? [op.assetId] : [],
            )
          : [],
      );
      let approvalRequiredFor: string | undefined;
      const generation = "operations" in data ? data.sceneLoom : undefined;
      const pins =
        "operations" in data
          ? data.operations.filter((op) => op.type === "scene-loom.pin")
          : [];
      if (pins.length && !generation)
        throw Error("Scene Loom pins require a generation target");
      if (generation && "operations" in data) {
        if (previous.sceneLoomProjectId !== generation.projectId)
          throw Error(
            "Scene Loom generation targets a different asset library",
          );
        if (
          !pins.length ||
          new Set(pins.map((pin) => pin.suggestionId)).size !== pins.length
        )
          throw Error("Provide one pin per selected suggestion");
        for (const op of data.operations) {
          if (
            op.type !== "category.create" &&
            op.type !== "asset.create" &&
            op.type !== "revision.publish" &&
            op.type !== "scene-loom.pin"
          )
            throw Error("Operation is not allowed in Scene Loom generation");
          if (
            op.type === "revision.publish" &&
            (op.stage !== "sketch" ||
              !pins.some(
                (pin) => pin.revisionId === op.id && pin.assetId === op.assetId,
              ))
          )
            throw Error(
              "Scene Loom generation can publish only pinned 2D concepts",
            );
          if (
            op.type === "asset.create" &&
            !pins.some((pin) => pin.assetId === op.asset.id)
          )
            throw Error("Scene Loom generation can create only pinned assets");
        }
      }
      const p = structuredClone(previous);
      if (generation) {
        p.sceneLoomPins = (p.sceneLoomPins ?? []).filter(
          (pin) =>
            pin.storyboardId !== generation.storyboardId ||
            !pins.some((next) => next.suggestionId === pin.suggestionId),
        );
        for (const { type: _, ...pin } of pins) {
          if (
            !pin.sceneIds.includes(generation.sceneId) ||
            new Set(pin.sceneIds).size !== pin.sceneIds.length
          )
            throw Error("Invalid linked scene IDs");
          const existing = previous.sceneLoomPins?.find(
            (candidate) =>
              candidate.storyboardId === generation.storyboardId &&
              candidate.suggestionId === pin.suggestionId,
          );
          if (
            existing?.assetId === pin.assetId &&
            existing.revisionId === pin.revisionId &&
            existing.sceneIds.length === pin.sceneIds.length &&
            pin.sceneIds.every((sceneId) => existing.sceneIds.includes(sceneId))
          ) {
            p.sceneLoomPins.push(existing);
            continue;
          }
          p.sceneLoomPins.push({
            ...pin,
            storyboardId: generation.storyboardId,
            generatedFromSceneId: generation.sceneId,
            contentRevision: generation.contentRevision,
          });
        }
      }
      const imported: Awaited<ReturnType<typeof inspect>>[] = [];
      const loadMeasurement = async (digest: string) =>
        imported.find(({ file }) => file.hash === digest)?.bytes ??
        readFile(join(this.root, "blobs", digest));
      const checklistSources = new Map<string, Checklist>();
      const verifyRequest = (request: ConceptRequest) => {
        const checklist = p.checklistImports?.find((entry) =>
          sameChecklist(checklistIdentity(entry), request.sourceChecklist),
        );
        if (!checklist) throw Error("Concept request is missing its checklist");
        checklistSources.set(checklist.specDigest, checklist);
      };
      if ("action" in data) {
        const action = data.action;
        if (action.type === "shared.approve" || action.type === "shared.repin")
          await this.applySharedOwnerAction(p, action, loadMeasurement);
        else if (action.type === "composition.place") {
          const composition = p.compositions?.find(
            ({ id }) => id === action.compositionId,
          );
          const parent = composition?.revisions.at(-1);
          if (!composition || !parent || parent.id !== action.revisionId)
            throw new Conflict("Composition head changed; reread the project");
          const basis = placementBasis(composition, parent);
          const bake = basis?.bake;
          const part = parent.parts.find(
            ({ slotId }) => slotId === action.slotId,
          );
          if (!basis || !bake?.slotRoots || !part)
            throw Error(
              "A mapped bake and exact composition slot are required",
            );
          if (sameTransform(partTransform(part, bake)!, action.placement))
            throw Error("Change a placement value before saving");
          const id = randomUUID();
          const { bake: _, ...previous } = parent;
          composition.revisions.push({
            ...previous,
            id,
            parentId: parent.id,
            createdAt: now(),
            parts: parent.parts.map((entry) =>
              entry === part
                ? { ...entry, placement: action.placement }
                : entry,
            ),
            change: "Adjust placement of " + part.slotId,
            reason: action.placement.note,
            placementEdit: { slotId: part.slotId, bakeRevisionId: basis.id },
            ...(bake.independentRoots ? { bake } : {}),
          });
          composition.headRevisionId = id;
        } else if (
          action.type === "checklist.use-spec" ||
          action.type === "checklist.carry"
        ) {
          const request = this.requireConceptRequest(
            p,
            action.requestId,
            undefined,
            action.type === "checklist.carry",
          );
          verifyRequest(request);
          if (action.type === "checklist.use-spec") {
            const asset = p.assets.find(({ id }) => id === request.assetId)!;
            asset.spec = request.spec;
            p.decisions.push({
              id: randomUUID(),
              scope: asset.id,
              createdAt: now(),
              text:
                "Use Rehearsal spec " + request.id + " for " + asset.name + ".",
            });
          } else {
            const source = p.revisions.find(
              ({ id }) => id === action.revisionId,
            );
            if (
              source?.assetId !== request.assetId ||
              source.fixture ||
              approvedRevision(p, request.assetId, source.stage) !== source.id
            )
              throw Error(
                "Carry forward an exact currently approved revision of this asset",
              );
            const pinned = request.spec.pinnedRevision;
            if (pinned && pinned.revisionId !== source.id)
              throw Error(
                "Carry forward the exact revision pinned by Rehearsal",
              );
            (p.checklistCarries ??= []).push({
              id: randomUUID(),
              requestId: request.id,
              revisionId: source.id,
              at: now(),
            });
          }
        } else {
          const rev = p.revisions.find((r) => r.id === action.revisionId);
          if (!rev) throw Error("Revision not found");
          if (action.type === "accept") {
            const prior = p.accepted[rev.assetId];
            p.accepted[rev.assetId] = rev.id;
            p.acceptance.push({
              revisionId: rev.id,
              ...(prior ? { previousRevisionId: prior } : {}),
              at: now(),
            });
          } else
            p.feedback.push({
              id: randomUUID(),
              revisionId: rev.id,
              text: action.text,
              pin: action.pin,
              resolved: false,
              createdAt: now(),
            });
        }
      } else
        for (const op of data.operations) {
          if (op.type === "category.create")
            p.categories.push({ id: op.id, name: op.name });
          if (op.type === "checklist.import") {
            this.importChecklist(p, op.checklist);
            checklistSources.set(op.checklist.specDigest, op.checklist);
          }
          if (op.type === "asset.create") p.assets.push(op.asset);
          if (op.type === "composition.publish") {
            const { bake, ...candidate } = op.revision;
            const composition = p.compositions?.find(
              ({ id }) => id === op.compositionId,
            );
            if (candidate.parentId !== composition?.headRevisionId)
              throw new Conflict(
                "Composition head changed; reread the project",
              );
            if (
              (!composition && !op.name) ||
              (composition && op.name !== undefined)
            )
              throw Error(
                "Provide the composition name only for its first revision",
              );
            const inspected = await inspect({ path: bake.path, kind: "model" });
            const sources = new Map(
              bake.clips.map((clip) => [clip.name, clip]),
            );
            if (
              sources.size !== bake.clips.length ||
              sources.size !== inspected.clips.length
            )
              throw Error("Declare one source for each decoded bake clip");
            const clips = inspected.clips.map(({ name, duration }) => {
              const source = sources.get(name);
              if (!source || duration <= 0)
                throw Error(
                  "Declare one source for each positive-duration bake clip",
                );
              return { ...source, duration };
            });
            const { path: _, ...provenance } = bake;
            const revision = {
              ...candidate,
              parts: candidate.parts.map((part) => {
                const spec = p.assets.find(
                  ({ id }) => id === part.assetId,
                )?.spec;
                return !part.specRequestId && spec?.version === 1
                  ? { ...part, legacySpec: spec }
                  : part;
              }),
              createdAt: now(),
              bake: {
                ...provenance,
                ...inspectSlotRoots(
                  inspected.bytes,
                  candidate.parts.map(({ slotId }) => slotId),
                ),
                clips,
                file: {
                  ...inspected.file,
                  kind: "model" as const,
                  mime: "model/gltf-binary" as const,
                },
              },
            };
            imported.push(inspected);
            if (composition) {
              composition.headRevisionId = revision.id;
              composition.revisions.push(revision);
            } else {
              (p.compositions ??= []).push({
                id: op.compositionId,
                name: op.name!,
                headRevisionId: revision.id,
                revisions: [revision],
              });
            }
          }
          if (op.type === "shared.propose") {
            const amendment = op.amendment;
            const impact = sharedImpact(p, amendment.current);
            if (
              !impact.variantAssetIds.length &&
              !impact.compositions?.length &&
              !p.baseFamilies?.some((family) =>
                sameRevisionPin(family.base, amendment.current),
              ) &&
              !p.sharedAmendments?.some((entry) => {
                const revision = sharedSuccessor(p, entry);
                return (
                  revision?.id === amendment.current.revisionId &&
                  revision.assetId === amendment.current.assetId
                );
              })
            )
              throw Error(
                "The current revision has no shared base association",
              );
            if (
              p.revisions.some(
                (entry) => entry.id === amendment.proposedRevisionId,
              )
            )
              throw Error(
                "Reserve a new revision ID for the proposed shared revision",
              );
            (p.sharedAmendments ??= []).push({
              ...amendment,
              createdAt: now(),
              initialImpact: impact,
            });
          }
          if (op.type === "family.declare") {
            const { declaration } = op;
            const existing =
              p.baseFamilies?.filter(
                (family) => family.id === declaration.id,
              ) ?? [];
            if (
              existing.length &&
              !p.sharedAmendments?.some((entry) => {
                const successor = sharedSuccessor(p, entry);
                return (
                  successor?.id === declaration.base.revisionId &&
                  successor.assetId === declaration.base.assetId &&
                  existing.some((family) =>
                    sameRevisionPin(family.base, entry.current),
                  )
                );
              })
            )
              throw Error(
                "New family declaration requires a published shared amendment",
              );
            const derived = await this.deriveFamily(
              p,
              declaration,
              declaration.base,
              declaration.baseline.sourceHash,
              loadMeasurement,
            );
            (p.baseFamilies ??= []).push({ ...declaration, derived });
          }
          if (op.type === "family.review") {
            const family = p.baseFamilies?.find(
              (entry) => entry.revisionId === op.observation.familyRevisionId,
            );
            if (!family)
              throw Error("Review must reference an existing family revision");
            const base = p.assets.find(
              (asset) => asset.id === op.observation.candidate.assetId,
            )?.base;
            if (
              base?.assetId !== family.base.assetId ||
              base.revisionId !== family.base.revisionId
            )
              throw Error(
                "Candidate must be a variant pinned to the family base",
              );
            const { observation } = op;
            const derived = await this.deriveFamily(
              p,
              family,
              observation.candidate,
              observation.measurements.sourceHash,
              loadMeasurement,
            );
            (p.familyReviews ??= []).push({
              ...observation,
              derived,
              result: compareFamilyMeasurements(
                family,
                observation.measurements,
                derived,
              ),
            });
          }
          if (op.type === "asset.spec") {
            const asset = p.assets.find((entry) => entry.id === op.assetId);
            if (!asset) throw Error("Asset spec asset not found");
            if (asset.spec?.version === 2)
              throw Error(
                "Checklist asset specs change through owner spec resolution",
              );
            const spec = op.fromRehearsalExport
              ? specFromRehearsalExport(op.fromRehearsalExport)
              : op.spec;
            if (spec) {
              if (
                spec.scaleReference &&
                !p.assets.some((a) => a.id === spec.scaleReference!.asset)
              )
                throw Error("Scale reference asset not found in this project");
              asset.spec = spec;
            } else delete asset.spec;
          }
          if (op.type === "scene-loom.unpin") {
            const before = p.sceneLoomPins?.length ?? 0;
            p.sceneLoomPins = (p.sceneLoomPins ?? []).filter(
              (pin) =>
                pin.storyboardId !== op.storyboardId ||
                pin.suggestionId !== op.suggestionId,
            );
            if (p.sceneLoomPins.length === before)
              throw Error("Scene Loom pin not found");
          }
          if (op.type === "task.set") p.currentTask = op.text;
          if (op.type === "decision.add")
            p.decisions.push({
              id: op.id,
              scope: op.scope,
              text: op.text,
              supersedes: op.supersedes,
              createdAt: now(),
            });
          if (op.type === "finding.add") {
            if (!p.revisions.some((r) => r.id === op.revisionId))
              throw Error("Finding revision not found");
            p.feedback.push({
              id: op.id,
              revisionId: op.revisionId,
              text: op.text,
              origin: "agent-review",
              resolved: false,
              createdAt: now(),
            });
          }
          if (op.type === "feedback.resolve") {
            const f = p.feedback.find((f) => f.id === op.id);
            if (!f) throw Error("Feedback not found");
            f.resolved = true;
          }
          if (op.type === "revision.publish") {
            const parent = p.revisions.find(({ id }) => id === op.parentId);
            if (
              op.conceptRequestId &&
              op.stage !== "sketch" &&
              !p.checklistCarries?.some(
                (carry) =>
                  carry.requestId === op.conceptRequestId &&
                  carry.revisionId === op.parentId,
              )
            )
              throw Error(
                "Start new checklist work as a 2D Concept or carry the exact approved parent forward",
              );
            const sourceId = op.conceptRequestId ?? parent?.conceptRequestId;
            const source = sourceId
              ? this.requireConceptRequest(p, sourceId, op.assetId)
              : undefined;
            if (source) verifyRequest(source);
            if (
              !source &&
              p.conceptRequests?.some(
                (entry) =>
                  entry.assetId === op.assetId &&
                  currentChecklist(
                    entry.sourceChecklist,
                    p.checklistImports ?? [],
                  ),
              )
            )
              throw Error(
                "Publish checklist work with the exact concept request ID",
              );
            this.checkSharedPublication(p, op);
            const unapprovedParent = checkPublication(p, op);
            approvalRequiredFor ??= unapprovedParent;
            const files = [];
            let clips: { name: string; duration: number }[] = [];
            for (const input of op.files) {
              const result = await inspect(input);
              imported.push(result);
              files.push(result.file);
              if (input.kind === "model") clips = result.clips;
            }
            if (op.stage === "sketch" && !files.some((f) => f.kind === "image"))
              throw Error("A sketch requires an image");
            if (
              op.stage !== "sketch" &&
              (!files.some((f) => f.kind === "model") ||
                !files.some((f) => f.kind === "blend"))
            )
              throw Error(
                "3D revisions require editable Blender source and a GLB",
              );
            if (files.filter((f) => f.kind === "model").length > 1)
              throw Error("Publish one model per revision");
            p.revisions.push(
              revision.parse({
                id: op.id,
                assetId: op.assetId,
                parentId: op.parentId,
                stage: op.stage,
                summary: op.summary,
                files,
                clips,
                createdAt: now(),
                toolVersions: op.toolVersions,
                fixture: op.fixture,
                technical: "decoded",
                sourceChecklist: source?.sourceChecklist,
                conceptRequestId: source?.id,
              }),
            );
          }
        }
      if ("operations" in data)
        for (const op of data.operations)
          if (op.type === "revision.publish" && op.amendmentId)
            this.checkSharedPublication(p, op);
      p.version++;
      p.updatedAt = now();
      p.receipts.push({
        requestId: data.requestId,
        digest,
        version: p.version,
      });
      p.receipts = p.receipts.slice(-100);
      project.parse(p);
      this.validate(p);
      const checkSource = async () => {
        if (!generation) return;

        if (!this.readSceneLoom)
          throw Error("Scene Loom connection unavailable");
        const source = await this.readSceneLoom(generation);
        if (source.contentRevision !== generation.contentRevision)
          throw new Conflict(
            "Scene Loom storyboard changed; reread and confirm the source",
          );
        if (
          pins.some((pin) =>
            pin.sceneIds.some((sceneId) => !source.sceneIds.includes(sceneId)),
          )
        )
          throw Error("Linked scene is missing from the selected storyboard");
      };
      const checkChecklistSources = async () => {
        for (const checklist of checklistSources.values()) {
          if (!this.verifyCurrentChecklist)
            throw Error("Rehearsal checklist connection unavailable");
          await this.verifyCurrentChecklist(checklist);
        }
      };
      if (imported.length) await checkChecklistSources();
      if (imported.length) await checkSource();
      if (approvalRequiredFor) {
        const mode = await readDevelopmentMode(
          p,
          this.readLoomDevelopmentMode,
          publicationAssets,
        );
        if (mode.effectiveMode === "strict")
          throw Error(
            `Approve exact revision ${approvalRequiredFor} before advancing`,
          );
      }
      // Content-addressed owned copies are installed first. A failed publication
      // may leave unreferenced blobs, never partial visible project records.
      for (const item of imported)
        await this.installBlob(item.file.hash, item.bytes);
      await checkSource();
      await checkChecklistSources();
      await this.save(p, previous);
      return { version: p.version, replayed: false };
    });
  }
  async jobDirectory(pid: string, kind: "render" | "handoff") {
    const parent = join(this.root, "jobs", "projects", id.parse(pid));
    await mkdir(parent, { recursive: true, mode: 0o700 });
    // Project ownership is in the path before any source/output is written.
    return mkdtemp(join(parent, kind + "-"));
  }
  async legacyJobDirectories() {
    try {
      return (await readdir(join(this.root, "jobs")))
        .filter((name) => /^(render|handoff)-/.test(name))
        .sort();
    } catch (e: any) {
      if (e.code === "ENOENT") return [];
      throw e;
    }
  }
  // Destructive owner-authorized reset. Never writes to downstream libraries.
  async clearAssets(pid: string, input: unknown) {
    return this.serial(async () => {
      const d = z
        .object({
          expectedVersion: z.number().int().nonnegative(),
          confirmProjectId: id,
        })
        .strict()
        .parse(input);
      if (d.confirmProjectId !== pid)
        throw Error("Project confirmation mismatch");
      if (this.referenceJobs.size)
        throw new Conflict(
          "A reference job is active; finish or cancel it first",
        );
      const previous = await this.read(pid);
      if (previous.version !== d.expectedVersion)
        throw new Conflict("Project changed");
      const candidates = new Set<string>();
      const retained = new Set<string>();
      // Scan every metadata copy, including backups/recovery. Fail closed on
      // unreadable metadata before changing anything or collecting shared blobs.
      const scan = async (dir: string, target: Set<string>) => {
        for (const entry of await readdir(dir, { withFileTypes: true })) {
          const path = join(dir, entry.name);
          if (entry.isSymbolicLink())
            throw Error("Unexpected metadata symlink");
          if (entry.isDirectory()) await scan(path, target);
          else if (entry.name.endsWith(".json")) {
            const value = JSON.parse(await readFile(path, "utf8"));
            const visit = (v: any) => {
              if (typeof v === "string" && /^[a-f0-9]{64}$/.test(v))
                target.add(v);
              else if (Array.isArray(v)) v.forEach(visit);
              else if (v && typeof v === "object")
                Object.values(v).forEach(visit);
            };
            visit(value);
          }
        }
      };
      for (const entry of await readdir(join(this.root, "projects"))) {
        await scan(
          join(this.root, "projects", entry),
          entry === pid ? candidates : retained,
        );
      }
      const legacyJobs = await this.legacyJobDirectories();
      const p = structuredClone(previous);
      p.assets = [];
      p.revisions = [];
      p.feedback = [];
      p.accepted = {};
      p.acceptance = [];
      p.renderSets = [];
      p.handoffs = [];
      delete p.baseFamilies;
      delete p.familyReviews;
      delete p.sharedAmendments;
      delete p.sharedRepins;
      delete p.compositions;
      delete p.checklistImports;
      delete p.conceptRequests;
      delete p.checklistCarries;
      delete p.sceneLoomPins;
      p.decisions = p.decisions.filter((d) => !d.scope);
      const decisionIds = new Set(p.decisions.map((d) => d.id));
      for (const d of p.decisions)
        if (d.supersedes && !decisionIds.has(d.supersedes)) delete d.supersedes;
      p.receipts = [];
      p.version++;
      p.updatedAt = now();
      for (const file of this.files(p)) retained.add(file.hash);
      const cleanup = join(this.path(pid), "asset-cleanup.json");
      await this.atomic(cleanup, [...candidates]);
      // Do not create a new snapshot containing the deleted assets.
      await this.save(p);
      await rm(join(this.path(pid), "backups"), {
        recursive: true,
        force: true,
      });
      await rm(join(this.path(pid), "recovery"), {
        recursive: true,
        force: true,
      });
      await rm(join(this.root, "jobs", "projects", pid), {
        recursive: true,
        force: true,
      });
      for (const digest of candidates)
        if (!retained.has(digest))
          await rm(join(this.root, "blobs", digest), { force: true });
      await rm(cleanup, { force: true });
      return {
        version: p.version,
        assets: p.assets.length,
        unattributedJobDirectories: legacyJobs,
      };
    });
  }
  async installBlob(digest: string, bytes: Buffer) {
    if (hash(bytes) !== digest) throw Error("Blob hash mismatch");
    const destination = join(this.root, "blobs", digest);
    const verify = async () => {
      if (hash(await readFile(destination)) !== digest)
        throw Error("Stored blob hash mismatch");
    };
    try {
      await verify();
      return;
    } catch (e: any) {
      if (e.code !== "ENOENT") throw e;
    }
    const temporary = join(this.root, "blobs", ".staging-" + randomUUID());
    try {
      const handle = await open(temporary, "wx", 0o600);
      try {
        await handle.writeFile(bytes);
        await handle.sync();
      } finally {
        await handle.close();
      }
      // Hard-link publication is atomic and cannot replace an existing blob.
      try {
        await link(temporary, destination);
      } catch (e: any) {
        if (e.code !== "EEXIST") throw e;
        await verify();
      }
    } finally {
      await unlink(temporary).catch((e: any) => {
        if (e.code !== "ENOENT") throw e;
      });
    }
  }
  async blob(pid: string, rid: string, fid: string, archive = false) {
    const p = await this.read(pid),
      r = (archive ? p.compositionHistory?.revisions : p.revisions)?.find(
        (r) => r.id === rid,
      ),
      f = r?.files.find((f) => f.id === fid);
    if (!f) throw Error("File not found");
    const bytes = await readFile(join(this.root, "blobs", f.hash));
    if (hash(bytes) !== f.hash) throw Error("Stored blob is corrupt");
    return { file: f, bytes };
  }
  async compositionBake(pid: string, cid: string, rid: string) {
    return this.serial(async () => {
      const p = await this.read(pid);
      const composition = p.compositions?.find(({ id }) => id === cid);
      const bake = composition?.revisions.find(({ id }) => id === rid)?.bake;
      if (!bake) throw Error("Composition revision has no bake");
      const bytes = await readFile(join(this.root, "blobs", bake.file.hash));
      if (bytes.length !== bake.file.size || hash(bytes) !== bake.file.hash)
        throw Error("Composition bake is corrupt");
      return { file: bake.file, bytes };
    });
  }
  async backups(pid: string) {
    id.parse(pid);
    try {
      return (await readdir(join(this.path(pid), "backups")))
        .filter((n) => /^[\w-]+\.json$/.test(n))
        .sort()
        .reverse();
    } catch (e: any) {
      if (e.code === "ENOENT") return [];
      throw e;
    }
  }
  async restore(pid: string, input: unknown) {
    return this.serial(async () => {
      if (this.referenceJobs.has(pid))
        throw new Conflict(
          "A reference job is active for this project; finish or cancel it before restoring a backup",
        );
      const d = z
        .object({
          backupId: z.string().regex(/^[\w-]+\.json$/),
          expectedVersion: z.number().int().optional(),
          recoverCorrupt: z.boolean().default(false),
        })
        .strict()
        .parse(input);
      let current: Project | undefined;
      try {
        current = await this.read(pid);
      } catch {}
      if (current && d.recoverCorrupt)
        throw Error("Corrupt recovery is only for unreadable projects");
      if (current && current.version !== d.expectedVersion)
        throw new Conflict("Project changed");
      if (!current && !d.recoverCorrupt)
        throw Error("Use explicit corrupt recovery");
      const p = project.parse(
        JSON.parse(
          await readFile(join(this.path(pid), "backups", d.backupId), "utf8"),
        ),
      );
      this.validate(p);
      if (p.id !== pid) throw Error("Backup identity mismatch");
      await this.verifyFamilySources(p, (digest) =>
        readFile(join(this.root, "blobs", digest)),
      );
      for (const f of this.files(p)) {
        const bytes = await readFile(join(this.root, "blobs", f.hash));
        if (bytes.length !== f.size || hash(bytes) !== f.hash)
          throw Error("Backup file is missing or corrupt");
      }
      if (!current) {
        await mkdir(join(this.path(pid), "recovery"), { recursive: true });
        await copyFile(
          join(this.path(pid), "project.json"),
          join(this.path(pid), "recovery", `${Date.now()}.json`),
        ).catch((e: any) => {
          if (e.code !== "ENOENT") throw e;
        });
      }
      p.version = current ? current.version + 1 : Date.now();
      p.receipts = [];
      this.interruptDetachedRenders(
        p,
        "Restored render has no active process.",
      );
      p.updatedAt = now();
      await this.save(p, current);
      return p;
    });
  }
  files(p: Project) {
    return [
      ...p.revisions.flatMap((r) => r.files),
      ...(p.compositionHistory?.revisions ?? []).flatMap((r) => r.files),
      ...compositionBakes(p).map(({ file }) => file),
      ...[...p.renderSets, ...(p.compositionHistory?.renderSets ?? [])].flatMap(
        (r) => r.outputs.map((o) => ({ ...o, kind: "image" as const })),
      ),
    ];
  }
  async updateReferences(pid: string, fn: (p: Project) => void) {
    return this.serial(async () => {
      const old = await this.read(pid),
        p = structuredClone(old);
      fn(p);
      p.version++;
      p.updatedAt = now();
      await this.save(p, old);
    });
  }
  async bundle(pid: string) {
    return this.serial(async () => {
      const p = await this.read(pid);
      const blobs: Record<string, string> = {};
      for (const f of this.files(p)) {
        const b = await readFile(join(this.root, "blobs", f.hash));
        if (hash(b) !== f.hash) throw Error("Corrupt export file");
        blobs[f.hash] = b.toString("base64");
      }
      return { format: "mesh-foundry-1", project: p, blobs };
    });
  }
  async importBundle(input: unknown) {
    return this.serial(async () => {
      const b = z
        .object({
          format: z.literal("mesh-foundry-1"),
          project,
          blobs: z.record(z.string().regex(/^[a-f0-9]{64}$/), z.string()),
        })
        .strict()
        .parse(input);
      this.validate(b.project);
      for (const r of [
        ...b.project.revisions,
        ...(b.project.compositionHistory?.revisions ?? []),
      ])
        for (const f of r.files) {
          const bytes = Buffer.from(b.blobs[f.hash] ?? "", "base64");
          if (hash(bytes) !== f.hash || bytes.length !== f.size)
            throw Error("Bundle hash mismatch");
          const actual = await inspectBytes(f.kind, bytes);
          if (actual.mime !== f.mime) throw Error("Bundle MIME mismatch");
          if (
            f.kind === "model" &&
            JSON.stringify(actual.clips) !== JSON.stringify(r.clips)
          )
            throw Error("Bundle clip metadata mismatch");
          if (r.technical !== "decoded" && b.project.revisions.includes(r))
            throw Error(
              "Imported Blender verification must be re-established locally",
            );
        }
      for (const rs of [
        ...b.project.renderSets,
        ...(b.project.compositionHistory?.renderSets ?? []),
      ])
        for (const f of rs.outputs) {
          const bytes = Buffer.from(b.blobs[f.hash] ?? "", "base64");
          if (hash(bytes) !== f.hash || bytes.length !== f.size)
            throw Error("Render bundle hash mismatch");
          const actual = await inspectBytes("image", bytes);
          if (actual.mime !== "image/png")
            throw Error("Render bundle MIME mismatch");
        }
      for (const bake of compositionBakes(b.project))
        await verifyCompositionBake(
          bake,
          Buffer.from(b.blobs[bake.file.hash] ?? "", "base64"),
        );
      await this.verifyFamilySources(b.project, async (digest) =>
        Buffer.from(b.blobs[digest] ?? "", "base64"),
      );
      for (const [digest, base64] of Object.entries(b.blobs))
        if (hash(Buffer.from(base64, "base64")) !== digest)
          throw Error("Bundle hash mismatch");
      for (const [digest, base64] of Object.entries(b.blobs)) {
        const bytes = Buffer.from(base64, "base64");
        await this.installBlob(digest, bytes);
      }
      this.interruptDetachedRenders(
        b.project,
        "Imported render has no active process.",
      );
      await this.publishNew(b.project);
      return b.project;
    });
  }
}
