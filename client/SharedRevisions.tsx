import type { OwnerReviewAction, Project } from "../shared/schema";
import {
  sameRevisionPin,
  sharedSuccessor,
  sharedVariantIds,
} from "../shared/shared-revisions";
import { Disclosure } from "./MotionUI";

export function SharedRevisions({
  project,
  assetId,
  revisionId,
  busy,
  review,
}: {
  project: Project;
  assetId: string;
  revisionId?: string;
  busy: boolean;
  review: (action: OwnerReviewAction) => void;
}) {
  const amendments = (project.sharedAmendments ?? [])
    .filter(({ current }) => current.assetId === assetId)
    .reverse();
  const base = project.assets.find(({ id }) => id === assetId)?.base;
  if (!amendments.length && !base) return null;

  const pinEvent = project.sharedRepins
    ?.slice()
    .reverse()
    .find(({ variantAssetIds }) => variantAssetIds.includes(assetId));
  const families = base
    ? project.baseFamilies?.filter((family) =>
        sameRevisionPin(family.base, base),
      )
    : undefined;

  return (
    <Disclosure title="Shared revisions" className="shared-revisions">
      {base && (
        <div className="shared-revision">
          <p>
            Pinned base <strong>{base.revisionId}</strong>
          </p>
          {pinEvent && (
            <p>Earlier evidence applies to {pinEvent.from.revisionId}.</p>
          )}
          {families?.map((family) => {
            const report = project.familyReviews
              ?.slice()
              .reverse()
              .find(
                (entry) =>
                  entry.familyRevisionId === family.revisionId &&
                  entry.candidate.revisionId === revisionId,
              );
            return (
              <p key={family.revisionId}>
                {family.name} ·{" "}
                {report
                  ? report.result.passed
                    ? "Passed"
                    : "Failed checks"
                  : "Review required"}
              </p>
            );
          })}
        </div>
      )}
      {amendments.map((amendment) => {
        const dependents = sharedVariantIds(project, amendment.current);
        const successor = sharedSuccessor(project, amendment);
        const to = { assetId, revisionId: amendment.proposedRevisionId };
        const waitingForFamily = (project.baseFamilies ?? []).some(
          (family) =>
            sameRevisionPin(family.base, amendment.current) &&
            !project.baseFamilies?.some(
              (next) => next.id === family.id && sameRevisionPin(next.base, to),
            ),
        );
        const impactChanged =
          amendment.approval &&
          amendment.approval.impact.variantAssetIds.join() !==
            dependents.join();
        const repin = (variantAssetIds: string[]) =>
          review({
            type: "shared.repin",
            amendmentId: amendment.id,
            from: amendment.current,
            to,
            variantAssetIds,
          });
        return (
          <div className="shared-revision" key={amendment.id}>
            <p className="shared-revision-pins">
              <strong>{amendment.current.revisionId}</strong>
              <span>
                Proposed successor <strong>{to.revisionId}</strong>
              </span>
            </p>
            <p>{amendment.invariantChange}</p>
            <p>{amendment.rationale}</p>
            <p role="status">
              {successor
                ? dependents.length +
                  (dependents.length === 1
                    ? " variant remains pinned"
                    : " variants remain pinned")
                : "Affects " +
                  dependents.length +
                  (dependents.length === 1 ? " variant" : " variants")}
            </p>
            {dependents.length > 0 && (
              <ul>
                {dependents.map((id) => {
                  const name =
                    project.assets.find((entry) => entry.id === id)?.name ?? id;
                  return (
                    <li key={id}>
                      <span>{name}</span>
                      {successor && !waitingForFamily && (
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={"Repin " + name}
                          onClick={() => repin([id])}
                        >
                          Repin
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {successor ? (
              dependents.length > 0 &&
              (waitingForFamily ? (
                <p>Declare the successor family before repinning.</p>
              ) : (
                <>
                  <p>Each variant stays pinned until you move it.</p>
                  {dependents.length > 1 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => repin(dependents)}
                    >
                      Repin all {dependents.length} variants
                    </button>
                  )}
                </>
              ))
            ) : !amendment.approval || impactChanged ? (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  review({ type: "shared.approve", amendmentId: amendment.id })
                }
              >
                {impactChanged ? "Approve updated impact" : "Approve amendment"}
              </button>
            ) : (
              <p>Approved for build</p>
            )}
          </div>
        );
      })}
    </Disclosure>
  );
}
