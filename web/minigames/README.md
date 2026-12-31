# Urban Alchemy Mini-Game Contributions

This directory is the community game package boundary. Player contributions belong only under `games/<game-id>/`; the SDK, runtime, catalog generator, application, workflows, and database migrations are platform-maintained.

## Package format (v1)

Each game directory contains:

- `manifest.json` — validated metadata and runtime contract.
- `game.js` — browser JavaScript entrypoint.
- `README.md` — optional author notes and attribution.
- `assets/` — optional local assets.

Example manifest:

```json
{
  "schema_version": 1,
  "sdk_version": 1,
  "quest_id": "00000000-0000-4000-8000-000000000000",
  "id": "first-light",
  "title": "First Light",
  "description": "A tiny cooperative pattern puzzle.",
  "entrypoint": "game.js",
  "instructions": ["Study the pattern.", "Repeat it in the same order."]
}
```

New Quest submissions include their Quest UUID in `quest_id`; it connects the published game back to its Quest. The submission service generates a permanent UUID for each game and stores it in `ua_minigame_submissions.game_id`. It derives the manifest/package folder slug; players never provide a game ID. The entrypoint is always `game.js`. External dependencies, remote scripts, and external network requests are not part of v1.

## Runtime contract

A game registers one mount function:

```js
window.UA_MINIGAME.register({
  mount(root, api) {
    // Build the game inside root.
    // api.emit(name, payload) sends a bounded event request to the host.
  }
});
```

The v1 bridge is deliberately narrow. It does not expose Supabase, authentication tokens, player email, arbitrary database access, party membership, or XP awarding. Events are untrusted requests; Urban Alchemy must validate them server-side before recording participation or progression.

## Security boundary

The preview helper uses an iframe with only `allow-scripts`, an opaque origin, a restrictive CSP, no network access, and a message bridge that accepts only bounded, allowlisted events from that exact iframe. Do not add `allow-same-origin`, `allow-top-navigation`, `allow-popups`, or external script access.

Static validation rejects known browser escape/network/storage APIs and enforces file and package size limits. Static checks are not a proof that arbitrary code is harmless. The sandbox is mandatory, and production hosting should additionally isolate execution on a dedicated origin before broad public use.

## Player submission pipeline

The Supabase Edge Function `submit-minigame` authenticates the current UA player, requires an active verified account, confirms that the target quest is published, validates the package, creates a bot-owned branch, and opens a draft PR using the configured GitHub App identity or repository-scoped deployment token. Players do not need a GitHub account or repository permissions; the PR and package metadata preserve the UA player UUID as contributor attribution.

Quest creator approval and maintainer merge are separate gates. This initial foundation creates a draft PR and records its traceability; it does not automatically publish games, award XP, or treat a PR merge as quest completion.

See [the contribution pipeline specification](../docs/MINIGAME_CONTRIBUTION_PIPELINE.md) for setup, required secrets, review policy, and deployment steps.
