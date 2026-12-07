# Security, Identity, and Permissions

**Release:** 0  
**Status:** Baseline security contract.

## Authentication

Supabase Auth is the initial authentication provider.

- Email registration and verification are required for account-linked Player creation.
- Passkeys may be enabled when supported by the selected Supabase Auth configuration; do not assume passkey availability without verifying the provider's current support and configuration.
- Authentication credentials, recovery secrets, and email addresses remain in the auth provider.
- The Player profile contains a pseudonymous username and public profile fields, not an email address.
- A user may browse and play public content without registering.
- Seed creation, possession, sharing, planting, and discovery do not require authentication. Player attribution is optional and must never be treated as ownership or a prerequisite for the Seed to exist.
- Anonymous browser progress is local-only until a deliberate account-linking feature is implemented.

## Authorization

Authentication answers **who is signed in**. Authorization answers **what that user may do**.

Use role and relationship checks, not a single global admin flag.

Initial permission concepts:
- Player: manage own profile and preferences.
- Quest creator: manage own draft quests and versions.
- Quest steward: moderate instances and review completions where authorized.
- Guild steward: manage that Guild's membership and settings.
- Patch steward: manage that Patch's public metadata and local curation.
- Platform administrator: restricted operational role; never assignable by a client.

Roles must be scoped to the relevant entity wherever possible.

## Row-level security

- Enable RLS on every table exposed through Supabase APIs.
- Default to deny. Add explicit policies only when the owning module is implemented.
- Never use a service-role key in browser or mobile code.
- Use trusted server code or carefully reviewed database functions for privileged actions.
- Test both allowed and denied access paths.
- Public read access should be deliberate and limited to published records and safe fields.

The Release 0 migration enables RLS but intentionally does not add permissive policies. The database is not ready for direct client use until the next release adds and tests policies.

## Sensitive operations

The following must be server-authoritative:
- Administrative moderation of abusive Seed plantings or content, where applicable. Seed creation and discovery themselves are not privileged operations.
- Changing membership or steward roles.
- Publishing or archiving Quests and Guilds.
- Approving completions where review is required.
- Issuing inventory rewards.
- Creating, correcting, or reversing ledger entries.
- Moderation and administrative actions.

For economic records, use append-only ledger entries and compensating entries. Never accept a new balance from a client.

## Privacy and safety

- Do not expose email addresses in public APIs, search results, or public profile records.
- Do not require precise location for general participation.
- Make location sharing optional and scoped to the relevant activity.
- Avoid collecting raw player-content logs or unnecessary behavioral telemetry.
- Provide clear visibility rules for messages, guild membership, profile fields, and evidence.
- Evidence uploads are disabled until storage access, retention, moderation, and deletion policies are defined.
- Account deletion and data export requirements must be implemented before broad public launch.

## Secrets and environments

- Commit only public configuration values and placeholders.
- Keep Supabase service-role keys, database passwords, and auth secrets in GitHub Actions secrets or the hosting provider's secret manager.
- Use separate development and production projects when practical.
- Never paste secrets into issues, pull requests, chat, source files, or client-side environment variables.
- Public Supabase URL and anon key are designed for client use only when RLS and policies are correctly configured; they are not substitutes for authorization.

## Security acceptance criteria

A module is not ready to go live until:
1. RLS is enabled on all exposed tables.
2. Positive and negative permission tests pass.
3. A user cannot act as another Player by changing a request parameter.
4. Privileged operations are server-authoritative.
5. No secret is present in the built frontend bundle.
6. Public endpoints expose only intended public fields.
7. Audit-relevant actions create attributable records.
