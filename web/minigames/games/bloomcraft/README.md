# Bloomcraft

Bloomcraft is a custom, mobile-first image-to-coloring game. Its gameplay follows familiar relaxing color-by-number conventions: choose a numbered color, tap matching regions, watch the original artwork emerge, and track completion.

## Image-to-coloring engine

Players can import PNG, JPEG, and WebP images, including AI-generated artwork. The browser processes the image locally:

1. Resize to a mobile-friendly working resolution.
2. Quantize pixels into a configurable set of representative colors using iterative clustering.
3. Find connected components within each color group.
4. Merge tiny fragments into neighboring regions.
5. Build a region map and numbered palette from the original image.

This is image segmentation, not a line-art or stencil detector. The source image does not need outlines or closed shapes. The game renders unfilled regions as a softened monochrome version of the original and reveals selected palette colors as regions are completed.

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
