# Batch 4: line-first florals (20 designs)

Built from `references/florals/style-sheet.md`, after studying the reference photos (yours and historic pietra dura).

## What changed from batch 3
- **Flowers are line-first.** Each flower is one silhouette divided by deliberate cuts, so pieces never overlap.
  - **Gardenia:** 5 pointed pinwheel petals, 5 offset inner petals, and spiral cuts that land exactly in the notches.
  - **Camellia:** two scalloped rings.
  - **Five-petal:** the Florentine and London-floor style.
  - **Rosette:** Mughal style, one piece plus a center.
  - No stamen dots. One stone per flower.
- **Vines are continuous.** Each branch and its scrolls fuse into one piece (the engine's keyed `merge`). Vines end under flowers, scrolls end in a round bulb, and stems bow into an S before curling.
- **Leaves float.** Each leaf is one whole almond piece lying beside its vine, as in your gardenia references, so there are no leaf/vine joints.
- **Spacing rules:** at least 0.5 in between unrelated elements (0.42 in leaf to vine), so ground pieces stay wide.
- **Paint order:** leaves, then vines, then buds, then flowers.

## Measured against batch 3 (same engine checks)
| | Batch 3 | Batch 4 |
|---|---|---|
| Pieces under 0.5 sq in | 47.9% | 7.8% (mostly flower centers) |
| Fragile pieces | 2.7% | 0.3% |

## Engine changes
- `shape` parts accept `holes`.
- `merge` accepts a key, so only parts sharing the key fuse.

## Bug fixed
A rounding error (NaN) in the petal cut curves silently dropped whole petal rings at some flower sizes. A sweep from R 1.5 to 5 now passes for every flower type.
