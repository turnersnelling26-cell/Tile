# Architecture

One app in `app/` takes a job from the measured room to the installed work. Everything it knows about a job is in one
file. This page says what goes in that file, which module does each step, and how the two older projects connect.

## The job file

**It holds decisions, not results.** A surface's corners, a tile's size and a pattern's starting point are in the file.
Tile pieces, takeoffs, cut lists, drawings and pictures are worked out from it each time, so they cannot disagree with
it. The same job always gives the same pieces.

There are two exceptions. An approval stores a fingerprint of the pieces and a copy of the job at that moment, so a later change
shows up as "changed since approval". A picture kept for the client is stored because it takes minutes to make.

| Part | Holds | State |
|---|---|---|
| `surfaces` | Outline, openings (outlets, windows, niches, drains), position in the room, tilt, whether it gets wet or is outdoors; what the tile is set on, waterproofing, what goes along each edge, movement joints through the tile | Built |
| `materials` | Tile, stone, glass, grout, mortar, sealant, waterproofing, and `strip` (trim or band, sold by length): real size, thickness, how much tiles differ, the sheets small tile comes on, look, suitability, wet DCOF, what a pack holds, price, source, checked or not | Built |
| `layers` | What is laid on each surface, bottom to top | Field tile, inlay, borders and mosaic built. A mural is an inlay or a mosaic at its size |
| `artworks`, `prints` | Pictures and patterns painted or printed on field tile that is there already. `artworks` holds each picture itself (JPEG, PNG, WebP or SVG, 12 million characters at most, without what a camera wrote into it), who made it, and the parts no joint may cut. A print says which picture lies on which layers, where, how large, how it repeats or is turned from tile to tile, what the joints do to it, how it is made, and its firings. `from` keeps cut work that is printed instead (version 56) | Built (version 55) |
| `rules` | The user's own limits: narrowest cut, waste allowance, least fall of a wet floor, space between pieces on a slab, most tile without a movement joint, least wet DCOF, and those for even joints and level faces | Built |
| `views`, `lighting` | Saved cameras; daylight, fixtures (lumens, kelvin, and a beam where they are round), whether daylight only comes in at the windows, brightness and white balance | Built |
| `things` | Cabinets, a range, a door, a tub, a toilet, sinks, shower fittings and the like, for the 3D view and pictures only | Built |
| `currency` | The sign written in front of prices. Prices sit with each material | Built |
| `stock` | Tiles, slabs and offcuts on hand for cutting inlay, each with its own size | Built |
| `onHand` | How many whole tiles, sheets, bags, tubes or trim pieces of a material are there already | Built |
| `parts` | What is bought by the piece and not counted from the drawings: drains, corners, seals, trays, tools, each with item number, count, place and price | Built |
| `clay` | Tool sizes for making tile from clay: cutter, slab, spares, and the limits for shapes. Shrinkage sits with each material | Built |
| `approvals`, `orders`, `bills`, `history` | Who agreed to which surfaces and when, with the job as it was; change orders since; invoices and payments; what changed at each save | Built |
| `supply` | Orders to suppliers: which lines of the buying list went to whom, when a person sent it, and what came in which lot | Built (version 53) |
| `spent` | What the job really took, for the contractor alone: hours, receipts, leftovers | Built |
| `pictures`, `offer` | Pictures for the client (JPEG); words, price lines and percentage for the presentation | Built |
| `site` | Sizes measured on site, how flat and level it was found, work done, lots used, punch list, photos | Built |
| `prep` | For each floor that was looked at: joists or slab, subfloor, heights below one level line, and the self-leveler poured over them | Built (version 39) |
| `tearout`, `scans` | What comes out before the new work (old cover and what is behind it for each wall and floor, fixtures, how it is hauled); for each space built from a scan, its three sizes, how far off they may be, and which were taped and, once redrawn to the new board, how far each wall went out | Built (version 35, 47) |

`app/src/core/job.ts` is the definition. It refuses fields it does not know instead of dropping them, so a job is never
saved back with something missing. To change the format, raise `SCHEMA_VERSION`, convert older files in `upgrade`, and
keep a file of the old version in `app/tests/fixtures/`. Version 2 added views, lighting, bare color, tile variation and grout set-back.
Version 3 added brand, pack and price to materials, wet and outdoors to surfaces, and the currency.
Version 4 added veins and relief to materials, and the least fall. Version 5 added inlay layers, version 6 borders and the two cutting distances in `rules`.
Version 55 added pictures on tile (`artworks`, `prints`). Version 54 added returns to them (`back`) and what is measured over a tub (`rise`, `fall`, `rim`, `head` in `glass`). Version 53 added orders to suppliers (`supply`). Version 49 split the labor for mats under dry floors (`mats`) from waterproofing; an older job gets a second line at the same rate, so its price stays. Version 50 added `drawn` to the ways veins run in an inlay (`grain`), and the markings `streaks` and `broken`. Version 51 added parts counted by the face of the stone (`stone-face`). Version 40 added the mantel to the kinds of things. Version 39 added `prep`. Version 7 added everything in "Setting" below. Version 8 added pictures, offer, approvals, history, site records and `laps` on edges. Version 9 added `strip` to borders. Version 10 added mosaic layers.
Version 11 added `spread` and `sheet` to materials and four limits for joints and level faces. Version 13 added `clay` and `grain` to materials, the
tool sizes in `clay` on the job, and `'miter'` as a value of `laps`. Version 14 added `level` and `photos` to site records, three limits for flatness, and `trim` to field tile. Version 15 added `mix`, `swaps` and `soldAs` to field tile, the material type `set`, and patterns of more than one tile. Version 16 added `things`. Version 17 added openings of the type `pipe`, more kinds of things, and the patterns `double-herringbone` and `basketweave-dot`. Version 18 added the shapes `picket`, `diamond` and `fish-scale` with `point` to materials, the patterns of those shapes and `cubes`, and `flowers` to `mix`. Version 19 added `shades` to mosaic layers, readings of the type `plumb` to site records, and the things `hand-shower` and `glass-door`. Version 20 added `onHand`, the shapes `lantern`, `triangle`, `star` and `cross`, and the patterns `lantern`, `triangle` and `star-cross`. Version 21 added `clear` seams to inlay designs. Version 22 added `sure` to them (see Shower floors).

### Units and directions

- Every length in the file is millimetres. Inches exist only in what the user types and reads (`core/units.ts`).
  1/64 in is exactly 0.396875 mm, so inch sizes are stored without rounding.
- On a surface, x runs right and y runs up, seen from the tiled side. That is the same as `fabrication/`.
- In the room, z is up. `toRoom` in `core/surface.ts` is the only place that turns surface points into room points. Tilt
  is 0 for a floor and 90 for a plumb wall, so an out-of-plumb wall is simply 89.4. An out-of-square one has its real corners.
- `inlay/` uses inches with y down. `fromEngine` in `core/inlay.ts` is the only place that converts it.

### Layers

All kinds of work share one rule: **a layer covers a region, and later layers are cut into earlier ones, one joint
apart.** Field tile around a medallion, a border around a field and an accent panel behind a range are the same operation
(`layerAreas` in `core/layout.ts`). Every layer type produces the same thing, a list of pieces with an outline, area,
material and the tile it is cut from. Checks, 3D, takeoff and cut files read pieces and do not care what made them.

## The ten steps

| Step | Module (`app/src/`) | State |
|---|---|---|
| 1. Site | `core/surface.ts`, `ui/SurfaceView.tsx`; `core/build.ts`, `core/shower.ts`, `core/spaces.ts`, `ui/ShowerForm.tsx`, `ui/SpaceForm.tsx`, `ui/Preview.tsx`; `install/walk.ts`, `ui/WalkView.tsx` for sizes taken on site one by one | Flat surfaces, and builders for showers, backsplashes, rooms, fireplaces, tub surrounds, steps and freestanding panels built, seen in 3D while typing |
| 2. Materials | `core/library.ts`, `ui/MaterialsView.tsx`, `ui/libraryStore.ts`, `ui/shared.ts`; placeholders in `core/starter.ts`; `core/sheets.ts` for tile on sheets | Built |
| 3. Design | `core/patterns.ts`, `core/tileShape.ts`, `core/mix.ts`, `core/companions.ts`, `core/layout.ts` and `ui/TileFields.tsx` for field tile; `core/inlay.ts`, `core/inlayDesign.ts`, `ui/InlayFields.tsx`; `core/redraw.ts`, `core/snap.ts`, `core/trial.ts`, `ui/DrawingEditor.tsx`; `core/border.ts`, `core/borderDesign.ts`, `ui/BorderFields.tsx`; `core/mosaic.ts`, `core/shades.ts` | Field tile, inlay, borders and mosaic built. Drawings can be made and changed in the app |
| 4. See it | `view/scene.ts` builds one three.js scene from pieces and `toRoom`; `view/live.ts`, `ui/RoomView.tsx` | Built |
| 5. Render it | `view/still.ts` path-traces that same scene, so tile positions cannot differ | Built |
| 6. Check it | `core/checks.ts` works on pieces, whatever made them | Narrow cuts, starting points, material suitability, fall and slip resistance of wet floors, movement joints, inside and outside corners (`core/edges.ts`, `core/sides.ts`), joints and level faces (`core/level.ts`), rows that meet at corners (`core/courses.ts`), and inlay pieces too big for their stone built; `openProblems` puts them together for the screen and the package |
| 7. Buy it | `core/takeoff.ts`, `ui/BuyingView.tsx`, `install/buying.ts`; `core/price.ts`, `ui/EstimateView.tsx`, `share/proposal.ts` for labor, tax and the proposal | Built for the whole job, in packs and cost: tile, grout, inlay stone (whole tiles or slabs, less what is on hand), mortar, waterproofing, sealant and trim; what is on hand (`onHand`) is taken off after the waste is added. Prints, and saves as CSV |
| 8. Make it | `make/nest.ts`, `make/pack.ts`, `make/arcs.ts`, `make/cutfile.ts`, `make/cutlist.ts`, `make/sections.ts`, `make/paper.ts`, `ui/CutView.tsx`; `make/clay.ts`, `make/mesh.ts`, `ui/ClayPart.tsx` for tile made from clay; `fabrication/` for plaster molds and glaze | Inlay: fitted together on stone on hand and new tiles or slabs, DXF with arcs, SVG and numbered maps built. Mosaic: full-size pattern in numbered sections, also mirrored. Field tile: numbered cut list, labels and full-size templates built. Clay: printed cutters (STL) and slab outlines (DXF, SVG) built for inlay pieces. Python side built, not connected |
| 9. Install it | `install/setout.ts`, `install/sheet.ts`, `ui/InstallView.tsx`; `install/record.ts`, `ui/SiteView.tsx` | Dimensioned drawings, layout lines, first tile, site checks, an order of work, what is behind the tile and along its edges, one level line for the walls of a room (`install/levelLine.ts`), correcting a surface from its measured sizes (`install/refit.ts`), leaning a wall found out of plumb (`install/plumb.ts`), punch list and as-built record built. Templates and numbered maps also print over pages of ordinary paper |
| 10. Share it | `install/package.ts`; `share/presentation.ts`, `core/marks.ts`, `core/approve.ts`, `core/changes.ts`, `ui/ClientView.tsx` | Job package, client presentation, approvals, change orders, invoices and change history built |

`core/` is plain TypeScript with no browser or React code, so Node runs its tests directly.

## Stack

TypeScript, React and Vite, with three.js for steps 4 and 5. Clipper does the polygon work; it is the same library
the inlay engine uses. The MCP server uses the official MCP library, and `playwright-core` to take pictures with the installed Edge or Chrome. No accounts, no paid services, nothing loaded from the internet while running,
except that the server looks at makers' sites about once a month to keep the catalog current, which can be switched off.

**The app's server** (`app/server/`, plain Node, no framework) gives the app to the browser and keeps the jobs. `Ceramic Studio.cmd` runs `launch.ts`, which builds the app when its files have changed, starts the server without a
window, and opens the browser; a server that runs older code is replaced. It stops itself after an hour without an open window.

- **Only for this PC** (`server.ts`): it listens on 127.0.0.1, answers only to that name and `localhost`, refuses requests from other sites' pages, gives them no leave to read an answer, and wants a header on every change that
  a browser lets no other site send. There is no password: any program run on this PC can reach it, as it can the folder itself.
- **One door for a phone** (`phone.ts`, `phonePage.ts`): while the user has asked for it, a second small server listens on one private address of this PC, for one film. It gives one page and takes one film at an address with a code of 8 characters in it,
  answers only devices of the same network, and nothing of the jobs or the app can be reached through it. It closes after the film, after 20 minutes, after 20 wrong codes, when the scan screen is left and with the app. Only a window of the app may open it, not a program through MCP.
  The film is not encrypted on its way (a PC at home has no certificate a phone would trust), so the screen says to use one's own Wi-Fi. `core/qr.ts` writes the code. Tests listen on 127.0.0.1 only.
- **The jobs folder** (`store.ts`): `jobs/<id>/job.json` with a picture and earlier versions. A write names the version it is based on, and is refused when that is no longer the newest. Files are written beside the old one and moved over it.
  One earlier version is kept for the changes one window makes in ten minutes, and one before every change through MCP: the 60 newest, then one for each day. A job taken off the list moves to `jobs/removed`.
- **Saving by itself** (`ui/keeping.ts`): half a second after a change. When somebody else changed the job, the window takes that over; with unsaved changes of its own the two are put together item by item (`core/merge.ts`), and the user's
  own wins where both changed the same thing. It is one step for Undo. All changes since a job was opened make one entry in its history.
- **Told at once**: every window listens to `/api/events`.
- While the server does not answer, the browser keeps the changes (`ui/drafts.ts`, IndexedDB) and the app tries again every few seconds. A window that was closed meanwhile offers them on the start page.

**Copies in a second place** (`server/copies.ts`): `<folder>/Tile copies/<PC>/<day>/` with every job as a plain job file, its picture, the library, ratings, rates and ways, and a list with a sum of each file.

- One is made after a change when the last is at least an hour old, and when the app stops; a day has one, the newest. The last 14 days are kept and one of each month before (our own choice).
- It is written beside its place, read back, and only then takes it. A folder that is missing is never made, because the disk may be out.
- Nothing is written over on the way back: a job that is still here gets the old one beside it. A file whose sum is wrong is refused. The library, rates and ways only come back where there are none.
- Only a window of the app may choose the place. A program that drives the app through MCP can make a copy and bring jobs back, but not send the jobs somewhere else.
- Left out, and said on the screen: videos of scans, and earlier versions.

**Without the server**, for example under `npm run dev`, the app works as it did before: jobs are files the user picks, saved with a button, straight to that file. It refuses to overwrite a file that something else has changed. This needs Edge or
Chrome; other browsers download a copy instead. Recent files are then links kept in the browser (`ui/recents.ts`). Both ways use the same editor; `kept` on `Opened` tells them apart.
The material library and the ratings given in the app and the contractor's usual rates are files in the jobs folder, `materials.json`, `ratings.json`, `usual.json`, `ways.json`, `brands.json` (price lists) and `kiln.json` (the user's own kiln) (`ui/shared.ts`, `shared` in `store.ts`), or in the browser's storage where there is no folder. Light and dark stay in the browser. The look of all screens is described in `DESIGN.md`; light and dark are in `ui/theme.ts`.

**Driving it with an LLM** is described in `MCP.md`. `core/findings.ts` holds the list of problems that the screen and the tools share.

**Calling Python.** Cutters and clay slabs are made in the app itself. Plaster molds, glaze measuring and design checks are only in `fabrication/`, which works from its command line, on files the app exports. The app's server could start it; that is not built. `scan/`, which finds a room in a phone video, is started by the server (`server/scans.ts`), which reads its progress line by line and keeps its files in `jobs/_scans/`; `core/scanned.ts` makes surfaces of the result (`SCAN.md`).

## Backsplashes, rooms, fireplaces, tubs, steps and panels

- `core/stand.ts` stands a shower, tub, backsplash, fireplace or panel in a room of the job: `placeIn` finds the place from a floor, one of its walls and how far along; `standIn` ends the floor there, takes away tile of the room in the same plane, and draws tub or cabinets. Used by both forms (`ui/StandPart.tsx`) and `add_space` with `in`. A side wall that stands out into the room takes its thickness off the floor (`freeWalls`, 4 1/2 in to start, our own value). Nothing remembers it afterwards; `thinWalls` finds floors that still run to the face inside such a wall, `thinProblems` reports them, and `thicken` puts them right. In `view/shell.ts` a dry floor at least 2.4 m each way is the whole room, so the painted walls stand at its edge.
- `buildSpace` in `core/spaces.ts` turns measurements into ordinary surfaces, as the shower builder does; both use `core/build.ts`. Nothing remembers the measurements,
  so the job file did not change, and each surface can be corrected to what was really built.
- `core/outlets.ts` (`startsFor`) finds the starting points offered for a layer; on a backsplash, a wall whose foot is 700 to 1200 mm above the floor, it begins with whole tile at the counter and then looks sideways for the start with the fewest narrow cuts at outlets. Used by `lay_tile`, the editor and `core/wear.ts`.
- The mantel is also a thing in the room (`BuiltSpace.things`, kind `mantel`), drawn as wood that stands out from the wall. An untiled firebox is drawn hollow (`view/scene.ts`), and `Shell.plain` lays the room's floor round a hearth.
- Windows, doors, outlets, a firebox and a mantel within the tile are openings in the wall, cut off where the tile stops. A window or door, and the firebox, can have tiled insides, which are surfaces too.
- A room can leave out one corner. For a floor of any other shape, "Add walls round it" (`wallsRound`) stands plumb walls on its sides, also when it is sloped or turned.
- `tests/spaces.test.ts` checks areas and places by hand, how every pair of faces joins, and that no two tiles overlap at the outside corners.
- The starting sizes are our own. Heat near a fireplace, and the sizes of steps, are not checked, and the app says so.
- **Walls seen from behind are left out** of the live view and of pictures (`openTowards` in `view/scene.ts`), so a room with walls all round can be looked into. Light then comes in there too.

## Measuring step by step

`install/walk.ts` holds the questions, in the order a setter takes the sizes, and makes surfaces of the answers. `ui/WalkView.tsx` and the MCP tool `measure_space` both use it. The job file did not change.

