import {
  ArrowRight,
  Box,
  Check,
  Circle,
  CircleAlert,
  CircleDashed,
  Copy,
  MapPin,
  Search,
} from "lucide-react";
import type { ReactNode, RefObject } from "react";
import {
  approvedRevision,
  isApproved,
  type Revision,
} from "../shared/progression";
import type { Project } from "../shared/schema";

export const stages = [
  { id: "sketch", name: "Concept", title: "2D Concept" },
  { id: "study", name: "Prototype", title: "3D Prototype" },
  { id: "model", name: "Model", title: "Developed Model" },
] as const;
export type Stage = Revision["stage"];
type State = "Accepted" | "Candidate" | "Not started";
export function stageState(p: Project, assetId: string, stage: Stage): State {
  const newest = p.revisions
    .filter((r) => r.assetId === assetId && r.stage === stage)
    .at(-1);
  if (!newest) return "Not started";
  return approvedRevision(p, assetId, stage) === newest.id
    ? "Accepted"
    : "Candidate";
}
export function Status({
  state,
  chip = false,
}: {
  state: State | "Needs review" | "Open" | "Resolved";
  chip?: boolean;
}) {
  const Icon =
    state === "Accepted" || state === "Resolved"
      ? Check
      : state === "Not started"
        ? CircleDashed
        : state === "Open"
          ? CircleAlert
          : Circle;
  return (
    <span className={`${chip ? "chip " : ""}state`} data-state={state}>
      <Icon aria-hidden="true" />
      <span>{state}</span>
    </span>
  );
}
export function Track({
  p,
  assetId,
  current,
}: {
  p: Project;
  assetId: string;
  current?: Stage;
}) {
  const states = stages.map((stage) => stageState(p, assetId, stage.id));
  return (
    <div
      className={current ? "track progress-track" : "track"}
      data-progress={states.lastIndexOf("Accepted")}
    >
      {stages.map((stage, i) => (
        <div
          key={stage.id}
          className="track-step"
          data-current={stage.id === current}
          title={stage.name + " · " + states[i]}
        >
          <strong>{stage.name}</strong>
          <Status state={states[i]} />
        </div>
      ))}
    </div>
  );
}
export type Filter = "All" | "Needs review" | "Feedback open" | "Accepted";
const filters: Filter[] = ["All", "Needs review", "Feedback open", "Accepted"];

