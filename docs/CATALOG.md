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
- **No photos.** Pictures of products belong to their makers. The app draws its own from the kind, size and a hex color judged by eye.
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

## The build-up

`core/assembly.ts` chooses products for a whole job from tables of ids near its top: which membrane, board, drain, curb, band and mortar make up each
maker's system. When a product is added that belongs in one, add its id there. `FIXING` holds how far apart each maker has its board fastened, with the
document and page; a board without an entry gets no screw count. What the catalog lacks is said in the plan, never replaced by a guess.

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
