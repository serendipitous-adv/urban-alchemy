import type { CompositionNode } from "./composition.ts";
import { validateQuestSemanticModel, type QuestSemanticModel } from "./semantic-composer.ts";

export const PUBLISHED_QUEST_SCHEMA_VERSION = "1.0.0" as const;

/**
 * Stable downstream contract. Runtime/player systems consume this immutable snapshot;
 * they do not depend on Workshop parser types or the creator's original input format.
 */
export type PublishedQuestDefinition = {
  schemaVersion: typeof PUBLISHED_QUEST_SCHEMA_VERSION;
  questId: string;
  version: number;
  title: string;
  summary: string;
  createdAt: string;
  createdBy: string;
  semantic: QuestSemanticModel;
  composition: CompositionNode[];
  participation: {
    mode: "solo" | "team" | "either" | "group" | "unresolved";
    minimumParticipants: number | null;
    maximumParticipants: number | null;
  };
  execution: {
    locationScope: "anywhere" | "online" | "place" | "route" | "area" | "unresolved";
    schedule: { startsAt: string | null; endsAt: string | null; durationMinutes: number | null; recurrence: string | null };
  };
  completion: {
    criteria: { id: string; description: string; required: boolean; verification: "self_report" | "photo" | "text" | "peer" | "organizer" | "automated" | "unresolved" }[];
    rewards: { id: string; kind: string; description: string; amount: number | null }[];
  };
  extensions: Record<string, unknown>;
};

export type PublishedQuestInput = Omit<PublishedQuestDefinition, "schemaVersion" | "semantic" | "composition"> & {
  semantic: QuestSemanticModel;
  composition?: CompositionNode[];
};

export function createPublishedQuestDefinition(input: PublishedQuestInput): PublishedQuestDefinition {
  return {
    ...input,
    schemaVersion: PUBLISHED_QUEST_SCHEMA_VERSION,
    composition: input.composition ?? input.semantic.composition
  };
}

export function validatePublishedQuestDefinition(definition: PublishedQuestDefinition): string[] {
  const errors = validateQuestSemanticModel(definition.semantic).map(error => "Semantic model: " + error);
  if (definition.schemaVersion !== PUBLISHED_QUEST_SCHEMA_VERSION) errors.push("Unsupported published quest schema version.");
  if (!definition.questId.trim()) errors.push("A quest ID is required.");
  if (!Number.isInteger(definition.version) || definition.version < 1) errors.push("Quest version must be a positive integer.");
  if (!definition.title.trim()) errors.push("A quest title is required.");
  if (!definition.createdAt.trim() || Number.isNaN(Date.parse(definition.createdAt))) errors.push("A valid creation timestamp is required.");
  if (!definition.createdBy.trim()) errors.push("A creator ID is required.");
  if (!definition.composition.length) errors.push("A published quest needs a composition.");
  if (definition.participation.minimumParticipants !== null && definition.participation.minimumParticipants < 1) errors.push("Minimum participants must be positive.");
  if (definition.participation.maximumParticipants !== null && definition.participation.minimumParticipants !== null && definition.participation.maximumParticipants < definition.participation.minimumParticipants) errors.push("Maximum participants cannot be less than the minimum.");
  if (definition.execution.schedule.durationMinutes !== null && definition.execution.schedule.durationMinutes < 1) errors.push("Duration must be positive.");
  return errors;
}
