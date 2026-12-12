# Quest language vocabulary

The guided quest builder uses two deliberately separate layers:

1. A broad offline English vocabulary helps recognize ordinary words, inflections, and multi-word expressions.
2. Urban Alchemy's own deterministic intent rules map only clearly understood phrases to supported quest primitives.

A word being present in the vocabulary does **not** automatically make it a primitive or authorize the builder to invent an interpretation. Unmapped wording remains part of the creator's original description and is surfaced for review.

## Bundled vocabulary

The build prepares the 400,000-entry Linguabase core vocabulary from the immutable `c07b767` dataset revision. The upstream dataset declares CC0 1.0, a public-domain dedication with no attribution or share-alike requirement. Only normalized word and phrase strings are retained; no definitions, examples, or third-party dictionary text are copied.

- Source: https://huggingface.co/datasets/linguabase/linguabase
- Source file: `vocabulary/vocabulary.core.tsv.gz`
- Pinned SHA-256: `c1a2e960a6e36bb8f5902f3d9b49fa556af1ac6f1be068b1aad03882ba67cacf`
- License: CC0 1.0; no attribution required.
- Runtime: the generated compressed vocabulary is served from the same origin. No dictionary API, remote NLP service, AI model, or runtime download from the dataset host is used.

The build script verifies the pinned checksum before generating the local asset. If the source changes unexpectedly, the build fails rather than silently accepting different data.

## Important boundary

This is broad lexical recognition, not human-level comprehension. The primitive interpreter remains deterministic and conservative. Its phrase mappings will grow through explicit tests and reviewed vocabulary rules. Unknown words, names, slang, and new concepts must never be silently discarded or automatically assigned unsupported behavior.


## Deterministic intent interpretation

The builder now separates word recognition from phrase-level intent concepts. It recognizes actions, audiences, experiences, temporary qualities, time windows, and place references without assuming every concept maps directly to an executable primitive. Interpretations remain suggestions; original creator wording is preserved.

Regression example: `Players should organize an an after hours pop-up social lounge`. Expected concepts include organizing, players as audience, a social lounge experience, a temporary pop-up quality, and an after-hours time window. `After hours` must never be inferred as a duration by itself. The repeated article in `an an` must not prevent interpretation.

The interpreter is deterministic TypeScript with bundled rules. It makes no AI, paid API, or runtime network calls.
