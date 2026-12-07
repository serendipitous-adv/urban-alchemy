# Urban Alchemy — The Lobby

A standalone, mobile-first web interface prototype for Urban Alchemy. The visual direction is a calm, retro-futurist cockpit / command bridge. **The Lobby** is the player's home base; each module opens as its own workspace and provides a persistent return-to-Lobby action.

## Run locally

From this directory:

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
- Lobby overview with world-situation visualization
- Seven module launch tiles: World, Discovery, Quests, Guilds, Communications, Inventory, Player
- Independent module workspaces with contextual tabs
- Return-to-Lobby behavior and Escape-key shortcut
- Responsive mobile and desktop layouts
- Supabase-backed anonymous player sessions and shared profile bootstrap
- Shared progress, preferences, notifications, realtime and avatar-storage services
- Versioned SQL migration for the common platform schema

This is intentionally isolated in `web/` so it does not alter the existing Android messenger project or its active pull-request work.

## Supabase setup

1. Apply `supabase/migrations/202612070001_shared_platform_foundation.sql` in the Supabase SQL Editor.
2. In Authentication → Sign In / Providers, enable the Email provider, Anonymous Sign-Ins, and Allow Manual Linking. Keep email confirmation enabled. Guest sessions let players enter without registering; verifying an email upgrades that same identity rather than creating a second player.
3. In Authentication → Email Templates, open **Change Email Address** and use the OTP variable `{{ .Token }}` in the message body (rather than a confirmation-link-only template). The player enters this six-digit code in the lobby.
4. In Authentication → URL Configuration, set the Site URL and add this Redirect URL: `https://serendipitous-adv.github.io/urban-alchemy/`.
5. In the GitHub repository settings, add these Actions repository variables (not secrets; the publishable key is designed for browser use):
   - `VITE_SUPABASE_URL`: the project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY`: the project's publishable key
6. Re-run the Deploy The Lobby workflow. The browser bundle must never contain a Supabase secret/service-role key.

Guest sessions persist on the same browser/device. Clearing browser data or moving to another device loses an unlinked guest identity; linking a verified email makes that identity recoverable.

For local development, copy `.env.example` to `.env.local` and fill in the same two values.
