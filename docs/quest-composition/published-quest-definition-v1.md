# Published Quest Definition v1

Status: implementation contract for the semantic composer and downstream quest systems.

## Boundary

The Workshop may evolve its prompts, recognition vocabulary, and internal parser. Published quest definitions are the stable interface consumed by discovery, participation, runtime execution, verification, rewards, guild integrations, and analytics. Downstream systems must not import Workshop parser or UI types.

A published definition is an immutable, versioned snapshot. A player attempt references `questId` and the exact `version`; editing the quest creates a new version and does not rewrite existing attempts.

## Required envelope

- `schemaVersion`: explicit contract version, independent of app release.
- `questId`, `version`: stable identity and immutable revision.
- `title`, `summary`, `createdAt`, `createdBy`: publication metadata.
- `semantic`: canonical meaning graph, with original source, intent, actors, actions, entities, environment, relationships, mechanics, possibilities, future goals, experience qualities, outcomes, and uncertainties.
- `composition`: executable structure (activity, sequence, parallel, choice, repeat).
- `participation`: solo/team/group mode and participant bounds.
- `execution`: location scope and schedule.
- `completion`: explicit criteria and verification methods, plus reward declarations.
- `extensions`: namespaced forward-compatible data; unknown extensions must be preserved.

## Invariants

1. A player attempt references one immutable quest version.
2. The semantic model and composition are published together and validated together.
3. Every action references an actor; uncertainty is represented by an explicit unresolved actor, never a missing field.
4. Organizer preparation is not a participant task unless explicitly assigned.
5. Optional ideas, future goals, and desired experience qualities are not required completion steps.
6. Completion criteria and rewards are explicit; a primitive label alone does not grant a reward.
7. Geographic, scheduling, participation, and verification details may remain unresolved in a draft but must be explicit before a runtime feature depends on them.
8. New schema versions require explicit migration/adaptation. Consumers must not reinterpret old versions silently.
9. Extensions are additive and namespaced; consumers ignore what they do not understand while preserving it when round-tripping.
10. Downstream systems depend on this contract, not the Workshop's natural-language parser.

## Current implementation boundary

The TypeScript contract and validators are implemented in `web/src/quests/published-quest-definition.ts` and `web/src/quests/semantic-composer.ts`. The current deterministic interpreter still has known classification gaps. An unresolved actor is represented explicitly, but automatic interpretation is not yet complete. Publishing persistence and player-attempt integration are subsequent milestones.
