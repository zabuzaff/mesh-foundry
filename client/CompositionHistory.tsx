import { useState } from "react";
import type { Project } from "../shared/schema";
import { StudioSelect } from "./Select";

export function CompositionHistory({
  project,
  back,
}: {
  project: Project;
  back: () => void;
}) {
  const history = project.compositionHistory!;
  const [selectedId, select] = useState("");
  const revision =
    history.revisions.find(({ id }) => id === selectedId) ??
    history.revisions.at(-1)!;
  const name = (assetId: string) =>
    history.assets.find(({ id }) => id === assetId)?.name ?? assetId;
  const files = `/api/projects/${project.id}/composition-history/${revision.id}`;
  const comments = history.feedback.filter(
    ({ revisionId }) => revisionId === revision.id,
  );
  const decisions = history.decisions.filter(
    ({ scope }) => !scope || scope === revision.assetId,
  );
  const approvals = history.acceptance.filter(
    ({ revisionId }) => revisionId === revision.id,
  );

  return (
    <main className="composition-worktable composition-history">
      <div className="composition-heading">
        <h1>Study history</h1>
        <button onClick={back}>Back to compositions</button>
      </div>
      <p>
        Read-only studies from the earlier workflow. These sources retain their
        original evidence and approvals.
      </p>
      <StudioSelect
        label="Archived study"
        value={revision.id}
        onChange={select}
        options={[...history.revisions].reverse().map((entry) => ({
          value: entry.id,
          label:
            name(entry.assetId) +
            " · " +
            entry.summary.split("\n")[0].slice(0, 120),
          description: entry.id,
        }))}
      />
      <h2>{name(revision.assetId)}</h2>
      <dl className="composition-facts">
        <dt>Revision</dt>
        <dd>
          <code>{revision.id}</code>
        </dd>
        <dt>Recorded</dt>
        <dd>{revision.createdAt}</dd>
        {revision.parentId && (
          <>
            <dt>Original parent</dt>
            <dd>
              <code>{revision.parentId}</code>
            </dd>
          </>
        )}
      </dl>
      <p>{revision.summary}</p>
      <h3>Original files</h3>
      <ul>
        {revision.files.map((file) => (
          <li key={file.id}>
            <a download={file.name} href={`${files}/files/${file.id}`}>
              {file.name}
            </a>
          </li>
        ))}
        {history.renderSets
          .filter(({ revisionId }) => revisionId === revision.id)
          .flatMap((set) =>
            set.outputs.map(({ view }) => (
              <li key={set.id + "/" + view}>
                <a
                  download={`${set.id}-${view}.png`}
                  href={`${files}/renders/${set.id}/${view}`}
                >
                  {view} render · {set.id}
                </a>
              </li>
            )),
          )}
      </ul>
      {(approvals.length > 0 ||
        history.accepted[revision.assetId] === revision.id) && (
        <>
          <h3>Archived approval</h3>
          {approvals.map(({ at }, index) => (
            <p key={index}>{at}</p>
          ))}
          {history.accepted[revision.assetId] === revision.id && (
            <p>Selected in the original library.</p>
          )}
        </>
      )}
      {!!comments.length && (
        <>
          <h3>Review notes</h3>
          <ul>
            {comments.map(({ id, text }) => (
              <li key={id}>{text}</li>
            ))}
          </ul>
        </>
      )}
      {!!decisions.length && (
        <>
          <h3>Original decisions</h3>
          <ul>
            {decisions.map(({ id, text }) => (
              <li key={id}>{text}</li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
