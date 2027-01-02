# The Glasshouse — Game Engine

## Product contract

The Glasshouse is one game with one ruleset. It supports 1–10 human players. The crew contains at least six seats; unoccupied seats are filled by deterministic scripted characters. Online and in-person play use the same information, actions, resolution, scoring, and victory conditions. A human can occupy either allegiance.

No generative AI service or external AI API is used. Simulated characters are driven by local, deterministic decision policies and authored dialogue.

The graphics engine is a later, separate presentation layer. It must not own game rules or outcomes.

## Current implementation milestone

The TypeScript rules module at `web/src/minigames/glasshouse-engine.ts` provides the first deterministic rules foundation:

- Validates human and crew counts.
- Assigns the correct number of infiltrators.
- Generates a three-symbol solution from five symbols.
- Creates one private clue per player.
- Gives three distinct Operators exact clues covering all three positions.
- Gives additional Operators truthful exclusion clues.
- Gives each infiltrator a false exact clue.
- Exhaustively checks all 125 possible sequences to ensure the complete loyal clue set identifies exactly one solution.
- Verifies that no individual clue reveals the entire sequence.
- Resolves plurality submissions, ties, abstentions, and group victory.
- Produces reproducible scenarios from integer seeds.

The authored dialogue module at `web/src/minigames/glasshouse-dialogue.ts` adds a deterministic voice-and-context layer. It contains five distinct voices and scripted lines for briefing, uncertainty, proposals, disagreement, suspicion, deflection, alliances, commitments, success, failure, accusations, and endings. Dialogue selection is seeded and repeatable. It does not change rules, actions, hidden information, or outcomes.

The clock-free session layer at `web/src/minigames/glasshouse-session.ts` provides four generated operations, human and simulated seats, player-scoped private clue views, public and private chat actions, validated sequence submissions, character dialogue, bot commitments, automatic operation resolution once every seat has submitted, and final group victory. The social-state module stores each simulated character’s own message memory, trust/suspicion estimates, and double-agent offer/defection status. Simulated characters react to player actions; they do not wait for a clock.

The character policy module at `web/src/minigames/glasshouse-character-policy.ts` defines nine named profiles with distinct emoji portraits, voices, temperaments, objectives, and risk tolerances. Emoji portraits are the profile pictures for every seat, human and simulated. Human players may supply their chosen emoji avatar; otherwise the session assigns one from the player-avatar collection. Emoji are used as portraits rather than scattered through chat text. A small curated bank of portrait-specific deadpan lines lets a character's humor occasionally echo their avatar without turning every line into a pun. A deterministic policy selects whether each character volunteers a clue, asks, challenges, proposes, forms an alliance, or deflects. Characters maintain serialized, event-ID-based memory plus bounded trust and suspicion scores for people they have actually heard from. Private messages are observed only by their sender and recipient. Trust and suspicion affect future decisions but do not reveal hidden roles or clues.

The double-agent pathway is a consequential social choice, not a cosmetic label. An infiltrator bot may privately approach a human operator after a clue-bearing interaction. Offer state is tracked per infiltrator rather than through a single session-wide lock. Under the current crew-sizing rules, a bot-filled six- or seven-seat crew can contain at most one simulated infiltrator; after rejection, that agent can redirect the approach to another operator. The player view exposes pending offer IDs only to the addressed recipient. The recipient can explicitly accept or reject; rejection is private, permanently rules out that same target for that agent, and allows the agent to approach another eligible operator after a later interaction. Infiltrators never recruit human infiltrators. Acceptance changes that bot’s allegiance for the remainder of the session and creates a private conditional trust pact. The accepting operator receives the current operation's true sequence as private intelligence, and the defector submits the true sequence only if that operator also submits it. If the operator betrays the pact, the defector submits an incorrect sequence instead. Simulated seats wait until every human has committed before submitting, so this condition is evaluated against the recipient's actual choice rather than an early commitment. The pact and its intelligence remain private to the two parties; the recipient can still betray the agreement, and the defector can retaliate mechanically. Dialogue never proves allegiance. Offers, acceptance, and rejection are explicit actions; no timer or automatic expiry applies. Human-to-human recruitment and richer negotiated terms remain future work.

