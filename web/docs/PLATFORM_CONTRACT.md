# Urban Alchemy Platform Contract

**Status:** Working implementation contract  
**Applies to:** The Lobby and every current or future module

This document describes the platform that exists today and the rules new work must follow. It deliberately separates implemented capabilities from future architecture so that a proposed schema is never mistaken for deployed functionality.

## 1. Platform shape

Urban Alchemy is one platform composed of independently developed modules. The Lobby is a client shell: it owns navigation and presentation, not canonical domain records.

Current shared infrastructure:

- Supabase Auth for anonymous and email-linked identities.
- `profiles` for public player profile information.
- `user_preferences` for private player preferences.
- `module_progress` for generic per-player, per-module progress.
- `platform_notifications` for the shared inbox.
- Supabase Storage `avatars` bucket for player avatars.
- Shared TypeScript services under `web/src/services/`.
- Supabase migrations under `web/supabase/migrations/`.

The current canonical player ID is the Supabase Auth user UUID. Do not introduce a second Player UUID or an `auth_user_id` indirection without a separately reviewed migration and data migration plan.

## 2. Module boundaries

| Module | Owns | Uses shared platform capabilities |
|---|---|---|
| Player | Profile presentation and player-facing account settings | Auth identity, profiles, preferences, progress, notifications |
| World | Patches, Places, Events, world context | Profiles for attribution, shared progress and notifications |
| Discovery | Search and discovery experience; no duplicate canonical catalog | Published records from owning modules |
| Quests | Quest definitions, versions, participation and completion | Player identity, module progress, notifications |
| Guilds | Guild records, memberships, invitations and steward roles | Player identity, profiles, notifications, realtime |
| Communications | Forums, topics, posts, conversations, channels and delivery | Player identity, Guild/Quest ownership, notifications, shared realtime and transport adapters |
| Inventory | Collectibles, achievements and reward history | Player identity, Quest completions and trusted reward operations |

A module may read another module's published interface or documented read model. It must not directly mutate another module's domain tables. The owning module or trusted database function owns writes and authorization.

## 3. Shared service contract

New modules should import shared capabilities from `web/src/services/index.ts`, not recreate their own Supabase clients or duplicate common business logic.

- **Identity:** use the shared Supabase client and Auth session. Never accept a client-supplied player ID as proof of identity.
- **Profiles:** use `getMyProfile` and `updateMyProfile`.
- **Progress:** use `getModuleProgress`, `getModuleItemProgress`, and `saveModuleProgress`. Every record is scoped to the authenticated player and a stable module/item key.
- **Preferences:** use the shared preferences service for player-level settings.
- **Notifications:** use the shared notification service; clients may only access the signed-in player's inbox.
- **Realtime:** subscribe through the shared realtime service and always be able to reload authoritative state.
- **Storage:** use the shared storage service and owner-scoped paths/policies.

Keep service functions typed, small, and domain-oriented. Avoid adding a new framework or dependency when the existing TypeScript/Supabase stack can do the job.

## 4. Module progress rules

The shared progress table is intentionally generic and does not replace domain records.

- `module_key` identifies the owning module using a stable lowercase key (for example, `genesis`, `quests`, or `guilds`).
- `item_key` identifies an item within that module and must remain stable across UI changes.
- `status` is one of `not_started`, `in_progress`, or `completed`.
- `progress` contains small structured state, not raw message content, evidence files, or a second copy of domain data.
- `completed_at` records completion; domain-specific completion records still belong to the owning module.
- The authenticated user is derived inside the shared service. Callers must not choose another player's `user_id`.

Use module-specific tables when the data has relationships, permissions, lifecycle rules, or reporting needs that do not fit a simple progress record.

## 5. Database and migration rules

1. All schema changes are versioned in `web/supabase/migrations/`.
2. Migrations are additive and safe to apply in sequence wherever practical.
3. Never rename, repurpose, or duplicate a canonical table/identity field casually.
4. Every new table must define ownership, foreign keys, indexes, RLS, grants, and the intended client/server write path.
5. RLS must be enabled on every player- or domain-owned table. Policies must scope access to the authenticated owner or an explicitly authorized membership/role.
6. Privileged actions (role changes, invitations that grant authority, rewards, ledger writes, account/session administration) require trusted server-side enforcement.
7. Never put service-role keys or other secrets in Vite environment variables exposed to the browser.
8. Update TypeScript database types and service exports when a migration changes the public client schema.
9. Do not apply an architectural proposal's migration wholesale if it conflicts with the deployed schema. Reconcile it through a deliberate migration and data-preservation plan.

## 6. Identity and account continuity

