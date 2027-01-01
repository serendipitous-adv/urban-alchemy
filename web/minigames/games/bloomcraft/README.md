# Bloomcraft

Bloomcraft is a custom, mobile-first image-to-coloring game. Its gameplay follows familiar relaxing color-by-number conventions: choose a numbered color, tap matching regions, watch the original artwork emerge, and track completion.

## Image-to-coloring engine

Players can import PNG, JPEG, and WebP images, including AI-generated artwork. The browser processes the image locally:

1. Build a source-derived palette using iterative color clustering and perceptual CIE Lab distance for color assignment.
2. Create a boundary-aware SLIC-style superpixel field at a higher working resolution.
3. Refine seeds toward low-gradient pixels and assign pixels using source color and spatial proximity.
4. Split disconnected islands into 4-connected regions.
5. Merge undersized fragments into the closest adjacent region while preserving stronger boundaries.

The working image is now up to 640 pixels on its longest side and the default target is approximately 540 spatially coherent regions rather than roughly 1,500 tiny pieces. This deliberately favors larger, more readable coloring areas. The result remains image segmentation, not semantic object recognition.

## Gameplay

- Tap a palette swatch, then tap regions in the artwork.
- Zoom, pan, undo, reset, and view progress.
- Image segmentation runs locally in the game iframe; no image is uploaded to a remote service.
- The saved game state bridge stores a compact source preview and region fills when they fit its 18 KB state limit. Larger originals remain available during the current play session and can be re-imported after reopening.

## Current engine limits

The first engine pass uses color quantization and connected-component segmentation. It is deterministic and works with photographs and generated images, but it does not yet understand semantic objects (for example, that several differently colored petals belong to one flower). Fine detail is limited by the mobile working resolution and complexity setting. Future iterations can add semantic segmentation, smarter region merging, and improved palette grouping without changing the gameplay surface.


## Boundary-aware segmentation

The current engine uses an SLIC-style superpixel pass: compact seeds are moved toward low-gradient pixels, pixels are assigned using source-color and spatial distance, disconnected islands are split into 4-connected regions, and only tiny fragments are merged toward the closest adjacent source-color region. The palette remains derived from the imported artwork. This is intended to improve spatial coherence over flat color connected-components while keeping processing local in the browser.

This is not semantic object recognition and does not guarantee that every petal, leaf, or overlapping object is segmented as a person would. Visual acceptance against representative floral, foliage, portrait, landscape, and AI-illustration fixtures remains required before calling the engine production-quality.


## High-resolution zoom rendering

The segmentation and tile-label grid stays compact for responsive mobile processing, while the studio renders the original source image beneath a separately scaled tile mask. The display canvas is sized up to the source image's available resolution (capped at 4× the segmentation grid and 2560 px on its longest side). Tile-mask scaling uses nearest-neighbor sampling to keep region edges defined; the original artwork uses smooth sampling so its fine detail is retained. This improves zoom clarity without changing saved fills, region IDs, palette assignment, or touch-coordinate mapping.
