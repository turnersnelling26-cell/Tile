# What the app can do today

Kept honest: **yes** means built and tested, with the test named; **partly** says what is missing; **no** means not built. Tests are in `app/tests/` unless a folder is given.
**No person has used any of this on a real job yet**, no tool has cut from its files, and no contractor has checked a plan. State of 2026-12-24.

## By material

| Material | Design (drawn) | Cut sheet | Buying list | Estimate | Installer's sheet | MCP |
|---|---|---|---|---|---|---|
| Field tile, straight rows | yes (`layout`, `courses`, `largest`) | yes (`cutting`, `saw`) | yes, in boxes, with waste (`takeoff`) | yes (`price`) | yes (`install`) | yes (`lay_tile`, `move_tile`, `change_look`) |
| Herringbone, hexagon and other shapes | yes (`shapes`, `lantern`) | partly: listed, no best start and no live cut sizes | yes | yes | yes | yes |
| Trim and edge profiles | yes (`setting`, `sides`) | partly: lengths, no list of trim cuts | yes, whole lengths (`setting`) | yes | yes | yes |
| Grout and matching sealant | color shown | not needed | yes, bags and tubes, any line of the catalog in the build-up too (`grouts`, `setting`, `ways`); two-part grout counts one part only | yes | yes | yes |
| HardieBacker, cement board, foam board | yes, sheet by sheet with studs, seams and screws (`boards`): HardieBacker, Durock, WonderBoard Lite, GoBoard, KERDI-BOARD, HYDRO BAN Board. Joists and the joints of the subfloor are not drawn | yes: numbered pieces with cut-outs, and how they come out of the sheets (`boards`, `boards-ui`); not yet tried by a person | yes: whole sheets, screws by the drawing, tape, mortar (`boards`, `assembly`). No item numbers yet for HardieBacker, GoBoard and its sealant | yes: material, and a line of its own for hanging it at your rate (`boards`) | yes: a drawing of every surface, a list of cuts and a page of its own (`boards`); not tried on paper | yes (`cut_boards`, `build_up`, `look`) |
| Waterproofing, sheet (KERDI) | yes: strips with laps, bands over corners, edges, seams and rows of screws, ready corners, pipes, drain (`wet`) | yes: numbered strips and how they come off the roll (`wet`, `wet-ui`); not tried by a person | yes: rolls by the strips, band, corners, seals (`wet`, `assembly`) | yes: material, a labor line by area and one for the water test (`wet`) | yes: a page of its own with the order of work and a water test to sign (`wet`); not tried on paper. Other sheet membranes are drawn with our own starting values | yes (`waterproofing`, `build_up`, `look`) |
| Waterproofing, liquid (RedGard, HYDRO BAN, AquaDefense) | yes: areas, and corners that are coated first (`wet`) | not needed | yes: by area and all coats of the data sheet (`assembly`) | yes, as for sheet | yes: amount for each surface and coat, wet film, waiting time, water test (`wet`). Wet film is worked out from the coverage; others (9235, HYDRO BARRIER, SpeedCoat) say that their instructions were not read | yes, as for sheet |
| Uncoupling mat | counted only; the mat for a heating cable is chosen when a floor is warmed | no | yes (`assembly`) | partly | partly | partly |
| Mortar | not drawn | not needed | yes, by trowel, the app's or the setter's own (`setting`, `assembly`, `ways`); layers that share a mortar are rounded up one by one | yes | yes | yes |
| Pan, curb, drain | yes (`shower`) | ready trays: trimming not drawn | yes for Schluter and LATICRETE; Custom and MAPEI lack a drain | yes | yes | yes |
| Spacers, leveling clips, wedges | not drawn | no | yes, for QEP LASH and Raimondi R.L.S. by the makers’ tables, and QEP cross spacers by our own rule (`spacing`); not for mosaic on sheets or curved tile; not tried on a job | yes | yes, in the list | yes (`spacers_and_clips`) |
| Primer, self-leveler | no | no | partly: chosen and counted by hand | by hand | no | partly |
| Floor warming | yes: one cable drawn round everything that stands on a dry floor, with thermostat, sensor and cold lead (`heat`, `heat-ui`), for Schluter DITRA-HEAT and LATICRETE STRATA_HEAT. Not for shower floors; only the 3-stud spacing; two cables at most; a cable that crosses a movement joint is reported, not led round it | not needed: a cable is never cut | yes: the longest real cable that fits, thermostat, power module, mat, with item numbers (`heat`); mortar by the build-up. A relay for more than 15 A with LATICRETE is only named | yes: material, a labor line for the warmed area and one for the electrician (`heat`) | yes: a page of its own with the order of work and a table for the test readings (`heat`); looked at as a printed page, **not tried by an installer or an electrician** | yes (`floor_warming`, `look`) |
| Fixtures and glass | yes (`fixtures`) | holes in the tile | yes, with item numbers | yes | yes | yes (`choose_fixtures`) |
| Inlay, mosaic, borders (set aside) | yes | yes: DXF, SVG, maps; never cut | yes | yes | yes | partly, through `edit_job` |