This is a deterministic local session engine, not yet a deployed shared multiplayer service. It does not provide cross-device transport, server-authoritative persistence, reconnects, or a production chat UI. The session object contains secrets and must remain server-side; clients receive only `getGlasshousePlayerView` output.

## Playable solo demo

A standalone, mobile-responsive chat-first demo is available at `/glasshouse-demo.html` in the built web app. It creates a local session with one human and five scripted crew members. The player can choose an emoji portrait, receive a private role and clue, read and send public crew messages, send private messages, accept or reject eligible double-agent approaches, and submit one ordered three-symbol sequence per gate. The interface exposes only the player's scoped view for its own presentation and uses the existing session action contract for every player action. After each operation it pauses on an explicit debrief showing the crew's attempted sequence beside the actual answer, gate result, and remaining objective; the player must deliberately continue into the next operation. The final report reveals all four outcomes, the attempted and correct sequences, and the final allegiances, including defectors. Character turn-taking is constrained: a public player action gets one scripted response, with a second character joining only on selected events; a private message wakes only its recipient. This creates an exchange rather than a chorus of five near-simultaneous bot lines.

The demo is deliberately local and self-contained: session state lives in the current browser page, and the scripted crew runs in the same client process. It is suitable for exercising the full four-operation loop and character interactions on one device, but it is not a shared multiplayer room and must not be described as secure against a player inspecting browser code or state. Cross-device play still requires server-authoritative session storage, authenticated player membership, private player-view delivery, reconnect/recovery, and realtime transport.

## Dialogue direction

The default comedic register is high-standard spoken deadpan: procedural language, understatement, sincere concern expressed with inconvenient precision, theatrical overconfidence, and contrarian observations. Lines are written to be spoken by real players to one another, not merely displayed as interface flavour. Every line must land as a genuinely funny joke or a strong comic setup; portrait-specific lines must feel native to the character rather than functioning as random emoji puns; mildly quirky, merely clever, generic, filler, and explanatory lines are rejected. A line must work aloud without relying on an animation, narrator, or visual punchline. The joke must be clear on first hearing and give the other player something to respond to. Humor must never obscure an instruction, clue, valid action, or resolution. Mechanical messages remain explicit; character dialogue may react to them but cannot replace them. Treat the dialogue library as curated material, not a quota: fewer excellent lines are better than a large bank of average ones.

## Scenario rules

Symbol order is fixed: Diamond, Circle, Triangle, Square, Star. A sequence contains three symbols; position matters.

Crew sizing:
- 1–6 human players: six total crew seats.
- 7 human players: seven total seats.
- 8 human players: eight total seats.
- 9 human players: nine total seats.
- 10 human players: ten total seats.

Crew allegiance:
- Six or seven crew: one infiltrator.
- Eight to ten crew: two infiltrators.

The scenario generator is deterministic for a given seed and human-player count. The correct sequence and all hidden information are immutable after scenario creation.

## Resolution contract

Each player may submit one complete three-symbol sequence or abstain. Invalid submissions are ignored by the pure resolver and must be rejected at the UI/action boundary. The most-submitted valid sequence is attempted. A tie for the highest vote or zero valid submissions fails the operation. The gate opens only if the unique plurality sequence exactly matches the secret sequence.

Operators win the group game after at least three of four gates open. Infiltrators win otherwise.

## Required next milestones

1. Continue validating character strategy, evolving trust/suspicion, and the double-agent pathway; audit every spoken line against the top-tier deadpan bar.
2. Implement the chat-first playable client and solo sessions.
3. Implement secure shared multiplayer sessions so human players use the same action contract as simulated players.
4. Add server-authoritative persistence, reconnect handling, individual scoring, final accusations, and complete session replay. There are no deadlines or time-based mechanics.
5. Add regression tests for the complete game and run the full repository build.
6. Build the separate Glasshouse graphics engine only after the game is playable and validated.

## Non-negotiable architecture

- Human and simulated players submit the same validated action types.
- Character dialogue never determines game state; the rules engine does.
- Hidden information is never sent to a client that is not entitled to see it.
- The browser must not be trusted to resolve operations or award progression.
- No countdowns, timers, response deadlines, speed bonuses, or clock-triggered state changes. Players advance the game through explicit actions.
- No external AI API, network-loaded dialogue, or third-party runtime dependency.
- The graphics layer consumes game state and emits player actions; it does not decide outcomes.
