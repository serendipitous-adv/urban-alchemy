# Supabase Backend

Urban Alchemy uses Supabase as its initial managed PostgreSQL and authentication platform.

## Release 0 status

The repository contains the initial database foundation migration. No Supabase project is connected yet, and no production credentials belong in this repository.

## Create the project

1. Sign in at https://supabase.com/.
2. Create a new project named `urban-alchemy`.
3. Choose a strong database password and store it in a password manager.
4. Choose a region close to the first expected users. The project can be migrated later if requirements change.
5. Wait for the database to finish provisioning.
6. Open **Project Settings → API** and note the Project URL and publishable/anon key. These are configuration values, not service-role credentials.
7. Keep the database password and service-role key private. Do not send them in chat or commit them to GitHub.

## Apply the initial migration

The canonical migration is:

`supabase/migrations/202612070001_release_0_foundation.sql`

For the first setup, open the Supabase SQL Editor, paste the migration contents, review the SQL, and run it against the new project. Later we should adopt the Supabase CLI and migration workflow so schema changes are reproducible from the repository.

After applying it, verify that the tables exist and that RLS is enabled. The migration intentionally does not grant broad client access. Do not connect the Lobby to these tables until Release 1 supplies explicit policies and trusted operations.

## Future application configuration

The browser application may eventually receive:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

These are public client configuration values only. Never put a service-role key or database password in a `VITE_*` variable.

For local development, use an untracked `.env.local`. For GitHub Actions, use repository secrets. Add any new environment file to `.gitignore` before storing values locally.

## Important

The free tier is appropriate for prototyping and an early pilot, not a guaranteed always-on production commitment. Review current Supabase plan limits, inactivity pausing, backup availability, and billing terms before depending on it for production.


## Seed model

Seeds are not account invitations or claimable player identities. They are portable, versioned, self-contained units of possibility. Creating, carrying, sharing, planting, and discovering a Seed does not require an account. Plantings, encounters, germinations, and propagation lineage are separate records from the Seed payload. See `docs/architecture/data-model.md`.
