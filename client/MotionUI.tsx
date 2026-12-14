import { StudioSelect } from "./Select";
import { useId, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { Pause, Play, Repeat2 } from "lucide-react";
export const ease = [0.2, 0.8, 0.2, 1] as const;
export function Selection({ id }: { id: string }) {
  return (
    <motion.span
      aria-hidden="true"
      className="selection-surface"
      layoutId={id}
      transition={{ type: "spring", stiffness: 420, damping: 38 }}
    />
  );
}
export function Disclosure({
  title,
  children,
  initialOpen = true,
  className = "",
}: {
  title: string;
  children: ReactNode;
  initialOpen?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(initialOpen),
    id = useId();
  return (
    <section className={"disclosure " + className}>
      <h2>
        <button
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          {title}
          <motion.svg
            animate={{ rotate: open ? 90 : 0 }}
            transition={{ duration: 0.22 }}
            width="16"
            height="16"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="m7 4 6 6-6 6" />
          </motion.svg>
        </button>
      </h2>
      <motion.div
        id={id}
        className="disclosure-content"
        initial={false}
        animate={{ height: open ? "auto" : 0, opacity: open ? 1 : 0 }}
        transition={{ duration: 0.28, ease }}
        aria-hidden={!open}
        inert={!open}
      >
        <div className="disclosure-body">{children}</div>
      </motion.div>
    </section>
  );
}
export function Transport({
  playing,
  disabled,
  time,
  duration,
  speed,
  loop,
  clips,
  clip,
  onToggle,
  onSeek,
  onSpeed,
  onLoop,
  onClip,
  allowStatic = false,
}: {
  playing: boolean;
  disabled: boolean;
  time: number;
  duration: number;
  speed: number;
  loop: boolean;
  clips: { name: string; duration?: number }[];
  clip: string;
  onToggle: () => void;
  onSeek: (time: number) => void;
  onSpeed: (speed: number) => void;
  onLoop: () => void;
  onClip: (clip: string) => void;
  allowStatic?: boolean;
}) {
  const seek = (t: number) => onSeek(Math.max(0, Math.min(duration, t)));
  const frame = Math.round(time * 24);
  const last = Math.round(duration * 24);
  return (
    <div className="transport" role="group" aria-label="Animation transport">
      <button
        className="play-toggle"
        aria-label={playing ? "Pause" : "Play"}
        disabled={disabled}
        onClick={onToggle}
      >
        {playing ? (
          <Pause size={17} aria-hidden="true" />
        ) : (
          <Play size={17} aria-hidden="true" />
        )}
      </button>
      <StudioSelect
        label="Animation clip"
        value={clip}
        disabled={!clips.length}
        onChange={onClip}
        options={[
          ...(allowStatic ? [{ value: "", label: "Static model" }] : []),
          ...clips.map((c) => ({
            value: c.name,
            label: c.name,
            description:
              c.duration === undefined
                ? undefined
                : c.duration.toFixed(2) + " s",
          })),
        ]}
      />
      <div
        className="timeline"
        style={
          {
            "--progress": `${Math.min(100, (time / Math.max(duration, 0.01)) * 100)}%`,
          } as React.CSSProperties
        }
      >
        <div className="timeline-ticks" aria-hidden="true" />
        <input
          type="range"
          aria-label="Animation time"
          min="0"
          max={duration}
          step="any"
          disabled={disabled}
          value={time}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            const next = frame + (event.key === "ArrowLeft" ? -1 : 1);
            seek(next >= last ? duration : next / 24);
          }}
          onChange={(event) => seek(Number(event.target.value))}
        />
      </div>
      <code className="timeline-readout">
        {String(frame).padStart(3, "0")} / {String(last).padStart(3, "0")} · 24
        fps
      </code>
      <StudioSelect
        label="Playback speed"
        value={String(speed)}
        onChange={(v) => onSpeed(Number(v))}
        options={[0.25, 0.5, 1, 1.5, 2].map((s) => ({
          value: String(s),
          label: s + "×",
        }))}
      />
      <button
        aria-label="Loop playback"
        aria-pressed={loop}
        title="Loop playback"
        onClick={onLoop}
      >
        <Repeat2 size={17} aria-hidden="true" />
      </button>
    </div>
  );
}
