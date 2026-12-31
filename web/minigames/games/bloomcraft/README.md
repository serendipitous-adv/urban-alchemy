# Bloomcraft

Bloomcraft is a touch-first procedural botanical illustration and coloring studio.

## The composition engine

Each canvas receives a deterministic random seed. The seed drives the arrangement and variation of layered landscape shapes, woodland trees and canopy, flower stems, individually shaped petals, flower hearts and seeds, leaves, ferns, mushrooms, butterflies, vines and ground details. Four scene families provide distinct starting worlds: enchanted woodland, wildflower meadow, glasshouse garden and tropical paradise. A density setting controls how elaborate the composition becomes; generating a variation creates a new seed.

The artwork is generated locally in the sandbox as inline SVG. It has no remote assets, scripts, dependencies or network calls. Each enclosed illustrated region is a separately selectable fill target. Seeded region IDs preserve a player's fills when the same composition is reopened.

## Studio features

- Four procedural scene families and four density levels.
- Multiple saved works with individual seeds, region fills, background choices and composition transforms.
- Seven fill styles: watercolor, pastel, chalk, ink, metallic, glass and gradient.
- Sixteen-color palette.
- Eight configurable canvas backgrounds.
- Composition editor to select, move and resize generated scene elements.
- Regenerate a composition without changing other saved works.
- Automatic save and gallery resume through the host game-state bridge.

## Runtime and security

The game uses the standard UA_MINIGAME registration contract. It stores game state only through the supplied bridge and emits the standard game_started event. It does not access Supabase, authentication, browser storage, external services or network APIs.
