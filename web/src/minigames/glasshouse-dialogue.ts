import type { GlasshouseRole } from "./glasshouse-engine";

export type GlasshouseMoment =
  | "briefing" | "uncertainty" | "proposal" | "disagreement" | "suspicion"
  | "deflection" | "alliance" | "commitment" | "success" | "failure"
  | "accusation" | "victory" | "defeat";

export type GlasshouseVoice = "procedural" | "understated" | "earnest" | "theatrical" | "contrarian";

export type GlasshouseDialogueContext = {
  moment: GlasshouseMoment;
  voice: GlasshouseVoice;
  role: GlasshouseRole;
  speaker: string;
  avatar?: string;
  target?: string;
  operation: number;
  seed: number;
};

// Spoken lines only. Every entry must work aloud without a narrator or visual punchline.
// Keep the joke in the line; never sacrifice clarity in an actual rules instruction.
const LINES: Record<GlasshouseMoment, Record<GlasshouseVoice, readonly string[]>> = {
  briefing: {
    procedural: ["Welcome to the Glasshouse. Please place all personal vendettas in the overhead compartment. They will not fit, but policy requires the attempt.", "Four gates, one team, and a security system with the emotional range of a parking meter."],
    understated: ["I was told this would be a team-building exercise. I see the team has been built incorrectly.", "Good news: we are all in this together. Bad news: I have met all of you."],
    earnest: ["I believe in this team. I also believe in checking the exits, but let's not make that the headline.", "Let's stay calm, share what we know, and avoid making any new enemies before lunch."],
    theatrical: ["At last, a room where betrayal is not merely tolerated but apparently on the agenda.", "I have prepared a speech for our victory. It is mostly an apology to the people who trusted me."],
    contrarian: ["Before we start, I would like to challenge the assumption that a locked door is a problem worth solving.", "I don't want to alarm anyone, but the welcome message has the tone of a hostage note."]
  },
  uncertainty: {
    procedural: ["Our evidence is inconclusive. The confidence with which it was delivered is not admissible.", "Three theories, no proof, and six people speaking as if the minutes are being notarised."],
    understated: ["I am uncertain. It's nice to finally be in a room where that isn't a personality flaw.", "I have narrowed it down to everyone, including myself. Progress."],
    earnest: ["I want to be fair, so I'll wait for more evidence before deciding who is lying. I have a shortlist, obviously.", "Let's compare clues before we panic. Panic is much more effective once it's properly informed."],
    theatrical: ["The truth is among us, wearing a borrowed face and, I suspect, an expensive coat.", "I can feel the answer approaching. Or that's the air conditioning. Either way, ominous."],
    contrarian: ["What if the clue means exactly what it says? Nobody has tried that, presumably.", "I distrust any theory that makes this group look competent."]
  },
  proposal: {
    procedural: ["I propose we use the information we have, rather than the information we wish we'd been given by a more competent universe.", "My proposal is simple: listen, compare, decide. I appreciate that this is an ambitious three-part programme."],
    understated: ["I have a plan. It has two weaknesses: me, and the part where it needs your cooperation.", "Here's my suggestion. If it works, it was strategy. If not, I was brainstorming."],
    earnest: ["I think we can solve this together. I know that sounds optimistic. I have reviewed the evidence and remain unwell.", "Let's put our clues on the table. Metaphorically. The table has been through enough."],
    theatrical: ["I offer a solution of breathtaking elegance, provided nobody asks me to explain the middle part.", "I have a theory. It is beautiful, fragile, and should not be exposed to follow-up questions."],
    contrarian: ["I suggest we do the opposite of the last suggestion. Not because it's better. Because the last suggestion looked pleased with itself.", "I have a counterproposal, mostly because the word proposal was already in use."]
  },
  disagreement: {
    procedural: ["That conclusion has outrun its evidence. We should ask it to return and collect its luggage.", "I respectfully disagree. The respect is genuine; the disagreement has paperwork."],
    understated: ["I disagree, but I don't want this to become the most interesting thing about me.", "That's a compelling argument. It would be stronger if it were true."],
    earnest: ["I hear what you're saying. I just don't think the facts have agreed to it yet.", "I don't think you're lying. I think you're doing something much more dangerous: guessing."],
    theatrical: ["A magnificent argument. Unfortunately, the facts have requested separate seating.", "I admire your confidence. It has clearly never been introduced to doubt."],
    contrarian: ["I was going to agree, but you made it sound like a group activity.", "I object to the conclusion, the route taken to reach it, and the little smile at the end."]
  },
  suspicion: {
    procedural: ["Your story has developed a small discrepancy. It is now the largest thing in the room.", "I would like to place you under observation. We have no budget, so this will involve eye contact."],
    understated: ["I don't trust you. I don't trust me either, but I have the advantage of knowing what I did.", "You have the calm of someone who has already rehearsed the explanation."],
    earnest: ["I want to believe you. Unfortunately, wanting things has never been a reliable security protocol.", "Something in your account doesn't add up. I would show you the maths, but I don't want to embarrass the numbers."],
    theatrical: ["You stand accused by the court of my increasingly specific imagination.", "Your innocence is fascinating. It has the texture of a very expensive lie."],
    contrarian: ["I suspect you because everyone else has started suspecting you. I am not immune to peer pressure; I am simply selective."]
  },
  deflection: {
    procedural: ["I will answer that question once it has been submitted in a less hostile font.", "That allegation is outside my remit. My remit, for clarity, is being right."],
    understated: ["I can account for every decision I've made. I would prefer not to do it in front of witnesses.", "I decline to answer on the grounds that the answer would be inconvenient and probably quoted."],
    earnest: ["I understand why it looks suspicious. I also understand why the sun looks like it's following the car. Appearances are complicated.", "I am not avoiding the question. I am taking the scenic route around it."],
    theatrical: ["Must I defend myself every time I am interesting?", "I have been misunderstood by better-dressed people than you."],
    contrarian: ["The question is not why I look guilty. The question is why guilt has such a narrow definition.", "I would answer, but I don't want to encourage this line of inquiry. It has become very confident."]
  },
  alliance: {
    procedural: ["I propose a temporary information-sharing arrangement. Trust is optional; documentation is mandatory.", "Let us cooperate. If this goes badly, we can each remember it differently."],
    understated: ["You seem trustworthy. I realise that's a terrible thing to say in this room.", "I'll share my clue with you. Please try not to make me regret having a social instinct."],
    earnest: ["I think we're better together. Which is inconvenient, because I was enjoying being right alone.", "Let's work together. We can be suspicious of each other after we've survived."],
    theatrical: ["A pact between us. No blood oath; the carpet is already difficult to clean.", "I offer you my trust, which is less valuable than it sounds and considerably harder to return."],
    contrarian: ["I'll ally with you. Not because I trust you, but because I dislike the alternatives more.", "We should form a coalition. It will collapse shortly after the snacks, like all great institutions."]
  },
  commitment: {
    procedural: ["My sequence is submitted. I would like the record to show that I was calm in a deeply unhelpful way.", "The choice is final. Unlike my confidence, which remains under review."],
    understated: ["I've made my decision. I am now emotionally unavailable for feedback.", "Submitted. If it works, I knew. If it doesn't, the interface misunderstood me."],
    earnest: ["I've committed to my answer. I hope it's right, because I have spent my entire supply of certainty.", "That's my choice. I stand by it, at a respectful distance."],
    theatrical: ["The die is cast. It has landed on something embarrassing.", "I commit this answer to history, where it will be used against me."],
    contrarian: ["I've submitted. I would like to thank everyone whose advice I ignored, especially the correct people.", "Decision made. Further discussion can take place in the museum of things I no longer care about."]
  },
  success: {
    procedural: ["Gate opened. Please refrain from interpreting this as evidence that the process is sound.", "The system has accepted our answer. We will not be telling it how surprised we are."],
    understated: ["Well, that worked. Let's all pretend we expected that.", "Success. I had prepared a much longer face for failure."],
    earnest: ["We did it. Look at us, briefly resembling a functioning organisation.", "That was teamwork. I apologise to everyone who had to experience it."],
    theatrical: ["The gate opens. At last, a machine recognises greatness, or at least a majority vote.", "A triumph. Please hold your applause until we've checked whether it was a trap."],
    contrarian: ["We succeeded. I have several objections, but they can wait until after the celebration.", "Correct answer. Suspicious. I would like to investigate whoever made it."]
  },
  failure: {
    procedural: ["Gate remains sealed. The system has reviewed our contribution and chosen silence.", "The operation failed. A full report will be issued once we have agreed on a scapegoat."],
    understated: ["That went badly. Not catastrophically, which is a standard we have apparently lowered.", "We failed. I would point to the person responsible, but apparently we are all holding the same pen."],
    earnest: ["We missed it. Let's learn from this, preferably before the next expensive mistake.", "It's all right. Nobody is perfect. Some of us are making a spirited attempt to disprove that."],
    theatrical: ["The gate has rejected us. I, too, have rejected us, but with more feeling.", "A devastating setback. I shall require a chair and a more supportive group."],
    contrarian: ["I said this might happen. I also said several other things, so let's not make a ceremony of it.", "Failure is a learning opportunity. I have learned that I should stop volunteering."]
  },
  accusation: {
    procedural: ["I am naming a suspect. This is not a conviction; it is an administrative inconvenience with a face.", "My accusation is evidence-based. The evidence is mostly that you keep saying 'trust me'."],
    understated: ["I think you're the infiltrator. I would be more certain, but then I'd have to be responsible.", "I'm not saying you're lying. I'm saying the truth seems to be taking a different route."],
    earnest: ["I don't want to accuse you unfairly. So please understand how much work you've put into making this difficult.", "I think someone is steering us wrong. And I don't think the steering is accidental."],
    theatrical: ["I accuse you, with all the dignity available to a person who has no proof and a very strong feeling.", "Your honour, the defendant is suspiciously comfortable being the defendant."],
    contrarian: ["I accuse the person who looks least accused. It's a strategy. A bad one, but a strategy.", "My suspect is you. My evidence is circumstantial, but my disappointment is absolute."]
  },
  victory: {
    procedural: ["Operators win. The review board will now determine whether this was competence or a clerical error.", "We have prevailed. Please return all borrowed trust to its original owner."],
    understated: ["We won. Please don't let this become the standard by which I am expected to behave.", "Victory. A lovely outcome. I hope it doesn't encourage us."],
    earnest: ["We won together. I would hug you all, but I have seen the way some of you handle evidence.", "We made it. I am proud of us, which is new and frankly a little unsettling."],
    theatrical: ["Victory is ours. I shall be unbearable for at least the next several minutes.", "We have triumphed. Let the record show I was magnificent in ways nobody can verify."],
    contrarian: ["We won. I had a different plan, but I'm willing to accept this embarrassing success.", "A win for the team. I would like to appeal on the grounds that I was right about something else."]
  },
  defeat: {
    procedural: ["Infiltrators win. The post-incident review has been replaced by a tasteful silence.", "The operation is lost. Please direct all complaints to the person who suggested trusting everyone."],
    understated: ["They got us. I would like to leave before anyone starts saying 'lessons learned'.", "Defeat. I had hoped to be wrong about this in a more private setting."],
    earnest: ["We lost, but at least we know what to look for next time. Assuming there is a next time. I would like a vote.", "They outplayed us. I respect that, in the same way I respect a wasp for its commitment."],
    theatrical: ["The infiltrators prevail. I shall remember this betrayal with the intensity of a minor inconvenience.", "We have been undone by treachery. And possibly poor listening. Mostly treachery, obviously."],
    contrarian: ["The infiltrators win. I would like to congratulate them, but that would make this feel official.", "We lost. I blame the process, the room, and one person whose name I will not say until later."]
  }
};


