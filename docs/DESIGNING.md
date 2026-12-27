# Designing with real tile

For the AI that designs. Read it once before the first design of a job.

## One idea
- Say the idea in one sentence before any call: what one feels, and where the eye rests. “Night at the floor, light at the top.” If the sentence needs an “and also”, take that part out.
- The whole room serves it: walls, floor, niche, curb, grout and metal. One surface speaks, the others are calm and take their color from it.
- No scene from a postcard: no beach, sunset or mountains drawn in tile. Take the light, the depth or the rhythm of the place instead.

## Tile first, picture second
- Choose the shape and the pattern before the colors. Small shapes (cubes, penny rounds, hexagons of 2 in, fans, pickets) carry a picture; large tile carries one large, slow change or none.
- A figure needs about 8 tiles across to be read. A fade needs at least 8 rows from end to end.
- 3 to 6 tones of one series and size. Put them in order from dark to light by their real color (`find_products` gives it) and leave out a tone that jumps to another hue: one beige between greens looks like dirt.
- Patterned tile is a figure already. Turn it (`turn`) for a large order, or let it thin out into the plain tile of its series. One patterned tile in a room.
- Glossy hand-made tile is lively by itself: two or three tones are enough.

## Laying it out
- Offset or upright rows hide the steps of a fade. In straight rows the steps line up and look blocky.
- Let neighbors mingle: `spread` 1 to 2 for a fade, 0 only for a clean border.
- A band all round at one height looks like a belt. Let its edge wander (`noise`) or end it at something real: niche, counter, bench.
- Dark low, light high keeps a small shower open. A glow belongs behind something: range, tub, bench.
- Grout close to the middle tone keeps the picture whole. Grout that stands out draws every tile: only for a shape worth drawing.
- One shape can thin out into another, or a wall can end along the outlines of its tile against paint: `drift_tile`. Let it be long and uneven; a short one looks like a mistake.
- The floor of a shower is small, matte and calm.

## Look, and be hard on it
Look at the whole from the entrance, then as a realistic picture. Ask: what do I see first, and is it the idea? Does it look like a mistake anywhere? Would one part less be better? Most designs need a second round and few a fourth; if the third is still weak, the idea is, not the numbers.
Then `check_job`. Tile of one series can differ in thickness, and cuts at an edge can be thin.

## Six that worked
`lay_tile` with the `surfaces`, then `compose` on the same ones; a color stands here by its name and is given as {"product", "item"} like the first tile. Change tile, tones and numbers to fit; the reasons are what carries over.

1. **A dark glow behind the range.** Cubes read as depth, so the dark seems to open.
   `lay_tile` {"tile": {"product": "daltile-color-wheel-retro-glossy-3d-cube-mosaic-2-x-3", "item": "Galaxy, 2 x 3 mosaic"}, "pattern": "cubes", "grout": "grout-grey"}
   `compose` {"tiles": {"a": Galaxy, "b": Peacock, "c": Waterfall, "d": Spa}, "paint": [{"tiles": ["a", "b", "c", "d"], "tone": "smooth(6, w * 0.5, dist(w / 2, h * 0.35))", "spread": 1.6}]}
2. **Deep water rising to light, round three walls.** Upright tile, half offset, so that no row shows.
   `lay_tile` {"tile": {"product": "marazzi-zellige-neo-handcrafted-glossy", "item": "Petrolio, 3 x 12"}, "pattern": "running-bond", "turned": 90, "grout": "grout-grey"}
   `compose` {"tiles": {"deep": Petrolio, "mid": Cielo, "pale": Gesso}, "paint": [{"tiles": ["deep", "mid", "pale"], "tone": "smooth(0.12, 0.9, y / h + (noise(x / 14, y / 30, 5) - 0.5) * 0.35)", "spread": 1.2}]}
3. **Soot fading to bone on a chimney.** Matte tile and one direction; nothing else in the room moves.
   `lay_tile` {"tile": {"product": "daltile-color-wheel-linear-matte", "item": "Matte Black, 2 x 8"}, "pattern": "running-bond", "turned": 90, "grout": "grout-grey"}
   `compose` {"tiles": {"a": Matte Black, "b": Matte Chalkboard, "c": Matte Suede Gray, "d": Matte Urban Putty, "e": Matte Biscuit}, "paint": [{"tiles": ["a", "b", "c", "d", "e"], "tone": "smooth(0.05, 0.95, y / h)", "spread": 1.4}]}
4. **Moons that rise and thin out.** Every second row upside down makes full circles of half moons; the plain tile of the series takes over upward, and a dark base holds it.
   `lay_tile` {"tile": {"product": "daltile-stencil-half-moon-matte", "item": "Indigo, 4 x 12"}, "pattern": "grid"}
   `compose` {"tiles": {"moon": half moon Indigo, "deep": {"product": "daltile-stencil-matte", "item": "Indigo, 4 x 12"}, "pale": {"product": "daltile-stencil-matte", "item": "White, 4 x 12"}}, "paint": [{"tiles": ["moon"]}, {"tiles": ["pale"], "where": "noise(col * 0.9, floor((row + 21) / 2) * 0.9, 3) < (y / h - 0.5) / 0.4"}, {"tiles": ["deep"], "where": "y / h < 0.33"}], "turn": "rows"}
5. **Star and cross floor in two colors.** The shape is the design: nothing to compose. Walls stay plain.
   `lay_tile` {"tile": {"product": "marazzi-constellaire-matte-star-handcrafted", "item": "Nebula, 8 x 8"}, "pattern": "star-cross"}
6. **Large rings from one crescent.** A calm grid that is only turned.
   `lay_tile` {"tile": {"product": "marazzi-scenario-crescent-matte", "item": "Blu Crescent, 8 x 8"}, "pattern": "grid"}, then `compose` {"turn": "circles"}
