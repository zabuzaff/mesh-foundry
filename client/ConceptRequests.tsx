import {
  currentChecklist,
  matchingAssetSpec,
} from "../shared/checklist-identity";
import type { ConceptRequest } from "../shared/checklists";
import type { OwnerReviewAction, Project } from "../shared/schema";
import { nextStage, isApproved } from "../shared/progression";
import { Disclosure } from "./MotionUI";

export function ConceptRequests({
  project,
  assetId,
  revisionId,
  busy,
  copy,
  advance,
  review,
}: {
  project: Project;
  assetId: string;
  revisionId?: string;
  busy: boolean;
  copy: (request: ConceptRequest) => void;
  advance: (request: ConceptRequest) => void;
  review: (action: OwnerReviewAction) => void;
}) {
  const requests =
    project.conceptRequests?.filter(
      (request) =>
        request.assetId === assetId &&
        currentChecklist(
          request.sourceChecklist,
          project.checklistImports ?? [],
        ),
    ) ?? [];
  if (!requests.length) return null;
  const spec = project.assets.find(({ id }) => id === assetId)?.spec;
  const revision = project.revisions.find(({ id }) => id === revisionId);
  return (
    <Disclosure className="shared-revisions" title="Rehearsal concepts">
      {requests.map((request) => {
        const ready =
          spec?.version === 2 && matchingAssetSpec(spec, request.spec);
        const published = project.revisions.some(
          (entry) => entry.conceptRequestId === request.id,
        );
        const carry = project.checklistCarries?.find(
          ({ requestId }) => requestId === request.id,
        );
        const canCarry =
          revision &&
          !revision.fixture &&
          isApproved(project, revision) &&
          revision.conceptRequestId !== request.id &&
          (!request.spec.pinnedRevision ||
            request.spec.pinnedRevision.revisionId === revision.id);
        const { loomStoryboardId, sceneId, checklistRevision } =
          request.sourceChecklist;
        return (
          <div className="shared-revision" key={request.id}>
            <p>
              <strong>{sceneId}</strong> · {loomStoryboardId} · Checklist{" "}
              {checklistRevision}
            </p>
            {!ready && (
              <p>
                Asset spec conflict. Switch to this checklist’s build dimensions
                and clearances to proceed.
              </p>
            )}
            {!ready ? (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  review({ type: "checklist.use-spec", requestId: request.id })
                }
              >
                Use this checklist spec
              </button>
            ) : carry ? (
              <>
                <p>Carried forward {carry.revisionId}</p>
                {revision &&
                  carry.revisionId === revision.id &&
                  isApproved(project, revision) &&
                  nextStage(revision.stage) && (
                    <button type="button" onClick={() => advance(request)}>
                      {revision.stage === "sketch"
                        ? "Copy 3D prototype prompt"
                        : "Copy developed model prompt"}
                    </button>
                  )}
              </>
            ) : (
              <>
                {published ? (
                  <p>Concept published</p>
                ) : (
                  <button type="button" onClick={() => copy(request)}>
                    Copy concept prompt
                  </button>
                )}
                {canCarry && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      review({
                        type: "checklist.carry",
                        requestId: request.id,
                        revisionId: revision.id,
                      })
                    }
                  >
                    Carry forward {revision.id}
                  </button>
                )}
              </>
            )}
          </div>
        );
      })}
    </Disclosure>
  );
}