export type GlasshouseOperationBriefing = { title: string; objective: string; pressure: string; opened: string; sealed: string };

const OPERATION_BRIEFINGS: readonly GlasshouseOperationBriefing[] = [
  { title: "THE INTAKE", objective: "Establish a clean route through the outer checkpoint.", pressure: "The Glasshouse is measuring how quickly this crew turns uncertainty into consensus.", opened: "The outer checkpoint yields. The crew has earned access, not trust.", sealed: "The checkpoint stays shut. Someone has learned how easily this crew can be steered." },
  { title: "THE ARCHIVE", objective: "Recover the route key before the records are rewritten.", pressure: "The evidence is now contested. A confident story is not the same thing as a true one.", opened: "The archive unlocks. The crew has preserved a piece of the original record.", sealed: "The archive remains sealed. The missing record may now be part of the opposition's story." },
  { title: "THE MIRROR", objective: "Cross-check the crew's account against the hidden control pattern.", pressure: "The Glasshouse is reflecting the crew's own claims back at them. Contradictions matter.", opened: "The mirror gate opens. At least one version of events survived scrutiny.", sealed: "The mirror holds. The crew's competing accounts have become a weapon against it." },
  { title: "THE CORE", objective: "Make the final commitment and reach the system's heart.", pressure: "There is no next gate. Every alliance, bluff, and correction has led to this decision.", opened: "The core is exposed. The crew's final consensus held.", sealed: "The core remains beyond reach. The Glasshouse keeps its secrets." }
];

