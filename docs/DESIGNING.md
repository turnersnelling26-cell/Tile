# Designing with real tile

For the AI that designs. Read it once before the first design. It follows the grades a tile seller gave 24 of our designs (2026-12-27): one person, one evening, so strong hints and no laws. A client's own words go before all of it.

## What people want at home
- **Color first.** It is nearly always what was praised: cream with bronze, green to white, caramel, petrol with brass. All in one family; one color that does not belong spoils the room.
- **A familiar pattern, done very well**, before an invented figure: star and cross, herringbone, fish scale, small tile stacked or offset. White star and cross with clay grout got the best grade (8).
- **A gradient, when it blends.** Small tile (1 to 3 in), five or more tones of one hue, neighbors mixed over many rows. Large tile and few steps look blocky.
- **Or one tile and nothing else:** one glaze, one pattern, one metal.
- **No picture and no figure drawn in tile unless asked for:** no rings, moons, rays, hills, chevrons in three colors, light of a window. Clever ideas like these got 2 to 5 from the owner though AI critics had praised them.
- **The niche belongs to its wall:** same tile, or the same glaze one tone lighter or darker, framed in the metal of the room. A niche in a color of its own was the one fault of two of the best designs.
- Ask of each design: would many people want to live with this? Then: would they say wow?

## Say it, then begin with what stands there
- One sentence before any call: which color, which pattern, what one feels. “Sea green that turns to foam at eye level.” If it needs an “and also”, take that out.
- Hood, mirror, niche, mantel, cabinets and tap come first. Draw them. Cabinets and paint go with the tile: a green tile wants white oak, cream or warm white, not another color.
- A change of tile or color falls on an edge that is there, or is blended over a third of the wall or more. Two tiles on one wall want good proportions: the main color goes well above eye level or to the ceiling; it must not stop short.
- End tile at a corner, the ceiling, the end of the counter or a border. A wall between two others is drawn that way with `edit_job` {"changes": [{"at": "", "set": {"room": {"snug": true}}}]}. A hearth is as wide as the breast.
- No palest tile under boots or behind the stove.

## Choosing tile
- `find_products` with “color” (hex or words) finds the nearest tile of all series; with “tones” it lists one series from dark to light: take a whole run of one hue for a gradient. “pattern” finds patterned tile: one in a room.
- Matte for caramel, clay and other earth tones, above all on the slant; gloss for deep greens and blues. Relief can be too much: one relief, on one wall.
- Glossy hand-made tile needs one to three tones. White tile needs a grout one can see, or it is bare wall. Near-whites turn greenish: look at the picture and take a warmer one.
- Grout: close to the middle tone when color speaks; a warm darker one (clay, bronze) when the shape speaks. Dark grout across plain white looks like a cage.
- Look for a tile whose length goes into the height of the wall.

## Drawing with `compose`
- A gradient is one `tone` over all tones with “spread” 1 to 2, so that neighbors mix; let it run through the niche with `with`. Offset or upright rows hide steps, straight rows show them.
- `noise` stretched along the tile (`noise(x / 3, y / 90)`) makes streaks; round `noise` is camouflage.
- A thin line is `contour(f, step)`, one tile wide at any slope. Stripes at an even step look like a locker room.
- What is alike on both sides counts from the middle tile: `move_tile` with “center_on”, then the col and row that `compose` names.

## The whole room
- One surface speaks; the floor is quieter than the wall. Floor, curb, niche, paint and metal share a color with it: `carry_idea` right after the wall is done shows three ways. One metal in the room: tap, trim, drain, handles. At most two strong hues, paint and wood counted.
- Every edge is finished, and the same tile goes round all three walls of a tub or shower.
- One pattern to a wall. Herringbone beside basketweave looks like two jobs.
- A bench, a wood vanity or a stone top in the family of the tile is a welcome addition.
- A first round of several designs (`choices`: add, then lay, compose and `carry_idea` in each) goes from quiet to bold: one tile laid very well, a familiar pattern, a gradient, two tiles that go together. One sentence each, and one picture of all (`"picture": "picture"`).

