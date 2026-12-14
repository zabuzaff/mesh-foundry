import { ActionMenu } from "./ActionMenu";
import {
  isApproved,
  nextStage,
  notLive,
  type DevelopmentModeStatus,
} from "../shared/progression";
import {
  acceptedAssetHandoff,
  candidateReviewPrompt,
  correctionAction,
  gameBakePrompt,
  revisionAction,
  standardConceptPrompt,
  workPrompt,
} from "./prompts";
import { ReferencePanel } from "./References";
import { StudioSelect } from "./Select";
import { useEffect, useRef, useState, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import { Disclosure, Selection, Transport, ease } from "./MotionUI";
import {
  currentChecklist,
  matchingAssetSpec,
} from "../shared/checklist-identity";
import type { OwnerReviewAction, Project } from "../shared/schema";
import { Compositions } from "./Compositions";
import { ConceptRequests } from "./ConceptRequests";
import { SharedRevisions } from "./SharedRevisions";
import type { CameraCommand, CameraState, Pin } from "./Viewer";
import {
  ArrowLeft,
  Box,
  Check,
  ChevronUp,
  CircleAlert,
  Columns2,
  Copy,
  Download,
  Focus,
  MapPin,
  RotateCw,
  View,
} from "lucide-react";
import { Tabs } from "radix-ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  GlassClose,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Tooltip, TooltipProvider } from "@/components/ui/tooltip";
import { Toaster, toast } from "@/components/ui/sonner";
import { CopyButton } from "@/components/ui/button";
import {
  Library,
  stages,
  stageState,
  Status,
  Track,
  type Filter,
} from "./Library";
import { Rail, ServiceStatus, type Service, type StudioView } from "./Shell";
import type { Revision } from "../shared/progression";
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "./fonts.css";
import "./style.css";
const stageName = (stage: Revision["stage"]) =>
  stages.find(({ id }) => id === stage)!.title;
const phone = matchMedia("(max-width: 760px)");
const noPins: { pin: Pin; number: number }[] = [];
const Viewer = lazy(() =>
  import("./Viewer").then((m) => ({ default: m.Viewer })),
);
type Summary = { id: string; name: string; status: string; version?: number };
const repo = "/Users/zaffran/vibed/mesh-foundry";
async function get(path: string) {
  const res = await fetch(path);
  const result = await res.json();
  if (!res.ok)
    throw Error(result.error?.message ?? result.error ?? "Request failed");
  return result;
}
function App() {
  const [projects, setProjects] = useState<Summary[]>([]),
    [projectId, setProjectId] = useState(
      localStorage.getItem("mf-project") ?? "",
    ),
    [p, setP] = useState<Project | null>(null),
    [assetId, setAssetId] = useState(""),
    [revisionId, setRevisionId] = useState(""),
    [compare, setCompare] = useState(""),
    [view, setView] = useState<StudioView>("library"),
    [lastAsset, setLastAsset] = useState<{ project: string; asset: string }>(),
    [restoreAsset, setRestoreAsset] = useState(false),
    [railHidden, setRailHidden] = useState(
      () => phone.matches || localStorage.getItem("mf-rail-hidden") === "true",
    ),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState<Filter>("All"),
    [inspectorTab, setInspectorTab] = useState("review"),
    [inspectorFull, setInspectorFull] = useState(false),
    [acceptRevision, setAcceptRevision] = useState<string>(),
    [turntable, setTurntable] = useState(false),
    [cameraCommand, setCameraCommand] = useState<CameraCommand>(),
    [service, setService] = useState<Service>(),
    [serviceReady, setServiceReady] = useState(false),
    [poll, setPoll] = useState(0),
    [projectPickerOpen, setProjectPickerOpen] = useState(false),
    [projectCounts, setProjectCounts] = useState<Record<string, number>>({}),
    [compositionId, setCompositionId] = useState(""),
    [clip, setClip] = useState(""),
    [playing, setPlaying] = useState(false),
    [speed, setSpeed] = useState(1),
    [looping, setLooping] = useState(true),
    [timeLabel, setTimeLabel] = useState(0),
    [neutral, setNeutral] = useState(false),
    [annotate, setAnnotate] = useState(false),
    [pendingPin, setPendingPin] = useState<Pin | undefined>(),
    [focusPin, setFocusPin] = useState<Pin | undefined>(),
    [note, setNote] = useState(""),
    [error, setError] = useState(""),
    [connected, setConnected] = useState(true),
    [dataRoot, setDataRoot] = useState<string>(),
    [busy, setBusy] = useState(false);
  const time = useRef(0),
    camera = useRef<CameraState | null>(null),
    token = useRef(""),
    selectedProject = useRef(projectId),
    search = useRef<HTMLInputElement>(null),
    noteInput = useRef<HTMLTextAreaElement>(null),
    acceptButton = useRef<HTMLButtonElement>(null),
    focusSearch = useRef(false);
  selectedProject.current = projectId;
  useEffect(() => {
    const resize = () =>
      setRailHidden(
        phone.matches || localStorage.getItem("mf-rail-hidden") === "true",
      );
    phone.addEventListener("change", resize);
    return () => phone.removeEventListener("change", resize);
  }, []);
  useEffect(() => {
    let alive = true;
    async function refresh() {
      try {
        const list = await get("/api/projects");
        if (!alive) return;
        setProjects(list);
        if (
          selectedProject.current &&
          !list.some(
            (item: Summary) =>
              item.id === selectedProject.current && item.status === "ready",
          )
        ) {
          setProjectId(
            list.find((item: Summary) => item.status === "ready")?.id ?? "",
          );
          setConnected(true);
          return;
        }
        const pid =
          selectedProject.current ||
          list.find((s: Summary) => s.status === "ready")?.id;
        if (pid) {
          if (!selectedProject.current) {
            setProjectId(pid);
            return;
          }
          const data = await get("/api/projects/" + encodeURIComponent(pid));
          if (alive && pid === selectedProject.current)
            setP((old) =>
              old && old.id === data.id && old.version >= data.version
                ? old
                : data,
            );
        }
        setConnected(true);
      } catch {
        if (alive) setConnected(false);
      }
    }
    get("/api/session")
      .then((s) => {
        token.current = s.token;
        setDataRoot(s.dataRoot || "");
      })
      .catch(() => setDataRoot(""));
    refresh();
    const interval = setInterval(refresh, 1500);
    return () => {
      alive = false;
      clearInterval(interval);
    };
  }, []);
  useEffect(() => {
    localStorage.setItem("mf-project", projectId);
    setP(null);
    setAssetId("");
    setCompositionId("");
    setRevisionId("");
    setQuery("");
    setFilter("All");
    setCompare("");
    camera.current = null;
    if (
      !projectId ||
      !projects.some((item) => item.id === projectId && item.status === "ready")
    )
      return;
    get("/api/projects/" + encodeURIComponent(projectId))
      .then((data) => {
        if (selectedProject.current === projectId)
          setP((old) =>
            old && old.id === data.id && old.version >= data.version
              ? old
              : data,
          );
      })
      .catch(() => {});
  }, [projectId]);
  useEffect(() => {
    let active = true;
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const data: Service = await get("/api/service");
        if (active) {
          setService(data);
          setServiceReady(true);
          setPoll((value) => value + 1);
        }
      } catch {
        if (active) setServiceReady(false);
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = setInterval(refresh, 9000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  const projectVersions = JSON.stringify(
    projects
      .filter((entry) => entry.status === "ready")
      .map(({ id, version }) => [id, version]),
  );
  useEffect(() => {
    if (!projectPickerOpen) return;
    let active = true;
    void Promise.all(
      (JSON.parse(projectVersions) as [string, number][]).map(async ([id]) => {
        try {
          const project: Project = await get(
            "/api/projects/" + encodeURIComponent(id),
          );
          return [id, project.assets.length] as const;
        } catch {
          return undefined;
        }
      }),
    ).then((counts) => {
      if (active)
        setProjectCounts(
          Object.fromEntries(counts.filter((count) => count !== undefined)),
        );
    });
    return () => {
      active = false;
    };
  }, [projectPickerOpen, projectVersions]);
  const scopeAsset = view === "asset" ? assetId : "";
  const scopeKey = JSON.stringify([projectId, p?.version, scopeAsset]);
  const [modeRead, setModeRead] = useState<{
    key: string;
    status: DevelopmentModeStatus;
  }>();
  const developmentMode =
    modeRead?.key === scopeKey ? modeRead.status : notLive;
  useEffect(() => {
    if (p?.id !== projectId || !p.sceneLoomProjectId) return;
    let active = true;
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const status: DevelopmentModeStatus = await get(
          "/api/projects/" +
            encodeURIComponent(projectId) +
            "/development-mode" +
            (scopeAsset ? "?assetId=" + encodeURIComponent(scopeAsset) : ""),
        );
        if (active) setModeRead({ key: scopeKey, status });
      } catch {
        if (active) setModeRead({ key: scopeKey, status: notLive });
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = setInterval(refresh, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [p?.id, p?.version, projectId, scopeKey, scopeAsset]);
  const asset = p?.assets.find((a) => a.id === assetId),
    revisions = p?.revisions.filter((r) => r.assetId === assetId) ?? [],
    revision = revisionId
      ? revisions.find((r) => r.id === revisionId)
      : revisions.at(-1),
    stage = revision?.stage,
    modelFile = revision?.files.find((f) => f.kind === "model"),
    other =
      modelFile &&
      revisions.find((r) => r.id === compare && r.id !== revision?.id),
    selectedClip = revision?.clips.find((c) => c.name === clip),
    duration = selectedClip?.duration ?? 0;
  const [imageChoice, setImageChoice] = useState<{
    key: string;
    index: number;
  }>();
  const conceptImages = revision?.files.filter((f) => f.kind === "image") ?? [];
  const viewKey = JSON.stringify([p?.id, revision?.id]);
  const imageIndex =
    imageChoice?.key === viewKey && conceptImages[imageChoice.index]
      ? imageChoice.index
      : 0;
  const shownImage = conceptImages[imageIndex];
  const currentRequests =
    p?.conceptRequests?.filter((request) =>
      currentChecklist(request.sourceChecklist, p.checklistImports ?? []),
    ) ?? [];
  const assetRequests = currentRequests.filter(
    (request) => request.assetId === assetId,
  );
  const revisionRequest = assetRequests.find(
    ({ id }) => id === revision?.conceptRequestId,
  );
  const staleChecklistRevision =
    !!revision?.sourceChecklist && !revisionRequest;
  const canBuildRevision = revision?.sourceChecklist
    ? !!revisionRequest &&
      asset?.spec?.version === 2 &&
      matchingAssetSpec(asset.spec, revisionRequest.spec)
    : !assetRequests.length;
  const canAdvance = revision && nextStage(revision.stage);
  useEffect(() => {
    setCompare("");
    setPendingPin(undefined);
    setFocusPin(undefined);
    setNote("");
    camera.current = null;
    time.current = 0;
    setTimeLabel(0);
  }, [assetId]);
  useEffect(() => {
    if (revision && !revisionId) setRevisionId(revision.id);
  }, [revision, revisionId]);
  useEffect(() => {
    if (!restoreAsset || p?.id !== lastAsset?.project) return;
    setRestoreAsset(false);
    if (!p?.assets.some((entry) => entry.id === lastAsset?.asset)) {
      setLastAsset(undefined);
      return;
    }
    setAssetId(lastAsset!.asset);
    setRevisionId(
      p.revisions.filter((r) => r.assetId === lastAsset!.asset).at(-1)?.id ??
        "",
    );
    setInspectorTab("review");
    setInspectorFull(false);
    setView("asset");
  }, [p, lastAsset, restoreAsset]);
  const liveDraft = useRef({ revisionId: revision?.id, note, pendingPin });
  liveDraft.current = { revisionId: revision?.id, note, pendingPin };
  useEffect(() => {
    setPendingPin(undefined);
    setFocusPin(undefined);
    setNote("");
    setAnnotate(false);
    setPlaying(false);
    setTurntable(false);
    setCameraCommand(undefined);
    time.current = 0;
    setTimeLabel(0);
    if (!revision?.clips.some((c) => c.name === clip))
      setClip(revision?.clips[0]?.name ?? "");
    setCompare((id) =>
      id === revision?.id || revision?.stage === "sketch" ? "" : id,
    );
  }, [revision?.id]);
  useEffect(() => {
    let frame: number,
      last = performance.now(),
      lastLabel = 0;
    function loop(now: number) {
      if (playing) {
        const next = time.current + Math.min((now - last) / 1000, 0.1) * speed;
        if (!looping && next >= duration) {
          time.current = duration;
          setPlaying(false);
          setTimeLabel(duration);
        } else time.current = next % Math.max(duration, 0.01);
        if (now - lastLabel > 80) {
          setTimeLabel(time.current);
          lastLabel = now;
        }
      }
      last = now;
      frame = requestAnimationFrame(loop);
    }
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playing, duration, speed, looping]);
  function fileUrl(r: typeof revision, kind: string) {
    const f = r?.files.find((f) => f.kind === kind);
    return f ? `/api/projects/${p!.id}/revisions/${r!.id}/files/${f.id}` : "";
  }
  async function copy(action: string) {
    return copyText(
      workPrompt(repo, dataRoot ?? "", p, asset?.id, revision, action),
    );
  }
  async function copyText(
    prompt: string,
    confirmation = "Prompt copied. Paste into Codex and send. Direction is optional.",
  ) {
    try {
      await navigator.clipboard.writeText(prompt);
      const [title, ...description] = confirmation.split(". ");
      toast.success(title.replace(/\.$/, ""), {
        description: description.join(". "),
      });
      return true;
    } catch {
      setError("Clipboard unavailable. Allow clipboard access and retry.");
    }
  }
  async function review(action: OwnerReviewAction) {
    if (!p || busy) return;
    const submitted = liveDraft.current;
    setBusy(true);
    setError("");
    try {
      let res = await fetch(`/api/projects/${p.id}/review`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token.current}`,
        },
        body: JSON.stringify({
          requestId: crypto.randomUUID(),
          expectedVersion: p.version,
          action,
        }),
      });
      if (res.status === 401) {
        token.current = (await get("/api/session")).token;
        throw Error("Studio reconnected. Your draft is preserved; save again.");
      }
      const data = await res.json();
      if (!res.ok)
        throw Error(data.error?.message ?? "Review could not be saved");
      const updated = await get("/api/projects/" + p.id);
      if (selectedProject.current === p.id) {
        setP((old) =>
          old && old.id === updated.id && old.version >= updated.version
            ? old
            : updated,
        );
        const current = liveDraft.current;
        if (action.type === "accept") {
          setAcceptRevision(undefined);
          toast.success("Revision accepted", {
            description: action.revisionId,
          });
        }
        if (
          action.type === "feedback" &&
          current.revisionId === submitted.revisionId &&
          current.note === submitted.note &&
          current.pendingPin === submitted.pendingPin
        ) {
          setNote("");
          setPendingPin(undefined);
          if (submitted.pendingPin) setInspectorFull(true);
          toast.success("Feedback saved", {
            description: "It travels with the correction prompt.",
          });
        }
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function pinSelected(value: Pin) {
    setPlaying(false);
    setPendingPin(value);
    setFocusPin(value);
    setAnnotate(false);
    setInspectorTab("review");
    setInspectorFull(true);
  }
  const feedback =
    p?.feedback.filter((f) => f.revisionId === revision?.id) ?? [];
  const actions: {
    label: string;
    run: () => void | Promise<boolean | undefined>;
    disabled?: boolean;
  }[] = [];
  if (p && revision) {
    const approved = isApproved(p, revision);
    const revise = {
      label:
        revision.stage === "sketch"
          ? "Copy concept revision prompt"
          : "Copy revision prompt",
      run: () => copy(revisionAction(p, revision)),
    };
    if (
      canAdvance &&
      (approved || developmentMode.effectiveMode === "development") &&
      canBuildRevision
    )
      actions.push({
        label:
          revision.stage === "sketch"
            ? "Copy 3D prototype prompt"
            : "Copy developed model prompt",
        run: () =>
          copy(
            revisionAction(
              p,
              revision,
              true,
              undefined,
              developmentMode.effectiveMode,
            ),
          ),
      });
    if (revision.stage === "sketch") {
      if (canBuildRevision) actions.push(revise);
    } else {
      const kind =
        revision.stage === "study" ? "3D prototype" : "developed model";
      if (canBuildRevision && feedback.some((f) => !f.resolved))
        actions.push({
          label: `Copy ${kind} correction prompt`,
          run: () => copy(correctionAction(p, revision)),
        });
      if (modelFile)
        actions.push({
          label: `Copy ${kind} review prompt`,
          run: () =>
            copyText(candidateReviewPrompt(repo, dataRoot!, p, revision)),
        });
      if (canBuildRevision) actions.push(revise);
    }
  }
  const handoff = p && dataRoot && acceptedAssetHandoff(repo, dataRoot, p);
  const compositionProject = p?.id === projectId ? p : undefined;
  const compositions = compositionProject?.compositions ?? [];
  const composition =
    compositions.find(({ id }) => id === compositionId) ?? compositions[0];
  const ready = p?.id === projectId ? p : null;
  const openNotes = feedback.filter((f) => !f.resolved).length;
  const pins = feedback.flatMap((f, index) =>
    f.pin ? [{ pin: f.pin, number: index + 1 }] : [],
  );
  if (pendingPin) pins.push({ pin: pendingPin, number: feedback.length + 1 });
  const approved = !!(p && revision && isApproved(p, revision));
  const comparisons = revisions.filter(
    (r) => r.id !== revision?.id && r.stage !== "sketch",
  );
  const serviceMode =
    developmentMode.effectiveMode === "development" ? "Development" : "Strict";
  const navigate = (next: StudioView) => {
    if (
      next === "asset" &&
      lastAsset &&
      (lastAsset.project !== projectId || !assetId)
    ) {
      setRestoreAsset(true);
      if (lastAsset.project !== projectId) setProjectId(lastAsset.project);
      if (phone.matches) setRailHidden(true);
      return;
    }
    if (next !== "asset") {
      setPlaying(false);
      setAnnotate(false);
      setTurntable(false);
    }
    setView(next);
    if (phone.matches) setRailHidden(true);
  };
  function openAsset(id: string) {
    const latest = p?.revisions.filter((r) => r.assetId === id).at(-1);
    if (id !== assetId) {
      setRevisionId(latest?.id ?? "");
      setInspectorTab("review");
      setInspectorFull(false);
      setAssetId(id);
    }
    if (p) setLastAsset({ project: p.id, asset: id });
    setView("asset");
    if (phone.matches) setRailHidden(true);
  }
  function openRevision(id: string) {
    if (id === revision?.id) return;
    setRevisionId(id);
    camera.current = null;
  }
  function togglePlay() {
    if (!selectedClip || annotate) return;
    if (!playing && time.current >= duration) {
      time.current = 0;
      setTimeLabel(0);
    }
    setPlaying(!playing);
  }
  function togglePin(next: boolean) {
    setAnnotate(next);
    if (next) {
      setPlaying(false);
      setTurntable(false);
      setInspectorFull(false);
    }
  }
  useEffect(() => {
    if (!pendingPin || inspectorTab !== "review") return;
    const frame = requestAnimationFrame(() => noteInput.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [pendingPin, inspectorTab]);
  useEffect(() => {
    if (view === "library" && focusSearch.current) {
      search.current?.focus();
      focusSearch.current = false;
    }
  }, [view]);
  useEffect(() => {
    function shortcuts(event: KeyboardEvent) {
      const target = event.target instanceof Element ? event.target : null;
      if (
        event.defaultPrevented ||
        target?.closest("input, textarea, select, [contenteditable=true]") ||
        document.querySelector(
          '[role="dialog"][data-state="open"], [role="menu"][data-state="open"], [role="listbox"][data-state="open"]',
        )
      )
        return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (view === "library") search.current?.focus();
        else {
          focusSearch.current = true;
          navigate("library");
        }
        return;
      }
      if (
        view !== "asset" ||
        !modelFile ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.repeat
      )
        return;
      if (event.key === "Escape" && annotate) togglePin(false);
      if (event.key.toLowerCase() === "p") togglePin(!annotate);
      if (
        event.code === "Space" &&
        !target?.closest(
          'button, a[href], [role="button"], [role="tab"], [role="slider"], [role="option"], [role="menuitem"]',
        )
      ) {
        event.preventDefault();
        togglePlay();
      }
    }
    window.addEventListener("keydown", shortcuts, true);
    return () => window.removeEventListener("keydown", shortcuts, true);
  });
  const copyConcept =
    dataRoot && (!projectId || ready)
      ? () => copyText(standardConceptPrompt(repo, dataRoot, ready))
      : undefined;
  const projectActions = [
    ...(!currentRequests.length
      ? [
          {
            label: "Copy concept prompt",
            disabled: !copyConcept,
            run: () => void copyConcept?.(),
          },
        ]
      : []),
    ...(handoff && ready
      ? [
          {
            label: "Copy accepted asset handoff",
            run: () =>
              void copyText(
                handoff,
                "Handoff copied. Paste into your Scene Loom Codex chat.",
              ),
          },
        ]
      : []),
  ];
  const actionDisabled = busy || !dataRoot;
  const canPin = !!modelFile;
  const setPreset = (preset: CameraCommand["preset"]) => {
    setTurntable(false);
    setCameraCommand({ preset });
  };
  const projectPicker = (
    <StudioSelect
      label="Project"
      variant="project"
      value={projectId}
      placeholder="Choose project"
      onOpenChange={setProjectPickerOpen}
      onChange={setProjectId}
      options={projects
        .filter((item) => item.status === "ready")
        .map((item) => ({
          value: item.id,
          label: item.name,
          description:
            item.id === ready?.id
              ? ready.assets.length + " assets"
              : projectCounts[item.id] === undefined
                ? undefined
                : projectCounts[item.id] + " assets",
        }))}
    />
  );
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.32, ease }}>
      <TooltipProvider delayDuration={300}>
        <div className="studio" data-rail-hidden={railHidden} data-view={view}>
          <div className="photo" aria-hidden="true" />
          <Rail
            view={view}
            hidden={railHidden}
            hasAsset={!!lastAsset}
            navigate={navigate}
            onToggle={() => {
              const hidden = !railHidden;
              setRailHidden(hidden);
              if (!phone.matches)
                localStorage.setItem("mf-rail-hidden", String(hidden));
            }}
          />
          <div className="studio-canvas">
            <header className="status-row">
              {view === "asset" && asset && p ? (
                <>
                  <button
                    className="back-button"
                    aria-label={p.name + " · Back to the library"}
                    onClick={() => navigate("library")}
                  >
                    <ArrowLeft size={16} />
                    <span>{p.name}</span>
                  </button>
                  <span className="status-separator" />
                  <StudioSelect
                    label="Asset"
                    variant="picker"
                    value={asset.id}
                    onChange={openAsset}
                    options={p.assets
                      .filter((a) => a.categoryId === asset.categoryId)
                      .map((a) => {
                        const latest = p.revisions
                          .filter((r) => r.assetId === a.id)
                          .at(-1);
                        return {
                          value: a.id,
                          label: a.name,
                          description: (
                            <Status
                              state={
                                latest
                                  ? isApproved(p, latest)
                                    ? "Accepted"
                                    : "Needs review"
                                  : "Not started"
                              }
                            />
                          ),
                        };
                      })}
                  />
                  <div className="status-spacer" />
                  <div className="stage-switch" role="group" aria-label="Stage">
                    {stages.map(({ id, name }) => {
                      const newest = revisions
                        .filter((r) => r.stage === id)
                        .at(-1);
                      return (
                        <button
                          key={id}
                          disabled={!newest}
                          aria-pressed={id === stage}
                          onClick={() =>
                            newest && id !== stage && openRevision(newest.id)
                          }
                        >
                          {id === stage && <Selection id="asset-stage" />}
                          <Status state={stageState(p, assetId, id)} />
                          <span>{name}</span>
                        </button>
                      );
                    })}
                  </div>
                  <Popover>
                    <Tooltip label="Compare revisions" side="top">
                      <PopoverTrigger
                        className="compare-button"
                        aria-label="Compare"
                        aria-pressed={!!other}
                        disabled={!modelFile || !comparisons.length}
                      >
                        <Columns2 size={16} />
                        <span>Compare</span>
                      </PopoverTrigger>
                    </Tooltip>
                    <PopoverContent
                      className="compare-pop"
                      aria-label="Compare revision"
                      align="end"
                    >
                      <h2>Compare revision</h2>
                      {other && (
                        <PopoverClose
                          className="popover-choice"
                          onClick={() => setCompare("")}
                        >
                          Stop comparing
                        </PopoverClose>
                      )}
                      {comparisons.map((r) => (
                        <PopoverClose
                          className="popover-choice"
                          key={r.id}
                          onClick={() => setCompare(r.id)}
                        >
                          <code>{r.id}</code>
                          <small>{r.summary}</small>
                          {compare === r.id && <Check size={14} />}
                        </PopoverClose>
                      ))}
                    </PopoverContent>
                  </Popover>
                </>
              ) : (
                <>
                  {projectPicker}
                  <span className="status-separator" />
                  {view === "compositions" ? (
                    compositions.length ? (
                      <StudioSelect
                        label="Composition"
                        variant="picker"
                        value={composition?.id ?? ""}
                        onChange={setCompositionId}
                        options={compositions.map(({ id, name }) => ({
                          value: id,
                          label: name,
                        }))}
                      />
                    ) : (
                      <span>Compositions</span>
                    )
                  ) : (
                    <span className="asset-total">
                      <code>{ready?.assets.length ?? 0}</code> assets
                    </span>
                  )}
                  <div className="status-spacer" />
                </>
              )}
              <ServiceStatus
                service={service}
                live={
                  serviceReady &&
                  connected &&
                  (!ready?.sceneLoomProjectId || developmentMode.live)
                }
                mode={serviceMode}
                poll={poll}
              />
            </header>
            {(error ||
              !connected ||
              projects.some((x) => x.status === "unreadable")) && (
              <div className="studio-alerts">
                {error && (
                  <div className="error glass" role="alert">
                    <CircleAlert size={16} aria-hidden="true" /> {error}
                    <button onClick={() => setError("")}>Dismiss</button>
                  </div>
                )}
                {!connected && (
                  <div className="error glass" role="status">
                    <CircleAlert size={16} aria-hidden="true" /> Connection lost
                    · retrying
                  </div>
                )}
                {projects.some((x) => x.status === "unreadable") && (
                  <div className="recovery glass">
                    <CircleAlert size={16} aria-hidden="true" /> Some projects
                    need recovery. Use the CLI backup commands.
                  </div>
                )}
              </div>
            )}
            {view === "library" && (
              <Library
                p={ready}
                query={query}
                setQuery={setQuery}
                search={search}
                filter={filter}
                setFilter={setFilter}
                open={openAsset}
                copyConcept={!currentRequests.length ? copyConcept : undefined}
                projectActions={
                  projectActions.length ? (
                    <ActionMenu
                      compact
                      label="Project actions"
                      actions={projectActions}
                    />
                  ) : null
                }
              />
            )}
            {view === "compositions" && (
              <div className="compositions-view">
                <Compositions
                  key={JSON.stringify([
                    compositionProject?.id,
                    composition?.id,
                  ])}
                  project={compositionProject}
                  composition={composition}
                  busy={busy}
                  onPlace={review}
                  onBrowse={() => {
                    setFilter("Accepted");
                    setQuery("");
                    navigate("library");
                  }}
                  onCopyBake={
                    compositionProject && dataRoot
                      ? (head) =>
                          copyText(
                            gameBakePrompt(
                              repo,
                              dataRoot,
                              compositionProject,
                              composition,
                              head,
                            ),
                          )
                      : undefined
                  }
                />
              </div>
            )}
            {view === "asset" && asset && p && (
              <main className="workbench" aria-label="Asset workbench">
                <div className="workbench-stage" data-pinning={annotate}>
                  {revision ? (
                    revision.stage === "sketch" ? (
                      <div className="concept-stage">
                        {shownImage ? (
                          <figure>
                            <img
                              src={`/api/projects/${p.id}/revisions/${revision.id}/files/${shownImage.id}`}
                              alt={
                                conceptImages.length > 1
                                  ? shownImage.name
                                  : revision.summary
                              }
                            />
                            <figcaption>
                              <Status
                                chip
                                state={approved ? "Accepted" : "Candidate"}
                              />
                            </figcaption>
                            {conceptImages.length > 1 && (
                              <div className="concept-image-picker">
                                <StudioSelect
                                  label="Concept image"
                                  value={String(imageIndex)}
                                  options={conceptImages.map((f, index) => ({
                                    value: String(index),
                                    label: f.name,
                                  }))}
                                  onChange={(index) =>
                                    setImageChoice({
                                      key: viewKey,
                                      index: Number(index),
                                    })
                                  }
                                />
                              </div>
                            )}
                          </figure>
                        ) : (
                          <p className="stage-empty">
                            This revision has no concept image.
                          </p>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="workbench-views" data-compare={!!other}>
                          {[other, revision]
                            .filter((r): r is Revision => !!r)
                            .map((r) => {
                              const primary = r.id === revision.id;
                              return (
                                <section
                                  className="workbench-viewport"
                                  key={r.id}
                                  aria-label={
                                    primary
                                      ? "Current model"
                                      : "Comparison model"
                                  }
                                >
                                  <div className="viewport-label glass">
                                    <code title={r.id}>{r.id}</code>
                                    {!primary &&
                                      clip &&
                                      !r.clips.some((c) => c.name === clip) && (
                                        <small>Selected clip unavailable</small>
                                      )}
                                    {r.fixture && (
                                      <small>Technical fixture</small>
                                    )}
                                  </div>
                                  <Suspense
                                    fallback={
                                      <div className="loading">
                                        Loading model…
                                      </div>
                                    }
                                  >
                                    <Viewer
                                      url={fileUrl(r, "model")}
                                      clip={clip}
                                      time={time}
                                      playing={playing}
                                      annotate={primary && annotate}
                                      onPin={pinSelected}
                                      focusPin={primary ? focusPin : undefined}
                                      camera={camera}
                                      neutral={neutral}
                                      loadingText={
                                        primary
                                          ? "Loading model…"
                                          : "Loading comparison…"
                                      }
                                      stage={{
                                        primary,
                                        command: cameraCommand,
                                        turntable,
                                        stopTurntable: () => {
                                          setTurntable(false);
                                          setCameraCommand(undefined);
                                        },
                                        pins: primary ? pins : noPins,
                                      }}
                                    />
                                  </Suspense>
                                </section>
                              );
                            })}
                        </div>
                        <div
                          className="view-tool-column glass"
                          role="group"
                          aria-label="View tools"
                        >
                          {(
                            [
                              [
                                "Reset view",
                                Focus,
                                () => setPreset("reset"),
                                undefined,
                              ],
                              [
                                "Front",
                                Box,
                                () => setPreset("front"),
                                undefined,
                              ],
                              [
                                "Side",
                                View,
                                () => setPreset("side"),
                                undefined,
                              ],
                              [
                                "Turntable",
                                RotateCw,
                                () => setTurntable(!turntable),
                                turntable,
                              ],
                              [
                                "Neutral material",
                                Box,
                                () => setNeutral(!neutral),
                                neutral,
                              ],
                              [
                                "Pin feedback",
                                MapPin,
                                () => togglePin(!annotate),
                                annotate,
                              ],
                            ] as const
                          ).map(([label, Icon, click, pressed], i) => (
                            <div
                              key={label}
                              className={i === 4 ? "tool-divider" : undefined}
                            >
                              <Tooltip
                                label={
                                  label === "Pin feedback"
                                    ? "Pin feedback (P)"
                                    : label
                                }
                              >
                                <button
                                  aria-label={label}
                                  disabled={!canPin}
                                  aria-pressed={pressed}
                                  onClick={click}
                                >
                                  <Icon size={17} aria-hidden="true" />
                                </button>
                              </Tooltip>
                            </div>
                          ))}
                        </div>
                        {annotate && (
                          <div className="pin-hint glass" role="status">
                            <MapPin size={15} />
                            Click the model where the feedback belongs · Esc to
                            cancel
                          </div>
                        )}
                        <div className="playback-dock glass">
                          <Transport
                            allowStatic
                            playing={playing}
                            disabled={!selectedClip || annotate}
                            time={timeLabel}
                            duration={duration}
                            speed={speed}
                            loop={looping}
                            clips={revision.clips}
                            clip={clip}
                            onToggle={togglePlay}
                            onSeek={(value) => {
                              setPlaying(false);
                              time.current = value;
                              setTimeLabel(value);
                            }}
                            onSpeed={setSpeed}
                            onLoop={() => setLooping(!looping)}
                            onClip={(value) => {
                              setClip(value);
                              if (!value) setPlaying(false);
                              time.current = 0;
                              setTimeLabel(0);
                            }}
                          />
                          <div className="dock-hint">
                            <span>Drag to orbit · scroll to zoom</span>
                            <span>
                              <code>{revision.clips.length}</code>{" "}
                              {revision.clips.length === 1 ? "clip" : "clips"}
                            </span>
                          </div>
                        </div>
                      </>
                    )
                  ) : (
                    <div className="stage-empty">
                      <p>
                        {revisionId
                          ? "The selected revision is no longer available. Choose another revision from the trail."
                          : "No revisions yet."}
                      </p>
                      {!assetRequests.length && dataRoot && (
                        <button
                          onClick={() =>
                            copyText(
                              standardConceptPrompt(repo, dataRoot, p, assetId),
                            )
                          }
                        >
                          Copy concept prompt
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <aside
                  className="workbench-inspector floating-glass"
                  aria-label="Revision inspector"
                  data-full={inspectorFull}
                >
                  <button
                    className="inspector-handle"
                    aria-expanded={inspectorFull}
                    aria-label={
                      inspectorFull ? "Collapse inspector" : "Expand inspector"
                    }
                    onClick={() => setInspectorFull(!inspectorFull)}
                  >
                    <ChevronUp size={16} />
                  </button>
                  <div className="stage-progress glass">
                    <header>
                      <h2>Stage progress</h2>
                      {revision && (
                        <Status
                          chip
                          state={approved ? "Accepted" : "Candidate"}
                        />
                      )}
                    </header>
                    <Track p={p} assetId={asset.id} current={stage} />
                  </div>
                  <Tabs.Root
                    className="inspector-tabs"
                    value={inspectorTab}
                    onValueChange={setInspectorTab}
                  >
                    <Tabs.List
                      aria-label="Inspector"
                      className="inspector-tablist"
                    >
                      {[
                        ["review", "Review"],
                        ["revisions", "Revisions"],
                        ["files", "Files"],
                      ].map(([id, title]) => (
                        <Tabs.Trigger value={id} key={id}>
                          {inspectorTab === id && (
                            <Selection id="inspector-tab" />
                          )}
                          <span>{title}</span>
                          {id === "review" && openNotes > 0 && (
                            <code>{openNotes}</code>
                          )}
                        </Tabs.Trigger>
                      ))}
                    </Tabs.List>
                    <Tabs.Content value="review" className="inspector-pane">
                      {revision ? (
                        <>
                          <form
                            className="feedback-form glass"
                            onSubmit={(event) => {
                              event.preventDefault();
                              if (note.trim() && !busy)
                                void review({
                                  type: "feedback",
                                  revisionId: revision.id,
                                  text: note,
                                  pin: pendingPin,
                                });
                            }}
                          >
                            {pendingPin && (
                              <p className="pin-summary">
                                <MapPin size={15} /> Pinned to{" "}
                                {pendingPin.objectId} ·{" "}
                                <code>{pendingPin.time.toFixed(2)}s</code>
                              </p>
                            )}
                            <textarea
                              ref={noteInput}
                              aria-label="Feedback"
                              placeholder={
                                pendingPin
                                  ? "What would you change?"
                                  : "What would you change about this revision?"
                              }
                              value={note}
                              onChange={(e) => setNote(e.target.value)}
                            />
                            <div className="feedback-form-actions">
                              {pendingPin ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPendingPin(undefined);
                                    setFocusPin(undefined);
                                  }}
                                >
                                  Clear pin
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canPin}
                                  onClick={() => togglePin(true)}
                                >
                                  <MapPin size={13} />
                                  Pin on the model
                                </button>
                              )}
                              <button
                                type="submit"
                                className="primary"
                                disabled={!note.trim() || busy}
                              >
                                Save feedback
                              </button>
                            </div>
                          </form>
                          <h3>Feedback on this revision</h3>
                          {!feedback.length && (
                            <p className="muted">
                              No feedback on this revision.
                            </p>
                          )}
                          <div
                            className="feedback-list"
                            aria-label="Review findings and owner feedback"
                          >
                            {feedback
                              .map((entry, index) => ({
                                entry,
                                number: index + 1,
                              }))
                              .sort(
                                (a, b) =>
                                  Number(a.entry.resolved) -
                                  Number(b.entry.resolved),
                              )
                              .map(({ entry: f, number }) => (
                                <article className="glass" key={f.id}>
                                  <header>
                                    <span className="note-number">
                                      {number}
                                    </span>
                                    <span>
                                      {f.origin === "agent-review"
                                        ? "Review finding"
                                        : "Owner feedback"}
                                      {f.pin
                                        ? ` · ${f.pin.objectId} · ${f.pin.time.toFixed(2)}s`
                                        : " · Whole revision"}
                                    </span>
                                    <Status
                                      chip
                                      state={f.resolved ? "Resolved" : "Open"}
                                    />
                                  </header>
                                  <p>{f.text}</p>
                                  <div className="note-actions">
                                    {f.pin && (
                                      <button
                                        onClick={() => {
                                          const pin = f.pin!;
                                          setFocusPin(pin);
                                          camera.current = {
                                            position: pin.camera,
                                            target: pin.target,
                                            source: "feedback",
                                          };
                                          setClip(pin.clip);
                                          time.current = pin.time;
                                          setTimeLabel(pin.time);
                                          setPlaying(false);
                                          setTurntable(false);
                                        }}
                                      >
                                        View pinned moment
                                      </button>
                                    )}
                                  </div>
                                </article>
                              ))}
                          </div>
                        </>
                      ) : (
                        <p className="muted">
                          Review notes appear after a revision is published.
                        </p>
                      )}
                      <Disclosure
                        className="decisions"
                        title="Design decisions"
                        initialOpen={false}
                      >
                        {p.decisions
                          .filter(
                            (d) =>
                              (!d.scope || d.scope === assetId) &&
                              !p.decisions.some((n) => n.supersedes === d.id),
                          )
                          .map((d) => (
                            <p key={d.id}>{d.text}</p>
                          ))}
                        <p className="muted">
                          When you settle a lasting project or asset choice, ask
                          Codex to save it as a design decision. Record asset
                          defects in review findings.
                        </p>
                      </Disclosure>
                    </Tabs.Content>
                    <Tabs.Content value="revisions" className="inspector-pane">
                      <h3>Revision trail</h3>
                      <ol className="revision-timeline">
                        {[...revisions].reverse().map((r) => (
                          <li key={r.id}>
                            <button
                              aria-current={
                                r.id === revision?.id ? "true" : undefined
                              }
                              onClick={() => openRevision(r.id)}
                            >
                              <Status
                                state={
                                  isApproved(p, r) ? "Accepted" : "Candidate"
                                }
                              />
                              <code>{r.id}</code>
                              <small>{stageName(r.stage)}</small>
                              {r.id === revision?.id && <p>{r.summary}</p>}
                            </button>
                          </li>
                        ))}
                      </ol>
                      {staleChecklistRevision && (
                        <p className="muted">
                          This revision belongs to an earlier checklist.
                        </p>
                      )}
                      {dataRoot && (
                        <ConceptRequests
                          project={p}
                          assetId={assetId}
                          revisionId={revision?.id}
                          busy={busy}
                          copy={(request) =>
                            copyText(
                              standardConceptPrompt(
                                repo,
                                dataRoot,
                                p,
                                assetId,
                                request,
                              ),
                            )
                          }
                          advance={(request) => {
                            if (revision)
                              void copy(
                                revisionAction(p, revision, true, request),
                              );
                          }}
                          review={review}
                        />
                      )}
                      <SharedRevisions
                        key={p.id + ":" + assetId}
                        project={p}
                        assetId={assetId}
                        revisionId={revision?.id}
                        busy={busy}
                        review={review}
                      />
                    </Tabs.Content>
                    <Tabs.Content
                      value="files"
                      className="inspector-pane"
                      forceMount
                    >
                      {revision && (
                        <>
                          <h3>Source files</h3>
                          <ul className="source-files">
                            {revision.files.map((f) => (
                              <li key={f.id}>
                                <a
                                  href={`/api/projects/${p.id}/revisions/${revision.id}/files/${f.id}`}
                                  download={f.name}
                                >
                                  <Download size={14} />
                                  <span>{f.name}</span>
                                  <code>
                                    {Math.round(f.size / 1024).toLocaleString()}{" "}
                                    KB
                                  </code>
                                </a>
                              </li>
                            ))}
                          </ul>
                          {revision.stage !== "sketch" && (
                            <ReferencePanel
                              key={viewKey}
                              p={p}
                              revisionId={revision.id}
                              onRefresh={() => {
                                const pid = p.id;
                                get("/api/projects/" + pid)
                                  .then((data) => {
                                    if (selectedProject.current === pid)
                                      setP((old) =>
                                        old && old.version >= data.version
                                          ? old
                                          : data,
                                      );
                                  })
                                  .catch(() => {});
                              }}
                            />
                          )}
                        </>
                      )}
                    </Tabs.Content>
                  </Tabs.Root>
                  {revision && (
                    <footer className="inspector-footer">
                      <div className="revision-state-line">
                        <Status
                          chip
                          state={approved ? "Accepted" : "Candidate"}
                        />
                        <span>
                          {approved
                            ? "Approved for " + stageName(revision.stage)
                            : openNotes
                              ? openNotes +
                                " open feedback · accepting is your call"
                              : "Ready for your review"}
                        </span>
                      </div>
                      <div className="inspector-actions">
                        {actions[0] && (
                          <CopyButton
                            key={viewKey + actions[0].label}
                            disabled={actionDisabled || actions[0].disabled}
                            copy={async () => !!(await actions[0].run())}
                          >
                            <Copy size={15} />
                            <span>{actions[0].label}</span>
                          </CopyButton>
                        )}
                        {actions.length > 1 && (
                          <ActionMenu
                            compact
                            label="More actions"
                            actions={actions.slice(1).map((action) => ({
                              ...action,
                              disabled: actionDisabled || action.disabled,
                            }))}
                          />
                        )}
                        {!approved && (
                          <Dialog
                            open={acceptRevision === viewKey}
                            onOpenChange={(open) =>
                              setAcceptRevision(open ? viewKey : undefined)
                            }
                          >
                            <DialogTrigger
                              className="primary"
                              ref={acceptButton}
                              disabled={busy}
                            >
                              Accept
                            </DialogTrigger>
                            <DialogContent
                              onCloseAutoFocus={(event) => {
                                if (!acceptButton.current) {
                                  event.preventDefault();
                                  document
                                    .querySelector<HTMLButtonElement>(
                                      '.inspector-tablist [aria-selected="true"]',
                                    )
                                    ?.focus();
                                }
                              }}
                            >
                              <DialogTitle>Accept this revision?</DialogTitle>
                              <GlassClose />
                              <div className="accept-identity glass">
                                <strong>{asset.name}</strong>
                                <code>{revision.id}</code>
                                <span>{stageName(revision.stage)}</span>
                              </div>
                              <DialogDescription>
                                This approves exactly this revision for its
                                stage. New edits arrive as a new candidate and
                                never inherit it. Acceptance does not mean the
                                model is ready for production.
                              </DialogDescription>
                              {error && (
                                <p className="dialog-error" role="alert">
                                  {error}
                                </p>
                              )}
                              <div className="dialog-actions">
                                <button
                                  onClick={() => setAcceptRevision(undefined)}
                                >
                                  Not yet
                                </button>
                                <button
                                  className="primary"
                                  disabled={busy}
                                  onClick={() =>
                                    review({
                                      type: "accept",
                                      revisionId: revision.id,
                                    })
                                  }
                                >
                                  Accept revision
                                </button>
                              </div>
                            </DialogContent>
                          </Dialog>
                        )}
                      </div>
                    </footer>
                  )}
                </aside>
              </main>
            )}
          </div>
        </div>
        <Toaster />
      </TooltipProvider>
    </MotionConfig>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
