// Put the existing rig and its joints under one named slot without changing its clips.
export function withCompositionSlots(
  bytes: Buffer,
  slots: string[],
  extra?: "split-skin" | "static-mesh",
) {
  const jsonEnd = 20 + bytes.readUInt32LE(12);
  const document = JSON.parse(bytes.toString("utf8", 20, jsonEnd));
  const scene = document.scenes[document.scene ?? 0];
  const children = scene.nodes;
  const jointRoot =
    extra === "split-skin" ? document.skins[0].joints[0] : undefined;
  let mesh: number | undefined;
  if (extra === "static-mesh") {
    const original = document.nodes.find(
      (entry: { mesh?: number }) => entry.mesh !== undefined,
    ).mesh;
    const staticMesh = structuredClone(document.meshes[original]);
    for (const { attributes } of staticMesh.primitives) {
      delete attributes.JOINTS_0;
      delete attributes.WEIGHTS_0;
    }
    mesh = document.meshes.push(staticMesh) - 1;
  }
  if (jointRoot !== undefined) {
    const rig = document.nodes[children[0]];
    rig.children = rig.children.filter((id: number) => id !== jointRoot);
  }
  scene.nodes = slots.map((name, i) => {
    const index = document.nodes.length;
    document.nodes.push(
      i === 0
        ? { name, children }
        : i === 1 && jointRoot !== undefined
          ? { name, children: [jointRoot] }
          : i === 1 && mesh !== undefined
            ? { name, mesh, translation: [1.25, 0, 0] }
            : { name },
    );
    return index;
  });
  const json = JSON.stringify(document);
  const content = Buffer.from(
    json.padEnd(Math.ceil(Buffer.byteLength(json) / 4) * 4),
  );
  const header = Buffer.from(bytes.subarray(0, 20));
  header.writeUInt32LE(content.length, 12);
  header.writeUInt32LE(20 + content.length + bytes.length - jsonEnd, 8);
  return Buffer.concat([header, content, bytes.subarray(jsonEnd)]);
}
