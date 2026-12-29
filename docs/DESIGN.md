# How the app looks and why

The rules for every screen. Change them here first, then in `app/src/ui/style.css`, which holds every color and size once.

## What was wrong before (2026-12-24)

Seen at 1440 x 900 with the shower sample open:

- Every part was a bordered white box of the same weight, so nothing led the eye. A first look said "form", not "studio".
- The start page was a column of nine text buttons with no picture of any work.
- The same two side panels (544 px) stood beside every step, also beside lists and prints that have nothing to do with one surface.
- Two rows of buttons on top and up to six lines of warnings below took a third of the drawing's height. Every warning shouted equally.
- 13 surfaces looked alike in the list. Only their names told them apart.
- In 3D the job stood in a dark blue void.

## How a contractor works, and what the app does at each step

Read on 2026-12-24 from trade articles and the pages of estimating programs; no contractor has been asked yet. Seeing how a screen helps in one of these steps is the test for it.

| Step | What a setter does | The app now | Gap |
|---|---|---|---|
| Measure | Walls are often out of plumb and square, so widths are taken at top and bottom, heights on both sides [1] | A space from its sizes, `5' 3 1/2"` anywhere; **Measure step by step** asks for one size at a time in that order, ready for a laser that types, and draws the walls as they lean; On site corrects a drawing to measured sides and diagonals | Only showers, tubs, backsplashes and rooms; no contractor has walked a real room with it yet |
| Choose | Tile, grout, trim, and the waterproofing system, which belongs on the quote by name [2] | Catalog with item numbers and sources | Setting, **Choose a system**, fills in every layer; products are swapped from a list of words, without pictures |
| Lay out | Holds a story pole, marked with the real tile, on the center line and looks at the cuts in the corners; moves it when a sliver is left. Balanced is not always centered. Bench and niche are set to the courses [1][3] | **Move tile**: drag, or type the cut you want, with the cut at every edge in sight; tile or joint in the middle, whole tile at either end; **Largest cuts**, here or everywhere, tries every start and keeps rows level round the corners; runs on round the corners; whole tile at a chosen side of a niche, window or door, or the niche moved with its inside to the nearest joint | A niche is not sized to the tile, and a bench or valve is not moved to the joints; a pattern without straight rows shows no sizes |
| Price | Measured area, tile with waste, trim, pan, board, waterproofing, drain and niche, setting materials, demolition, labor: as separate lines, so the client can compare [2] | **Estimate**: materials with waste and markup, labor counted in the drawing at the contractor's own kept rates, other work, options, tax, deposit; the proposal grows beside it | Whole designs stand side by side (**Compare designs**) and go on one proposal; no job has been sold with it yet |
| Order | By the box, with everything that is needed the first morning | Buying list with item numbers, boxes and what is on hand | Primer and self-leveler are not counted |
| Set | Level line first, lower half before the upper, back wall before the side walls; each cut measured at top and bottom [1] | Installer's sheet with layout lines, dimensions, numbered cuts and one level line round the room | Nothing says how many cuts of one size can be made in one trip to the saw |
| Finish | Punch list, photos, as-built | On site | No easy form through MCP |

What follows from it for the screens:

- **The cut at the edge is the number a setter thinks in**, not the coordinate of a starting point. It stands on the drawing at all times, white where it is fine, red under the job's limit, and can be typed.
- **Two tools, not modes in menus.** *Look round* (V) moves the view, *Move tile* (M) moves the tile. Both have a word and a 34 px button, for a finger on a tablet. While tile is dragged it is pulled to balanced starts close by; Alt lets go of them. Arrow keys: 1/8 in, with Shift 1 in.
- **Cuts are rounded to 1/16 in or 1 mm**, which is as fine as a tile is marked. Sizes of surfaces stay exact.
- **Rows that take turns show all their sizes**, the most common first; an edge out of square shows from and to.
- Estimating programs lead with area, waste and cut sheets [4]; none of the pages read shows cuts changing while the tile is dragged on a wall. That is where this app can be better.

