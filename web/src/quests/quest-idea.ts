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
  const activities: QuestIdea["activities"] = [];
  const sourceActivities = narrative.activities.length
    ? [
        ...narrative.activities,
        ...interpretation.activities
          .filter(item => !/\b(?:create|make)\s+(?:a |an )?quest\b|\bhelp us\s+(?:explore|understand|learn)\b|\bexplore how\b|\bbuild(?: or repair)?\s+(?:a |the )?party\b/i.test(item.label + " " + item.evidence))
          .filter(item => !narrative.activities.some(candidate =>
            candidate.evidence.toLowerCase().includes(item.evidence.toLowerCase())
            || item.evidence.toLowerCase().includes(candidate.evidence.toLowerCase())))
          .map(item => ({ wording:item.label, evidence:item.evidence, required:!item.optional, order:item.start }))
      ]
    : interpretation.activities.map(item => ({ wording:item.label, evidence:item.evidence, required:!item.optional, order:item.start }));
  for (const [index,item] of sourceActivities.entries()) {
    const recognized = interpretation.activities.find(candidate =>
      candidate.evidence.toLowerCase() === item.evidence.toLowerCase()
      || item.evidence.toLowerCase().includes(candidate.evidence.toLowerCase())
      || candidate.evidence.toLowerCase().includes(item.evidence.toLowerCase()));
    const primitiveId = recognized?.primitiveId ?? null;
    const parameters: Record<string,string|number> = {};
    if (recognized?.object) parameters.subject = recognized.object;
    activities.push({
      id: "narrative-activity:" + index + ":" + item.order,
      wording:item.wording, evidence:item.evidence, primitiveId,
      required:item.required, order:item.order, parameters,
      status:primitiveId ? "recognized" : "unmapped"
    });
  }
  // Preserve simple, action-sized thoughts that the narrative pass did not yet classify.
  for (const step of interpretation.steps) {
    const represented = activities.some(item => item.evidence.toLowerCase().includes(step.evidence.toLowerCase())
      || step.evidence.toLowerCase().includes(item.evidence.toLowerCase()));
    const alreadyOptional = interpretation.possibilities.some(item => item.start < step.end && item.end > step.start);
    if (!represented && !alreadyOptional) activities.push({
      id:step.id, wording:step.label, evidence:step.evidence, primitiveId:null,
      required:true, order:step.start, parameters:{}, status:"unmapped"
    });
  }
  activities.sort((a,b)=>(a.order??Number.MAX_SAFE_INTEGER)-(b.order??Number.MAX_SAFE_INTEGER));
  const concepts=interpretation.concepts;
  const audience=unique([...concepts.filter(x=>x.kind==="audience").map(x=>x.label),...narrative.audience]);
  const subjects=unique(concepts.filter(x=>x.kind==="subject").map(x=>x.label));
  const places=unique([
    ...concepts.filter(x=>x.kind==="place").map(x=>x.label),
    ...(/\b(?:our town|the town|around town)\b/i.test(originalText)?["Our town"]:[])
  ]);
  const conditions=unique(concepts.filter(x=>["temporary","time_window","duration"].includes(x.kind)).map(x=>x.label));
  const possibilities=unique([...interpretation.possibilities.map(x=>x.label),...narrative.possibilities.map(x=>x.wording)])
    .map(wording=>({wording,evidence:wording}));
  const outcomes=unique([
    ...concepts.filter(x=>x.kind==="outcome").map(x=>x.label),
    ...narrative.outcomes.map(x=>x.wording)
  ]).map(wording=>({wording,evidence:wording,optional:true}));
  const purpose = narrative.purpose || (originalText.match(/\b(?:try|explore|understand|learn|investigate|study)\b[^.!?]*/i)?.[0] ?? "Create an experience people can take part in.");
  return {
    source:{originalText},
    purpose:{statement:purpose,evidence:narrative.purpose?[narrative.purpose]:[]},
    activities,
    roles:narrative.roles,
    mechanics:narrative.mechanics,
    future:narrative.future,
    participants:{
      audience,
      geographicScope:unique([...narrative.geographicScope,...audience.filter(x=>/different|multiple|many|several places|towns/i.test(x))]),
      participationConstraints:narrative.participationConstraints
    },
    context:{subjects,places,conditions,experienceRequirements:narrative.experienceRequirements},
    relationships:interpretation.relations.map(x=>({from:x.subject,relation:x.relation,to:x.object,evidence:x.evidence})),
    possibilities,
    outcomes,
    uncertainties:activities.length===0?[{wording:originalText,reason:"No participant activity could be separated confidently; the original wording is preserved."}]:[]
  };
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
