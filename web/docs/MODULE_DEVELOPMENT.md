# Module Development Guide

This guide describes how to add to the current Urban Alchemy platform while keeping a path open for independently developed modules and alternative interfaces.

## What a module means today

A module is an independently owned area of platform behavior and data. Examples include Guilds, Communications, Quests, World, and Inventory.

The current Lobby is not yet a runtime plugin host. Modules are integrated into the TypeScript application through explicit imports, navigation metadata, and service functions. Do not describe this as a dynamic plugin system or assume third-party code can be loaded safely at runtime.

The near-term goal is **clear ownership and replaceable interfaces**, not a marketplace or a wholesale application rewrite.

## Ownership and dependency direction

Use these rules when adding or changing behavior:

1. A module owns its canonical domain records, validation, and domain operations.
2. Other modules may use documented service functions or published read models. They must not directly mutate another module's tables.
3. Shared platform services own capabilities used across domains: identity, profiles, preferences, progress, notifications, storage, and realtime.
4. The Lobby owns global navigation, shell layout, and cross-module composition. It should not become the home of module-specific business rules.
5. Infrastructure adapters implement provider-specific access. Keep Supabase queries close to the owning service or adapter rather than copying them into screens.
6. Interfaces render and coordinate capabilities; they should not become a second source of domain truth.

Prefer this dependency direction:

```text
Alternative interfaces / Lobby
             |
             v
     Module service APIs
             |
       +-----+------+
       |            |
       v            v
 Shared platform   Owning module
 services          domain services
       |            |
       +-----+------+
             |
             v
    Infrastructure adapters
       (Supabase today)
```

This is a responsibility guide, not a requirement to create every box as a directory today.

## Adding a module or capability

Before writing code:

- Identify the canonical owner of the data and behavior.
- Check whether a shared service already provides the needed capability.
- Define the smallest typed service functions another interface would need.
- Decide which operations are public reads, authenticated actions, or privileged writes.
- If persistent data is required, design the migration, indexes, RLS, grants, and trusted write path together.

Implement the domain operation in the owning service. Keep UI rendering and event handling as consumers of that operation. Export stable functions from the shared service entry point only when they are genuinely platform-wide; do not turn that entry point into a dumping ground for every module.

## Cross-module work

Cross-module relationships should be explicit. For example, a Guild may link to a Communications forum, but Communications owns the forum and its posts. The Guild should use the Communications API for forum behavior rather than duplicate forum tables or mutate forum records itself.

Until a durable domain-event system is implemented, use explicit service/API calls for cross-module actions. Realtime is a delivery/update mechanism, not the source of truth. Do not invent client-authored events or assume an event bus exists.

## Extending the interface

A new interface should consume the same domain services and trusted operations as the Lobby. It should not create parallel identity, permission, or domain rules.

The current codebase does not yet expose a formal interface SDK or runtime module registration API. When a second real interface or independently built module needs one, introduce the smallest typed contract that serves that concrete use case, then demonstrate it with a working consumer. Avoid speculative plugin loaders and arbitrary third-party runtime code.

## Content versus code

Use content files for material that should not require a code change to edit, such as explanatory text, tutorial copy, and static documentation. Use TypeScript for behavior, validation, interactions, and integration with platform services.

Interactive tutorial formats and content manifests can be introduced when the first tutorial experience needs them. Do not invent a content schema before there is a real authoring workflow to support.

## Testing and verification

At minimum, run `npm run build` from `web/`. For changes involving permissions or persistent data, verify the relevant authenticated and unauthenticated paths, and include the migration and RLS behavior in review. Add automated tests when a rule can be isolated and repeated reliably; the current CI build is not a substitute for permission or end-to-end tests.

## Current limitations (intentionally explicit)

- The Lobby currently uses a central application entry point and HTML-string rendering.
- Guilds and Communications have service modules, but their UI/workflow boundaries are still being separated from the shell.
- The shared service index is a convenience export, not a complete platform SDK.
- Supabase is the current backend adapter; a provider-neutral repository layer has not been built.
- There is no general event bus, runtime plugin loader, module marketplace, or formal external developer SDK.

These are known stages of evolution, not promises that those systems already exist.
