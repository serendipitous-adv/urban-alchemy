import type { GlasshouseRole } from "./glasshouse-engine";

export type GlasshouseMoment =
  | "briefing"
  | "uncertainty"
  | "proposal"
  | "disagreement"
  | "suspicion"
  | "deflection"
  | "alliance"
  | "commitment"
  | "success"
  | "failure"
  | "accusation"
  | "victory"
  | "defeat";

export type GlasshouseVoice = "procedural" | "understated" | "earnest" | "theatrical" | "contrarian";

export type GlasshouseDialogueContext = {
  moment: GlasshouseMoment;
  voice: GlasshouseVoice;
  role: GlasshouseRole;
  speaker: string;
  target?: string;
  operation: number;
  seed: number;
};

const LINES: Record<GlasshouseMoment, Partial<Record<GlasshouseVoice, readonly string[]>>> = {
  briefing: {
    procedural: ["Welcome to the Glasshouse. Please keep all panic within the designated areas.", "Four gates. One crew. Several opportunities to make this unnecessarily personal."],
    understated: ["This seems manageable. Historically, that has not helped.", "I have read the briefing. I regret to report that it contains information."],
    earnest: ["We can do this if we listen to each other. A radical proposal, I know."],
    theatrical: ["At last, a room full of people who may betray me for a measurable outcome."],
    contrarian: ["Before we begin, I would like to object to the premise of doors."]
  },
  uncertainty: {
    procedural: ["The available evidence is incomplete. The confidence level is decorative.", "I recommend we distinguish between a fact and something said confidently."],
    understated: ["I am not sure. I find that refreshing.", "We have several theories. Most of them are wearing shoes."],
    earnest: ["Let's compare what we know before we decide what it means."],
    theatrical: ["The truth is in this room. It may be hiding behind someone with excellent posture."],
    contrarian: ["What if the obvious answer is obvious because it is wrong? Just checking."]
  },
  proposal: {
    procedural: ["I propose we test the sequence rather than conduct a referendum on vibes.", "This plan has the advantage of being a plan."],
    understated: ["I have an idea. It is not exciting, but neither is a fire."],
    earnest: ["I think we have enough to make a careful choice together."],
    theatrical: ["I submit a theory to the court of people who have not earned robes."],
    contrarian: ["I support the second-best idea, assuming someone has proposed one."]
  },
  disagreement: {
    procedural: ["That conclusion does not follow from the information provided. It does, however, arrive confidently."],
    understated: ["I disagree. Quietly, but with commitment.", "That is one way to interpret the facts. It is not the way I would choose."],
    earnest: ["I hear you. I still think we should check the clue again."],
    theatrical: ["A bold position. The evidence has declined to endorse it."],
    contrarian: ["I was about to agree, but the room seemed too comfortable."]
  },
  suspicion: {
    procedural: ["Your account contains a discrepancy. Please enjoy this opportunity to clarify it."],
    understated: ["I am beginning to have questions about you. Mostly administrative ones."],
    earnest: ["I don't want to accuse anyone without a reason. I do have a reason."],
    theatrical: ["You have the air of a person who knows exactly where the exits are."],
    contrarian: ["I trust you least when you sound most reassuring."]
  },
  deflection: {
    procedural: ["That is outside the scope of the current allegation. Conveniently.", "I will address the question after we have finished discussing why it was asked."],
    understated: ["Interesting question. I have decided not to answer it.", "I would rather not speculate about my own innocence."],
    earnest: ["I understand why that looks strange. I can explain what I actually know."],
    theatrical: ["Must every mystery be solved immediately? Some of us have a reputation to maintain."],
    contrarian: ["The real question is why everyone is asking me questions."]
  },
  alliance: {
    procedural: ["I suggest we share our clues. Secret cooperation is still cooperation, technically."],
    understated: ["You seem reasonable. This is not a compliment I give lightly."],
    earnest: ["I think we can help each other make sense of this."],
    theatrical: ["A temporary alliance. Let us not embroider it on anything."],
    contrarian: ["I will work with you, mostly because everyone else is making it difficult."]
  },
  commitment: {
    procedural: ["Submission recorded. The system will now ignore our feelings."],
    understated: ["I have committed. There is no need to make it a moment."],
    earnest: ["I've made my choice. I hope I've understood everyone correctly."],
    theatrical: ["The decision is made. History may now misinterpret it."],
    contrarian: ["I have submitted. I reserve the right to be disappointed."]
  },
  success: {
    procedural: ["Gate opened. The procedure has briefly justified itself."],
    understated: ["Well. That worked. Let's not frighten it by celebrating."],
    earnest: ["Good work, everyone. We actually listened."],
    theatrical: ["The gate yields. I accept this development on behalf of competence."],
    contrarian: ["We succeeded. I will be reviewing the process for flaws."]
  },
  failure: {
    procedural: ["Gate remains sealed. The system appreciates your participation."],
    understated: ["That did not work. We have learned something, presumably."],
    earnest: ["We missed it. Let's work out where our information diverged."],
    theatrical: ["The gate refuses us. Frankly, it has made its position clear."],
    contrarian: ["I said we should check again. I did not say I was right."]
  },
  accusation: {
    procedural: ["I am assigning responsibility based on evidence, not on who has the loudest punctuation."],
    understated: ["I have a suspicion. It has become difficult to ignore."],
    earnest: ["I think someone is deliberately steering us away from the answer."],
    theatrical: ["One of us is lying. Several of us are doing it with remarkable posture."],
    contrarian: ["I accuse the person least likely to expect me to accuse them. For now."]
  },
  victory: {
    procedural: ["Operators have secured the required gates. Please collect your dignity at the exit."],
    understated: ["We won. That is probably enough excitement for today."],
    earnest: ["We did it together. Even the difficult conversations mattered."],
    theatrical: ["Victory. A rare and tasteful interruption to the usual proceedings."],
    contrarian: ["We won. I remain unconvinced that this was the best possible outcome."]
  },
  defeat: {
    procedural: ["Infiltrators prevail. The review committee has been dissolved for unrelated reasons."],
    understated: ["They got us. I would like to be left out of the postmortem."],
    earnest: ["We lost, but we can still learn how the information was turned against us."],
    theatrical: ["Betrayal has won the day. It was, regrettably, well organised."],
    contrarian: ["The infiltrators won. I had concerns about the team structure."]
  }
};

export function selectGlasshouseDialogue(context: GlasshouseDialogueContext): string {
  const bank = LINES[context.moment]?.[context.voice] ?? LINES[context.moment]?.understated ?? [];
  if (!bank.length) throw new RangeError("No dialogue is authored for this moment.");
  const safeSeed = Number.isFinite(context.seed) ? Math.trunc(context.seed) : 0;
  const index = Math.abs((safeSeed + context.operation * 31 + context.role.length * 17 + context.speaker.length * 13) % bank.length);
  const line = bank[index];
  return line.replaceAll("{speaker}", context.speaker).replaceAll("{target}", context.target ?? "the team");
}

export function glasshouseDialogueVoices(): readonly GlasshouseVoice[] {
  return ["procedural", "understated", "earnest", "theatrical", "contrarian"];
}
