# Canonical Data Model

**Release:** 0  
**Status:** Initial contract; details may evolve through reviewed migrations.

## Identity and account model

- Supabase Auth owns credentials, email verification, password/passkey authentication, and recovery.
- `players.id` is the canonical Urban Alchemy Player ID.
- `players.auth_user_id` links one authenticated Supabase user to one Player. It may be cleared only as part of an account-deletion/anonymization workflow; a Player without an auth link must have deleted status.
- Public profile data is stored in `players`; email and authentication secrets are not.
- Public usernames are pseudonymous and unique, but are not primary keys.
- A visitor may browse and play public quests without creating a Player account. Anonymous progress is client-local until a future explicit sync/claim flow is implemented.
- Creating or claiming a Seed requires an authenticated, verified email account. A Seed is not itself a Player account.

## Entity catalogue

| Entity | Primary purpose | Owner |
|---|---|---|
| Player | Pseudonymous participant identity | Player |
| Seed | Claimable invitation/identity object | Player |
| Patch | Local or thematic world/context | World |
| Place | Optional real-world location | World |
| Guild | Organized group with purpose and stewards | Guilds |
| Guild Membership | Player-to-Guild relationship and role | Guilds |\n| Guild-Patch Link | Guild activity association with a Patch | Guilds / World |\n| Patch Stewardship | Player's scoped stewardship role in a Patch | World |
| Quest | Stable identity for a published activity | Quests |
| Quest Version | Immutable published instructions and rules | Quests |
| Quest Instance | A particular run/occurrence of a Quest Version | Quests |
| Participation | Player's participation in an Instance | Quests |
| Completion | A recorded completion claim and review state | Quests |
| Event | Scheduled gathering or occurrence | World / Events |
| Inventory Item Definition | Definition of a collectible/reward | Inventory |
| Player Inventory | Item ownership/quantity and provenance | Inventory |
| Ledger Entry | Append-only economic record | Economy |
| Platform Event | Transactional event outbox for cross-module reactions | Platform |

## Relationship rules

1. Players and Guilds are many-to-many through Guild Membership.
2. A Guild can have a home Patch and operate in multiple Patches through the Guild-Patch relationship table. Patch stewards are scoped to their Patch.
3. A Patch can contain many Places, Guilds, and Quest associations.
4. Quest definitions are stable identities; published versions are immutable snapshots.
5. Quest Instances refer to a specific Quest Version, not a mutable Quest definition.
6. A Quest can be world-wide, guild-associated, patch-associated, place-associated, or a combination.
7. A Quest Instance may be remote and therefore have no Place or Patch.
8. Completion is distinct from participation. A player may participate without completing.
9. Inventory ownership and SCAF accounting are distinct. A reward can be a collectible without being currency.
10. Ledger entries are append-only. Corrections use compensating entries, never edits to historical entries.

## Core status vocabularies

Use constrained text values in the initial migration so the vocabulary can evolve without enum migration friction.

- Seed: `available`, `claimed`, `revoked`
- Guild: `draft`, `published`, `archived`
- Membership: `pending`, `active`, `left`, `removed`
- Quest: `draft`, `published`, `archived`
- Quest Instance: `scheduled`, `open`, `in_progress`, `completed`, `cancelled`
- Participation: `joined`, `withdrawn`, `completed`
- Completion review: `self_attested`, `pending_review`, `approved`, `rejected`
- Event: `draft`, `published`, `cancelled`, `completed`

## Data minimization

- Do not store email in Player profiles.
- Do not collect precise location by default. Place coordinates are optional and should be public only when the Place is intended to be discoverable.
- Do not create raw behavioral surveillance logs. Store domain events needed for platform operation, safety, audit, and user-visible history.
- Evidence is optional. Its storage, access, and retention rules must be explicitly designed before evidence uploads are enabled.
- Do not infer a real-world identity from a pseudonymous Player profile.

## Schema implementation

The initial migration is `supabase/migrations/202612070001_release_0_foundation.sql`.

It establishes canonical tables, foreign keys, checks, indexes, update timestamps, and enables row-level security. It intentionally creates no broad client-access policies. Until module-specific policies and trusted operations are added in later releases, the database remains closed to direct client access.

## Change control

A change to a canonical entity or relationship must update:
1. This document.
2. The SQL migration(s).
3. The owning module's API contract.
4. Integration tests and relevant event schemas.

Never rename or repurpose an ID field to mean something else. Prefer additive migrations and explicit deprecation.
