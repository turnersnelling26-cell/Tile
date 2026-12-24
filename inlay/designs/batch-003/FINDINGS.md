# Batch 3 findings

20 candidates. Rated 2026-11-23. **0 kept, 15 almost, 5 rejected.**

Trend in "almost": batch 1 17%, batch 2 58%, batch 3 75%. Still no keeps.

## What the ratings say
- Colors work better in the stone view.
- **Broken geometry:** many pieces are too small (leaf fragments, petal fragments, vine pieces).
- **Vines are not cohesive:** they break where they meet leaves and flowers.
- **Flowers are busy and not one cohesive shape.** Piece curves should be intentional and follow the petals. Remove the stamen dots. The alternating white and blush petals clash.

## Root cause
Flowers and vines are built by stacking overlapping shapes, and the engine cuts whatever stays visible into pieces. So piece boundaries come from accidental overlaps, not from drawn lines. That produces fragments, busy flowers and broken vines.

## Proposed fix: line-first designs
Design the way a shop drawing is made. Draw the cut lines on purpose, and let each closed region between lines become a piece with its stone assigned. Flowers become curve networks (petal outlines, fold lines, ring scallops), vines become single continuous pieces, and a minimum piece size is enforced when the drawing is made rather than repaired afterward.
