import { z } from "zod";
import {
  checklistIdentity,
  currentChecklist,
} from "../shared/checklist-identity.js";
import { notLive, type DevelopmentModeStatus } from "../shared/progression.js";
import { id, type Project } from "../shared/schema.js";

const loomMode = z.object({
  projectId: id,
  storyboardId: id,
  sceneId: id.optional(),
  developmentStarted: z.boolean(),
  strictOverride: z.boolean().optional(),
  effectiveMode: z.enum(["strict", "development"]),
  readAt: z.iso.datetime(),
});
type ModeTarget = { projectId: string; storyboardId: string; sceneId?: string };
export type ReadDevelopmentMode = (target: ModeTarget) => Promise<unknown>;

export async function readDevelopmentMode(
  project: Project,
  read: ReadDevelopmentMode | undefined,
  assetIds?: Set<string>,
): Promise<DevelopmentModeStatus> {
  const projectId = project.sceneLoomProjectId;
  if (!projectId || !read) return notLive;
  const contexts = new Map<string, ModeTarget>();
  function scene(storyboardId: string, sceneId: string) {
    contexts.set(storyboardId + "/" + sceneId, {
      projectId: projectId!,
      storyboardId,
      sceneId,
    });
  }
  const imports = project.checklistImports ?? [];
  for (const checklist of imports)
    if (
      currentChecklist(checklistIdentity(checklist), imports) &&
      (!assetIds ||
        checklist.items.some(
          (item) => item.type === "asset" && assetIds.has(item.assetId),
        ))
    )
      scene(checklist.source.storyboardId, checklist.source.sceneId);
  for (const pin of project.sceneLoomPins ?? [])
    if (!assetIds || assetIds.has(pin.assetId))
      for (const sceneId of pin.sceneIds) scene(pin.storyboardId, sceneId);

  try {
    const targets: ModeTarget[] = contexts.size
      ? [...contexts.values()]
      : [{ projectId, storyboardId: projectId }];
    // Starting CLI processes in groups bounds resource use for large libraries.
    let effectiveMode: DevelopmentModeStatus["effectiveMode"] = "development";
    for (let index = 0; index < targets.length; index += 6) {
      const modes = await Promise.all(
        targets.slice(index, index + 6).map(async (target) => {
          const mode = loomMode.parse(await read(target));
          if (
            mode.projectId !== target.projectId ||
            mode.storyboardId !== target.storyboardId ||
            mode.sceneId !== target.sceneId ||
            (mode.strictOverride !== undefined) !==
              (target.sceneId !== undefined) ||
            mode.effectiveMode !==
              (mode.developmentStarted && !mode.strictOverride
                ? "development"
                : "strict")
          )
            throw Error("Invalid Scene Loom development mode response");
          return mode.effectiveMode;
        }),
      );
      if (modes.includes("strict")) effectiveMode = "strict";
    }
    return { live: true, effectiveMode };
  } catch {
    return notLive;
  }
}
