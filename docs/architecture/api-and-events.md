# API and Event Contract

**Release:** 0  
**Status:** Conventions for future module APIs; no public API is exposed by this document alone.

## API principles

- Use a single application/API boundary over the shared PostgreSQL data model.
- Keep module routes grouped by domain, not by screen.
- Use JSON request/response bodies and UUID identifiers.
- Use ISO 8601 UTC timestamps.
- Use cursor pagination for collections that may grow.
- Validate all inputs on the server.
- Derive the acting Player from the authenticated session; never accept a client-supplied Player ID as proof of identity.
- Return stable error codes separately from human-readable messages.
- Do not expose service-role credentials to web or mobile clients.

## Resource route conventions

The following are planned resource shapes, not live endpoints:

| Domain | Planned routes |
|---|---|
| Player | `GET /v1/player/me`, `PATCH /v1/player/me` |
| Seeds | `POST /v1/seeds`, `GET /v1/seeds/{seed_id}`, `POST /v1/seeds/{seed_id}/versions` |
| Plantings | `POST /v1/plantings`, `GET /v1/plantings/{planting_id}`, `DELETE /v1/plantings/{planting_id}` |
| Encounters / Germinations | `POST /v1/plantings/{planting_id}/encounters`, `POST /v1/encounters/{encounter_id}/germinations` |
| Quests | `GET /v1/quests`, `POST /v1/quests`, `GET /v1/quests/{quest_id}` |
| Quest Versions | `POST /v1/quests/{quest_id}/versions`, `POST /v1/quests/{quest_id}/publish` |
| Instances | `POST /v1/quests/{quest_id}/instances`, `POST /v1/instances/{instance_id}/join` |
| Completions | `POST /v1/instances/{instance_id}/completions` |
| Guilds | `GET /v1/guilds`, `POST /v1/guilds`, `POST /v1/guilds/{guild_id}/memberships` |
| World | `GET /v1/patches`, `GET /v1/places`, `GET /v1/events` |
| Discovery | `GET /v1/discovery` |
| Communications | `GET /v1/conversations`, `POST /v1/conversations/{id}/messages` |
| Inventory | `GET /v1/player/me/inventory`, `GET /v1/player/me/ledger` |

## Response conventions

Successful single-resource response:

```json
{
  "data": {
    "id": "00000000-0000-0000-0000-000000000000"
  }
}
```

Collection response:

```json
{
  "data": [],
  "page": {
    "next_cursor": null
  }
}
```

Error response:

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "You do not have permission to perform this action."
  }
}
```

Do not expose SQL errors, secrets, auth tokens, or internal stack traces.

## Event contract

Cross-module events use a stable envelope:

```json
{
  "id": "event-uuid",
  "type": "quest.published",
  "version": 1,
  "occurred_at": "2026-12-07T12:00:00Z",
  "actor_player_id": "player-uuid",
  "aggregate_type": "quest",
  "aggregate_id": "quest-uuid",
  "payload": {}
}
```

- `id` is unique and supports idempotent consumption.
- `type` is namespaced as `domain.action`.
- `version` versions the payload contract.
- `occurred_at` is UTC.
- `actor_player_id` is nullable for system actions.
- `aggregate_id` is the canonical entity ID.
- `payload` contains only the minimum data needed by consumers. Consumers fetch authoritative details from the owning domain.

## Initial event names

| Event | Producer | Typical consumers |
|---|---|---|
| `player.created` | Player | Lobby, notifications |
| `seed.created` | Serendipity Network | Discovery, clients |
| `seed.planted` | Serendipity Network | Discovery, World |
| `seed.discovered` | Serendipity Network | Discovery, optional Player history |
| `seed.germinated` | Serendipity Network | Discovery, optional Player history |
| `seed.propagated` | Serendipity Network | Discovery, lineage views |
| `quest.published` | Quests | Discovery, Lobby |
| `quest.instance_created` | Quests | Discovery, World |
| `quest.participant_joined` | Quests | Lobby, Communications |
| `quest.completed` | Quests | Player, Inventory, Lobby |
| `guild.published` | Guilds | Discovery |
| `guild.member_joined` | Guilds | Player, Lobby |
| `patch.published` | World | Discovery, Lobby |
| `event.published` | World | Discovery, Lobby |
| `message.received` | Communications | Notifications, Lobby |
| `inventory.item_issued` | Inventory | Player, Lobby |
| `economy.ledger_entry_created` | Economy | Inventory, audit |

## Delivery and reliability

- Write the domain change and its outbox event in the same database transaction.
- Consumers must be idempotent: processing the same event twice must not duplicate a reward, membership, or notification.
- Do not assume delivery order across different aggregates.
- A consumer should track processed event IDs or use an equivalent idempotency key.
- Realtime is a delivery convenience, not the authoritative record. Clients must be able to reload current state from the API.

## Ownership rule

A module may subscribe to another module's events, but it must not mutate the producer's tables directly. Cross-module changes go through the owning module's API or trusted database function.
