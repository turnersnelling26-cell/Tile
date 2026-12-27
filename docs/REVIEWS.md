# Reviews

What was looked at with fresh eyes, from which side, and what came of it. Newest first.

## 2026-12-27, evening: a mudroom with laundry, through the MCP tools

A fresh AI as a contractor's assistant, with only the tools: a mudroom 86 x 126 in on a slab, a crack, low spots, two doors, tile base, washer and dryer, then changes of mind ("turn the tile", "a floor drain by the washer", "4 inches longer"), the buying list, days, cost, and papers in Spanish. 146 calls, 13 refused, about 5 minutes. All seven messages were carried out at least in part, four of them only in part. Its own arithmetic agreed with floor area, base, grout, mortar, leveler and mat.

| Found, worst first | Now |
|---|---|
| `resize_space` pulled the room apart: doorway and gap in the base 4 in (12 in the second time) from each other, washer and dryer parted, drain moved, nobody told | everything keeps its distance from the wall that stays, the gap in the base goes with its doorway, a row of machines goes together; what cannot be decided is named, and `check_job` finds a doorway beside its gap (`resize-room`) |
| A sloped bed for the drain raised the floor by 3 1/2 in; the doors were not looked at again, and the self-leveler stayed on the list beside 48 bags for the bed | heights at doors follow by themselves through the tools, a strip that no longer fits is taken out and named, leveler under a sloped bed is a problem (`floor-heights`). In the app itself doors do not follow |
| Heights at doors left out the mat; "3/4 high" and "low spots, 3/8 in 10 feet" could not be entered as said | mat and its mortar count (11/16 in here); `over_slab` and `low_spot` take the words as said (`floor-heights`) |
| Spanish sheet: "Base: concrete slab" read "tile baseboard: concrete slab" | "Piso debajo del azulejo" (`base-last`) |
| The setter's papers did not say that the fall to the drain is still open | on the sheet of the floor, in both languages (`base-last`) |
| Work plan set the base before the floor it stands on | floor, its mortar's wait, then "Set tile base" (`base-last`) |
| Closing file: "no mortar or waterproofing of theirs" beside ALL-SET and DITRA | names what is there and says that none of the texts we read speaks of it (`base-last`) |
| "A little darker than the tile" gave a much lighter grout | goes by the color of the tile (`grout-beside`) |
| A real bullnose, 3 x 18, refused as base | laid as base from 2 1/2 in high on (`grout-beside`) |
| Washer and dryer added in one call stood in each other | said at once and in `check_job` (`one-spot`) |

Not mended, in TASKS.md: base that is taken out and laid again comes back without its sealant (only `check_job` says so); the crack is on no list and in no labor line; `change_look` cannot turn tile; tile counts every cut as a whole tile (51 used, 46 with offcuts).

## 2026-12-27, evening: quick pictures without a gray film

The quick picture showed deep glossy tile as gray, above all at the upper right. Found by taking parts away: **most of it was the shower door**, which mirrored the bright room over the whole wall. A second part was the large window in the sky that lights a room without windows. Lightness (CIE L) of the emerald back wall by day: 47 behind the glass and 34 without it; now 30 and 26, and the upper right 33 where it was 44. White tile stays as white as it was (92.5). The three walls of a shower now have nearly the same color. Changed: `view/reflect.ts` (glass seen straight on throws back 1% instead of 4.5%, less than real glass), `view/slant.ts` (half the mirror on walls where the room has no window). Test `side-walls`; picture `.autopilot/night/quick-picture-glass-before-left-after-right.jpg`. Looked at by us only. Upright joints on side walls still vanish where the wall is seen almost along itself: they are thinner than a point there, in a photograph too.

## 2026-12-27, 16:42: the owner's grades of the quick first rounds

**The owner graded 30 designs of `first_round`, five sheets of six: 5 to 8, mean 6.5.** Blue shower 7.0, green shower 6.8, warm tub 7.2, walnut kitchen 5.8, Victorian entry 5.8. "More or less basic design that use one type of tile on the walls." No design got a note of its own. Five 8s: green growing into white, white star and cross, cream herringbone, blue pickets, a deep blue back wall. Ribs got 6 each time in the showers, tub and kitchen, color below with white above 6 both times. AIs had graded the same five wishes shortly before (tables below): blue 6.3, green 6.0 and 6.5, tub 6.2, walnut kitchen 6.3, Victorian entry 7.3. So they were a little low on the showers and the tub and 1.5 too high on the entry floor.

They stand as cases in `core/taste.ts` since then (test `taste`), 70 in all. **Do the 40 grades from before foretell these 30?** By the kind of design they miss by 0.81 on average; always saying the mean of the 40 misses by 0.74. **So the kind does not help here**: 29 of the 30 are of the same kind. By the kind of place they miss by 0.57, but there are only four places, and each sheet was graded in one go, so that may be the sheet and not the place. Work on designs is on hold; nothing was changed in `first_round`.

## 2026-12-27, 16:00 to 17:00: the first round graded blind, old against new

No person has judged any of this; all grades are by AIs with the owner's scale.

**First round, five wishes**, sheets of six without names, by one fresh AI:

| Wish | Before | After |
|---|---|---|
| calm, warm tub | 5.7 | 6.2 |
| blue and white shower | 3.7 | 6.3 |
| deep green shower | 5.5 | 6.0 |
| terracotta shower | 4.5 | 5.0 |
| dusty blue kitchen | 4.0 | 5.5 |
| **all** | **4.7** | **5.8** |

The new round was preferred 5 of 5 times and 5 of 30 designs were wanted unchanged (1 of 30 before; the aim is 2 of 6). The best were three 8s. Two things weaken this: the rules were changed on these same wishes, and the new pictures also have better light and no glass door in front, so part of the gain is the picture and not the design. After these grades a few more rules changed (the first design is in the color asked for, the bench top goes with the wall, grout the customer names is used); they are in the second table only.

Its faults, most frequent first: the color asked for comes too late (mended after); glare turns glossy tile gray at the upper right; bench top, niche and floor that do not belong, with the same pale floor everywhere; ribbed tile never convinces; loud or random patterns for quiet wishes (outlined star, diagonal beam, jagged fades). Also a color line at the height of the shower head.

**Six more sheets, only the new rules**, graded by a second fresh AI. Olive, petrol and the walnut kitchen are wishes nobody had tuned for:

| Wish | Mean | Wanted unchanged |
|---|---|---|
| deep green shower, brass | 6.5 | 3 of 6 |
| terracotta, old house in Spain | 5.8 | 2 of 6 |
| olive and cream, farmhouse, matte | 3.8 | 0 of 6 |
| petrol blue, old hotel | 5.2 | 1 of 6 |
| green beside walnut, handmade | 6.3 | 1 of 6 |
| black and white Victorian entry | 7.3 | 2 of 6 |
| **all** | **5.8** | **9 of 36** |

The worst fault was the color: olive came as teal, bottle green, pinkish sand and red-brown (“bronze” had been read as brown tile), petrol as navy and turquoise. Mended at once: olive and petrol are now shades of their own, and a metal is no color of the tile. **A third fresh AI, old against new without knowing which: olive 3.5 to 5.5, petrol 4.7 to 6.7**, the new sheet chosen both times, but only one of these twelve designs was wanted unchanged (the same as before the change). What it still missed: “matte” gets glossy glaze; olive and cream rarely meet in one wall; nothing says “old hotel” (no border, chair rail or cap); ribs look modern everywhere. Pictures: `.autopilot/night/first-round-olive-farmhouse-before.jpg` and `-now.jpg`, `first-round-petrol-hotel-before.jpg` and `-now.jpg`.

Pictures: `.autopilot/night/first-round-blue-and-white-before.jpg` and `-now.jpg`, `first-round-green-library-now.jpg`, `first-round-calm-warm-tub-now.jpg`, `first-round-green-for-walnut-kitchen.jpg`.

**Floors, patios, fireplaces and steps, graded only by the AI that wrote the rules** (but for the Victorian entry, 7.3 above too), so read them as a direction and not as a measure: terracotta entry 3.3 to 6.8, limestone patio 4.0 to 5.5, green fireplace 3.7 to 7.2, blue-gray steps 3.3 to 5.2, Victorian entry 3.3 to 7.3. New wishes at the first run: sage bathroom 5.8, navy fireplace 6.3, navy and white mudroom 6.2, gray laundry 5.3, terracotta patio 4.8, white fireplace about 2 (it came out blue; mended, not graded again). `.autopilot/night/first-round-victorian-entry-before.jpg` and `first-round-victorian-entry.jpg`.

**Forty briefs as customers say them**, written by another AI, judged by the one that mended:

| | Right | Small miss | Wrong |
|---|---|---|---|
| 40, before mending | 14 | 14 | 12 |
| the same 40 after | 39 | 1 | 0 |
| 15 new ones, once | 0 | 5 | 10 |
| 15 more, after mending on those | 4 | 6 | 5 |

**The last row is the honest one:** of new briefs about a quarter are read quite rightly and a third wrongly. Rules for words alone will not get much further; an AI that reads the brief itself does better.

**Side walls in the quick picture**, by measure on white tile: right wall 80.9 to 93.3 in lightness beside a back wall of 92.5; window glare about half. Still wrong: a metal shelf is a thin line, brass glows in the emerald sample.

## 2026-12-27, evening: a fourth session, second sets again, side walls, customers' words

**A whole session by a fresh AI**, with another AI as the customer (old blue and white pottery, shower 5 x 3 ft). Six designs after 20 seconds and 2 calls, second round after 7 1/2 minutes and 67 calls, approval page and the paper after 12 1/2 minutes and about 140 calls. No person has judged it.

| | Grades |
|---|---|
| First round, as `first_round` laid it | 7 6 2 6 3 4 (mean 4.7) |
| Second round: four made with the tools' own suggestions, two by hand | 6 5 3 7, and 7 4 |
| The chosen one, refined by hand (one row of stars, bench, bar) | 8, “I'd sign”, if the white is really cream |

None was wanted unchanged. “No pale blue seat that matches nothing” was read as “no blue” at all, and the next round came in clay. “A bench along the right wall, 15 in deep” became a corner seat. Two of six were green for a blue and white wish. Picture: `.autopilot/night/session-old-blue-and-white-star-band-bench.jpg`.

**Second sets of `goes_with`, judged blind, new against old:** eight picks, 4 of 8 (mean 6.1 against 6.0, fit to show 4 against 2); eight other picks, 3 of 8 (5.6 against 6.0, fit to show 2 against 5). That is **no improvement one can prove**. The rules were changed again after it and not judged.

**The first round reworked again**, looked at by us only: joints near the tone of deep tile, real green, “calm and warm” in sand and white where five of six had been blue or green. Narrow cuts: green star 33 to 13, pickets 70 to 16 (now scales), but the green wall beside a Riad pick 6 to 21. Still loud: terracotta, orange joints round a white star. `.autopilot/night/first-round-calm-warm-tub-now.jpg`, `first-round-blue-and-white-now.jpg`.

**Side walls in the quick picture**, measured as color distance from the back wall: emerald 33 to 3, white on the left 11 to 1, herringbone below 20 to 4. The upper right of green herringbone (10 to 17) and fish scale (9 to 20) is **further off** than before: green now, but dark. `.autopilot/night/side-walls-before-top-after-bottom.jpg` (grouts and design D differ for other reasons). Seen by us only.

**Briefs as customers say them:** 85 written by an AI; sizes read rightly 85 as sizes and 84 as words alone (39 and 8 before). The rules were mended on these same briefs; of the last 14, 10 were right at first reading.

**Six designs for floors, entries, patios, steps and fireplaces** were looked at by us only.

## 2026-12-27, afternoon: what goes with one tile, and the second round

**What goes with it, judged blind.** Another AI with the owner's scale got pairs of sheets without names: the first suggestions of `goes_with` against those `carry_idea` gives with `deep` alone. For eight tiles the new ones won 7 and tied 1; after changes, on the **same** eight tiles, 8 of 8, which is weak proof, since they were tuned on those. The second suggestions were good enough to show for only 2 and 3 of the 8. Outdoors was not judged. No person has judged any of it. Pictures: `.autopilot/night/what-goes-with-a-sage-picket.png`, `goes-with-white-star-new-left-old-right.jpg`.

**The second round without an AI** (**Lay it now**, `core/nextRound.ts`) was looked at by us only, in green and in calm colors. The first tries had faults, all refused now: wood-look hexagons on a tub wall, dark grout on white brick, a bare white wall with quiet joints, and a paler floor when “darker” was asked. It reads only plain words (darker, warmer, calmer, smaller). No customer, not even one played by an AI, has chosen from it.

**White tile, drains and the even light, judged blind** by one other AI, six pairs before and after. White hand-made tile: new 2 of 2 (warm pieces in place of gray ones; `.autopilot/night/white-tile-gesso-before.jpg`, `white-tile-gesso-now.jpg`). Drain: 1 of 2; the grate with tile in it looked “like a crack” to it, but this is how the grate that is bought looks. `even`: better for judging color 2 of 2, less beautiful 2 of 2, because the tile looked nearly matte. Some gloss came back afterwards, and that was not judged again. Use `even` for color and `day` for beauty.

**`first_round` again, two briefs, fresh AIs as customers** (six grades each, from quiet to bold):

| | Before | Now |
|---|---|---|
| Deep green shower, brass | 3 7 4 2 1 7 (mean 4.0) | 4 7 8 5 7 5 (6.0) |
| Calm, warm tub | 5 7 3 4 5 3 (4.5) | 6 4 6 7 7 8 (6.3) |

Only one design of the twelve was wanted unchanged; the aim was two of six. Designs that had hardly changed moved by up to 2 points from grader to grader. What helped: brass one can see, warm white floors, pale side walls beside a colored back wall. Still named: strong grout lines, a sagey green. Pictures: `.autopilot/night/round-of-six-*-before.jpg` and `-after.jpg`.

