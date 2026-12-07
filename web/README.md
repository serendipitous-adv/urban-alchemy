# Urban Alchemy — The Lobby

A standalone, mobile-first web interface for Urban Alchemy. The visual direction is a calm, retro-futurist cockpit / command bridge. **The Lobby** is the player's home base; each module opens as its own workspace and provides a persistent return-to-Lobby action.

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
- Supabase browser client initialized with the project's public publishable key
- No live authentication, database tables, or persistent player data connected yet

## Backend foundation

The Supabase client is initialized in `src/lib/supabase.ts`. Its URL and publishable key are browser-safe public configuration. **Never add a secret/service-role key to the frontend.**

Before enabling player data, create the database schema and Row Level Security (RLS) policies. The frontend publishable key is not a substitute for database permissions.

This is intentionally isolated in `web/` so it does not alter the existing Android messenger project or its active pull-request work.