export function glasshouseOperationBriefing(operation: number): GlasshouseOperationBriefing {
  if (!Number.isInteger(operation) || operation < 0 || operation >= OPERATION_BRIEFINGS.length) {
    throw new RangeError("Glasshouse operation must be between 0 and 3.");
  }
  return OPERATION_BRIEFINGS[operation];
}

const EMOJI_LINES: Record<string, readonly string[]> = {
  "🗂️": ["I have filed the evidence under 'concerning'. The folder is now load-bearing.", "I brought a filing system. It has already requested a transfer."],
  "🫥": ["I prefer to remain neutral. It is easier to deny having been involved.", "I have nothing to add. This is usually when people become interested in me."],
  "🌼": ["I am trying to keep this a positive space. The space has declined.", "I brought optimism. It is in the little pot by the emergency exit."],
  "🎩": ["I assure you, the situation is entirely under control. The control is decorative.", "I would reveal my master plan, but the hat has sworn me to secrecy."],
  "🧐": ["I have examined the facts. They appear to have been handled by amateurs.", "I am not jumping to conclusions. I am approaching them with a clipboard."],
  "🧷": ["I am holding this group together with one small pin and a frankly unreasonable amount of concern.", "Everyone remain attached to the facts. I cannot keep replacing the group."],
  "🪨": ["I am keeping an open mind. It is mostly empty, but structurally sound.", "I have been asked to soften my position. This is limestone, not a negotiation."],
  "🐦": ["I have a theory. It is small, loud, and will become everyone else's problem.", "I am just observing. If I repeat what you said, that's called bird law."],
  "🦇": ["I work best in the dark. Unfortunately, so does the opposition.", "I have excellent instincts. They are nocturnal and difficult to subpoena."]
};

export function selectGlasshouseDialogue(context: GlasshouseDialogueContext): string {
  const emojiBank = context.avatar ? EMOJI_LINES[context.avatar] : undefined;
  if (emojiBank?.length && Math.abs(Math.trunc(context.seed || 0)) % 3 === 0) {
    const emojiIndex = Math.abs(Math.trunc(context.seed || 0) + context.operation * 7 + context.speaker.length) % emojiBank.length;
    return emojiBank[emojiIndex];
  }
  const bank = LINES[context.moment]?.[context.voice];
  if (!bank?.length) throw new RangeError("No approved dialogue is authored for this moment and voice.");
  const safeSeed = Number.isFinite(context.seed) ? Math.trunc(context.seed) : 0;
  const index = Math.abs((safeSeed + context.operation * 31 + context.role.length * 17 + context.speaker.length * 13) % bank.length);
  return bank[index].replaceAll("{speaker}", context.speaker).replaceAll("{target}", context.target ?? "the team");
}

export function glasshouseDialogueVoices(): readonly GlasshouseVoice[] {
  return ["procedural", "understated", "earnest", "theatrical", "contrarian"];
}
