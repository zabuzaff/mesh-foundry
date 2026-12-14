import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { currentChecklist } from "../shared/checklist-identity";
import {
  partTransform,
  placementBasis,
  placementPatch,
  sameTransform,
} from "../shared/composition-placement";
import { PlacementEditor, type GizmoMode } from "./CompositionPlacement";
import type {
  CompositionRevision,
  PlacementOverride,
  PlacementTransform,
  Project,
} from "../shared/schema";
import { Transport } from "./MotionUI";
import { StudioSelect } from "./Select";
import { CompositionHistory } from "./CompositionHistory";
import type { Box3 } from "three";
import type { CameraState } from "./Viewer";

const Viewer = lazy(() =>
  import("./Viewer").then((module) => ({ default: module.Viewer })),
);
type Composition = NonNullable<Project["compositions"]>[number];
type Bake = NonNullable<CompositionRevision["bake"]>;

export function Compositions({
  project,
  composition,
  busy,
  onPlace,
  onCopyBake,
  onBrowse,
}: {
  project?: Project;
  composition?: Composition;
  busy: boolean;
  onCopyBake?: (head?: CompositionRevision) => void;
  onBrowse: () => void;
  onPlace: (action: {
    type: "composition.place";
    compositionId: string;
    revisionId: string;
    slotId: string;
    placement: PlacementOverride;
  }) => void;
}) {
  const [selectedRevision, setRevision] = useState("");
  const [selectedSlot, setSlot] = useState("");
  const [edited, setEdited] = useState<{
    revisionId: string;
    slot: string;
    transform: PlacementTransform;
  }>();
  const [mode, setMode] = useState<GizmoMode>("translate");
  const [bounds, setBounds] = useState<{
    hash: string;
    slots: Map<string, Box3>;
  }>();
  const revisionTrigger = useRef<HTMLButtonElement>(null);
  const [showHistory, setShowHistory] = useState(false);
  const hasHistory = !!project?.compositionHistory?.revisions.length;
  if (showHistory && project && hasHistory)
    return (
      <CompositionHistory
        project={project}
        back={() => setShowHistory(false)}
      />
    );
  if (!project || !composition) {
    return (
      <main className="composition-empty">
        <div className="empty glass">
          <svg
            className="composition-art"
            viewBox="0 0 220 120"
            fill="none"
            aria-hidden="true"
          >
            <ellipse
              cx="110"
              cy="96"
              rx="96"
              ry="18"
              fill="rgb(255 217 160 / 14%)"
            />
            <g stroke="rgb(255 255 255 / 22%)" strokeDasharray="4 5">
              <path d="M30 96h160M110 78v36" />
            </g>
            <path
              d="M52 92V58l18-8 18 8v34l-18 8z"
              fill="rgb(171 188 255 / 30%)"
              stroke="#abbcff"
            />
            <path d="M52 58l18 8 18-8M70 66v34" stroke="#abbcff" />
            <rect
              x="104"
              y="44"
              width="14"
              height="48"
              rx="7"
              fill="rgb(247 246 243 / 70%)"
            />
            <circle cx="111" cy="36" r="8" fill="rgb(247 246 243 / 70%)" />
            <path
              d="M138 92V70l22-10 22 10v22l-22 10z"
              fill="rgb(143 230 196 / 26%)"
              stroke="#8fe6c4"
            />
            <path
              d="M86 40c18-22 40-22 60-6"
              stroke="#ffd59a"
              strokeDasharray="3 5"
              strokeWidth="1.6"
            />
          </svg>
          <h1>No compositions yet</h1>
          <p>
            A composition puts accepted assets on one stage and bakes a game
            clip from them. Each placed asset stays pinned to its exact
            revision.
          </p>
          <ol>
            <li>
              Accept the assets you want to place. Only accepted revisions can
              be pinned.
            </li>
            <li>Copy the bake prompt and paste it into Codex.</li>
            <li>
              The baked clip lands here for placement review and clearance
              checks.
            </li>
          </ol>
          <div className="composition-empty-actions">
            {onCopyBake && (
              <button className="primary" onClick={() => onCopyBake()}>
                Copy game bake prompt
              </button>
            )}
            <button onClick={onBrowse}>Browse accepted assets</button>
          </div>
          {hasHistory && (
            <button onClick={() => setShowHistory(true)}>
              View study history
            </button>
          )}
        </div>
      </main>
    );
  }
  const head = composition.revisions.at(-1)!;
  const revision =
    composition.revisions.find(({ id }) => id === selectedRevision) ?? head;
  const historical = revision.id !== head.id;
  const basis = placementBasis(composition, revision)?.bake;
  const slot =
    revision.parts.find(({ slotId }) => slotId === selectedSlot)?.slotId ??
    revision.parts[0].slotId;
  const canEdit = !historical && !!basis?.slotRoots;
  const saved = basis?.slotRoots
    ? Object.fromEntries(
        revision.parts.map((part) => [
          part.slotId,
          partTransform(part, basis)!,
        ]),
      )
    : undefined;
  const draft =
    edited?.revisionId === revision.id && edited.slot === slot
      ? edited.transform
      : saved?.[slot];
  function updateDraft(transform: PlacementTransform) {
    setEdited({ revisionId: revision.id, slot, transform });
  }
  function save(placement: PlacementOverride) {
    if (!canEdit || busy || !saved || sameTransform(saved[slot], placement))
      return;
    onPlace({
      type: "composition.place",
      compositionId: composition!.id,
      revisionId: revision.id,
      slotId: slot,
      placement,
    });
  }
  const preview =
    draft &&
    [...draft.position, ...draft.rotationEuler, ...draft.scale].every(
      Number.isFinite,
    ) &&
    draft.scale.every((value) => value > 0)
      ? draft
      : saved?.[slot];
  const patch = placementPatch(project.id, composition, revision);
  const previousBake = composition.revisions
    .slice(0, composition.revisions.indexOf(revision))
    .reverse()
    .find(({ bake }) => bake);
  return (
    <>
      <main className="composition-worktable">
        <div className="composition-heading">
          <h1>{composition.name}</h1>
          <StudioSelect
            label="Composition revision"
            triggerRef={revisionTrigger}
            value={historical ? revision.id : ""}
            onChange={setRevision}
            options={composition.revisions
              .map((entry, index) => ({
                value: entry.id === head.id ? "" : entry.id,
                label: `Revision ${index + 1} · ${entry.change}`,
                description: entry.id,
              }))
              .reverse()}
          />
        </div>
        {revision.bake ? (
          <CompositionPlayer
            key={revision.id}
            historical={historical}
            bake={revision.bake}
            placement={
              basis?.independentRoots && basis.slotRoots && saved
                ? {
                    roots: basis.slotRoots,
                    onBounds: (slots) =>
                      setBounds({ hash: basis.file.hash, slots }),
                    transforms:
                      canEdit && preview
                        ? { ...saved, [slot]: preview }
                        : saved,
                    gizmo:
                      canEdit && !busy && preview === draft
                        ? {
                            slot,
                            mode,
                            change: updateDraft,
                            commit: (transform) =>
                              save({
                                ...transform,
                                note: "Adjust placement with gizmo",
                              }),
                          }
                        : undefined,
                  }
                : undefined
            }
            url={`/api/projects/${project.id}/compositions/${composition.id}/revisions/${revision.id}/bake`}
          />
        ) : (
          <section
            className="review-stage composition-stage"
            aria-label="Composition preview"
          >
            <div className="stage-label">
              <span>
                {historical ? "Historical revision" : "Latest revision"}
              </span>
              <span>Bake out of date</span>
            </div>
            <div className="composition-stage-empty">
              <h2>Fresh bake needed</h2>
              <p>
                {revision.placementEdit
                  ? "This slot arrangement needs a fresh game bake."
                  : "The pinned parts changed in this revision."}
              </p>
              {previousBake && (
                <button
                  onClick={() => {
                    setRevision(previousBake.id);
                    revisionTrigger.current?.focus();
                  }}
                >
                  View last baked revision
                </button>
              )}
            </div>
          </section>
        )}
      </main>
      <aside className="inspector composition-inspector">
        {hasHistory && (
          <button
            className="composition-bake-action"
            onClick={() => setShowHistory(true)}
          >
            View study history
          </button>
        )}
        {!historical && onCopyBake && (
          <button
            className="composition-bake-action"
            onClick={() => onCopyBake(head)}
          >
            Copy game bake prompt
          </button>
        )}
        {canEdit && basis && draft && (
          <PlacementEditor
            key={revision.id + "/" + slot}
            revision={revision}
            project={project}
            basis={basis}
            slot={slot}
            onSlot={(value) => {
              setSlot(value);
              setEdited(undefined);
            }}
            draft={draft}
            saved={saved!}
            bounds={
              bounds && bounds.hash === basis.file.hash
                ? bounds.slots
                : undefined
            }
            onDraft={updateDraft}
            mode={mode}
            onMode={setMode}
            busy={busy}
            onSave={save}
          />
        )}
        {!!patch?.overrides.length && (
          <a
            className="placement-patch"
            download={revision.id + "-placement.json"}
            href={
              "data:application/json;charset=utf-8," +
              encodeURIComponent(JSON.stringify(patch, null, 2))
            }
          >
            Apply to game · download patch
          </a>
        )}
        <h2>Provenance</h2>
        {revision.placementEdit && (
          <p>Bake measurements are stale for this placement.</p>
        )}
        {revision.bake && !basis?.slotRoots && (
          <p>Placement editing needs a bake with named slot roots.</p>
        )}
        <dl className="composition-facts">
          <dt>Game</dt>
          <dd>{revision.game.identity}</dd>
          <dt>Commit</dt>
          <dd>
            <code>{revision.game.commit}</code>
          </dd>
          <dt>Game drift</dt>
          <dd>Unknown · no live game comparison</dd>
          <dt>Change</dt>
          <dd>{revision.change}</dd>
          <dt>Reason</dt>
          <dd>{revision.reason}</dd>
          {revision.bake && (
            <>
              <dt>Bake tool</dt>
              <dd>{revision.bake.tool}</dd>
              <dt>GLB SHA-256</dt>
              <dd>
                <code>{revision.bake.file.hash}</code>
              </dd>
            </>
          )}
        </dl>
        <section className="composition-inspector-section">
          <h2>Pinned parts</h2>
          <ul>
            {revision.parts.map((part) => {
              const name = project.assets.find(
                ({ id }) => id === part.assetId,
              )?.name;
              const spec = project.conceptRequests?.find(
                ({ id }) => id === part.specRequestId,
              );
              return (
                <li key={part.slotId}>
                  <strong>{name}</strong>
                  <span>
                    {part.slotId} · {part.assetId} / {part.revisionId}
                  </span>
                  {spec && (
                    <>
                      <span>
                        {currentChecklist(
                          spec.sourceChecklist,
                          project.checklistImports ?? [],
                        )
                          ? "Checklist digest"
                          : "Superseded checklist digest"}
                      </span>
                      <code>{spec.sourceChecklist.digest}</code>
                    </>
                  )}
                  {part.legacySpec && <span>Legacy spec · snapshot</span>}
                </li>
              );
            })}
          </ul>
        </section>
        {revision.bake && (
          <section className="composition-inspector-section">
            <h2>Clip sources</h2>
            <ul>
              {revision.bake.clips.map((clip) => (
                <li key={clip.name}>
                  <strong>
                    {clip.name} · {clip.duration.toFixed(2)} s
                  </strong>
                  <span>{clip.source}</span>
                  <code>{clip.sourceHash}</code>
                </li>
              ))}
            </ul>
          </section>
        )}
        {!!revision.bake?.measurements.length && (
          <section className="composition-inspector-section">
            <h2>
              {revision.placementEdit
                ? "Original bake measurements · stale"
                : "Bake measurements"}
            </h2>
            <ul>
              {revision.bake.measurements.map((measurement) => (
                <li key={measurement.id}>
                  <strong>
                    {measurement.id} · {measurement.value} {measurement.unit}
                  </strong>
                  <span>{measurement.basis} · agent supplied</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </>
  );
}

function CompositionPlayer({
  bake,
  historical,
  url,
  placement,
}: {
  bake: Bake;
  historical: boolean;
  url: string;
  placement?: React.ComponentProps<typeof Viewer>["placement"];
}) {
  const [clipName, setClip] = useState(bake.clips[0].name);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(true);
  const time = useRef(0);
  const camera = useRef<CameraState | null>(null);
  const duration = bake.clips.find(({ name }) => name === clipName)!.duration;
  useEffect(() => {
    if (!playing) return;
    let last = performance.now(),
      lastUpdate = 0,
      frame: number;
    function tick(now: number) {
      const next = time.current + Math.min((now - last) / 1000, 0.1) * speed;
      last = now;
      if (!loop && next >= duration) {
        time.current = duration;
        setPosition(duration);
        setPlaying(false);
        return;
      }
      time.current = next % duration;
      if (now - lastUpdate > 80) {
        setPosition(time.current);
        lastUpdate = now;
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [duration, loop, playing, speed]);

  function seek(value: number) {
    time.current = value;
    setPosition(value);
  }

  return (
    <>
      <section
        className="review-stage composition-stage"
        aria-label="Composition preview"
      >
        <div className="stage-label">
          <span>{historical ? "Historical revision" : "Latest revision"}</span>
          <span>Game bake</span>
        </div>
        <Suspense fallback={<div className="loading">Loading bake…</div>}>
          <Viewer
            url={url}
            loadingText="Loading bake…"
            clip={clipName}
            time={time}
            playing={playing}
            annotate={false}
            onPin={() => {}}
            camera={camera}
            neutral={false}
            placement={placement}
          />
        </Suspense>
      </section>
      <Transport
        playing={playing}
        disabled={false}
        time={position}
        duration={duration}
        speed={speed}
        loop={loop}
        clips={bake.clips}
        clip={clipName}
        onToggle={() => {
          if (!playing && time.current >= duration) seek(0);
          setPlaying(!playing);
        }}
        onSeek={(value) => {
          setPlaying(false);
          seek(value);
        }}
        onSpeed={setSpeed}
        onLoop={() => setLoop(!loop)}
        onClip={(value) => {
          setClip(value);
          seek(0);
        }}
      />
    </>
  );
}
