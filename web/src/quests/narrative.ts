export type QuestNarrative = {
  activities: { wording: string; evidence: string; required: boolean; order: number }[];
  roles: { wording: string; evidence: string; optional: boolean }[];
  mechanics: { wording: string; evidence: string }[];
  future: { wording: string; evidence: string }[];
  audience: string[];
  geographicScope: string[];
  participationConstraints: string[];
  experienceRequirements: string[];
  purpose: string;
  possibilities: { wording: string; evidence: string }[];
  outcomes: { wording: string; evidence: string }[];
};

const ACTION = String.raw`(?:organiz(?:e|es|ing)|organis(?:e|es|ing)|bring(?:s|ing)?|set\s+up|invit(?:e|es|ing)|explor(?:e|es|ing)|discover(?:s|ing)?|find(?:s|ing)?|complet(?:e|es|ing)|do(?:es|ing)?|visit(?:s|ing)?|walk(?:s|ing)?|listen(?:s|ing)?|describ(?:e|es|ing)|say(?:s|ing)?|notic(?:e|es|ing)|observ(?:e|es|ing)|compar(?:e|es|ing)|document(?:s|ing)?|navigat(?:e|es|ing)|help(?:s|ing)?|build(?:s|ing)?|make(?:s|ing)?|creat(?:e|es|ing)|draw(?:s|ing)?|climb(?:s|ing)?|leav(?:e|ing)|write(?:s|ing)?|collect(?:s|ing)?|interview(?:s|ing)?|photograph(?:s|ing)?|share(?:s|ing)?|play(?:s|ing)?|earn(?:s|ing)?|level(?:s|ing)?|unlock(?:s|ing)?|join(?:s|ing)?|gather(?:s|ing)?|plant(?:s|ing)?|clean(?:s|ing)?|repair(?:s|ing)?|take(?:s|ing)?|hide(?:s|ing)?|solv(?:e|es|ing)|ask(?:s|ing)?)`;

const clean = (value: string) => value.trim().replace(/^[,;:\s]+|[,;:\s]+$/g, "").replace(/\s+/g, " ");
const unique = (values: string[]) => [...new Set(values.filter(Boolean))];

function splitSentences(text: string): { text: string; start: number }[] {
  const result: { text: string; start: number }[] = [];
  const re = /[^.!?]+[.!?]?/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const value = match[0].trim();
    if (value) result.push({ text: value, start: match.index + match[0].indexOf(value) });
  }
  return result;
}

function splitVerbClauses(sentence: string): string[] {
  const subject = String.raw`(?:(?:we|they|people|players|participants|everyone|someone|anyone|one person|someone else|a small party of people|a small group of people|the party)\s+(?:(?:can|could|might|should|will)\s+)?)?`;
  const boundary = new RegExp(String.raw`,\s*(?:(?:and|then)\s+)?(?=${subject}${ACTION}\b)|\s+(?:and|then)\s+(?=${subject}${ACTION}\b)|\s+and\s+(?=(?:have|let|allow)\s+(?:people|participants|players|everyone|the group)\b)`, "i");
  const whereBoundary = /\bwhere\s+(?=(?:people|someone|anyone)\s+can\s+)/i;
  return sentence.split(boundary).flatMap(part => part.split(whereBoundary)).map(clean).filter(Boolean);
}
function actionPhrase(clause: string): string {
  return clean(clause
    .replace(/^(?:then\s+)?(?:i|we|they|you|people|players|participants|everyone|someone|anyone)\s+(?:would like|want|hope|plan|need|can|could|might|should|will|to)\s+/i, "")
    .replace(/^(?:people|participants|players)\s+(?:in|from)\s+(?:different|multiple|many|several)\s+(?:places|towns|cities|countries|regions)\s+/i, "")
    .replace(/^(?:a small group of people|a small party of people|the party|people|players|participants|everyone|someone|anyone|one person|someone else)\s+(?:(?:can|could|might|should|will)\s+)?/i, "")
    .replace(/^(?:to)\s+/i, ""));
}

function isActionClause(clause: string): boolean {
  const value = actionPhrase(clause);
  return new RegExp(String.raw`^${ACTION}\b`, "i").test(value);
}

