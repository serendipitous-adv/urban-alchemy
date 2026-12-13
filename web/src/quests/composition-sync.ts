import type { CompositionNode } from "./composition";
import type { QuestSemanticModel } from "./semantic-composer";

/** Apply the editor's authoritative participant composition to the semantic model. */
export function syncSemanticComposition(
  semantic: QuestSemanticModel | null,
  composition: CompositionNode[],
  selectedPrimitiveIds: string[]
): void {
  if (!semantic) return;
  const selected = new Set(selectedPrimitiveIds);
  for (const action of semantic.actions) {
    if (action.primitiveId && semantic.actors.find(actor => actor.id === action.actorId)?.kind === "participant") {
      action.includedInComposition = selected.has(action.primitiveId);
    }
  }
  semantic.composition = composition;
}
