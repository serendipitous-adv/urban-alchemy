# The Glasshouse — Social Trust and Double-Agent Design

## Design objective

The Glasshouse should make players laugh and then wonder whether the person who made them laugh is telling the truth. Deadpan is not decoration: it is a social instrument. A character can use a perfectly timed, genuinely funny line to lower suspicion, redirect a conversation, make an accusation sound ridiculous, or conceal a real warning inside a joke. The same line may be honest, evasive, or manipulative depending on who says it and what that character knows.

Humor must never certify truth. No dialogue line is a mechanical clue, and no player should be able to infer allegiance from a voice, joke, temperament, or dialogue category alone.

## Persistent social state

Each character maintains private, serializable beliefs about every other seat:

- **Trust**: a bounded score representing willingness to rely on that person.
- **Suspicion**: a separate bounded score representing the belief that the person is actively undermining the crew.
- **Memory**: an ordered record of relevant events the character personally observed: public statements, private messages addressed to them, clue claims, sequence proposals, challenges, and operation outcomes.
- **Claims ledger**: statements attributed to a speaker, tagged by operation and visibility, so later evidence can corroborate or contradict them.
- **Recommendation**: the character's current preferred action and whom they currently believe is worth approaching, challenging, protecting, or avoiding.

Trust and suspicion are not simple opposites. A character can trust someone's intentions but suspect they are mistaken; or distrust someone while believing they are an operator. Keep those dimensions independent.

State updates are event-driven, deterministic, and replayable. No clock, elapsed time, or response deadline affects social state. A character only reasons from information it is entitled to know: its own role and clue, public events, and private messages it received. Infiltrators additionally know their fellow infiltrators and the true sequence, as already defined by the game.

## Evidence and belief updates

- A specific factual clue claim enters the observer's claims ledger.
- A later contradiction between claims about the same position raises suspicion of the speaker whose claim conflicts with the observer's available evidence; it does not automatically prove deception.
- A claim consistent with the observer's own clue can modestly increase trust, but one matching clue is not proof of allegiance.
- A sequence proposal that conflicts with known evidence can lower confidence in the proposal and raise suspicion only when there is reason to believe the speaker knew better.
- A player who admits uncertainty, corrects a previous mistake, or changes position with an explained reason may recover trust.
- Repeated unsupported certainty, strategic deflection, and coordinated accusations can affect suspicion, but must not be treated as conclusive evidence.
- Private information must never be copied into public memory or another character's belief state unless it is actually shared.

The same event stream and initial seed must always produce the same social state. Replaying a session must reproduce every trust score, suspicion score, recommendation, and dialogue choice.

## Double-agent pathway: the defection offer

An infiltrator may choose to defect. This is a deliberate, irreversible strategic action—not a random role swap and not a cosmetic secret badge.

1. **Eligibility**: only an active infiltrator may initiate defection, once per game. Simulated infiltrators use the same action contract and eligibility rules as humans.
2. **Approach**: the infiltrator privately approaches one operator with a formal defection offer. The offer is visible only to the sender and recipient. It must be an explicit game action, not merely a suggestive chat line.
3. **Verification**: the recipient may accept or reject. Acceptance is an explicit action. The recipient is not told whether the offer is genuine by any automatic system message; the decision is theirs.
4. **Conversion**: on acceptance, the defector permanently changes allegiance to operator for all remaining operations. Their former infiltrator knowledge is not erased, but they may not disclose the hidden solution through a privileged interface or receive further infiltrator-only coordination.
5. **Exposure risk**: the offer creates a private record for the recipient. The recipient may keep it secret, disclose it, or use it to negotiate. The defector does not become publicly identified automatically.
6. **Trust cost**: accepting a defection does not make the recipient trust the defector. Trust and suspicion update from the offer, subsequent behavior, and corroborating evidence. A defector can be a genuine ally, a trap, or an opportunist.
7. **Victory accounting**: a converted player no longer contributes to infiltrator actions or infiltrator victory. The infiltrator side's victory condition is evaluated against the remaining active infiltrators. The crew's gate-opening condition remains unchanged.
8. **No forced disclosure**: nobody is compelled to accept, reveal, or explain an offer. This preserves the social-deduction nature of the pathway.

A rejected offer does not expose the sender to the rest of the crew. The recipient may choose to disclose it, but disclosure is a normal player action and must be recorded as such. There is no automatic penalty for refusing an offer.

## Why this creates the right tension

A defector may have a sincere reason to switch sides, may be trying to survive a collapsing infiltration, or may be staging a second betrayal. The recipient has to decide whether the offer is worth the risk. The crew may later hear a funny, plausible explanation from someone who has already changed sides—or from someone who is still lying.

The double-agent path must be available to human and simulated infiltrators under the same rules. Simulated operators must evaluate an offer using only their own trust, suspicion, memory, and evidence. They cannot read the session's hidden role table to make the decision.

## Dialogue quality bar

Deadpan should create two simultaneous reactions:

- the line is funny enough to make the table laugh;
- the line leaves a small uncertainty about whether the speaker is sincere, evasive, or manipulating the room.

The strongest lines sound like something a person would actually say under pressure. Avoid generic quips, obvious villain monologues, repeated bureaucratic phrasing, and jokes that explain the game. A character should occasionally be sincerely funny, occasionally funny while lying, and occasionally too serious to joke. No voice or temperament maps directly to allegiance.

Dialogue selection may consider a character's memory, trust, suspicion, recent social outcome, and current objective. It must remain authored and deterministic. It may not invent facts, change a clue, or determine a game outcome.

## Implementation order

1. Add persistent per-character trust, suspicion, memory, and claim ledgers with strict information boundaries.
2. Add deterministic evidence-driven updates and tests for replay, contradiction, correction, and private-message isolation.
3. Add defection-offer, accept, reject, and disclose actions to the shared action contract.
4. Update victory accounting so a converted infiltrator is permanently on the operator side.
5. Add simulated-character defection decisions based on local beliefs—not hidden global state.
6. Audit and rewrite dialogue so humor is both excellent aloud and strategically ambiguous without becoming mechanically misleading.
7. Add the chat-first interface only after these rules and tests are stable.

## Non-negotiable constraints

- No clocks, countdowns, timers, deadlines, speed bonuses, or time-triggered events.
- No external generative AI or network-loaded dialogue.
- The server owns full state and hidden information; player views remain strictly scoped.
- Dialogue never changes rules, clues, trust, suspicion, or outcomes by itself. Only explicit, validated events do.
- Humans and simulated characters use the same action contract.
- Graphics remain a separate presentation layer and do not decide game state.
