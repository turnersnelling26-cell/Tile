# Designing with real tile

For the AI that designs. Read it once before the first design of a job. What is said here comes from thirteen rooms by four AIs and the reasons of blind critics (`docs/REVIEWS.md`).

## One idea
- Say the idea in one sentence before any call: what one feels, and where the eye rests. “A curtain of brass lines parts round the mirror.” If the sentence needs an “and also”, take that part out. When the third round is still weak, the idea is, not the numbers: throw it away.
- Do not start with a fade from dark to light: it is the first thing everybody thinks of. Look for other kinds of idea first: lines, a weave, one large figure, two tones by direction, a frame round something, one tile laid with care.
- No scene from a postcard: no beach, sunset or mountains drawn in tile. Take the light, the depth or the rhythm of the place instead.
- No target: rings or a medallion about a point in the middle of a wall read as a dartboard. Put the center low and to one side, and let the lines run off the edge.

## Begin with what stands there
- Hood, mirror, niche, mantel, door and tap come first. Draw them, then let the strongest moment of the design start from one of them, frame it or pass clean behind it. A hood or mirror on the best place, a shelf across it, or a niche beside the center of a ring spoils more designs than any color.
- End tile at a corner, the ceiling, the end of the counter or a border. A field that stops on bare wall looks like a poster. A wall between two others is drawn that way with `edit_job` {"changes": [{"at": "", "set": {"room": {"snug": true}}}]}. A hearth is at least as wide as the breast.
- Under the feet and behind the stove goes what does not show dirt: no palest tile where boots land.

## Tile first, picture second
- Choose shape and pattern before colors. Small shapes (cubes, penny rounds, 2 in hexagons, fans, pickets) carry a picture; large tile carries one slow change or none.
- `find_products` with “tones” lists the colors of a series from dark to light. Take 2 to 5 of one hue; a wide step between two wants a drawn edge, not a fade. One beige between greens looks like dirt.
- A figure needs about 8 tiles across to be read, a fade 8 rows from end to end.
- The order of the tile itself is the best figure: the faces of a cube (`lean`), the direction in a herringbone, whole courses of a stack.
- Patterned tile is a figure already. Turn it (`turn`) for a large order, or let it thin out into the plain tile of its series. One patterned tile in a room.
- Glossy hand-made tile is lively by itself: two or three tones are enough, often one, in herringbone or upright.

## Draw it, do not sprinkle it
- Every change of color is a line or a mass that somebody meant. A curve needs small tile and gentle slopes: steep ones step and clot. The same figure three times over is wallpaper; one great one is a design. Blotchy `noise` over two or three tones far apart looks like camouflage; noise stretched along the tile (`noise(x / 3, y / 90)`) looks like rain or grain.
- A thin line is `contour(f, step)`, one tile wide and whole at any slope; a threshold on f breaks into dashes and clots.
- A single tile that looks lost is taken for a repair. Group it, line it up or leave it out. To thin out, `"where": "r < smooth(…)"` is cleaner than a high `spread`.
- Offset or upright rows hide steps. In straight rows they line up and look blocky.
- What is alike on both sides counts from the middle tile: `move_tile` with “center_on”, then the col and row that `compose` names.
- Grout close to the middle tone keeps the picture whole. Grout that stands out draws every tile: only for a shape worth drawing.

## The whole room
- One surface speaks. Floor, curb, niche, hearth, paint and metal share a color, a shape or a line with it: `carry_idea` right after the wall is done shows three ways side by side. One metal in the room, on the tap, trim, drain and handles. At most two strong hues, paint and wood counted.
- A wish from somebody who does not know what they want gets three designs with three different ideas (`choices`: add, then lay, compose and `carry_idea` in each), one sentence each, and one picture of all (`"picture": "picture"`). Not three colors of one idea.

## Look, and be hard on it
Look from the entrance, then as a realistic picture. A bright window patch on glossy tile hides the design: try light “graze” or “evening”. Ask: what do I see first, and is it the idea? Does anything look like a mistake? Would one part less be better? Is every word of the wish in it (“warm”, “quiet”)? You will like your own design more than others do: critics gave 0.5 to 4.5 points of 10 less. Then `check_job`: tile of one series can differ in thickness, and cuts at an edge can be thin.

## Six that worked
`lay_tile` with the `surfaces`, then `compose` on the same ones; a color stands here by its name and is given as {"product", "item"} like the first tile. Change tile, tones and numbers to fit; the reasons are what carries over.

