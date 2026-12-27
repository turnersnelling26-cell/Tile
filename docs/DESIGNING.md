# Designing with real tile

For the AI that designs. Read it once before the first design. From some forty designs and what blind critics said of them.

## One idea
- Say the idea in one sentence before any call: what one feels, and where the eye rests. “A curtain of brass lines parts round the mirror.” If the sentence needs an “and also”, take that part out. Still weak in the third round? Then the idea is: throw it away.
- Not a fade from dark to light first: everybody thinks of that. Try other kinds: lines, a weave, one large figure, two tones by direction, a frame round something, one tile laid with care.
- No postcard: no beach, sunset or mountains in tile. Take their light, depth or rhythm.
- No target: rings or a medallion about a point in the middle of a wall read as a dartboard. Put the center low and to one side, and let the lines run off the edge.

## Begin with what stands there
- Hood, mirror, niche, mantel, door and tap come first. Draw them, then let the strongest moment start from one of them, frame it or pass clean behind it. A niche that cuts into a pattern reads as a hole: frame it, or line its back in the color of the figure.
- A change of tile, color or direction falls exactly on an edge that is there: of the opening, niche, hood or room.
- End tile at a corner, the ceiling, the end of the counter or a border. A field that stops on bare wall is a poster. A wall between two others is drawn that way with `edit_job` {"changes": [{"at": "", "set": {"room": {"snug": true}}}]}. A hearth is as wide as the breast.
- Under the feet and behind the stove goes what does not show dirt: no palest tile where boots land.

## Tile first, picture second
- Choose shape and pattern before colors. Small shapes (cubes, penny rounds, 2 in hexagons, fans, pickets) carry a picture; large tile carries one slow change or none.
- `find_products` with “tones” lists the colors of a series from dark to light. Take 2 to 5 of one hue; a wide step between two wants a drawn edge, not a fade.
- A figure needs about 8 tiles across, a fade 8 rows.
- The order of the tile itself is the best figure: the faces of a cube (`lean`), the direction in a herringbone, whole courses of a stack.
- Patterned tile is a figure already (`find_products` with “pattern” lists it by kind). Turn it (`turn`) for a large order, or let it thin out into the plain tile of its series. One patterned tile in a room.
- Glossy hand-made tile is lively by itself: one to three tones are enough.

## Draw it, do not sprinkle it
- Every change of color is a line or a mass that somebody meant. A curve needs small tile and gentle slopes: steep ones step and clot. Three times the same figure is wallpaper. Lines of one weight look plotted: let one be bold. Blotchy `noise` over tones far apart is camouflage; stretched along the tile (`noise(x / 3, y / 90)`) it is rain or grain.
- A thin line is `contour(f, step)`, one tile wide and whole at any slope; a threshold on f breaks into dashes and clots.
- A single tile that looks lost is taken for a repair. Group it or leave it out. To thin out, `"where": "r < smooth(…)"` is cleaner than a high `spread`.
- Offset or upright rows hide steps. In straight rows they line up and look blocky.
- What is alike on both sides counts from the middle tile: `move_tile` with “center_on”, then the col and row that `compose` names.
- Grout close to the middle tone keeps the picture whole; grout that stands out draws every tile.

## The second round, where most designs stop too early
Most get 5 to 7.5 of 10 for one reason: a clever idea in two flat tones, dropped onto the wall. Change one thing at a time, compare, and keep the old when it wins: of five begun anew only one got better.
- **A tone between.** Two strong colors at a hard step look like a zipper. Put one or two quiet tiles of the same glaze between, two to five courses deep; loud ones are worse than the step. Or make the edge crisp.
- **The figure fits the wall.** Whole diamonds and repeats, one full motif between counter and hood, plain tile above the hood. No outlet, table, drain or shelf across it; a movement joint runs in the dark bar.
- **Every edge is finished.** A hem on all sides. The same tile on all three walls of a tub: fluted at the back and flat at the sides looks unfinished.
- **A place to rest.** A pattern on every wall tires: stop it on a line, such as just over the niche, with plain tile above. Eight gold lines are a cage, three are shelves.
- **Dark figure, dark grout.** Pale grout nets a dark mass.

## The whole room
- One surface speaks; the floor is quieter than the wall. Floor, curb, niche, hearth, paint and metal share a color, a shape or a line with it: `carry_idea` right after the wall is done shows three ways side by side. One metal in the room: tap, trim, drain, handles. At most two strong hues, paint and wood counted.
- A wish from somebody who does not know what they want gets three designs with three different ideas (`choices`: add, then lay, compose and `carry_idea` in each), one sentence each, and one picture of all (`"picture": "picture"`). Not three colors of one idea.

## Look, and be hard on it
Look from the entrance, then as a realistic picture. A bright patch on glossy tile hides the design: try light “graze”. What do I see first, and is it the idea? What looks like a mistake? Is every word of the wish in it? Critics gave 0.5 to 4.5 points of 10 less than the designers did. Then `check_job`: tile of one series can differ in thickness, and cuts at an edge can be thin.

## Six that worked
`lay_tile` with the `surfaces`, then `compose` on the same ones; a color stands here by its name and is given as {"product", "item"} like the first tile.

1. **A dark glow behind the range.** Cubes read as depth, so the dark seems to open.
   `lay_tile` {"tile": {"product": "daltile-color-wheel-retro-glossy-3d-cube-mosaic-2-x-3", "item": "Galaxy, 2 x 3 mosaic"}, "pattern": "cubes", "grout": "grout-grey"}
   `compose` {"tiles": {"a": Galaxy, "b": Peacock, "c": Waterfall, "d": Spa}, "paint": [{"tiles": ["a", "b", "c", "d"], "tone": "smooth(6, w * 0.5, dist(w / 2, h * 0.35))", "spread": 1.6}]}
2. **Light falling in streaks through green**, round three walls and through the niche (`with`).
   `lay_tile` {"tile": {"product": "daltile-mythology-glossy-picket", "item": "Cyclade, 2 x 5"}}
   `compose` {"tiles": {"deep": Cyclade, "sage": Chronos, "linen": Olympus, "white": Santorini}, "paint": [{"tiles": ["deep", "sage", "linen", "white"], "tone": "smooth(-34, 46, y - (4 + 74 * noise(x / 3.2, y / 90, 5)))", "spread": 1}]}
3. **Tweed on a chimney.** Herringbone in two clay tones, one for each direction. Nearer tones are quieter.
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
