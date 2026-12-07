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
- No backend, authentication, live data, or persistent player state yet

This is intentionally isolated in `web/` so it does not alter the existing Android messenger project or its active pull-request work.
