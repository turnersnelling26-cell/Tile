# The catalog of real products

`app/src/catalog/*.json` holds real tile-installation products: maker, name, item number, sizes, limits, coverage, cure times, what each
goes with, and where every one of those was read. The app shows it under Materials, "Find real products". An LLM uses `find_products` and
`use_product`. The form is in `app/src/core/catalog.ts`; `app/src/core/products.ts` searches it and puts products into jobs.

## Rules

- **Only what was read.** A number, size, coverage, rating or limit that was not found is `null` or `"unknown"`, never filled in from memory.
  `faults` in `catalog.ts` refuses a file that states one without a proof, an item number that is not in the text copied from the source,
  or the same number twice. `app/tests/catalog.test.ts` runs it on every file.
- **Every proof** names its source, the page, a few words copied from it, and which facts it stands for. Each source has its address and
  the day it was read. `by` says whether a maker or a seller published it.
- **No prices.** They go out of date and differ by shop. The contractor enters their own.
- **No photos.** Pictures of products belong to their makers. The app draws its own from the kind, size and color; for tile from the words of its page and one average color (see “How tile is drawn”). The one exception to never reading a picture, allowed by the owner on 2026-12-26: `tools/read-colors.ts` counts the average color of each tile and drops the picture. Pattern, veins and texture are never taken from one.
- **Some sites refuse automated reading**, for example schluter.com. That is respected: the data then comes from documents that sellers publish.
  Schluter's come mostly from its US price list of April 2023, so numbers may have changed since. Check them when ordering.
- **It never vouches for itself.** A product from the catalog stays "not yet compared with the real product" until a person ticks that.

## From the catalog into a job

- What the drawings count becomes a **material**: tile, trim, mortar, grout, sealant, membrane, seam band. With "In place of" it takes the
  place of a stand-in everywhere, under the same id. The job keeps a full copy, so a later change of the catalog never alters it.
- What is bought by the piece becomes a **part** (`parts` in the job): drain, grate, corners, seals, tray, kit, board, spacers, trowel, with a
  count and where it goes. For products sold by coverage the count can be worked out from surfaces (`enoughFor`).
- Mortar and the like need a line of their **coverage** table, such as the trowel. The low end of a range is used. Until one is chosen, bags are
  not counted.
- **Grout** needs no choice: how many litres of joint one pack fills is worked out from its coverage table (middle of all lines), and the drawings say how much the
  joints take. A smaller bag of the same powder goes by its weight. Where a sheet has no table, the litres are left for the user to enter.
- A line of coverage that names a pack ("3.5 gal pail") or an item number only counts for that item.
- A profile whose height does not go with the tile it ends is reported (`trimProblems` in `core/checks.ts`): lower than the tile, or over 1/8 in higher.
- Changing the size, make or shape of a material takes its item number away, because it is then another product.
- Kits have a kind of their own (`kit`), so that nothing takes them for a plain tray or a sheet of membrane.

## Grout, line by line

One file for each maker, `grout-<maker>.json`: every line with its colors, packs, item numbers, joint, coverage, and the caulk or silicone in the same colors.
`core/grouts.ts` searches them ("warm gray, epoxy") for the picker and for `find_products` and `change_look`, and gives a grout the sealant of its own color.
Read on 2026-12-24. An item without a number is in the catalog all the same, with `sku: null`. Not found, or doubtful:

- **MAPEI** (452 of 459 items numbered, from sellers' pages because mapei.com refuses automated reading). No number: Flexcolor CQ Rain in the small pail, Kerapoxy Ivory, Keracaulk S and U in Eggshell and Sandstorm.
  Kerapoxy has the colors one seller lists. No sealant is named for Flexcolor 3D. Many numbers of Flexcolor CQ, Keracolor, Kerapoxy and Keracaulk, and Mapesil T Plus Silver, look like an older style: compare them when ordering.
  Kerapoxy Design and Grout & Go were not looked for.
- **LATICRETE** (277 of 431). No number: SPECTRALOCK PRO mini and commercial units and 22 colors of its full unit, PERMACOLOR 1600 in one color, 7 colors of SPECTRALOCK 1, one of the ready-to-use grout, the sanded acrylic caulk, and Translucent of the two SPECTRALOCK lines.
  A full unit of SPECTRALOCK PRO is two numbers, the liquids and the color powder. No coverage found: PERMACOLOR Select, Select NS, 1500, 1600 and 2000 IG. The widest joint of Select NS is 1/4 in on the color card and 1/2 in on the data sheet.
- **Custom** (453 of 493). No number: the Saltillo grout (40 colors). Not found: in which 20 colors the unsanded caulk is sold. Fusion Pro Classic is not on Custom's own product list, so it may be on its way out.
- **ARDEX** (192 of 274). No number: FH in any color, 14 colors of FL and 32 of FG-C in the 25 lb bag. FL Vintage Linen, 25 lb, is 16124 on one page of the seller and 16214 on another.
- **Bostik** (142 of 299). No number: TruColor and Dimension (the numbers around are those of older pails), and Hydroment sanded and unsanded. Vivid has none for Cashmere. Sealant in the colors of Dimension: none.
  Lines of its coverage charts that cannot be right are left out. NeverSeal is left out, because no list of its colors was found.

## Self-leveler and primer

What `core/prep.ts` uses beside the catalog (depths, lath, OSB, which primer) is in its `LEVELERS`, read in the makers' sheets on 2026-12-24 with the link of each. A new leveler needs an entry there and a coverage table by thickness
("1/4 in thick": 23 sqft); one bag then counts for the lowest volume of that table. LevelQuik primer is listed as thinned with 3 parts of water, and does a quarter of that on wood, where it is not thinned. Primer Plus has no coverage in its own sheet, so PRIME-N-BOND is offered for LATICRETE.
Not read yet: the levelers of MAPEI, ARDEX and Schluter. Metal lath is on the list without maker and item number.

## Floor warming

Schluter DITRA-HEAT is in `schluter-systems.json`, LATICRETE STRATA_HEAT in `heat-laticrete.json` (28 wires, mat, 3 thermostats, from the maker's own manual and sheets, read on 2026-12-24).

Schluter SHELF-E, SHELF-N and SHELF-W are in `schluter-systems.json` with 175 item numbers from the price list of April 2023, pages 158 to 167. SHELF-W is in the catalog only: it cannot be put on the drawing yet. LATICRETE prints no item numbers for its preformed seats in what could be read.
The names of cables and wires are read by the app (`cableOf` in `core/heat.ts`): keep their form. Doubtful for LATICRETE: its 2025 chart prints 0802-0398-2 and 0802-0664-4 where the manual has 0804-,
and the thermostats are 0802-0403-T and 0802-0404-T on their 2025 sheet, so compare the numbers when ordering. The area is that of the manual's size guide; its spacing chart says about 1 sq ft in 15 more.
The mat roll is 161 sq ft in the 2025 chart and 150 in the 2019 sheet. No relay or contactor for more than 15 A was found.

## Blanks and colors for decorated tile

`blanks.json`, read on 2026-12-26: what is painted or printed on, and what goes with it, for the ways of `core/decorMethods.ts` (docs/DECORATED.md).

- **Bisque blanks** (shelf Tile and stone): Krueger, Chesapeake, Alligator Clay, Seattle Pottery Supply and Bisque Imports, 4 1/4, 6 and 8 in. All have "bisque blank, to be glazed and fired" in their names. Chesapeake's CCX3196
  is not for grouted work, says its page. Where a seller names Dal Tile as the brand, the item number is still the seller's own.
- **Sublimation blanks**: HeatPressNation and Joto. They are coated and are printed in a heat press.
- **Colors and kiln things** (shelf Tools and care, kind `tool`, because there is no kind for glaze or kiln furniture): Mayco Stroke & Coat (3 colors), two brushing clears, AC310 and Designer Liner; AMACO Velvet (2 colors) and LG-10; decal paper for iron toner; three tile setters.
  A pint is entered as 0.473 litres, which is only the US pint converted. Colors on the screen are judged from their names.
- **Wet places, floors, outdoors** are "unknown" for all of them: no page settles it. For fired tile it depends on the glaze too.
- **Not found**: bisque in 3 x 6, 4 x 4 (sellers call 4 1/4 that) or 12 x 12; the thickness of most bisque; white glazed tile sold for decals or china paint with a cone it may be fired to (plain glossy wall tile such as Daltile Color Wheel is in the catalog, but no page says how it takes a second firing);
  china paint (not looked for); square feet for a pint of any color or clear, only the number of coats; packs of AC310 and Designer Liner; the sheet size of the decal paper; how many tiles the two setters sold by Blick hold.
- **Doubtful**: Joto gives 7.8 mm and two different press temperatures; HeatPressNation's matte tile is also said to have a light gloss.
- **Not read**: theceramicshop.com, coastalbusiness.com and nascoeducation.com forbid Claude by name in robots.txt, and coastalbusiness.com also answered 403. schoolspecialty.com led to a maintenance page.

## Readers and updates

`app/server/readers/` reads makers' own sites without an LLM or a paid service. `polite.ts` is the only way out: it keeps robots.txt, asks one page at a time with a pause, says nothing about the owner, and stops for good at a refusal.
`daltile.ts` turns the pages of Daltile and Marazzi into catalog entries, `msi.ts` those of MSI, `riad.ts` those of Riad Tile, `wow.ts` those of WOW `speartek.ts` the catalog of SpearTek, `happy.ts` the pages of Happy Floors and `emser.ts` the lists of Emser (these two share `rows.ts`); the same pages always give the same file. `makers.ts` lists the makers that have a reader, and `keeper.ts` keeps them up to date.

- **By itself**: when the app is open and it is due, about once a month it asks each site for its list of pages and only notes what is new, changed or gone. Once a year it reads everything again. Under Materials, **Up to date?** shows the
  dates, looks now, takes changes in, or switches it off. MCP: `catalog_updates`.
- **Where it goes**: `jobs/_catalog/`, never `app/src`. The app uses whichever file is newer, so an update of the app and one of the catalog do not overwrite each other.
- **When a reading goes wrong** the last good catalog stays: the site is down or refuses, its list has lost more than 30% of its pages, over 30% of the pages cannot be read, over 15% of the items are missing, or `faults` finds something.
  A single page that answers with an error stays as it was known.
- **Jobs never change by themselves.** `core/news.ts` compares a job with the catalog; Materials then says "Perhaps discontinued" or "Changed since you chose it" and offers what is closest.
- **Makers without a reader** (all but Daltile, Marazzi, MSI, Riad Tile and WOW) are only asked whether the pages and sheets the catalog was read from have changed. Reading them again is still work for a person or an LLM. Sites that refuse even that are counted and left alone.
- **A new reader** needs a function from a page to rows, one from rows to a `CatalogFile`, and an entry in `makers.ts`. Test it on saved pages cut down to their facts (`tests/fixtures/`), and the keeper on made-up changes (`tests/keeper.test.ts`): nothing in `check.py` uses the internet.

### What the sites say about using them

**No more whole catalogs in bulk (owner, 2026-12-28).** From now on tile of other makers is added one at a time, when a customer asks for it.

The owner said on 2026-12-28 that these makers are partners of the contracting company this app is made for, and want their tile chosen and sold through it; so cataloging it is fine, done gently and without loading their sites.

Read on 2026-12-25, only the pages named. robots.txt says which pages a program may ask for, and is always kept. The owner decided on 2026-12-25 that a notice limiting a site to personal, non-commercial use does not stand in the way: these makers are suppliers of their business, and
only facts are read. That is the owner's own decision and no maker's permission, so the app still shows each notice beside **Up to date?** for anyone else who uses it. A site that refuses, or whose notice forbids robots or collecting its listings, is not read by a program.

| Site | robots.txt | Legal notice | So |
|---|---|---|---|
| daltile.com, marazziusa.com | allows the product pages | personal, non-commercial use; commercial use and copying need written permission of Dal-Tile | both read, by the owner's decision |
| americanolean.com | allows | (looked at again on 2026-12-28: the same) no "collection and use of any product listings", no "data mining, robots" | not read, and never by a program |
| msisurfaces.com | allows, and offers a file for LLMs (`llms.txt`) | informational, non-commercial personal use, or business with MSI, within the United States and Canada; its “User Agreement” is about photos that visitors share | read, by the owner's decision |
| riadtile.com | allows `/products/` | personal, non-commercial use, no copying of content; nothing about programs that read it (read on 2026-12-27) | facts only read, by the owner's decision, with 12 s between two pages |
| wowdesigneu.com | allows the collection pages; closes its Spanish pages and **every PDF** | in Spanish: designs, texts and pictures reserved, no commercial copying without permission; nothing about programs that read it (read on 2026-12-28) | facts only read from the collection pages, never a PDF, by the owner's decision |
| speartektile.com | allows all | terms of sale only (read on 2026-12-28) | facts read once from its yearly catalog, a PDF of 209 MB that the site links on Dropbox, and from its 84 shop pages; the app itself only asks whether the PDF changed |
| happy-floors.com | allows the product pages | viewing and copying for non-commercial or personal use; nothing about programs that read it (read on 2026-12-28) | facts only read from its 81 product pages, by the owner's decision, with 5 s between two |
| emser.com | allows all | terms of sale and warranty only (read on 2026-12-28) | its shop lists and some 400 single items read, 4 s between two. **Its picture server refuses a program**: no picture was read |
| atlasconcordeusa.com | allows its pages, closes every address with a `?` | terms of sale only (read on 2026-12-28) | not read yet: the pages have no item numbers and no boxes, which stand in some 60 PDFs. Not to be read in bulk (owner, 2026-12-28): add single tiles when a customer asks for them |
| qdisurfaces.com | not seen | not seen | refused at the first request (403): leave it alone. Its price list is the way |
| floridatile.com | allows; its sitemap answered with an error | non-commercial or personal use | not read |
| bedrosians.com | answers a program with a captcha | not seen | refused: leave it alone |

Look at the legal notice first, and at robots.txt, before a reader is written for any other maker.

### Daltile and Marazzi

`node tools/read-maker.ts daltile` (or `marazzi`, `msi`, `riad`, `wow`) in `app/` reads the product pages of the site's own sitemap (over an hour the first time, then only what changed) into `daltile.json` (`marazzi.json`, `msi.json`), and what it read of each page into `server/readers/known/`. `--kept` uses only the
pages that are there, `--tell` names what was left out. Read on 2026-12-24: 564 products with 3501 items (another 58 pages were not read yet, or are gone).

- Newer series have a page and an item number for each size. Older ones have a page for each color and **no item number**: there the color code and the size stand for it ("K711 3X6"), which is how Daltile's sales sheets list them.
- **Not on the pages**: what is in a box, DCOF, and full numbers of trim (they are the color code with the shape number). The 29 items that were read from sales sheets have their boxes and stay in `tile.json`.
- Porcelain is what takes up 0.5% water or less by the page's own figure; other fired tile is ceramic. Natural stone is known by its usage chart, which does not speak of showers, so neither does the catalog.
- "For wet walls" of a ceramic or porcelain wall tile rests on Daltile's page about choosing wall tile, not on the page of the tile.
- **No pictures are kept or shown.** One average color for each tile color is read from them, see “Colors” below.
- **Left out**: slabs, vinyl, the natural stone shelf, shower wall panels (Marvellaire, Luxora), colors the site lists without any size, and the few whose page does not say what they are made of.

**Marazzi** has the same pages (`MARAZZI` in `daltile.ts` holds what differs). Read on 2026-12-25, all 314 pages: 169 products with 726 items, all of them with a color code and size instead of an item number. Colors without a size there are discontinued.
Natural stone is read too, and "for wet walls" rests on Daltile's page, which speaks of ceramic and porcelain in general.

### MSI

`msi.ts` reads the tile and mosaic parts of the site (`SECTIONS`); slabs, vinyl, wood, pavers, copings, loose veneer stones (Rockmount veneers, Terrado) and thresholds are not read. Read on 2026-12-25, stacked stone on 2026-12-26: 858 products with 1,384 items, from 916 of 930 pages, of which 699 products with 1,225 items in 319 series are tile and mosaic. The other 14 pages answered with a server error; the monthly look asks for them again. 16 pages have no table of facts or no list of sizes: 14 overviews and two of the mini stacked stone. Left out: 8 slabs, 3 plank walls and 6 pages of reclaimed clay brick, for which the catalog has no kind.

- Every size has a **real item number**. Not on the pages: what is in a box, the size of a sheet, and mostly the thickness.
- **A page lists its neighbors too.** What it says about floors, walls and outdoors counts only for the tile the page is about. An item without a page of its own is in the catalog with "not stated".
- **Showers** are rarely in its table of uses. "For wet areas" then rests on the words of the page ("shower surrounds"), which are kept as the proof. "Floors, showers" is not taken for shower floors. Mosaics with metal are marked as not for wet areas, by MSI's own general notice, whatever their page says.
- Its lists shorten names ("TUS IVORY"); the address of the page spells the color out. The series of wall tile and mosaics is worked out from names that share their first word (`msiCatalog`).
- The page's **main color** leads the look, and the name of the color leans it.
- **Stacked stone (ledger panels)**: 83 panels in 52 stones, as 6 x 24, XL 9 x 24 and mini 4.5 x 16, one product for each page. 76 have their **corner piece**, a product of its own that is bought by the piece (id of the panel with `-corner`). The area these pieces cover is taken off the panels (18 in of leg per row, half on each side). The page never says which row is the corner: its number does ("…618COR").
  The size stays as printed: "6x12x6" is the height and two legs, "6x18" the height and, as we read it, both legs together. **Not on the pages:** thickness (5/16 in is assumed, too thin: the app asks to measure a panel), what is in a box, weight, and mostly where it may go. Uses are only stated where the table has an answer; where it says no to homes and yes to shops, nothing is.
  Left out: the 3D honed corner of Casa Blend, whose page has no panel. Without a corner on their page: Sage Green, White Oak and Casa Blend in multi finish, and the four minis.
- **Corners on the buying list**: `LEDGER_CORNERS` in `core/raised.ts` holds the corner of each panel, because a job does not carry the catalog. `raised.test.ts` fails when it is not as in `msi.json`; after a new reading, bring it up to date. A panel that only the monthly update found gets its count in words, without a number.
- Blends (stone and glass) stand under the part that asks for the most care: metal, then stone, then glass.

### Riad Tile

`riad.ts` reads the product pages of riadtile.com: zellige, marble, limestone, slate, cement, terrazzo, terracotta and ceramic. A page is one color in one size, with a **real item number**, thickness, pieces and square feet in a box, and the places it may go. Read on 2026-12-27, all 578 pages: 156 products with 474 items; 103 pages were left out, and one (a sealer) is not laid out like a product.
The site answered 429 once when it was asked too fast. So it is asked every 12 s, and when it says wait, the reader waits as long as it asks (`slow` in `makers.ts`, `patient` in `polite.ts`); at the third time for one page it stops.

- **To build it again** after a change to the reader: `node tools/read-maker.ts riad --pages --tell` in `app/`. It takes the pages in `runs/riad/pages` and asks the site for nothing.
- **Riad sells what others make.** `Riad Tile` is the maker in the catalog, because its numbers are the ones to order by; the brand on the page ("New Wave", "Ft Mosaics") is kept as a fact.
- **Where it may go** is only what the page lists. "Shower" is not taken for shower floors: these stay "not stated". Outdoors is "yes" when walls and floors are both listed; with one of them it stays "not stated", and the list itself is among the facts.
- **Steam showers** are on every tile's list (573 of 577 pages; the other four are breeze blocks, which are left out), so the word tells no tile from another. The catalog does not say it yet: what is said of steam stands in the table of `core/steam.ts`, which has no tile. The words are kept in `server/readers/known/riad.json.gz`.
- **Thickness** of zellige is a range (1/2 to 5/8 in). The thickest counts, because trim has to go with it.
- **Hexagons** go by the width from flat to flat. Where length and width on the page do not fit a hexagon, the number in its name counts and the page's own figures are kept beside it. Three patterns (Nola, Scout, Trident) are hexagons only by their measures and box: the page does not say so, and the catalog does.
- **Doubtful:** the box of Terracotta 2 x 8 (7.20 sq ft and 17 pieces cannot both be right). Such a box is left empty, with the page's words among the facts.
- **Colors:** one average each, from the first picture of a page. `node tools/read-colors.ts riad --until HH:MM` reads on (12 s for each), then `--write`. A light ground behind the tile is taken away before counting.
  **Glossy glaze** throws back white light, and its joints lie in shadow: the plain average made Emerald Green a gray (#424e40). Where the pixels of a plain glaze lie more than 30 L* apart, its *own tone* is taken instead (`server/readers/ownTone.ts`): of the pixels that share its hue (of all, for black, white and gray) the most common band of lightness, 16 L* wide. Emerald Green is #1b3321 so. This was needed for eight zellige colors and one metallic glaze. It is the deep tone of the glaze; from afar, with its gleam, the real wall looks lighter.
  **What is not believed** (`believed` in the tool; the name goes first then): an own tone from less than a quarter of the tile, or a glaze with gleam whose own tone was not read; Nightfall and Snow Cap, whose pictures say the opposite of their names; Terracotta, a pale peach; Cement Merlot, a salmon; formed ceramic far lighter than the same flat color; blacks that glare makes gray. Patterned tile ("deco") goes by its name too, since its colors average to a gray that is none of them. Compared with their names by us on the screen, never with a real tile.
  The older pictures, of tiles in a group (cement, formed ceramic, some stone), are bright: expect the real tile to be darker. Pages of patterned ceramic, terrazzo and terracotta name no finish: they are drawn matte, and say so.
- **Patterned and painted tile** has "deco" in its name here, which is our word: it is drawn with a pattern of our own.
- **Loose sets:** stars with their crosses, and octagons sold with their dots by the bundle, are not on sheets. The catalog says so and gives what a box or bundle covers; the number of pieces counts both shapes and stands among the facts. The terracotta octagons are 3 3/4 in by their page and “4x4” by their name: the page counts.
- **Left out:** breeze blocks, slabs and sealer; sets and sheets of two stones or two zellige colors in a checkerboard (lay the two as a checkerboard); trapezoid, triangle, oval, diamond, fish scale, fluted, cabochon and squoval pieces, whose page leaves the size or outline open; and the sheet of Casablanca Carrara and Nero Marquina that is one large hexagon.

### WOW

`wow.ts` reads the collection pages of wowdesigneu.com (WOW Design, Spain, with warehouses in the USA). A page is one collection: its versions, each color with a **real item number**, size and finish, and a table of where each body may go. Read on 2026-12-28, all 58 pages: 183 products with 844 items, 809 of them with a number; the numbers, sizes, colors and finishes were compared with the pages by a second script.

- **Not on the pages**: thickness, what is in a box, shade variation, joints. They stand in PDFs, which its robots.txt closes to programs. Open one yourself when you order, or bring a price list from the dealer.
- **Sizes are its centimetres**: "2 x 6" is 5 x 15 cm, so 1 31/32 x 5 29/32 in. The name keeps the inches.
- **Sold in the USA?** The site is for all countries. Only where a page gives a date for the USA (Pure and Nagare: February 2027) does the catalog say it. Ask the dealer about the others.
- **Where it may go** is said for each color: "Except Gold", "Only Linen", "Biscuit - Tan only" split a version in two. A condition ("Suitable for selected outdoor floor applications", "Only with epoxy grout") is kept in its words, and "selected outdoor floors" is not taken as good for outdoors. "Showers & Steam" is not taken for shower floors, and what it says of steam is kept only in `known/`, as with Riad.
- **DCOF** is taken only when one value stands for all or for the matte tile, and never for glossy tile, which the pages themselves call slippery when wet. Everything else it says stands among the facts.
- **Versions** (`VERSIONS` in `wow.ts`): which version is a picket, has ribs or a printed pattern was seen by an LLM on one small picture of each version, because the names (Belt, Vague, Er) do not say it. Nothing was copied; patterns are drawn as ours. The words "handcrafted look", "stone look" and so on come from the collection's own text.
- **Drawn otherwise than it is**: ribs that run the short way (the 5 x 10 Bars, Twin Peaks, Micare Canale) are drawn the long way, and faces scored like a small mosaic (3D Bars, Raster, the Pixel versions) without the scoring. Each product says so.
- **Edge pieces** are one product for each collection, mostly without a number, as on the page.
- **Left out** (54 numbers): the capsules "O" of Aquarelle, Casablanca, Grace and Cross Cut; Pure Nexo; Gaudi; the chevrons and trapezoids of 60; the hollow blocks Reef and Icon; Gradient Crayon Indigo, which has the number of Greige on its page.
- **Colors:** one average for each color of each version, from the picture beside its number. Glossy ribbed tile shines so much in its pictures that the average turns gray; there the glaze's own tone is read, as for Riad. Casablanca Comb is beige in truth: bare clay ridges, color only in the grooves.

### SpearTek

SpearTek (speartektile.com) prints one catalog a year. Its shop pages name colors, finishes and ratings; sizes and numbers stand in the catalog. Read on 2026-12-28 from "2026 Catalog, Effective November 06, 2026" (100 pages): 285 products with 1021 items, all but one with a number. Every number, size and box was compared with a second reading of the PDF, and no line of its tables is missing but those named under "Left out".

- **How to read the next edition**, once the app says that the PDF changed: download it from the link on the site, save the shop pages (one at a time, with pauses), run `tools/read-speartek.py <the PDF> <folder of pages> <date>` with a Python that has `pymupdf`, then `node tools/build-speartek.ts --tell` and `node tools/read-colors.ts --write`. The first writes the facts into `server/readers/known/speartek.json`, the second the catalog, and tells what it left out. New collections need a line in `LOOKS` in `server/readers/speartek.ts`.
- **Numbers:** a table prints one number for all colors with a blank in it, and the code of each color stands under its sample. The blank is filled with the code, as the maker's own list of discontinued items does. `seen` of an item says what was printed. Check the number with the dealer when you order.
- **Where it may go** comes from the shop pages (wall, floor, exterior, pool). Pool counts as good for wet areas. Most of the stone, and a few others, have no rating there, so floors and wet areas stay unknown. Page 3 of the catalog says that ceramic is not for floors. Neither gives a DCOF, a thickness or the pieces in a box.
- **Basketweave** is single long pieces round a small square. The square's size is not given: it is what fits between the pieces with a joint of 1/8 in.
- **Not drawn** (31 products): Diamondback, Wickerworks, Metro, star pattern and dotless weave, lanterns, octagons and basketweaves without the size of a piece, sets of sizes, and the herringbone blocks of Hera.
- **Left out** (14 lines): stone listed on two pages under one number, and CAOYFA.5X1.2MINIH, whose finish and number contradict each other. The discontinued tile of pages 98 and 99 is left out too. The number of the Chateau pattern set cannot be read.
- **Colors:** one average for each sample of the catalog; for brick without the lightest or darkest part, which is the joint.

## How tile is drawn

`core/looks.ts` gives every tile a look made from words: the kind of tile the page names (16 kinds: veined marble, layered travertine, wood grain, woven cloth, troweled concrete, slate, brick, hand-made glaze and so on), the name of its color,
the finish, the shade variation (V1 to V4) and design words such as fluted, wave or woven. Every place a tile is chosen shows which word led to what, and says that it is our own likeness, to be checked on a real sample.

- **Colors** come from the maker's own picture where one was read: one average for each color of a series, 1,713 of 1,903 at Daltile, Marazzi and MSI (`core/tileColors.ts`, read on 2026-12-26). Names mislead more than expected: half of the named colors were off by 12 or more (CIE76), "Reef" is a mossy green,
  "Turchese" a pale sage, most "gold" marbles are white. `node tools/read-colors.ts <maker>` reads what is missing, politely and only from pages already read; `--write` puts it into the app. It takes a picture named by the color code, never a room or project, leaves out paper, gleam and joints, and keeps the number only.
  Photos differ from fired tile by light and camera, so a real sample still decides. Where a picture holds very light and very dark parts at once (glare, or colors side by side; spread 35 or more) the name goes first if it says a color, except for marble.
- **Without a picture the word decides**, by our own judgment: "Dove Grey" is a gray leaned by dove; "Calacatta Gold" is white with gold veins. The few with neither (35 colors, such as "Luxe") get a middle tone and say **no color: a stand-in**; the catalog gives them no color, so no color filter finds them.
  Colors that the monthly update finds have only their name until the tool is run again.
- V1 to V4 are words too: 1.5, 4, 8 and 14% lighter or darker from piece to piece is our own reading. So are the sizes of ribs, waves and chips.
- **Stacked stone** is drawn with ledges of uneven depth, also where its maker calls it a wave, and each stone of a panel in its own shade, without patches that run across them, and with about a fifth of the strength of the color its name says: "Sierra Blue" is a blue-gray rock and no blue glaze. Our own judgment.
- **Patterned tile gets a drawing of our own of the same kind**, never the maker's: `core/motifs.ts` has 28 kinds (half, quarter circle, half moon, crescent, stripes, rings, star, sun, leaf, triangles, cube and so on), made of a few flat colors. The name of the product chooses the kind (`kindFor`), or, where it says only "deco", our own judgment of what suits the shape.
  The colors come from the name, else from the one average color that was read: its mix of light and dark is kept, so a wall is as light as the real one. 138 items have one (2026-12-26); every place says it is ours. About 115 stay without and say so: mostly mosaics, loose shapes, printed marble and slate. Raised tile (a relief with a true depth) shows it in the drawing and, since 2026-12-27, as relief in 3D; its depth is ours, not the maker's.
  `node tools/motif-sheet.ts <file.png> [rectangle|hexagon|long]` in `app/` shows all kinds laid; `node tools/turn-sheet.ts <file.png> [square|hexagon|long|third] [kinds]` shows them in every arrangement.
- **Finish:** the maker's words for it ("satin polished", "abrasive", "undulated glossy") choose one of eleven surfaces, by the table `WORDS` in `core/finishes.ts`. The words go into the job with the tile. Words the table does not know are not guessed: the tile says so and is drawn by its short finish (now only "mix" and "mixed"). A new word belongs in that table, with a line in `finishes.test.ts`.
- **Putting one right:** change color, markings or relief of the tile under Materials and press **Save to library** (MCP: `set_material`, then `library_material` with `save`). From then on every size of that color of the series is drawn that way.
  Jobs keep the look they were made with.
- `node tools/look-sheet.ts <file.png> [names]` in `app/` puts many looks on one sheet, to judge by eye.

### Happy Floors

`tools/read-happy.ts` reads the product pages of happy-floors.com into `server/readers/known/happy.json` (`--kept` asks the site for nothing), and `node tools/build-lists.ts happy --tell` builds the catalog from it with `readers/happy.ts`. Read on 2026-12-28, all 81 pages: 409 products with 2131 items, compared with the pages by a second script.

- **Not on the pages:** what is in a box (only in its brochures), DCOF, outdoors and wet areas, so these stay open, for its 2 cm pavers too. “Floor tile, wall tile” is said of a whole page; sizes marked “(Wall)” are taken as the ceramic ones, for walls only.
- **Numbers on several lines** of the site are left out of the catalog for all of them (Eternity mosaic mix, Cipriani mix muro and others). Ask the dealer.
- **Glaciar** is white throughout: what the page calls a color is the form of the face, and is in the name of the product here.
- **Mosaics:** the pages name hexagon, rope, muretto and the like, but not the size of a piece. 122 products with 372 items are therefore not drawn, and say why.
- **Left out:** sheets and pieces of real marble whose page gives only a size that fits several things (Bardiglio, Botticino, Myra, Palissandro and others).
- **Colors:** one average for each, from the plain tile. New collections need a line in `LOOKS` in `readers/happy.ts`.

### Emser

`tools/read-emser.ts` reads the lists of the shop of emser.com (`--kept` asks for nothing), then one item of each size and finish whose list leaves the answers out, into `known/emser.json.gz`; `node tools/build-lists.ts emser --tell` builds the catalog with `readers/emser.ts`. Read on 2026-12-28: 744 products with 3569 items, each with its number, compared with the lists by a second script.

- **Where it may go, thickness, DCOF, shade and joint** were read from one color for all colors of a size and finish; the product says from which number (“Answers read from”). Where a series was seen in several colors, they agreed but for DCOF (20 sizes), shade (13) and outdoor floors (9): check DCOF for the color you order.
- “TIP” in its table is no answer, and is kept as not stated.
- **Sizes:** its names cut fractions off: a “2X5” Antigo is 2 1/2 x 5 in. Where the page gives millimetres, those are the size. Where only the area of a piece speaks against the name, the product says so: measure one.
- **Versions** (Bamboo, Gem, Sof, ...) are its own words, and its lists do not say how they differ. The product says so and is drawn like the plain tile.
- **Colors** come from its words, led by the main color it files a tile under, because its picture server refuses a program. They are the least sure of all makers: look at a sample.
- **Not drawn:** 74 products with 163 items, mostly patterns with names of their own.
- **Left out:** vinyl, a corner shelf, and the ribbed panels made to order (26 x 96, 31 x 96).

## How mosaic sheets are laid

`layingOf` in `core/sheeted.ts` reads it from the names of series, product and size: octagon and dot, basketweave, windmill, chevron, cubes, penny round, pebble, picket, long hexagon, diamond (also argyle), fish scale, arabesque, star and cross, straight joints or stacked, brick and subway. Where MSI's list gives no size, the title of the page (`2" Octagon ... with Black 5/8x5/8`) or the item number (`-2X6`, `-2OCTG`) is read, and the latter is said. MCP `find_products` says it for one product.

- **Not on the pages, so assumed, and said in the job:** penny rounds are 3/4 in when no size is named, pebbles about 1 1/2 in, points of pickets 90°, ends of chevrons 45°; the dot is what equal-sided octagons leave open; a linear hexagon has corners of 120°.
- **Star and cross:** a star is measured from point to point. Marazzi Constellaire sells its star (8 x 8) and cross (6 x 6) apart: 8 in stars leave a cross of 5 21/32 in when it is measured on the slant, which is taken for the 6. Choosing either puts both into the job, in two colors. MSI has three on sheets, whose pages do not name the color of the cross.
- **What a sheet covers** is taken from its outer size only for octagon and dot and basketweave. Interlocking sheets cover less than they measure: enter the area on the box, until then the list asks for square feet.
- **Not drawn:** 259 products with 454 items on 2026-12-26, and since 2026-12-28 31 of SpearTek with 47, 122 of Happy Floors with 372 and 74 of Emser with 163 (290 and 514 before that day's work): 126 in an arrangement of their maker's own (lattice weave, kaleidoscope, framed and others), 56 whose arrangement is named but not the size of a piece (mostly MSI herringbone, picket, arabesque and basketweave), 35 interlocking, 19 random or mixed, 10 sets of several sizes, 13 shapes with an open outline (oval, capsule, trapezoid, triangle, elongated octagon). `whyNotLaid` tells the user which. They are counted by the sheet. Do not guess one from a picture; `tests/star-cross.test.ts` keeps the number from growing.

## Your price lists

Under Materials, **Your price lists** (MCP: `price_lists`) reads a list from a showroom, dealer or maker: PDF, Excel (.xlsx) or CSV. The screen shows each row as it is on the list beside what was made of it; columns and cells are corrected there, and
nothing is kept before Keep is pressed. It is also the way for makers whose sites refuse automated reading.

- **What becomes of it.** An item number the catalog has under that maker gets the user's price and what a box holds; its other facts stay the catalog's. Everything else becomes a product of its own, with the page and line as proof. A row that does not say enough is
  left out with the reason. What a list does not say (wet areas, floors, DCOF) stays "not stated".
- **Where it is kept**: `jobs/brands.json`, never in Git and never sent anywhere. Copies of the jobs folder include it. MCP answers count prices and never show them.
- **Prices in jobs.** A product chosen from the catalog brings its price along. A job from before the list is not changed: the buying list says how many prices it lacks or has otherwise, and fills them in when asked.
- **A newer edition** of a file is read with the columns the user set last time, and the app says how many prices rose or fell. A list a year old is pointed out, because it cannot renew itself.
- **In the code**: `server/readers/table.ts` turns a file into rows and columns (a PDF by the empty strips between its words), `core/brand.ts` finds what each column is and makes products, `withLists` in `core/products.ts` lays them over the catalog.

**Limits.** One maker for each part of a list that is kept. Not read: scans (pictures without text), old `.xls` files, and illustrated lists where sizes and colors form a grid, such as Schluter's own US list (tried: nothing usable came of it, and nothing false was seen).
The currency is not kept: a list in Canadian dollars is taken at its numbers. A distributor's list says little about materials, so "Made of" often has to be chosen for the whole part.
Tried on made-up lists (`tests/fixtures/lists/`) and one real distributor's list of about 270 pages (Centura, 2022; not in the repository). There, in the 100 pages of profiles, about 3,900 items matched the catalog, 1,100 were new and 1,000 were left out; only samples were compared with the pages by eye.
**No list of the owner's has been tried.**

## The build-up

`core/assembly.ts` chooses products for a whole job from tables of ids near its top: which membrane, board, drain, curb, band and mortar make up each
maker's system. When a product is added that belongs in one, add its id there. `BOARD_RULES` in `core/boards.ts` holds how far apart each maker has its board
fastened and the gaps it wants, with the document; a board without an entry is laid with our starting values, and the sheet says so. What the catalog lacks is said in the plan, never replaced by a guess.
`WET_RULES` in `core/wet.ts` does the same for membranes: laps, corners, coats, film, waiting time and the page of the maker's sheet each was read on. KERDI is read in the
04/2026 Shower System Installation Handbook as Lowe's publishes it (https://pdf.lowes.com/productdocuments/bad0d60a-abad-45e3-aecc-7e450eec7bc6/87539346.pdf), RedGard in
https://www.custombuildingproducts.com/wp-content/uploads/TDS-104-021425.pdf, HYDRO BAN and AquaDefense in the sheets already listed as sources in the catalog. A membrane without an entry is drawn with our starting values, and the sheet says so.

## Fixtures

`core/fixtures.ts` lists the places a space can have (`SLOTS`) and chooses for each: first what fits (the opening of a door, the valve a trim needs), then the metal, the
style words, the maker, the collection of the trim. Finishes are grouped into families by name (`familyOf`): two makers' "brushed nickel" are one family, and the plan says that they
seldom match. A part keeps what its sheet asks of the wall in `fixture`, so the checks and the schedule work without the catalog. The hole is drawn in the middle of the range the
sheet gives, in steps of 1/8 in, and never wider than the plate covers.

## Adding products

Add to a file or make a new one (one item a line, see the others), then run `node tools/check-catalog.ts src/catalog/<file>.json` in
`app/`. Write lengths and areas as the source prints them, with their unit: `"2.5 m"`, `"98 1/2 in"`, `"54 sqft"`. A profile whose list
gives no width has `null` there.

### Fixtures and glass

`fixtures-*.json`: valves, trims, shower heads, tub spouts, faucets, basins, sinks, tubs, toilets, glass doors, towel bars. One product per model; its finishes
are items, each with its own number, `name` the finish as the maker calls it, and a `color`. Rough valves are products of their own.

- `needs` lists ids of which one has to be bought too: a trim names every rough valve in the catalog that fits it. Left out when nothing is needed. Proof for `goesWith`.
- `has`, for a set, says what is in the box. A rough valve that is in the box is said in `facts`.
- `fit`, all or part of it `null` where the sheet does not say: `hole` in the finished wall, counter or floor, smallest and largest (the same twice if one is given);
  `plate`, the width of the escutcheon that covers it; `depth`, from the finished wall to where the sheet measures, least and most, with a fact "Depth is measured" that says where that is (Delta's R10000 goes to the stringer, not to the middle of the valve); `body`, overall width, depth out from the
  wall or front to back, and height; `opening`, for glass doors, the finished opening it fits; `gpm`; `holes`, how many a faucet needs in the counter. Proof for `fit`.
  A door sold for several openings is one product for each.
- `size` and `thickness` of the items stay `null`, `pack` is one piece, `wet`, `floors` and `exterior` are `"unknown"`, `body`, `shape` and `face` are `""`.