- **`planWalk` is worked out again after every answer**, because answers bring questions: a niche brings its sizes, widths that differ bring a diagonal. A size passed over is null and counts as not measured; the usual or matching size is taken, and said.
- `buildWalk` first builds the plain space with `buildSpace` or `buildShower`, then gives the walls their heights at both ends, swings them (`swingTo`) and leans them (`leanTo` in `install/plumb.ts`), so the corners meet in the room and not only on paper.
- **Which side wall leans** comes from the diagonal of the back wall (`share`). Without it each gets half, and the app says so. Widths that are equal say nothing about two walls leaning the same way. The back wall is one plane: where the side walls disagree about it, the middle is drawn and said.
- Holes are measured from the corner at their own height, so they are moved by what the wall in that corner leans there.
- Limits: a shower's side walls are equally deep; its floor is drawn out of square only with a linear drain along the back, because its low edge has to stay level; the walls of a room stand plumb; fireplaces, steps and panels have only the form.
- Sizes closer than 1/16 in are the same, and more than 1 in apart where they should match is asked about. Both are our own choice.
- **Lasers.** Nothing talks to a laser. Some can type as a keyboard: Leica describes a mode that sends the value with its units, such as `2'2"13/32` or `7.123m`, one that sends only the number, and Enter, Tab or nothing after it
  ([Leica's guide](https://shop.leica-geosystems.com/sites/default/files/2019-02/leica_disto_bluetooth_getting_started_on_windows_8_en.pdf), read as a search extract). Those forms are read, and a setting says what a number alone means. Not tried with a real laser.

## Rooms from a floor plan

`server/readers/plan.ts` reads one sheet of a PDF or a picture: its picture, its words with their places, and the lines it was drawn with. Nothing of the file is kept; the screen
(`ui/PlanView.tsx`) keeps only the outlines and scale in the browser, under a fingerprint of the file. `core/plan.ts` does the rest, in the units of the sheet with y **down**, and
`planSurfaces` turns it over into ordinary surfaces, which do not remember that they came from a plan.

- **Scale.** Taken by itself only when the sheet prints exactly one. A picture has no paper size, so it needs one known length.
- **Finding a room** works on the picture, not on the lines, so it is the same for a PDF and a scan. Long level and upright lines and filled areas are walls. A door is known by its swing: its leaf is
  taken away and its opening closed. Other gaps are closed where a wall ends and goes on within the width of an opening. Then the room is filled from the point that was clicked, and its edges are put on the
  lines of the PDF. The first try is strict, later ones take shorter walls and wider openings. With a printed size, the outline closest to it wins.
- Where the outline ends at a tub or counter, the printed size does not agree; that is said, not corrected.
- The sizes it goes by (`LOOK`) are our own judgment, tried on the made-up plans of `tests/houseplan.ts` only.

## The floor under the tile

`core/prep.ts` answers whether a dry floor is ready for tile; `ui/PrepView.tsx`, `install/prepSheet.ts` and the MCP tool `floor_ready` show the same list of checks: fine, to put right, still to look at.

- **Bend of the joists**: an evenly loaded joist on two supports, `5wL⁴ / 384EI`, under all the load: 10 lb per sq ft of floor and framing, 40 of people and furniture, and the new work weighed from the drawing. L/360 is asked for ceramic, porcelain and glass, L/720 for stone. Sources are in `PREP_SOURCES`.
- **Stiffness of the wood** was worked back from the spans in the code's table that stiffness decides; the test gets those spans out again. For wood nobody knows the softest counts. Strength is not worked out: the table's own spans stand for it, for No. 2 lumber.
- **Subfloor**: `ASSEMBLIES` holds the wood floors of the TCNA Handbook as Boise Cascade's note lists them; the check names those the floor makes, or what would have to go on it.
- **Heights** are kept as measured, down from the line, at marks `step` apart from the lower left corner. The floor is straight from mark to mark; a mark that was not read is filled from those near it, and the count of read marks is said.
- **Flatness** is the furthest any mark lies from the straight line between two others, up to 10 ft apart, along rows, columns and diagonals, against `flatLimit`. A floor that slopes evenly is flat.
- **Self-leveler** fills to a level face `least` over the highest mark. Its volume, primer and lath are `counts` of parts with `floor`, so they follow heights and drawing. `LEVELERS` holds what each maker's sheet allows; a leveler without an entry there is not offered.
- Limits: not for shower floors or outdoors, no ramps, and the drawing itself is not raised by the pour: the app says how much higher the floor gets.

## Corners of a niche and the order of setting

- `decideCorners` settles open corners only. The sill of a niche or window stops against the sides, because its front stands as far out as the tile of the wall: running on under the sides it would need a notch in the wall tile at both ends.
- `core/compose.ts` gives every tile of field tile its color by where it lies (`compose` in MCP): walls in a row count as one long picture, other faces such as a niche take what the nearest wall has there. What comes out are plain `swaps` and `turns` of the layer. Arrangements for turned tile (`WAYS`) are worked out from column and row, counted on round corners, and fitted to the corner a motif is drawn at (`cornerOf`). What was asked for is kept as `composed` in the job, and `recompose` works it out again. `core/formula.ts` reads the formulas; it knows a short list of names and calls and runs nothing as code.
- `core/roomIdea.ts` carries a wall through its room (`carry_idea` in MCP, `server/carryTool.ts`). `leadOf` reads the wall as it is laid; `aims` turns that into the colors looked for under foot; the catalog's tile is then scored by color first, then by calm, slip number and shape, with the same rules for what may lie where as the suggested designs (`suits` in `core/suggest.ts`). A composition runs on into the niche through its own recipe; curb and bench are one row of the color at its foot. How the scores are weighed is our own judgment.
- `core/firstRound.ts` picks and lays the six starts of a first round (`first_round`, `server/roundTool.ts`), from the words, refusals and picks in the job; `core/goesWith.ts` finds what goes with one tile (`goes_with`, `server/matchTool.ts`; on screen `ui/GoesWith.tsx` with its worker), without a job, and `core/metals.ts` the two metals beside it.
- `core/roundRoom.ts` puts fittings, edge trim and cabinets into the designs of `first_round`, by the metal and the wood that were named.
- `core/nextRound.ts` lays the round after the first from the answers in the job: each design comes from one they liked and changes one thing (shade, laying, tile, floor or grout), by what they named and by their own words; `ui/NextRoundWorker.ts` runs it for **Lay it now** on the customer's page.
- `driftedFrom` in `core/compose.ts` compares a composed job with what its recipes would lay now (`ui/ComposedPart.tsx`, `check_job`). Cuts of patterned tile are turned on their card so that the pattern lies as on the unturned tile, and share a number only by turns that leave the pattern the same (`faced` in `make/cutlist.ts`, `turnsAlike`).
- `core/motifs.ts` holds the patterns on the face of tile: each kind is a few areas in the tile's own frame (center 0,0, y up, long side level), which never overlap. `Material.motif` is `{ kind, colors }`, ground color first; `Material.color` stays their average, so everything that knows one color per tile still works. `FieldLayer.turns` turns single tiles (degrees counterclockwise; `turnsOf` says which fit the shape), and `cutToArea` hands the turn on as `Piece.turn`. Drawing, cards and presentation fill the areas; 3D lays them as plates 0.06 mm thick on the ground color. It must not import `wear.ts` (import loop).
- Composing by hand: `core/readyCompositions.ts` holds the ready compositions. Each has a name, sliders and `make()`, which writes ordinary paint or turn formulas, so `compose()`, `recompose()` and MCP need to know nothing of them. Slider values are not stored: every slider has numbers of its own in the formulas, and `whichReady()` finds the composition and its values from the recipe, or says that it is somebody’s own. When a formula is changed, keep one slider per number; a recipe written with the old formula then opens as “Its own picture”. The same file finds the walls that stand side by side (`wallsBeside`) and lays those that are still bare (`wallsToCompose`), the niche insides that go along (`insidesOf`) and the first tones by real color (`firstTones`). `ui/ComposeWall.tsx` is the tray; `ComposeWallWorker.ts` lays the pictures beside the screen and answers only the newest question for each. The editor shows the result as a trial until **Keep**.
- In the composer, `ui/ComposeByColor.ts` turns the color search of the catalog into series with tones that go together, and `ui/ComposeDrift.ts` offers edges in the wall for a second tile; `ComposeDriftWorker.ts` runs `driftTidy` beside the screen. `undrifted` in `core/drift.ts` takes the second tile away again.
- Watching the AI: `mcp.ts` runs each tool inside `calling` (`server/client.ts`), so every write carries the tool’s name and call number in `X-Tile-Step`. After the answer has gone, the server compares the job before and after (`stepOf` in `server/steps.ts`) and keeps a step in plain words in `jobs/<id>/steps.json`, never in the job. Several writes of one call are one step. When a job is next replaced, the version the store keeps of it is noted on the last step, which is all a replay needs. `/api/events` also carries `step`, `why` and `doing`; only listeners of `watch()` in `ui/home.ts` get them. `ui/Watch.tsx` shows one step at a time: glide to the surface, let it land, go back. `view/arrive.ts` compares the old and new layout and gives each new tile its moment in a vertex attribute; the graphics card moves it. `STARTS` in `view/solid.ts` says where each tile begins in a mesh; it is not in `userData`, which would go into exported models. Tile of the last room stays in the new one until the tile that lands there is a few millimetres off (`stays` in `Arrival`, `#leaving` in `view/live.ts`), so the last room is put away only when all has landed. Small work in a row (`fine` in `server/steps.ts`: moved tile, niches, curbs) becomes one step, unless the AI said why. `ui/WatchMade.tsx` names what the room is made of. A new tool needs a line in `DOING` (`server/steps.ts`), or the watcher only reads “Thinking about the next step”. `ui/WatchStory.ts` holds the rules without a browser: when a design has ended (`endOf`), which steps are decisions for the short film (`decisions`), whose idea it is (`ideaOf`); `ui/WatchEnd.tsx` and `ui/WatchBefore.tsx` show the end, and before and after. A wish travels as the first line of the reason and is kept as `asked`.
- `core/drift.ts` lets a field end along its own tiles (`drift_tile` in MCP). The layer keeps the recipe and the names of the tiles left out (`FieldLayer.kept`), and its `region` is the box round what stays, so that whatever asks how far a layer goes still works. `layoutSurface` skips the named tiles, and `keptArea` gives the layers behind the real outline to stop at. `core/outline.ts` finds that outline by striking out shared edges, never by a union, which hangs. `calmer` in `drift.ts` seeks the start of the tile behind and moves single tiles against slivers, piece by piece with the few outlines near it. `compose` colors the tiles left out too, so that they come back in their color.
- A basketweave has no straight rows, so `repeatOf` knows nothing of it; `blocksOf` in `core/rows.ts` gives its blocks as if each were a tile, only for `move_tile` (`basket-start`).
- `SUITS` in `core/motifs.ts` says which arrangements suit which motif on squares, hexagons and long tile, judged by eye from `tools/turn-sheet.ts`. The frame of a hexagon is taken from its first corner (`HEX_FROM`), so patterns face right also when the whole layer is turned.
- `core/freeEdge.ts` finds, for each color, the length of tile side in view where a field stops at its own outlines; `core/takeoff.ts` puts it on the buying list.
- Numbers of a figure: a recipe notes per wall where `col` and `row` were counted from (among its `shapes`, as `numbers0_<surface>`; a field of its own would be cleaner), so moved tile keeps the figure in place.
- `view/pressed.ts` gives a patterned tile that is raised a true relief from its motif. The depth (2.2 mm, at most 30% of the tile) is our own value.
- `core/tileColors.ts` is written by `tools/read-colors.ts` (reader: `server/readers/colors.ts`): one average color for each tile color of Daltile, Marazzi, MSI, WOW, SpearTek and Happy Floors, and part of Riad's. `looks.ts` puts it before the color its name says.
- `core/mend.ts` lists what the app draws better now than when a job was made (`mends`): side walls without thickness, sills that run on under their sides, holes that do not take the valve behind them (round for a square guard, or another size than its sheet asks for; `bodyHole` in `core/things.ts`). Each is put right on request only (**Setting**, `ui/MendPart.tsx`; MCP `set_behind_and_edges` with `put_right`), never by itself. `art` does the same for stone art whose surface has changed its size since: `core/artSize.ts` finds it (`misfits`) and draws it again in its version and stones (`refitted`). `pieces` finds inlays whose largest pieces miss their stone by at most 2% (`tooLarge` in `core/checks.ts`): a joint up to 3/64 in wider keeps the outline, else the drawing gets smaller. Add the next improvement of this kind there.
- Mortar is drawn 1/8 in thick unless changed. For a trowel that leaves more, the sheets say how much (`ridge` in `install/package.ts`: half the notch times the sine of 45 degrees). The cuts keep the drawn thickness.
- Where the wall laps over two sides of an opening that meet, its tile goes right into the corner (`reachOf`), and the trims meet there (`trimsOf`).
- `core/order.ts` reads the order of setting out of the same decisions. A wall that stops against the floor is split into its main part and its lowest row. Rings, as in jobs from before 2026-12-25, are listed with what is still missing.

## Holes for pipes

- An opening of the type `pipe` is a round hole for a pipe or valve, or a level square one (`Round.square`) for a valve whose guard comes through the tile (`guardOf` in `core/things.ts`); the cut list has a square one as a hole or notch. Its outline is a circle with 48 corners like any other outline, so tile, grout, 3D and lists need nothing new; `roundOf` in `core/round.ts`
  finds its middle and size again. Its sides are not offered for sealant or trim.
- It is measured to its middle: in the editor, on the installer's sheet, under On site, and when a drawing is corrected from measured sizes, where it also grows round its middle.
- A tile that a hole reaches into is a cut of the kind `round`: the cut list gives the size of the hole as it is cut (with the edge gap all round) and where its middle is on the whole tile, also when that lies past its edge. No template is needed.
- **Things that need a hole** (`PIPES` and `holeFor` in `core/things.ts`): a shower head, a hand shower, a valve and a tub spout in the wall behind them, a sink or a faucet in a counter that is a surface of the job, a toilet in the floor. The hole is cut only when the user asks, and is then an
  ordinary opening with an id made from that of the thing. When the thing is moved the app says that its hole was not, and moves it on request with the size and name it had. The starting sizes are our own; the app sends the user to the maker's sheet.
  `fittingProblems` warns, on the screen and on the installer's sheet, about a hole left behind and about a plate that does not cover its hole, with the gap of the tile round it, by 1/8 in (our own choice).

## Designs to choose from

`core/choices.ts` keeps several designs of one space in one job: another tile, layout, system or set of fixtures, each with its price and picture. Version 27 of the job file added `choices` and `openChoice`, both left out in a job with one design.

- **One design is open, and it is the job itself**, so every step and every tool works as before and knows nothing of the others. The others are kept whole in `choices`, as the text of a job file that is upgraded when it is read, as approvals are.
- **What belongs to a design** is `DESIGN` in that file: surfaces, materials, layers, stock, what is on hand, parts, things in the room and the build-up. Client, offer, limits, views, light, pictures, approvals and site records belong to the job and are there once.
- **`openChoice(job, id)` gives the job with another design open.** Pricing, drawing or comparing a closed design is done by opening it in memory; nothing else can work one out, so they cannot disagree.
- **Prices go along.** What was entered for a product in the open design holds in all others with the same item number, or, without one, the same id, name and maker. A stand-in that became another product under its old id is not the same product.
- `lines` of a choice are amounts only it has. `ownLines` puts them into its price, and into the offer when they are kept with an approval or when only one design is left.
- **Sizes can differ on purpose** (a niche in one design only), so they are never made equal unasked: `sizesApart` names the surfaces, `takeSizes` copies sizes, openings and places from the open one. The start of the tile stays, so its cuts have to be looked at again.
- Site records about a surface or material that the other design does not have wait in the closed design (`splitSite`). A surface removed in one design takes its measured sizes out of the job, also for the others.
- **Two at once** (`core/merge.ts`): when one opened another design while the other changed the first, all are brought to the same design before they are put together, so a change stays in the design it was made in.
- `describeChanges` compares the same design before and after, so opening another is one line of the history and not a hundred.
- The proposal (`share/proposal.ts`) starts with all ticked designs side by side, only what differs under each, then has a page for each and one place to mark. Pictures are the realistic ones kept for the client where they still show that design (`sceneMark`), or else from the live 3D view (`view/quick.ts`), all from the first saved view. The presentation, buying list and installer's package are for the open design.
- What the customer says of a design (`said` in the choice) is put in by a person on the page `ui/RoundView.tsx`: pictures only, no price and no note of the contractor's. `core/said.ts` puts it into words for the AI. A copy of a design starts without an answer.
- `core/taste.ts` holds what people said before: the owner's 24, 16 and 30 grades of 2026-12-27, and what customers of this folder approved, loved, may take or refused (`tastesOf`), read from the jobs themselves, so nothing is stored twice, a job that is removed takes its answers along, and the name in the job is left out. A design without an answer is not in it. `jobs/learning.json` holds the user's choice: on or off, and which jobs are left out (`ui/TastePart.tsx` on the start page; an AI can read past answers but cannot change this). Held back one by one, the kind of a design (one tile, gradient, figure) misses its grade by 1.04 on average, the mean of all by 1.28; the kinds were named after the grades were known, so take it as a hint. For the second round, never seen by the first, the kind misses by 2.17 and the plain mean by 2.98: nearer, and both far too low, because that round was made by what the first had shown.

## Orders to suppliers

`core/supply.ts` splits the buying list into orders. Shown under the list (`ui/SupplyPart.tsx`), on paper (`install/supplySheet.ts`, also in the package) and through MCP `supplier_orders` (`server/supplied.ts`).

- `needsOf` gives every line of `jobTakeoff` in the packs it is sold in, with a key that stays the same (`material/<id>`, `part/<id>`). An order copies name, item number and count, and is never changed by the drawing.
- `supplyOf` compares the two each time: what is on no order, what has not come, and what was ordered too little or too much because the drawing changed. Two lots of one tile are named.
- What comes is written down with its lot, which also goes into `site.lots` for the closing file. "On hand" on the list means what was there before ordering; a delivery does not change it.
- `notHere` names, for each day of the work plan, what of its things has not come or is not ordered, on screen and in MCP `work_plan`; only once the first order is written.
- `comingOf` puts open orders into the list of all jobs, for the start page and `list_jobs`.
- The app sends nothing. Only a person marks an order as sent; an LLM may write one, and take it back until then.
- An approval, a design to choose from and a copy of a job leave orders out.

## Suggested designs

`start_session` (`server/sessionTool.ts`) begins before that, with what a customer says:

- `core/saidSizes.ts` reads rough sizes in plain words for each kind of place. It knows which sizes a design really needs (`NEEDED`), fills the rest with the usual ones, and keeps apart what was read, what was assumed, what was not used and what is worth asking.
- `core/saidParts.ts` reads the niches, benches, seats and kitchen parts in those words, and `core/saidSpace.ts` draws them; `beginSession` (`core/session.ts`) puts it together for the tool and for the form on the start page, so both draw the same.
- `core/picks.ts` finds a tile by the way people name it, over an index of the whole catalog that is built once: maker, item number or color number, then the words of series and color, also half or misspelled, then size, finish and shape. A color seen in a picture or a general word (“white subway”) never makes a match sure, and neither does a name that fits two tiles. The answer is `sure`, `open` or `missing`.
- Both are kept in the job as `wishes` (version 59 of the file; may be left out). They belong to the job and not to one design, are on no paper, and do not change the version of the design (`designOnly`). E-mail addresses and phone numbers are taken out of the words. `wishLine` tells them in one line to every tool that designs; `suggest` lays each picked color once, in the first schemes it fits, and lets the other designs go their own way.

`core/suggest.ts` proposes whole designs for a space: tile for the walls, the shower floor and the floor, laid and grouted. `ui/SuggestView.tsx` (from **Compare designs**, or beside **Choose tile** in a bare job) and the MCP tool `suggest_designs` use it. The job file did not change: what is taken is an ordinary design.

- **`SCHEMES` holds the judgment**: 13 ways of putting tile together, each saying which kind of tile in which size goes where, how it lies, and how one color follows from another. They name no product. The tile is looked for in the catalog (`candidates`), so a new reading or price list takes part by itself.
- Only tile whose source says yes to the place: wet walls, floors, shower floors, outdoors; no gloss under foot. Left out are tiles whose color is not known, blends, and those with a pattern of their maker's own, because the app cannot show them.
- The first tile is the one nearest the color asked for (at most 24 apart, CIE 1976, and of the same hue; our own limits), the others follow from it. With strong colors on the walls the floor stays quiet; beside a floor that stays, the walls take its warmth.
- `cover` in `core/lay.ts` lays one tile on one surface; `lay_tile` uses the same. Rows then meet round corners, and `largestCuts` counts only where it leaves no more narrow cuts.
- **A picture the client likes** (`Like` in a `Wish`; `ui/PictureLike.tsx`, `core/pictureColors.ts`): a tap on its wall and floor gives a color for each, the middle of what lies under the spot, so joints and veins do not count. A tap on something white takes the light of the picture out (each of red, green and blue is scaled, by three times at most). What a place is made of is said by the person or the program, never guessed. These colors go before those of the scheme, a scheme whose words would then be untrue is passed over or has other words (`named`, `pale`, `apart`), and `nearPicture` says how near each tile comes (under 7: close, under 14: near; our own steps). The picture is not kept in the job or sent anywhere.
- Surfaces with an inlay, mosaic or border, and bare walls of a room with a floor (they are painted), are left alone.
- `placesOf` tells the setting (room, patio, steps, fire), each with its own schemes. `nearTo` finds alternates for one place, `withTile` lays the design again with one tile changed, and `tileCost` reads the takeoff.
- The same question gives the same answer; `turn` goes on through the schemes and then round again with other tile. On screen a worker (`ui/suggestWorker.ts`) does it, because each design takes about half a second.
- Not looked at: the thickness of the new tile against trim that is there already, and price.

## Showers

- `buildShower` turns measurements into ordinary surfaces (pan, walls, curb, bench, the inside of each niche). The job does not
  remember the measurements, so a surface can be corrected to what was really built, and a second build adds a second shower.
- A linear drain gives one sloped plane. A point drain gives four, with a level edge all round: the longest side has the fall
  entered and the others are steeper. Tests roll water down the pan for every mix of drain, bench and curb.
- **Neo-angle** (`Shower.angled`): two walls in a corner and a slanted entrance; `side` and `front` are the straight parts of the floor along the open side and the front. `angledMiddle` puts a point drain just as far from both walls as from the entrance. Around it lie five
  slopes, the one of the entrance a triangle from one corner of the drain. The curb has three runs that meet at any angle: each end is cut by half the turn (22.5 degrees at 45), and `core/curbs.ts` gives the long edge as the length. Upright faces that meet at such a corner are
  `blunt` in `core/sides.ts`: only a miter closes them. The miter of the curb is our own choice; no setter has judged it.
- **A curb round an open side** (`curb.round` in `core/shower.ts`) turns the corner and runs back to the wall, mitered on top, its second run in the names `curb left` or `curb right`; only a bench along that same side keeps it away. `stand.ts` counts its width in the space it needs.
  `core/curbs.ts` reads the runs back from the drawing and works out how they are cut: one goes through, the other butts, with the fewest joints and then the fewest ready curbs (our own choice; no maker's drawing of it was read). `drawCurb` moves each run by itself and the corner with both; base sheet, buying list, waterproofing and glass sizes use the same runs.
  `openSide` in `core/findings.ts` reports a side of a pan with neither wall nor curb. A door is only offered for a single run; for a corner `cornerGlass` gives the finished lengths for the glass shop.
- Sizes are to the board or pan behind the tile. How cuts allow for the tile on the next surface is under Setting.
- The 2% starting value is quoted by secondary sources from section P2709 of the International Residential Code; the code itself
  was not checked. It is a value in the job (`rules.minFall`) and the user is told to confirm it.

## Materials and the library

Real products come from the catalog in `src/catalog/`: see `CATALOG.md` for its rules. `core/catalog.ts` is its form and checker, `core/products.ts` the search and the way into a
job, `ui/CatalogView.tsx` the shelves, `ui/ProductArt.tsx` the drawings of products. Version 23 of the job file added `parts`, and to materials the fields `sku`, `product`, `joints` and `packFor`, which are left out when
there is nothing to say. `fillProblems` in `core/checks.ts` compares joints with what the grout or sealant is made for.

- **The catalog keeps itself up to date** (`server/readers/keeper.ts`; "Readers and updates" in `CATALOG.md`). What it reads goes into `jobs/_catalog/`, and the server and the browser use the newer of that and what came with the app
  (`server/catalog.ts`, `ui/catalog.ts`). The server asks makers' sites and nobody else; a trial with `TILE_JOBS` set never does so by itself. `core/news.ts` says what became of the products of a job.
- **A job holds its own copy of every material it uses.** Changing the library never changes a job, or the reverse, until the
  user presses the button that says so. Old quotes stay as they were.
- The two copies are matched by id. Ids of new materials are random, so two products do not share one by accident. The starter
  placeholders do share ids between jobs, so replacing one in the library names what is replaced and offers "save as new".
- The library is `jobs/materials.json`, so every browser on this PC and the MCP tools (`my_library`, `library_material`) share it. What a browser kept before is
  joined to it once; nothing with the same id is replaced, and the browser's copy stays under the name `tile-materials-moved`. The first change of a day
  keeps the file as it was in `jobs/earlier`. With `npm run dev` there is no folder, and the browser keeps its own. A library that cannot be read is never overwritten unasked.
- "Checked" needs a source, and is cleared when a size, finish, suitability or pack entry changes.
- Suitability and what a bag or box yields come only from what the user enters. The app has no such values of its own.

## Field tile

- `core/patterns.ts` makes tiles, each with its cell: the tile and its share of the joints. Cells fill the plane whatever the sizes, which `tests/layout.test.ts`
  checks for every pattern, together with the width of the joints.
- **Patterns of more than one tile** (octagon and dot, basketweave with dots, pinwheel, windmill, four sizes, rows of different tile) name the other tiles in `others`. The layer's own
  tile is the main one. The layout of four sizes (often called Versailles or French pattern) comes from our own search, not from a maker's plan: makers box their sets in their own
  proportions, so compare the buying list with the set. Basketweave with dots lays pairs of long tiles; tiles too short for pairs weave one by one.
- An octagon is a square tile with clipped corners, and a chevron tile is a plank with both ends cut. How much comes off is worked out from the sizes and the joint (`about` on a
  layer) and told beside the pattern, in the buying list and on the installer's sheet. Such tiles count as whole, not as cuts.
- **Other shapes** (`core/tileShape.ts`): hexagon, picket, diamond, fish scale, lantern, triangle, star and cross. Each shape gives a tile and its cell round its middle, and the pattern lays them in rows. They are placed, and laid first, by their
  middle. `cubes` puts three diamonds of 60° together; which of its three tiles is the top, left and right side is part of the pattern, not a mix.
- A fish scale is drawn as a half round with hollows that leave an even joint. That is our own simplification: real scales differ in height and point, and the app says to compare them. Curves are 12 lines per quarter circle.
- A lantern (arabesque) is drawn with sides of equal arcs, so the hollow of one takes the shoulder of the next with an even joint; how far they swing is our own choice, and real ones differ.
  A star is two squares, one turned by 45°. Its cross is not a size of its own: it is what four stars leave open less the joint. Triangles have a level base and two equal sides, and take turns
  pointing up and down; they are placed by the lower left corner of the first one that points up.
- Pickets, diamonds and scales that come on sheets are bought through a `set`; only rectangles and hexagons have sheets of their own.
- A cut is not called narrow for the sharp point its tile comes with, up to three times the thin part the whole tile has there (our own choice), so a scale halved at the edge of a wall passes and a leftover tip does not.
- **Flowers** (`mix` of type `flowers`) are rings of six hexagons round a middle one, a whole number of tiles apart, with one at the start of the pattern.
- Planks in uneven rows (`random-bond`) move each row by a part of a tile between two limits the user sets, and try to keep end joints clear of those two rows back. The starting 15 to 33% are ours, chosen
  to stay within the starting limit for long tile.
- **Mixed colors**: `mix` puts other tile of the same size in by a rule: every other tile, whole rows or one in so many, or scattered by shares. Scattering goes by a hash of the tile's name in the
  pattern, so the same job always gives the same tiles. `swaps` are single tiles changed by hand; they go by the same name, so they move with the pattern and are dropped when it changes.
- `misfit` in `core/mix.ts` says which tiles can go together: the same size within 1 mm (our own choice) to take another's place. Sizes that leave no room for each other at the joint
  chosen are told by the layout instead, because the joint can change later.
- Choosing a pattern in the app looks for the other sizes among the job's materials. What is missing is added as a copy of the main tile, without price or box and marked as not checked.
- **Tile sold together** (a sheet of octagons with their dots, a box of four sizes, herringbone on mesh) is a material of type `set`, chosen as `soldAs` on the layer. The buying list then has one line for it,
  by the area it covers, with every cut tile counted whole, instead of a line per tile. Where one sheet ends and the next begins is not drawn, and whether a box holds the right numbers of each is for the user to check.
- **Sheets as their maker lays them** (`core/sheeted.ts`): `layingOf` reads from the names in the catalog which shape and pattern a product is, or that its arrangement is not known. What a tile is made for is kept in it as `laidAs` (a pattern and the
  second piece, optional, no new version). Laying such a tile (`withPattern` in `core/companions.ts`) brings its dot and a `set` for the whole sheet; it fits no other pattern. What was assumed (the size of a dot, points of 90°) stands in the source line of the material.
  A star and a cross sold apart are found for each other by `mateOf`; `useProduct` puts both into the job and returns the star, because a layer is made of stars and takes the crosses as `others`. `whyNotLaid` says why a product cannot be drawn.
- **Penny rounds and pebbles**: `round` is a circle of 24 sides in rows like hexagons. `pebble` (`core/pebble.ts`) has a stone of its own at every place, worked out from row and column, so the same job always gives the same stones. They show the look; the real sheet has other stones.
- For mosaic (on sheets, or a face under 9 sq in) two limits exist in `core/checks.ts`. `leastCut` is what the search for a start aims at: half a tile, a quarter for penny rounds. `flagCut` is what is reported: half a tile less the joint in straight rows, a quarter where every other row is offset, because no start can do better there. Tips cut on the slant of a pan and chips under 23 mm² are not reported; pebbles and dots never are. Our own rules.
- A new field that says nothing must not change `sceneMark`, or every client picture made before looks out of date: `tests/set.test.ts` compares with the value the version before gave.
- Tile on sheets that is mixed with another counts as loose. On the installer's sheet tiles that differ are hatched, so it still works printed in black and white.
- Notes about edges that show or are mitered go to the main tile of a layer, also where some of that edge is another tile.

## Large panels

- A panel is field tile of 1 m² or more in a grid, so drawing, cuts and 3D need nothing of their own. `core/panels.ts` chooses the start of the grid (`planSeams`, `withPanels`) and puts the pieces into whole panels (`panelPlans`), always seen from the face with the panel on end.
- With matched veins a piece keeps its place in the panel; `facePart` and `onSlab` tell the 3D view which part of the slab a panel shows, mirrored for face B. `panels.first` numbers the panels on round a corner.
- `install/panelSheet.ts` draws them, `core/panelWords.ts` says them, `PANEL_RULES` holds only what was read, with its source. Our own choices: 6 in least strip, 2 in from pipes, three people above 7 mm.

## Inlay

- An inlay layer holds the design exactly as drawn, in the part format of `inlay/docs/part-format.md`, plus its size, place, turn, the
  material behind each stone letter, and the shop's limits. `core/inlayDesign.ts` checks the format and refuses unknown fields.
- The pieces come from the inlay project's own engine. `core/inlay-engine.js` is a generated copy of `inlay/engine`: after changing the
  engine, run `node tools/build-inlay-engine.ts` in `app/`. A test fails when the two differ.
- **Resizing scales the drawing, not the pieces**, so the shop rules (least width, longest piece, joint) always apply at the size cut.
  A ribbon or dot drawn thinner than the least width is widened to it plus the joint and a few percent, so that the rounding of thin tips does not take it away. A dot under about .05 sq in with its joint
  is still left out, which happens with a least width well under 1/4 in; it is counted in `dropped`.
  Some of the engine's small tolerances are fixed in inches. It takes about 2 seconds for a detailed mural of 20 ft and 5 for one of 40; over 60 ft corner to corner is refused, only to keep the app quick.
- The engine leaves half a joint at the rim. The layer's area is that much smaller than the drawing, so the tile around it stays
  exactly its own joint away.
- Detailed designs take about half a second, a stone floor of 400 pieces 1 to 4. The result is kept by what is drawn (`done` in `core/inlay.ts`), so moving, turning and other stones are instant, and so is the same drawing read again.
- **Arranging and faces, too**: `ui/cutWorker.ts` also arranges the pieces on their stone (`useCutPlan`), and `ui/faceWorker.ts` draws tile faces, so the screen waits for neither; without a worker it does the work itself.
- **Layouts are remembered**: `layoutSurface` lays a surface once and hands out the same frozen answer until something that moves its pieces changes (`core/laid.ts`). Never change its answer; `layAnew` lays it afresh. A new part of a job on which
  a layout does not depend belongs in `OTHER` there; one that is forgotten only costs time, one put there wrongly shows an old layout.
- **Lists wait for the stone**: buying list, Estimate and the other pages that count say “One moment” until `cutWorker.ts` has arranged the pieces (`useArranged`), and do not count on the screen.
- **Names of changes**: `core/changeWords.ts` names a change in a few words for Undo and the versions; `core/changes.ts` says it in full.
- **Nor does it lay chips.** What decides the chips of a mosaic is its drawing, its sizes and what is left of its area (`chipsOf` in `core/layout.ts`), so `ui/cutting.ts` asks for them by that key; the worker sends them back as a few long lists of numbers (`packedChips`). Test `chips`: the same as laid here. The mosaic panel in 3D stood still for 1.9 s, now under 0.1.
- **The screen does not cut.** `useCut` in `ui/cutting.ts` gives the editor the job as it can be drawn now: a drawing whose pieces are not known keeps those it had, or is left out at first, while `ui/cutWorker.ts` cuts it beside the screen and hands
  over the pieces (`recordCuts`, `keepCuts`). Without a worker the screen cuts, as it always could. Laying mosaic chips, borders and 3D shapes still happen on the screen.
- **Design library** (`ui/ArtGallery.tsx`, `core/artShelf.ts`): all designs as pictures by kind, with search, favorites (kept in the browser), those that fit the surface, and the owner's ratings; rejected ones are hidden until asked for. Its small pictures are made ahead by
  `tools/design-pictures.ts`: run that after a new batch or a change to the engine.
- **Library pictures drawn by rule** come from `tools/art-pictures.ts`, which writes beside them what each was drawn from (`assets/designs/drawn-from.json`, `tools/drawn-from.ts`). Test `art-pictures` names the ones whose drawing has changed since.
- **A picture of the user's own** (`core/pictureStone.ts`, `ui/PictureStone.tsx`, `server/pictureStoneTool.ts`): painted on the board of `core/pictureArtSheet.ts` in at most ten colors, chosen by k-means in Lab without the soft edges. `widen` keeps thin lines, `sound` gives away what is too narrow, `seams` divides what is too long or has a hole, and `trace` draws each joint once as fitted cubics. The pieces fill the rectangle, so `tight.ts` cuts them without the engine. The screen does it in `ui/artWorker.ts`; the picture itself is not kept in the job. Joints start at 1/16 in with the grout nearest to the ground stone (`quietGrout` in `core/artShelf.ts`).
- **Geometric designs** (`core/geoArt.ts`, `core/geoArt2.ts`) are drawn by rule for the width and height asked for, so whole repeats end at the edges and a border takes the rest. They start with 1/16 in joints.
- **Blooms and vines** (`core/bloomArt.ts`, `core/vineArt.ts`), the style the owner asked for on 2026-12-25: large flowers from edge to edge without a ground, and a scrolling vine on a stone ground. Drawn for any size, each in many `ways` by number. A design may ask for a dark or a
- The flowers of the blooms are in `core/bloomForms.ts` (petals by rule, drawn upright from the foot); `core/bloomArt.ts` sets them out and chooses the stones. `tails()` leads the two sides of a piece together where it would reach the rim narrower than 0.38 in, since the shop rules would leave a hole there. `whole()` lays leaves and pads where most is uncovered, `stem` leads a stem behind the next flower, and the last step tries up to six line settings against `cutEach`.
- In a vine, neighbors must keep every point of their shared line in common, or the quick cut below refuses the drawing. Every stem leaves its flower from the middle through a gap between two petals, each gap once and never two side by side; a branch springs only clear of flowers, and no joint across a vine stands within a fork. Curls are tried by the hundred and given up at the first step that hits something, first in long steps, which keeps a wall of 140 x 96 in at about 3 to 5 s. `weakest()` in `core/vineArt.ts` cuts the drawing as it is handed on, thinned and turned over as `placeInlay` does it, because Clipper rounds a mirrored shape another way; then it tries up to four ways of mending each weak place and keeps only what helps.
- The flower of the vines is in `core/vineFlowers.ts` since 2026-12-26: one ring of broad overlapping petals round a beaded heart, tilted, from the side, half closed or a bud. The borders use its petals too, with a pointed inner ring of their own; the lock sheets keep the older pinwheel. `core/peonyOne.ts` draws one peony petal by petal for the panel `peony-one`, and `core/bloomPeony.ts` those of the wall. A job saved with an older peony keeps its stones until it is drawn again.
- `core/varied.ts` orders the tile tray while nothing is searched for: neighbors differ in color, look, shape, maker and finish as far as they can.
- `core/through.ts` joins the floors of rooms on both sides of a doorway that "the same tile runs on" through. `throughs` finds these ways, `runThrough` lets the rows go on, `settle` moves joined rooms along after any edit, `intoDoorways` fills in the floor under the wall, `behindDoor` and `addBehind` place a new room behind a doorway (form: `ui/NextRoomPart.tsx`, MCP: `behind` in `add_space`), `overlapProblems` names rooms that lie over each other. In the doorway itself the tile keeps no edge gap (`openStrips`, used in `layout.ts`), so both parts of a tile end on the line, and `core/across.ts` puts them together: one tile, numbered and cut on the floor with the larger part (`surfaceCuts`, `narrowPieces`), gray on the other sheet (`SurfaceCuts.rest`). The start finder counts what is left beside a jamb only while it is under the least cut (`cap` in `largest.ts`), so that no doorway decides the start of a room for less.
- `core/onFace.ts` runs first in `settle`: fittings on a wall stay on the face of its tile when the tile, its thickness or what is behind it changes. `core/clearNiche.ts` finds place and size of a niche in tile that is no rectangle (star and cross, scales): its middle on the middle of a tile, then the size with the fewest narrow pieces, between the same studs.
- `view/house.ts` works out the walls, doorways and places to stand of a job with several dry rooms on one level, joined by doorways or no more than about 300 mm apart; `view/houseLook.ts` picks the first view. Any other job is one room, as before (`view/shell.ts`).
- **Vine borders** (`core/borderArt.ts`): four, 19 x 8 in to a repeat, with a corner and an inner turn. `core/borderBand.ts` cuts the band, `core/borderScroll.ts` draws vine, curl, flowers and buds. The joint between panels runs through the middle of an open double flower, between two outer petals and along the midrib of two inner ones, and the stone on both sides of it is the same (test `borderart`). A saved job carries its own drawing and keeps it. `placeBorder` in `core/artShelf.ts` lays any border, for the screen and for MCP; its joint is never narrower than its grout allows. `node tools/border-sheet.ts vine-<name> 90 42 <out.png> 1300` makes the pictures (the first 1000 x 330 of it, scaled to 640 x 211).
- **Sheets that lock together** (`core/lockArt.ts`, designs `lock-...`): a scrolling vine as one sheet that repeats every 15 x 15 in. `core/lockDraw.ts` draws it on a square whose top is its bottom and whose right side is its left one moved down by half the side (`DROP`, a half drop as in wallpaper), so one kind of sheet covers a wall and flowers do not stand in rows. Each piece belongs to the sheet once, whole, so the outline follows the drawing and neighbors fit by themselves. Every seam of the ground is laid so that no piece rings round another or runs into its own copy (counted with Euler's number). That takes some seconds, so `node tools/lock-sheets.ts` draws them once from `core/lockLooks.ts` and keeps them in `core/lockSheets.ts`. `lockWall` lays them on a surface where the edges leave few crumbs and sheets, tries up to 14 starting places and stops at the first without a part that snaps (`flaw`, kept by shape), and cuts what would be a crumb in one with its neighbor. `install/lockPage.ts` makes the shop drawing, the map of the sheets and their count. The plan works on a grid of 0.05 in; `outlines` then finds each joint once for its two pieces and draws it back onto the true curve. After changing `lockDraw.ts` or `lockLooks.ts`, run `node tools/lock-sheets.ts` and remake the four library pictures. Borders and sheets that carry the name of a vine use the stones of that vine (`VINE_ART`): change all three together.
- **Drawn beside the screen** (`ui/artWorker.ts`, `useDrawn` in `ui/artDrawing.ts`): the library draws a chosen design in a worker and keeps it, so that the page goes on working.
- **The quick cut** (`core/tight.ts`): a drawing whose pieces fill its rectangle, share every line and never overlap is cut piece by piece without the inlay engine, by the engine's own rules. `tight()` proves it from the lines; anything else, a piece that needs a seam, or a hole of more than 0.3 sq in between pieces goes to the engine as before. A wall of 1,300 pieces takes under 1 s instead of 25. A piece that is grown back after its thin parts went is clipped to its own room, so neighbors never overlap.
  pale joint (`line`), 3/32 in wide; `placeArt` then takes the nearest grout of the job. The library shows ready pictures of them (`assets/designs`, 360 x 360, made with `tools/stone-sheet.ts` from 48 x 48 in, sheets from 45 x 45), since a vine takes seconds to draw, and begins with the eight in `FRONT`. Their marbles are the last block of `inlay/engine/materials.js`, with veins that follow each piece or run across a ground.
- **For an LLM** (`server/art.ts`, tool `stone_art`): the same library, plus drawings of its own in the part format. Its answer names each piece that is too thin or too small by its place on the surface.
- **Other stones** (`core/restone.ts`, `stones` of `stone_art`): swaps the stones of a design that is laid by the name they have now, without drawing it again; the new one can be a tile of the job. It says when a part would no longer stand out from its ground.
- **Sign-in** (`server/people.ts`, `ui/Door.tsx`, `ui/PeoplePart.tsx`): off until an owner turns it on, and then every address but `hello` and `me` asks who is there. `forbidden` is the one place that says what a role may do; the screen only hides what the server refuses.
  `tests/people.test.ts` reads the addresses off `server.ts` and tries each as a stranger, so a new one is closed by itself; one that only an owner may use goes into `OWNERS`.
  - People, salted scrypt hashes and hashes of the sessions are in `jobs/_people/people.json`. They are not in the copies: after a loss sign-in is turned on again. A file that cannot be read stops the app instead of opening it. A browser holds a random cookie for 30 days that no script can read.
  - After five wrong passwords for a name it waits, longer each time up to five minutes. A password given by the owner has to be changed first.
  - The programs of this PC (MCP, launcher, `Eyes`) show `jobs/_people/key` instead. They may not manage people or write as a person. Whoever can read the jobs folder in Windows can read this too: sign-in guards the app, not the disk.
  - The cookie is not marked `Secure`, because the app is on `http://127.0.0.1`. Before it is opened to a network it needs HTTPS, that mark, and a key for each person's assistant.
- **At a web address** (`startServer({ web })`, `launch.ts --web`, docs/HOSTING.md). The same server, still on 127.0.0.1, behind Caddy. `outside` is one question: was it asked by the name of the site? From outside `X-Tile-Key` counts for nothing, and with `web` no caller is ever `anybody`.
  - The first owner needs a code only the machine can make (`people.code`, kept as a hash, a day, once). Tries are counted for name and address together, for the address, and much later for the name alone (`#count`).
  - Assistants: `connect.ts` is a small OAuth 2.1 server for `/mcp` alone. Answers go only to claude.ai and to loopback (`appAt`), so registering keeps nothing. Codes count once; refresh tokens are changed at each use, and an old one that turns up ends the connection.
  - `/mcp` is passed to a second process (`brain.ts` starts `webMcp.ts`), so that laying out a room for one person does not hold up the others. It calls the app like any client, with the key of the machine and `X-Tile-For`: the caller is then `pc` with a `person`, `forbidden` holds it to that person's role, changes carry their name, and `show` reaches only their windows.
  - `webMcp.ts` refuses every argument named `file`, at any depth: it would be a file of the server. A tool that takes a path must call it `file`; `tests/web.test.ts` looks at every tool for that. `setFiles` answers with `#files=<job>` and not with a folder.
  - `tools/pack-server.ts` names what goes into the package, part by part, so jobs or grades cannot slip in.
- **Several people in one job.** `rev` keeps a save from writing over what its writer has not seen; `ui/keeping.ts` then puts both together with `mergeJobs`, item by item. `bothChanged` names what both changed: there the later one stands, and the save asks (`X-Tile-Keep`) that the other is kept as a version.
  - After another person's change the last 30 steps of Undo are carried over to it, so that Undo does not take their work away. After the assistant's, Undo takes that back, as before.
  - `jobs/<id>/who.json` holds the names, by version; two who take turns share one version for ten minutes, or every save would make one. `GET /api/here/<job>` says who else has it open; a window says so itself, after each new connection again.
- **Copies** (`server/copies.ts`) go to `jobs-copies/` beside the jobs until the user has chosen a place or stopped them; only for the owner's own folder, not for trials. `before` makes one when the version of the app is another than last time. The app never rewrites a job file on starting, and the first change keeps it as the older version wrote it.
- **Gallery** (`ui/GalleryView.tsx`, `core/gallery.ts`, `Store.gallery`): the open design of each job with tile in it, then the samples (`ui/samples.ts`). The room and the tile are read off the job; a sample's room is written down in the page, and `tests/gallery.test.ts` compares it.
  `GET /api/gallery` sends no client, price or note, because customers look at it; pictures come one by one (`/api/jobs/<id>/pictures/<picture>`). What was taken out is a list for all jobs (`jobs/gallery.json`); a sample is there as `sample/<file>`.
- **Favorites** (`core/favorites.ts`, `jobs/favorites.json`): the stars of the library, shared by all jobs, the screen and `stone_art`. What a browser kept before is moved there once.
- An inlay that runs over the edge of the surface or an opening is trimmed there, after the shop rules. Trimmed pieces are checked again for narrow parts.
- **Stone is counted by area**: finished, and as the smallest rectangle around each piece. The buying list also says how many tiles or slabs the arranged pieces take (see Cut files).
- The list of designs is read from `inlay/designs` when the app is built, with the owner's ratings shown and never changed.
- **Seams of murals.** A design with `seams: 'clear'` has straight seams that keep off leaves and petals they would only graze, which otherwise leaves a flat bump on the leaf. It is a
  choice of the design, not a new rule for all, so that jobs and approvals from before keep their pieces.
- **Rating** (`ui/RatingView.tsx`, `core/ratings.ts`, "Rate the designs" on the start page): keep, almost or reject, with reasons and notes. Ratings stay in `jobs/ratings.json`, count before those in the folder, and are
  saved as a `ratings.json` for the batch's folder. The app never writes to `inlay/designs` by itself.

### Shower floors drawn for their drain

`core/floorArt.ts` draws three floors (River stones, Shoreline, Ridges) for a pan that falls one way to a drain along its whole low side, one flat slope. `drainFloor` finds the free rectangle and returns nothing for any other floor, such
as four slopes to a center drain, a drain shorter than its side, or a pan out of square. The drawing is made by rule from that size, so it is never stretched or cut off, and it ends at the drain. Changing the pan later does not redraw it: choose the floor again.

- Pieces are cells between two lines, at most 5 in long with 1/16 in joints. Those sizes are our own choice, for many joints on the fall and for grip. Nothing here is a measured slip rating.
- The engine joins touching pieces with the same letter, so one stone has several letters (`O1`, `O2`). `InlayFields.tsx` shows them as one choice. The ground has a letter no piece uses.
- They use `sure: 1` in the design. In designs of hundreds of pieces that share edges the engine could lay ground over a piece. With `sure` the pieces are taken off the ground in a few rounds of pieces that lie apart, and each is looked at afterwards. Designs without it are cut exactly as before, because the
  owner judged them that way. They have not been searched for the same fault.
- 72 combinations of size and design were tried (36 to 72 in wide, 30 to 41 in deep). None had overlapping pieces, and one had a fragile piece: Shoreline on 48 x 41 in, which the findings report.
- Pictures (`core/pictureArt*.ts`) are painted on a fine grid, so pieces can neither overlap nor leave a gap; what is under about 1/2 in goes to its neighbor, and each joint is smoothed once, the same for both sides. They are drawn anew for each size.
- Cutting a shower floor takes 1 to 4 s beside the screen, a geometric floor of 144 x 96 in up to 12 s. (Until 2026-12-25 one size took a minute: the slivers of ground hung together in one net across the floor, and every piece was compared with all of it. Now each sees only the part near it.)

**A shower in a corner** (`core/cornerArt.ts`): Corner fronds is drawn once in the plan of the pan, from the corner where two walls meet, then divided at the valleys; what would be left as a splinter there goes to the piece beside it, and a joint that ends at a valley goes on in the next slope. Its seed was chosen by trying: 32 of them at five pan sizes with either corner, and the sample (test `cornerart`). A new size can still have a weak piece, which `stone_art` names.

**A drain in the middle** (`core/centerArt.ts`): Tide pool, Drain star and Agate. `centerFloor` finds the four slopes that meet round a drain, and `centerArt` gives each slope a drawing of its own whose rows end at the valleys, as far out as those of the slope
beside it, so the rings close and no piece crosses a valley. A neo-angle pan has five slopes; `centerRules` says which designs suit it (Tide pool and Agate: the star turns lopsided, the fronds need four slopes). They are four inlay layers, with 1/16 in left open on each side of a valley (our own choice). In pans of 36 x 36, 48 x 36, 42 x 51 and 60 x 32 in no piece is weak; with the drain far off the middle some are, and
are reported. A crumb of ground under about 0.15 sq in at the blunted tip of a row goes to the grout (`CRUMB` in `core/layout.ts`), only in designs with `sure`.

### Changing a drawing

- "Edit the drawing" on an inlay or mosaic, or "Start a new drawing", opens `ui/DrawingEditor.tsx` in place of the tabs. It has its own undo. The job
  changes once, on "Use this drawing"; stones that stay the same keep the material chosen for them (`redrawn` in `core/starter.ts`).
- `core/redraw.ts` holds what it does to parts, in the drawing's inches with y down; lengths are shown at the size laid. The shapes come from the engine
  before its shop rules (`draw`), so thin parts look thin there and are widened only when laid.
- Parts of the newest designs have about 60 points each. More than 24 cannot be dragged one by one, so the editor offers the same line with fewer.
- A changed design gets another name (`-edited`), so the owner's rating stays with the design that was rated. "Save as a design file" writes the
  part format; "Open a design file" reads it back. Nothing is written to `inlay/designs`.
- **Drawing in steps** (`core/snap.ts`): points and parts go in steps counted from the middle, and catch the middle, the edges and points of other parts. Alt draws freely, arrow keys move by a step,
  and places can be typed, measured from the left and the bottom.
- "Show the cut pieces" (`core/trial.ts`) runs the drawing through the same code that lays it, so what it shows is what will be laid. Parts too narrow for the shop are red.
- **Border drawings** open one panel at a time: the repeat, the corner or the inner turn (`panelOf`, `withPanel` in `core/borderDesign.ts`), with its neighbors drawn pale beside it to check that lines meet.
  The corner and turn are squares as high as the repeat. A new border starts with a repeat only (`blankBorder`).

## Borders

- **A strip** is a border with `strip` set: one straight side, level or upright, from edge to edge or of its own length. `onRow` finds the place
  where it continues the joints of the field under it. Rows above or beside it are not moved, so they can be cut, until the user chooses "Start the tile again":
  `core/restart.ts` then lays the same tile past the strip as a layer of its own, whose first row is whole. It moves along with the strip, and strips at the same height on other walls are done together.
- Any other border is a band that runs all the way round, inside the edge of a surface or an outline of its own. `planBorder` in
  `core/border.ts` works out its sides and corners; `cutBorder` in `core/layout.ts` makes the pieces. It is one layer, cut into
  the tile below it like any other.
- It is made of rows of tile, or of a drawing that repeats. A drawing has up to three parts: the repeat, a `corner` block, and a
  `turn` block for corners that point into the room. Those supplied are in `inlay/borders`, drawn by its `generate.js` and not yet rated by
  the owner. Any rectangular inlay design also works as a repeat, with plain corner blocks.
- **Each side holds a whole number of repeats.** The drawing is stretched or shortened to fit by moving its parts apart, so
  leaves and flowers keep their shape (`stretchDesign`). Over 15% the user is told; that limit is our own choice.
- **Blocks need square corners** (within 0.1°). Other corners are cut on the diagonal, and the user is told.
- Every repeat and corner block is a panel with a straight joint at its ends, so equal panels are cut alike. The engine rounds all
  corners, so a panel is worked out a little oversize and then trimmed; lines therefore meet at the joints. A piece that
  trimming leaves too narrow is flagged.
- Tile rows start at the inner edge, so a cut row is at the wall side. Along a side they are centered on a tile or on a joint,
  whichever leaves the longer end pieces.

## Mosaic

- A mosaic layer holds the same kind of drawing as an inlay, with a chip size, a least joint and the narrowest chip allowed. `layMosaic` in
  `core/mosaic.ts` fills each part of the drawing with rows of square chips that follow its outline, starting afresh at sharp corners.
- The parts come from the inlay engine, asked for nothing narrower than 0.6 of a chip and no seams, so thin lines are widened until a row fits. Small leaves and petals too thin for that
  are lost; when a stone loses over a quarter of its area, the user is told (`lostStones`).
- **Chips never overlap.** Small parts go first. Each new chip is clipped by straight lines, as with nippers, to stay a joint away from those already there. One that
  would get narrower than allowed, or lose over 70%, is left out. Last, open places are filled with chips where one still fits, and the rest is grout.
- **Shades** (`core/shades.ts`): a stone can be laid in several shades, scattered, or passing from one to the next up, down, across, or between rim and middle of each part. Only the material of a chip
  changes, never its shape or place. Shares are exact to the chip: chips are put in order by where they lie, with some chance mixed in so that the shades run into each other, and dealt out in that order.
- The background can follow the drawing all the way, or for a number of rows (`rows`) and then run straight.
- Where an opening or another layer takes part of the area, the rows run round it. An inlay is trimmed there instead.
- Chips can stand over a curved line of the drawing by up to 4% of a chip, but never over the edge of the layer's area.
- **Buying:** a material as small as a chip is counted by the piece, larger tile by how many whole chips one gives, with nothing off for the width of the cuts.
- `make/sections.ts` divides the full-size pattern into numbered sections of about `section` wide. A chip belongs to the section its middle is in. The
  mirrored pattern is for gluing chips face down on paper. The chips are not numbered; a letter in each says what it is made of.
- The starting values (3/8 in chips, 1/16 in joints, 12 in sections) are our own. More than 60,000 chips are refused.

## Tile on sheets

- `sheet` on a material says how many tiles across and up, the joint between them and how the rows move. A layer lies in sheets when its pattern is the
  sheet's; otherwise its tiles are counted loose, as a share of a sheet, and the user is told. Tile in a border or a mosaic layer is always taken off its sheets.
- The pieces stay single tiles. `laidSheets` in `core/sheets.ts` says which are on which sheet, from their place in the pattern, so drawings, 3D and checks need nothing new.
- **Every cut sheet is counted whole**, like cut tiles. Packs hold sheets, and "per piece" means per sheet.
- The cut list has no numbers for such tile: the installer's sheet lists how many sheets are cut, what is left of each and at which sides.
- Tile on sheets is flagged as narrow by `flagCut`, when that is less than the job's own limit (see above).

## Joints, level faces and rows

- `core/level.ts` compares the joint with how much tiles differ in size, long tile in running bond with the most offset, and the faces of layers that touch. The step from
  bowed tile is our own estimate: an even curve from end to end. "Bed them all level" makes the mortar behind thinner tile thicker.
- The limits are starting values in `core/job.ts`, with where they come from. The "three times the difference in size" rule is the least certain.
- Nothing is said about size and flatness while they are not entered. 
- `core/flat.ts` holds what was measured with a straightedge, and steps between tiles, against the limits. Between the quoted 12 or 24 in and 10 ft the limit is taken in proportion, our own estimate.
- `core/wear.ts`: changing the tile, pattern or grout of laid field tile, on some or all layers that share it. `wear` keeps joint, area and mortar, keeps the pattern when the tile fits it, starts again where the fewest narrow cuts are left, and lines rows up round corners. It also compares colors (CIE Lab) for color families and for how a grout looks beside a tile; those limits are our own. Used by `ui/PickTray.tsx` (pictures that are tried on: `Editor` then shows `seen`, the job with the change, while `job` stays as it is), by `change_look` and in part by `lay_tile`.
- `ui/SideBySide.tsx`: two to four tiles, patterns or grouts marked in the tray, next to each other over the window, up close or in the room. `ui/StonePictures.tsx`: stones of a drawing chosen from pictures.
- `ui/LookPick.tsx`: a list of materials (tile in a role, mixed-in tile, border tile, stones, grout, sealant, trim) with a small picture beside it that opens all of them as pictures, and below them real ones from the catalog: tile with exactly the same face (`shelfLike`), or edge trim in the height of the tile (`core/trimFits.ts`: not under the tile, at most 1/8 in over it).
- `view/glb.ts`: the room as a GLB file, from the same scene as the 3D view, in metres. Lamps are not in it. A view that the app sees through a left-out wall says in its camera's name which wall to hide. Opened once in Blender 5.1 without a window: sizes, stone, fixtures and cameras were right.
- `server/compare.ts`: the same comparison for a program: up to four looks of one surface in one picture, all from one place (`look` with `compare`). Nothing is changed.
- `ui/LaidPicture.tsx`: small pictures of laid tile, made with `layoutSurface`, so a picture cannot differ from what is laid.
- `core/place.ts`: where a field starts. `edgeCuts` measures how far the laid pieces reach in from each edge of its area, for every pattern but pebbles (dots under a tenth of the main tile are left out); `cutAt` works out the same for one row without laying it, and
  `startForCut` and `startFor` turn it round, for a cut that is wanted or a balanced start. `runOn` lets the next wall begin with the rest of the tile cut at this one, less 2 mm for the blade (our own choice).
  `toMeet` and `startBeside` put whole tile at one side of a niche, window, door or fixture. Its sides are taken from the hole in the tile area, not from the opening: trims and the tile inside a niche move them.
- `core/largest.ts`: `largestCuts` looks at every start (steps of 1/16 in, and the exact balanced ones) for tile in straight rows and takes the one whose smallest cut is largest. Smallest cuts are compared
  first, as shares of a tile; half a tile or more counts as good. Where starts are about alike (2 % of a tile), one that leaves no edge inside a joint and shaves nothing thinner than a blade wins, then the full size decides. Rows that run round corners (`rowsWith` in `core/courses.ts`) move up and down
  as one. Edges of the area shorter than 60 mm, and sides of openings shorter than 150 mm, do not count (as in `place.ts`). `largerCut` says when a clearly larger smallest cut can be had; the bar over the drawing shows it.
- `core/starts.ts`: the same button and MCP `largest` for tile **without** straight rows (`patternStart`; `bestStarts` does both kinds). Its edges have cuts of many sizes, so a start is judged by all pieces along them: each one's area divided
  by its outline, as a share of that of the whole tile, which is small for slivers and for tips. Below about a third the cost climbs steeply, so two fair cuts at both ends win over a good one and a sliver. All starts in one repeat are looked at
  with a fast cut along the edges, the best are cut for real, and a start from the middle is kept unless another is clearly better. All these limits are our own choice. A "small piece" in the answer is under a quarter of a tile by that measure, or narrower than the job's limit.
- `core/repeats.ts`: the two shortest moves that bring a pattern onto itself (found from the drawn tiles, so a new pattern needs nothing extra), and the same pattern on walls round a corner: `patternLevelProblems` reports one that does not meet in height, `levelPattern` puts it level.
- `install/bench.ts` puts the lines of `saw.ts` and every other cut of a job together, with those alike on several surfaces in one line, for the **Saw list** under Cutting (`ui/SawPart.tsx`) and MCP `saw_list`. A line is known by what is cut (`id`), so a tick never stands for a cut that changed. Ticks stay on the device: they are no change to the job, which would need a new approval.
- `install/saw.ts`: the straight cuts of all surfaces by tile, direction and size, printed as "At the saw" in the job package. Pieces of a line are at most 0.4 mm (`SAME`) off the size printed. `angledCuts` does the same for one slanted cut over a rectangular tile, as herringbone and tile on the diagonal have along every wall, or a wall out of square:
  the two places to mark, the angle to check it, and for a corner whether it is the upper left or upper right one, which cannot be turned into each other.
- `core/fitted.ts` puts something into a wall that is there already (`fitIn`): a hole, and for a niche or a window with depth its inside, made by the same builder (`build.ts`) as in a new shower, so both come out equal (a test compares them). After a niche in a composed wall is moved, sized or taken out through the tools, `core/repaint.ts` paints the wall again by its recipe; on screen it does not yet.
  - The front field tile of the wall is laid on the new faces: rows level, joints of the back behind those of the wall. `finished` then decides only the new corners, and copies trim, band and sealant from corners the job has already. Nothing else in the job changes.
  - `readInside` recognizes an inside that is still as built, within 1 mm. `resize` rebuilds only such a one and keeps its tile where it is in the room; one corrected by hand is left alone, and the user is told. `moveTo` takes an opening to another wall as one stiff thing: ids, layers and edges of its inside stay, and only tile that ran on from the old wall is laid anew from the new one.
  - `toWhole` gives the nearest size whose sides lie at joints. An opening that fits between two studs is never made wider than that. `fillIn` takes an opening out with its inside.
- `core/openings.ts`: `moveOpening` moves an opening along its wall with the surfaces that hang together with it alone (`insideOf`, also used when a wall is leaned) and the things standing in it. The app uses it for dragging,
  typed positions and `toJoint`, the shortest way to a joint. Changing the *size* of a niche still does not change its inside.
  While tile is dragged (`ui/SurfaceView.tsx`) only its layer is laid again with `cutToArea`: its area does not depend on the start. 7,000 tiles take about 25 ms.
- `core/courses.ts`: tile and level strips laid on another wall keep their height in the room. Where two walls with the same rows share an upright corner, rows more
  than 1 mm apart are reported (our own choice), for every pair of fields along the corner, and "Line up the rows round the corners" moves the others the shorter way. Grids, running bond and planks have rows that are compared; for the other patterns see `core/repeats.ts`.

## Setting: mortar, waterproofing, edges and corners

- `core/sides.ts` finds where sides of surfaces and openings touch in the room, and whether the corner is inside, outside or flat (the slopes of one shower floor always are flat to each other, `inPan`; else under about
  6 degrees). Everything about edges is kept on the surface by side number; `reshape` moves it along when a corner is added or removed, so
  every change of an outline in the app must go through it.
- **Inside corners.** The user says which tile stops (`against`); the other runs behind to the bare surface. The one that stops is cut back by
  the other's tile and mortar thickness (`takenByCorners`), more in a corner that is not square, and then by its own edge gap. A corner that
  is not decided is cut to the bare surface, as before, and reported. "Decide the corners" lets the surface earlier in the job run behind: our own choice.
- **Outside corners** (niche edges, bench, curb, window returns). The user says which tile laps over (`laps` on its edge). It runs past the bare edge until
  its end is flush with the face of the other tile, or stops an edge gap short of a trim, whose visible width the user enters. The other runs up to its back.
  `reachOf` in `core/sides.ts` works this out for each field layer, with the inside corners at the ends; `tests/lap.test.ts` checks that no two tiles
  are in one place round any outside corner of 13 showers. "Decide the corners" lets tile that faces up (a sill, a seat) lap over, otherwise the surface earlier
  in the job: our own choice. A corner that is not decided is cut to the bare edge and reported.
- **Miters.** With `laps: 'miter'` on both sides, both tiles run on to where their faces meet, less half the edge gap each, measured square to the bevels. Sizes in the cut list are of
  the face; the bevel only takes away behind it. The package gives the angle and the pieces for each side, labels name the side, and 3D bevels the tile (`bevel` in `view/scene.ts`).
  Only one side set to a miter is reported. The bevel runs to a sharp edge: an eased or blunt edge is left to the fabricator. A miter suits only tile that is the same all through;
  the app says so and does not know whether a material is.
- The buying list says along what length the end of lapping tile shows, or is mitered. Bullnose pieces are not counted apart.
- Not worked out in outside corners: corners more than about 15 degrees from square (reported), and borders and inlay, which end where they were drawn.
- A border still follows the bare edge. Where tile stops short in a corner, a border closer to the edge than that is trimmed, not moved.
- **Movement joints.** Each inside corner, and each edge of a floor, needs sealant or a note that it does not. A joint through the tile is a strip
  with no tile and no grout, cut out in `layerAreas`, so the drawing, cut list and 3D all show it. Runs are measured along the surface's own
  two directions, between those joints. `core/movement.ts` (no layout, no catalog) says how wide a joint has to be and follows the joints outwards from the
  starting tile: one whose near side lies at the edge of a row is *open*. Beyond an open joint wider than the grout, `layField` lays the tile from a start moved by the difference
  (`baysOf`), so nothing is shaved; any other joint is cut through the tile. This is worked out from the drawing, never stored. `closedUp` gives the box as the pattern
  sees it: use it with `cutAt`, `startFor` and the like. When tile moves, `jointsAlong` moves the open joints with it; the app's `edit` and the MCP `change` both call it.
- `core/joints.ts` puts joints in (`putJoints`, used by **Movement joints** under Setting and the MCP tool `movement_joints`): over the joints of the slab (`slab` on a movement
  joint), evenly between them, with sealant or a profile (`profile`, a DILEX of the catalog). Widths come from TileLetter's words on EJ171, not from the Handbook.
- An offset typed as 33% or 0.333 is laid as a third (`evenOffset` in `core/patterns.ts`); before, rows crept further each time and left slivers at joints.
- The spacing limits and the DCOF limit are starting values in `core/job.ts`, with what they were taken from. They come from
  secondary sources, not the standards, and the app says so. Sun, slope and bare feet are not looked at.
- **Quantities**: mortar for the tile and its joints; waterproofing for the surface less its openings, with no overlaps; sealant at the full depth
  of the tile; trim cut from whole pieces, where a run longer than a piece gets a joint and other runs do not. Coverage always comes from the user.
- 3D shows tile standing on its mortar, and the trim of outside corners as a plain strip. Other trim and band are not drawn, and sealant has the grout's color.

## The build-up behind the tile

- `assemble` in `core/assembly.ts` takes a job, the catalog and the user's choices (`build` in the job: system, what is behind the walls and under the floor,
  swaps, what is left out) and gives a new job with every layer from the framing to the sealant, a reason and a check for each, and warnings. The app
  (`ui/BuildView.tsx`) and the MCP tool `build_up` both use it. Running it again first takes out what it put in (parts with a `role`), keeps prices, and with the same choices changes nothing.
- `workGroups` in `core/amounts.ts` sorts surfaces by the work behind them: shower floor, shower walls, curb, niches, seats, floors, dry walls, outdoors. It goes by
  wet, outdoors, kind, slope, drain and what they touch.
- **Steam** (`core/steam.ts`): `STEAM` holds what each maker's sheet says about steam, with page and link; `tests/steam.test.ts` holds it against the catalog. With `steam` on the surfaces, `assemble` takes the maker's
  sheet or board for steam rooms, and `steamFound` names what is ruled out, what nobody has read, and an open ceiling. A new catalog product that speaks of steam needs a line there.
- A swap is checked against `ROLE_KINDS`; one of another kind is in `Plan.refused`.
- **Shower without a curb** (`core/curbless.ts`): `Base.curbless` holds the layers on both sides of the entrance and the step between the finished floors. `entrances` in `core/wet.ts` finds the open sides and their
  joint, which counts with the band of the corners. Both points stay open until a line that begins “Shower entrance:” or “Membrane past the entrance:” is in the notes or under Work done.
- **Tiled ceiling** (`core/ceiling.ts`): a surface of type `other` that faces down; `isCeiling` in `core/surface.ts` tells it from the top of a niche. Its drawing is seen from below, with the low side at the bottom. It
  stands before the walls in the list, so its tile runs behind theirs. Ceilings whose joists run across are laid out turned over the diagonal. When a curb is fitted, a ceiling stays where the house has it.
- **Ready-made niches** (`core/niches.ts`, `ready` on an opening, version 44 of the job file). Sizes come from the catalog; flange, fixing and sealing of each maker stand in `READY_NICHES` with their page. The opening keeps product, item, size and flange, so that boards and sheets need no catalog. A new shower or tub can have one (`Recess.ready`); `takeReady` in `fitted.ts` then puts it on the buying list.
- **Tile and niche together** (`core/aroundTile.ts`): `movedAround` tries starts of the tile side to side, by the cuts at both ends of the wall first and then by how far the niche has to go, lays out the best few and takes the first that gives more sides at a joint and no more narrow pieces. Tile that ran on round the corners goes on doing so.
- **Niches at the joints** (`core/around.ts`): `wholeAround` sizes or moves every niche; `lowsOf` in `rows.ts` says where the rows beside a stretch begin, which differs from row to row in an offset pattern. Its test reads the edges off the laid pieces, not off that rule.
  Its inside is a group of its own (`ready-niches`), which is why no board, membrane, band or corner is counted there; tile and mortar are. `boards.ts` cuts the board for the flange. Its part is counted by `ready-niches`. `resize` to another size makes it one built on site again.
- **Corner seats and footrests** (`core/seats.ts`). `nookAt` finds the inside corner at an end of a wall. `addSeat` cuts its shape out of the walls and the floor (`recut` keeps what was decided for each side) and adds ordinary surfaces of type `other`: a three-cornered top, a front, and an underside when it hangs.
  `readSeat` recognizes one by its shape, so nothing about it is stored; `takeSeat` closes the walls and the floor again, and `resizeSeat` is both in turn. A ready-made one has `ready` (product and item) on its faces; they form the group `ready-seats`: no board or membrane, but band to what they touch. Fixing and sealing of each maker stand in `READY_SEATS`.
- **Metal shelves** (`core/shelves.ts`) are `things` of the kinds `shelf` and `corner-shelf` tied to a line of the buying list, which counts them. They lie in the level joint nearest to the height asked for. Version 45 of the job file added both kinds and `ready` on a surface.
- **Drawn after the build-up** (`behind` in `core/assembly.ts`). Amounts follow the drawing, but a rule only counts the kinds of surface that were there when it was made. `behind` works the build-up out again with the choices of the job and names lines and surfaces that are missing;
  its result is what the button puts in. It never objects to what was changed by hand, only to what is absent; “Leave out” adds to `skip`. The screen asks half a second after the last change (`ui/BehindPart.tsx`), since it takes up to 0.2 s.
- **Said where people order** (`outOfDate` in `core/assembly.ts`, `install/late.ts`): `outOfDate` adds what is still counted though nothing in the drawing needs it. The warning stands in Estimate and Install, on the first page of the installer's package, on the buying list and its spreadsheet, and in the books of installer and buyer. The client's book never has it; the proposal says only that the price can still change.
- **Offcuts of large tile** (`core/offcuts.ts`): how many tiles a setter needs who takes a second piece from what is left, keeping the tile's own edges at the joints. Only said beside the count, never taken off it.
- **Parts follow the drawing.** A part with `counts` (area, seams, screws, bed, corners, pipes, drains ...) has its number worked out whenever it is read:
  use `liveParts(job)`, not `job.parts`. Typing a count on the buying list ends that. Waste of the job is added to what is cut, not to pieces.
- Leveling clips, wedges and spacers (`core/spacing.ts`, `ui/SpacingPart.tsx`, MCP `spacers_and_clips`) are parts with `counts.tile`. `spacedLayers` finds, from the laid pieces, the sides with a tile across the joint and the places where corners meet;
  `LEVELERS` turns the length of a side into clips by each maker's table. `spacingGaps` says when a changed joint or tile no longer has a fitting clip or spacer on the list. Where no cross is made for a joint (3/32 in), T spacers are taken.
- **Sealer** (role `sealer` of the build-up): for materials of type `stone`, counted by `stoneFace` at the least coverage its sheet gives, since nobody can know how much a stone drinks. Stone-look porcelain gets none; cement tile is not recognized.
- **Grout in two boxes** (`HALVES` in `core/takeoff.ts`): the color pack of CEG-Lite and EzPoxy EzClean brings its hardener or resin as a line of its own, one for one. It is worked out each time (`isHalf`); only a price typed for it is kept.
- **No $0.00**: `sumOf` gives the last line of the list for screen, paper, spreadsheet and MCP, and no amount when nothing has a price.
- **Steps** (`core/stairs.ts`, `ui/StairsPart.tsx`, `install/stairSheet.ts`, MCP `stairs`) are ordinary surfaces. `flightsOf` finds them where a plumb face of type `other` meets a level floor along its upper edge; one step alone counts only outdoors, because indoors it may be a raised hearth.
  `risesOf` adds tile and mortar to both ends of each step. What the drawing cannot show (floors at both ends, a mat, whose limits count) is in `job.stairs`. The nosing is a strip on the front edge of the tread, with `laps` as wide as it lies on the tread.
- **Bags are shared** (`shareBags` in `core/takeoff.ts`): lines with the same product and item number of a mortar are added up before they are rounded to bags. One line has them all; the others have none and say in `shared` how much they
  take. Lines with bags of their own on hand, and parts whose number was typed, stay by themselves. Lists read `jobTakeoff`, not `liveParts`, for how many to buy.
- **Outlets are holes for the box** (`core/boxes.ts`): the plate is only drawn over the tile. `plateSized` finds openings of older jobs that have the size of a plate.
- A tray or curb that is waterproof itself has `dry`, the kinds of surface it covers. They then need no membrane (`keptDry`). Foam board counts as the waterproofing material of its walls.
- **Backer board** is laid sheet by sheet in `core/boards.ts`: `layBoards` tries rows of lying and standing sheets with their joints on studs, keeps seams, where it can, off the
  corners of openings, and weighs sheets against pieces for all surfaces together (one more piece has to save a third of a sheet, our own choice). Offcuts are used again; every cut
  goes straight through, as when scoring and snapping. Sheets, screws and seams on the buying list come from that layout (counts `boards`, `board-screws`, `board-seams`, `board-joints`).
  `BOARD_RULES` holds each maker's spacing and gaps with the document they were read in, and says which numbers are ours. Version 28 of the job file added `wallBoard`, `floorBoard`
  and `boards` (how sheets run on a surface, where its first stud is) to `build`. The layout itself is never kept in the job. `install/boardSheet.ts` draws it for the screen, the installer and MCP.
  For a shower on a Schluter base, `boardsFirst` (`core/base.ts`) says how far the boards go past the drawn wall: down to the subfloor, and on one wall into the corners behind the next boards. A `BoardSurface` keeps both, `surface.outline` (drawn)
  and `outline` (board), and `frame` between bare studs. That boards go up before the base is in the handbook; which wall is first is our choice. Other bases keep the drawn wall, and the base sheet says what to settle. Sill and top of a niche of board run over the ends of its sides (`overSides`).
- **Wide band.** Where two walls of KERDI-BOARD on studs meet, the build-up takes the 7 1/4 in KERDI-BAND (role `corner-band-wide`): the 1 1/4 in washer keeps a screw at least 5/8 in from the corner and the band has to reach 2 in past it (handbook, page 22), more than half of the 5 in band. `wetPlan` reads the width from the strip on the edge.
- **Waterproofing** is worked out in `core/wet.ts` (`wetPlan`), never kept in the job: faces (the parts of a floor that falls from several sides are one), strips of a sheet membrane
  with their laps, both ways tried and the one taken that uses the least of the rolls all together (`laySheets`, `offRolls`), litres and wet film of a liquid from the coverage of its pail, and
  every corner, edge, board seam, row of screws, pipe and drain to be sealed. A sheet membrane is bought by its strips (`takeoff.ts`), and band over foam board by `band-seams`:
  its seams, the rows of screws no seam or corner covers (`screwRows` in `boards.ts`) and the outside edges. Along a KERDI-LINE at a wall there is no band (`besideChannel`): the collar of the channel seals there. Version 29 of the job file added that count and `membrane` in `build`
  (how strips run on a surface). `install/wetSheet.ts` draws and words it for the screen, the installer and MCP.
- The studs are one spacing apart from the left end of a wall until the first one is typed in. The studs themselves, blocking and plumbing are not counted. Joists and the joints of the subfloor are not known.
- Our own starting values, said as such on the screen: trowel by tile size, and 1-1/4 in of mortar bed at the drain. Fastener spacing comes from the makers' guides.
- Which product goes where is our reading of the makers' sheets, not a warranty: the plan points out parts of other makers.

- **Any grout and other trowels** (version 30): `groutLine` names a grout of the catalog in place of the three lines that systems start with, and `trowels` the setter's own notches for three sizes of tile. A data sheet without an
  amount for that trowel is said on the line, with what it was counted for instead. Grouts of makers without a system get the sealant their maker names in the same color, where the catalog has one.
  Each joint takes the color of the grout beside it (`groutBeside`, `sealAll` in `core/edges.ts`), with a role of its own for each color (`sealant`, `sealant-2` ...); where a wall stands on a floor it is the floor's color, our choice.

## Floor warming

`core/heat.ts` lays a heating cable on a dry indoor floor; `install/heatSheet.ts` draws it and writes its sheet, `ui/HeatPart.tsx` shows it under Cutting, and `floor_warming` is the MCP tool.
The job keeps (`heat`, version 31) whose system, the voltage, where the thermostat hangs, what was typed as standing on the floor, and **the cable itself**: it cannot be cut, so when the
drawing changes the app says that it no longer fits instead of silently taking another. The path is worked out each time (`heatPlans`).

- **Rules** (`HEAT_RULES`) hold each maker's distances, lane, cold lead, largest load, least tile and products, with the source. `open` names what the maker does not say and where the number comes from instead.
- **Where it may lie** (`zonesOf`): the floor less the margin, less openings, less what stands there (`things`: cabinets, tub, toilet) and what was typed, each with its own distance.
- **The path** (`trace`): a lattice of three lattice steps to a lane. Blocks of two by two lanes are joined to a tree with long branches, and the line goes once round that tree. That gives one
  closed line that cannot cross itself and can begin at any point; single lanes left at the edges are then taken in. 36 positions of the lattice, both directions and both sides are tried; the longest line with the fewest turns wins.
- **The cable** (`fitCables`) is the longest whose printed area is no more than the area inside the margins, and that is shorter than the runs. `drawnIn` then takes turns back at walls and cabinets until
  the line is as long as the cable, so what stays cold is a margin at the edges. Two cables start side by side and go round in opposite ways.
- **Mat and mortar** come from the build-up: a warmed floor gets the mat that holds the cable in place of the usual one. Cable, thermostat and power module are parts with `heat`, the floor they belong to, which a new build-up leaves alone.
- Not yet: shower floors, closer spacing (3-2 studs), more than two cables on a floor, cables kept off movement joints, moving things on the drawing by dragging.

## Taking out the old

- **What stood there** (`there` in `core/tearout.ts`): a drawn space shows the new design, so the list of old things never takes from it what was chosen as new. What stood there, how high its tile went and whether the floor comes out is asked for until it is said. A scanned space lists what the video shows.

`core/tearout.ts`. The job keeps only what the contractor said (`tearout`, version 35): for each wall and floor the old cover, what is behind it and how thick, what else goes, how it is hauled. `tearoutOf` works out areas, weight, bags and gains each time.

- **Weights** are pounds per square foot from a published table (`WEIGHT_SOURCE`). What is not in it, such as acrylic panels and fixtures, is named as not weighed. A bag holds 40 lb unless changed (our own choice).
- Curb, bench and niches of the drawing are new work and are not counted as old. Areas are those of the new drawing, so a wall that was tiled to another height has to be given its own.
- **What the space gains** compares the old thickness with the new board. It is a table: the drawing is not changed by it.
- The estimate counts its own lines for it (`price.ts`), in place of the one line "Tear out and haul away"; the work plan begins with the task `demo`. The paper is `install/tearoutSheet.ts`, the screen `ui/TearView.tsx`, the MCP tool `renovation`.
- **To the new board** (`toBoard` in `install/tape.ts`): each wall of a scanned space goes out by what comes off it, less the new board. `scans[].board` keeps how far, and the old sizes and tapes, so it can be brought up to date when a wall turns out thicker, or taken back. `pull` moves one side: floors and curbs stretch; niches, benches, seats and drains go along whole. A size taped afterwards wins.
- **Another size for a drawn space** (`install/resize.ts`, `ui/SpaceSize.tsx`): the job does not keep what a space was built from, so `spaceAt` reads its box off the surfaces that share a name. The space is turned square to the axes, `pull` moves the side, and it is turned back. A pan with four slopes is made again round its drain: level edge, same least fall. One slope stays as high at the entrance as it was. The test builds the space at the new size and compares every corner.
- **Sizes from a scan** (`core/taped.ts`, `scans` in the job) count as "about" until taped. `install/tape.ts` puts a taped one in: everything from the far side on moves, niches keep their size. It refuses a size more than 30% off, or when the drawing was changed since the scan.

## Your price lists

`core/brand.ts` makes products and prices of a table, `server/readers/table.ts` makes tables of a file (`pdfjs-dist` for PDF, `fflate` for the zip an Excel file is). Kept lists are `jobs/brands.json`; `withLists` lays them over the catalog, on the server and on the screen, so all of the app sees one catalog.
`CATALOG.md` says how lists are read and what is not.

- **Left out rather than guessed.** A row without a material, a box that does not match its pieces and size, two numbers in one cell, or an unknown unit costs the row or that fact, and the reason is shown.
- **A price is per what the list says**: the column's heading, then the row's unit, then what the user chose for the list. Without any of them there is no price.

## My usual

`core/ways.ts` keeps how a contractor builds, by name, in `jobs/ways.json`. A way is learned from a job (`learnWay`) and put into another (`applyWay`); the screen (`ui/WaysPart.tsx`) and the MCP tool `my_usual` share both.

- **It holds choices, never results.** Colors, sizes and amounts are chosen again for each job by the build-up, the trim and the spacers. A swap is kept as a product: `fitPicks` first runs the build-up without swaps, then looks for the same item among
  what that line offers here, then for the same product in another size or color. Trays, drains, grates, curbs and corners that do not come in a fitting size are not forced in, and that is said.
- **What was found on site stays.** Walls, floor and studs of a job that has a build-up are kept. Without one, what the contractor usually finds is taken, and named as something to check.
- **Trim** goes on outside corners where tile laps over and where a field stops in the middle of a wall, in the lowest height that is not under the tile there. Edges that have a trim keep it, so using a way twice changes nothing.
- Rates and conditions are one set for all ways (`usual.json`, `core/price.ts`).

## Accessible bathroom

`core/access.ts` (the limits with their section and link, and `accessOf`), `install/accessSheet.ts`, `ui/AccessPart.tsx`, `server/accessTools.ts`. The job keeps only which kind of shower is wanted (`access`, version 57); everything else is compared anew each time. The rules are written for public places, and every place that shows them says so.
`core/seatReach.ts` measures how far niche, valve and hand shower are from a seat in the shower; it only makes lines of text for the tools. `core/nearColor.ts` finds the tile nearest to a color in the whole catalog, for `find_products` and the catalog screen.
A line is "not known" where the drawing does not say enough: it is never taken as fitting.

## A rough price for the first call

`core/rough.ts`, `ui/Rough.tsx`, `server/roughTool.ts`. A few sizes become a real draft job with plain tile (`draftOf`), so areas come from the same drawing code as everything else, and `workIn` and
`startLabor` count and charge it at the kept rates. Boards and waterproofing are counted on wet surfaces although no build-up is chosen. What tile and the other goods cost by area is kept in `usual.json`
(`rough`). Of typed lines only those that belong to every job of the kind are taken, because kept lines may come from one odd job. `pastOf` reads agreed totals of the contractor's own jobs. While anything is
missing `range` is null, and then there is no message either. Glass and fixtures are added last: no allowance on them, and they do not count toward the least the contractor comes out for.

## The calendar over all jobs

`core/calendar.ts`, `ui/Calendar.tsx`, `ui/booked.ts`, `server/calendarTool.ts`. Nothing is stored of a day: each job is laid out by `planDays` with its own plan (`bring: false` leaves out what must be on site; the samples then take 1 to 15 ms each). Days off and the number of crews are kept in
`usual.json` (`calendar`), and the days off also stand in each open job (`plan.off`), because its papers must say the same without the folder. Changing them writes every open job, only when a person or their assistant asks, and can be undone; finished jobs stay as they were done. `firstFree` tries one start after the other,
because drying times, weekends and days off make the days of a job depend on where it begins.

## Work plan by day

- Ready-made niches and hanging seats come on the day of the boards, standing seats with the tray, before the water test (`core/days.ts`).

`core/days.ts` (`planDays`) works the days out from the job each time; the job keeps only what the contractor says in `plan` (version 30): first day, hours in a day, weekends, and a time for each task. The screen is `ui/DaysPart.tsx` under Install, the paper
`install/daySheet.ts`, the MCP tool `work_plan`.

- **Tasks** come from the drawing (`tasksOf`), in a fixed order: prepare, board, bed, membrane, water test, mat, walls, tops, shower floor, floors, grout, seal, fixtures. Work by area has a speed in mm² a day; the rest is hours. Speeds are kept for the next job in
  `usual.json` (`pace`), hours for one job are not. A task without a time counts as none, is named, and the plan then says "at least".
- **Waiting times** are never ours. `core/waits.ts` is written by `tools/build-waits.ts` from `facts` in the catalog, with the words of the sheet; a test fails when the two differ, so run it after changing the catalog. Of a range the longest is taken. The time before a
  water test comes from `WET_RULES`. How long the water stands is entered: the local code decides it. A product whose sheet names no time, or a stand-in, is listed as open.
- **The clock** runs in hours from midnight of the first day. Work begins at 8, which only decides whether 24 hours are over by the next morning. Things dry through nights and weekends; a new task does not begin in the last hour of a day (our rule).
- Amounts to bring stand on the day a product is first needed, for the whole job, in packs like the buying list.

## Base round a room and drains in dry floors

`core/wallBase.ts`: base is a field layer of its own with `foot` (its height), in front of the wall tile, so the tile behind it is not counted. A painted wall gets a surface only as high as the base. `settleBases` puts it right after changes to tile or build-up. `view/shell.ts` leaves out the painted baseboard there.
`core/floorDrain.ts`, `install/floorDrainSheet.ts`: the floor stays flat in the model; the fall is kept in `falls` on the drain, and depths, bed and notes are worked out from it.

## Fixtures and glass

- **Wood behind a grab bar** (`core/blocking.ts`): place and height of the bar on the schedule, the wood on the framing sheet, and an open point in the checks until somebody writes down that it is in. 34 in to its middle, wood 5 1/2 in high and 3 in past each end are our own starting values.

`core/fixtures.ts`. `calledFor` reads from the drawing and the room what a space needs: a shower floor asks for valve, trim, head and arm, and a door when there is a curb; wet walls without a
shower floor are a tub surround and get a spout and a tub; a sink, toilet or basin that stands in the room gets a real product. `chooseFixtures` returns a changed copy of the job, a line with a reason for each
place, and what to settle, like the build-up does, so the screen, MCP and the tests share it.

- **Pipes set to the tile** (`core/pipes.ts`): valve, head and spout go up to 3 in (`REACH`, our own choice) to the middle or a joint of the tile where their holes leave the fewest pieces too narrow to cut. Fittings over each other stay so.
  Only fittings that `chooseFixtures` has just drawn move by themselves; the rest on request (a tick on the screen, `move_tile` with `pipes`). `isNarrow` in `core/checks.ts` passes over tongues thinner than 1.6 mm and the specks at a round notch.
- **The tile run to the rim** (`install/torim.ts`): moves the foot of the wet walls to the tub that stands there. Openings, rows and other corners stay. `toRim` then measures the walls from their new foot (`core/refoot.ts`), so that heights are the same everywhere; jobs whose tile was run down before 2026-12-27 keep the old origin, and answers say so.
- **A basin fixed under the counter** is drawn with a counter that is open over it (`standAtWall`, `sinksIn`); one that stands on it stands on the cabinet.
- **A fixture is a part** with `fixture`: its place, finish, and what the maker's sheet asks for (hole, plate, depth, opening, which valve), in mm and copied, so nothing depends on the catalog later.
- **A thing in the room can be a picture of one** through `part`. Taking the part off the list leaves the picture as a stand-in. `part` does not count in `sceneMark`.
- **Holes** are ordinary round openings (`cutHole` in `things.ts`), so cuts, membrane seals and the installer's sheet follow. Only fittings on the shower wall are cut by themselves; counters and floors are left to the user.
- **The opening for a door** is the length of the curb less tile and mortar on the walls at its ends (`doorway`).
- `fixtureProblems` reports a trim without its valve, a hole outside the sheet's range and a door that does not fit, on the surface it belongs to. `schedule` is the table in the job package.

A set (trim and head in one box) is one part drawn as several things: `drawsAs` matches them by kind, so choosing again changes nothing.

The start of small hexagons and other mosaics (`allStarts` in `core/checks.ts`) is also searched off the centre, where a sliver under a fifth of a tile counts three times:
rows that start half a tile on often leave slivers at both walls when they are centred.

## Cut files

- `make/nest.ts` numbers every inlay piece in the job and arranges the pieces of each stone: first on the stone on hand (`stock`), the smallest
  first, then on new tiles or slabs of its entered size. Pieces are turned but never flipped. A stone whose `grain` is
  level or upright is turned only by half turns, so its veins run that way in the finished work. With `drawn` they follow the length of each piece (`veinRun` in `core/veins.ts`): it lies on its sheet with the veins along the sheet, and the numbered map has an arrow in every piece.
- `make/pack.ts` fits them together by their outlines, on a grid of about 1 mm for a tile and 4 mm for a slab. A piece takes every cell it touches
  and blocks every cell within the gap, so rounding can only make the gap wider. Each piece goes, in the best of 8 turns, where its top is lowest. It is done twice, the
  largest first and the widest first; ten other orders saved no sheet in the samples. Holes in pieces stay empty. The entryway takes 17 tiles
  instead of the 22 of the simple rows used before, and the mural 19 instead of 23. A shop's own software may fit more.
- Two pieces can share a curve, which a straight saw cannot follow. The Cutting tab says so.
- **Buying:** inlay stone is bought in whole tiles or slabs. Waste is added to the sheets used, the last one counted as far up as its pieces reach, and then rounded up.
- Numbers are a letter for the layer, then the piece: `A-12`, or `A-2.3.12` for side 2, repeat 3 of a border, or `A-C1.12` for its first corner.
  The numbered map of each layer is at full size and uses the same numbers. Changing the design changes them, so files and maps
  must come from the same version of a job.
- Files are in millimetres, face up, with outlines at the finished size: the machine allows for the width of the cut. Each holds a 100 mm line
  to check the scale, and says that it is unproven. The DXF is R12, the same kind as `fabrication/` writes.
- **Curves** are drawn as many short lines; `make/arcs.ts` makes them into arcs in the DXF where every corner stays within 0.05 mm and every line within 0.1 mm. The SVG keeps the lines.
- **Thin parts:** the engine shares slivers out so that no piece gets a thin spur, but an opening or an edge that cuts through finished pieces can still leave one. `hasSpur` in `core/inlay.ts` finds them, and the Drawing and Cutting tabs both show them in red.
- **Slits** narrower than 0.2 mm that the engine leaves in a piece are filled (`whole` in `core/inlay.ts`): no blade can cut them.
- The two starting distances (1/4 in between pieces, 1/2 in at the edge) are our own, not from a shop.

## Tile made from clay

- A material with `clay` is made by the user. Shrinkage is a measured value: a mark scribed on a wet test tile and measured after firing, along and across the rolling direction. **Until it is
  entered no tool is made.** Pieces of inlays and of drawn borders are covered; whole field tile and mosaic chips are not. Thickness is taken to shrink like the length: that is an assumption.
- `make/clay.ts` grows each outline by the shrinkage and makes one of two things. **Cutters**: a wall round each shape on a plate, with air holes, the piece number and an arrow for the rolling direction, as
  closed STL solids for a 3D printer. Tiles of one shape share a cutter. **Slab outlines** for a cutting machine: DXF and SVG, mirrored because the clay lies face down, with the number engraved on the back.
- It lists holes, tiles too big for the printer, narrow, long or slender tiles, and inner corners too tight for the bit.
- `make/mesh.ts` builds the solids. The triangle library drops corners that lie on a straight line, so points are moved by a hair and each solid is checked to be closed.
- Tests compare five cutters with those `fabrication/` makes from the same outlines. The starting tool sizes are placeholders of ours, the same as in `fabrication/config`.
- **Unproven.** No cutter was printed and no tile was formed or fired. Every file says so.

- **Doorways** (`core/doorways.ts`) of a floor are kept as `doors` on its edge: from the first corner, width, next floor, how much lower, profile, `open` for one without a door. It chooses DECO, RENO-TK, RENO-U, RENO-RAMP, RENO-V or SCHIENE by what the price list says each is for, in the height of the tile; past `outside` none, and the sill stays an open point. `keepDoors` in `sides.ts` holds them in place when the outline changes. `ui/DoorwaysPart.tsx` is the panel under Setting.
- **Trim where tile stops.** `freeEnds` in `core/sides.ts` finds where the area of a field ends with bare surface past it. A `trim` on the layer stands there, with its
  outside on the end of the area, and the tile stops short of it by what shows of the trim and the edge gap. Without one, the buying list says how much edge shows.

## Painted and printed tile

A picture never changes the tile under it: the layer stays field tile, cut, counted and bought as before.

- **What lies where** (`core/prints.ts`): `decorated` gives every piece with the pictures on it as matrices from the square 0..1 to the surface. `across` lays one picture over many tiles, `each` the whole of it on every tile, with quarter turns from `turns`. Walls that meet end to end are unfolded (`unfold`), so a picture runs on round a corner. Openings need nothing: there is no piece there.
- **One drawing** (`drawn`): the flat view shows this SVG as it is, `view/printed.ts` paints the same SVG for 3D and pictures, and `tileArt` and the sheets use the same matrices. They cannot differ, and a test holds the tiles side by side against the wall, pixel for pixel.
- **What does not look right**: `printFindings` (a face over a joint or cut, too few dots per inch, pulled out of shape, hidden, off the tile), `shiftFor` (the least move that saves the marked parts, of the picture or of the tile) and `fitTiles` (ends where whole tiles end). A follow-up of tile laid anew keeps its picture (`followPrints`).
- **How it is made** (`core/decorMethods.ts`, sources in `DECORATED.md`; `core/decorPlace.ts`): `placeOf` reads floor, wet, outdoors and a range or fire near by from the job, `choicesFor` sorts the methods, `methodFindings` goes into the findings of a surface: ruled out is a problem, care and not known are open points. The app has no counters or pools as places yet.
- **Cut or printed** (`core/printed.ts`): any inlay, mosaic or drawn border can be printed instead. `printInstead` takes the layer out of the job and keeps it whole in `artworks[].from` (layer, its place in the order, its stones, the outline it lay on); field tile takes its place under the same id, a frame as its four sides, because field tile covers one outline without a hole. `cutAgain` puts the layer back, and the job file is the same to the byte. `printAgain` does both with something else chosen. The job keeps the drawing in plain colors as SVG; the stone is painted from `from` when it is needed (`make/stonePaint.ts`, with `partOf` of `view/slab.ts`, so a piece shows the part of its slab that it shows cut), in a worker on the screen (`view/stoneFile.ts`), tile by tile for the sheets. `make/jpeg.ts` writes the files, because browsers differ and Node has no writer. Veins are painted at 80 dots per inch at most, edges at the full resolution. `core/bothWays.ts` sets both ways side by side.
- **Patterns** (`core/tilePatterns.ts` draws them, `core/patternLay.ts` lays them): ids, colors and number of the drawing stay in `artworks[].pattern`, so a pattern can be changed later. Its border and corners are prints of their own on the ring of whole tiles; `together` makes them one for method, firing, map and removal.
- **To make them** (`make/printFiles.ts`): `madeFor` numbers the pictures, tiles that show the same share a number; `sheetsHtml` is a page with every tile at true size, the picture in it once and as fine as it came. `install/printPage.ts` has the map in the installer's papers.
- **For a print shop** (`make/printShop.ts`, `server/printShop.ts`, `ui/PrintFiles.tsx`): a file per different tile as SVG or PNG, films color by color with registration marks, the color key with areas, a list and a map, in one ZIP. `drawingOf` takes a drawing apart into plain filled shapes and says why when it cannot. The app paints PNG in the browser, MCP with `@napi-rs/canvas`.
- **Drawn by hand** (`core/tileSketch.ts`, `ui/TileSketch.tsx`): strokes with symmetry, carried over the edge where the turns allow it, become the SVG of one tile and its turns. The strokes go along in the `<metadata>` of that SVG, with no field of their own in the job: `sketchOf` reads and checks them, `laySketch` lays the tile, `laidSketch` finds it to be changed. Tiles drawn before 2026-12-26 have none and cannot be opened again.
- **Murals of our own** (`core/muralArt*.ts`): drawn by rule for a width and height in a few flat colors, laid by `core/muralArtLay.ts` as an ordinary picture. On tile in straight rows they end at whole tiles, and heads are moved off the joints. See them all with `node tools/mural-sheet.ts <folder>`.
- **Glaze in flat tones** (`core/tilePaint.ts`): a pooled rim, the body and dry streaks, so that sheets and films can still take the colors apart. What lies along a joint of a turned pattern has to be `even`, so that both halves mirror. Used by Garden walk only: on others critics liked the plain drawing better.
- **Own kiln** (`core/kiln.ts` counts, `core/myKiln.ts` keeps the kiln and plans a job, `install/kilnPage.ts` is the paper). The app never fills in a number: what is not typed is named. Test tiles (`core/testTiles.ts`) are kept in `kiln.json` for all jobs: a result counts only for the same way of making, the same cone and a color within 4 Lab units of the one tested (our own limit). `core/fired.ts` says per color proven, bad or untested; `view/fired.ts` shows the picture in the colors that came out, on screen and in `look`, never in the sheets or the job file. `core/blankHeat.ts` warns when a firing is hotter than the blank’s maker allows, and `core/ownClay.ts` works with the shrinkage of own clay.
- **Making the tiles** (`core/making.ts`, `ui/MakingPart.tsx`): `print.work` has who makes them, tests, spares, hours, rate and costs, all typed. From it come more blanks in `jobTakeoff`, one line of the estimate (`estimateMaking`; `makingStale` says when it is old) and `workshops` in `planDays`, counted back from the day the wall is tiled: by hand on working days, the kiln day and night. The site gets finished tiles, not blanks. `designOnly` leaves hours, rates and prices out of what the client approves. `share/proof.ts` is the client's proof.

## Cut list and job package

- `make/cutlist.ts` numbers the cut tiles of each surface from 1. **A number is a kind of cut, not a place**: tiles whose corners are all
  within 0.4 mm of each other, also after turning the tile, share one. Mirror images do not. On a label the surface comes first: `2-7`.
- A cut is drawn on the outline of its whole tile, face up, long side across, so it shows which edges are the factory's.
- Pieces under 1 mm² are left to the grout, and a tile that would lose less than that is laid whole. That is our own choice.
- `install/setout.ts` gives each field a first tile and two lines through its corner. The lines are described by marks on the edges
  of the surface, measured from its corners, which also works on surfaces out of square. Corner numbers are those in the app's list.
- `packageHtml` makes one page of text and SVG from the job alone, with no scripts. The Install tab shows, prints and saves that same page.
- It says what it does not judge: whether mortar, waterproofing, sealant and trim suit the wall behind them and each other. The order of work is a starting point of ours, not a trade standard.

- `make/paper.ts` prints templates and numbered maps at full size on Letter or A4. Pages share 10 mm, with the same crosses on both sides of
  each join; empty pages are left out, and the paper is turned if that takes fewer. Every page has a 100 mm line, because a printer that
  fits the page to its paper would make every template wrong.

### Papers as PDF

- Every paper is a page of text and SVG first. `papersOf` in `server/papers.ts` makes all that a job has something to say on; `stamped` (`share/stamp.ts`) gives one its paper size and
  the foot with job, paper, version, day and page number; `server/press.ts` prints it with the Edge or Chrome of this PC, without a window. In that page no script runs and nothing can be fetched.
  The app asks for the same through `POST /api/pdf`. Without the server (development, tests) the screens offer a web page instead.
- **Papers for home** (`share/forApproval.ts`): `Issues.ask` keeps each paper with the job as it was in `jobs/<id>/sent/<n>/`; `answered` in `core/issue.ts` approves that job, not today's. No price is asked for while anything lacks one. These folders are not in the copies of the jobs.
- **Thousands of small tiles** (`install/drawn.ts`): draw a tile with `shapePath` and ask `spotOn` where its letter fits, not `path` and `labelPoint`. They work each form of tile out once, and draw a round one as four curves. A tile map is drawn once and
  stands in the package and the books. A wall of 14,000 penny rounds took 90 s to put together before, and takes 3. `tests/package-speed.test.ts` holds that.
- **A busy server** (`tests/busy-server.test.ts`): it never closes a quiet connection itself (`keepAliveTimeout = 0`). With Node's usual 5 s, a server that was held up for longer closed connections with a question waiting in them (“fetch failed”). `Client` asks
  again after a broken connection only what changes nothing or leaves the same behind; a change to a job after it has read whether the first one arrived; anything else only when the connection was refused, after starting the app again.
- **Version** (`versionOf`) is a fingerprint of the design, products and price. Notes from the site, pictures and approvals do not change it.
- **Scale** (`make/scale.ts`): every drawing of a surface, board, membrane, heating cable or stair is at a scale that a scale rule has, says it, and has a line of a known length under it. Drawings of single cuts, sheets and rolls have sizes but no scale.
  `tests/pdf.test.ts` measures those lines in the PDF. **Nothing may run past the side of a page:** the browser then prints every page of the file smaller, and no scale is true any more.
- A drawing whose cut numbers would be too small on Letter gets a sheet of 11 x 17 in (A3 in metric jobs) in the PDF; when printing from the screen it is divided into parts instead.
- **The book** (`share/book.ts`) is what designer, client and installer hold in their hands: picture with name and PO first, then drawings and measurements, then one bill of materials, and no page that does not help on site (owner, 2026-12-28).
  `install/views.ts` draws the room from a corner above, the unfolded walls, the setting sequence and the build-up and corners; `install/plates.ts` a dimensioned sheet for each surface, with the faces of a curb, bench or niche opened out on one; `install/bom.ts` the bill of materials, from `jobTakeoff`.
  Nothing in it may be wider than the paper: the browser then shrinks every page and no scale is true (`tests/book.test.ts` looks). Fixtures, glass, care and every step in words are in the separate papers. `READERS` are its copies. What costs money or is a note is decided there, by
  reader; `packageParts` holds no price at all. A new section with money, notes or hours in it needs a line in `tests/book.test.ts`. Page numbers for a paper that has contents: `Press` prints a page with `data-page-of` twice, reads in the first PDF where each
  heading landed, and fills the numbers in. The first time its large drawings are empty (`hollow`), so a drawing in a paper must say its width and height in its own `<svg>` tag. Styles of the papers hold only inside their own part (`@scope`).
- **Where a job stands with its client** (`core/answers.ts`): worked out from the answers, approvals and the revision now, never stored. The server keeps it by the job file's time (`server/issues.ts`), so the list stays quick with many jobs; the start page filters by it and `list_jobs` says it.
- **From the yes to the book** (`core/issue.ts`, `server/issues.ts`, `ui/ApproveView.tsx`, `ui/ShelfPart.tsx`, MCP `approval`). The page at `#approve=<job>` shows what is approved and writes the approval against the revision it read; when the job
  changed meanwhile, it shows the new state and asks again. After every job that is written, `Issues.after` looks for a yes that is new (an approval, or a change order the client agreed to) and that the whole design answers to, and makes the book from the job of
  that moment into `jobs/<id>/books/<number>/`, with that job beside it. A book is never changed. The next one gets the job of the one before as its `edition` and begins with what is different, without money for those who may not see it.
  Copies of the jobs (`copies.ts`) take the books and the client's papers along; where a book is missing, **Make the book** makes one again.
- **Approved** means `approvalNow`: the client's last yes, every surface piece by piece, and nothing that `compare` in `core/orders.ts` would tell the client (products, fixtures, work). A price that was worked out later with other rates does not undo it; the book then
  names the sum that was agreed on (`otherPrice`). A yes to only some surfaces takes nothing back.
- `bookNeeds` is the list of steps with what is open, and who can answer it. The page, and `approval` through MCP, say the same.
- **Shower base** (`core/base.ts`, `install/baseSheet.ts`): one `Base` for each shower floor with a drain, turned so that the entrance is at the bottom. Tray cuts, hole for the drain, heights over the subfloor, curb as bought against curb as drawn, glass. `trayWay` lays a tray with its drain under the drawn one, turned whichever way leaves least open; `core/assembly.ts` chooses by it among the trays that cover the floor (Schluter's with the drain 10 in from its end when that fits best), and warns when more than 1 in stays open.
  `baseSteps` is Schluter's order with the pages of its handbook of 04/2026; for makers whose instructions were not read it returns null and the sheet says so. `TRAY_HIGH` repeats heights of the catalog, and `tests/base.test.ts` compares them.
- **Curb as it is bought** (`install/curb.ts`): `curbFit` compares, `drawCurb` redraws. The floor of the shower keeps its size and the face of the curb towards the room moves; whatever ends in line with it (walls, floor of the room) follows.
  Shower floor, walls, niches, seats, fittings and glass go up by what the base is higher than the build-up of the floor outside (`floorBuild` in `core/base.ts`: mat and board). Walls end where they did, windows stay, tile keeps its place on its surface.
  A surface may then start at more than 0 in its own coordinates, so take its bounds. Thin-set is not counted on either side. `curbOff` says whether drawing and purchase differ, for the sheets and for `findings`.
- **Framing** (`core/framing.ts`): the studs of the board plan, measured between bare studs and from the subfloor where `boardsFirst` knows them, the opening of a niche (drawn size plus the board on each side), and solid wood behind valve, pipes and glass. Structure is not judged.
- `undecidedEdges` in `core/edges.ts` names edges of field tile that meet nothing in the drawing and have no sealant, trim or lap. The takeoff repeats them as `undecided`, so that the buying list says which trim is missing.
- `node tools/papers.ts <job.json> <folder> [part of a name] [es|both]` in `app/` makes the PDFs of a job and pictures of their pages. Look at them after changing a paper.

## Measured sizes

- `siteChecks` in `install/setout.ts` lists every side, and the diagonals that settle the shape: both for four corners, one of them as a check, and for up to 12
  corners those that cut the outline into triangles. Older files keep their measurements, because the names sizes are filed under did not change.
- `install/refit.ts` finds the outline with the measured lengths that lies nearest the one drawn (Gauss-Newton). Corner 1 and the direction of side 1 to 2
  stay. It never fills in a size that was not measured, and refuses sizes that disagree by more than 1/4 in (our own choice). Up to that they are shared out.
- `correct` then moves what touches the surface in the room, as far as that keeps more tiled corners together, and names those that no longer meet. The size of
  other surfaces never changes. In a closed room a wall often has to wait until the floor is corrected too.
- `install/plumb.ts` leans a wall by what a level showed, about its foot. The sides of the surfaces that stop at it are brought to its new plane, each corner along the other side that ends there, so
  heights stay and the cuts beside the wall taper. Niches in it and things on it go along whole. Side walls already corrected from their own sizes fit without a change. A surface is always flat: a wall
  that leans differently along its length is twisted, and the drawing can follow only one reading. There is no limit for being out of plumb; whether to true a wall up is the user's decision.
- **Drawings in parts** (`partsOf` in `install/sheet.ts`): where more than one in ten cut numbers would come out under 1.7 mm high, up to 12 larger parts follow the sheet, a page each. They show the
  same drawing again (`<use>`), so nothing can differ.
- **Sheets in Spanish** (`install/spanish.ts`, words in `install/phrases.ts`): every sheet is made in English, and `speak` then puts the finished page into Spanish, one piece of text at a time, so a
  drawing, size or count cannot differ between the two. A line of the book is `English → Spanish`; `#` is a number, `@` a measure, `*` other words that are looked up in turn, `~` words kept as they are.
  Names of products, sources and what was typed are taken from the job and kept. What is not found stays English and is reported (`left`), on the paper, on the screen and through MCP. So **a new or
  changed sentence on a sheet needs a line in the book**; `tests/spanish.test.ts` names the missing ones. The phone's page has a small list of its own (`server/phoneSpanish.ts`).
- `install/levelLine.ts` finds walls that share upright corners and puts one line on them where a row of tile starts, near 1.2 m up (our own choice).
  Walls under 400 mm either way, such as niche sides, are left out.

## Approvals and history

- **An approval covers chosen surfaces.** `surfaceMark` in `core/marks.ts` makes a fingerprint of each from its finished pieces, what every piece
  is made of, the grout, and what is behind the tile and along its edges. Names of surfaces and layers, prices and sources are left out.
  Coordinates are taken to 0.01 mm, so noise in the last digits does not count.
- It is made from pieces, not from what was entered. A new version of the app that cuts differently therefore also shows as a change.
- The approval holds the whole design as the text of a job file, which is upgraded when it is read. `describeChanges` compares it with the
  job today and says in words what differs. That version can be saved as a file of its own.
- It is the user's note of what was said, not a signature, and the fingerprint does not prove that a file was not tampered with. The app says so.
- `describeChanges` also writes the history, at each save. A test fails when a new part of the job file is missing from it. The editor keeps the
  history apart from the job being edited, so undo cannot remove entries. It holds words only: old versions cannot be brought back from it.
- `backTo` in `core/approve.ts` puts an approved design back into the job. Site records stay; those of a surface that did not exist then are kept for the whole job.
- **Change orders** (`core/orders.ts`, `share/changeOrder.ts`, `ui/OrdersPart.tsx`, MCP `change_orders`; version 37 of the job file, `orders`). The agreement is the client's latest approval that has a
  price. A change order is compared with it, or with the last one that was agreed since; `agreedOf` adds up what was agreed. One waits at a time, because a second would rest on a change that may be refused.
  - **Both designs are priced here and now** (`costOf`), so only the change makes a difference, not a newer version of the app. `atAgreedPrices` holds the rates and prices that were agreed unless
    the user wants today's, and counts what is on hand as it was then: tile bought for the job meanwhile must not look like money back.
  - What an order says (words, lines, tax, days) is stored, so its paper does not change later; only its drawings are made again, from the two designs that were kept. `isBehind` tells when the job moved on, and then it cannot be marked as agreed.
  - `scopeChanges` is the list for the client: no sources, settings or names of layers. Pieces that moved for a reason it has no words for are still named, by their fingerprints.
  - An agreed order counts as the client's approval of its design (`agreements` in `core/marks.ts`), for the warnings on the drawing and for the record.
- **Invoices** (`core/bills.ts`, `share/bill.ts`, `ui/BillsPart.tsx`, MCP `invoices`; `bills` in the job file). Parts of `agreedOf(job).total`, tax included. The final one takes what is left, of the tax too, so
  the parts add up to the cent; the tax is split evenly over the others, which is our own choice and is said on the screen. A bill stores the agreed total and what was billed before it, so its paper stays as it was. Only a
  person records a payment. Change orders and invoices belong to the job: `keep` in `core/choices.ts` and `designOnly` leave them out of a kept design.
  What is open over all jobs is on the start page (`owed` in the list of `server/store.ts`, worked out when a job file changed; whether it is late is told where it is shown).
- **Was it worth it** (`core/result.ts`, `ui/ResultView.tsx`, MCP `job_result`; `spent` in the job file, version 42). For the contractor alone: `designOnly` and `keep` leave it out, and no paper reads it. Keep it that way. Over all jobs: `core/resultsAll.ts` (pure), `ui/allJobs.ts` reads the jobs folder one at a time, `server/results.ts` for MCP. Averages are total over total, never the mean of means.
  - An hour brought in = (agreed total without tax, or else the estimate) less receipts, over the hours of all people. Without a receipt for materials the buying list stands in, and that is said.
  - Speed = area over the hours there was work, however many were there. The rate it would take counts the hours of everybody, and tile carries grout and sealant by its area; trim, niches and holes are taken off wall tile.
  - Labor lines go to a kind of work by what they count (`TASK_OF`), typed ones only by the app's own words (`TYPED`); the rest is named as not placed. Leftovers are held against `used` of the buying list, a whole tile for every cut.
  - Speeds, rates and what an hour has to bring in (`hour`) are kept in `usual.json`, waste in a kept way of building, each only when the user presses for it. What an hour should bring in is theirs: the app knows no usual one.
- **Closing file** (`core/closing.ts`, `core/careGrout.ts` with what makers say of cleaning, `core/warranty.ts`, `share/closing.ts`, `ui/ClosingView.tsx`, MCP `closing_file`; version 41 of the job file: `site.tests`, `site.spare`, `site.closing`, and `stage` of a photo). Made each time from the site
  record, never kept by itself. `closingPoints` says what is missing. The paper leaves out what was not recorded, except a water test for a wet job and lot numbers, which it says are missing. The client sees a system warranty only when every layer it speaks of
  is on its list; the contractor sees the others too, with what stands in the way, also in the build-up, where a product can still be changed.
- **System warranties** (`WARRANTIES`): the lists of products and the conditions of six lists from five documents of four makers, in our own words, each read whole on 2026-12-25, with version and link. A product counts only by its id in the catalog (`product`), so one that the document
  does not name exactly is "not on its list". The app never says that a warranty applies. When a maker brings out a new document, change the entry, its `version` and `READ_ON`. Care (`careOf`) is summed up from Daltile's pages and the facts of the grout in the catalog.
- **The price** (`core/price.ts`, `ui/EstimateView.tsx`). `workIn` counts what labor is charged by: floor, wet floor, wall and other tile, waterproofing, trim on edges that show, niches, holes. A
  line of labor counts one of these, or a typed number, and has the contractor's own rate; null is named as missing and never guessed. Amounts come from the quantity to one decimal, so the paper adds up by hand.
  Options stand beside the total. Rates and conditions go to `jobs/usual.json` only when the user presses Keep (`learn`); `startOffer` begins the next estimate with them. Version 24 of the job file added this to `offer`.
- **The proposal** (`share/proposal.ts`) says what is laid in each space, what is behind it, the price, options, what is left out and the conditions, on portrait pages to sign.
- **The presentation** (`share/presentation.ts`) is made from the job alone, like the job package, and holds no cut lists. Unchecked materials are
  called stand-ins, and materials without a cost are named next to the price. The percentage added to materials shows only in the app.
- Pictures are kept at up to 1920 pixels. `sceneMark` tells when the design, its materials or the light changed after one was made.
- **Site record:** a measured size is filed under the name of a side, diagonal or opening, with what the drawing said then. It never changes the
  drawing. When the drawing changes later, the record says so.

## The 3D scene

- The scene is in metres with y up, as three.js expects. `toScene` in `view/camera.ts` is the only conversion.
- `view/scene.ts` needs no browser, so tests measure its solids against the drawing's pieces and areas. Browser tests then
  check that joints and tiles appear at the right pixels, in both the live view and a finished picture.
- **Drawn, not recorded:** wall and counter thickness, eased tile edges, outlet plates, the window pane, the room
  around the job, and sealant in the grout's color. They only make the picture readable. Never take a size from them.
- **The room round the job** (`view/shell.ts`, no browser code) is worked out from the job each time and is not part of it: paint beside the tiled walls, a ceiling, a floor, baseboards, one window on the
  side daylight comes from and one door. A side where the job has a wall ends at that wall; an open side gets a painted wall further out. Three walls with nothing in front of them, up to 2.3 m apart, become a
  recess in the wall of a larger room. The ceiling is at the top of tall tile, else at 8 ft. Jobs out of doors get no room but a yard (next point). Only paint, floor and ceiling height are kept in the job (`room`, version 32, may be left out). The sizes of the room are our own choice.
  A wall left out so that one can see in stays as its cut foot, 2 in high, and the ends of curbs and benches are closed (`view/cut.ts`); height and the grey of the core are our own choice.
  Where a floor of the job goes on beside a shower, the painted wall behind runs on past its side wall (`floorPast`). A picture keeps the room shut when only a wall that stands inside it is left out (`closedIn` in `view/scene.ts`).
- **The yard round a job out of doors** (`view/yard.ts`, drawn by `scene.ts`) is worked out the same way when every surface is outdoors: a house at the back of the patio, or at the
  top of the steps, or round an outdoor tiled wall, with a door where the job leaves room for one; lawn, beds, a fence behind a house or a path before one, and trees. A panel that stands alone
  gets only the ground, because nothing says where its house is. The last yard is kept, so a change of tile does not grow it again. `openSky` in `light.ts` makes the sky and the sun, which casts
  shadows in the live view too; the light **Even and neutral** is a cloudy sky without sun. `hiddenOf` takes away the house or a fence that stands before the camera. A new job that
  starts outdoors starts in the sun (`firstLight`). Sizes, planting and house are our own, on no list, and the presentation says they are not the client's.
- **The first view** (`wholeRoom`) stands inside that room, level at 1.3 m, as far back as it takes to see the tiled walls whole; a job whose tile is mostly floor is seen from above. **Walk through** (`walk` in `view/live.ts`)
  stands at 1.6 m; `walkTo` in `view/shell.ts` stops at walls, cabinets and fixed glass and slides along them. Doors, glass ones too, are walked through.
- **Ready light** (`view/moods.ts`, no browser code): `moodLight` makes the whole `lighting` of a job from the room round it, and `moodOf` knows it again; nothing else is kept in the job. Lamps stand in a grid over the shower and the room, or 230 mm from the largest tiled
- A room without a window has no daylight: “day” there means wide ceiling lamps of 4000 K with the camera set to them. By day `view/develop.ts` takes out part of the yellow that light gathers from wall to wall, and exposes by the tile. The walk-in shower sample has such a room (`true-pictures`).
  wall, and strips under wall cabinets. `metered` sets the brightness from lumens, daylight and how light the surfaces are, as a camera would. All amounts are by eye.
- **Round lamps** (`beam` of a lamp, version 38) are spot lights with their full lumens, half as bright at the edge of the beam. Without `beam` a lamp is a flat panel, as before. In a realistic picture its lens fades toward the rim and is capped (`frost` in `view/finish.ts`, `GLARES` in `still.ts`), so that its image in a glaze has a soft edge; the room gets a little less light beside the beam than the lumens say. Grout, sealant and brick are lightened there by what the tone curve takes off dark, dull colors (`undarken`).
- **Daylight through the window** (`throughWindow`, version 38): the panes give off what it takes for `daylight` lux on average in the room, and a picture keeps the room shut, so no light comes from behind the camera (`still.ts`). When the camera stands outside, or a room has no window, daylight
  comes in where walls are left out. The live view puts an area lamp at each pane, evens the rest out and opens the exposure (`BOUNCED`, `SHUT` in `live.ts`, by eye). How much light goes on from wall to wall follows how pale the room is (`handedOn` in `light.ts`), a pale room lit by its lamps alone opens the exposure further (`LAMPLIT`), and a pale one by open daylight without shower glass closes it (`PALE`); ribs a few points wide are drawn with flatter slopes (`calmRibs` in `slant.ts`). By measure beside realistic pictures, test `picture-light`. Light set by hand and older jobs keep the open daylight.
- **White pieces** (`view/whites.ts`) vary to both sides, lighter and darker, and the darker ones turn cream and not gray. `view/grate.ts` draws the grate that is bought, with a slot, with holes or with the floor tile in it; the holes are ours and not the maker's.
- **Tile set by hand** (`tipOf` in `view/scene.ts`): the normal of each face leans a little, at most 0.8 mm from side to side, so that shiny tiles mirror apart. Nothing is moved and no check reads it; `room.flat` turns it off.
- **Places for a picture** (`photo` in `view/camera.ts`): front and side hold the main tiled wall, level so that upright lines stay upright; close shows the niche; floor holds the tiled floor. Null where there is nothing to show.
- `node tools/light-sheet.ts` makes pictures of any job in every light, to judge changes to all this.
- **Work with the hand** (`ui/RoomHand.tsx`): `LiveView.hand` takes a press on the chosen surface and speaks in millimetres on its face; `ghost` stands before the wall what is held, and stays until the next room is built, so nothing jumps back; `onScreen` and `inSight` place the sizes. Where things land, and the handles of borders and designs (`handlesOf`, `pullTo`, `nudged`), are worked out in `ui/moving.ts`, the same for the drawing (`SurfaceView`) and 3D. What is held is taken from the job itself and not from the layout or `seen`: while stone is being cut beside the screen those still show it as it was, and a second change would undo the first. For the same reason anything that lays out a surface on the screen by itself first asks `uncut`. What is chosen shows handles (`RoomHand`): openings, strips, borders that run round and designs are sized there, designs turned; every change goes through the same functions as the panel (`changeBorder`, the editor’s resize), one undo step to a drag. While it is dragged, tile is cut against an outline simplified to 0.2 mm; the layout afterwards is exact. A drag step on the entryway floor takes about 20 ms of the main thread.
- **Corners are shaded in the live view** with ambient occlusion (`#render` in `view/live.ts`), smoothed and kept from going black in joints. Lamps still throw no shadows there; pictures work out real ones.
- Paint, ceiling and floor of the room that are outside a picture are taken away before it is made, so daylight gets in, and under a ceiling the exposure is 1.6 times longer; a job without lamps gets 1.5 times more in both views (`exposure` in `view/light.ts`). All by eye.
- Each layer stands on its own mortar thickness, so tiles of different thickness show a step. An installer would normally bed them flush.
- **3D is built beside the screen** (`view/beside.ts`): the scene in short steps (`sceneSteps` in `view/scene.ts`), its slabs of stone in two to four workers (`view/slabWorker.ts`). Until a slab is painted the stone wears a blurred stand-in; `data-painting` is on the
  canvas so long, `data-drawn` counts finished frames only, and pictures wait for those. The finished scene is the same as from `buildScene`.
- **Veins, clouds and relief** come from `view/slab.ts`: a seamless slab made from random noise and the material's own settings,
  never from a maker's pictures. Each tile is cut from the slab at a place and angle of its own, and both halves of a split tile
  match. Everything is in millimetres, so the finer slab used for pictures shows the same veins as the live view.
- **Inlay in veined stone.** `partOf` in `view/slab.ts` says which part of its slab a piece shows and how the slab is turned, for 3D and for flat pictures alike, so both show the same piece of stone. Flat, `paintStones` (`view/stones.ts`) paints all pieces of a layer
  on one canvas, which the drawing and the library lay over the plain colors (`ui/Stones.tsx`). Two markings were made for it: `streaks` (marble drawn out one way) and `broken` (crushed and healed, with ragged dark veins, sheared streaks, some rust where the stone is warm, and beds of other stone where its veins are 95% strong or more). The slab is our own likeness: the direction of the
  veins goes to the shop, the exact place on a real slab is chosen by whoever has it before them. `node tools/stone-sheet.ts <id> <w> <h> <out.png> [way]` in `app/` makes a picture of any design drawn by rule and names its weak pieces.
- **Other markings and relief** (version 34 of the job file: `marks` and `bumps` of a material, both left out for veins and uneven faces): layers, chips, trowel strokes, wood grain and threads; ribs, waves, a weave, rounds and brushed grain.
  Those that run one way lie along the long side of the tile (`hasDirection`), so a plank turned upright has its grain upright.
- **The drawing, the catalog and the trays show the same faces**, flat (`view/face.ts`, `ui/Face.tsx`): one slab for each material, lit from the upper left, with five cuts from it as SVG fills. They are worked out one at a time while the
  screen is idle, so a card is first plain. In 3D each tile has a cut of its own. Mosaic, the printed sheets and the client's drawing stay in plain color. Nothing is drawn while tiles are under 9 pixels long, or while tile is dragged.
- **What a finish is made of** (`core/finishes.ts`, `view/finish.ts`): eleven surfaces (polished, glossy glaze, handmade glaze, satin, honed, matte, structured, grip, metallic, glass, natural stone). A material has one in `surface`, or `surfaceOf`
  takes the usual one for its short `finish` and its type. Each says how rough it is, how much that changes over a face, and whether it has a clear coat, metal, relief, fine texture or a darker rim. Its gloss at 60 degrees is worked out by `glossUnits` as a
  gloss meter would read it (ASTM D523), and a test holds it inside its range. Only the ranges for polished and honed come from published figures, and those as quoted by a web search, not read on the page; the others are ours by eye, and `basis` says so.
  `finishSaid` reads the surface from the maker's words in a product's name, keeps the words in `finishWords`, and lists what it does not know (`unreadFinishes`: "mix", "mixed"). `edgeSaid` reads rectified or pressed sides from the catalog.
- **Glaze that varies** (`glazeOf` in `core/looks.ts`; `castOf`, `glazeStep` in `view/slab.ts`): shiny hand-made glaze, and other shiny glaze of grade V3 or V4, comes in 16 tones, most near the middle and a few much darker. `variation` is how much darker the darkest is (at most 30%), from the grade and the light and dark (`spread`) of its picture. The name of a tile alone decides its tone, so drawing, 3D and client page agree and neighbors differ. Within a tile it pools (`veins.clouds`), as much lighter as darker, so a wall keeps the color that was read. V1 and V2 factory glaze is drawn as before.
- **Tile made by hand** (`byHand` in `view/finish.ts`: a handmade glaze, or a dull tile whose face only rolls, as `looks.ts` gives it for "handcrafted" or "cotto look") is uneven in 3D and pictures only; sizes, cuts, counts and files never see it. Each tile leans its own way (`handTip`), its face rolls more and its glaze is wetter, so a mirrored window breaks up and jumps from tile to tile.
  Its sides lie up to 0.9 mm inside their line, more at one end than the other (`wandering`, less on small tile), and glaze gathers at the edge of some and hardly at others (`handRim`). A pale glaze is held back as a whole color, never one channel alone, which would tint it. Not for inlay, tile with a pattern of its own, or pieces that are printed on (`calm`). How much of each is our own judgment by eye.
- **Glaze is a layer of its own** (clear coat) over a dull body, with slight waves that only the glaze has. **Glass** is a colored back 3 mm under a clear front; neither renderer bends light in it. For that the grout is cut out from under glass tile, up to 1,500 pieces of a layer.
  The small pictures under Materials come from the test board (`tests/board.ts`); run `node tools/finish-pictures.ts` after a finish changed, and `tools/sample-pictures.ts` for the samples.
  Handmade sides wander inwards by up to 0.7 mm in pictures only: cuts and counts keep the true outline, and a cut side stays straight. Grout has grains by its name or, where that is silent, from a 1/8 in joint up, and rises to the tile on both sides.
- **Tile that is not flat** (`view/shaped.ts`, `isShaped`): ribs, waves, beveled and cushion edges, pyramids and stacked stone are real shapes. `facetsOf` cuts the face of a whole tile into flat facets by rule; `pieceFacets` cuts those to each piece,
  so a cut, notch or hole shows the profile it goes through. `thickness` is the highest point, `relief.height` how far the lowest lies below it (at most 65% of the thickness), `relief.spacing` the distance of ribs, waves or courses or the width of an edge.
  Each material of a layer is one mesh; the grout lies below the lowest edge. The drawing, the catalog and the preview shade the same facets (`shadeOf`). Ribs run along the long side and come out whole over the tile.
- The other relief (uneven, woven, rounds, grain) only changes how light falls. For every kind, cuts, amounts of grout and lippage between layers still take the face as flat.
- **Tile that is not flat, on the job** (`core/raised.ts`, `install/raisedSheet.ts`): only for faces with a true depth of 1 mm or more. `raisedProblems` (part of `openProblems`) names raised tile on floors and wet tops, and mitered ribs, waves or stacked stone;
  `raisedNotes` (under “to check” in `findings`) gives both heights at a profile, and what needs a flat place: shower glass and cover plates. `raisedAt` finds these places from the pieces as laid. `setTight` is a field with a joint of 0: no grout is counted, planned or named for it. Limits without a source are our own judgment; the sources read are in `RAISED_SOURCES`.
- Grout set flush is drawn 0.25 mm below the tile faces, because it also lies under the tiles in the scene.
- A niche whose inside exists as surfaces is drawn from them; otherwise it gets a stand-in. A window pane or firebox with a tiled inside stands at the back of it.
- **Furniture for the pictures** (`view/stage.ts`, `room.furnished` in the job file, version 43). `roomKind` says what kind of room it is; out of doors `yardFurniture` takes over. `furniture` works it out from the room and the drawing each time, so nothing is stored: a vanity with
- **A room from corner to corner** (`room.snug` in the job file, version 58). `shellOf` in `view/shell.ts` puts the side walls of the drawn room at both ends of the leading wall, in place of letting it run on bare. It changes 3D and pictures only.
  mirror, a toilet, a towel, bottles in the niche, a mat or a plant for a bathroom; cabinets, a bowl and a vase for a backsplash. `place` tries every spot along the four sides of the room and refuses those before tile, doors,
  the way into the shower or the line between a camera and the tile. `keptFurniture` makes it things of the job. `standAtWall` finds a place for a real toilet or basin that `chooseFixtures` was asked for; `core/` gets it as a function, since it does not know the room.
  Because of these `shellOf` no longer lets the room grow for things that stand at one of its walls or away from the job.
- **Things in the room** (`things`, `core/things.ts`, `view/things.ts`, "In the room" on the 3D tab) stand with their back to a wall and make a picture readable. `core/woods.ts` tells wood from paint by a thing's name or, for cabinets, its color; `timber` in `view/slab.ts` draws the grain. They are in no list, sheet or
  approval, and no tile is cut round them unless the user asks for the hole of a sink or fitting (see Holes for pipes). Doors, handles and panels are drawn from the size entered, to our own taste. One that stands against a wall seen from
  behind is left out with it. While that part of the panel is open, a thing that is clicked is chosen, and can then be dragged (`dragged`): over its wall if it hangs there, else over the floor, staying at its wall until pulled
  100 mm away. Tubs, taps and the like are drawn at one size and stretched to the one entered. "Add along every dry wall" puts baseboards on the walls that stand on the floor, up to the doors. Clear glass is drawn as a pane that mirrors a tenth of what falls on it, with solid edges; it does not bend or tint what is behind it.
- **Things look real.** `view/forms.ts` makes rounded fixtures and cloth as one smooth skin. `view/contact.ts` lays shade under things and `view/reflect.ts` takes the room once as six pictures for mirrors, metal and glass; `view/slant.ts` turns down the mirror of tiled walls seen along their face, and of all walls in a room without a window; all three are for the live view only, since stills follow the light. `view/outlook.ts` paints what a window shows. In stills, where daylight comes in at the windows, a lamp the camera cannot see gives the light (`PAST_SASH` in `view/still.ts`, set by comparing pictures).
- **Realistic pictures are finished like photographs.** `photograph` in `view/camera.ts` keeps the camera level up to 15° of tilt and moves the lens instead, so that walls stand upright; this fades out by 27°. `view/develop.ts` takes white and gray things in the picture, whose true color the path tracer knows, as a gray card: 70 % of a tint is taken out, at most about 8 % in each color, and a dim picture is exposed up to 1.5 times longer. The glare of a window on shower glass is cut to 22 %, as by a polarizing filter. The live view has none of this.
- The live view adds soft light to all sides, more in a small room, for the light that walls throw back (`bounced` in `view/light.ts`). It has the color of the tile, by area (`roomTint`): light in a real room, and in a realistic picture, takes that on from wall to wall, and without it beige tile looked grey in 3D. Daylight in a room without windows is not tinted: that turned white paint peach. It is our own estimate, set beside pictures of showers with and without lamps. Realistic pictures work that light out and do not use it. `fromFloor` does the same for what the floor throws up at the ceiling. Daylight keeps only about a twelfth of its blue (`COOL`) beside the chosen white, because the eye allows for the rest. Behind a job is an even backdrop, not a sky.
- Finish sets only how shiny a tile looks. Lamp color uses a published formula (cited in `view/light.ts`); the look of the sky is made up.
- Pictures need WebGPU (current Edge or Chrome). The live view also works without it. On the PC this was built on (Radeon
  RX 6700 XT), the backsplash at 4K takes 15 seconds and the shower 23 with "Clean, fast", the starting choice; "Good" takes about 70 for the backsplash.
- **"Clean, fast"** follows 32 light paths per pixel and then smooths the grain with Open Image Denoise (`oidn-webgpu`, MIT; weights in `app/public/oidn`, Apache 2.0, unchanged),
  on this PC. It is told the color and slope of every point, so joints and veins stay. Against "Best" its error on both samples was about 2.1 of 255, and that of "Good" 2.9. It estimates,
  so fine detail seen only in a reflection can be softer than in "Best".
- `three`, `three-mesh-bvh`, `three-gpu-pathtracer` and `oidn-webgpu` have exact versions, as the path tracer's authors advise. Upgrade them together.

## Connecting the older projects

- **`fabrication/`** keeps its own formats. The app makes cutters and clay slabs itself, after the same design. For the rest, an exporter (not built) would write a layer's region as a design SVG and a project file, both
  in millimetres, and its piece file would come back as pieces of that layer. Its output is compared byte for byte in its tests;
  the app does not change it.
- **`inlay/engine`** is plain browser script sharing one scope, and stays that way. The app uses a generated copy (see Inlay above).
- **`inlay/apps`** stay usable until the app covers what they do, then they are removed. Of `design-editor.html`, only "Copy training example" is not in the app.

## Honesty rules in the code

- Every starter material is marked `verified: false` with its source. The app must keep showing that until a person checks it.
- Building-code or standards values are never built in without a cited source, and stay editable.
- Anything that leads to cutting says that it is unproven until a physical piece has been made and measured.
