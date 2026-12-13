import { interpretQuestIntent, type QuestIntentInterpretation } from "./intent.ts";
import { analyzeQuestNarrative } from "./narrative.ts";
import { createActivityNode, createGroupNode, type CompositionNode } from "./composition.ts";

export type QuestIdea = {
  source: { originalText: string };
  purpose: { statement: string; evidence: string[] };
  activities: {
    id: string; wording: string; evidence: string; primitiveId: string | null;
    required: boolean; order: number | null; parameters: Record<string, string | number>;
    status: "recognized" | "unmapped";
  }[];
  roles: { wording: string; evidence: string; optional: boolean }[];
  mechanics: { wording: string; evidence: string }[];
  future: { wording: string; evidence: string }[];
  participants: { audience: string[]; geographicScope: string[]; participationConstraints: string[] };
  context: { subjects: string[]; places: string[]; conditions: string[]; experienceRequirements: string[] };
  relationships: { from: string; relation: string; to: string; evidence: string }[];
  possibilities: { wording: string; evidence: string }[];
  outcomes: { wording: string; evidence: string; optional: boolean }[];
  uncertainties: { wording: string; reason: string }[];
};

function unique(values: string[]): string[] { return [...new Set(values.filter(Boolean))]; }

export function buildQuestIdea(originalText: string, interpretation: QuestIntentInterpretation = interpretQuestIntent(originalText)): QuestIdea {
  const narrative = analyzeQuestNarrative(originalText);
  const classifiedEvidence = [
    ...narrative.roles, ...narrative.mechanics, ...narrative.future,
    ...narrative.possibilities, ...narrative.outcomes
  ].map(item => item.evidence.toLocaleLowerCase("en-US"));
  const nonActivityEvidence = [
    ...classifiedEvidence, ...narrative.participationConstraints.map(x => x.toLocaleLowerCase("en-US")),
    ...narrative.experienceRequirements.map(x => x.toLocaleLowerCase("en-US")),
    ...(narrative.purpose ? [narrative.purpose.toLocaleLowerCase("en-US")] : [])
  ];
  const overlapsClassification = (evidence: string) => nonActivityEvidence.some(source =>
    source.includes(evidence.toLocaleLowerCase("en-US")) || evidence.toLocaleLowerCase("en-US").includes(source)
  );
  const isCreatorFraming = (value: string) =>
    /\b(?:create|make)\s+(?:a |an )?quest\b|\bhelp us\s+(?:explore|understand|learn)\b|\bexplore how\b/i.test(value);
  // Narrative analysis owns meaning. The legacy parser is used only to enrich a
  // recognized activity with a primitive, or recover a genuinely unclassified
  // action-sized fragment; it never contributes a second interpretation.
  const narrativeActivities = narrative.activities.length
    ? narrative.activities
    : interpretation.activities.filter(item => !isCreatorFraming(item.label + " " + item.evidence) && !overlapsClassification(item.evidence)).map(item => ({
        wording: item.label, evidence: item.evidence, required: !item.optional, order: item.start
      }));
  const recoveredSteps = narrative.activities.length
    ? interpretation.steps.filter(step => !isCreatorFraming(step.label + " " + step.evidence)
      && !overlapsClassification(step.evidence)
      && !narrativeActivities.some(item => item.evidence.toLocaleLowerCase("en-US").includes(step.evidence.toLocaleLowerCase("en-US"))
        || step.evidence.toLocaleLowerCase("en-US").includes(item.evidence.toLocaleLowerCase("en-US"))))
      .map(step => ({ wording: step.label, evidence: step.evidence, required: true, order: step.start }))
    : [];
  const sourceActivities = [...narrativeActivities, ...recoveredSteps];
  const activities: QuestIdea["activities"] = [];
  const usedActivityKeys = new Set<string>();
  for (const [index, item] of sourceActivities.entries()) {
    const key = item.wording.toLocaleLowerCase("en-US").replace(/[^a-z0-9]+/g, " ").trim();
    if (!key || usedActivityKeys.has(key)) continue;
    usedActivityKeys.add(key);
    const recognized = interpretation.activities.find(candidate =>
      candidate.evidence.toLocaleLowerCase("en-US") === item.evidence.toLocaleLowerCase("en-US")
      || item.evidence.toLocaleLowerCase("en-US").includes(candidate.evidence.toLocaleLowerCase("en-US"))
      || candidate.evidence.toLocaleLowerCase("en-US").includes(item.evidence.toLocaleLowerCase("en-US")));
    const primitiveId = recognized?.primitiveId ?? null;
    const parameters: Record<string, string | number> = {};
    if (recognized?.object) parameters.subject = recognized.object;
    activities.push({
      id: "narrative-activity:" + index + ":" + item.order,
      wording: item.wording, evidence: item.evidence, primitiveId,
      required: item.required, order: item.order, parameters,
      status: primitiveId ? "recognized" : "unmapped"
    });
  }
  activities.sort((a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER));
  const unique = (values: string[]) => [...new Map(values.filter(Boolean).map(value => [
    value.toLocaleLowerCase("en-US").replace(/[^a-z0-9]+/g, " ").trim(), value
  ])).values()];
  const concepts = interpretation.concepts;
  const audience = unique([...narrative.audience, ...concepts.filter(x => x.kind === "audience").map(x => x.label)]);
  const subjects = unique(concepts.filter(x => x.kind === "subject").map(x => x.label));
  const places = unique([
    ...concepts.filter(x => x.kind === "place").map(x => x.label),
    ...(/\\b(?:our town|the town|around town)\\b/i.test(originalText) ? ["Our town"] : [])
  ]);
  const conditions = unique(concepts.filter(x => ["temporary", "time_window", "duration"].includes(x.kind)).map(x => x.label));
  const purpose = narrative.purpose || (originalText.match(/\b(?:try|explore|understand|learn|investigate|study)\b[^.!?]*/i)?.[0] ?? "Create an experience people can take part in.");
  const narrativeOptional = [
    ...narrative.roles, ...narrative.mechanics, ...narrative.future,
    ...narrative.possibilities, ...narrative.outcomes
  ];
  const overlapsOptionalClassification = (evidence: string) => narrativeOptional.some(candidate => {
    const a = candidate.evidence.toLocaleLowerCase("en-US");
    const b = evidence.toLocaleLowerCase("en-US");
    return a.includes(b) || b.includes(a);
  });
  const optionalSentences = originalText.split(/(?<=[.!?])\\s+/)
    .map(value => value.trim())
    .filter(value => /^(?:maybe|perhaps|we could|i could|it would be cool|it would be interesting|it might be nice)\\b/i.test(value))
    .filter(value => !overlapsOptionalClassification(value))
    .map(value => ({ wording: value, evidence: value }));
  const recoveredPossibilities = interpretation.possibilities
    .filter(item => !narrativeOptional.some(candidate => {
      const a = candidate.evidence.toLocaleLowerCase("en-US");
      const b = item.evidence.toLocaleLowerCase("en-US");
      return a.includes(b) || b.includes(a);
    }))
    .map(item => ({ wording: item.label, evidence: item.evidence }));
  return {
    source: { originalText },
    purpose: { statement: purpose, evidence: narrative.purpose ? [narrative.purpose] : [] },
    activities,
    roles: uniqueByWording(narrative.roles),
    mechanics: uniqueByWording(narrative.mechanics),
    future: uniqueByWording(narrative.future),
    participants: {
      audience,
      geographicScope: unique([...narrative.geographicScope, ...audience.filter(x => /different|multiple|many|several places|towns/i.test(x))]),
      participationConstraints: unique(narrative.participationConstraints)
    },
    context: { subjects, places, conditions, experienceRequirements: unique(narrative.experienceRequirements) },
    relationships: interpretation.relations.map(x => ({ from: x.subject, relation: x.relation, to: x.object, evidence: x.evidence })),
    possibilities: uniqueByWording([...narrative.possibilities, ...recoveredPossibilities, ...optionalSentences]),
    outcomes: uniqueByWording(narrative.outcomes).map(item => ({ ...item, optional: true })),
    uncertainties: activities.length === 0
      ? [{ wording: originalText, reason: "No participant activity could be separated confidently; the original wording is preserved." }]
      : []
  };
}

function uniqueByWording<T extends { wording: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter(item => {
    const key = item.wording.toLocaleLowerCase("en-US").replace(/[^a-z0-9]+/g, " ").trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
export function composeQuestIdea(idea: QuestIdea): CompositionNode[] {
  const activities=idea.activities.map(activity=>{
    const node:CompositionNode = activity.primitiveId
      ? createActivityNode(activity.primitiveId)
      : {id:activity.id,kind:"activity",parameters:{},children:[]};
    node.wording=activity.wording;
    node.evidence=activity.evidence;
    node.optional=!activity.required;
    node.intentId=activity.id;
    node.status=activity.status;
    if (activity.primitiveId && Object.keys(activity.parameters).length) {
      for (const [key,value] of Object.entries(activity.parameters)) node.parameters[key]=value;
    }
    return node;
  });
  const required=activities.filter(node=>!node.optional);
  const ordered=required.length>1 ? [Object.assign(createGroupNode("sequence"),{children:required})] : required;
  return [...ordered,...activities.filter(node=>node.optional)];
}
