import type { CompositionNode } from "./composition";

/** Prefer the creator's original activity wording over a broad primitive label. */
export function activityDisplayLabel(node: Pick<CompositionNode, "wording">, primitiveName: string): string {
  return node.wording?.trim() || primitiveName;
}
