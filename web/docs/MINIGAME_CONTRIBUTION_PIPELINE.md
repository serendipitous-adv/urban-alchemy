# Community Mini-Game Contribution Pipeline

## Goal

Let a player contribute code to a published Quest without needing Git, a GitHub account, repository access, or a local development environment. Urban Alchemy authenticates the player, records their original UA UUID, validates a constrained game package, and opens a draft pull request through a GitHub App.

This is the first infrastructure foundation. It is not yet a complete public creator-review UI or a public game catalog.

## Trust boundaries

1. **Player browser:** untrusted. It sends a manifest and package files to the Edge Function.
2. **Supabase Edge Function:** authenticates the caller, requires `ua_is_active_player()` and `ua_is_verified_player()`, checks the target Quest is published, validates the package, and calls GitHub with a short-lived installation token.
3. **GitHub repository:** source of truth for game source and review history.
4. **Supabase submission table:** source of truth for UA player UUID, quest association, status, PR number/URL, branch, and commit SHA.
5. **Sandbox:** executes contributed code in a scripts-only opaque-origin iframe. Its messages are untrusted requests, never authoritative progression events.

## GitHub App setup

Create a GitHub App and install it only on `serendipitous-adv/urban-alchemy`.

Required repository permissions:
- Contents: Read and write
- Pull requests: Read and write
- Metadata: Read-only (implicit)

The App does not need Actions administration, workflow write, issues write, or organization administration. Generate a private key and note the App ID and installation ID.

Configure these Supabase Edge Function secrets:

| Secret | Value |
|---|---|
| `SUPABASE_URL` | Existing project URL |
| `SUPABASE_ANON_KEY` | Existing publishable/anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Existing service-role key; server-side only |
| `GITHUB_APP_ID` | GitHub App ID |
| `GITHUB_APP_PRIVATE_KEY` | GitHub App PEM private key (newlines may be escaped) |
| `GITHUB_APP_INSTALLATION_ID` | Installation ID for the repository |
| `GITHUB_REPOSITORY` | `serendipitous-adv/urban-alchemy` |
| `APP_ORIGIN` | Exact deployed origin, e.g. `https://serendipitous-adv.github.io` |

The function checks the browser Origin against `APP_ORIGIN`. If the app is deployed under a project path, the Origin is still the origin only (scheme + host), not the path.

Deploy:
```sh
supabase functions deploy submit-minigame
supabase secrets set SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... GITHUB_APP_ID=... GITHUB_APP_PRIVATE_KEY=... GITHUB_APP_INSTALLATION_ID=... GITHUB_REPOSITORY=serendipitous-adv/urban-alchemy APP_ORIGIN=https://serendipitous-adv.github.io
```

Do not put any of these secrets in Vite variables, browser code, the repository, or a player-submitted package.

## Submission request

The authenticated client invokes `submit-minigame` with:

```json
{
  "submission_id": "a client-generated UUID",
  "quest_id": "published quest UUID",
  "manifest": {
    "schema_version": 1,
    "sdk_version": 1,
    "id": "first-light",
    "title": "First Light",
    "description": "A short description of the game.",
    "entrypoint": "game.js",
    "instructions": ["Read the instructions."]
  },
  "files": [
    { "path": "game.js", "content_base64": "..." }
  ]
}
```

The Edge Function:
- verifies the Supabase bearer session and confirmed email;
- checks both active-account and verified-player RPCs;
- checks that the Quest is published;
- accepts only `game.js`, optional `README.md`, and files under `assets/`;
- applies package size limits and a static prohibited-API scan;
- creates a traceability row before writing to GitHub;
- writes a branch under `minigames/<slug>-<submission-uuid>`;
- opens a **draft** PR against `main`;
- records the exact PR and commit in `ua_minigame_submissions`.

The platform bot opens the PR. A player does not need a GitHub account. The PR body and database record retain the original UA player UUID.

## Review and publication policy

- PR creation is not approval.
- Automated validation is not creator approval.
- Quest creator approval is not maintainer merge authorization.
- A PR must remain draft until the creator review UI and commit-bound approval mechanism are implemented.
- A new commit invalidates approval of the previous commit.
- Only authorized maintainers merge.
- Publishing a game does not automatically award XP or complete a Quest.
- Do not automatically execute code from a draft PR in the production origin.

The next integration step is a creator review surface that binds approval to the PR head SHA and a protected required check. Then add a maintainer-controlled merge/publish workflow and a read-only published game catalog.

## Package and sandbox

See `web/minigames/README.md` for the v1 manifest and API. The sandbox helper sets `sandbox="allow-scripts"`, uses an opaque origin, disallows network connections through CSP, and accepts only bounded allowlisted events from the exact iframe window.

Static checks are defense in depth, not a complete malware detector. The production runtime should be hosted on a dedicated origin and receive independent security review before broad public code execution.

## Current limitations

- No in-app game editor or submit button is wired yet; the Edge Function and typed client service are foundations for that UI.
- GitHub App credentials and Supabase deployment secrets must be configured by a repository/project administrator.
- Creator approval UI, commit-bound required check, maintainer merge flow, catalog publication, multiplayer, and progression integration remain future phases.
