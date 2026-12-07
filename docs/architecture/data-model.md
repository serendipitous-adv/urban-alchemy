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
- Seeds are independent, portable objects and do not require a Player account to create, possess, share, plant, or discover. A Seed is not an account, invitation, credential, or claimable identity.

## Entity catalogue

| Entity | Primary purpose | Owner |
|---|---|---|
| Player | Pseudonymous participant identity | Player |
| Seed | Stable identity for an independently portable unit of possibility | Serendipity Network |
| Seed Version | Immutable, versioned, self-contained Seed payload | Serendipity Network |
| Seed Planting | A placement that makes a Seed/version discoverable; many plantings per Seed | Serendipity Network |
| Seed Encounter | A discovery event associated with a planting | Serendipity Network |
| Seed Germination | An outcome emerging from an encounter | Serendipity Network |
| Seed Lineage | Parent/child relationship created through propagation | Serendipity Network |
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

## Seed ontology and lifecycle

A Seed is the smallest independently portable unit of intentional possibility. Its content is self-contained, versioned, and immutable per version. A Seed may exist without ever being planted. It can be carried, exported, imported, copied as a planting, and shared using a self-contained URL or QR representation. Creation does not require a title, category, location, or account.

The lifecycle is **Create → Plant → Discover → Germinate → optionally Propagate**. These are distinct records and actions:

- **Seed:** the possibility itself. Its payload does not contain location, distribution mechanism, planting history, or discovery history.
- **Planting:** a placement of a particular Seed Version into a discoverable context. One Seed Version may have multiple independent plantings; plantings can be moved, copied, or removed without changing the Seed.
- **Encounter:** a record that a planting was discovered. Discovery does not require registration; any player attribution is optional.
- **Germination:** a record of something new emerging from an encounter. It is not merely a completion metric.
- **Propagation:** an optional lineage relationship to a newly created Seed.

The principle is: **The seed is possibility. The infrastructure is where it gets planted.**

## Relationship rules

1. Players and Guilds are many-to-many through Guild Membership.
2. A Seed has one or more immutable versions and may have zero or many Plantings.
3. A Planting references a specific Seed Version; location and distribution metadata belong to the Planting, never to the Seed payload.
4. Encounters reference Plantings; Germinations reference Encounters; Propagation is represented as Seed Lineage.
5. A Guild can have a home Patch and operate in multiple Patches through the Guild-Patch relationship table. Patch stewards are scoped to their Patch.
6. A Patch can contain many Places, Guilds, and Quest associations.
7. Quest definitions are stable identities; published versions are immutable snapshots.
8. Quest Instances refer to a specific Quest Version, not a mutable Quest definition.
9. A Quest can be world-wide, guild-associated, patch-associated, place-associated, or a combination.
10. A Quest Instance may be remote and therefore have no Place or Patch.
11. Completion is distinct from participation. A player may participate without completing.
12. Inventory ownership and SCAF accounting are distinct. A reward can be a collectible without being currency.
13. Ledger entries are append-only. Corrections use compensating entries, never edits to historical entries.

## Core status vocabularies

Use constrained text values in the initial migration so the vocabulary can evolve without enum migration friction.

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
