# Urban Alchemy Mini-Game Contribution Pipeline

## Player flow

1. Open a published Quest and find **Community contributions → Mini-games**.
2. Expand **Make a mini-game**, enter its title, description, and short instructions. The backend assigns and stores the permanent game ID; players never need to create one.
3. Edit the starter JavaScript and use **Preview game**. Preview code runs in the scripts-only opaque-origin iframe; it does not receive Supabase credentials, player data, or network access.
4. Submit for review. The server validates the package, records the permanent UA player UUID and Quest UUID, creates a bot-owned draft pull request, and returns its PR link.
5. The Quest creator can approve, request changes, or decline. Approval records the exact Git commit SHA that was reviewed.

Players do not need GitHub accounts or repository access. A changed version is submitted as a new contribution; the original record remains traceable.

## Creator approval and maintainer publication

Creator approval is a required content gate, not publication. The `approved_head_sha` column records the exact commit approved by the creator.

Before merging a contribution, a maintainer must:
- Confirm the PR belongs to the submission and its Quest.
- Confirm the PR head SHA exactly matches `approved_head_sha` shown in the Quest contribution record.
- Confirm the package validation workflow passed and review the code and assets.
- Mark the draft PR ready and merge it to `main` only after those checks.

Never merge a PR whose head has changed since creator approval. A new commit requires a fresh creator review.

After merge, the Pages build discovers packages with a matching `quest_id` in `manifest.json`. The published game appears in that Quest's Mini-games list and runs through the same sandbox. Publication does not award XP or complete a Quest.

## Database migration

The original submission table is created by `202612270002_minigame_submissions.sql`.

Creator review requires `202612280001_minigame_creator_review.sql`, which adds `approved_head_sha` and the creator-authorized `ua_review_minigame_submission` RPC. Apply that migration in the Supabase SQL Editor before enabling creator review.

## Package format v1

Each package contains `manifest.json` and `game.js`, with optional README and local assets. Submitted manifests include the originating Quest UUID as `quest_id`. The submission service generates a permanent UUID for each game and stores it in `ua_minigame_submissions.game_id`. It also derives a collision-resistant repository folder slug from the title and generated ID. The manifest `id` is an internal package locator, not a player input. The entrypoint is always `game.js`.

The runtime bridge accepts only `game_started`, `game_progress`, and `game_completed` events. Those events are untrusted requests; they do not award XP or complete quests.

## Security and deployment

The Supabase Edge Function authenticates an active, verified player, validates the published Quest and package, and uses the configured repository-scoped GitHub identity to create a draft PR. GitHub Actions deploys the function from `web/supabase/functions/submit-minigame/`. The canonical GitHub Pages origin is the default allowed browser origin; `APP_ORIGIN` can override it if the app domain changes.

Static validation is not a proof that arbitrary code is harmless. The sandbox is mandatory. Do not add `allow-same-origin`, `allow-top-navigation`, `allow-popups`, or external script access.