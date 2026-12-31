# Bloomcraft

Bloomcraft is a simple, touch-first botanical coloring app.

## The bouquet collection

Five ready-to-color illustrations are included in the game: English Garden, Wildflower Gathering, Peony Reverie, Tulip Season and Orchard Blossom. Each bouquet is an inline SVG illustration with individually selectable petals, leaves, flower centers, wrapper panels and ribbon details. The artwork is bundled with the game; it does not depend on remote images, image-generation services, external libraries or network requests.

## Coloring

- Tap an outlined region to fill it.
- Choose from 18 colors.
- Change the paper background.
- Undo the last coloring action or reset the page.
- Progress is saved through the standard UA_MINIGAME state bridge.

The interface is designed for touch screens and keeps the artwork central, with the color palette and essential controls close at hand.

## Runtime and security

The game uses the standard UA_MINIGAME registration contract. It stores state only through the supplied bridge and emits the standard game_started event. It does not access Supabase, authentication, browser storage, external services or network APIs.
