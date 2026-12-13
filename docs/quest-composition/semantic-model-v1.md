# Quest Semantic Model v1

## Status

Proposed architecture contract. This document defines the semantic model that the Quest Workshop should interpret into and the composition engine should consume. It does not claim that the current interpreter already supports every dimension below.

## Purpose

A creator should be able to describe almost any real-world experience in ordinary language. The system should preserve the idea, identify its reusable building blocks, connect those building blocks, and ask only when an important relationship is genuinely unclear.

The same model must support social gatherings, treasure hunts, research projects, team sports, creative projects, local exploration, online activities, and experiences that mix these forms.

The interface must not require creators to understand the model's technical vocabulary.

## The canonical model

A quest is a connected graph of meaning, not a flat list of extracted verbs.

### 1. Intent

Why the creator wants the experience to exist.

Examples:
- Bring neighbors together.
- Explore how people respond to music.
- Help people discover welcoming places.

Intent is creator framing. It is not automatically a participant action or a completion condition.

### 2. Actors

Who is involved, with distinct responsibilities:
- creator / organizer
- participant
- facilitator / host
- contributor / collaborator
- beneficiary / audience
- external person or organization
- unknown / unresolved actor

Actor identity and actor role are separate. One person may occupy multiple roles.

### 3. Actions

An action is something an actor does. Every identified action should retain:
- actor (or an explicit unresolved actor)
- action primitive
- target / object, if present
- evidence in the original wording
- required, optional, or conditional status
- position or relationship to other actions
- confidence / uncertainty

Crucial invariant: an action performed by the organizer to prepare or operate a quest must not silently become a participant activity.

Example:
- Organizer hides clues.
- Participants find clues and solve riddles.

These are different actions performed by different actors, even though both belong to one treasure-hunt experience.

### 4. Objects and subjects

Things that actions operate on, investigate, create, change, or discover. Examples include clues, places, music, photographs, gardens, questions, and shared resources.

An object is not an action. A subject is not automatically a location.

### 5. Environment

The context in which the experience occurs:
- location or geographic scope
- time window, date, duration, recurrence
- physical / online / hybrid setting
- access requirements and constraints
- safety or other operating conditions when explicitly supplied

Do not infer a specific venue, schedule, or geographic restriction from vague context.

### 6. Relationships and structure

Relationships connect model elements. The initial vocabulary should include:
- performs (actor -> action)
- acts_on (action -> object / subject)
- occurs_at (action / event -> place)
- participates_in (actor -> event)
- supports (action -> intent / outcome)
- before / after
- alongside
- alternative_to
- part_of
- requires
- enables

Composition structures such as sequence, parallel, choice, and repeat are structural relationships, not participant actions.

### 7. Rules, mechanics, and progression

Keep these distinct:
- objective and completion condition
- participation rules
- constraints
- verification / evidence
- scoring and rewards
- levels, unlocks, and progression
- optional and future possibilities

A proposed mechanic is not a required activity. A future aspiration is not part of the initial playable composition unless the creator makes it so.

### 8. Outcomes and experience qualities

Capture intended results and desired qualities separately:
- concrete outcomes (e.g. a shared map or completed cleanup)
- social outcomes (e.g. new connections)
- learning or research outcomes
- desired feel (e.g. welcoming, adventurous, relaxed)

A desired feeling is not a task. A hoped-for outcome is not automatically a guaranteed result.

## Primitive catalog versus semantic model

The primitive catalog is a reusable vocabulary of building blocks (for example, walk, interview, gather, location, reward, verification). It is not itself the interpretation of a particular quest.

The semantic model is the particular graph created from one creator's idea. It references catalog primitive IDs when a match is justified, preserves unmatched wording when no approved primitive fits, and records uncertainty rather than forcing a weak match.

New candidate phrases may be proposed for catalog review. Candidate discovery must never silently promote arbitrary user text into an approved or executable primitive.

## Interpretation invariants

