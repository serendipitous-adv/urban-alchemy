import type { QuestPrimitive } from "./library";

export type LocationScope = "anywhere" | "online" | "place" | "route" | "area";
export type ParticipationMode = "solo" | "group" | "teams" | "open";
export type CompositionKind = "activity" | "sequence" | "parallel" | "choice" | "repeat";

export type NodeContext = {
  locationScope?: LocationScope;
  participation?: {
    mode?: ParticipationMode;
    minimum?: number;
    maximum?: number | null;
    teamCount?: number;
    playersPerTeam?: number;
  };
};

export type CompositionNode = {
  id: string;
  kind: CompositionKind;
  primitiveId?: string;
  title?: string;
  parameters: Record<string, string | number>;
  children: CompositionNode[];
  repeatCount?: number;
  context?: NodeContext;
};

let nodeCounter = 0;
export function createNodeId(): string {
  nodeCounter += 1;
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "quest-node-" + Date.now().toString(36) + "-" + nodeCounter.toString(36);
}

export function createActivityNode(primitiveId: string): CompositionNode {
  return { id:createNodeId(), kind:"activity", primitiveId, parameters:{}, children:[] };
}

export function createGroupNode(kind: Exclude<CompositionKind,"activity">, title?: string): CompositionNode {
  return {
    id:createNodeId(), kind, title:title ?? defaultGroupTitle(kind), parameters:{}, children:[],
    ...(kind === "repeat" ? { repeatCount:2 } : {})
  };
}

export function defaultGroupTitle(kind: Exclude<CompositionKind,"activity">): string {
  return ({ sequence:"Do these in order", parallel:"Do these together", choice:"Choose one path", repeat:"Repeat this activity" })[kind];
}

export function findNode(nodes: CompositionNode[], id: string): CompositionNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    const nested = findNode(node.children,id);
    if (nested) return nested;
  }
  return null;
}

export function addNode(nodes: CompositionNode[], parentId: string | null, node: CompositionNode): boolean {
  if (!parentId) { nodes.push(node); return true; }
  const parent = findNode(nodes,parentId);
  if (!parent || parent.kind === "activity" || (parent.kind === "repeat" && parent.children.length >= 1)) return false;
  parent.children.push(node);
  return true;
}

export function removeNode(nodes: CompositionNode[], id: string): boolean {
  const index = nodes.findIndex(node=>node.id===id);
  if (index >= 0) { nodes.splice(index,1); return true; }
  for (const node of nodes) if (removeNode(node.children,id)) return true;
  return false;
}

export function moveNode(nodes: CompositionNode[], id: string, direction: -1 | 1): boolean {
  const index = nodes.findIndex(node=>node.id===id);
  if (index >= 0) {
    const next = index + direction;
    if (next < 0 || next >= nodes.length) return false;
    [nodes[index],nodes[next]] = [nodes[next],nodes[index]];
    return true;
  }
  for (const node of nodes) if (moveNode(node.children,id,direction)) return true;
  return false;
}

export function flattenActivities(nodes: CompositionNode[]): CompositionNode[] {
  return nodes.flatMap(node => node.kind === "activity" ? [node] : flattenActivities(node.children));
}

export function countNodes(nodes: CompositionNode[]): number {
  return nodes.reduce((total,node)=>total+1+countNodes(node.children),0);
}

export function resolveNodeContext(parent: NodeContext, node: CompositionNode): NodeContext {
  return {
    ...parent,
    ...node.context,
    participation: { ...parent.participation, ...node.context?.participation }
  };
}

export function validateComposition(nodes: CompositionNode[], catalog: QuestPrimitive[]): string[] {
  const errors: string[] = [];
  const known = new Set(catalog.map(item=>item.id));
  const ids = new Set<string>();
  const visit = (items: CompositionNode[], path: string): void => {
    items.forEach((node,index)=>{
      const label = path + (index+1);
      if (!node.id || ids.has(node.id)) errors.push("Every activity needs its own unique node ID.");
      ids.add(node.id);
      if (node.kind === "activity") {
        const primitive = catalog.find(item=>item.id===node.primitiveId);
        if (!node.primitiveId || !known.has(node.primitiveId)) errors.push("Activity " + label + " uses an unknown building block.");
        else for (const parameter of primitive.parameters) {
          const value = node.parameters[parameter.id];
          if (parameter.required && (value === undefined || value === "")) errors.push("Activity " + label + " needs: " + parameter.label + ".");
          if (value !== undefined && parameter.type === "number" && !Number.isFinite(Number(value))) errors.push(parameter.label + " must be a number.");
          if (value !== undefined && parameter.type === "choice" && !(parameter.options ?? []).includes(String(value))) errors.push("Choose a valid option for " + parameter.label + ".");
        }
        if (node.children.length) errors.push("An activity cannot contain child activities; put it inside a group.");
      } else {
        if (!node.children.length) errors.push("“" + (node.title || defaultGroupTitle(node.kind)) + "” needs at least one activity.");
        if (node.kind === "choice" && node.children.length < 2) errors.push("A choice group needs at least two paths.");
        if (node.kind === "repeat" && (node.children.length !== 1 || !Number.isInteger(node.repeatCount) || (node.repeatCount ?? 0) < 1)) {
          errors.push("A repeat group needs exactly one child and a positive whole-number repeat count.");
        }
        if (node.context?.locationScope && !["anywhere","online","place","route","area"].includes(node.context.locationScope)) errors.push("A group has an unknown location override.");
        const participation = node.context?.participation;
        if (participation?.minimum !== undefined && participation.minimum < 1) errors.push("A group participation minimum must be positive.");
        if (participation?.maximum !== undefined && participation.maximum !== null && participation.maximum < (participation.minimum ?? 1)) errors.push("A group participation maximum cannot be below its minimum.");
        visit(node.children,label + ".");
      }
    });
  };
  visit(nodes,"");
  if (!nodes.length) errors.push("Add at least one activity to the composition.");
  return errors;
}