- Visitors may enter as anonymous guests.
- Linking a verified email upgrades the existing anonymous Auth identity; it must preserve the same Auth UUID and associated progress.
- Email is private authentication data and must not be copied into public profile records.
- A guest identity is device/browser-local until linked to a recoverable account.
- Email-linked identities can sign in on multiple devices through passwordless email links; each browser/device maintains its own persistent Supabase Auth session.
- Local logout ends only the current device session. The Player module can list the caller's session metadata through a narrowly scoped `SECURITY DEFINER` RPC over `auth.sessions` and revoke all other refresh sessions with Supabase's supported `signOut({ scope: "others" })` operation.
- Supabase does not expose an individual-session revoke operation through the browser SDK. Revoked sessions' already-issued access tokens remain valid until JWT expiry, so the UI must not claim instant revocation. The service-role key remains server-only.

## 7. Communications resources

Communications owns the canonical records for communication spaces and their content. Other modules link to those resources; they do not create parallel message or discussion tables.

- A **forum** is a persistent discussion space. It may stand alone or be associated with a Guild or another platform entity through an explicit association table.
- A **topic** is a durable discussion within a forum. A **post** is the opening contribution or a reply.
- A **channel** is a distinct coordination/conversation resource. Forum topics and channel messages must not be collapsed into one generic feed.
- Access belongs to the communication resource. A Guild association does not automatically grant access to every forum or channel.
- Initial forum access modes are public, Guild-members-only, and invite-only. Public forums can be read without joining the Guild; posting requires a verified email-linked player identity.
- Guild creation provisions a default General Forum. Its initial access follows the Guild's visibility; the Guild originator can change forum access independently.
- Forum records are authoritative and persistent. Notifications and realtime subscriptions are delivery/update mechanisms, not the source of truth.
- The current forum implementation is database-backed. Direct messages, channel messaging, announcement publishing, LXMF transport and cross-transport synchronization remain future Communications work; do not imply they are already implemented.

## 8. Events and cross-module integration

The current shared notification/realtime infrastructure is implemented. A durable transactional domain-event outbox and a general cross-module event bus are not yet implemented.

Until that work is designed and shipped:

- Use explicit service/API boundaries for cross-module actions.
- Do not invent event tables or publish client-authored events as authoritative facts.
- Realtime is a notification mechanism, not the source of truth.
- When an outbox is introduced, domain writes and outbox records must be atomic, event payloads versioned, and consumers idempotent.

## 9. Definition of done for a module

A module is not considered integrated merely because its screen exists. A connected module must include:

- A documented owner and domain model.
- Typed services using the shared client and identity.
- A reviewed additive migration for persistent domain data.
- RLS/grants and a clear trusted-write boundary.
- Loading, empty, error, and success states.
- Tests or reproducible verification for its important flows.
- Shared progress/notifications/realtime only where those capabilities fit; do not force all domain state into generic tables.



## 10. Dependency direction and implementation status

The ownership rules above describe the intended boundaries; the current implementation does not enforce every boundary yet.

- The Lobby currently composes navigation and screens in `web/src/main.ts`. Keep it focused on shell concerns and avoid adding new module-specific domain rules there.
- Guilds and Communications have separate service files, but some presentation and workflow orchestration remains in the Lobby and Guild service. Treat this as existing coupling to reduce gradually, not a reason for a rewrite.
- The Guilds service currently coordinates with Communications for Guild forum behavior. Preserve the existing shared Communications ownership of forum records; avoid adding new direct cross-module database writes.
- `web/src/services/index.ts` is a convenience export for shared capabilities. It is not yet a complete SDK or a registration mechanism for arbitrary modules.
- Supabase is the current infrastructure implementation. A provider-neutral repository/adapter layer has not been introduced; do not create one without a concrete second adapter or a well-defined test seam.

When changing a boundary, move one cohesive responsibility at a time, preserve existing behavior, and keep the build green. Do not move files solely to match a proposed future directory tree.

## 11. Extension strategy

The near-term extension model is explicit, build-time TypeScript integration:

1. A module owns its domain operations and exports a small typed service API.
2. The Lobby or another interface imports and composes that API.
3. Shared platform capabilities are consumed through existing shared services.
4. Infrastructure-specific code stays behind the owning service boundary.
5. A new abstraction is added when a second real consumer demonstrates the need.

A formal module manifest, runtime registration API, external developer SDK, and runtime plugin loader are not implemented. If a future contribution introduces a second interface or independently developed module, define the smallest typed contract needed by that real consumer and include a working example. Arbitrary third-party runtime code requires a separate security design and is outside the current scope.
