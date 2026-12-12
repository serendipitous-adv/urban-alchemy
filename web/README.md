# Urban Alchemy — The Lobby

A standalone, mobile-first web client for Urban Alchemy. **The Lobby** is the application shell; modules are independent workspaces that use shared platform services rather than maintaining their own copies of identity or common player data.

## Run locally

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. To verify a production build:

```sh
npm run build
npm run preview
```

## Current scope

- Application shell and global player/notification header
- Lobby overview with World Situation metrics
- Seven module workspaces: World, Discovery, Quests, Guilds, Communications, Inventory, Player
- Responsive mobile and desktop layouts
- Supabase-backed anonymous player sessions and shared profile bootstrap
- Shared services for profiles, preferences, module progress, notifications, realtime subscriptions, and avatar storage
- Versioned SQL migrations for the current shared schema and World Situation metrics

## Platform architecture

The current implementation is the working baseline. Its canonical shared services and module integration rules are documented in [the Platform Contract](./docs/PLATFORM_CONTRACT.md).

Important boundaries:

- Supabase Auth user UUID is currently the canonical player identity used by the Lobby and shared tables.
- Email is private authentication data; public profile data lives in `profiles`.
- Guest sessions are first-class and are upgraded by linking an email to the existing identity.
- Modules use the shared `module_progress` table and common service API; module-specific domain tables remain owned by their module.
- The browser uses only the Supabase publishable key. Service-role credentials must never enter the client bundle.
- Additive migrations are the default. Do not introduce a second player identity model or parallel versions of shared tables/services.

The older Release 0 foundation proposal in PR #61 is retained as architectural reference, not as a migration to merge wholesale. Its separate `players` / `auth_user_id` identity model and seed-account assumptions conflict with the working Supabase-auth-backed implementation and later product decisions. Any useful domain schema from that proposal must be reconciled table-by-table through new reviewed migrations.

This web application lives in `web/` and does not replace the existing Android messenger project.

## Supabase setup

1. Apply `web/supabase/migrations/202612070001_shared_platform_foundation.sql` in the Supabase SQL Editor.
2. Apply `web/supabase/migrations/202612070002_world_metrics.sql`.
3. Apply `web/supabase/migrations/202612070003_auth_sessions.sql` to enable the signed-in player's device/session inventory.
4. Apply `web/supabase/migrations/202612110001_latent_quest_engine.sql` to create the shared primitive catalog, reusable quest compositions, primitive proposals, quest records, and immutable quest versions.
5. Apply `web/supabase/migrations/202612120001_flexible_quest_context.sql` to support variable participant counts, team structures, and optional location scopes.
6. In Authentication → Sign In / Providers, enable the Email provider, Anonymous Sign-Ins, and Allow Manual Linking. Keep email confirmation enabled. Guest sessions let players enter without registering; verifying an email upgrades that same identity rather than creating a second player. Existing-account login sends a passwordless magic link with account creation disabled.
7. In Authentication → Email Templates, configure the Change Email Address template for guest account linking and email changes. Keep the Magic Link template configured to send the standard confirmation URL so sign-in links can return to the Lobby.
8. In Authentication → URL Configuration, set the Site URL and add this Redirect URL: `https://serendipitous-adv.github.io/urban-alchemy/`.
9. In GitHub repository settings, add these Actions repository variables (not secrets):
   - `VITE_SUPABASE_URL`: the project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY`: the project's publishable key
10. Re-run the Deploy The Lobby workflow when configuration changes. The browser bundle must never contain a Supabase secret/service-role key.

Guest sessions persist on the same browser/device. Clearing browser data or moving to another device loses an unlinked guest identity; linking a verified email makes that identity recoverable.

For local development, copy `.env.example` to `.env.local` and fill in the same two values.


## Account access and sessions

- Guests can explore without registering. Sign Up links a verified email to the current guest identity, preserving its player UUID and progress.
- Log In sends a magic link to an existing email account and does not create a new account. Logging in from a guest browser replaces that browser's guest session; link the guest identity first if its progress matters.
- Email-linked players can sign in on multiple devices. Each browser/device maintains its own persistent session.
- Log Out ends only the current browser/device session and starts a fresh guest identity on that device.
- Player → Devices lists session metadata and offers **Sign Out All Other Devices**. Supabase revokes the other sessions' refresh tokens; already-issued access tokens can remain valid until their configured expiry. Supabase's supported client API revokes all other sessions together rather than one selected session.
- The session inventory RPC exposes only the signed-in player's session metadata. It does not expose refresh tokens or IP addresses.


## Contributing and extending the platform

- [Contributing guide](./CONTRIBUTING.md)
- [Module development guide](./docs/MODULE_DEVELOPMENT.md)
- [Platform contract](./docs/PLATFORM_CONTRACT.md)

These guides distinguish current implementation from future direction. Urban Alchemy is evolving toward independently developed modules and alternative interfaces through incremental, reviewable changes—not a runtime plugin system or a wholesale rewrite.


## Quest engine foundations

The Quest Workshop distinguishes two independently playable formats:

- **Side Quest:** one player.
- **Quest:** a coordinated team of three players.

An Adventure is a future composition made by linking any combination of multiple Side Quests, Quests, or both. The Quest Engine does not create Adventures or prescribe their composition rules. Quest definitions remain structured and versioned so a later Adventure Engine can explore relationships between them. Time and location are optional quest details, never universal prerequisites or mandatory matching keys.

The future Adventure Engine may discover and suggest relationships that players could develop into shared experiences. It is intentionally outside this Quest Engine implementation: no visual scripting, automatic quest linking, or fixed Adventure taxonomy is introduced here. Primitive compatibility is advisory for composer suggestions, not a gate that prevents creators from assembling other combinations.
