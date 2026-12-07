# God's Eye View embed

Urban Alchemy owns the World module, platform navigation, player identity, and future UA geographic layers. God's Eye View is an independently hosted map renderer embedded only inside the World module's Overview tab.

## Runtime URL

The public runtime configuration is `web/public/world-config.json`:

```json
{
  "mapEmbedUrl": "https://YOUR-GEV-HOST.example"
}
```

Leave the value empty until the map service is deployed. The Lobby reads this file at runtime, so connecting or changing the map host does not require putting provider credentials into the browser bundle. The interface adds `?embed=1` automatically.

Only use an HTTPS URL in production. HTTP is accepted only for localhost development.

## God's Eye View host configuration

Configure the GEV host's `GEV_EMBED_FRAME_ANCESTORS` to authorize the exact Urban Alchemy origin:

```
https://serendipitous-adv.github.io
```

Keep the upstream embed mode enabled with `?embed=1`. Do not use `*` for the frame ancestor allowlist. Preserve GEV's server-side handling of private provider credentials; never put server secrets in `world-config.json` or the UA frontend.

## Navigation boundary

The iframe is contained inside the World module content. The Urban Alchemy header, player identity, status bar, and Return to Lobby controls remain outside the iframe and remain available. The map does not own UA routing or authentication.

## Future layer integration

UA geographic records and layer definitions remain owned by Urban Alchemy. A later, explicit postMessage contract can send selected, public layer data to the map and receive selected-feature events. Do not expose Supabase service-role credentials or private player data to the embedded map. No layer bridge or geographic database migration is introduced by this initial embed frame.
