# Quest module replacement boundary

**Status:** Repository preparation baseline  
**Purpose:** Define what is deliberately retained and what the replacement Quest foundation must not inherit.

## Current baseline

The Lobby owns navigation and shared platform integration. The Quest module is temporarily a shell-only screen while its former guided builder is retired. The live application must not import the old Workshop, guided parser, semantic composer, composition synchronizer, primitive discovery/proposal pipeline, or composition-based publication workflow.

## Retained historical material

The old Quest source files, tests, documentation, and already-committed SQL migrations are retained in place during this preparation stage. This is intentional: repository history and a migration file do not establish whether a migration has been applied to the live Supabase project or whether records depend on it. Do not delete, rewrite, reverse, or re-run those migrations as part of the repository cleanup.

Historical files are reference material only. They are not an API, schema contract, or implementation constraint for the replacement.

## Replacement contract

The new Quest foundation will be designed independently around these domain distinctions:

- **Quest:** a persistent, reusable page with a foundational purpose and optional ways to participate.
- **Contribution:** a proposed addition or revision, accepted or rejected by an authorized maintainer.
- **Party:** a temporary group formed around a particular Quest.
- **Reservation:** a player's place in a particular forming Party, never a global signup against the Quest.
- **Attempt:** the record of one Party's experience, linked to the Quest version it began with.

A Quest may support multiple independent Parties and Attempts. It is not a scheduled event and must not require a fixed date, location, activity checklist, or completion sequence to be published.

## Integration rules

1. Preserve the shared Supabase Auth identity and existing shared platform services.
2. Keep domain writes and authorization inside the Quest module's typed service/database boundary.
3. Every new domain table must have explicit foreign keys, indexes, RLS, grants, and tested authorization.
4. Version Quest content so in-flight and completed Attempts retain the version they started with.
5. Reuse Communications for discussion and coordination where appropriate; do not create a parallel generic messaging system.
6. Keep the Lobby shell free of Quest-specific parsing, composition, and persistence logic.
7. Introduce the replacement in separate reviewed changes with additive migrations and a data-preservation plan.

## Definition of ready

The repository is ready to accept the replacement when the Lobby builds without importing legacy Quest code, the shared platform checks pass, the old migration history remains intact, and this boundary is enforced by automated tests.


## First replacement implementation

The new Quest page implementation is introduced in `src/quests/page-builder.ts` and its own additive migration. It supplies a creator-facing page builder, a public page renderer, five preloaded configurable modules, and plain-text side-quest proposals with creator-only approval/rejection. Party reservations and attempt recording are represented in the page modules and configuration, but their transactional workflows are intentionally separate follow-on work.
