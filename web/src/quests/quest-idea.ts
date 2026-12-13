import { interpretQuestIntent, type QuestIntentInterpretation } from "./intent";
import { createActivityNode, createGroupNode, type CompositionNode } from "./composition";

export type QuestIdea = {
  source: { originalText: string };
  purpose: { statement: string; evidence: string[] };
  activities: {
    id: string; wording: string; evidence: string; primitiveId: string | null;
    required: boolean; order: number | null; parameters: Record<string, string | number>;
    status: "recognized" | "unmapped";
  }[];
  participants: { audience: string[]; geographicScope: string[]; participationConstraints: string[] };
  context: { subjects: string[]; places: string[]; conditions: string[]; experienceRequirements: string[] };
  relationships: { from: string; relation: string; to: string; evidence: string }[];
  possibilities: { wording: string; evidence: string }[];
  outcomes: { wording: string; evidence: string; optional: boolean }[];
  uncertainties: { wording: string; reason: string }[];
};

function unique(values: string[]): string[] { return [...new Set(values.filter(Boolean))]; }
export function buildQuestIdea(originalText: string, interpretation: QuestIntentInterpretation = interpretQuestIntent(originalText)): QuestIdea {
  const activities: QuestIdea["activities"] = [];
  for (const item of interpretation.activities) {
    const parameters: Record<string,string|number> = {};
    if (item.object) parameters.subject = item.object;
    activities.push({
      id:item.id, wording:item.label, evidence:item.evidence, primitiveId:item.primitiveId,
      required:!item.optional, order:item.start, parameters, status:"recognized"
    });
  }
  // Preserve action-sized thoughts that the primitive matcher did not map. Do not collapse by primitive ID.
  for (const step of interpretation.steps) {
    const represented = activities.some(item => {
      const known = interpretation.activities.find(activity=>activity.id===item.id);
      return known && step.start < known.end && step.end > known.start;
    });
    if (!represented) activities.push({
      id:step.id, wording:step.label, evidence:step.evidence, primitiveId:null,
      required:true, order:step.start, parameters:{}, status:"unmapped"
    });
  }
  activities.sort((a,b)=>(a.order??Number.MAX_SAFE_INTEGER)-(b.order??Number.MAX_SAFE_INTEGER));
  const concepts=interpretation.concepts;
  const audience=unique(concepts.filter(x=>x.kind==="audience").map(x=>x.label));
  const subjects=unique(concepts.filter(x=>x.kind==="subject").map(x=>x.label));
  const places=unique(concepts.filter(x=>x.kind==="place").map(x=>x.label));
  const conditions=unique(concepts.filter(x=>["temporary","time_window","duration"].includes(x.kind)).map(x=>x.label));
  const outcomes=concepts.filter(x=>x.kind==="outcome").map(x=>({wording:x.label,evidence:x.evidence,optional:true}));
  return {
    source:{originalText},
    purpose:{statement:originalText,evidence:[originalText]},
    activities,
    participants:{audience,geographicScope:unique(audience.filter(x=>/different|multiple|many|several towns/i.test(x))),participationConstraints:[]},
    context:{subjects,places,conditions,experienceRequirements:[]},
    relationships:interpretation.relations.map(x=>({from:x.subject,relation:x.relation,to:x.object,evidence:x.evidence})),
    possibilities:interpretation.possibilities.map(x=>({wording:x.label,evidence:x.evidence})),
    outcomes,
    uncertainties:interpretation.needsClarification?[{wording:originalText,reason:"No participant activity was confidently separated from the original idea."}]:[]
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
