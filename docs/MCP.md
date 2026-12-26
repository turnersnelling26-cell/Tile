# Driving Tile with Claude

Tile has an MCP server: a set of tools that let an LLM such as Claude design a job for you. You say what you want, and it makes the space, picks and lays the
tile, looks at the result, corrects it and writes the papers. Its changes appear in your open Tile window as it makes them, and Undo takes them back.

Everything runs on this PC. Tile needs no account and pays for nothing; you connect it to the Claude you already use.

## Connect it once

Run Tile once by double-clicking `Tile.cmd`, so it is set up. Then do one of these. If Tile is in another folder, change the path.

**Claude Code**, in a terminal:

```powershell
claude mcp add --scope user tile -- node "C:\Users\turne\Desktop\Tile\app\server\mcp.ts"
```

**The Claude desktop app**: open Settings, Developer, Edit Config, and put this in the file. If it already has `mcpServers`, add only the `"tile"` part. Then
close Claude completely and open it again.

```json
{
  "mcpServers": {
    "tile": {
      "command": "node",
      "args": ["C:\\Users\\turne\\Desktop\\Tile\\app\\server\\mcp.ts"]
    }
  }
}
```

Tile's side is tested with the official MCP client. Neither setup has been tried inside Claude yet: Autopilot may not start or change Claude.

Then say, for example: *Use Tile. Make a tub surround, 60 by 32 in, tiled to 84 in, with a niche. White 3 x 6 in brick bond with grey grout. Show it to me.*

## The tools