export function Library({
  p,
  query,
  setQuery,
  search,
  filter,
  setFilter,
  open,
  copyConcept,
  projectActions,
}: {
  p: Project | null;
  query: string;
  setQuery: (value: string) => void;
  search: RefObject<HTMLInputElement | null>;
  filter: Filter;
  setFilter: (value: Filter) => void;
  open: (assetId: string) => void;
  copyConcept?: () => void;
  projectActions: ReactNode;
}) {
  const assets = (p?.assets ?? []).map((asset) => {
    const revisions = p!.revisions.filter((r) => r.assetId === asset.id);
    const newest = revisions.at(-1);
    const accepted = newest ? isApproved(p!, newest) : false;
    const concept = revisions
      .filter(
        (r) => r.stage === "sketch" && r.files.some((f) => f.kind === "image"),
      )
      .at(-1);
    const image = concept?.files.filter((f) => f.kind === "image").at(-1);
    const render =
      newest &&
      p!.renderSets
        .filter(
          (r) =>
            r.revisionId === newest.id &&
            r.status === "completed" &&
            r.outputs.length,
        )
        .at(-1);
    const output =
      render?.outputs.find((o) => o.view === "three-quarter") ??
      render?.outputs[0];
    const thumb =
      render && output
        ? `/api/projects/${p!.id}/renders/${render.id}/${output.view}`
        : image && concept
          ? `/api/projects/${p!.id}/revisions/${concept.id}/files/${image.id}`
          : undefined;
    const openNotes = newest
      ? p!.feedback.filter((f) => f.revisionId === newest.id && !f.resolved)
          .length
      : 0;
    return { asset, newest, accepted, thumb, openNotes };
  });
  const matched = assets.filter(({ asset }) =>
    asset.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const byFilter = (item: (typeof assets)[number], value: Filter) => {
    switch (value) {
      case "All":
        return true;
      case "Accepted":
        return item.accepted;
      case "Needs review":
        return !!item.newest && !item.accepted;
      case "Feedback open":
        return item.openNotes > 0;
    }
  };
  const visible = matched.filter((item) => byFilter(item, filter));
  return (
    <main className="library-view" aria-label="Asset library">
      <div className="library-inner">
        <header className="library-heading">
          <div>
            <div className="eyebrow">
              {p?.name ?? "Project"} · asset library
            </div>
            <h1>
              {p?.categories.length === 1
                ? p.categories[0].name
                : (p?.name ?? "Asset library")}
            </h1>
            <p>
              Every asset moves from 2D concept to 3D prototype to developed
              model. Each step waits for your acceptance.
            </p>
          </div>
          <div className="library-tools">
            <label className="library-search glass">
              <Search size={16} aria-hidden="true" />
              <input
                ref={search}
                aria-label="Search assets"
                placeholder="Search assets"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <kbd>{/Mac/i.test(navigator.platform) ? "⌘K" : "Ctrl+K"}</kbd>
            </label>
            {projectActions}
          </div>
        </header>
        {p && (
          <div className="stage-tiles">
            {stages.map((stage, i) => {
              const states = assets.map(({ asset }) =>
                stageState(p, asset.id, stage.id),
              );
              const accepted = states.filter(
                (state) => state === "Accepted",
              ).length;
              const waiting = states.filter(
                (state) => state === "Candidate",
              ).length;
              return (
                <div className="stage-tile glass" key={stage.id}>
                  <span className="tile-number">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h2>{stage.title}</h2>
                    <p>
                      <Check /> <code>{accepted}</code> accepted{" "}
                      <span className="tile-wait">
                        {waiting ? (
                          <>
                            <Circle /> <code>{waiting}</code> to review
                          </>
                        ) : (
                          "none waiting"
                        )}
                      </span>
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div
          className="library-filters"
          role="group"
          aria-label="Filter assets"
        >
          {filters.map((name) => (
            <button
              key={name}
              aria-pressed={name === filter}
              onClick={() => setFilter(name)}
            >
              {name}{" "}
              <code>
                {matched.filter((item) => byFilter(item, name)).length}
              </code>
            </button>
          ))}
        </div>
        {!assets.length ? (
          <div className="empty glass">
            <img src="/mark.svg" alt="" />
            <h2>Your next idea starts here.</h2>
            <p>
              Discuss it with Codex. Your sketches, models and animation takes
              will arrive in this worktable.
            </p>
            <button
              className="primary"
              disabled={!copyConcept}
              onClick={copyConcept}
            >
              <Copy size={15} />
              Copy concept prompt
            </button>
          </div>
        ) : !visible.length ? (
          <p className="library-empty">
            {query.trim()
              ? `No assets match “${query.trim()}”.`
              : "No assets match this filter."}
          </p>
        ) : (
          p?.categories.map((category) => {
            const cards = visible.filter(
              ({ asset }) => asset.categoryId === category.id,
            );
            return cards.length ? (
              <section className="asset-group" key={category.id}>
                <header>
                  <h2>{category.name}</h2>
                  <span />
                  <code>{cards.length}</code>
                </header>
                <div className="asset-grid">
                  {cards.map(
                    ({ asset, newest, accepted, thumb, openNotes }) => (
                      <button
                        className="asset-card glass"
                        key={asset.id}
                        onClick={() => open(asset.id)}
                      >
                        <div className="asset-thumb">
                          {thumb ? (
                            <img src={thumb} loading="lazy" alt="" />
                          ) : (
                            <Box size={36} aria-hidden="true" />
                          )}
                          <Status
                            chip
                            state={
                              accepted
                                ? "Accepted"
                                : newest
                                  ? "Needs review"
                                  : "Not started"
                            }
                          />
                        </div>
                        <div className="asset-card-body">
                          <h3>{asset.name}</h3>
                          <Track p={p} assetId={asset.id} />
                          <div className="asset-meta">
                            <code title={newest?.id}>
                              {newest?.id ?? "No revision"}
                            </code>
                            <span
                              className={openNotes ? "has-notes" : ""}
                              aria-label={`${openNotes} open feedback`}
                            >
                              <MapPin size={13} />
                              <code>{openNotes}</code>
                            </span>
                            <ArrowRight size={14} />
                          </div>
                        </div>
                      </button>
                    ),
                  )}
                </div>
              </section>
            ) : null;
          })
        )}
      </div>
    </main>
  );
}
