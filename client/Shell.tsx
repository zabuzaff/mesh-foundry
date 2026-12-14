import {
  CircleHelp,
  CircleX,
  Database,
  Layers3,
  LibraryBig,
  PanelsTopLeft,
} from "lucide-react";
import type { ReactNode } from "react";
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
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Tooltip } from "@/components/ui/tooltip";

export type StudioView = "library" | "asset" | "compositions";
export type Service = {
  address: string;
  port: number;
  pid: number;
  revision: string;
  dataRoot: string;
  startedAt: string;
};

export function Rail({
  hidden,
  onToggle,
  view,
  hasAsset,
  navigate,
}: {
  hidden: boolean;
  onToggle: () => void;
  view: StudioView;
  hasAsset: boolean;
  navigate: (view: StudioView) => void;
}) {
  const items = [
    { id: "library", label: "Asset library", icon: LibraryBig },
    { id: "asset", label: "Open asset", icon: PanelsTopLeft },
    { id: "compositions", label: "Compositions", icon: Layers3 },
  ] as const;
  return (
    <>
      <Tooltip label={hidden ? "Show navigation" : "Hide navigation"}>
        <button
          className="mark"
          aria-controls="studio-rail"
          aria-expanded={!hidden}
          aria-label={hidden ? "Show navigation" : "Hide navigation"}
          onClick={onToggle}
        >
          <img src="/mark.svg" alt="" />
        </button>
      </Tooltip>
      <nav
        className="rail"
        id="studio-rail"
        inert={hidden}
        aria-label="Studio navigation"
      >
        {items.map(({ id, label, icon: Icon }) => (
          <Tooltip key={id} label={label}>
            <button
              aria-label={label}
              disabled={id === "asset" && !hasAsset}
              aria-current={view === id ? "page" : undefined}
              onClick={() => navigate(id)}
            >
              <Icon aria-hidden="true" />
            </button>
          </Tooltip>
        ))}
        <Dialog>
          <Tooltip label="How Foundry works">
            <DialogTrigger className="rail-help" aria-label="How Foundry works">
              <CircleHelp aria-hidden="true" />
            </DialogTrigger>
          </Tooltip>
          <DialogContent>
            <DialogTitle>How Foundry works</DialogTitle>
            <GlassClose />
            <DialogDescription asChild>
              <ol className="help-steps">
                <li>
                  <b>Ask in Codex.</b> Copy a prompt from an asset; Codex builds
                  the next revision in Blender.
                </li>
                <li>
                  <b>Inspect it here.</b> Orbit the model, play its clips, and
                  compare it with an earlier revision.
                </li>
                <li>
                  <b>Pin feedback.</b> Press P and click the model where the
                  change belongs. Copy the correction prompt to send it back.
                </li>
                <li>
                  <b>Accept the stage.</b> 2D concept, then 3D prototype, then
                  developed model. Each step needs your explicit yes.
                </li>
              </ol>
            </DialogDescription>
          </DialogContent>
        </Dialog>
      </nav>
    </>
  );
}
export function ServiceStatus({
  service,
  live,
  mode,
  poll,
}: {
  service?: Service;
  live: boolean;
  mode: "Strict" | "Development";
  poll: number;
}) {
  const label = live ? "Live · " + mode : "Not live · strict mode";
  const fields: [string, ReactNode][] = [
    ["State", live ? "Live" : "Not live"],
    ["Mode", (live ? mode : "Strict") + " mode"],
    [
      "Address",
      service && (
        <code>
          {service.address}:{service.port}
        </code>
      ),
    ],
    ["PID", service && <code>{service.pid}</code>],
    ["Code revision", service && <code>{service.revision}</code>],
    ["Data directory", service && <code>{service.dataRoot}</code>],
    [
      "Start time",
      service && (
        <time dateTime={service.startedAt}>
          {new Date(service.startedAt).toLocaleString()}
        </time>
      ),
    ],
  ];
  return (
    <Popover>
      <PopoverTrigger
        className="live-button"
        aria-label={"Service status · " + label}
      >
        {live ? (
          <span key={poll} className="live-dot" data-live aria-hidden="true" />
        ) : (
          <CircleX size={13} className="offline-icon" aria-hidden="true" />
        )}
        <span className="live-label">{label}</span>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="service-pop"
        aria-label="Service status"
      >
        <h2>
          <Database size={16} /> Mesh Foundry service
        </h2>
        <dl>
          {fields.map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value ?? "Unavailable"}</dd>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  );
}
