# Urban Alchemy Platform Architecture

**Status:** Release 0 — architectural baseline  
**Date:** 2026-12-07  
**Repository:** `serendipitous-adv/urban-alchemy`

## Purpose

Urban Alchemy is one platform presented through independent, interoperable modules. The Lobby is the player-facing application shell; it is not the backend and does not own domain data.

The architecture must support web and Android clients, anonymous exploration, registered pseudonymous players, real-world and online quests, local and thematic Patches, independent Guilds, and eventual federation.

## Architectural rules

1. **One canonical record per entity.** A Player, Quest, Guild, Patch, Place, Event, or Inventory Item has one canonical identifier and one authoritative record.
2. **Modules own capabilities, not copies of data.** Each module owns its domain rules and writes; other modules consume documented APIs or events.
3. **Stable IDs everywhere.** Use UUIDs for internal entity IDs. Do not use usernames, titles, slugs, or email addresses as relationships.
4. **The Lobby is a client.** It composes shared data and can eventually be replaced or complemented by Android, PWA, or other clients.
5. **Anonymous play is a first-class entry path.** Browsing and playing public content should not require registration. Seed creation, possession, sharing, planting, and discovery do not require an account. Registration is needed only for account-linked player features that explicitly require it.
6. **Pseudonymity is the public default.** Email belongs to the authentication provider and is never a public profile field.
7. **Server-side authority for sensitive actions.** Clients cannot grant themselves roles, impersonate players, issue rewards, or alter ledger balances. Seed creation and discovery are not privileged account actions.
8. **Design for federation; defer federation.** IDs, ownership, event envelopes, and module boundaries must not prevent future independent Patches or nodes.
9. **Keep the first deployment simple.** Use one PostgreSQL database and a modular application/API. Do not introduce microservices, blockchain, or a message broker in Release 0.
10. **Version published content.** A published Quest points to an immutable Quest Version; edits create a new version.

## System shape

```text
Web / PWA / Android clients
          |
          v
      The Lobby
   (one client shell)
          |
          v
  Shared application/API layer
   | Identity & access
   | Quest / Guild / World domains
   | Discovery queries
   | Communications
   | Inventory & ledger
   | Notifications & event outbox
          |
          v
     PostgreSQL
  canonical records + RLS
          |
          +---- Supabase Auth
          +---- Supabase Storage (later, optional)
          +---- Realtime (later, selective)
```

Supabase is the initial hosting choice because it supplies managed PostgreSQL, authentication, row-level security, and APIs. Domain rules that affect permissions, rewards, or ownership must be enforced server-side using database functions and/or trusted server code, not trusted to browser code.

## Module ownership

| Module | Owns | Reads / references |
|---|---|---|
| Player | Player profile, preferences, privacy settings | Memberships, completions, inventory summaries |
| Serendipity Network | Seed identity and immutable versions; planting, encounter, germination, and propagation records | Optional Player attribution; World Places/Patches for planting context |
| Quests | Quest definitions, immutable versions, instances, participation, completions | Players, Guilds, Patches, Places, Events |
| Guilds | Guild records, memberships, invitations, steward roles | Players, Quests, Patches |
| World | Patches, Places, geographic and thematic metadata | Quests, Guilds, Events |
| Discovery | Search and ranking/query composition; no duplicate canonical catalog | Published Quests, Guilds, Patches, Places, Events |
| Communications | Conversations, messages, channel membership, delivery state | Players, Guilds, Quests, Events |
| Inventory | Item definitions, player holdings, achievements, reward history | Players, Completions, ledger |
| Lobby | No canonical domain records; presentation and navigation only | Read models from all modules |

## Canonical entity relationships

- A Player may belong to many Guilds; a Guild may have many Players through Membership.
- A Guild may operate in many Patches; a Patch may contain many Guilds.
- A Quest Definition has many immutable Versions.
- A Quest Version may be used to create many Quest Instances.
- A Quest Instance may have many Participants and Completions.
- A Quest may be associated with a Guild, Patch, or Place; none is mandatory.
- A Quest Instance may be associated with an Event; an Event can also exist independently.
- A Player may hold many Inventory Items.
- Ledger entries are append-only records. A balance is derived from trusted ledger operations, not client input.

## Release boundaries

### Release 0 — platform foundation
- Architecture contract and canonical entity model.
- Initial PostgreSQL migration.
- Identity, security, API, and event conventions.
- Environment and Supabase setup instructions.
- No live application data or user-facing backend actions yet.

### Release 1 — Player
- Supabase project and Auth configuration.
- Player profile creation and retrieval.
- Seed creation, portability, planting, discovery, germination, and propagation.
- RLS policies and integration tests.

### Release 2 — Quests
- Quest definitions, versions, instances, participation, completion.
- Anonymous public browsing and play rules.
- Player-linked completion after authentication where supported.

Subsequent modules follow the release sequence in the project plan. Each release must include migrations, authorization rules, tests, API documentation, and Lobby integration.

## Repository conventions

- Architecture: `docs/architecture/`
- Database migrations: `supabase/migrations/`
- Frontend: `web/`
- Migration filenames: `YYYYMMDDHHMM_description.sql`
- Database changes are additive where possible; destructive changes require an explicit migration and compatibility plan.
- Every migration must be safe to apply once in sequence and reviewed before production use.

## Decisions intentionally deferred

- Final SCAF monetary/economic rules and issuance policy.
- Transfers between players.
- Evidence retention and media moderation policy.
- Reticulum/LXMF transport integration.
- Federation protocol and node authority.
- GIS provider and advanced spatial search.
- Recommendation algorithms and ranking personalization.

These decisions must not be accidentally locked in by the initial schema.