| Tool | What it does |
|---|---|
| `list_jobs`, `create_job`, `read_job` | The jobs on this PC; a new one, empty or from a sample or another job; one in short form, or one thing in it with all its fields |
| `add_space` | Shower, tub surround, backsplash, room or patio (`outdoors`, with `fall` in percent to the front), fireplace, steps or panel, from measurements such as `5' 3 1/2"`. With `in`, a shower, tub, backsplash, fireplace or panel stands in a room of the job, against the wall you name: the floor then ends at it, and at the outer face of a side wall that stands out into the room (`wall_thickness`, 4 1/2 in to start); the tub, or cabinets, counter and range, are drawn for the pictures. A shower open at one side and the front gets its curb round that corner where there is room; `curb.round` says it for certain. A fireplace's `mantel` has a `depth` and may be wider than the tile or sit on top of it |
| `measure_space` | The same from sizes taken on site, for walls that lean and corners out of square. Without sizes it lists what to measure, in order; with them it builds the walls as they are and says which one leans and by how much. Showers, tubs, backsplashes and rooms |
| `floor_plan` | Takes rooms off an architect's or builder's plan on this PC (PDF or picture): reads the printed scale and the rooms the sheet names, finds each by its walls or takes an outline, compares with the printed size, shows a picture with the rooms in red, and adds floors and tiled walls to a job. |
| `scan_space` | For a renovation: reads a phone video or room scan on this PC and answers with the room it found, hints and pictures to judge it by; then, with the size of a tile on the wall or one measured size, builds it with the niche, valve and drain that were marked. Takes 1 to 3 minutes, so it is called again with the id of the scan. Nothing is built on a guessed size (`SCAN.md`). It lists videos the user sent from the phone and says when one is arriving, and uses a width that was taped and sent along; only the user can let a phone in. `look` with `before` then shows the old room beside the new design |
| `find_products`, `use_product` | Searches the catalog of real products (`CATALOG.md`) by words, size, item number, shelf, maker or profile height; a color word such as pink also finds tile of that color with another name, with coverage, limits and source; grout by look in words (`grout`: "warm gray, epoxy") and by joint (`forJoint`); tile by the wet slip resistance its maker prints (`least_dcof`); says how a tile is drawn and from which words, as our own likeness; when nothing fits every word, answers with what fits most of them and says which were left out; puts one into the job, in the place of a stand-in or as a counted part |
| `my_library`, `library_material` | Your own materials, kept for all jobs, and your ratings of the inlay designs; puts one of the materials into a job, or saves one from it |
| `set_material` | For what the catalog does not have: adds or changes a tile, stone, grout, mortar, sealant, waterproofing or trim. `look` gives a tile its kind of face (marble, wood, slate, terrazzo and so on); `surface` says what its finish is made of (polished, glazed, handmade, satin, honed, matte, structured, grip, metallic, glass, natural) and `edge` whether its sides are rectified or pressed; `relief` makes it ribbed, wavy, beveled, cushion-edged, a pyramid or stacked stone, with height and spacing |
| `suggest_designs` | Four complete designs for the space from real tile (walls, shower floor, floor, grout), each laid and set out; by `color` and `feel`, with places to `leave` as they are, and `more` for the next four. Changes nothing until `use` lays one or `add` keeps some as designs to choose from. A start for the LLM's own judgment, not a replacement |
| `lay_tile` | Lays a tile in a pattern on one or more surfaces (a tile of the job, or `{ product, item }` straight from the catalog; mosaic sheets such as octagon and dot, penny round or pebble come out as they are made and are bought by the sheet), finds the start with the fewest narrow cuts (on a backsplash with whole tile at the counter and away from the outlets, naming an outlet that keeps a narrow cut), and lines rows up round corners; "bare" and "all" leave out floors when the tile is not for floors; also accent bands and panels, and a second tile mixed in (flowers in hexagons, every other tile, scattered) |
| `change_look` | Changes laid tile into another tile, pattern or grout, straight from the catalog, wherever the same tile is or on one surface; sets it out again when the size changes. Grout can be asked for by look: blend, soft or strong beside the tile, or in words (`words`). The sealant follows the grout |
| `catalog_updates` | How up to date the catalog is, by maker; looks for changes, takes them in, switches the monthly look on or off. With `job`, says which of its products are gone or changed since they were chosen, and what could take their place |
| `move_tile` | Moves laid tile: balanced, a whole tile at one end, a cut of the size you want, the largest cuts that can be had on one surface or the whole job (`largest`; for herringbone, hexagon and tile on the diagonal the start with the fewest small pieces), the fewest narrow cuts, whole tile at one side of a niche, window, door or outlet, or running on round the corners. `pipes` leaves the tile and moves valve, head and spout of that wall to suit it. Can also move a niche with its inside to the nearest joint (`opening_to_joint`). Answers with the cut at every edge and round openings |
| `put_in_wall` | A niche (with its inside, tiled like the wall), valve hole, outlet, window or door in a wall that is there already; changes its size, depth or place, sizes it for whole tile all round, makes it a ready-made one of the catalog (`ready`), or takes it out. What was drawn after `build_up` and is not counted yet is said here and by `check_job`, `buying_list` and `choose_fixtures`; `build_up` without choices brings it up to date |
| `seat_or_shelf` | A corner seat or footrest (built on site, or a ready-made seat by `product` and `item`) or a metal shelf in a corner or across a niche, in a shower that is there already, also when it is tiled; `change` gives a seat another size or make, `remove` takes a seat or shelf out |
| `build_up` | Everything between the framing and the joint from one maker's system (Schluter, LATICRETE, Custom, MAPEI), with real products counted from the drawing: boards, screws, tape, membrane, tray or bed, drain, curb, bands, mortar, grout, sealant. Open outside corners are decided first, and the answer says how. Gives the reason and what to check for each; `swap`, `leave_out`, `preview`. `fit_drain` and `fit_curb` draw drain and curb as they are bought; `fit_curb` also lifts the shower to the height of its tray or bed, so use it for a new shower before the tile is moved to its final place. `wall_board` and `floor_board` take HardieBacker, Durock, WonderBoard Lite or GoBoard in place of the system's own |
| `price_lists` | Your own price lists from a showroom, dealer or maker (PDF, Excel, CSV on this PC): reads one and says how each column was understood and which rows were left out and why; corrects columns and what the list does not say; keeps, lists or removes lists; fills a job's empty prices from them. It counts prices and never shows their amounts to the LLM (`CATALOG.md`) |
| `my_usual` | How the contractor usually builds, kept by name: learns it from a job, lists what is kept, and puts it into another job in one call (system, boards, trowels, grout line, trim, spacers, waste, rates), chosen again for that job's sizes and colors. `use: best` takes the one for this kind of job; `preview`, `parts` |
| `cut_boards` | The backer board sheet by sheet: pieces with sizes and cut-outs, seams on studs, screws, and how the pieces come out of the fewest sheets. Also turns the sheets on a surface, and moves the studs to where they really are |
| `choose_fixtures` | Valve trim with the valve that fits behind it, shower head, arm, spout, glass that fits the opening, and tub, toilet, basin, faucet or sink where they stand in the room: real products in one metal, drawn, with their holes cut and a schedule of heights, hole sizes and depths. `finish`, `maker`, `like`, `add`, `leave_out`, `swap`, `wall`, `holes`, `tile_to_tub` (runs the tile to the rim of the tub), `preview`. New fittings go up to 3 in from the usual height to where their holes suit the tile. A toilet or basin named in `add` is drawn at a free wall as a start |
| `stone_art` | Inlay, opus sectile and mosaic: lists the designs for a surface, places one (large blooms, scrolling vines, geometric ones and pictures are drawn by rule for its size, shower floors for their drain; `way` draws a bloom or vine differently), or lays a drawing the LLM makes itself, piece by piece or by rule. The answer names every piece the shop cannot cut or hold and where it lies; `replace` puts a better drawing in its place |
| `set_behind_and_edges` | For the whole job at once: mortar, waterproofing, corner band, trim, sealant, and which tile runs behind or laps over in each corner. `put_right` mends what `check_job` says is drawn better now than when an older job was made: `side-walls` (with `wall_thickness`), `sills`, `valve-holes`, `outlets` (drawn as the box in the wall, no longer as the cover plate) |
| `edit_job` | Changes, adds or removes anything else: openings, borders, things in the room, edges, movement joints, rules, lighting, the offer, and the room drawn round the job (`room`: paint, floor, ceiling) |
| `check_job`, `buying_list` | What is wrong or not known yet; what to buy. Lines that take the same mortar share its bags |
| `price_job` | The estimate and proposal: labor counted in the drawing at your rates (the mat under a dry floor, `mats`, apart from waterproofing), markup, tax, options, deposit and conditions. It never makes up a rate |
| `choices` | Several designs of the space in one job, for the client to choose from: adds one as a copy, opens, names, compares with prices, gives one the sizes of another, or keeps only the one the client took. Every other tool works on the design that is open |
| `waterproofing` | How the wet surfaces are kept dry: strips of a sheet membrane with laps and how they come off the roll, or gallons for each surface and coat of a liquid one; bands, corners, pipes and drain; the order to work in, the waiting time and the water test. Also turns the strips on a surface |
| `floor_ready` | Is a dry floor ready for tile: joists against L/360 or L/720 and the span table of the code, subfloor or slab, flatness from heights below one level line, and self-leveler, primer and lath counted from them. Only what the user measured; never an approval. See it with `look`, what `floor` |
| `floor_warming` | Warms a dry floor: a cable drawn round what stands there, the real cable that fits (Schluter DITRA-HEAT or LATICRETE STRATA_HEAT), thermostat, sensor, watts and amps, tests and order of work. Run `build_up` afterwards for mat and mortar; see it with `look`, what `warming` |
| `renovation` | Taking out what is there: old tile and what is behind it on each wall and floor, old fixtures, bags or dumpster. Answers with areas, weight, bags, what the space gains, what to take care of (lead, asbestos, dust, with sources) and the order of work; the estimate, the work plan and the papers follow. Also puts a size taped on site (`tape`) into a space that came from a scan. `to_board` redraws a scanned space from the old tile to the new board, or back. |
| `stairs` | Steps that are tiled: a real Schluter nosing on every tread in the height of the tile, tile whole at the nosing with joints that run on from step to step, and how high each step is once the tile is on, against the building code. `foot`, `top` and `under` say how the floors at both ends and a mat change that; without choices it only reads. Build the steps with `add_space`: `rises` takes each step as measured, `sides` tiles the open ends |
| `movement_joints` | Movement joints through tiled floors, patios and long walls: as many as the limit asks for, over the saw cuts and expansion joints of the slab (`slab`), at the rows so that the tile moves apart, as wide as the sources ask (more with `swing_f`), filled with sealant or a real Schluter DILEX profile (`fill`, `finish`). `start_at_slab` starts the tile at the slab joint; `saw_cuts: nearest` moves the joint to the nearest row, which needs a membrane. Without choices it only reads |
| `spacers_and_clips` | Tile spacers, leveling clips (QEP LASH or Raimondi R.L.S.) and wedges on the buying list, counted from the tiles as drawn; says what each layer takes and where the numbers come from |
| `look` | A picture of the drawing, the 3D view, the backer board or waterproofing of a surface, or a realistic picture; also of a design that is not open (`choice`), in a ready light (`light`: day, evening, graze, even) and from where a photographer would stand (`place`: front, side, close, floor), or with furniture in the room (`furnished`), which is on no list. `edit_job` keeps it so with `{"at":"","set":{"room":{"furnished":true}}}`, and gives a ready light to the job: `{"at":"lighting","set":{"mood":"evening"}}` |
| `undo` | Takes back its own changes one by one, or puts an earlier version back |
| `show_job` | Opens the job on your screen |
| `work_plan` | The job day by day: work, what has to dry in between with the words and source of the maker's sheet, what must be on site, in which order the surfaces are tiled, and when water may go in the shower. Takes the first day, hours, weekends and the crew's own speeds; `keep_speeds` keeps them for later jobs, only when you ask |
| `change_orders` | After the client agreed: what differs since, what that costs line by line, days later, and the change orders so far. `write` makes the next one for the client to sign, or brings the open one up to date; `take_back` removes it. Whether the client agreed is recorded by a person, in the app under Client |
| `invoices` | Bills the agreed total in parts: deposit, progress, a change order, and a final bill for the rest; shows what is billed, paid and late. Nothing is sent, and a payment is recorded by a person in the app |
| `job_result` | Was it worth it: hours, receipts and leftovers the user tells, against the estimate; what an hour brought in, which work earned it, real speeds, the rate it would take and the real waste, kept for later jobs only when asked. For the contractor alone, never for the client |
| `closing_file` | The end of a job: what the client's closing file still lacks, and which system warranty of Schluter, LATICRETE, Custom or MAPEI the chosen products are on the list of (`build_up` says that too, while they can still be changed). Writes down what you tell it: lot numbers, a water test, spare tile, punch list, the last day, your own warranty. Photos are added by a person |
| `job_copies` | When the jobs were last copied to the second place you chose, what is in each copy; makes one now, and brings jobs back beside what is there. Choosing the place is only possible on the start page |
| `approval` | The last part of a job. Reads which steps are done, what is open and what to ask the user for, in one go; whether the design as it is now is approved; which books there are. `open` shows the user the approval page (pictures, places, products, price, days, open points, one button), with pictures from the 3D view where none is up to date. Only a person can press the button. After that the app makes the book by itself; `page` and `copy` return its pages as pictures. After a change the book is reported as out of date, and the next one says what changed. `make` tries again where a book went wrong. For a client who decides at home, `paper` makes “For your approval”, a PDF of a few pages without costs or notes, in the job's folder; the app sends it to nobody. `page` with `copy` `paper` shows its pages. The tool then also says which version was on the paper, what changed since, and what the client answered, in their words. Writing that answer down is refused to a program, like every approval |
| `save_package` | Writes the whole job as one book (`book.pdf`, for the contractor: it holds costs and notes) with copies for client, installer and buyer (`book-client.pdf`, `book-installer.pdf`, `book-buyer.pdf`), “draft, not approved” on every page until the client's approval is recorded. Then each paper by itself: the installer's package (with framing openings, the shower base with its drain and curb, and every straight cut of the job by size, for the saw), labels, buying list, client presentation and, once priced, the proposal into the job's folder, as PDF files with the version, day and page number on every page and drawings to a stated scale; it says how many pages each has. With `language` (`es` or `both`) the crew's papers are written in Spanish, or Spanish and English, beside the English ones; it names what is still in English |

