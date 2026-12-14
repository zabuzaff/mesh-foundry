import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { transformMatrix, type GizmoMode } from "./CompositionPlacement";
import type { PlacementTransform } from "../shared/schema";
import type { z } from "zod";
import { pin } from "../shared/schema";
export type Pin = z.infer<typeof pin>;
export type CameraState = {
  position: number[];
  target: number[];
  source: string;
};
export type CameraCommand = { preset: "reset" | "front" | "side" };
type StagePreview = {
  primary: boolean;
  command?: CameraCommand;
  turntable: boolean;
  stopTurntable: () => void;
  pins: { pin: Pin; number: number }[];
};
type PlacementPreview = {
  roots: Record<string, PlacementTransform>;
  transforms: Record<string, PlacementTransform>;
  onBounds?: (bounds: Map<string, THREE.Box3>) => void;
  gizmo?: {
    slot: string;
    mode: GizmoMode;
    change: (value: PlacementTransform) => void;
    commit: (value: PlacementTransform) => void;
  };
};
export function Viewer({
  url,
  clip,
  time,
  playing,
  annotate,
  onPin,
  camera,
  onCamera,
  neutral,
  focusPin,
  loadingText,
  placement,
  stage,
}: {
  url: string;
  clip: string;
  time: React.RefObject<number>;
  playing: boolean;
  annotate: boolean;
  onPin: (pin: Pin) => void;
  camera: React.RefObject<CameraState | null>;
  onCamera?: () => void;
  neutral: boolean;
  focusPin?: Pin;
  loadingText?: string;
  placement?: PlacementPreview;
  stage?: StagePreview;
}) {
  const host = useRef<HTMLDivElement>(null),
    props = useRef({
      clip,
      playing,
      annotate,
      onPin,
      neutral,
      focusPin,
      placement,
      stage,
    });
  props.current = {
    clip,
    playing,
    annotate,
    onPin,
    neutral,
    focusPin,
    placement,
    stage,
  };
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [height, setHeight] = useState<number>();
  const heightLabel = useRef<HTMLSpanElement>(null);
  const pinLabels = useRef(new Map<number, HTMLSpanElement>());
  useEffect(() => {
    const element = host.current!;
    let disposed = false;
    setError("");
    setLoading(true);
    setHeight(undefined);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      });
    } catch {
      setError("3D preview unavailable. Try reopening this page in Chrome.");
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    element.append(renderer.domElement);
    renderer.domElement.setAttribute("aria-label", "3D model preview");
    function disposeModel(group: THREE.Group) {
      group.traverse((o: any) => {
        o.geometry?.dispose();
        if (o.material)
          for (const m of Array.isArray(o.material)
            ? o.material
            : [o.material]) {
            for (const value of Object.values(m))
              if (value instanceof THREE.Texture) value.dispose();
            m.dispose();
          }
      });
    }
    const scene = new THREE.Scene();
    renderer.setClearColor(0x000000, 0);
    const view = new THREE.PerspectiveCamera(35, 1, 0.01, 1000);
    view.position.set(3, 2, 4);
    const controls = new OrbitControls(view, renderer.domElement);
    controls.target.set(0, 1, 0);
    controls.update();
    const wrappers = new Map<
      string,
      { root: THREE.Group; inverse: THREE.Matrix4 }
    >();
    const handle = new THREE.Object3D();
    const gizmo = new TransformControls(view, renderer.domElement);
    let draggedSlot: string | undefined;
    let moved = false;
    let dragStart: PlacementTransform | undefined;
    scene.add(handle, gizmo.getHelper());
    function handleTransform(): PlacementTransform {
      return {
        position: handle.position.toArray(),
        rotationEuler: [
          handle.rotation.x,
          handle.rotation.y,
          handle.rotation.z,
        ],
        scale: handle.scale.toArray(),
      };
    }
    gizmo.addEventListener("dragging-changed", ({ value }) => {
      controls.enabled = !value;
    });
    gizmo.addEventListener("mouseDown", () => {
      draggedSlot = props.current.placement?.gizmo?.slot;
      moved = false;
      dragStart = handleTransform();
    });
    gizmo.addEventListener("objectChange", () => {
      const edit = props.current.placement?.gizmo;
      const value = handleTransform();
      if (
        edit &&
        edit.slot === draggedSlot &&
        value.scale.every((axis) => axis > 0)
      ) {
        moved = true;
        edit.change(value);
      }
    });
    gizmo.addEventListener("mouseUp", () => {
      const edit = props.current.placement?.gizmo;
      const value = handleTransform();
      if (
        moved &&
        edit &&
        edit.slot === draggedSlot &&
        value.scale.every((axis) => axis > 0)
      )
        edit.commit(value);
      draggedSlot = undefined;
      dragStart = undefined;
    });
    const cancelDrag = () => {
      if (!gizmo.dragging) return;
      const edit = props.current.placement?.gizmo;
      if (edit && edit.slot === draggedSlot && dragStart)
        edit.change(dragStart);
      moved = false;
      gizmo.pointerUp(null);
    };
    renderer.domElement.addEventListener("pointercancel", cancelDrag);
    renderer.domElement.addEventListener("lostpointercapture", cancelDrag);
    const key = crypto.randomUUID();
    controls.addEventListener("change", () => {
      if (!syncing) {
        camera.current = {
          position: view.position.toArray(),
          target: controls.target.toArray(),
          source: key,
        };
        onCamera?.();
      }
    });
    let syncing = false;
    scene.add(new THREE.HemisphereLight(0xdfe3ff, 0x2a2233, 1.5));
    const light = new THREE.DirectionalLight(0xffe2b0, 2.6);
    light.position.set(4, 10, 6);
    scene.add(light);
    const fill = new THREE.DirectionalLight(0xb9b0ff, 0.9);
    fill.position.set(-6, 4, -4);
    scene.add(fill);
    const grid = new THREE.GridHelper(stage ? 1 : 10, 40, 0xffdab0, 0xffdab0);
    grid.material.transparent = true;
    grid.material.opacity = 0.085;
    grid.visible = !stage;
    scene.add(grid);
    const floor = new THREE.Group();
    scene.add(floor);
    const home = new THREE.Vector3();
    const homeTarget = new THREE.Vector3();
    const measurePoint = new THREE.Vector3();
    const projected = new THREE.Vector3();
    let hasBounds = false;
    let lastCommand: CameraCommand | undefined;
    let glide: ((now: number) => void) | undefined;
    controls.addEventListener("start", () => {
      glide = undefined;
    });
    // OrbitControls also fires "start" on wheel zoom; only a drag stops the turntable.
    renderer.domElement.addEventListener("pointerdown", () => {
      if (!controls.autoRotate) return;
      controls.autoRotate = false;
      props.current.stage?.stopTurntable();
    });
    function placeLabel(label: HTMLElement, position: THREE.Vector3) {
      projected.copy(position).project(view);
      label.hidden =
        Math.abs(projected.x) > 1 ||
        Math.abs(projected.y) > 1 ||
        Math.abs(projected.z) > 1;
      label.style.left = (projected.x + 1) * 50 + "%";
      label.style.top = (1 - projected.y) * 50 + "%";
    }
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 12, 8),
      new THREE.MeshBasicMaterial({ color: "#abbcff", depthTest: false }),
    );
    marker.renderOrder = 999;
    marker.visible = false;
    scene.add(marker);
    let model: THREE.Group | undefined,
      mixer: THREE.AnimationMixer | undefined,
      clips: THREE.AnimationClip[] = [],
      active = "",
      mats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    const plain = new THREE.MeshStandardMaterial({
      color: "#b4b8bf",
      roughness: 0.8,
    });
    new GLTFLoader().load(
      url,
      (g) => {
        if (disposed) {
          disposeModel(g.scene);
          return;
        }
        setLoading(false);
        model = g.scene;
        scene.add(model);
        const roots = props.current.placement?.roots;
        if (roots)
          for (const node of [...model.children]) {
            const index = g.parser.associations.get(node)?.nodes;
            const slot =
              index === undefined
                ? undefined
                : g.parser.json.nodes[index]?.name;
            if (typeof slot !== "string" || !Object.hasOwn(roots, slot))
              continue;
            const wrapper = new THREE.Group();
            wrapper.matrixAutoUpdate = false;
            model.add(wrapper);
            wrapper.add(node);
            wrappers.set(slot, {
              root: wrapper,
              inverse: transformMatrix(roots[slot]).invert(),
            });
          }
        if (roots) {
          const bounds = new Map<string, THREE.Box3>();
          for (const [slot, { root, inverse }] of wrappers) {
            root.matrix.copy(inverse);
            model.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(root, true);
            root.matrix.identity();
            model.updateMatrixWorld(true);
            if (!box.isEmpty()) bounds.set(slot, box);
          }
          props.current.placement?.onBounds?.(bounds);
        }
        mixer = new THREE.AnimationMixer(model);
        clips = g.animations;
        model.traverse((o: any) => {
          if (o.isMesh) mats.set(o, o.material);
        });
        const bounds = new THREE.Box3().setFromObject(model),
          size = bounds.getSize(new THREE.Vector3()),
          center = bounds.getCenter(new THREE.Vector3());
        const extent = Math.max(size.x, size.y, size.z, 0.1);
        home
          .copy(center)
          .add(
            new THREE.Vector3(
              extent * (stage ? 0.95 : 1.5),
              extent * (stage ? 0.32 : 0.65),
              extent * (stage ? 2.1 : 2.2),
            ),
          );
        homeTarget.copy(center);
        hasBounds = true;
        if (!camera.current) {
          view.position.copy(home);
          controls.target.copy(homeTarget);
          controls.update();
        }
        if (stage && !bounds.isEmpty()) {
          const radius = Math.max(size.x, size.z, size.y * 0.56) * 0.65;
          const depth = extent * 0.035;
          const plinth = new THREE.Mesh(
            new THREE.CylinderGeometry(radius, radius * 1.04, depth, 64),
            new THREE.MeshStandardMaterial({
              color: "#534339",
              roughness: 0.94,
              transparent: true,
              opacity: 0.85,
            }),
          );
          plinth.position.set(center.x, bounds.min.y - depth / 2, center.z);
          floor.add(plinth);
          const shadowCanvas = document.createElement("canvas");
          shadowCanvas.width = shadowCanvas.height = 128;
          const ctx = shadowCanvas.getContext("2d")!;
          const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
          gradient.addColorStop(0, "rgba(0,0,0,0.6)");
          gradient.addColorStop(0.43, "rgba(0,0,0,0.44)");
          gradient.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = gradient;
          ctx.fillRect(0, 0, 128, 128);
          const shadow = new THREE.Mesh(
            new THREE.PlaneGeometry(radius * 1.92, radius * 1.92),
            new THREE.MeshBasicMaterial({
              map: new THREE.CanvasTexture(shadowCanvas),
              transparent: true,
              depthWrite: false,
            }),
          );
          shadow.rotation.x = -Math.PI / 2;
          shadow.position.set(center.x, bounds.min.y + depth * 0.015, center.z);
          floor.add(shadow);
          grid.scale.setScalar(extent * 6);
          grid.position.set(center.x, bounds.min.y - depth - 0.001, center.z);
          grid.visible = true;
          if (size.y > 0) {
            const x = bounds.max.x + extent * 0.15;
            measurePoint.set(x, center.y, center.z);
            const points = [
              new THREE.Vector3(x, bounds.min.y, center.z),
              new THREE.Vector3(x, bounds.max.y, center.z),
            ];
            const line = new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(points),
              new THREE.LineDashedMaterial({
                color: 0xffd59a,
                dashSize: extent * 0.025,
                gapSize: extent * 0.015,
                transparent: true,
                opacity: 0.82,
              }),
            );
            line.computeLineDistances();
            floor.add(line);
            setHeight(size.y);
          }
        }
      },
      undefined,
      (e) => {
        if (!disposed) setError(String((e as Error).message));
      },
    );
    const observer = new ResizeObserver(() => {
      const width = element.clientWidth,
        height = element.clientHeight;
      if (width && height) {
        renderer.setSize(width, height);
        view.aspect = width / height;
        view.updateProjectionMatrix();
      }
    });
    observer.observe(element);
    let down = [0, 0];
    const pointerDown = (e: PointerEvent) => {
      down = [e.clientX, e.clientY];
    };
    const pointerUp = (e: PointerEvent) => {
      if (
        !props.current.annotate ||
        !model ||
        Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4
      )
        return;
      const rect = renderer.domElement.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          (-(e.clientY - rect.top) / rect.height) * 2 + 1,
        ),
        view,
      );
      const hit = ray.intersectObject(model, true)[0];
      if (hit) {
        const object = hit.object;
        props.current.onPin({
          objectId: object.userData.logical_part_id ?? object.name,
          point: object.worldToLocal(hit.point.clone()).toArray(),
          camera: view.position.toArray(),
          target: controls.target.toArray(),
          clip: props.current.clip,
          time: time.current,
        });
      }
    };
    renderer.domElement.addEventListener("pointerdown", pointerDown);
    renderer.domElement.addEventListener("pointerup", pointerUp);
    renderer.setAnimationLoop((now) => {
      const c = camera.current;
      if (c && c.source !== key) {
        syncing = true;
        view.position.fromArray(c.position);
        controls.target.fromArray(c.target);
        controls.update();
        syncing = false;
      }
      const stage = props.current.stage;
      if (stage?.primary && stage.command !== lastCommand && hasBounds) {
        lastCommand = stage.command;
        glide = undefined;
        if (lastCommand) {
          const fromTarget = controls.target.clone();
          const from = new THREE.Spherical().setFromVector3(
            view.position.clone().sub(fromTarget),
          );
          const homeOffset = home.clone().sub(homeTarget);
          const distance = homeOffset.length();
          const to = new THREE.Spherical().setFromVector3(
            lastCommand.preset === "reset"
              ? homeOffset
              : lastCommand.preset === "front"
                ? new THREE.Vector3(0, distance * 0.08, distance)
                : new THREE.Vector3(distance, distance * 0.08, 0),
          );
          const angle = Math.atan2(
            Math.sin(to.theta - from.theta),
            Math.cos(to.theta - from.theta),
          );
          const started = now;
          const offset = new THREE.Spherical();
          glide = (frame) => {
            const progress = Math.min(1, (frame - started) / 650);
            const eased = 1 - (1 - progress) ** 3;
            offset.set(
              THREE.MathUtils.lerp(from.radius, to.radius, eased),
              THREE.MathUtils.lerp(from.phi, to.phi, eased),
              from.theta + angle * eased,
            );
            controls.target.lerpVectors(fromTarget, homeTarget, eased);
            view.position.setFromSpherical(offset).add(controls.target);
            controls.update();
            if (progress === 1) glide = undefined;
          };
        }
      }
      controls.autoRotate = !!stage?.primary && stage.turntable && hasBounds;
      controls.autoRotateSpeed = 0.6;
      if (controls.autoRotate) {
        glide = undefined;
        controls.update();
      }
      glide?.(now);
      if (heightLabel.current) placeLabel(heightLabel.current, measurePoint);
      if (mixer) {
        const name = props.current.clip;
        if (active !== name) {
          mixer.stopAllAction();
          const clip = clips.find((c) => c.name === name);
          if (clip) {
            const action = mixer.clipAction(clip);
            action.setLoop(THREE.LoopOnce, 1);
            action.clampWhenFinished = true;
            action.play();
          }
          active = name;
        }
        // Absolute-time review must recover from LoopOnce's paused endpoint.
        const selected = clips.find((c) => c.name === name);
        if (selected) mixer.clipAction(selected).reset();
        mixer.setTime(time.current);
      }
      const placement = props.current.placement;
      if (placement) {
        for (const [slot, { root, inverse }] of wrappers) {
          const transform = placement.transforms[slot];
          if (!transform) continue;
          root.matrix.copy(transformMatrix(transform).multiply(inverse));
          root.matrixWorldNeedsUpdate = true;
        }
      }
      const edit = placement?.gizmo;
      if (edit && wrappers.has(edit.slot)) {
        const transform = placement.transforms[edit.slot];
        if (!gizmo.dragging && transform) {
          handle.position.fromArray(transform.position);
          handle.rotation.set(...transform.rotationEuler, "XYZ");
          handle.scale.fromArray(transform.scale);
          gizmo.setMode(edit.mode);
          if (gizmo.object !== handle) gizmo.attach(handle);
        }
      } else if (!gizmo.dragging && gizmo.object) gizmo.detach();
      marker.visible = false;
      const pin = props.current.focusPin;
      if (
        pin &&
        model &&
        pin.clip === props.current.clip &&
        Math.abs(pin.time - time.current) < 0.03
      ) {
        model.updateMatrixWorld(true);
        model.traverse((o) => {
          if ((o.userData.logical_part_id ?? o.name) === pin.objectId) {
            marker.position.copy(
              o.localToWorld(new THREE.Vector3(...pin.point)),
            );
            marker.visible = true;
          }
        });
      }
      if (stage && model) {
        const matches = stage.pins.filter(
          ({ pin }) =>
            pin.clip === props.current.clip &&
            Math.abs(pin.time - time.current) < 0.03,
        );
        for (const label of pinLabels.current.values()) label.hidden = true;
        if (matches.length) {
          model.updateMatrixWorld(true);
          model.traverse((o) => {
            for (const { pin, number } of matches) {
              const label = pinLabels.current.get(number);
              if (
                label &&
                (o.userData.logical_part_id ?? o.name) === pin.objectId
              ) {
                placeLabel(
                  label,
                  o.localToWorld(new THREE.Vector3(...pin.point)),
                );
              }
            }
          });
        }
      }
      mats.forEach(
        (mat, mesh) => (mesh.material = props.current.neutral ? plain : mat),
      );
      renderer.render(scene, view);
    });
    return () => {
      disposed = true;
      observer.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("pointercancel", cancelDrag);
      renderer.domElement.removeEventListener("lostpointercapture", cancelDrag);
      gizmo.dispose();
      renderer.setAnimationLoop(null);
      mixer?.stopAllAction();
      if (model) {
        mixer?.uncacheRoot(model);
        mats.forEach((mat, mesh) => (mesh.material = mat));
        disposeModel(model);
      }
      floor.traverse((child) => {
        if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
          child.geometry.dispose();
          child.material.map?.dispose();
          child.material.dispose();
        }
      });
      marker.geometry.dispose();
      marker.material.dispose();
      plain.dispose();
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [url]);
  return (
    <div className="viewport" ref={host}>
      {height !== undefined && (
        <span hidden ref={heightLabel} className="height-label">
          {height.toFixed(2)} m
        </span>
      )}
      {stage?.pins.map(({ number }) => (
        <span
          key={number}
          hidden
          className="viewport-pin"
          ref={(element) => {
            if (element) pinLabels.current.set(number, element);
            else pinLabels.current.delete(number);
          }}
          aria-hidden="true"
        >
          {number}
        </span>
      ))}
      {loading && loadingText && !error && (
        <div className="loading" role="status">
          {loadingText}
        </div>
      )}
      {error && (
        <div className="viewer-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
