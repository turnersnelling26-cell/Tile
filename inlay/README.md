# TileAI

An AI design system for stone and tile inlay (waterjet and opus sectile): it designs in cuttable tile parts instead of pixels, so every design can be cut, joined and recorded.

## Folders
- `apps/`: the four tools as standalone pages.
  - `floor-layout-lab.html`: 4 x 4 ft shower floor with field patterns, a waterjet medallion, cut checks and cut sheets.
  - `part-composer.html`: the first part-format test (acanthus medallion and desert scene).
  - `design-editor.html`: lay out designs part by part and save them as training examples.
  - `rating-app.html`: keep, almost or reject candidate designs. Its database only works in the published copy on claude.ai. On this PC, use "Rate the designs" on the start page of the app.
- `engine/`: the shared geometry and shop-rule engine (`engine.js`), stone materials, and the Clipper polygon library (6.4.2, Boost license).
- `designs/`: candidate batches with their generator, the ratings, and findings.
- `borders/`: border drawings for the app, with their generator: a repeat, a corner, and a corner that points into the room. Not rated yet.
- `docs/`: the part format specification and the training plan.
- `tools/check-designs.js`: runs a batch through the shop rules. Needs Node.js: `node tools/check-designs.js designs/batch-001/candidates.json`

## Live pages on claude.ai
- Floor layout lab: https://claude.ai/artifact/Wo6igosArvmUdPwEgD1fnb
- Part composer: https://claude.ai/artifact/Ck3LLYsTE58SAHcucADfvS
- Design editor: https://claude.ai/artifact/2YgoiabPegBV9uANfXPBpz
- Rating app: https://claude.ai/artifact/SM4h41C1bVyGAyQCrK8Cvh

## Status (2026-11-23)
- Batch 1: 30 hand-composed candidates, 0 kept, 5 almost. See `designs/batch-001/FINDINGS.md`.
- Batch 2: 24 grown candidates, 0 kept, 14 almost. See `designs/batch-002/FINDINGS.md`.
- Batch 7 (2026-12-24): 10 murals of 6 to 12 ft, drawn at full size. Not rated yet. See `designs/batch-007/NOTES.md`.
- Batch 3: 20 vine fields and runners with detailed gardenias, camellias and lilies. Loaded in the rating app. See `designs/batch-003/NOTES.md`.