[1] [Tiling a walk-in shower, tile layout, JLC](https://www.jlconline.com/how-to/interiors/tiling-a-walk-in-shower-chapter-5-tile-layout_o) ·
[2] [What a tile shower costs, line by line](https://www.rosenberryrooms.com/?p=353276) ·
[3] [Story pole for benches and niches, Fine Homebuilding](https://finehomebuilding.com/?p=165353), [balanced or centered, TileLetter](https://www.tileletter.com/tile-layout-tips-and-tricks/) ·
[4] [MeasureSquare Stone & Tile](https://measuresquare.com/product/stone-tile). Read as search extracts, not in full.

## Rules

1. **The work is the only strong color.** The frame is neutral grey (no warm or cool tint), because a tinted frame changes how stone and tile look beside it. One accent, cobalt, the
   blue of glazed tile: hardly any stone has it, so a selection is never mistaken for material. Red is only for what is wrong, ochre only for what is not known yet.
2. **The canvas gets the room.** One bar, one narrow rail of steps, panels only where a step needs them. `Ctrl+\` puts the panels away.
3. **Show it, then say it.** Things that can be pictured are (surfaces by outline and tile color, spaces and samples by picture). Icons always come with a word, or a title where a button
   is known everywhere (undo).
4. **Quiet until it matters.** What is found about a surface is counted in the bar under the drawing, worst first, and listed when asked. The choice to list is kept.
5. **Nothing is only a color.** Red and ochre come with words and an icon; bare surfaces are dashed.
6. **The frame is a dark slab, the work is lit.** Bar and steps are the same near-black in light and dark; the step that is open is one cobalt tile in it. The frame stays neutral (rule 1), and the eye goes to the drawing.
7. **Nothing lies over the work in a narrow window.** Panels move beside or below the drawing; they do not float over it and need not be opened first. On a phone nothing lies over the 3D picture either: tile and menus above it, views below, no side panels.

## The parts

| Part | Rule |
|---|---|
| Start page | A wall of dark tile, drawn by rule in `Start.tsx` with a few in cobalt, carries the question *What are you tiling?*; the nine kinds of job are laid across its lower edge with narrow joints, like tile. Below it: a scan or a plan, your jobs, samples |
| Who else is here | A small tinted pill with the name beside the history button, only while somebody has the same job open |
| Sign-in | One white card on an empty page, name and password. Over open work it hides everything, says that the work is still there, and goes on where it was |
| Letting Claude in, the first owner, files of a job (web address only) | The same white card on an empty page as sign-in. It says in whose name, what Claude can and cannot do, and one line for somebody who did not ask for it |
| Gallery | The pictures and nothing else: rows of one height, each picture in its own shape, the name on it. Large, one design has the whole window on a dark stage in both themes, its tile below |
| Narrow window, up to 1180 px | Lying: one column of 272 px on the right, surfaces above, openings and tile of the chosen one below. Upright, up to 900 px: the drawing over the whole width, both panels side by side below it. On steps with the surfaces only, they stand in columns below. While tile is chosen from pictures the *Move tile* bar and the right panel step aside. Estimate and Client put the paper below what is typed |
| Fingers | Where the screen is touched (`pointer: coarse`), fields are at least 40 px, surfaces 42 and tools 44 |
| Bar, 48 px | Back to the start, name of the job, units, undo and redo, then what was saved, panels, light or dark, Save. Save is the only filled button of the frame |
| Rail, 76 px | The ten steps in the order of a job, in four groups: design, prepare, build, show. Keys 1 to 9, then 0 |
| Left panel, 244 px | The surfaces and the details of the chosen one. On Drawing, 3D, Setting and On site |
| List of surfaces | One line for each: shape in the color of its tile, name, size to the nearest half inch, and a red mark with the number of problems. The tile is named only where it changes from the line above, as in a finish schedule. Problems of the other surfaces are counted while nothing else is going on; a closed group keeps their sum in sight. What is only to be checked is not marked, because in a new job that is every line |
| Adding a surface | One button, *Add*, beside the heading. It opens a list in words: a whole space (shower, another space, measure step by step, rooms from a plan) or one wall or floor (rectangle, outline). In an empty job it stands open |
| Right panel, 288 px | Openings, layers and their fields. On Drawing and 3D only |
| Over the drawing | The two tools at the top left, zoom at the lower right. On a wall five more stand beside them: niche, valve, outlet, window, door. One click chooses what, the next says where; until then it follows the pointer at its usual size, with the distances to the edges of the wall in blue, red with the reason where it cannot go. What was put in is chosen at once: corners to pull, distances, and only its own fields on the right. On a narrow stage the words go under the icons. With *Move tile* a bar above the drawing: cuts to type, four balanced starts each way as pictures, *Whole tile beside* a niche or window, where a niche can also be moved to a joint, and *Largest cuts*. Where the sizes at an edge do not fit, only the smallest is shown ("from 4 11/16 in"). Several sizes at an upright edge stand under each other, so they cover less |
| Stage | Middle grey behind drawings. Lists and tables are on paper, at most 1080 px wide, in the middle |
| Under the stage | Areas and counts on the left, what was found on the right |
| Materials | What the drawing uses comes first; stand-ins that every job starts with stand below, under *At hand, not used yet*. That products are not checked is said once above the list, with *Check them off*; each has only a small question mark. Beside the fields stands a large picture of the material as it is laid in this job, with its joint and grout |
| Cut labels | They keep clear of each other: moved along their edge, or two sizes put in one label |
| Cards of jobs | The whole space with its tile, from a little above and one side, near walls left out. Drawn beside the screen, kept in the job's folder |
| Phone, Estimate and Client | What is typed and the paper take turns behind a two-part switch. Estimate opens on the numbers with the total in sight, Client on what they see |
| Install | The sheets stand beside the paper by number and outline, with what is to be settled in ochre; on a phone a select |
| Cutting | A bar at the top says what is on the page and goes there |
| Total | What it is made of as one bar, from two parts on. Work without a rate has an ochre field, and one link goes to the next |
| Buying list | A swatch for each material. Where it goes is said once: the tile, then the space with its surfaces in brackets |
| Shelves of products | Materials, "Find real products": shelves on the left in the order of a shop, search and cards in the middle, the chosen product on the right at 372 px with sizes as buttons, finishes as swatches, one filled button to use it, then what its source says and the link to it. Profiles are drawn as a cut through the tile edge, because that is how the trade tells them apart |
| Measuring step by step | One question at a time, for a tablet in one hand: what is measured on a picture with the tape in blue, the size in a 68 px field that is always ready to type in, a keypad with eighths, 44 px and larger. Enter or Tab goes on. A size far from the one it should match is asked about once, not refused. What the sizes say about the walls stands under the question as soon as it is known. All sizes so far on the left, each a button to correct it. Sizes are kept in the browser until they are used |
| Build-up | Setting, "Choose a system". On the left whose system and what is there now, with one filled button that puts it all into the job. On the right each kind of surface cut back layer by layer with numbers, then one line for each product: what it does, name and item number, why, what to check, how much, swap, and a tick to leave it out |
| My usual | Setting, below the build-up. One card for each way, with a corner of the wall cut back in the color of its system; open, it lists what goes in, with a tick for each part. After it is used, what went in stands there with what to check. On the drawing of a job that has tile and nothing behind it, one line offers the way that goes with it: one button to use it, one to look first |
| Work plan | Install, beside *Sheets*. On the left the first day and one field for each task with its area; on the right one line for each day: work in bold, what dries in grey, what must be on site behind a line that opens. A missing time is ochre at the top, and the total then says "at least" |
| What it learned | One line on the start page, under the copies. Behind it: a switch, every answer of a customer that is used, by job, with **Leave out** beside each job. It says that it is a memory and not training, and how few cases there are |
| Copies | One line on the start page, under the jobs: grey with a tick when all is well, ochre when there is no copy or the place cannot be reached. Everything else is behind its button |
| Fixtures | Materials, "Choose fixtures and glass", also from *In the room* on 3D. Metals as round swatches on the left; on the right one line for each place with a drawing, product, where it goes, hole and depth. *Swap* opens a tray of pictures below the line, never a list of words |
| Estimate | What has no price is counted in one line that opens to the list. What is entered on the left, the paper the client gets on the right, changing with it. The total and Print stay at the bottom. An estimate starts with one button that adds all the work in the drawing, so nothing is forgotten; a rate that is missing is said, on the paper too |
| Designs to choose from | Opened from the bar at the top, not a step of the rail, because it is about the whole job. Letters A, B, C in the bar say which design is open and switch with one click, wherever you are. The page has one column for each: picture from the same place, name, total and the difference to A, then the same rows in all columns, bold where they differ and grey where they do not. A letter is what the client can say on the phone, so it is on the proposal too |
| Pictures to choose from | Opened from the picture of a layer in the right panel, or in 3D from the bar at the top left. A tray under the drawing or the room, never over it, because the point is to see the change where it will be. Three tabs: tile (search, six color families, size, and only what its source does not rule out for this place; until something is searched for, the first pictures differ in color, look and shape as on a showroom wall), pattern (each drawn with the tile that is there; those that need other sizes apart, below), grout (each drawn between that tile, in three groups: blends in, shows softly, draws the pattern). Resting on a picture for 0.09 s tries it on, with cuts, counts and warnings; a click lays it as one step to undo. It goes wherever the same tile or grout is, unless *Only here* is pressed |
| Colors to begin with | Under the drawing of a job that has walls and no tile: eight real series of one to five tones, each as one bar of its colors with its size. One press lays it on the walls of the shower where the cuts are widest, opens the room and shows it composed. Nobody has to find tones that go together (`TILE_FAMILIES` in `core/readyCompositions.ts`). A picture that is kept or was chosen by hand stays, with its sliders, when another color is tried; under the 3D view "Change the picture" opens it again |
| The rest of the room | Right after **Keep**, under the 3D view: the three ways of `carry_idea` (One depth, Quiet ground, Light ground), each as a small picture of the foot of the wall with the floor folded down below it, one sentence and the tile of the floor. One press lays floor, curb, niche and bench in one step for Undo; another press takes another way instead. What does not suit is said in the words of the tool. In rooms up to 60 sq ft two of the ways offer small or shaped floor tile, from the wall's own series where there is one. The metal is named with a dot of its color; trim and drain grate change to it when the same product is sold in it. Other tiled walls stay as they are. Meanwhile the numbers and small settings of the view wait. Later it opens from the composed part of the panel (`ui/CarryPart.tsx`, rules in `core/roomIdea.ts`) |
| One picture over whole walls | A tray under the room in three parts, in the order of the work: what tile, which picture, how it lies. The settings of the layer and the menus over the room wait, so **Keep** is the only filled button. Beside it stands the narrowest cut; where it is under a third of a tile and another start is better, one press moves the tile and the picture is worked out on it again. What was chosen by hand stays when other tile is tried |
| The same on a phone | The room keeps about half of the screen. Below it one thing at a time, always as high, so the room never jumps; then four words (Tile, Picture, Adjust, Walls), then Cancel and Keep under the thumb |
| Side by side | A round + on every picture of the tray marks it, up to four; *Compare 3* in the bar puts them next to each other over the whole window, for a contractor with a client beside them. One marked picture stands beside what is laid now. *Up close*: laid in their pattern and grout, all to one scale, so a 12 x 24 looks larger than a 3 x 6. *In the room*: the same place for all. Under each its size, finish, price and what to check, and one button that lays it. What is marked is kept while the app is open. On a phone two stand beside each other |
| Lists of materials | A picture of what is chosen stands beside every such list; pressed, it shows all as pictures, grout between the real tile, trim as a cut through the edge. Under them real products that fit: same face, or right height. The list stays, because typing a name is quicker for who knows it. |
| Tray on a phone | The drawing keeps the upper part of the screen and the pictures the lower; what narrows the choice is one row to push along; panels and the bar of counts wait |
| Form of a material | Short fields two and two, their word above them; what is used and sold in parts of their own |
| Stones of a drawing | Chosen by their picture with its veins: the stones of the drawing as small squares, all stones as a sheet from light to dark. Never a list of words |
| Over the 3D view | The views stand under the picture and never over it: at the bottom of a shower is its floor, which people look at first. First where to look from, then kept views and what is shown. In a narrow window light, paint, things and pictures are a row of menus at the top, one open at a time. No borders, one shadow. A click on a surface chooses it and draws a thin blue line round it; a drag only turns the view. The bar at the top left says what the chosen surface wears |
| Work with the hand in 3D | Icons at the left edge of the picture (in a row under the bar in a narrow window): *Move tile*, then what a click puts into the wall. With *Move tile* a drag on the chosen surface moves its tile, a design or an opening; beside it, a drag still turns the view. The same bar as on the drawing stands above, sizes are written on the wall where the cuts fall, and distances to the edges in blue while an opening is held. Sizes vanish while the view turns and come back when it rests, and none is written on what stands before the wall. While it is held the tile is plain, without veins; the menus for light and paint step aside. A press on an opening, strip, border or design shows its handles, each with a touch area of 44 px: size at corners and edges, turning for designs. Where it does not fit, outline and label turn red with the reason, and letting go changes nothing. Arrow keys move a handle, Esc gives up the drag. A ready-made niche has no handles: its label says that only this size is made |
| A new space while its sizes are typed | In the room or yard it belongs to, with counter and cabinets, tub, firebox surround or house, because a grey slab in an empty field says nothing to a client. What will be tiled is glaze blue, as in the drawings of spaces, in 3D too until the first tile is laid |
| What is decided | Setting, Install and On site open with one row of tiles: a green tick is decided, ochre with a sign is missing, an empty ring is not needed or not done yet. Pressing one goes to where it is settled. Board, trays and curbs that are tight count as waterproofing |
| Under the tile | Setting shows the chosen surface cut back layer by layer, as the job says it now. What nobody has chosen is hatched and named. The tile is drawn in bond or with straight joints; other patterns are not drawn there |
| Tile round a niche | Below the drawing one line says when tile round a niche is cut and which size or place ends at its joints, with one button to take it. Refused, it does not come back for that niche |
| Round the job in 3D | A believable, quiet room: warm white paint, plain floor, one window. It must never compete with the tile, and nothing in it looks like part of the offer, so there is no furniture. The first view stands in it, level, so upright lines stay upright. *Walk through*: arrows or W A S D, drag to look, four 48 px buttons for a tablet; on a small screen the other panels step aside. Paint, floor and ceiling are chosen by swatch |
| The first look in 3D | Fills the picture with the tiled work, from a place someone could stand or a step behind a wall that is left out, and never shows the void round a room. What tile is built against (counter and cabinets, tub) is there even in an unfurnished room |
| Cut sizes | Never lie on a border or inlay, unless the cut is too narrow: they stand past it with a line back |
| What the customer wants | Only in a job that began with `start_session`: under the list of surfaces, picked tile by its real name with the words it was said with below, likes, and their own words to edit. Open until something is laid, then one line. Amber only where a pick is not settled; the two or three it could be are buttons |
| All settings | What most jobs do not need is folded under this: of tile the joint, gaps, start, turn, mixes and single tiles; of a border the corners, offset, shop limits and drawings of corners; of inlay and mosaic the typed place, turn, shades and shop limits; of a surface its corners, position and bare color. Folded, a line says what is set ("1/8 in joint, turned 45°"). Each kind is remembered by itself. Stones are a row of their colors until opened. A layer that cannot be laid says why at its own heading, and its fold stands open. Your limits under Setting are folded the same way |

- **Type.** Segoe UI Variable, which Windows has, so nothing is loaded. 13 px for work, 12 for notes and labels, 11 on the rail, 14 to 15 semibold for headings, 26 for the title of a page. Numbers in tables line up.
- **Space.** Steps of 2, mostly 6, 10, 14 and 20. Fields are 30 px high.
- **Corners.** 6 px on controls, 8 on cards.
- **Buttons.** Filled: the one thing to do next. Bordered: everything else. Bare: icons and lists. Red words: takes something away.
- **Icons.** Own drawings in `ui/icons.tsx`: 20 x 20, one line of 1.4, no fill.
- **Drawings of spaces.** `ui/SpaceArt.tsx`: made by rule from flat faces at one angle, glaze blue where the tile goes. No bought or traced pictures.
- **Pictures of samples.** Realistic ones from the app itself. After a change to a sample or to how pictures are made: `node tools/sample-pictures.ts` in `app/`.
- **Dark.** The same names with other values. Paper (prints, cutting maps, the presentation) stays white in both, because it is a picture of paper.
- **Words.** Plain, in the user's terms. A button says what happens.

## Why the panels fold (2026-12-25)

At 1366 x 768 the 13 surfaces of the shower with six add buttons below them filled the left panel, and a border showed 15 to 20 fields. Adding a surface is done a few times in a job and choosing one all day, so the
buttons went behind one word and the room went to the list. A field stays in sight when most jobs set it, or when it is how a setter would name the thing: width of the band, in from the edge, chip size, overall width,
tile, grout. The rest is one click away and says what is in it, so nothing set there is a surprise. This is a judgment; no contractor has used it yet.

## Looking at it

`node tools/screens.ts <folder> 1440x900 light "walk-in shower"` in `app/` takes a picture of every step. Do it before and after a change, also at `1024x700`, `820x1180` and in `dark`. `tests/narrow-ui.test.ts` checks that both small windows keep the drawing clear and that nothing runs out sideways.

## Known gaps

- The editor for inlay drawings and *Measure step by step* keep their own layout in a narrow window; the first is cramped upright.
- At 390 px (a phone) every step is laid out: tools have a row of their own over the drawing, and in the editor the drawing stands on top with its tools below. A table with things to fill in becomes one block per row (`.by-row`). Under Setting and On site one line above the page says which surface it is, and the list is not there.
- With three layers on a floor the right panel is still about two screens long at 768 px: every layer is open at once.
- The stones of inlays and mosaics, and trim, are still chosen from lists of words. Tile cards show the color only: no veins or glaze, and no penny rounds or pebbles, which cannot be laid yet.
- The room around a job in 3D has no furniture or vanity, no vaulted ceiling and one kind of window. A shower whose bathroom floor is as wide as itself stands at the end of a narrow room.