## Look, and be hard on it
Look from the entrance, then as a realistic picture (glossy tile in “graze” too). What do I see first? What looks like a mistake? Is every word of the wish in it? Is any color a stranger? Change one thing at a time, compare, and keep the old when it wins. Then `check_job`: tile of one series can differ in thickness, and cuts at an edge can be thin.

## Six that worked
`lay_tile` with the `surfaces`, then `compose` on the same ones; a color stands here by its name and is given as {"product", "item"} like the first tile. Number in brackets: the grade of the design it comes from; what was said against that one is mended here.

1. **White star and cross drawn by clay grout** (8), brass, clay floor, the niche in the same white.
   `lay_tile` {"tile": {"product": "marazzi-constellaire-glossy-star-handcrafted", "item": "Callisto, 8 x 8"}, "pattern": "star-cross", "grout": {"words": "copper"}}
   `compose` {"tiles": {"star": star Callisto, "cross": {"product": "marazzi-constellaire-glossy-cross-handcrafted", "item": "Callisto, 6 x 6"}}, "paint": [{"tiles": ["star"]}, {"tiles": ["cross"]}]}
2. **Deep water that rises to light** (7): eight tones of one inch mosaic, each mixed into the next, through niche, curb and floor (`with`).
   `lay_tile` {"tile": {"product": "daltile-keystones-matte-straight-joint-mosaic-1-x-1-for-floors-outdoors", "item": "Sea Speckle, 1 x 1 mosaic"}, "pattern": "grid", "grout": {"words": "light gray"}}
   `compose` {"tiles": {"a": Navy, "b": Sea Speckle, "c": Ocean Blue, "d": Aegean, "e": Waterfall, "f": Spa, "g": Pepper White, "h": Arctic White}, "paint": [{"tiles": ["a", "b", "c", "d", "e", "f", "g", "h"], "tone": "clamp(y / h * 1.08 - 0.03 + (noise(x / 16, y / 20, 5) - 0.5) * 0.12, 0, 1)", "spread": 1.8}]}
3. **Petrol herringbone and brass** (7): one glaze, a tall niche on the spine, a pale floor.
   `lay_tile` {"tile": {"product": "daltile-remedy-handcrafted-glossy", "item": "Hydro, 2 x 10"}, "pattern": "herringbone", "turned": 45, "joint": "1/8 in", "grout": {"look": "blend"}}
   `compose` {"tiles": {"p": Hydro}, "paint": [{"tiles": ["p"]}]}
4. **One pale beam across caramel** (7), matte, laid on the slant so that its edges are joints.
   `lay_tile` {"tile": {"product": "daltile-indoterra-matte", "item": "Brick, 2 x 9"}, "pattern": "running-bond", "turned": -45, "joint": "1/8 in", "grout": {"look": "soft"}}
   `compose` {"tiles": {"base": Brick, "light": {"product": "daltile-indoterra-matte", "item": "White Desert, 2 x 9"}}, "paint": [{"tiles": ["base"]}, {"tiles": ["light"], "where": "x + y > 95 && x + y < 151"}]}
5. **Green pickets from counter to ceiling** (6), with white oak, a cream hood and brass; the cabinets were what clashed.
   `lay_tile` {"tile": {"product": "daltile-miramo-glossy-picket-undulated-mosaic-2-x-5", "item": "Reef, 2 x 5 mosaic"}, "grout": {"words": "warm gray"}}, then `move_tile` with “center_on”: “middle”
   `compose` {"tiles": {"reef": Reef}, "paint": [{"tiles": ["reef"]}]}
6. **Light in streaks through green** (not graded), round three walls and through the niche (`with`).
   `lay_tile` {"tile": {"product": "daltile-mythology-glossy-picket", "item": "Cyclade, 2 x 5"}}
   `compose` {"tiles": {"deep": Cyclade, "sage": Chronos, "linen": Olympus, "white": Santorini}, "paint": [{"tiles": ["deep", "sage", "linen", "white"], "tone": "smooth(-34, 46, y - (4 + 74 * noise(x / 3.2, y / 90, 5)))", "spread": 1}]}