function labelAction(clause: string): string {
  const value = actionPhrase(clause);
  const conjugations: [RegExp,string][] = [
    [/^explores\b/i,"Explore"],[/^discovers\b/i,"Discover"],[/^completes\b/i,"Complete"],
    [/^listens\b/i,"Listen"],[/^describes\b/i,"Describe"],[/^notices\b/i,"Notice"],
    [/^compares\b/i,"Compare"],[/^documents\b/i,"Document"],[/^navigates\b/i,"Navigate"],
    [/^helps\b/i,"Help"],[/^visits\b/i,"Visit"],[/^finds\b/i,"Finds"],[/^earns\b/i,"Earn"]
  ];
  for (const [pattern,replacement] of conjugations) if (pattern.test(value)) return value.replace(pattern,replacement);
  return value.charAt(0).toUpperCase()+value.slice(1);
}

function extractListAfter(text: string, pattern: RegExp): string[] {
  const match = text.match(pattern);
  return match ? [clean(match[1])] : [];
}

export function analyzeQuestNarrative(originalText: string): QuestNarrative {
  const sentences = splitSentences(originalText);
  const activities: QuestNarrative["activities"] = [];
  const roles: QuestNarrative["roles"] = [];
  const mechanics: QuestNarrative["mechanics"] = [];
  const future: QuestNarrative["future"] = [];
  const possibilities: QuestNarrative["possibilities"] = [];
  const outcomes: QuestNarrative["outcomes"] = [];
  const participationConstraints: string[] = [];
  const experienceRequirements: string[] = [];
  const audience: string[] = [];
  const geographicScope: string[] = [];

  let order = 0;
  for (const sentence of sentences) {
    const raw = sentence.text;
    const lower = raw.toLowerCase();
    const optional = /^(?:maybe|perhaps|we could|i could|it would be cool|it would be interesting|it might be nice)/i.test(raw.trim());
    const isFuture = /\b(?:eventually|someday|in the future|over time|one day|could eventually)\b/i.test(raw);
    const isRoleSentence = /\b(?:one person|someone else|one player|another player|a role|roles)\b/i.test(raw);
    const isRewardSentence = /\b(?:earn|gain|score)\s+(?:points?|xp|experience|rewards?)\b/i.test(raw);
    const isPurposeOnly = /\b(?:help us|help me)\s+(?:explore|understand|learn|investigate|study)\b/i.test(raw) && !/\bparticipants?\b/i.test(raw);

    if (/\b(?:actual adventure|not a boring|welcoming|fun and|playful)\b/i.test(lower)) {
      experienceRequirements.push(clean(raw));
      continue;
    }
    if (/\b(?:play|participate|take part)\s+(?:by themselves|alone|individually)\b/i.test(raw) && /\b(?:teams?|groups?)\b/i.test(raw)) {
      participationConstraints.push(clean(raw));
      const people = raw.match(/\b(?:people|participants|players|everyone)\b/i);
      if (people) audience.push(people[0].replace(/^./, c => c.toUpperCase()));
      continue;
    }
    if (/\b(?:accessible|no scientific background|never played|new to|beginner|no experience|should feel|shouldn't feel|should not feel|nobody should feel|not a test|not taking a test)\b/i.test(lower)) {
      participationConstraints.push(clean(raw));
      continue;
    }
    if (isRewardSentence && !isRoleSentence) {
      mechanics.push({ wording: clean(raw), evidence: raw });
      const reward = raw.match(/\b(?:earn|gain|score)\s+([^,.!?]+?)(?:\s+for\s+|[,.!?]|$)/i);
      if (reward) mechanics[mechanics.length-1].wording = "Earn " + clean(reward[1]);
      continue;
    }
    if (isFuture) {
      future.push({ wording: clean(raw), evidence: raw });
      continue;
    }
    if (isRoleSentence) {
      const rolePattern = new RegExp(String.raw`\b(?:one person|someone else|one player|another player)\s+(?:(?:can|could|might|should|will)\s+)?(${ACTION})\b`, "gi");
      let roleMatch: RegExpExecArray | null;
      while ((roleMatch = rolePattern.exec(raw)) !== null) {
        const evidence = raw.slice(roleMatch.index).split(/[,;.!?]/)[0];
        roles.push({ wording: labelAction(roleMatch[1]), evidence: clean(evidence), optional: optional || /\b(?:maybe|perhaps)\b/i.test(raw) });
      }
      const reward = raw.match(/\b(?:earn|gain|score)\s+(?:points?|xp|experience|rewards?)\b[^,.!?]*/i);
      if (reward) mechanics.push({ wording: clean(reward[0]).replace(/^earn/i, "Earn"), evidence: clean(reward[0]) });
      continue;
    }
    if (isPurposeOnly) {
      outcomes.push({ wording: clean(raw), evidence: raw });
      continue;
    }

    let body = raw
      .replace(/^\s*(?:i'd like to create a quest where|i would like to create a quest where|i want to create a quest where|i'd like to make a quest where|i want a quest where|create a quest where|i'd like participants?\b[^,]*?\bto\s+|participants?\b[^,]*?\bto\s+)/i, "")
      .replace(/^\s*(?:then\s+)?(?:i|we|they|people|players|participants)\s+(?:want|would like|hope|plan|need)\s+to\s+/i, "")
      .trim();

    if (/\b(?:different|multiple|many|several)\s+(?:places|towns|cities|countries|regions)\b/i.test(raw)) {
      geographicScope.push((raw.match(/(?:from|in)\s+((?:different|multiple|many|several)\s+(?:places|towns|cities|countries|regions))/i)?.[1] ?? "Multiple places"));
    }
    if (/\b(?:people|participants|players|everyone|a small party|a group)\b/i.test(raw)) {
      const who = raw.match(/\b(a small party of people|a small party|a group of people|participants|players|people|everyone)\b/i);
      if (who) audience.push(who[1].replace(/^./, c=>c.toUpperCase()));
    }

    if (/\bcompare\s+responses?\b/i.test(raw)) {
      outcomes.push({ wording: clean(raw), evidence: raw });
      continue;
    }
    if (optional || /\bmaybe\b/i.test(raw)) {
      // Optional role clauses are handled above; remaining optional ideas stay possibilities.
      possibilities.push({ wording: clean(raw), evidence: raw });
      continue;
    }

    if (/\b(?:collect|gather)\s+(?:the )?(?:responses|answers|contributions)\b/i.test(raw) || /\b(?:exhibit|map|gallery|archive)\b/i.test(raw)) {
      outcomes.push({ wording: clean(raw), evidence: raw });
    }

    const clauses = splitVerbClauses(body);
    for (const clause of clauses) {
      if (!isActionClause(clause)) continue;
      const value = labelAction(clause);
      if (/^(?:create|make|build)\s+(?:a |an )?(?:quest|game|platform)\b/i.test(value)) continue;
      if (/^(?:help us|help me)\b/i.test(value)) continue;
      if (/\b(?:earn points|gain xp|level up|unlock)\b/i.test(value)) {
        mechanics.push({ wording: value, evidence: clause });
        continue;
      }
      activities.push({ wording: value, evidence: clause, required: true, order: sentence.start + Math.max(0, raw.indexOf(clause)) + order++ });
    }
    // Capture delegated infinitives such as “have people work together to find them”.
    // Preserve the grammatical actor in evidence for semantic actor assignment.
    const delegated = raw.match(new RegExp(String.raw`\b(?:have|let|allow)\s+(people|participants|players|everyone|the group)\b[^.!?]*?\bto\s+(${ACTION})\s+([^,.!?]*)`, "i"));
    if (delegated) {
      const wording = clean(delegated[2] + (delegated[3] ? " " + delegated[3] : ""));
      const key = wording.toLocaleLowerCase("en-US");
      if (!activities.some(item => item.wording.toLocaleLowerCase("en-US") === key)) {
        activities.push({ wording: wording.charAt(0).toUpperCase() + wording.slice(1), evidence: clean(delegated[0]), required: true, order: sentence.start + raw.indexOf(delegated[0]) + order++ });
      }
    }
  }

  const purpose = outcomes.find(item => /help us|help me|understand|explore how|learn how/i.test(item.wording))?.wording
    ?? (originalText.match(/\b(?:explore|understand|learn|investigate|study)\s+how\b[^.!?]*/i)?.[0] ?? "");
  const exhibit = originalText.match(/\b(?:public |interactive )?(?:exhibit|map|gallery|archive)\b[^.!?]*/i);
  if (exhibit && !possibilities.some(item => item.evidence.toLowerCase().includes(exhibit[0].toLowerCase())) && !outcomes.some(item => item.wording.toLowerCase().includes(exhibit[0].toLowerCase()))) {
    outcomes.push({ wording: clean(exhibit[0]), evidence: exhibit[0] });
  }

  return {
    activities: activities.sort((a,b)=>a.order-b.order),
    roles, mechanics, future, audience: unique(audience), geographicScope: unique(geographicScope),
    participationConstraints: unique(participationConstraints), experienceRequirements: unique(experienceRequirements),
    purpose, possibilities, outcomes
  };
}
