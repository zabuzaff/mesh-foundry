import { Box3, Matrix4, Quaternion, Vector3 } from "three";
import type {
  FamilyDeclaration,
  FamilyMeasurementValues,
} from "../shared/schema.js";

import { decodeGlbScene } from "./files.js";

type Vec = [number, number, number];
type Node = {
  name?: string;
  children?: number[];
  skin?: number;
  matrix?: number[];
  translation?: Vec;
  rotation?: [number, number, number, number];
  scale?: Vec;
};
type GlbScene = {
  scene?: number;
  scenes?: { nodes?: number[] }[];
  nodes?: Node[];
  skins?: { joints: number[] }[];
};

export async function extractFamilyMeasurements(
  bytes: Buffer,
  family: Pick<FamilyDeclaration, "requiredProperties" | "requiredBones">,
): Promise<FamilyMeasurementValues> {
  if (
    bytes.length < 20 ||
    bytes.readUInt32LE(0) !== 0x46546c67 ||
    bytes.readUInt32LE(4) !== 2 ||
    bytes.readUInt32LE(8) !== bytes.length ||
    bytes.readUInt32LE(16) !== 0x4e4f534a ||
    bytes.readUInt32LE(12) > bytes.length - 20
  )
    throw Error("Invalid measurement GLB JSON chunk");
  const glb: GlbScene = JSON.parse(
    bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)),
  );
  const roots = glb.scenes?.[glb.scene ?? 0]?.nodes ?? [];
  const properties: FamilyMeasurementValues["properties"] = {};
  const bones: FamilyMeasurementValues["bones"] = {};
  const matrices = new Map<number, Matrix4>();
  const parents = new Map<number, number>();
  const joints = new Set<number>();
  const needsBounds = family.requiredProperties.some(
    (key) => key === "width" || key === "height" || key === "depth",
  );
  const pending = roots.map((index) => ({
    index,
    parent: undefined as number | undefined,
  }));
  while (pending.length) {
    const { index, parent } = pending.pop()!;
    const node = glb.nodes?.[index];
    if (!node || matrices.has(index))
      throw Error("Invalid measurement GLB node tree");
    const matrix = node.matrix
      ? new Matrix4().fromArray(node.matrix)
      : new Matrix4().compose(
          new Vector3(...(node.translation ?? [0, 0, 0])),
          new Quaternion(...(node.rotation ?? [0, 0, 0, 1])),
          new Vector3(...(node.scale ?? [1, 1, 1])),
        );
    if (parent !== undefined) {
      parents.set(index, parent);
      matrix.premultiply(matrices.get(parent)!);
    }
    matrices.set(index, matrix);
    for (const child of node.children ?? [])
      pending.push({ index: child, parent: index });
    if (node.skin !== undefined)
      for (const joint of glb.skins?.[node.skin]?.joints ?? [])
        joints.add(joint);
  }

  const bounds = new Box3();
  if (needsBounds) {
    const { scene } = await decodeGlbScene(bytes, glb);
    scene.traverse((node) => {
      if ("isInstancedMesh" in node)
        throw Error("Family bounds require an uninstanced GLB export");
    });
    bounds.setFromObject(scene, true);
  }
  const size = bounds.getSize(new Vector3());
  // The sole scene root defines the exported pivot. Multiple roots share the scene origin.
  const pivot =
    roots.length === 1
      ? new Vector3().setFromMatrixPosition(matrices.get(roots[0])!)
      : new Vector3();
  const available = {
    width: size.x,
    height: size.y,
    depth: size.z,
    pivotX: pivot.x,
    pivotY: pivot.y,
    pivotZ: pivot.z,
  };
  for (const key of family.requiredProperties) {
    if (
      Object.hasOwn(available, key) &&
      (key.startsWith("pivot") || !bounds.isEmpty())
    ) {
      const value = available[key as keyof typeof available];
      if (!Number.isFinite(value)) throw Error("Nonfinite family measurement");
      properties[key] = value === 0 ? 0 : value;
    }
  }

  if (family.requiredBones.length) {
    const names = new Map<number, string>();
    for (const index of joints) {
      const name = glb.nodes?.[index]?.name;
      if (
        !name ||
        !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,159}$/.test(name) ||
        Object.hasOwn(Object.prototype, name) ||
        !matrices.has(index)
      )
        throw Error(
          "GLB joints require stable named nodes in the active scene",
        );
      names.set(index, name);
    }
    if (new Set(names.values()).size !== names.size)
      throw Error("GLB joint names must be unique");
    for (const [index, name] of names) {
      let parent = parents.get(index);
      while (parent !== undefined && !joints.has(parent))
        parent = parents.get(parent);
      bones[name] = {
        parentId: parent === undefined ? null : names.get(parent)!,
        position: new Vector3()
          .setFromMatrixPosition(matrices.get(index)!)
          .toArray()
          .map((coordinate) => (coordinate === 0 ? 0 : coordinate)) as Vec,
      };
    }
  }
  return { properties, bones };
}
