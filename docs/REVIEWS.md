# Reviews

What was looked at with fresh eyes, from which side, and what came of it. Newest first.

## 2026-12-25: a 16 x 20 ft patio on a slab with a saw cut, as an installer who gets called back for cracked tile

| What fell short | State |
|---|---|
| The app said that a joint was missing and left it to the user, one surface at a time, at the bottom of Setting; an LLM had no tool for it | mended: **Movement joints**, and `movement_joints` |
| Joints were as wide as the grout, 1/8 in: far too narrow outdoors, where 3/8 to 1/2 in is asked for | mended: wide enough, and too narrow ones are reported |
| A wider joint shaved the tile on both sides, where a setter moves the tile apart | mended |
| Nothing knew of saw cuts and expansion joints in the slab | mended: over them, or beside them with a warning |
| Moving the tile left the joints behind, in the middle of tile | mended: they go along |
| Rows offset by 33% crept a little further each time and left 1/8 in slivers at a joint | mended: laid as a third |
| Silicone in a floor that is walked on: the TCNA names urethane, and the catalog has none; no backer rod | open; said when joints are put in |

## 2026-12-25: front steps of a house through the MCP tools, as a contractor

Four concrete steps, 6 ft wide, with a 5 ft landing, open to the weather: slate-look porcelain. A kind of job no session had tried.

| What fell short | State |
|---|---|
| No nosing: 200 item numbers in the catalog, and nothing that puts one on a tread | mended: `stairs`, and **Steps** under Setting |
| Nothing said that tile makes the first step higher and the last one lower, which trips people and fails inspections | mended: heights with the tile on, compared with the building code |
| Tile centered on each tread, with a cut at the nosing and slivers after the corners were decided | mended: whole at the nosing, cut at the back, joints running on |
| Steps all had to be equal, and their open sides were missing | mended: each rise as measured, tiled sides |
| Slate-look tile in Multi Brown looks like polished wood: it was drawn with the veins of marble | mended: split layers with ragged edges, not compared with real slate |
| `look` had no place to stand for steps (“nothing tiled to see”) | mended: front, side and close |
| Outdoors is bare ground without a house: the steps lead nowhere | mended: a house with a front door, a path, lawn, planting, sky and sun |
| No bullnose or stair tread tile suggested where a maker has it | open |

## 2026-12-25: a marble bathroom through the MCP tools, as a homeowner who has seen many marble showers

A 10 x 9 ft bathroom with a shower in the corner: Calacatta look on the walls, black mosaic, a black and white floor, black fixtures. Kept as the sample "Marble bathroom" (`app/samples/steps/marble-bathroom.json`).

| What fell short | State |
|---|---|
| Marble looked drawn with a pen: short dark squiggles in all directions, and white pieces beside gray ones | mended: long veins that run one way, soft drift, and pieces that differ by their veins |
| `largest: everywhere` leaves one 1/2 in cut at the foot of both side walls, where the wall goes on below the curb; moving the rows by hand (`cut` with `round_corners`) then parts them from the niche sides and the curb | the 1/2 in cut was none: a joint 1/64 in over the curb left a tongue nobody cuts, and it no longer counts. Rows parting from niche and curb: open |
| From outside the shower, the wall between it and the room is left out of the picture, and the end of the curb is hollow | open |
| `lay_tile` takes only a grout's id, `change_look` takes looks and products too | mended |
| A hand shower in black brings a chrome diverter, because no black one is in the catalog; the answer says so | open |

## 2026-12-24: three new briefs through the MCP tools, as a demanding client

Laid and looked at in the quick 3D view on 2026-12-24; taken through build-up, fixtures, realistic picture and package on 2026-12-25. Without prices, because no price list is in.

| Brief | What fell short | State |
|---|---|---|
| 1950s pink and black family bathroom: tub surround and floor, small budget | The tub surround floated beside the bathroom floor, without a tub | mended: `add_space` with `in`, and the same choice in the forms |
| | Searching for "pink" found only waterproofing | mended: color words look at the color too |
| | Real octagon and dot sheets go on the buying list as a part but cannot be laid; the pattern makes stand-ins | mended: `lay_tile` with the product lays it as made, dots included, and buys sheets |
| 1915 Craftsman fireplace, green handmade tile | The mantel is a flat gray rectangle, cut off at the width of the tile | mended: a wood beam that stands out and may be wider than the tile |
| | A mantel that sits on top of the tile is refused, without saying what to do | mended: it sits there |
| | A tile that is not for floors goes on the hearth with "bare", with only a warning | mended: "bare" and "all" leave floors out and say so |
| | The firebox is a flat black rectangle, and the hearth lies in a room without a floor | mended: a hollow, dark firebox, and floor boards round the hearth |
| Spanish mission kitchen: terracotta floor, white backsplash, panel behind the range | Backsplash and floor stood side by side; no cabinets, counter or range | mended, as above |
| | The kitchen floor lay like a rug on a larger oak floor, and the first view hung outside the room | mended: painted walls stand at the edge of a large floor, and the first view is from inside |
| | Outlets do not say so when they leave slivers under 1 in; `move_tile` cannot aim at outlets | mended: the starting point avoids them where one exists, `lay_tile` names the ones that keep a narrow cut, `move_tile` `beside` takes outlets. In this kitchen two cuts just under 1 in stay |
| | An accent tile near the height limit of its band gives a warning nobody asked for | open |
| 1950s bathroom, second round | The realistic picture of a narrow room without a window came out black | mended: a wall behind the camera no longer counts as in the picture |
| | The first tub that fits was 16 5/8 in high under tile that starts at 20 in, and nothing said so | mended: the tub nearest in height is chosen, and a gap is a problem |
| | Five narrow cuts on the left wall round the pipe holes that `choose_fixtures` cuts after the tile is laid | mended: the pipes go to the tile, and the job reaches its package with 0 problems (2026-12-25) |
| | An under-mount basin drawn as a block standing on its cabinet | mended: it hangs under a counter, with the faucet behind it |
| | A toilet and basin asked for go on the list but are not drawn | mended: drawn at a free wall, with a note to move them to their drain |
| All | A search with one word too many found nothing | mended: `find_products` answers with the nearest and says which words it left out |
| | `lay_tile` answered with a screen of problems that `build_up` settles a step later | mended: one line |
