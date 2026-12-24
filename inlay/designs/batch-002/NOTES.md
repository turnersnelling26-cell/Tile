# Batch 2

24 candidates from procedural growers (`generate.js`), made in response to batch 1's findings.

- **Vine fields (12):** Poisson-spaced flower nodes joined by a minimum spanning tree of S- and C-curved vines. Leaves alternate along each vine, scroll tendrils curl off it, and small sprigs fill open space. An occupancy map keeps parts from colliding.
- **Damask (3):** the same grower, mirrored about the vertical axis.
- **Runners (3):** one meandering vine along a 48 in border.
- **Ogee lattices (2), scallop fans (2), zellige fields (2):** geometric all-over patterns.
- All are rectangular, edge to edge, in 3 to 7 natural stones. They run 200 to 750 pieces each.

## Engine changes made for this batch
- Painter only compares parts whose boxes overlap, so large designs stay fast.
- Rounded petals (`flower` with `pet: "round"`).
- Tip rounding now allows for the joint, so finished pieces stay at the minimum width.
- Seams slide their cut line to avoid creating slivers.
- Narrow ground channels are rounded, and the trimmed bits go to the neighboring stone.

Ratings: see the rating app (batch 2 loads from `batches/batch-002.json` beside the page).
