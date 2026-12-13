import { buildQuestIdea, composeQuestIdea, type QuestIdea } from "./quest-idea.ts";
import type { CompositionNode } from "./composition.ts";

export const QUEST_SEMANTIC_SCHEMA_VERSION = "1.0.0" as const;

export type QuestActorKind =
  | "organizer" | "participant" | "facilitator" | "contributor"
  | "beneficiary" | "external" | "unresolved";
export type Requirement = "required" | "optional" | "conditional" | "unresolved";
export type SemanticNodeKind = "intent" | "actor" | "action" | "object" | "environment" | "mechanic" | "outcome";
export type SemanticRelationKind =
  | "performs" | "acts_on" | "occurs_at" | "participates_in" | "supports"
  | "before" | "after" | "alongside" | "alternative_to" | "part_of"
  | "requires" | "enables";

export type SemanticActor = { id: string; kind: QuestActorKind; label: string; evidence: string[] };
export type SemanticAction = {
  id: string; wording: string; primitiveId: string | null; actorId: string;
  actorResolution: "inferred" | "explicit" | "unresolved"; includedInComposition: boolean; targetIds: string[];
  requirement: Requirement; status: "recognized" | "unmapped"; evidence: string;
  sourceOrder: number | null; confidence: "high" | "medium" | "low";
};
export type SemanticEntity = { id: string; kind: "object" | "subject" | "place" | "condition"; label: string; evidence: string[] };
export type SemanticRelationship = { id: string; from: string; relation: SemanticRelationKind; to: string; evidence: string; confidence: "high" | "medium" | "low" };
export type SemanticNote = { id: string; kind: "mechanic" | "possibility" | "future" | "experience" | "constraint"; wording: string; evidence: string; requirement: Requirement };
export type SemanticOutcome = { id: string; wording: string; evidence: string; requirement: Requirement };

export type QuestSemanticModel = {
  schemaVersion: typeof QUEST_SEMANTIC_SCHEMA_VERSION;
  source: { originalText: string };
  intent: { statement: string; evidence: string[] };
  actors: SemanticActor[];
  participation: { mode: "solo" | "team" | "either" | "unresolved"; evidence: string[] };
  actions: SemanticAction[];
  roles: { wording: string; evidence: string; optional: boolean }[];
  entities: SemanticEntity[];
  environment: { geographicScope: string[]; places: string[]; conditions: string[]; audience: string[]; constraints: string[] };
  relationships: SemanticRelationship[];
  mechanics: SemanticNote[];
  possibilities: SemanticNote[];
  future: SemanticNote[];
  experience: SemanticNote[];
  outcomes: SemanticOutcome[];
  uncertainties: { id: string; wording: string; reason: string }[];
  composition: CompositionNode[];
};

const normalize = (value: string) => value.toLocaleLowerCase("en-US").replace(/[^a-z0-9]+/g, " ").trim();
const unique = (values: string[]) => [...new Set(values.filter(Boolean))];

function actorFor(activity: QuestIdea["activities"][number]): { kind: QuestActorKind; resolution: "inferred" | "unresolved"; confidence: "high" | "medium" | "low" } {
  const text = activity.evidence + " " + activity.wording;
  if (/\b(?:organizers?|hosts?|facilitators?|creators?)\b/i.test(text)) return { kind: /\bparticipants?\b/i.test(text) ? "participant" : "organizer", resolution: "inferred", confidence: "high" };
  if (/^\s*(?:hide|prepare|arrange|set up|install|place|schedule|host|publish|distribute|provide)\b/i.test(activity.wording)) {
    return { kind: "organizer", resolution: "inferred", confidence: "medium" };
  }
  if (/\b(?:participants?|players?|attendees|visitors|people|everyone|a small party|the group)\b/i.test(text)) {
    return { kind: "participant", resolution: "inferred", confidence: "high" };
  }
  if (activity.status === "recognized" || activity.primitiveId) return { kind: "participant", resolution: "inferred", confidence: "medium" };
  return { kind: "unresolved", resolution: "unresolved", confidence: "low" };
}