1. **A dark glow behind the range.** Cubes read as depth, so the dark seems to open.
   `lay_tile` {"tile": {"product": "daltile-color-wheel-retro-glossy-3d-cube-mosaic-2-x-3", "item": "Galaxy, 2 x 3 mosaic"}, "pattern": "cubes", "grout": "grout-grey"}
   `compose` {"tiles": {"a": Galaxy, "b": Peacock, "c": Waterfall, "d": Spa}, "paint": [{"tiles": ["a", "b", "c", "d"], "tone": "smooth(6, w * 0.5, dist(w / 2, h * 0.35))", "spread": 1.6}]}
2. **Light falling in streaks through green**, round three walls and through the niche (`with`). Pickets stand like drops; the noise is stretched upward.
   `lay_tile` {"tile": {"product": "daltile-mythology-glossy-picket", "item": "Cyclade, 2 x 5"}}
   `compose` {"tiles": {"deep": Cyclade, "sage": Chronos, "linen": Olympus, "white": Santorini}, "paint": [{"tiles": ["deep", "sage", "linen", "white"], "tone": "smooth(-34, 46, y - (4 + 74 * noise(x / 3.2, y / 90, 5)))", "spread": 1}]}
3. **Tweed on a chimney.** Herringbone in two clay tones, one for each direction. Nothing else in the room moves; nearer tones are quieter.
   `lay_tile` {"tile": {"product": "marazzi-cotto-revival-matte-3-16-in-joint", "item": "Rust, 2 x 9"}, "pattern": "herringbone", "turned": 45}
   `compose` {"tiles": {"r": Rust, "p": Alpaca}, "paint": [{"tiles": ["r"]}, {"tiles": ["p"], "where": "lean < 90"}]}
4. **A curtain that parts round the mirror.** Every third column is a line that ends lower the further out it hangs; 1.125 is tile and joint.
   `lay_tile` {"tile": {"product": "marazzi-cotto-revival-glossy-stacked-handcrafted", "item": "Bay Crackle, 1 x 6"}, "pattern": "grid", "turned": 90}, then `move_tile` {"layer": the one `lay_tile` names, "center_on": "middle"}
   `compose` {"tiles": {"b": Bay Crackle, "o": Pollen Crackle}, "paint": [{"tiles": ["b"]}, {"tiles": ["o"], "where": "abs(round((x - w / 2) / 1.125)) % 3 == 0 && y > h * 0.83 - floor((abs(round((x - w / 2) / 1.125)) + 1) / 3) * 9.5"}]}
5. **One large star made of stars** in an entry: dark at the door, light in the middle. 8.18 is tile and joint.
   `lay_tile` {"tile": {"product": "marazzi-constellaire-matte-star-handcrafted", "item": "Nebula, 8 x 8"}, "pattern": "star-cross"}, then `move_tile` {"layer": the one `lay_tile` names, "center_on": "middle"}
   `compose` {"tiles": {"dark": star Nebula, "cross": cross Nebula, "clay": star Aries, "light": star Halo}, "paint": [{"tiles": ["dark"]}, {"tiles": ["cross"]}, {"tiles": ["clay"], "where": "max(abs(x - w / 2), abs(y - h / 2)) / 8.18 < 3.3 || (abs(x - w / 2) + abs(y - h / 2)) / 8.18 < 5.3"}, {"tiles": ["light"], "where": "max(abs(x - w / 2), abs(y - h / 2)) / 8.18 < 1.3 || (abs(x - w / 2) + abs(y - h / 2)) / 8.18 < 2.3"}]}
6. **Moons that rise and thin out.** Every second row upside down makes full circles of half moons; the plain tile of the series takes over upward, and a dark base holds it.
   `lay_tile` {"tile": {"product": "daltile-stencil-half-moon-matte", "item": "Indigo, 4 x 12"}, "pattern": "grid"}
   `compose` {"tiles": {"moon": half moon Indigo, "deep": {"product": "daltile-stencil-matte", "item": "Indigo, 4 x 12"}, "pale": {"product": "daltile-stencil-matte", "item": "White, 4 x 12"}}, "paint": [{"tiles": ["moon"]}, {"tiles": ["pale"], "where": "noise(col * 0.9, floor((row + 21) / 2) * 0.9, 3) < (y / h - 0.5) / 0.4"}, {"tiles": ["deep"], "where": "y / h < 0.33"}], "turn": "rows"}