## By step

| Step | State | Proof |
|---|---|---|
| Type sizes, or measure step by step | yes; no real laser tried | `spaces`, `walk` |
| **Scan a room from a video** | partly: works in the app and through MCP (`scan_space`) for showers, tubs and rooms, on made-up videos only; **no real video tried**. Bare walls and dark videos are refused; windows, valves and drains are marked by hand (`docs/SCAN.md`) | `scan/tests/test_video.py`, `scanned`, `scan-ui` |
| Send the video from the phone | partly: a code on the screen, a page with a filming guide, one film, and it closes by itself. Tried with a browser acting as a phone on this PC; **no real phone, Wi-Fi or firewall tried** | `phone` |
| Before and after, from where the room was filmed | yes, for jobs made from a video scan: slider in 3D, side by side in the presentation and through MCP. Made-up video only | `scan-ui`, `scanned`, `share` |
| Sizes from a scan held as "about" until taped | yes: width, depth and height of a scanned space, asked for on the cut list, buying list, sheets, fixtures and glass, and On site page, on the papers and through MCP (`renovation`, `tape`); a taped size stretches the drawing. With several designs in a job, only the open one is stretched | `tearout`, `tearout-ui`, `scan-ui`, `mcp` |
| Taking out the old tile (renovation) | yes: walls and floors with what is behind them, fixtures, weight, bags or dumpster, what the space gains, labor lines in the estimate, first days of the work plan, a paper, MCP `renovation`. Weights come from a published table; fixtures and shower panels are not in them. The new drawing does not grow to the new board by itself. **No contractor has checked it, nothing was printed** | `tearout`, `tearout-ui`, `price`, `mcp` |
| Scan file of a phone app (OBJ, PLY) | partly: read by the same screen, made-up files only; has no pictures to correct it on; USDZ and DXF not read | `scan/tests/test_mesh.py`, `scan-ui` |
| Real products | yes; prices only from your own lists, some numbers missing (`docs/CATALOG.md`) | `catalog`, `daltile`, `grouts` |
| Your own price lists (PDF, Excel, CSV) | partly: read, corrected, kept, and filled into jobs, in the app and through MCP. Tried on made-up lists and one real distributor's list; **no list of the owner's tried**. Not read: scans, `.xls`, lists laid out as a grid of sizes and colors; no brand from a web address yet | `brand`, `brand-ui`, `mcp` |
| Products kept up to date | partly: Daltile renews itself; for others the app only says that a page changed | `keeper` |
| 3D and realistic pictures | yes: the job stands in a painted room with ceiling, floor, window and door that can be walked through; paint, floor and ceiling height are chosen. Limits: no furniture, no vaulted ceiling, no lamp shadows in the live view | `view`, `shell`, `live`, `look`, `still` |
| How each tile looks | partly: every tile of the catalog has a look of our own, made from its words, in the drawing, catalog, 3D and pictures, and it can be put right for good. About 80% have a color from their name, the rest a stand-in that says so. **Not compared with real samples**; a maker's own printed patterns are left out | `looks`, `looks-ui`, `mcp` |
| Tile that is not flat | partly: ribs, waves, beveled and cushion edges, pyramids and stacked stone have true depth in 3D and pictures, cuts show their profile, and the drawing is shaded. Depths are usual sizes, not read from makers' sheets. Hollow and domed faces, raised patterns and hand-pressed edges are missing, and trim, grout and labor still take the tile as flat | `shaped`, `looks-ui`, `mcp` |
| Checks | yes | `takeoff`, `level`, `courses`, `wear` |
| Several designs side by side | yes; sheets cover the open one only | `choices` |
| Proposal, approvals, history | yes; no change orders | `price`, `share` |
| Work plan by day | yes: work, waiting times from the makers' sheets with their source, what to bring, water test, first day with water; a page for the client. Limits: one crew, one task after the other, weekends but no holidays; a grout or mortar whose sheet names no time is said, not guessed. Speeds are the contractor's own; no contractor has compared a plan with a real job | `days`, `days-ui`, `mcp` |
| Spanish sheets, floor plan from a PDF | no | |
| My usual way of building, kept and used again | yes: system, boards, own products, trowels, grout line, trim, spacers, waste, rates. Limits: outside corners and tile that stops part way up a wall get the trim, other edges are chosen by hand; no contractor has tried it | `ways`, `ways-ui`, `mcp` |
| Copies of the jobs folder | yes, to a folder the user chooses, by themselves at most once an hour after a change, and back. Waits when a virus scanner has a file open for a moment. Not tried: a real second disk, OneDrive, or a move to another PC | `copies`, `copies-ui`, `mcp` |