export function composeQuestSemantics(idea: QuestIdea): QuestSemanticModel {
  const actors: SemanticActor[] = [
    { id: "actor:organizer", kind: "organizer", label: "Organizer", evidence: [] },
    { id: "actor:participant", kind: "participant", label: "Participants", evidence: [] },
    { id: "actor:unresolved", kind: "unresolved", label: "Unresolved actor", evidence: [] }
  ];
  const entities: SemanticEntity[] = [];
  const addEntity = (kind: SemanticEntity["kind"], label: string, evidence: string[] = []): string => {
    const key = kind + ":" + normalize(label);
    const existing = entities.find(item => item.id === key);
    if (existing) { existing.evidence = unique([...existing.evidence, ...evidence]); return key; }
    entities.push({ id: key, kind, label, evidence: unique(evidence) });
    return key;
  };
  for (const value of idea.context.subjects) addEntity("subject", value);
  for (const value of idea.context.places) addEntity("place", value);
  for (const value of idea.context.conditions) addEntity("condition", value);

  const relationships: SemanticRelationship[] = [];
  const actions: SemanticAction[] = idea.activities.map(activity => {
    const actor = actorFor(activity);
    const actorId = "actor:" + actor.kind;
    const actorNode = actors.find(item => item.id === actorId)!;
    actorNode.evidence = unique([...actorNode.evidence, activity.evidence]);
    const targetIds = unique(
      Object.entries(activity.parameters)
        .filter(([key]) => /subject|object|target/i.test(key))
        .map(([, value]) => addEntity("object", String(value), [activity.evidence]))
    );
    relationships.push({
      id: "rel:performs:" + activity.id, from: actorId, relation: "performs", to: activity.id,
      evidence: activity.evidence, confidence: actor.confidence
    });
    for (const targetId of targetIds) relationships.push({
      id: "rel:acts-on:" + activity.id + ":" + targetId, from: activity.id, relation: "acts_on", to: targetId,
      evidence: activity.evidence, confidence: "medium"
    });
    return {
      id: activity.id, wording: activity.wording, primitiveId: activity.primitiveId,
      actorId, actorResolution: actor.resolution, includedInComposition: true, targetIds,
      requirement: activity.required ? "required" : "optional",
      status: activity.status, evidence: activity.evidence, sourceOrder: activity.order,
      confidence: actor.confidence
    };
  });

  const notes = (kind: SemanticNote["kind"], items: { wording: string; evidence: string }[], requirement: Requirement = "unresolved"): SemanticNote[] =>
    items.map((item, index) => ({ id: kind + ":" + index + ":" + normalize(item.wording), kind, wording: item.wording, evidence: item.evidence, requirement }));
  const experienceItems = idea.context.experienceRequirements.map(wording => ({ wording, evidence: wording }));
  return {
    schemaVersion: QUEST_SEMANTIC_SCHEMA_VERSION,
    source: { originalText: idea.source.originalText },
    intent: { statement: idea.purpose.statement, evidence: idea.purpose.evidence },
    actors,
    participation: {
      mode: /\b(?:by themselves|alone|individually)\b/i.test(idea.source.originalText) && /\b(?:teams?|groups?)\b/i.test(idea.source.originalText)
        ? "either"
        : /\b(?:teams?|groups?)\b/i.test(idea.source.originalText) ? "team"
        : /\b(?:solo|alone|by themselves|one person|individually)\b/i.test(idea.source.originalText) ? "solo"
        : "unresolved",
      evidence: idea.participants.participationConstraints.filter(value => /\b(?:by themselves|alone|individually|teams?|groups?)\b/i.test(value))
    },
    actions, roles: idea.roles, entities,
    environment: {
      geographicScope: unique(idea.participants.geographicScope), places: unique(idea.context.places),
      conditions: unique(idea.context.conditions), audience: unique(idea.participants.audience),
      constraints: unique([...idea.participants.participationConstraints, ...idea.context.experienceRequirements])
    },
    relationships,
    mechanics: notes("mechanic", idea.mechanics),
    possibilities: notes("possibility", idea.possibilities, "optional"),
    future: notes("future", idea.future, "optional"),
    experience: notes("experience", experienceItems),
    outcomes: idea.outcomes.map((item, index) => ({ id: "outcome:" + index + ":" + normalize(item.wording), wording: item.wording, evidence: item.evidence, requirement: item.optional ? "optional" : "unresolved" })),
    uncertainties: idea.uncertainties.map((item, index) => ({ id: "uncertainty:" + index, ...item })),
    // Only participant-owned actions become executable player steps. Organizer setup remains
    // in the semantic graph and is rendered separately as preparation.
    composition: composeQuestIdea({ ...idea, activities: idea.activities.filter(activity => actorFor(activity).kind === "participant") })
  };
}

export function composeQuestFromText(originalText: string): QuestSemanticModel {
  return composeQuestSemantics(buildQuestIdea(originalText));
}

export function validateQuestSemanticModel(model: QuestSemanticModel): string[] {
  const errors: string[] = [];
  const actorIds = new Set(model.actors.map(actor => actor.id));
  const actionIds = new Set(model.actions.map(action => action.id));
  const entityIds = new Set(model.entities.map(entity => entity.id));
  if (model.schemaVersion !== QUEST_SEMANTIC_SCHEMA_VERSION) errors.push("Unsupported semantic schema version.");
  if (!model.source.originalText.trim()) errors.push("The original quest idea is required.");
  for (const action of model.actions) {
    if (!actorIds.has(action.actorId)) errors.push("Action " + action.id + " references a missing actor.");
    for (const targetId of action.targetIds) if (!entityIds.has(targetId)) errors.push("Action " + action.id + " references a missing target.");
  }
  for (const relation of model.relationships) {
    const known = actorIds.has(relation.from) || actionIds.has(relation.from) || entityIds.has(relation.from);
    const targetKnown = actorIds.has(relation.to) || actionIds.has(relation.to) || entityIds.has(relation.to);
    if (!known || !targetKnown) errors.push("Relationship " + relation.id + " references a missing node.");
  }
  return errors;
}