There is no tool to save: every change is kept at once. There is none to approve a job, to record the client's answer to a change order or a payment, or to mark a material as checked: only a person can do that,
and the server refuses a job from an MCP program in which an approval, an answer to a change order or a payment differs. That guards against mistakes, not against a program that
pretends to be the app: whoever can run programs on this PC can also write its files.
Not possible through MCP yet: cutting and clay files, and adding site photos.

## How it works

`app/server/mcp.ts` talks to the LLM's program over its input and output. It starts the app's own server when it is not running, and works on the same `jobs` folder.
The tools are in `app/server/tools.ts` and know nothing of MCP. Each change reads the job as it is now, changes and checks it, and writes it back; if you changed it in the same
moment, it starts again from yours. Pictures come from Edge or Chrome without a window, showing the app's own drawing and 3D view (`app/src/ui/Shot.tsx`).

To try the tools without an LLM: `node tools/mcp-try.ts` in `app/`. Set `TILE_JOBS` and `TILE_PORT` in the same command to keep a trial away from your real jobs.

## An example

`app/samples/steps/hill-country-shower.json` is every call that built the sample "Hill Country shower" from nothing: the space, tile, patterned floor, build-up, fixtures, trim, light and
package. `node tools/mcp-try.ts samples/steps/hill-country-shower.json <folder for the pictures>` in `app/` runs it, with `TILE_JOBS` and `TILE_PORT` set to keep it away from the real
jobs. `steps/marble-bathroom.json` does the same for a whole bathroom, `steps/rose-wall-bath.json` for a wall of opus sectile behind a tub.
`tests/headline.test.ts` runs the calls of all three at every check and compares the jobs with the samples.
