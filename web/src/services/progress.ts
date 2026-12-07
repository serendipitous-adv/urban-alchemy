/**
 * Backward-compatible entry point for the original progress service.
 *
 * New modules should import the canonical API from "./moduleProgress" (or
 * from the shared "./index" barrel). Keep these wrappers only so any older
 * direct imports do not break while the platform is being consolidated.
 */
import {
  getModuleProgress,
  saveModuleProgress as saveCanonicalModuleProgress,
  type ModuleProgress,
  type ModuleProgressStatus,
} from "./moduleProgress";
import type { JsonObject } from "../lib/database.types";

export type { ModuleProgress, ModuleProgressStatus } from "./moduleProgress";

export async function listModuleProgress(moduleKey: string): Promise<ModuleProgress[]> {
  return getModuleProgress(moduleKey);
}

export async function saveModuleProgress(input: {
  moduleKey: string;
  itemKey: string;
  status?: ModuleProgressStatus;
  progress?: JsonObject;
}): Promise<ModuleProgress> {
  return saveCanonicalModuleProgress({
    ...input,
    status: input.status ?? "in_progress",
  });
}