1. Preserve the complete original idea.
2. Interpret each source span once in the canonical model. Multiple relationships may refer to it, but competing duplicate classifications must not be rendered as separate facts.
3. Do not infer an actor, requirement, location, schedule, or rule when the wording does not support it.
4. Distinguish creator preparation from participant actions.
5. Distinguish actions from roles, objects, context, mechanics, possibilities, purpose, and outcomes.
6. Preserve optional ideas as optional; do not silently promote them to required steps.
7. Preserve unknown actions and concepts verbatim with an unresolved status.
8. Keep explicit relationships and sequence; do not infer sequence merely from sentence order.
9. Render the understanding screen and participant preview from the same canonical model.
10. The model must be independent of a specific quest genre. No RPG-, treasure-hunt-, research-, or event-specific parser branches.

## Recommended implementation sequence

### Phase A — Model contract and characterization
- Define typed semantic nodes, actors, relationships, provenance, confidence, and optionality.
- Add fixtures for the representative prompts below.
- Document current interpreter output against the contract; do not pretend unsupported dimensions are already understood.

### Phase B — One interpretation pipeline
- Replace competing narrative and legacy interpretations with one authoritative interpretation result.
- Use catalog recognition as a matching step against identified semantic actions, not as a second independent source of actions.
- Preserve unmatched concepts and explicit uncertainty.

### Phase C — Composition consumes the model
- Expand the composition tree so it can represent actor assignments, action targets, context, mechanics, and outcomes in addition to activity grouping.
- Keep sequence, parallel, choice, and repeat as structural containers.
- Validate model relationships and required parameters before publishing.

### Phase D — One rendering source
- Render creator understanding and participant-facing preview from the same model.
- Keep creator-only preparation out of the participant action list.
- Keep unresolved items visible and correctable.

## Required characterization fixtures

### Neighborhood treasure hunt
Creator idea: hide clues around town; participants find clues, solve riddles, take pictures, ask for help, and may play alone or in teams; prizes and a shared final treasure are possibilities.

Expected distinctions:
- Organizer preparation: hide clues.
- Participant actions: find clues; solve riddles; take pictures; ask for help.
- Participation mode: solo or team (choice, not an activity).
- Possible mechanics / outcomes: individual prize; shared treasure.
- Context: neighborhood / town.
- Desired experience: adventure, surprise, exploration, meeting people.

### Pop-up night lounge
Creator idea: create a temporary social space with music, drinks, places to sit, conversation, possible dancing, games, and surprises; people may arrive with friends or alone.

Expected distinctions:
- Organizer actions: create / host / arrange the lounge.
- Participant actions: socialize, listen to music, dance or play games when offered.
- Actors: organizer / host and attendees.
- Context: temporary, nighttime, physical gathering place.
- Participation: arrive alone or with friends; no forced activity.
- Experience qualities: welcoming, relaxed, lively.
- Do not invent an exact venue, schedule, alcohol service, or mandatory activity.

### Real-world RPG exploration
Expected distinctions:
- Participant actions: explore town, discover places, complete challenges.
- Optional roles: navigate, document.
- Mechanics: points for discovery or helping.
- Experience quality: adventure rather than a conventional scavenger hunt.
- Access: welcoming to people unfamiliar with video games.
- Future progression: level up, unlock harder quests, build a regular party.
- Future progression is not an initial required activity.

### Music-response research
Expected distinctions:
- Participant actions: listen, describe reactions and memories.
- Research purpose: explore human responses to music.
- Comparison: responses across age groups and cultures.
- Possible outcome: public interactive exhibit.
- Access constraint: no scientific background required; should not feel like a test.

## Acceptance criteria

- Each fixture has a complete, inspectable canonical semantic model.
- Every action has an explicit actor or an explicit unresolved actor.
- Organizer preparation never appears as a participant action unless the creator explicitly assigns it to participants.
- Roles, participation modes, objects, context, mechanics, possibilities, future goals, and outcomes do not leak into the required action list.
- Unrecognized concepts remain visible and retain source evidence.
- Relationships are represented explicitly; no unsupported relationship is invented.
- The same model feeds understanding and participant preview.
- Tests assert the complete model and rendered outputs, not only isolated phrase matches.
- Existing child-friendly prompts remain supported.
- No special-case logic is added for any one quest genre.