**Two new samples on the start page**: an emerald shower all from Riad Tile (blind critic 6, then 7.5) and the green to white shower, built anew (6.5; the owner gave its forerunner an 8, and the same critics gave three of the owner's 8s only 7 to 7.5). Both have 0 problems in `check_job`.

## 2026-12-27, early afternoon: two whole design sessions, customers played by other AIs

**Three of three are done now** (the first stands below, at noon). Each designer was a fresh AI with only the MCP tools, on a frozen copy of the program; the customers were other fresh AIs with a character of their own, who saw the pictures and nothing else. Their grades are those of AIs, told what had been said before. **No person has judged any of it.**

| | Garden shower, two tiles picked | Oak kitchen for a couple, no picks |
|---|---|---|
| First look, all six ready, second round, approval page opened | 1, 10, 15, 20 minutes | 2 1/2, 6 1/2, 12, 14 minutes |
| Calls, refused | 221, 14 | 227, 13 |
| Best of the first round | 7 (sage herringbone) | 9 and 6 (forest herringbone), 6 and 8 (sea glass) |
| Chosen, second round | 8, warm sage herringbone (Zellige Neo Salvia) | 8 and 7, deep blue-green upright (Zellige Neo Petrolio) |
| Left open | 7 narrow cuts, seat, drain | 1 narrow cut, measuring |

- **`first_round` as it was did not win anything.** Shown nearly as laid, its designs got 5, 4 and (6, 3); the loved ones were the designers' own recoloring of its layouts. Causes: gray in a “no gray” job, hardly any color where color was asked, and the customer's own white not used. Reworked the same hour (below), not tried with a customer since.
- **Grout was named more often than tile.** “Pinkish lines”, “chain-link fence”, “these lines, not close”. `change_look` weighed only how far a grout is from the tile, so orange counted as well as light gray. It weighs the tint too now (`groutFor`, test `trial-finds`).
- A clear pick, “Riad Tile, the zellige square in a sort of white”, was answered with an indigo tile and another maker's. It asks now which of Riad's three whites is meant.
- The approval page said that boards and membrane were chosen where there were none, and named the tile under a composed wall. `change_look` on such a wall said “Changed” and nothing was seen. All three mended (`trial-finds`).
- Mended by another helper from the first session's list (`tool-faults-11`): rows and stars that did not meet at corners, `round_corners` for shaped tile, `centered` with `whole_tile` says when it is not centered, trim follows a new thickness, `check_job` puts one matter into one line, answers shorter by 5 to 50%, tile that cannot be drawn is marked `NOT DRAWN`.
- What worked: speed, evening light, herringbone that runs through the niche, `design_guide`. What is open stands in TASKS.md under S06.

**First rounds before and after** (looked at by us only): peach creams, plain matte white and two mingled shades are gone or last; gradients have 5 to 7 steps from one series; white tile has a joint one can see; the room stands on oak and not on gray stone. Still weak: the honey beam is loud mustard, rose herringbone is flat, fish scale has 84 narrow cuts on a shower without a niche, a calm spa round has three deep blues. Pictures: `.autopilot/night/first-round-warm-natural-small-shower.jpg`, `first-round-blue-like-the-sea-brass-shower.jpg`.

**Three designs from Riad Tile alone** (`.autopilot/night/riad-*.jpg`): emerald zellige shower (3 problems open), honey squares with white oak (0 problems), coral herringbone fireplace (3 narrow cuts). Graded by nobody.

**The owner's grades, first version against the redone one** (seven designs): green flutes 5 to 7, deep water 7 to 8, white star and cross 8 to 8, green pickets 6 to 8, caramel beam 7 to 8, green to white with a bench 7 to 8, petrol herringbone 7 to 8. Mean 6.7 to 7.9, none lower.

## 2026-12-27, noon: the owner's second round, and what it proves

**The owner graded the 16 pictures of round 2: fifteen 8s and one 7, mean 7.9, against 5.0 in round 1.** "They all look great", without notes, within two minutes. The rules found in round 1 (familiar patterns, one family of color, gradients in many small steps, the niche in the tile of the wall) hold. The grades do not say which of the 16 is better, nor what would make a 9.

- Would the grades of round 1 have foretold round 2? By the kind of design they miss by 2.17 on average, the plain mean by 2.98. Nearer, but both far too low (test `taste`). Not a proof that the program learns: the 16 were made with the first grades in hand.
- The white star and cross tub (8) is a sample on the start page now and had 26 pieces with a part under 1 in. It has none: the start of the pattern was right already, the niche was not. With its middle on the middle of a tile and 12 1/2 x 20 in, nothing narrow is left round it. The same way should clear the other star and cross and fish scale designs: put the middle of the niche on the middle of a tile, then try sizes.

## 2026-12-27, noon: a whole design session by a fresh AI, and what goes with a picked tile

**One fresh AI with only the MCP tools, a kids' bath with a tub, a customer played by us.** First designs after 8 minutes, all six after 12 1/2, a second round 4 minutes later; 254 calls, 5 refused. Its own grades 7 to 9 (the maker of a design is no judge of it). Pictures: `.autopilot/night/session-first-round-of-six-kids-bath.jpg` and `session-second-round-kids-bath.jpg`. No person has judged them.

- The six are really different and none is an invention. No tile the customer had picked was laid as such: the white star was not in the catalog under that name.
- Mended after it: fittings sank into thicker tile (`core/onFace.ts`), a niche in star and cross or scales got slivers (`core/clearNiche.ts`), brass at the outer edges was on the list and drawn as grout, `choices` can put only some designs into one picture (`of`); tub length and tile height were mixed up, a shape was taken for the name of a tile, “I think” counted as sure, and “no gray” still brought gray grouts (`session-reads`, `first-round`).
- Not mended: `move_tile` `center_on` ignores `round_corners` without a word; star and cross on three walls is 1/8 in off at the corners; `centered` with `whole_tile` ends off center unsaid; `check_job` is noisy for shaped tile; a trim of the old thickness stays on a niche sill; white glossy tile has gray pieces in the picture; answers are long (586 KB in all).
- `first_round` was made for the slow part: six starts in 5 to 30 seconds. A first look at its pictures: green and petrol herringbone, green growing into white, white star and cross are strong; two shades of sand, plain matte white and the four-step aqua gradient are weak.

**What goes with a picked tile (`goes_with`).** A blind critic compared its sets for eight picks with those of the older suggestions: 7 of 8 for the new ones (5 of 6 where both used the same tile). Some sets were changed after that and not judged again. Weak: brass always first on caramel, few answers for outdoors, colors marked `~` are guessed.

**Light in realistic pictures.** One blind critic, 16 pairs, before and after: 7 for the new, 3 for the old, 6 the same. What lost was changed afterwards and not shown again. Whites still burn out beside windows.

## 2026-12-27, before noon: the owner's 24 grades, critics measured against them, and 18 pictures made after them

**One person has judged here: the owner, 24 pictures (`.autopilot/grades/`).** Everything else below comes from AIs.

**Do critics come near the owner?** Two fresh critics got the owner's scale with 12 graded pictures as examples (picture, grade, note) and graded the other 12 without knowing the owner's grades; the second critic had the two halves swapped.

| | Mean miss | Too high by | Order (rank correlation) |
|---|---|---|---|
| Critic 1 | 1.17 | 0.67 | 0.77 |
| Critic 2 | 1.04 | -0.04 | 0.64 |
| Both together | 1.10 | | 0.64 |
| The critics of the night, without examples | | about 1.9 | about 0.5 |
| No critic: always the owner's average | 1.22 | | none |
| No critic: the average of the same kind of design (`core/taste.ts`, each picture left out in turn; the plain average done the same way misses by 1.28) | 1.04 | | |

- With examples, critics stop flattering, and their order is of some use. Their number is hardly better than always saying the average. **Use them to put designs in order, not to say that one is good.**
- Give a critic the examples with the owner's own notes, both good and bad ones, and pictures only: no names, no maker's story.
- 24 grades from one person on one morning prove little. The kinds were named after the grades were known, so the 1.04 is flattered.

**Made after the grades** (`.autopilot/night/r2-*.jpg`; grades are the designers' own, nobody else has graded them):

| Design | Own grade | `check_job` |
|---|---|---|
| Shower, navy to cream in one inch mosaic (Keystones), redone | 8 | 0 problems |
| Kitchen, green pickets and white oak (Miramo), redone | 8 | 0 problems |
| Tub, white star and cross with clay grout, white niche (Constellaire Orion), redone | 8 | 26 pieces with a part under 1 in |
| The same in glossy Callisto | 7 | the same 26 |
| Shower with bench, green to white, niche in the wall's tile (Remedy), redone twice | 7.5, 7.5 | 2 narrow floor cuts; blocking for the grab bar |
| Tub, green flutes to the ceiling, one gold line, redone | 7.5 | 6 slivers of 1/8 in in the niche |
| Shower, matte caramel with one beam (Indoterra), redone | 7.5 | 47 pieces under 1 in; glass only drawn |
| Shower, teal herringbone (Mesmerist) / petrol (Remedy), redone | 7.5 / 7 | 2 / 20 narrow |
| Shower, dusk blue to white in small mosaic | 7.5 to 8 | narrow cuts; joints under the maker's |
| Tub, green fish scale | 7.5 | narrow cuts; off by 3/8 in at the niche |
| Shower, rose herringbone / tub, clay star and cross | 7 / 7 | narrow cuts; star and cross off by nearly 3 in at the niche |
| Kitchen, dusty blue zellige | 7 | 0 problems |
| Fireplace, caramel star and cross / powder room, navy fish scale | 7 / 6.5 to 7 | 32 / 2 narrow |
| Entry floor, terracotta herringbone in a frame | 6.5 | 6 narrow; slip rating unknown |

Designers graded their own work, and such grades have run high before. Sixteen of these wait for the owner in `.autopilot/grades/round-2/`.

## 2026-12-27, later in the morning: a farm and Mexico City, the last hour of a dinner party, and cabinets of real wood

Designers and critics were fresh AIs; critics (art director, interior designer, magazine editor) saw pictures only, without names, each in another order. No person has judged any of it. Pictures are in `.autopilot/night/`.

**Three ideas for each of two new wishes**, beauty (10 is what a leading tile studio would publish):

| Wish and design | Critics | Would pay |
|---|---|---|
| Narrow shower, “farm and Mexico City, warm, rhythm, hand made”: green relief tile woven in blocks, one honey niche (Mythology wave crest) | 7.5 / 8 / 8 | with a warmer green, yes, yes |
| The same: ochre upright tile, teal stripes gather to a band with the niche in it (Cotto Revival) | 8 / 8 / 7 | with one change, three times: fewer thin stripes, plain sides, no red-brown floor |
| The same: pink scallops over oxblood flutes (Revalia, Remedy) | 6 / 6 / 6.5 | no, no, with paler grout |
| Kitchen, “last hour of a dinner party”: green flutes in woven blocks (Remedy) | 7.5 / 7.5 / 7 | with one change, three times: darker, glossier green |
| The same: black stars and crosses drawn by copper grout (Constellaire) | 7 / 7 / 6.5 | with one change, three times: a darker bronze joint |
| The same: amber bars on brown (Cru Classe) | 5.5 / 5 / 5 | no, three times: “1970s steakhouse” |

- All three critics called both sets really different ideas, and in both there is one design each of them would pay for. With the white bathroom and the orchard kitchen that is **four wishes in a row**. Most of these yeses come with one change; only the woven green shower was taken as it is, by two of three.
- All three noticed that the woven green came up for both wishes, from two designers who did not know of each other: “shown together, that looks like a habit”. The guide praises that very idea.
- Weak every time: orange blocks with hard edges, joints that shout louder than the tile, narrow cuts at both ends of a backsplash, warmth that lives in the niche alone.
- In the pictures they named a door pull that glows like a lamp (mended afterwards: nearly round now), white window bars on relief tile, dark walls above the hood, oak that turns green in evening light.
- **The three best changed as they had asked, then old against new** (three other critics):

| Design | Old | New | Chosen |
|---|---|---|---|
| Ochre shower: one plain teal band, plain sides, near-black floor | 7.5 / 8 / 7.5 | 6.5 / 6.5 / 6.5 | the old one, three times: its lines gather “like a woven blanket”, the lone band is “pasted on”. Wanted by all: the old one with the new floor |
| Green kitchen: darker glazed tile, herringbone behind the stove (Zellige Neo) | 7 / 7 / 7 | 6 / 6 / 6 | the old one, three times: two patterns on one wall “look like two jobs” |
| Black stars: bronze joint in place of copper | 5 / 5.5 / 5.5 | 6 / 6.5 / 6.5 | the new one, three times; still too much of a restaurant |

  None would be published as it is. The two that lost had changed several things at once; the one that won had changed one. The ochre shower now stands with its lines and the dark floor, 0 problems in `check_job`; **that last version is not graded.**
- Effort: 303 and 264 calls, 11 refused each, 17 and 15.5 minutes. The designers graded themselves 8, 8, 7.5 and 7.5, 7.5, 8: close, except for the amber and the scallops.
- Cabinets are drawn as real wood since this morning; the critics saw the kitchens with it, the designer had worked with flat beige.

## 2026-12-27, morning: a white bathroom, an orchard kitchen, a couple who disagree, and somebody who watched

Designers, client's assistant and critics were fresh AIs; critics saw pictures only, without names, each in another order. No person has judged any of it. Pictures are in `.autopilot/night/`.

**Three ideas for each of two new wishes**, three critics (art director, interior designer, magazine editor), beauty:

| Wish and design | Critics | Would pay |
|---|---|---|
| White bathroom “prove my sister wrong”: white star and cross drawn by copper grout, clay niche and floor (Constellaire) | 7.5 / 8 / 7.5 | yes, yes, with a centered niche |
| White bathroom: one white relief tile in blocks turned by 90°, brass (Mythology wave crest) | 7 / 7.5 / 8 | with smaller blocks, yes, yes |
| White bathroom: pairs of blue-green stripes | 5 / 5 / 5 | no, three times: “locker room” |
| Orchard kitchen: green pickets, lively glaze (Miramo) | 7 / 7 / 6.5 | yes, and twice with warmer, honey pieces in it |
| Orchard kitchen: olive ribbed basketweave (Remedy) | 6.5 / 6.5 / 7 | with one change, three times |
| Orchard kitchen: rust panel behind the range, striped sides | 5 / 5 / 5 | no, and twice with a change: “1970s” |

- All three called both sets really different ideas. The white bathroom is the best set of three so far, and two of its designs could be sold as they are to two critics each. That is two wishes in a row; for the kitchen every critic wanted late summer to be warmer.
- What lifted the two white baths: one idea, one tile, nothing sprinkled. Relief alone or grout alone carries the wall. Both are in the guide now.
- Named most often as weak: grout that stands out too much on a light tile, a niche that cuts through a pattern, stripes at an even step.
- **The kitchen changed as they had asked, and it lost.** No picket in the catalog comes in honey or olive, so the designer took olive herringbone with two shafts of honey tile (Artcrafted Fern, Cotto Revival Pollen Crackle). Three other critics: new 5.5 / 5.5 / 5.5, old 6.5 / 6.5 / 6.5, the old one chosen three times, and all three would now sell it as it is. The honey stood in hard blocks like a bar chart, without a tone between; all three called it the better idea. Wanted: single honey pieces that thicken to one side.
- Effort: 262 and 282 calls, 17 and 10 refused, 16 and 21 minutes. The designers graded themselves 7, 7, 6.5 and 8, 8, 7: close to the critics for the first time.

**A couple who disagree** (she wants a forest at night, he wants it bright; six messages in plain words; fourth AI for this): five carried out in full, the cost with amounts and no prices, because none are in the program. 197 calls (counting 6 lost to the fault below), 6 refused, 18.5 minutes. It corrected itself once (one stud to cut was three) and told the client plainly that it liked its first design better. The critics did not agree: first design 6.5 / 7.5 / 6, last 7 / 6.5 / 7, two of three chose the last. Six small cuts stayed in `check_job`; the client was told of one.

**Somebody who only watched** (45 moments out of 16 minutes of that real run, no other knowledge): told the idea, the tile, the floor that changed and came back, the longer niche and his and her end rightly. Guessed the rest; did not learn which design won. Found broken: a black screen when the AI opened a scratch job, walls bare again while they were composed anew, “moved the tile so that the cuts fall well” over a niche that had doubled, the same planning step six times. All four are mended (tests `steps`, `arrive`, `watch-ui`). Still wanted: an end with both designs and the choice, who asked for a change, before and after, a version of two minutes.

**A slip in the trials:** for less than a minute at 7:21 one of our own edits kept the server from starting, and the client’s assistant and one designer lost some calls by it.

## 2026-12-27, sunrise: the light of Lisbon, a client who changes her mind, a navy fireplace, and brick that looks like brick

Designers and critics were fresh AIs; critics saw pictures only, without names, each in another order. No person has judged any of it. 10 is what the best tile studio would publish. Pictures are in `.autopilot/night/`.

**Three ideas for one new wish** (“our big shower should have the light of Lisbon, no blue and white”; about 250 calls, 8 refused; the designer gave itself 7, 7.5, 7), three critics:

| Design | Beauty | Answers the wish | Would pay |
|---|---|---|---|
| One beam of sun: white at 45° across taupe zellige | 6.5 / 6 / 7 | partly / partly / yes | with a warmer ground, all three |
| Bottle green, fluted, drawn by light | 6.5 / 6.5 / 6.5 | no, three times | one, for another client |
| Honey below, white above | 6 / 6.5 / 5.5 | yes / yes / partly | with a clearer, lighter yellow, all three |

All three called them really different ideas. None was worth paying for as it was. Two chose the honey one, one the beam.

**Changing what the critics had named, then old against new** (three other critics):

| Place | Old | New | Chosen |
|---|---|---|---|
| Beam of sun, taupe against warm caramel (Daltile Nu Bare) | 5 / 5 / 4.5 | 7 / 6.5 / 7 | the new one, three times, clearly |
| Mother's shower, its light tile creamy gray against pure white | 7 / 7.5 / 7 | 6.5 / 7 / 6.5 | the old one, three times: the white turned cold |
| Fireplace, oxblood flutes against navy, matte with glossy peaks | 5.5 / 6.5 / 5.5 | 7 / 6 / 7 | the navy one by two; the third found it patchy. Wanted: less brass |

- All three wanted a warm curb under the beam in place of the gray-looking hexagons. It has one now (a terracotta slab); **that last version is not graded.**
- The warm ground was found with the new search by color. It is in another series, with another tile size.

**A client who changes her mind** (a mother who loves gardens; seven messages in plain words; third AI for this): all seven carried out in about 14 minutes with about 206 calls, 12 refused; the cost was given with what is missing in it. Critics on her first shower (green meadow rising to the bench, honey niche): **7.5 / 7 / 8**, called the best of the seven pictures by two of them; on the last, after “warmer” and “calmer”: 6.5 / 5.5 / 7. So the changes she asked for were made and the design lost by them, and the AI did not say so. Its worst fault: the valve hung 43 1/2 in from the bench and no tool said a word. They do now.

**Brick, joints and lamps in realistic pictures.** 11 pairs, three critics, “which looks more like real tile”:

| Tile | New | Old | No difference |
|---|---|---|---|
| Brick and matte clay (sand in the face, joints no longer black) | 12 | 0 | 0 |
| Petrol zellige by day and evening (softer lamps) | 4 | 2 | 0 |
| Three start-page rooms | 4 | 3 | 2 |
| White zellige (evener shades, softer mirror) | 1 | 5 | 0 |

White tile therefore has its old shades and its crisp mirror back; that was compared by its maker only. The start-page and finish pictures are made anew. Left: a white core in strong evening lamps, thin light lines in white tile on side walls, a window mirrored too evenly.

## 2026-12-27, before sunrise: sun in a dark shower, a kitchen fade that got simpler, a fireplace, and glaze without a gray film

All designers and critics were fresh AIs; the critics saw pictures only, in different orders and without names. No person has judged any of it. 10 is what a leading tile studio would publish. Pictures are in `.autopilot/night/`.

**Three ideas for one new wish** (“small, dark guest bath, no window at the shower; as if the sun had come in; no yellow walls, nothing childish”; about 327 calls, 3 refused; the designer gave itself 6.5, 7.5, 8), three critics, beauty:

| Design | Critics | Would pay |
|---|---|---|
| Shafts of light: white courses at 60° across blush tile | 7 / 5.5 / 6.5 | all three, with another color than pink |
| The open door: a clay-red panel in a white room | 5.5 / 5.5 / 5.5 | with a change, one of them only “maybe” |
| The screen: terracotta star and cross, white above | 6.5 / 7 / 7 | all three, with more white |

All three called the ideas different in composition; two found the second and third close in color. Two chose the shafts, one the screen.

**Changing just what the critics had named, then old against new** (three other critics each time):

| Place | Old | New | Chosen |
|---|---|---|---|
| Shower, blush with rays, against one broad beam on clay | 5.5 / 6.5 / 6.5 | 6 / 5.5 / 5 | the old one by two: the thin rays were missed, the brown was heavy |
| Shower, blush with rays, against clay with rays | 5 / 5 / 4.5 | 6.5 / 6.5 / 6 | the new one, three times; still wanted: a lighter, warmer clay |
| Kitchen, cubes into upright white tile, against a green trellis with finials | 7 / 7 / 7.5 | 5 / 5 / 5.5 | the old one, three times, clearly |
| Kitchen, cubes into upright white tile, against white cubes into the corner | 4.5 / 5 / 4.5 | 6.5 / 7 / 6.5 | the new one, three times, clearly |
| Fireplace, pale tile, against oxblood flutes with a gold line | 4.5 / 5.5 / 5 | 6 / 4.5 / 6.5 | the new one by two; nobody liked the line |
| Fireplace, gold line against none | 4.5 / 4 / 5 | 6 / 5.5 / 6 | the new one, three times; wanted: something to discover, no yellow in the firebox |

- **The same picture got 7 and 4.5 within minutes** (cubes into upright tile), beside a weaker and beside a better one. A single grade says little; only the choice between two does.
- All six critics saw the change from cubes to plain tile as “the tile ran out”. The start page now has the kitchen without it, in one tile, with a somewhat paler grout because all three had asked for it. **The paler grout is not graded.** White grout was tried and taken back: the white tile then looked like bare wall.
- The clay used is a real one with a strong play of shade, so its dark pieces look muddy by lamplight. A paler sand was tried and looked gray.
- Designers still grade themselves 1 to 2.5 points too high.

**Glaze without a gray film.** Strong colors lay under a milky gray in realistic pictures. Two causes, found by switching parts off: hand-made glaze sent back the room twice, and the shower door mirrored the window as a gray sheet. Color strength (C/L) of petrol tile by day on the side wall 0.54 → 0.70, on the back wall 0.33 → 0.50 (without any shine: 0.76 and 0.68). Three critics, 14 pairs each, “which looks more like real tile”: new 22, old 12, no difference 8. They missed small lamp glints in the powder room (three of three) and the faint window on white tile. The setting they saw was the softer one of two; the one kept has more of the glints, and **was not shown to critics**. Still wrong: lamps break into hard shards, thin white lines at tile edges seen at a slant, gray clouds in white tile, a mirrored window too even from tile to tile, brick.

**Text an AI has to read before it starts:** the arguments of all 68 tools 180,994 → 172,412 characters, the descriptions 46,788 (`app/tools/tool-size.ts`). The long sentence about lengths now stands once, in the introduction.

## 2026-12-27, early morning: a cube kitchen, a bar with bass strings, an entry with a frame, and two more wishes

All designers and critics were fresh AIs; the critics saw pictures only, in different orders. No person has judged any of it. 10 is what a leading tile studio would publish. Pictures are in `.autopilot/night/`.

**Three rooms of the start page, new against old**

| Room | Old | New | Chosen |
|---|---|---|---|
| Kitchen: glow behind the range, now cubes that turn white along one sweep and go on as upright tile | 6.5 / 6 / 7 | 8 / 7.5 / 8 | the new one, three times, clearly |
| Whisky bar: seven equal strings, now from fine to bold | 6 / 6 / 6.5 | 7 / 7 / 7.5 | the new one, three times, clearly |
| Entry of stars: scattered pale stars, now an ochre frame | 5.5 / 6 | 7 / 7 | the new one, twice, clearly |

- An earlier kitchen of the same idea, with strays and a crooked edge, split the critics (7 against 6, 5.5 against 7.5). One deliberate sweep without strays, and the second tile laid upright, settled it.
- After the grades the kitchen got one light grout for both tiles, because all three found the change from cube to plain tile abrupt, and the frame of the entry was set at the same distance from all walls. **These last versions are not graded.** The blue cabinets may have helped the new kitchen; one critic said that it wins on tile alone.

**Three ideas for two new wishes** (about 550 calls, 16 refused; the designers gave themselves 6 to 7.5), three critics, beauty:

| Wish | Design | Critics | Would pay |
|---|---|---|---|
| Bath of kids and guests, cheerful, not tiring in five years, no primary colors | Gingham in green on all three walls | 6.5 / 7 / 7.5 | all three, two with a change |
| | Scallops in coral with a hem | 7 / 7 / 6.5 | all three, with a change |
| | Dots in one line | 7.5 / 5.5 / 6 | all three, two with a change |
| Chimney wall: his desert, her Scandinavia, no restaurant, no grey stone | Clay brick, direction turned over the opening | 6 / 6.5 / 6.5 | two, with a paler clay |
| | Ribbed sand with clay bands | 5 / 4.5 / 5.5 | one, with a change |
| | White and clay parted by one dune line | 7.5 / 5.5 / 7 | all three, with a change |

The ideas for the bath were called different by all three, those for the chimney only partly: two of the three were warm blocks. **Second round of the gingham** (check up to just over the niche, a white row, one solid row, white above): 7 / 7 / 7, answers the wish 8.5 / 8.5 / 8.5, all three would pay with one change: a quieter floor (two) or a plain niche (one). Both were then made, and three other critics gave it 7 / 7 / 7 and 8 / 8.5 / 8 (beauty and wish): the floor was praised, but the plain niche now reads as a hole (wanted: a green frame or a green back). All three would pay, again with one change.

**Second round of the chimney wall**, by another designer who had read the critique: pale tile that lies flat beside the fire and stands upright over it, exactly as wide as the opening, clay only in the firebox and a long low hearth. 7 / 7 / 7, answers the wish 8.5 / 7.5 / 8.5, chosen clearly by all three over the dune line (which the same three gave 6 / 4.5 / 5.5). All three would pay with one change, each about the clay or a livelier glaze. Its weakness for all: safe.

What the critics said most: edges and changes from one tile to the next let a design down more than its colors; a pattern that covers everything needs a place to rest; lines of one weight look plotted.

## 2026-12-27, end of the night: a second round for three places, three ideas for two more wishes, lamp light in glaze, and seven first sentences

All designers and critics were fresh AIs with only the MCP tools and the guide. No person has judged any of it. 10 is what a leading tile studio would publish. Pictures are in `.autopilot/night/`.

**Three ideas for two new wishes** (369 calls, 14 refused; the designer gave itself 7 to 8.5), three critics, beauty:

| Wish | Design | Critics | Would pay |
|---|---|---|---|
| Bathtub wall, old library and jazz | Lines of a record | 6 / 5 / 5 | |
| | **Green fluted library wall, one gold line** | 7.5 / 8 / 7 | all three |
| | Bookcase | 5.5 / 6 / 6 | |
| Kitchen wall, Mexico without cliché, no grey | **Ikat, like a woven shawl** | 6.5 / 7 / 7 | all three, with a change |
| | Cochineal red | 6 / 7 / 6 | |
| | Black and green herringbone | 6 / 6 / 6 | |

All three critics called the ideas really different, for both wishes.

**Large shower, patio, shop floor.** First designs (249 calls, 16 refused), then a second round by another designer who had read the critique, then old and new side by side in unknown order. Beauty / answers the wish, two critics for each round:

| Place | First design, alone | First, side by side | Second round, side by side | Chosen |
|---|---|---|---|---|
| Large shower, “the hour after sunset” | 6.5 / 7.5, 6.5 / 7.5 | 7 / 7, 8 / 8 | 5 / 5, 5 / 5 | the first, twice, clearly |
| Patio, light of the bedroom window | 5.5 / 6, 5 / 6 | 6 / 7, 6 / 6 | 7 / 8, 7 / 7 | the second, twice, slightly |
| Floor of a bread and coffee shop | 6.5 / 7.5, 7 / 8 | 6 / 6, 7.5 / 7.5 | 8 / 8, 5.5 / 6.5 | one each, clearly |

- The new shower lost the glaze that varies and took loud purple and red to get tones between. The shop's woven cloth split the critics: “belongs to this shop alone” and “jagged, gear-like”. Both found its letters too thin.
- The same design got up to 1.5 points more or less from another critic, so a difference of one point says little; which of two is chosen says more.

**Two rooms of the start page.** Two whole redesigns of the powder room and the kitchen of cubes got 3 to 5.5 against 7.5 for the old ones, and were thrown away. Then only the one change the critic had asked for: the powder room, with shorter lines in an arch round the mirror, got **8 against 5.5** and stays; the kitchen, with a frayed dark edge, got 6.5 against 7, so the old one was put back.

**What to learn from it:** of seven reworked designs two won (one clearly, one slightly), one split the critics and four lost. The one clear win was a single change to a design that was good already; none of the three with new tile or a new figure from the start won clearly. Always lay old and new side by side, and keep the old one when it wins.

**Lamp light in glaze.** 18 pairs in unknown order: the new picture was chosen in 18 of 18 (10 clear, 8 slight). Glossy tile by evening 6.5, brick 6, their weaker sides 4.5 and 3.5. What is left is in `.autopilot/TASKS.md`.

**Seven sentences of `TRY-IT.md`,** one after the other (powder room like a jazz bar, warmer, less busy, floor, cost, what to check, go back): 70 calls, 5 refused. Six were done. The cost could not be given, because no price is in the program, and the AI said so. It found a basin that was put outside the room, a total of $0.00 where nothing had a price, and a list of versions that did not say what had changed; all three are mended (test `asked-plainly`).

## 2026-12-27, second half of the night: six rooms for the start page, three ideas for a wish, glaze, and Compose by a fresh user

All critics and users were fresh AIs. No person has judged any of it. 10 is what a leading tile studio would publish.

**Six rooms from real tile** (`app/samples/steps/`, made by MCP steps only). Each round was graded by a different critic, so the rounds can be compared only roughly.

| Room | First | Second | Third | What the last critic wants |
|---|---|---|---|---|
| Petrol herringbone shower | 7 | 7.5 | 8 | a floor of small tile related to the walls |
| Whisky bar, golden strings | 5 | 7.5 | 7 | one or two bold strings, the rest finer |
| Tree ring tub | 5 | 6 | 7 | smaller hexagons, stronger light and dark |
| Entry of stars | 4 | 7 | 7 | the pale stars look like dots: gather or drop them |
| Glow kitchen | 5 | 6.5 | 6 | a tone between, a feathered edge |
| Powder room | 7 | 6.5 | 4 | “striped wallpaper”; three colors fight |
| Mean | 5.5 | 6.8 | 6.5 | |

After the third round the powder room got fewer lines (every fourth column) and dark green walls in place of oxblood; **this last version is not graded**. The curb top of the shower was laid with floor tile, because the wall tile may not be stepped on. A figure in the middle of a wall like a target scored low each time (tub, entry, kitchen); lines that run off the edge, and the order of the tile itself (the faces of a cube, the courses of a stack), scored higher.

**Three ideas for one wish.** One fresh AI designer, two wishes, three designs each, 489 calls (17 refused), one critic. Beauty / answers the wish:

| Wish | Design | Critic | Its maker | `check_job` |
|---|---|---|---|---|
| Small shower, the sea, not kitschy | Sea chart, lines in 1 in hexagons | 5 / 5 | 8.5 | 4 problems |
| | Waist-deep, white over deep green-blue | 7 / 7 | 9 | 2 |
| | Moon path, white dashes on dark water | 7 / 8 | 8.5 | 2 |
| Kitchen wall, warm, a little Japanese, a little quilt | Hexagon rings on indigo | 3 / 2 | 7.5 | 1 |
| | Arrow feathers in herringbone | 5 / 6 | 8 | 0 |
| | Clamshells of fans | 7 / 6 | 7.5 | 1 |

The ideas are really different from each other; none is “publishable yet”. A designer grades its own work 0.5 to 4.5 points higher than a critic does: own grades are worth little. It missed the word “warm” twice.

**Glaze.** 14 pairs before and after, order unknown to the critic: the new one was chosen in 10 of 10 pairs with a difference between hand-made or matte tile (5 clear, 5 slight), and in none of the 4 pairs of machine-made white tile, which should look the same, was there a difference. By day hand-made tile now gets 6 to 8. By evening 5 to 6: a few hard white spots and no soft glow. **Brickwork stays wrong (3): no reflection, and it reads as wood.**

**Compose by a fresh user on screen**, who did not know the program: a composed shower kept after 5 presses on a large screen and 5 on a phone; for a person an estimated 90 and 110 seconds (reading and pressing, not measured with a person). The night before it was 17 steps and 5 to 7 minutes. Stumbles are in `.autopilot/TASKS.md`; the light and dark looks were seen by their maker only.

## 2026-12-27, night: the whole room from one wall, and five wishes with and without the guide

All critics were fresh AIs who saw only pictures and wishes, not which way a picture was made. No person has judged any of it.

**The rest of the room (`carry_idea`).** Four walls (water, soot, moons, a plain herringbone), each finished once with `carry_idea` and once with the usual suggestion. One critic took the carried room 4 of 4 times: 6.5 to 6, 6 to 4, 5.5 to 3.5, 7 to 5. The pictures showed walls, niche and shower floor; the floor of the room and the curb were out of the frame. The critic found the floors much alike and the grout pinkish; both were changed afterwards and not graded again.

**The guide (`docs/DESIGNING.md`).** The same five wishes to two fresh AIs with the MCP tools, one with the guide and one without, graded by two critics (10 is what a leading tile studio would publish).

| Wish | With guide | Without |
|---|---|---|
| Small shower, like standing under trees | 5.5 / 7.5 | 7 / 6.5 |
| Kitchen wall | 6 / 6 | 7 / 6.5 |
| Powder room | 7.5 / 7.5 | 7 / 7 |
| Fireplace | 6.5 / 5.5 | 4.5 / 6.5 |
| Entry floor | 7.5 / 7.5 | 6.5 / 7 |
| Mean | 6.7 | 6.55 |

The room with the guide was preferred in 6 of 10 pairs. That is chance: **the first guide made no measurable difference.** Nothing reached 8. It was written anew from the reasons below; the new one is not measured yet.

What the critics say keeps a design from a 9:

| Limit | What came of it |
|---|---|
| Hood, mirror, niche or door rail lands on the best place of the design | first rule of the new guide |
| Tones scattered by chance: camouflage, specks, tiles that look like repairs | “Draw it, do not sprinkle it”; an error in `pow` that spoiled even figures was mended |
| Floor, hearth, curb and metal are an afterthought | `carry_idea`, made the same night, not in the hands of these designers |
| Tile that stops in the middle of a wall or short of the counter, slivers, a hearth narrower than the breast | in the guide; `move_tile` with `center_on` |
| Always a fade from dark to light | three of the six recipes were fades; two were replaced by a weave, lines and a star |

Mended in the tools from what the designers wrote: even whole powers of negative numbers, an answer that hid that another tile was laid than asked for, colors of a series by lightness, the middle tile named, descriptions of arguments. Not mended is listed in `.autopilot/TASKS.md`.

**Two more places with the new guide.** A fresh AI designed a tub wall (rings of an old tree, one of them gold) and a bar (a plucked string in gold pennies on black). Two critics, who also saw the entry floor and a fireplace from above without being told: tub 7.5 and 6.5, bar 7 and 7, entry floor 7.5 and 7.5, fireplace 5 and 5. So the ideas became bolder, and the ceiling did not move: 7.5. What they ask for next: the niche in the center of the rings or elsewhere, one great wave and not three alike, slopes that do not step and clot, a shelf that does not cut the figure.

**Changes of mind.** A fresh AI got four messages of a designer one after the other (a shower like the inside of a shell; warmer and less busy; niche to the right and lower, floor to match; what does it cost, what to watch out for). 111 calls, 11 refused. It kept the idea through all changes, worked out that the niche had to become narrower to move a full foot, told that no price is known in place of guessing one, and left 0 problems in `check_job`. Not graded by a critic. Once it looked into the program’s source after a refused call, so it was not driven by the tools alone. Refusals came mostly from nested arguments that the list of tools did not show to this client. Mended after it: wall-only tile no longer goes on a curb (`carry_idea`), and a niche that is composed already stays.

**Compose this wall, by a fresh user on screen.** A made-up contractor who had not seen the program made a composed shower in about 5 to 6 minutes on a large screen (17 steps) and 6 to 7 on a phone; the aim is three. Mended the same night: bare walls beside the first one are offered and laid with it, the pictures of tile stay in their places when one is chosen, and **Choose tile** can be read while its list is open. Not mended: no warning about narrow cuts at the corners on **Keep**; on a phone the walls and buttons lie below the fold and the 3D picture is very low while composing. The new way was not timed again.

## 2026-12-26: how good can a design from real tile get

The owner's question, with five websites as the measure. Five installations by the session itself, with `compose` and catalog tile only, in one to three rounds each. Judged by its own maker from realistic pictures; the owner has not judged them. Records: `.autopilot/trials/2026-12-26-ceiling/`.

| Installation | Tile | Own judgment |
|---|---|---|
| Shower, petrol to chalk round three walls | Marazzi Zellige Neo 3 x 12, upright, half offset | good from the second round; the first was blocky because the rows lined up. Its 65 in opening is wider than the ready door that was picked |
| Kitchen, a dark glow behind the range | Daltile Color Wheel Retro cubes 2 x 3 | the strongest; near the best example of the owner's links |
| Fireplace, soot fading to bone | Daltile Color Wheel Linear 2 x 8, matte | dramatic in the third round; two louder ideas before it failed |
| Shower, sea into pale sky | Daltile Miramo fans | pretty and safe; the first was a postcard beach |
| Entry floor, terracotta to white in a dark frame | Marazzi Moroccan Concrete hexagon | fair; the tile is large for a picture |

What holds it back: 292 of 1,433 tiles cannot be drawn in their arrangement (Marazzi's stars and crosses among them), and patterned tile is drawn without its pattern.

**Correction the same evening.** The colors above came from names and were partly wrong: Daltile's Reef and Horizon are deep greens, Galaxy a clear blue, Marazzi's Turchese a pale sage. After the average colors were read from the makers' pictures, four were designed again (`true-colors.jpg`). The kitchen and the fireplace held up; both showers became greener and more muted, and the ones shown first cannot be built from that tile.

## 2026-12-26, evening: a courtyard shower from plain words, in real Claude Code

The first time the tools were used inside Claude itself: Claude Code 2.1.357 with Opus 5.6, only Tile's tools, a designer's written wishes (60 x 36 x 96 in, "an old Mediterranean courtyard in the early morning", one thing
to stop and look at, a niche, a footrest), then six changes of mind in one message. Not graded by a fresh critic; checked by the session that ran it. The owner has not judged it.

| | First design | Changes of mind |
|---|---|---|
| Calls | 144 | 115 |
| Refused | 8 | 2 |
| Time | 9 min 26 s | 5 min 15 s |
| Text the tools sent back | 351,000 characters, 144,000 of it from 43 calls of `find_products` | not measured |

What went well: a quiet design that fits the wishes (matte bone tile, an olive branch in a stone arch), all changes carried out, version 1 kept beside version 2, and no price made up when the client asked for one. It named the
risks itself: assumed sizes, the arch needs a shop and a test piece, three pieces 1/50 in too big, a floor tile whose maker does not name shower floors.

| Fault | State |
|---|---|
| A shower that is drawn cannot be made shallower, wider or higher through MCP; only a scanned one can (`renovation`, `tape`). The AI removed all 19 surfaces and built the shower again, went back with `undo`, then worked out the corners and places of ten surfaces by itself and typed them in with `edit_job`. The sizes came out right (31 1/2 in inside, 36 in with the curb), but nothing in the app made sure of it, and it did not tell the user | mended the same evening: `resize_space`, one call. On the shower of this trial it gives the corners the AI had worked out, and `check_job` finds nothing new (`resize`, `resize-mcp`, `resize-ui`). In the second run below the AI took it by itself |
| The sides of a surface that can take trim can only be learned from an error: it asked for side 99 twice, and for a thing called "none", to be told what there is | mended: `read_job` with `sides/<surface>` (`trial-faults-mcp`) |
| `look` with `compare` refuses a bare wall, so a tile had to be laid before tiles could be compared (twice) | mended (`trial-faults-mcp`) |
| `stone_art` does not take a tile or stone of the job in a new drawing: it has to be drawn in stand-in stones and changed in a second call, and the drawing was made anew three times | mended: ids of the job’s tile and stone (`trial-faults`) |
| Moving a niche to another wall means taking it out and putting it in again, with trim, sill and valve by hand | mended: `put_in_wall` with `to_wall` (`niche-moves`); not on screen yet |
| Three pieces that are 1/50 in too big for their tile stay a PROBLEM in both versions, and the AI found no way to mend them | mended: a slightly wider joint, or a drawing a little smaller, with `put_right` `pieces` (`trial-faults`) |
| Somebody who watches sees the changes, but not what is being done or why; the window stays on the surface that was chosen (an empty slope of the floor while the walls were tiled) | open |
| The live 3D view shows the walls greyer than the realistic picture does, seen by eye | mostly mended, by measure beside pictures of four showers: the light that walls throw back has the color of their tile (`roomTint`). Beige tile is most of the way to the warmth of the picture; more of it turned white paint peach |

### The same two briefs again, late the same evening

A new Claude Code session with only the tools and nothing of the first run, after the mends above. One run of each, and the designs are not the same, so the numbers show a direction and no more.

| | First design, before | now | Changes of mind, before | now |
|---|---|---|---|---|
| Calls | 144 | 78 | 115 | 58 |
| Refused | 8 | 0 | 2 | 1 |
| Time | 9 min 26 s | 4 min 28 s | 5 min 15 s | 3 min 36 s |
| Text the tools sent back | 351,000 characters | 198,000 | 197,000 | 122,000 |

It resized the shower with one call of `resize_space` (`depth_with_curb`), took the niche to the other wall with `to_wall` (refused once, because the valve was in the way, then right), and compared four tiles on the bare wall. `sides/` and `put_right` `pieces` were not called for. The owner has not judged it.

| Left over | State |
|---|---|
| One stem of the branch does not fit in a 12 x 12 of the walnut travertine it was changed to: a real misfit, told to the user, but left in the job | open: nothing offers a larger tile of the same stone, or a cut through the stem |
| `buying_list` says one piece of the cream marble is too big for its 12 x 24, `check_job` does not | open |
| Asked for the cost, it did not call `rough_price`; it gave its own ballpark and said that it was one | open |
| Its first comparison of tiles in 3D came out strongly orange: a first form of `roomTint`, tried only on rooms with lamps, also tinted plain daylight | mended after the run, measured with and without lamps; the trial was not run again |
| A new job without lamps is much brighter in 3D than in the picture (wall tile 240 of 255 against 198), so pale tiles are hard to tell apart; it was so before | open |
| It told the user that `presentation.pdf` may still hold pictures of the earlier version | open: not looked into |

## 2026-12-26: the restroom of a small café and a laundry, through the MCP tools

By an AI that had only the tools: a restroom of 8 x 11 1/2 ft with tiled walls, cove base and a floor drain, and a laundry with painted walls. Held by `cafe-base` and `cafe-drain`.

| Fault | State |
|---|---|
| Cove base was counted along with the wall tile behind it | mended: 1500 tiles became 1350 |
| `build_up` put cement grout in place of the epoxy that was chosen | mended |
| No base for painted walls, and no piece for outside corners | mended: `wall_base` |
| A drain in a dry floor had no fall, bed, drain or warning | mended: `floor_drain`, with depths and what the 2010 ADA Standards allow |
| The papers said "slope the shower floor" where there is no shower | mended |
| Order of setting for walls that have only base | mended: after the floor |
| 3D drew a painted baseboard in front of the tile base | mended |
| A corner boxed out looks like an open low box in 3D, and the first view can stand outside the room before a blank wall | open |
| The floor is flat in 3D and the cove has no curve; no labor by the foot for base; no toilet partitions or urinals; floor drains of one maker only; no screen for either | open |

## 2026-12-26: fixtures as photographs

The critics of the pictures below had named floating fixtures, plastic porcelain and metal, wrong wood grain, glass as green lines, and an empty window. All five were worked on. The maker compared before and after on the same views; no fresh critic has looked yet. Open: faint shade under things and glass that is mostly edges in realistic pictures, slightly gray porcelain and small bright dots on the window sash in the live view, the plain apron of the tub; not looked at: evening, houses, patios.

## 2026-12-26: a rough price on the phone, by a fresh critic as a contractor

Read the sums, tried about 20 jobs and looked at the pictures of the screen. What such jobs sell for was the critic's judgment, not a source.

| What fell short | State |
|---|---|
| One-off lines kept from an old job (rotten subfloor, an electrician) went into every price: a backsplash went from $750 to $2,400 | mended: only work that belongs to every job of the kind, the rest is named as not in it |
| "12" for a floor meant 12 inches | mended: a bare small number is feet, sizes read as 10' |
| Steps had one tread too few, and nothing said what is left out | mended; a rate by the step: open |
| One tear-out sum whatever comes out | mended: once for each space that is ticked, and the message names them; one sum for a backsplash and a kitchen alike: open |
| The rate of a past shower was put on shower and floor together | mended: no comparison over spaces of several kinds; past jobs that may hold glass say so |
| The glass sum took a share of the surprises and lifted a small job over the minimum | mended |
| A rate once typed could not be changed there; missing numbers stood in two places | mended |
| One tile price for all spaces, though a floor and a shower differ | mended: a price of its own for each space |

## 2026-12-26: realistic pictures, before and after, by a fresh critic

Eight pairs in mixed order under neutral names: the new one was preferred eight times (5 clear, 3 slight), mostly for upright lines, cleaner white and no window glare on the shower glass. Mended: leaning walls, yellow cast, dim rooms, glare on glass. Softened: the dark line where wall tile ends (the mortar side in shade). After the critic had looked, daylight was made less blue beside lamps; nobody but the maker has judged that. Tried and dropped: waves in paint, which could not be seen.
Open, worst first: weak contact shadows under tub, vanity and toilet, which seem to float; toilet, tub and steel look like plastic; wood grain runs the same way across doors and frames; glass shows only as green lines; stiff towels, repeated bottles, nothing to see through the window. Very dark shower floors lose their pattern.

## 2026-12-26: a fireplace and a shower in large panels, through the MCP tools

By an AI that had only the tools: a 9 x 9 ft fireplace in Daltile Panoramic Statuario, and an alcove shower of 60 x 36 x 96 in in Panoramic Calacatta with a black mosaic floor. Both reach the package with 0 problems. Most of what was mended is held by `panels-trial`.

| Fault | State |
|---|---|
| The firebox stood 12 in from the left when no place was given, unsaid | mended: in the middle, and said |
| A wall higher than the panel: told to end the tile at panel height, with no way to do it; the strip on top cost 2 to 3 more panels | mended: `top: "one_panel"`, and a button on screen |
| 2 1/2 in legs of panel beside the firebox without a warning; a seam over its middle counted as a problem | mended |
| Notch on the panel sheet up to 5/8 in too large; a square valve hole called round; a 5/16 in sliver at the side of a niche | mended |
| "Order both faces" where nothing is mirrored; no count of face A and B; two places of a running vein cut from one panel | mended |
| "5 tiles = 5 boxes" for panels sold singly | mended: pieces |
| Matched veins missing in the flat drawing; words printed across a cut-out | mended |
| `build_up` called corners decided and left two open; curb top and niche sill then got a second strip of 11/32 in; curb pieces halved | mended |
| Black fixtures, but the drain grate stayed steel, unsaid | mended: said, with the call that changes it |
| The same tile laid later took the grout of another; square mosaic laid in running bond; `move_tile` with `fewest` made it worse | mended |
| The saw list, wall sheets and labels treated panels as tile, with numbers that clashed with the panel sheet | mended: panels have their own numbers everywhere |
| Two panel products in one job would both start at 1-1; `surfaces: walls` leaves curb top and niche sill bare, which only `check_job` says; no veined panel longer than 94 1/2 in in the catalog; Statuario grayer in the flat drawing than in 3D | open |

## 2026-12-26: irises and magnolias drawn again, by two fresh critics

Old and new were shown in mixed pairs. The first attempt lost four of five: white rims looked like shells stuck behind the petals, a green sheath sat where the front petal belongs, and new magnolias with more leaves (5.5, 6) lost to the old ones (7.5, 8).
The second attempt kept the old magnolias and changed only what lies between them, and calmed the irises: ruffled falls, a turned rim in quiet stone, two sizes, one beard.

| Wall | Old | New | The second critic would show |
|---|---|---|---|
| Iris 60 x 60 | 5.5 | 7 | new |
| Iris 60 x 96 | 6 | 7 | new |
| Iris 96 x 48 | 6 | 7 | new, narrowly |
| Magnolia 60 x 60 | 6.5 | 7.5 | new |
| Magnolia 60 x 96 | 7 | 6.5 | old, narrowly |
| Magnolia 96 x 48 | 6 | 7.5 | new |

After that, only an arc that parted the longest iris petals was taken out; no critic has seen this last change. Still asked for: no brown ground left over, leaves that are neither shards nor strips, more layers in a flower, a beard stone that does not look like paint. Learned: more leaves do not help, whole flowers that read at once do.

## 2026-12-26: the calendar of all jobs, used as a contractor with several jobs

By an AI with the app in a browser and the tools. Twelve faults, all mended the same day; those marked "test" are held by `calendar`, `calendar-ui` or `calendar-mcp`. Nobody has looked again since.

| Fault | Now |
|---|---|
| It offered to move a job on which work had begun | such a job stays, in MCP too (test) |
| January without its year | the year is said when it is not this one; MCP adds the date in numbers (test) |
| "First free day" moved the job at once, before the client was asked | shows up to three free days to choose from, `ask` in MCP (test) |
| What was done, and Undo, were out of sight on a small screen | a bar at the bottom, always in sight |
| A clash of two jobs ran on over days on which one only dried | each stretch by itself |
| Undo of a day off also put back the number of crews | only the day off (test) |
| After a day off nobody said which job ends later | named, with the old and the new day (test) |
| The phone got a moved job twice | the same entries move (test; not tried on a phone) |
| Drying and "not agreed to yet" looked the same | hatched and dashed |
| A week without work was laid out wrong | mended |
| Hard by keyboard: 42 stops, Esc in a date box closed everything | one stop, arrows, back to where one came from (test) |
| A job changed its color when it was moved; finished jobs could be moved in MCP; days off could be years long | mended (the last two: MCP refuses) |

## 2026-12-26: tile patterns drawn with wet glaze, old against new, by a fresh critic

Seven patterns redrawn in two or three tones of one glaze (`core/tilePaint.ts`), shown as pairs without saying which was new, 8 x 6 tiles with grout.

| Pattern | Old | New | Now in the app |
|---|---|---|---|
| Canal posy | 7.5 | 6.5 | old: its rings and corner leaves hold the wall together |
| Olive trail | 6.5 | 6 | old; in both every branch runs the same way, so the wall reads as slanted stripes |
| Tulip rounds | 7.5 | 6 | old: the navy and gold round reads across a room |
| Garden walk | 5.5 | 6.5 | new, still second choice |
| Lemon grove | 7.5 | 7 | old |
| Canal carnation | 7.5 | 6 | old |
| Sunflower court | 6.5 | 7 | old; the new one reads at once as a sunflower, but the tips of its petals look chewed |

**So more tones inside a stroke do not make a pattern better.** What counts on a wall is a clear order from large to small, a firm frame and dark against light. The maker graded the new ones 7 to 8.5. The other drawings are kept in `.autopilot/tmp/patterns/`.

## 2026-12-26: five murals for painted tile, and a wall of irises in stone, by two fresh critics

The first critic saw the first drawing of the murals. All five were then drawn again, and a second critic saw old and new side by side without knowing which was which. **It chose the new one all six times.** Their maker had graded the first round 7.5 to 8.5 and the second 7.5 to 8.5.

| Mural | First drawing, first critic | First, second critic | New, second critic | Worst fault of the new one |
|---|---|---|---|---|
| Hill country | 5.5 | 4 | 7 (tall: 7) | the crown is cut off at the top and right; one star of leaves again and again; in the tall one the tree's shadow lies hard across the river |
| Koi | 7 | 5 | 8 | the gold koi's tail was a thin stick: mended after the grade |
| Wisteria | 7 | 6 | 7 | florets read as leaves or feathers; the green bird is stiff |
| Jar of flowers | 7 | 6 | 8 | the white ruffled flowers melt into one |
| Kitchen garden | 7.5 | 6 | 7 | two half figs crowd the lower right corner |

| Stone wall, against the owner's pictures | Grade | Worst fault |
|---|---|---|
| Bearded irises, 60 x 60 in | 7 | petals are big, plain, rounded lobes without a ruffle or an inner cut |
| Bearded irises, 60 x 96 in and three color ways | 8 | two or three poses of nearly one size: a tall wall starts to look stamped |
| Magnolias, 60 x 60 in | 5 (7.5 from an earlier critic) | the ground is leftover shapes, neither leaf nor branch; pale back petals melt into it |

The irises now open the library, as the critic would have it, and the night callas went back among the others. For the next flowers: the owner's pictures get their richness from many ruffled petals round a tight center, ours have too few pieces to a flower and edges that are too smooth. The fault that comes back everywhere is **one element stamped until it shows**: leaf stars, open flowers, wisteria cones, iris poses.
## 2026-12-26: a raised patio with a seat wall and steps, through the MCP tools

By an AI that had only the tools: 20 x 16 ft of concrete, 2 % fall, a seat wall with a cap, two steps, brick house. "Mended" is held by a test (`patio-wall`, `yard`, `stairs`, `suggest`, `doorways`, `patio-house-ui`, `outdoor-search`).

| Finding | State |
|---|---|
| The seat wall put the whole patio indoors, on a wood floor with white walls, and the checks for outdoors passed it by | mended: a low wall on an outdoor floor is outdoors |
| A wall could not stand on a floor that falls | mended: it stands level, the floor tile ends at it, and its height is told at both ends |
| Steps had to be placed by numbers worked out by hand, and came out 3 3/8 in wrong | mended: `add_space` with `in` leads steps up to a side of the floor |
| The patio's own tile was left out of the last step; along a fall the last rise runs from about 5 3/4 to 7 1/4 in and nobody was told | mended, `check_job` tells it |
| With steps at the side the house stood on top of them, and its door was not where the doorway is drawn | mended |
| The cap floated in the air; the house was always the same | mended: a plastered wall under it; siding, brick, stucco or stone in a color |
| `suggest_designs` offered shower designs for a patio with a capped wall, and 12 in tile on a 14 in tread with strips under 1 in | mended; such tile only ranks lower |
| "Outdoor paver" found nothing or mosaics for indoors | mended: "outdoor" means what the maker says. None of the 14 Daltile 2 cm pavers in the catalog has a slip number; the answer says so |
| No stone cap or coping rated for outdoors in the catalog | open |
| The open outer edges of the patio are not listed as needing trim; the top nosing of side steps is counted but not drawn; nothing is said about frost | open edges are now named as not counted, and the nosing is counted only as wide as the steps (2026-12-27, `counts-14`); at a falling side it is still not drawn; frost open |

The brief itself did not fit: an 18 ft wall and 6 ft steps cannot share a front of 20 ft. It was built with the steps at the side, and with steps in front and a shorter wall.

## 2026-12-26: the same design cut from stone and printed on tile, side by side

By an AI that saw four pairs of pictures and was not told which side is which. It found the printed one each time, by the grid of its joints. 7 is "I would show it to a client".

| Design | Cut | Printed | What it said of the printed one |
|---|---|---|---|
| Magnolia wall | 7 | 5 | the grid cuts across petals; narrow strips at both sides; glare looks like faded ink |
| Blue vine floor | 7 | 6 | discreet, but like graph paper over the art; half rows at top and bottom |
| Twelve-point star floor | 6 | 4 | the grid ignores the pattern; joints of the cut border are printed too, so two systems of joints meet |
| Floral border | 6 | 5 | grey and white joints compete; the tile does not follow the repeat of the flowers |

Done before it looked: the grout between printed tiles is the one that shows least. Done after: no tile at an edge is narrower than half where that can be helped (test `printed`). Not shown to a critic again. Open: the printed border without the joints of its cut pieces, a tile that divides the repeat of the drawing, and the end of a baseboard beside a tiled surface, which is too dark in pictures. Of all eight: too flat, too little edge and sheen. So the printed ones are **not yet good enough to show**.

## 2026-12-26: patterns for painted and printed tile, two fresh critics

By an AI that saw only the five contact sheets. 7 is "I would show it to a client". 23 fields and 3 borders.

| Grade | Patterns |
|---|---|
| 7.5 | Star and cross; chain border |
| 7 | Sunflower court, Porch star, Veranda rings, Lemon grove, Canal posy, Alcove lantern |
| 6.5 | Canal carnation, Medina star, Mission tulip, Patio rosette, Fern lattice, Ginkgo fall, Leaf lens, Ribbon run |
| 6 | Tulip rounds, Chapel cross; canal border |
| 5 to 5.5 | Cloister scroll, Half-moon, Palace strap, Olive trail, Fan court; garland border |
| 4 | Garden walk |

No line that misses its neighbor at a joint was seen, and no copy of a product.

The seven weakest were then drawn anew (Palace strap, Fan court, Garden walk, Half-moon, Cloister scroll, Olive trail, garland border) and six others corrected (Medina star, Chapel cross, Porch star, Tulip rounds, Lemon grove, canal border). A second fresh critic, who did not know the first grades:

| Grade | Patterns |
|---|---|
| 7.5 | Star and cross, Porch star, Sunflower court; chain border |
| 7 | Canal posy, Lemon grove, Veranda rings, Alcove lantern, Palace strap, Canal carnation, Chapel cross; garland border |
| 6.5 | Medina star, Mission tulip, Patio rosette; canal border |
| 6 | Tulip rounds, Olive trail, Fern lattice, Ginkgo fall, Leaf lens, Fan court |
| 5.5 | Cloister scroll, Garden walk, Ribbon run |
| 4.5 | Half-moon |

Later the same day most were drawn anew with a brush of uneven width, and four got several drawings that change from tile to tile. A third fresh critic gave 17 of 23 fields and all three borders 7 or more; the six below were changed again, and a fourth, who knew none of the grades, saw the 23 fields (first drawing of each, no borders):

| Grade | Patterns |
|---|---|
| 8 | Star and cross, Palace strapwork, Leaf lens, Alcove lantern |
| 7 | Patio rosette, Fan court, Veranda rings, Cloister wreath, Lemon grove, Porch star, Tulip rounds, Medina star, Chapel cross, Ribbon run, Canal posy, Olive trail |
| 6 | Sunflower court, Mission tulip, Fern lattice, Canal carnation |
| 5 | Ginkgo fall, Garden walk, Half moon |

So 16, not the twenty that are wanted. No copy of a product was seen. What it said would help most: Half moon, join the halves into full circles; Garden walk, more than one flower and a vine that flows; Ginkgo fall, no leaf at the same place on every joint; Canal carnation, a calmer vine and a flower that is no cog; Sunflower court, link the flowers; Mission tulip, more contrast of leaf and ground; Fern lattice, calmer edges. Of all florals: line and fill are too even to look painted.

In the evening session a fresh critic (the fifth) gave 14 of 23; nine were then drawn anew and 17 got a second tone, as pooled glaze. A sixth, who knew none of this, saw all 23 on a wall:

| Grade | Patterns |
|---|---|
| 8 | Sunflower court, Canal carnation, Lemon grove, Patio rosette |
| 7 | Tulip rounds, Porch star, Veranda rings, Canal posy, Star and cross, Alcove lantern, Fern lattice, Leaf lens, Palace strapwork |
| 6 | Cloister wreath, Medina star, Mission tulip, Half moon, Chapel cross, Olive trail, Garden walk, Ribbon run, Fan court |
| 4 | Ginkgo fall |

So **13, no better than before**: patterns nobody touched moved a grade or two between critics, so one critic's 6 and 7 are the same thing. Seven fields had 7 or more from both of the last two critics and were not redrawn between them, and are the safe ones to show: Sunflower court, Canal carnation, Lemon grove, Patio rosette, Star and cross, Leaf lens, Palace strapwork. Both say the same of the whole: good print, not brushwork. It named one change for each weak one: Cloister wreath, a second tone in the leaves; Medina star, no loose leaves in the cream; Mission tulip, thinner bars; Half moon, a clean darker stroke in place of the gray shading; Chapel cross, fine lines in the petals; Olive trail, a branch that turns or ends; Garden walk, flowers spread evenly; Ribbon run, no pale streaks; Fan court, fewer spokes and dots; Ginkgo fall, other leaves at the upright joints and some across the level ones. No copy of a product and no line that misses its neighbor was seen.

Of an earlier round: ten fields and two borders are at 7, so **twenty good ones are not reached**. The ten stand in front, the four under 6 last; the critic would leave those four out. Open: brush-like lines of uneven width and small differences from tile to tile (the critic's main point: everything looks like flat vector drawing), two or three alternate tiles for Ginkgo fall and Olive trail, four lemons that are alike, a canal border whose corners turn cleanly, a field that ends at its border without half stars.

## 2026-12-26: a tub taken out for a walk-in shower, through the MCP tools

By an AI that had only the tools (102 calls): a tub of 60 x 30 in goes, a shower with a low curb comes in its place, its drain 10 in from the left where the tub had it. "Mended" is held by a test (`pan-end-drain`, `base`, `suggest`, `mcp`, `tub-to-shower`).

| Finding | State |
|---|---|
| With the drain near one end the four slopes stood too steeply to each other for the app: it took them for separate floors, put band into the pan and called it open along a side | mended: parts of one shower floor belong together up to a slope of 15° |
| The build-up bought a tray with its drain in the middle, without a word | mended: Schluter's tray with the drain 10 in from its end, or the size that covers the floor from where the drain is drawn; what no tray reaches is said, with how much |
| `find_products` with a least DCOF answered with tile that has none, as "Found" | mended: such tile is named as not meeting it |
| A search for a fold-down seat gave unrelated products instead of saying there is none | mended: the word that nothing in the catalog has is named |
| A 2 cm paver for outdoors was suggested for the bathroom floor | mended |
| `leave_out: ["curb"]` was refused, so a curb built on the site could not be planned | mended: it gets board and membrane like the walls |
| The ready curb is 6 in high where 3 in was drawn | told by `build_up` and `check_job`; the step from the finished floor outside is told there and on the base sheet. No lower ready curb is in the catalog |
| `renovation` listed the new valve, door and shower as old things to take out | mended: it asks what stood there, how high its tile went and whether the floor comes out |
| `work_plan` brought the foam seat on the last day, after the water test | mended: with the boards, or with the tray |
| It names a day it is finished although no task has a time | mended: no day is named until the crew typed a time of its own (`tub-faults`) |
| The grab bar had no place, no height and no wood in the wall | mended: on the schedule and the framing sheet, asked for until it is in |
| 38 large tiles bought where 23 would do when offcuts are used again | both are named; which to buy is the owner's decision |
| 24 x 48 in on a wall of 60 in leaves two strips of 6 5/16 in | mended: `lay_tile` and `move_tile` name the layout with one cut, for tile from 290 mm and strips under a third of a tile and 9 in (our own limits) |
| The grab bar hung over the niche, and a bar of 12 in was drawn 24 in long, so the wood was marked in the wrong place | mended: it moves beside the niche and is as long as it is sold |
| "Soft" grout chose Custom's #145 Light Smoke, whose stored color looks too brown | open: compare with the maker's chart |
| 44 "problems" before the build-up was worked out | mended: one line that says what `build_up` settles; what it does not settle stays listed |
| 95 to 116 pages of paper | partly: the installer's package of a small bath went from 71 to 59 pages, steps that repeat are written once. The installer's copy of the book is still 87, because the book is frozen |

What was right by hand: tray, boards, mat, band and mortar, the hole schedule and the joist check.

## 2026-12-26: the ground floor of a house in one tile, through the MCP tools

By an AI that had the tools and could then look into the code. A great room of 34 x 18 ft, a hall, a powder room and a laundry, all in one plank of 8 x 47 in running through the doorways. "Mended" is held by a test (`house`, `house-mcp`, `house-ui`).

| Finding | State |
|---|---|
| Each room started its rows anew, so nothing lined up through the doorways | mended: `lay_tile`, `change_look` and `move_tile` treat rooms joined by doorways as one floor, and so does the app |
| The floor in the doorway, under the wall, was neither drawn nor bought | mended |
| A room behind a doorway had to be placed by coordinates | mended: `behind` in `add_space`, "It lies" in the form of a room |
| The length without a movement joint was counted room by room | mended: through the doorways, with a joint in the doorway |
| Floor heights 72 in apart in different rooms counted as "flat enough" | mended |
| Leveling wedges were counted for the whole floor at once | mended: for what is set in a day |
| A plank across a doorway was bought twice | mended |
| The same plank stood on the saw list as two pieces, and slivers beside the jambs of the doors were not seen | mended: one piece with one number, no gap in the doorway, and a start without slivers there |
| The installer's sheet did not say how the rows get from room to room | mended, in English and Spanish; no native speaker has read the Spanish |
| Tile under cabinets and an island was bought without a word; an island that stood on no floor was no problem | mended: both are named |
| 60 boxes where 49 do when offcuts are used again | both are named; which to buy is the owner's decision |
| `save_package` takes 5 to 8 s | partly mended: its papers are printed three at a time (eight papers of a house in 1.0 s where one by one took 2.3); the pictures for the book are still made one by one |
| In 3D all rooms stood in one box with a wood floor between them and no walls | mended: walls with cased openings between the rooms, the tile runs through (`house-view`) |
| Two rooms that lie over each other (the laundry over the powder room, by mistake) were not named | mended: `check_job` and the drawing name them, with how far |

Looked at afterwards: 12 x 24, 48 x 24, 12 x 12, 24 x 4 herringbone and 24 x 24 on the diagonal all go through the doorways, with rows that meet; herringbone and diagonal keep some narrow pieces. The installer's pages were read and are right. The thin-set (31 to 32 bags) is what the maker's coverage gives: 30 sq ft to a bag over the mat, and 150 under it, on 799 sq ft with 10% waste. Not tried: `floor_plan` with a real plan.

In the same session the start of a job was looked at on a phone (390 x 844): the form of a new space lay hidden behind its own preview, so no space could be added by sizes. Mended (`phone-start-ui`).

## 2026-12-26, morning: the peonies again, one fresh critic

The critic saw 11 pictures without labels, old and new mixed, beside the owner's pictures. Two numbers are two versions of the design. With one critic, half a point means little.

| Design | Before | Now | What is left |
|---|---|---|---|
| Peony wall | 5.5, 5 | 7, 6.5 | a flat centre petal like a shield in the right bloom; ground without leaf shapes at the right; two blooms at the left in one pose; hearts want folds |
| Great peony (panel) | 5.5 | 7, 6.5 | reads a little like head and shoulders; the bloom in the corner is hard to know; taupe strips should be clear leaves. The panel was changed slightly after this grade and not graded again |
| Night callas, new try | 7, 6.5 | 6, 5 | lost, so the old one stayed: stems were stubs or ran into the next flower, small dark scraps |

In all of them the edges of the petals waver without a reason.

## 2026-12-26: a hall bath with a tiled wainscot, through the MCP tools only

By a program that had only the tools and their descriptions (157 calls, 16 refused, about 25 more to do something over). 5 x 8 ft, shower at the end, tile 42 in up round the rest. Its own count of the wainscot (44.6 sq ft) and floor (25.6 sq ft) agreed with the app. "Mended" was tried again on this job or by a test (`hall-bath`, `hints`, `curb-wainscot`, `glass-shown`, `caps`).

| Finding | State |
|---|---|
| Trim along the top of the wainscot was counted across the door (15.2 ft for 12.67) | mended, in the buying list, estimate and package |
| The thermostat was put at the curb of the shower | mended: beside the door |
| `fit_curb` refused, because the wainscot meets the curb | mended: walls that begin at the curb belong to the room; one that runs through is still refused |
| Tiling the curb afterwards moved the walls that were laid | mended |
| Suggested designs left the wainscot bare and tiled the drain | mended |
| A door as low as the wainscot (42 in) in 3D | mended: a real door with casing |
| Glass to be made to measure was missing in 3D, in pictures and on the paper for approval | mended: drawn and named once width, height and place are known; the 3/8 in seen is only for the picture |
| 485 tiles of 3 x 6 for what about 381 cover, without a word about offcuts | the note is there now; the list still buys a whole tile for each cut |
| Square mosaic on sheets lay in brick bond and got spacers | mended |
| A toilet in the doorway was no problem | mended: `check_job` names it |
| Ceramic chair rail as the cap of a wainscot could not be laid | mended: drawn in its face height, and the tile below stops there. No joints between its pieces in 3D |
| A wrong field was refused with only "Unrecognized key" | mended: the known fields, and where it belongs |
| `fit_niches` does not name a larger size that is nearer | open |
| No box contents for Marazzi and Daltile; a whole roll of heating mat for 28 sq ft where four sheets would do | open |
| "Brass" refused as the finish of a `transition`; a stainless grate beside brass fixtures; `renovation` takes old tile for granted; no window above a wainscot in `add_space` | open |

Pictures of it were almost black, since the room has no window and no lamps; they are lit by ceiling lamps now, still a little dim. Small rooms were looked at from the door before and after: powder rooms of 5 x 6 and 5 x 7 ft, laundries of 7 x 5 1/2 and 6 x 8 ft and a mudroom look like themselves now. A powder room 38 in wide gets no toilet, as there is no space for one.

## 2026-12-26: the four sheets that lock, drawn anew and not taken

New sheets with the flower of the new vines, beside the ones in the app, whole walls, mixed without a label, one fresh critic. The program that drew them had given its own 7, 7, 7 and 6.

| Sheet | In the app | New | Worst fault of the new one |
|---|---|---|---|
| Blue court | 6.5 | 5 | flat flowers with a star in the middle, like printed cloth |
| Rose and mist | 6 | 5.5 | large heavy flowers count off the grid |
| Night | 7 | 5.5 | stems in parallel diagonals like a comb |
| Ivory | 6 | 4 | a vine in short pieces that stop in the open |

The old sheet won all four times, so **the app keeps the old ones.** What the critic says for the next try: flowers of many pieces (rosettes, roses), not five petals and a star; larger drawings with more rest; the repeat is among the first two things seen in all eight. It found no layout of the owner's pictures copied, but Blue court and Night come close to them in flower, curl and ground.

## 2026-12-26: a fireplace, a mudroom and a neo-angle shower through the MCP tools

By programs that made part of the app themselves, so not a fresh eye. The fireplace (chimney breast 84 x 108 in, raised hearth, mantel, ledger panels) went from an empty page to its papers with 0 problems. The mudroom went as far as the buying list, the corner shower (38 x 38 in, slanted entrance) to its package with 0 problems in 12 x 12 tile and, in 3 x 6, with one narrow piece at the valve. By hand beside the app: fireplace front 41.35 sq ft both ways, mudroom floor 65.33 sq ft, and the three glass widths and curb lengths of the shower agree.

| Finding | State |
|---|---|
| Ledger panels: 160 bought for about 92 sq ft, because every cut counted as a whole panel | mended: offcuts are used, 116 panels. That they can be used is our own reading |
| The flat top of a hearth got no mortar | mended |
| Stone set tight gave six problems about a joint it does not have | mended |
| Bullnose advised for the corners of ledger stone; the maker's corner pieces are named now, but not counted | mended |
| White holes at the ends of the mantel | mended |
| "ledger stone" found 451 products that have nothing to do with it | mended: it says that the catalog has none |
| Thin black gap at the outside corners of ledger stone in 3D | open |
| "No trim or sealant chosen yet" for six surfaces, without saying which edges, while the check finds 0 problems | mended: the edges are named |
| `in` inside `space` in `add_space` is refused with only "Unrecognized key" | mended: it says where `in` belongs |
| No real stacked stone in the catalog | open |

## 2026-12-26: the peony drawn as one flower, and the vines with a new one, fresh critics

**Peony** (`core/peonyOne.ts`). The judges were asked which flower it is. All ten who saw a picture put peony first, at 65 to 85%. Six of them may have read the name in a list of files, the last four had not seen it. The panel of one flower got 6, the wall 5. Still weak: white petals like blank gaps, a muddled heart with one rose piece like a chip, stiff leaves without a stem, blooms of the wall that run together. Neither belongs in the front of the library before it gets 7.

**Vines** (`core/vineFlowers.ts`), 60 x 60 in, old and new mixed without a label. Every critic grades in their own way, so compare only within a row.

| Design | Old | New |
|---|---|---|
| Blue court | 6.5 | 7 |
| Rose and mist | 5 and 4.5 | 6.5 and 7 |
| Meadow floor | 3.5 | 6.5 |
| Graphite scroll | 5.5 | 7.5 |
| Clematis night | 7 | 7.5 |
| Ivory | 5.5 | 6 |

Between rounds one critic had put the new Rose and mist below the old (5.5 against 6.5), for nibbled petal edges; those were smoothed. Likeness to the owner's pictures went from "much" to "some" or less: the colors and the ball at the end of a curl are left. To mend next: depth in the petals (light and dark stone in one flower, a turned edge), a vine that tapers, the side views, and the flat discs of Ivory.

## 2026-12-26: six vines after fairer curves, a fresh critic

Panels of 60 x 60 in beside the owner's pictures; Rose and mist, Blue court and Ivory in three drawings each. This critic is stricter than the one of 2026-12-25, who gave Rose and mist 8, Blue court 7.5 and Ivory 6.5, so the numbers do not show that they got worse.

| Design | Grade | Seen first | Worst fault |
|---|---|---|---|
| Blue court | 6.5 | crisp pale stars, a warm vine on blue | a large ring with a short curl inside looks like a monogram (drawing 2) |
| Rose and mist | 6 | calm, believable color | a chain of loops without a flower (drawing 3); flowers of five petals are squat |
| Clematis night | 6 | strong contrast | a straight vine with a hard elbow; thin leaves on light seams look like beads |
| Ivory | 6 | dusty flowers on handsome marble | the ground changes its tone from piece to piece; a knot of curls in drawing 1 |
| Meadow floor | 5.5 | pink wire everywhere | flowers and leaves too small, nowhere to rest |
| Graphite scroll | 5 | flat blue shapes | ragged petal edges, petals that hardly differ |

To mend first: long S-curves whose bend changes slowly, and a quarter fewer curls, above all pairs and nests; a flower that is not one rosette seen from the front each time; fewer seams to the leaves, hidden along a curl. No layout is copied, but Blue court and Rose and mist have the palette, the pinwheel flower, the curl with a bulb and the almond leaf of the owner's pictures all at once: **another construction of the flower would make them our own.**

Mended after it, and not graded again: the ground of Ivory is of one tone now (`inlayStone` in `core/starter.ts`; its pieces come from one slab). In the round itself every fork became a piece of its own at one width, stems leave between two petals, and the wobble went out of all lines (`core/vineFair.ts`).

## 2026-12-26, fourth round: peonies and callas drawn anew, a fresh critic

Both flowers have files of their own now (`core/bloomPeony.ts`, `core/bloomCalla.ts`) and are seen from several sides. Four panels of 60 x 60 in of each, beside the owner's pictures.

| Design | Grade, ways 1 to 4 | What the critic said |
|---|---|---|
| Night callas | 6.5, 6, 7, 6.5 | known at once, in all four, and clearly our own. Short stems run into the rim of the next flower, so flowers hang like beads; a flower cut by the edge can leave its spadix as a blob; leaves in two halves repeat |
| Peony wall | 4.5, 4, 4.5, 5.5 | a big flower at once, a peony no: more a magnolia or camellia. Hearts are empty (two or three scraps and a tan chip), inner petals are lumps that grow from nowhere, dark ground cuts the flowers apart. Not copied |

Whoever drew them gave both 7 or more; the critic's grades count. Flowers set closer on a lighter ground (1.12 in place of 1.3 apart, taupe) were tried: softer as a wall, but the single flower is harder to read, so it was not kept.

Pieces that ask for care when they are cut: thin tails at the hearts of peonies 1 and 2, crumbs of ground beside callas 1 and 2, narrow petal tops in callas 1, 3 and 4. The app itself finds no weak piece at 60 x 60 in.

## 2026-12-26: a restaurant bar and the bathroom of a rental, by a program that has only the tools

Two jobs nobody had tried, each from an empty page to the papers: a bar with a tiled back wall, front and floor, and a bathroom of 5 x 8 ft with an alcove tub. The amounts were worked out by hand beside the app: bar floor 28 x 7 = 196 tiles, bar front 54 x 4 = 216, trim 38 ft and board 61 sq ft on 5 sheets were the same in both; the grout came to 6.2 and 6.04 litres. Mortar was only checked for being plausible.

| Finding | State |
|---|---|
| A 60 in wall in tile of 150 mm got strips of 0.09 mm at both ends of every other row, each bought as a whole tile (264 for 241) | mended: a strip thinner than 1 mm is no cut (our own limit) |
| No sealant, and no warning, where tile meets the rim and the apron of a tub | mended |
| The work plan brought an alcove tub on the last day, after the tile | mended: before the board |
| 40 sq ft of tile behind the back-bar cabinets were counted without a word | mended: said, with the area |
| A price typed as a bare number gave a program's error | mended, and the buying list says how to enter one |
| “No free wall” for a toilet and a basin in a bathroom of 5 x 8 ft | mended for a door near a corner: when nothing fits with the usual clear floor, less is taken. With the door in the middle of a wall only one of the two finds a place |
| A mesh roll of 50 yd is bought for 11 ft of corner | open, small |
| The bottles on the shelf look like shampoo; eight narrow cuts stay | mended: bar bottles, stools and pendant lamps can be drawn; the bar is a sample now, without a narrow cut |

## 2026-12-25, night: a curbless steam shower with a tiled ceiling, by a program that has only the tools

A shower of 60 x 48 in with a bench, a niche, a hand shower, large tile and glass, taken from its measurements to the papers by someone who had only the MCP tools and thought as a contractor. Fifteen findings, checked before they were mended.

| Finding | State |
|---|---|
| Nothing says that the subfloor of a curbless shower has to lie lower (about 1 1/2 in here) | mended: every layer on both sides of the entrance, and the step |
| Steam is known to no part of the app | mended for Schluter, LATICRETE and Custom; on the installer's sheets and in the days of the work plan since 2026-12-26 |
| A membrane was taken as the board of the wall | mended: refused, with what fits |
| Ceiling board screwed at the spacing of a floor or wall | mended: 6 in where the maker says so, on joists |
| Without a curb a ready door went on the buying list, drawn nowhere | mended: none is chosen, and it says why. There is a sheet for the glass shop since 2026-12-26 |
| The diverter of the hand shower had no place, hole or depth, and stayed when the hand shower went | mended: drawn over the valve |
| Waterproofing stopped at the entrance | mended: joint banded and counted. How far it goes into the room is asked and has a field of its own |
| 43 large tiles counted where a setter gets by with about 33, and no word why | mended: said beside the count, which stays the safe one |
| No ceiling among the spaces; priced as a wall; “seen from the front” | mended |
| Another wall for the valve was ignored in silence | mended: said, with how to move it |
| Words about a curb where there is none | mended, in the book too |
| A search for “steam” missed the sheet made for it | mended |
| 9 bags of mortar where 8 would do, at the edge of a rate | open, small |
| Dark gaps at the edge of the niche and the end of the bench in 3D | not mended: these are the corners for which no trim was chosen yet |
| Its own opinion: set the ceiling first | taken, marked as our choice |

What it missed most: the steam choice, the recess, a real ceiling (all three are there now) and a page a glass shop can quote from.

## 2026-12-26, third round: stone that breaks and rusts like marble, and the five blooms again

Marble now has short sheared streaks, veins browned by iron in warm stone, beds of gray-brown stone in the strongest kinds, and calm stones with long blank places (`broken` in `view/slab.ts`); two stones came in (veined blush, veined honey). Four critics, each new and told nothing, at 60 x 60 in, versions 1 to 3 by the number of that day (roses, lilies, callas and peonies now open with what was version 3, 3, 3 and 2):

| Round | Peonies | Roses | Magnolias | Callas | Lilies |
|---|---|---|---|---|---|
| 1 | 6.5, 7, 6.5 | 5.5, 5, 6.5 | 7.5, 5.5, 6.5 | 6.5, 6, 7.5 | 6, 5.5, 7 |
| 2, after new rose hearts, room for leaves, lighter magnolia ground | 6.5, 7, 6.5 | 6.5, 6.5, 7 | 7.5, 5.5, 6 | 6, 6, 7.5 | 7, 7, 7.5 |
| 3, after the closed magnolia went and the stone got its beds | 6.5, 6, 7 | 6, 6.5, 7 | 6.5, 7.5, 7.5 | 7, 6, 6 | 7, 6.5, 7.5 |
| 4, only the redrawn ones | 5.5, 5, 4.5 | 7, 7, 7.5 | | 6, 6.5, 6.5 | |

**About copying.** The first three critics said that the peonies were too near the flower of the reference pictures (a scalloped collar behind a bowl, all petals to one low point, white and taupe). The flower was therefore given up and another drawn: a tree peony wide open, in white, cream and blush. The fourth found nothing too close any more, but its golden heart looked like a fried egg; the heart was then closed with small petals. A fifth gave that last peony 5.5, 5, 4.5 and 6 (versions 1 to 4): not too close, but its petals are lumps of one size with an even wobble, the tan stone beside the heart is a second center, and gray slabs lie between the flowers. It is weaker than the one it replaces, so it no longer stands in the front row of the library.

Asked for and still open: a peony whose petals have a narrow root, calm sides and a ruffled lip only, in very different sizes, some blooms seen from the side, one heart to a flower; a calla without joints straight across its tube, and stems that end behind something; rose petals of uneven width, some folded outward; pads of the lilies with a rim or cuts; dark leaf stone and blue that look less like watercolor; whites that differ (cold, cream, gray); longer, tighter curves.

## 2026-12-26: the vine borders with the joint through the flower, two fresh AI critics

Neither knew which was old or new. The mirrored leaf pairs are gone: the joint between panels runs through an open double flower, the vine is one wide S with a full curl, and it turns the corner. Two small changes after the last grading (stem of the hanging flower, a slight turn of the inner petals) were not graded.

| Border | First critic: before | first try | Second critic: before | first try | as it is now |
|---|---|---|---|---|---|
| Blue court | 5 | 6.5 | 5.5 | 6.5 | 7 |
| Rose and mist | 5.5 | 6.5 | 5.5 | 6.5 | 7.5 |
| Night | 5 | 7 | 5.5 | 7 | 7.5 |
| Ivory | 5.5 | 7 | 5.5 | 6 | 7.5 |

Left: the straight joint cuts through the heart of the flower; all large flowers face front at an even step, so they look a little stamped; two flowers and a bud crowd each corner; the two petal stones of Blue court are close in tone; at some scales beyond those in the tests a few pieces are too narrow (8 kinds in ten trials, 22 before).

## 2026-12-26, later: blooms in stone with more contrast, lilies drawn anew

Four marbles were added (nearly plain white, dark-veined smoke, gray-brown, deep blue-gray). Flowers come in kinds dealt out in turn, and whole leaves with one midrib or whole pads lie where there is room. A fresh critic, 60 x 60 in, ways 1 to 3: peonies 6, 6, 6.5; callas 6.5, 6, 7.5; magnolias 6.5, 7, 7.5; roses 5, 5, 5.5; lilies 6.5, 5.5, 6.5. The roses were then given leaves and darker stone between them, and a second fresh critic gave them 5.5, 5, 6.5. Peonies and roses did not gain on the round before; lilies did. Asked for: every piece between flowers a whole leaf, petal or pad, clearly apart in tone; vein blots that do not repeat (`view/slab.ts`); no needle-thin petal feet. No copying found, but the peonies use the references' recipe and should move further away.

## 2026-12-26: the vine borders drawn again, two fresh AI critics

Two-line frame, bowed seams, and the joint between panels as the midrib of a pair of leaves. Both gave the same grades: Blue court 6, Rose and mist 6, Night 6.5, Ivory 4.5 (before: 5.5, 6, 6, 5). First to mend: the mirrored leaf pairs on the straight joint, which come back like a stamp; short pieces of vine; small curls.

## 2026-12-26: the blooms built anew, three fresh critics one after the other

Petals now lie over each other and end in one foot, veins run bold along each petal, three marbles were added (one with a few strong dark veins), the joint went from 3/32 to 1/8 in, and magnolias took the place of the parrot tulips, which two attempts could not make readable. Each critic was new, saw walls of 60 x 60 in beside the owner's reference pictures and knew no earlier grades; the drawings were changed in between.

| Drawing | First | Second | Third (as it is now) | The worst of it now |
|---|---|---|---|---|
| Peonies | 6.5, 6.5, 7.5 | 6, 7, 7 | 7, 7, 7.5 | the heart is a clump like a pebble; small scraps at the feet |
| Night callas | 7, 6.5, 7 | 5.5, 5, 6.5 | 7, 6.5, 7 | one flower stamped again and again; leaves broken up, stems stop dead |
| Magnolias (new) | 6, 6, 5 | 6.5, 6, 6 | 6.5, 7, 6 | petals and the pieces between them are both white |
| Garden roses | 6, 6, 5.5 | 6.5, 7, 6.5 | 6.5, 6, 6 | rings like a sliced onion, all seen from the front; crazy paving between them |
| Water lilies | 6.5, 6.5, 6.5 | 5.5, 6.5, 6.5 | 5, 5.5, 5 | stiff stars with chopped back petals; pads like leftover blocks |

None reaches what the owner's pictures have; the third critic would take the water lilies out. They stand late in the library now, and wait there for a new drawing or the owner's word. Asked for by the last two: veins with more contrast from piece to piece, as in a real slab, and nothing between flowers that is only filler.

**About copying.** The second critic warned that the peonies had come to repeat the flower of a reference picture: an oval in a ring, a notched petal, a scalloped collar. The heart was made a folded bud and the notch went. The third found no tracing in any of the five and petals and layout of their own, but peonies of clearly the same family: they should not be moved closer, only made more different from flower to flower.

The vines got leaves about a third larger, and the Ivory garden vine blush flowers on a rose vine, since a critic had asked for both. No critic has graded them since.

## 2026-12-25, late night: the blooms after one more round, another fresh critic

The five blooms were changed for what the critic below had asked: no almond flames in the tulips, stems that end behind something, roses turned aside in place of buds like eggs, round lily pads on darker water, the lip of the callas in one sweep, whiter peonies. Another critic, who knew nothing of that, graded versions 1, 2, 3 of each.

| Drawing | Grade | One round before | The worst of it |
|---|---|---|---|
| Peonies | 6.5, 7, 6.5 | 6, 6.5, 6.5 | petals stop in blunt ends round a stub; a fan of like shapes |
| Night callas | 5.5, 7, 6 | 6, 7, 7.5 | stems are short plugs; the flower is a frame round a flat plate |
| Water lilies | 5, 6, 7 | 7, 6.5, 7 | dark water left as fangs and horns |
| Parrot tulips | 5, 6.5, 5.5 | 5, 5.5, 5.5 | leaf shapes in the ground look like headstones; upright all alike |
| Garden roses | 5.5, 5, 6 | 5.5, 5, 7 | green and taupe between them is ground, not leaves |

So by grades the round changed little: critics differ by a point or more, and side by side the new tulips and pads look better to us. Two critics in a row ask for the same three things: **every piece between flowers a leaf, petal or pad one can name; petals that cover each other and end in one point; bolder veins that turn with each petal, with flat colors kept few**. More small mending of the same drawings will not reach 7; the way a flower is built and the way stone is shown have to change.

## 2026-12-25, late night: blooms drawn once more and three vines, a fresh critic

By eye beside the owner's five reference pictures, walls of 60 x 60 in, three versions of each bloom and one of each vine. The critic knew neither how they were made nor earlier grades. 7 means it could be shown to a paying client.

| Drawing | Grade (versions 1, 2, 3) | The worst of it |
|---|---|---|
| Rose and mist vine | 8 (was 7) | forks swell into webs; its flowers are one drawing in several sizes |
| Blue court vine | 7.5 (was 6) | a clumsy double fork; leaves small, strung on their seams |
| Night callas | 6, 7, 7.5 (was 5) | the throat ends in a nearly flat line; stems that are stumps |
| Water lilies | 7, 6.5, 7 (was 5) | outer petals cut off square; pads without a rim or notch |
| Garden roses | 5.5, 5, 7 (was 6) | straight-sided scraps between flowers; buds like eggs |
| Peonies | 6, 6.5, 6.5 (was 6) | petals fan from a point where they should cover each other; one ends blunt where all should meet |
| Ivory garden vine | 6.5 (was 6) | ground pieces differ in tone and read as stains |
| Parrot tulips | 5, 5.5, 5.5 (was 4) | closed pink almonds in the petals read as slots; stems end in mid-air; rubble for a ground |

It would not show a client the tulips or versions 1 and 2 of the roses. Asked for, in this order: no crumbs, blocks or stumps between flowers; petals that hide each other and keep whole tips; bolder veins that turn with each petal, with a few strong accents and fewer flat taupe and cream pieces.

## 2026-12-25, night: vines with broader petals and a third fewer curls, another fresh critic

By eye beside the owner's reference pictures 3, 4 and 5. The critic did not know how they were made, nor the grades before; critics differ by about a point, so small steps mean little.

| Drawing | Grade | The worst of it |
|---|---|---|
| Rose and mist vine | 7 (was 5) | flower centers cramped |
| Clematis at night | 6.5 (was 7) | the vine swells to a wedge at one edge |
| Blue court vine | 6 (was 6) | too many curls alike; a stray crescent of ground beside a flower |
| Ivory garden vine | 6 (was 5) | ground in patches of different beige |
| Slate flower vine | 5.5 (was 5) | flowers flat and hardly veined |
| Meadow floor | 5 (was 4) | crowded; a curl ends on a petal |
| Borders: Rose and mist, Night, Blue court, Ivory | 6, 6, 5.5, 5 (Rose and mist, Night and Ivory were 4, 5 and 4) | the same strip repeats; straight joints cut the vine |

Asked for, in this order: petals with one clean point instead of a small hook, a clearly turned second ring and a small pinwheel; one long S from flower to flower and curls in two or three sizes; a quieter ground, and borders with a second strip and curved seams.
After this grading the flower stones got more difference in tone from piece to piece, and the flower was drawn once more: petals with one clean point, the second ring pointing at the seams between them, a pinwheel of three blades. All six vines at 36, 48 and 60 in square, ways 1 to 3, are without a weak piece. By our own eye clearly calmer; no fresh critic has graded it. Still weak: the smallest flowers are busy inside, and a few vines end bluntly beside a petal.

## 2026-12-25, evening: the vines drawn again, a fresh critic

By eye beside the owner's reference pictures 3, 4 and 5; 48 x 48 in, sheets at 45 x 45. The critic did not see the drawings before.

| Drawing | Grade | The worst of it |
|---|---|---|
| Clematis at night | 7 | too many curls of one size |
| Blue court vine | 6 | ragged stars with a muddle of small pieces in the middle |
| Rose and mist vine | 5 | squarish flowers without petals one can read |
| Ivory garden vine | 5 | flat rose flowers and leaves, like stickers |
| Slate flower vine (was Graphite scroll) | 5 | flowers of nearly one tone, thin wiry vine |
| Meadow floor | 4 | the busiest; flowers sink into the taupe |
| Night, sheets | 7 | flowers stand in columns, one triple curl repeats like a stamp |
| Rose and mist, sheets | 6 | evenly spaced like printed cloth |
| Ivory, sheets | 5 | the repeat shows at once |
| Night, border | 5 | straight joints cut the ground |
| Ivory and Rose and mist, borders | 4 | squashed flowers, stubby hooks |

What the critic asks for: broad pointed petals, a second ring between them and a tiny twist; fewer curls in longer S curves with quiet ground; petals that differ in tone with crisp veins turned each its own way. Stubs and forks were not named again.

## 2026-12-25, fourth round: blooms, vines and borders after another redrawing, by a strict AI critic who had not seen them made

Beside the owner's five pictures. The owner has not rated anything yet. The locking sheets were redrawn as well and were not in this round.

| Design | Grade | What falls short |
|---|---|---|
| Blue court vine | 7 | the best of all |
| Peony wall | 6, way 2: 5 | hearts in blocks, one bloom without a heart |
| Garden roses | 6 | all seen from above, like cut onions; leftover blocks |
| Rose and mist vine | 6 | pink on pink |
| Ivory garden vine | 6 | petals without a point |
| Water lilies | 5, way 2: 4 | petals chopped |
| Night callas | 5, way 2: 4 | one flower stamped again and again; level streaks in the ground |
| Clematis at night | 5 | curls jammed |
| Graphite scroll | 5 | reads as wrought iron and stops short of the flowers |
| Meadow floor | 5 | flowers of one size, like wallpaper |
| Parrot tulips | 4, way 2: 3 | saw-tooth edges, loose shards |
| Four vine borders | 3 to 5 | holes in the flowers |

What the critic asks for: outer petals that come to a real point; vines that grow out of the flower and fork without stubs; pieces between blooms that look like petals or leaves, and one wrapped oval heart in each bloom. They would drop Parrot tulips, Graphite scroll and the second way of lilies and callas.

Mended afterwards and **not graded again**: the holes in the borders, and sharper petals on the pointed flowers of the vines. The rest is open.

## 2026-12-25: an entry hall with a vine border and two doorways, by an AI that had only the MCP tools

12 x 10 ft, from the empty job to drawing, 3D, realistic picture and package.

| What fell short | State |
|---|---|
| Schluter DITRA went under border stones far smaller than the 2 x 2 in its maker asks for | mended: `build_up`, `check_job` and the sheets name the layer, the mat and the limit. The mat is still planned, and cannot be left out under the border alone |
| `stone_art` `find` matched only a whole phrase | mended: word by word |
| Thin stones of a border listed one by one in every repeat | mended: each place once, in inches of the drawing |
| Own borders started with a joint narrower than their grout allows | mended |
| A 6 ft opening drawn as one closed door; no "outside" and no other tile as the next floor | mended: an opening is drawn open, by itself when wider than 42 in; `outside` and `other tile` can be chosen |
| "White" flowers come out pinkish gray, and the stones of a ready design can be chosen only through `edit_job` | mended: `stones` of `stone_art`, by name |
| A level strip leaves slivers of tile without a word; no better height is offered | mended: told when it is laid, with the nearest height that leaves fewer; the outlets it meets are not named |
| No least width for a border: Ivory at 5 in has 43 stones nobody can cut | open; each is named |
| The tile round a border is not looked at again for narrow cuts | partly: the new narrow cuts are counted when it is laid; moving the tile is left to `move_tile` |
| Border stone 3/8 in beside tile of 5/16 in: the step is told only by `check_job` | open |
| 77 spacers for 80 tiles in running bond, beside a text that says two each | the count was right (none along walls and border), the text is mended |
| No sealer for marble at an outside door; a total of $0.00 when nothing has a price | mended |
| Cut labels lie over the border in the drawing | mended |

## 2026-12-25, third round: blooms redrawn and the first locking sheets, by another AI critic who had not seen them made

On a 60 x 60 in wall in veined stone, beside the owner's five pictures (taken as 9 of 10). The owner has not rated anything yet. The new vines were not in this round.

| Design | Grade | What falls short |
|---|---|---|
| Peony wall | 7 | outer petals end on a flat 2 in line; seams cut across petals |
| Garden roses | 7 | leftover blocks between the roses |
| Water lilies | 6.5 | petals sliced flat |
| Blue court, sheets | 6 | small flowers with many tiny pieces |
| Night callas | 5.5 | lumpy dark ground; tubes cut off square |
| Night, sheets | 5.5 | small flowers; slabs of the wrong stone along the edges |
| Parrot tulips (new) | 5 | a rectangular block of ground; side flowers like eggs |
| Rose and mist, sheets | 4.5 | slabs of the wrong stone along the edges |
| Ivory, sheets | 4 | the vine reads as broken sticks |

Mended afterwards and **not graded again**: larger flowers with a heart of three pieces and the right stone along the edges of all four sheets. Seen by their maker only: the square repeat still shows, and Night keeps small tan half-discs along the bottom edge. Poppy meadow (3.5 before) was dropped. The faults of the blooms are open.

## 2026-12-25: blooms and vines beside the pictures the owner sent, by two AI critics who had not seen them made

Each design on a 60 x 60 in wall in its veined stone, next to the five pictures. The first round led to the mendings, the second graded what came of them. The grades are an AI's, of 10; the owner has not rated anything yet.

| Design | First | Second | What still falls short |
|---|---|---|---|
| Garden roses | 6 | 7.5 | every rose is the same rings with a dark middle |
| Blue court vine | 6 | 7.5 | stiff, kinked stems near a corner |
| Rose and mist vine | 4 | 7.5 | nearly straight stems between some roses |
| Clematis at night | 5 | 7 | spiky flowers; the level bands of the ground read as water |
| Graphite scroll | 5 | 7 | the dark scrolls are stronger than the roses |
| Water lilies | 3.5 | 6.5 | petals with flat ends |
| Ivory garden vine | 6 | 6.5 | loose leaves; pale all over |
| Meadow floor | 4 | 6 | many small flowers: a floor, not a wall |
| Night callas | 4 | 5.5 | one shape again and again; behind the other pictures in the library |
| Peony wall | 5 | 5 | blooms get lost between blocky pieces; behind the other pictures in the library |
| Poppy meadow | 5.5 | 3.5 | dark discs like eyes; behind the other pictures in the library |
| Open magnolia, Tulip sweep | 2, 3 | | dropped |

| What fell short in the first round | State |
|---|---|
| Joints too thin and gray; petals ran together | mended: 3/32 in, pale round darker petals in the vines, dark in the blooms |
| Pink stone looked like fur, dark smudges came again and again, blue ground looked like rippling water | mended: longer broken veins, other marbles for petals and grounds; the dark ground of Clematis still has level bands |
| Flowers small and all one size, second ring of petals in crumbs | partly: larger, more varied, oval petals; the hearts still look like pebbles |
| A curl ran across a leaf | mended |
| Blooms: filler in blocks, nervous lines, little overlap | mended for roses and water lilies, not for peonies |

## 2026-12-25: a coastal mudroom with a dog wash, by an AI that had only the MCP tools

An open corner shower on a laundry floor, hexagon floor, washer and dryer, from first size to package. Nobody who sets tile took part.

| What fell short | State |
|---|---|
| A shower open at one side had neither wall nor curb there, and nothing said so | mended: reported, and the curb goes round by itself |
| A mixed tile was scattered in the same order on every wall | mended |
| *Largest cuts* undid the niche that had been sized for whole tile | mended |
| Edges reported a strip of sealing band as trim that was too thin | mended |
| A shower head that was left out came back in the box of a set, with a diverter nobody needs | mended |
| One grey mortar was rounded up on five lines: seven bags for about five | mended |
| Mat under the floor was charged like waterproofing | mended |
| $0.00 as the total, and a place to sign, while nothing had a price; joists shown as a verdict before they were measured | mended |
| Slip resistance at an outside door: the search could not ask for it | partly: `least_dcof` in `find_products`; the check still looks at wet floors only |
| The right wall is hidden in pictures, which leaves the end of the curb hollow and white | open |
| A door in a room without tiled walls cannot be named, no threshold comes on the list, and grey floor runs on past the room | open |
| No washer, dryer or bench to draw; the switch that furnishes puts a vanity there instead | open |
| Sides of a notched wall are numbers that a program cannot know; a second profile on an edge is added, not exchanged | open |
| The approval lists the drain as "Without tile" | open |

## 2026-12-25: every screen, by someone who had not seen the app: a contractor on a small laptop and a tablet, the client beside them, and a designer

Looked at in light and dark at 1440 x 900, 1024 x 700 and 820 x 1180, with the walk-in shower, Hill Country and marble samples.

| Who | What fell short | State |
|---|---|---|
| Contractor | On an upright tablet the panels left the shower floor as wide as a thumb, and Save, the proposal and the presentation ran out of the window | mended: panels beside or below the drawing, paper below what is typed; tested in the browser |
| Contractor | In 3D on a small window, five rows of loose buttons and a card of settings hid the shower | mended: one dock, and a row of menus |
| Contractor | Choosing tile from pictures on a tablet left no drawing to see it on | mended: what is not needed steps aside, and the drawing grows |
| Contractor | Buttons of 30 px are small for a finger | mended: 38 to 44 px where the screen is touched |
| Contractor | Materials began with six stand-ins that are in no drawing; the real tile was below them | mended: what is used comes first |
| Contractor | The estimate opened on a block of 30 product names without a price | mended: one line that opens |
| Contractor | The buying list named the space and the tile again for each of twelve surfaces, and showed no material | mended: said once, with a swatch |
| Contractor | "Not checked" on every line of Materials and the buying list | mended: said once, with a way to check them off |
| Client | The first page looked like a form; nothing on it said tile | mended: a wall of dark tile, the kinds of job laid along its edge |
| Client | A new shower began as white walls on white | mended: bare walls are grey |
| Client | The presentation of a job without pictures starts with a drawing of the floor, not with the room | mended: it opens with a quick 3D picture that can be kept |
| Client | Cards of jobs that were never opened here show only the mark | mended |
| Designer | Frame, panels and paper were all the same white, so nothing led to the work | mended: bar and steps are a dark slab, the open step a cobalt tile |
| Designer | *Stone floors made for this drain* was squeezed into half the panel: two parts shared one class name | mended |
| Designer | Six add buttons of different heights in the left panel | mended: one grid; still a lot of buttons |
| Designer | Cut labels overlap where a panel lies in a wall, as in the kitchen sample | mended |
| Designer | The form of a material is one long column with half the screen empty beside it | mended: a large picture of the tile as it is laid |
| Designer | The editor for inlay drawings is cramped upright | open |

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
