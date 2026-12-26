# Painted and printed tile: how it is made, where it may go

What makers and standards say, read on 2026-12-26. The app has the same facts as data in `app/src/core/decorMethods.ts` (`judge`, `suits`) and the kiln in `app/src/core/kiln.ts`. Change both together: a test looks for every page here.
Where no page settles something it says **unknown**. Where we warn without a page, it says **our own caution**. Nothing here has been tried on a real tile or in a real kiln: fire a test tile of the same box, color and cone first.

## Where each method may go

| Method | Dry wall | Shower wall | Floor, dry | Floor, wet | Outdoors | By a range or fireplace | Pool |
|---|---|---|---|---|---|---|---|
| Painted under or in the glaze (own kiln) | yes | yes | care | care | care | yes | care |
| China paint over the glaze (own kiln) | yes | care | **no** (own caution) | **no** (own caution) | unknown | care | unknown |
| Lines that hold the glazes apart (own kiln) | yes | care | care | care | care | yes | unknown |
| Silk screen with ceramic color (own kiln) | yes | yes | care | care | care | yes | care |
| Fired-on decals (own kiln) | yes | care | **no** (own caution) | **no** (own caution) | unknown | care | unknown |
| Printed with ceramic ink by a print shop | yes | yes | care | care | care | yes | care |
| Dye sublimation on coated tile | yes | care | **no** | **no** | **no** | care | unknown |
| UV print on finished tile | yes | **no** | **no** (own caution) | **no** | **no** | unknown | **no** |
| Paint that is not fired in a kiln | yes | care | **no** | **no** | **no** | unknown | **no** |

"Care" means it can work, with the condition the app names. Several at once (a shower floor outdoors): the worst counts.

### Every refusal, and why

- China paint over the glaze, floor, dry: The color lies on top of the glaze, where feet and grit wear it off. No page we read rules it out: this is our own caution.
- China paint over the glaze, floor, wet: The color lies on top of the glaze, where feet and grit wear it off. No page we read rules it out: this is our own caution.
- Fired-on decals, floor, dry: The picture lies on top of the glaze, where feet and grit wear it off. No page we read rules it out: this is our own caution.
- Fired-on decals, floor, wet: The picture lies on top of the glaze, where feet and grit wear it off. No page we read rules it out: this is our own caution.
- Dye sublimation on coated tile, floor, dry: Its seller calls the matte kind a wall tile, and the glossy one is too soft even to grout. It sells only its glass tile for floors. ([Johnson Plastics Plus, questions on sublimation tile](https://www.jpplus.com/mwdownloads/download/link/id/728/))
- Dye sublimation on coated tile, floor, wet: It has a coating put on after firing. The floor standard allows that only where it can be kept dry, unless the maker of the coating says otherwise. ([ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf))
- Dye sublimation on coated tile, outdoors: Its seller does not recommend it outdoors or in direct sun. ([Johnson Plastics Plus, questions on sublimation tile](https://www.jpplus.com/mwdownloads/download/link/id/728/))
- UV print on finished tile, shower wall: Mimaki says of its hard UV ink that rain gets in between the ink and what it is printed on, and a shower is wet every day. Only if the printer promises it for showers in writing. ([Mimaki, weather resistance of UV ink](https://singapore.mimaki.com/support/faq/ink/entry-58452.html))
- UV print on finished tile, floor, dry: The ink lies on top of the tile, where feet and grit wear it off. No page we read rules it out: this is our own caution.
- UV print on finished tile, floor, wet: It is a coating put on after firing. The floor standard allows that only where it can be kept dry, unless the maker of the coating says otherwise. ([ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf))
- UV print on finished tile, outdoors: Mimaki says its hard UV ink has very little resistance to weather. ([Mimaki, weather resistance of UV ink](https://singapore.mimaki.com/support/faq/ink/entry-58452.html))
- UV print on finished tile, pool: Mimaki says of its hard UV ink that rain already gets in between the ink and what it is printed on. ([Mimaki, weather resistance of UV ink](https://singapore.mimaki.com/support/faq/ink/entry-58452.html))
- Paint that is not fired in a kiln, floor, dry: The maker of a paint for wall tile says it is not suitable for floor tile. ([SCHÖNER WOHNEN, pep up renovation paint for tiles](https://test.schoener-wohnen-farbe.com/fileadmin/redaktion/tm_sd-sprachen/tm_2496_pep_up_fliesen_eng.pdf))
- Paint that is not fired in a kiln, floor, wet: It is a coating put on after firing. The floor standard allows that only where it can be kept dry, unless the maker of the coating says otherwise. ([ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf))
- Paint that is not fired in a kiln, outdoors: The tile paint we read about is made for rooms indoors, and no page names one of these paints for outdoors. ([SCHÖNER WOHNEN, pep up renovation paint for tiles](https://test.schoener-wohnen-farbe.com/fileadmin/redaktion/tm_sd-sprachen/tm_2496_pep_up_fliesen_eng.pdf))
- Paint that is not fired in a kiln, pool: Water must not stand on it, says the maker of a tile paint. ([SCHÖNER WOHNEN, pep up renovation paint for tiles](https://test.schoener-wohnen-farbe.com/fileadmin/redaktion/tm_sd-sprachen/tm_2496_pep_up_fliesen_eng.pdf))

## Painted under or in the glaze

Underglaze on bisque with a clear glaze over it, or glaze color painted on bisque or on a raw white glaze, fired once more.

- **Tile:** Unglazed bisque tile, fired to the cone the glaze maker names, or your own clay. Not finished wall tile, which is glazed already.
- **Firing, cone 06/05:** Mayco Stroke & Coat matures at cone 06/05. It can go as hot as cone 10, where colors shift. (998 to 1031 °C) [Mayco, Stroke & Coat](https://maycocolors.com/color/fired/stroke-coat/)
- **Firing, cone 05 to 10:** AMACO Velvet underglaze, cone 05 to cone 10, most vibrant between 05 and 5. Its samples have LG-10 clear over it at cone 05, and HF-9 clear at 5 and 10. (1031 to 1285 °C) [AMACO, Velvet Underglaze](https://amaco.com/asset/6650a99ec56e8)
- **Firing, cone 05:** Majolica: color brushed on a raw white glaze, fired at cone 05. Its bisque is fired at cone 06 or 04. (1031 °C) [Digitalfire, Majolica](https://digitalfire.com/glossary/majolica)
- **Finest line:** unknown, no page gives a width.
- **Hard colors:** Pinks and purples often shift or fade when Stroke & Coat is fired hotter than cone 06/05. Some Velvet colors burn out toward cone 10.
- **Wear:** Glazes for floors differ: a maker of hand-glazed tile allows most of its own on house floors and rules some out, and dark ones show wear sooner. [Pratt + Larson, Usage + Installation Guide (8.28.2025)](https://prattandlarson.com/wp-content/uploads/2025/09/Pratt-Larson-Usage-Installation-Guide-9.2025.pdf)
- **Water:** The clear glaze keeps water out as long as it does not craze. Crackled glaze has to be sealed before and after grouting, and again over the years. [Pratt + Larson, Usage + Installation Guide (8.28.2025)](https://prattandlarson.com/wp-content/uploads/2025/09/Pratt-Larson-Usage-Installation-Guide-9.2025.pdf)
- **Water:** Tile that takes up water can break in frost. That is decided by the blank, not by the color on it. [Pratt + Larson, Usage + Installation Guide (8.28.2025)](https://prattandlarson.com/wp-content/uploads/2025/09/Pratt-Larson-Usage-Installation-Guide-9.2025.pdf)
- **Heat:** Hand-glazed tile is made for fireplaces too: one maker says the heat does not harm it. [Motawi Tileworks, questions and answers](https://motawi.com/pages/faq)
- **Sun:** What the sun does to it is unknown: no page we read says.
- **Cleaners:** Cleaners without grit and without acid. [Pratt + Larson, Usage + Installation Guide (8.28.2025)](https://prattandlarson.com/wp-content/uploads/2025/09/Pratt-Larson-Usage-Installation-Guide-9.2025.pdf)
- **Food:** Velvet is approved for food under AMACO LG-10 or HF-9 clear. [AMACO, Velvet Underglaze](https://amaco.com/asset/6650a99ec56e8)
- **Food:** Stroke & Coat is suitable for dinnerware when fired as Mayco says. [Mayco, Stroke & Coat](https://maycocolors.com/color/fired/stroke-coat/)
- **Slip:** A level floor indoors that is walked on wet needs a measured wet DCOF of 0.42 or more, unless its maker declares it fit; outdoors 0.55 is the usual least. No page says what a painted or printed face does to that number, so a finished sample has to be measured. [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf)

Pages: [Mayco, Stroke & Coat](https://maycocolors.com/color/fired/stroke-coat/), [AMACO, Velvet Underglaze](https://amaco.com/asset/6650a99ec56e8), [Digitalfire, Underglaze](https://digitalfire.com/glossary/underglaze), [Digitalfire, Majolica](https://digitalfire.com/glossary/majolica), [Pratt + Larson, Usage + Installation Guide (8.28.2025)](https://prattandlarson.com/wp-content/uploads/2025/09/Pratt-Larson-Usage-Installation-Guide-9.2025.pdf), [Motawi Tileworks, questions and answers](https://motawi.com/pages/faq), [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf). All read 2026-12-26.

## China paint over the glaze

Painted on tile that is glazed and fired already, then fired again much cooler. Often in several thin coats, each with a firing of its own.

- **Tile:** Glazed and fired tile, finished wall tile too. A glaze that softens at the cone of the paint spoils it, so fire one test tile of the same box.
- **Firing, cone 018:** China paints, lusters and metals fire at cone 018, about 1300 to 1350 °F. (704 to 732 °C) [Digitalfire, Overglaze](https://digitalfire.com/glossary/overglaze)
- **Firing, cone 021 to 012:** China paint as a whole runs from cone 021 (600 °C) to cone 012 (852 °C). The label of the paint decides. (600 to 852 °C) [Ceramics Monthly, Techno File: China Paint Tests](https://ceramicartsnetwork.org/ceramics-monthly/ceramics-monthly-article/techno-file-china-paint-tests)
- **Firing, cone 019 to 018:** Mayco gold, over a fired glaze: cone 019 to 018. Mayco says since September 2024 that it is giving these up. (678 to 715 °C) [Mayco, Overglazes](https://www.maycocolors.com/color/fired/overglazes/)
- **Finest line:** unknown, no page gives a width.
- **Hard colors:** Bright reds and oranges come from cadmium and hardly ever mix with other colors. Pinks and purples come from gold.
- **Wear:** The color is a thin layer on top. Of its gold and luster Mayco says hard scrubbing can take it off and that it wears away in the dishwasher in the end. [Mayco, Overglazes Information Guide](https://cdn.shopify.com/s/files/1/1023/7667/files/Mayco-Overglazes-Info-Guide.pdf)
- **Water:** No page speaks of showers. Mayco lets its overglazes be washed again and again, without hard scrubbing. [Mayco, Overglazes Information Guide](https://cdn.shopify.com/s/files/1/1023/7667/files/Mayco-Overglazes-Info-Guide.pdf)
- **Heat:** It was fired far hotter than a wall by a range gets, but no page speaks of ranges.
- **Sun:** What the sun does to it is unknown: no page we read says.
- **Cleaners:** No hard scrubbing. [Mayco, Overglazes Information Guide](https://cdn.shopify.com/s/files/1/1023/7667/files/Mayco-Overglazes-Info-Guide.pdf)
- **Food:** Lead is used in some glazes and decals and can get into food. Use color its maker calls lead-free and safe for food on a counter or near one. [21 CFR 109.16, ornamental and decorative ceramicware](https://www.law.cornell.edu/cfr/text/21/109.16)
- **Slip:** A level floor indoors that is walked on wet needs a measured wet DCOF of 0.42 or more, unless its maker declares it fit; outdoors 0.55 is the usual least. No page says what a painted or printed face does to that number, so a finished sample has to be measured. [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf)

Pages: [Digitalfire, Overglaze](https://digitalfire.com/glossary/overglaze), [Ceramics Monthly, Techno File: China Paint Tests](https://ceramicartsnetwork.org/ceramics-monthly/ceramics-monthly-article/techno-file-china-paint-tests), [Ceramic Arts Network, chapter on china paint](https://ceramicartsnetwork.org/docs/default-source/uploadedfiles/wp-content/uploads/2018/02/chinapaintchapter5.pdf), [Mayco, Overglazes Information Guide](https://cdn.shopify.com/s/files/1/1023/7667/files/Mayco-Overglazes-Info-Guide.pdf), [Mayco, Overglazes](https://www.maycocolors.com/color/fired/overglazes/), [21 CFR 109.16, ornamental and decorative ceramicware](https://www.law.cornell.edu/cfr/text/21/109.16), [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf). All read 2026-12-26.

## Lines that hold the glazes apart

Cuerda seca: lines of wax or oil with black stain on bisque, glaze filled in between. Tube lining: raised lines of slip, fired, then filled with glaze and fired again.

- **Tile:** Unglazed bisque tile that lies flat. Terra cotta is what cuerda seca is mostly made on.
- **Firing, cone 04:** Cuerda seca is most often fired at cone 04. The wax or oil burns away and the black line melts onto the tile. (1063 °C) [Digitalfire, Cuerda Seca](https://digitalfire.com/glossary/cuerda+seca)
- **Firing, cone 06 to 10:** Mayco Designer Liner, for drawn lines, cone 06 to 10. Left without glaze it stays matte. (998 to 1285 °C) [Mayco, Specialty Glazes & Accessories (2026)](https://www.maycocolors.com/wp-content/uploads/2026/03/Specialty_web.pdf)
- **Firing:** Tube lining is fired once to harden the lines and again with the glaze. The page names no cone: take the one of your slip and glaze. [Clay and Stone, Tube lining](https://www.clayandstone.co.uk/encyclopedia-ceramic-tiling/glossary/tube-lining)
- **Finest line:** unknown, no page gives a width.
- **Hard colors:** unknown.
- **Wear:** How the lines stand up to feet is unknown. Raised ones take the wear first, which is our own caution.
- **Water:** The black line has to be melted fast: with too little frit in it, it does not bond to the tile, and with too much it bleeds into the colors. [Digitalfire, Cuerda Seca](https://digitalfire.com/glossary/cuerda+seca)
- **Water:** Tile that takes up water can break in frost. That is decided by the blank, not by the color on it. [Pratt + Larson, Usage + Installation Guide (8.28.2025)](https://prattandlarson.com/wp-content/uploads/2025/09/Pratt-Larson-Usage-Installation-Guide-9.2025.pdf)
- **Heat:** Hand-glazed tile is made for fireplaces too: one maker says the heat does not harm it. [Motawi Tileworks, questions and answers](https://motawi.com/pages/faq)
- **Sun:** What the sun does to it is unknown: no page we read says.
- **Cleaners:** Cleaners without grit and without acid. [Pratt + Larson, Usage + Installation Guide (8.28.2025)](https://prattandlarson.com/wp-content/uploads/2025/09/Pratt-Larson-Usage-Installation-Guide-9.2025.pdf)
- **Food:** Designer Liner is safe for dinnerware only with a clear glaze over it. [Mayco, Specialty Glazes & Accessories (2026)](https://www.maycocolors.com/wp-content/uploads/2026/03/Specialty_web.pdf)
- **Slip:** A level floor indoors that is walked on wet needs a measured wet DCOF of 0.42 or more, unless its maker declares it fit; outdoors 0.55 is the usual least. No page says what a painted or printed face does to that number, so a finished sample has to be measured. [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf)

Pages: [Digitalfire, Cuerda Seca](https://digitalfire.com/glossary/cuerda+seca), [Clay and Stone, Tube lining](https://www.clayandstone.co.uk/encyclopedia-ceramic-tiling/glossary/tube-lining), [Mayco, Specialty Glazes & Accessories (2026)](https://www.maycocolors.com/wp-content/uploads/2026/03/Specialty_web.pdf), [Pratt + Larson, Usage + Installation Guide (8.28.2025)](https://prattandlarson.com/wp-content/uploads/2025/09/Pratt-Larson-Usage-Installation-Guide-9.2025.pdf), [Motawi Tileworks, questions and answers](https://motawi.com/pages/faq), [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf). All read 2026-12-26.

## Silk screen with ceramic color

Underglaze or glaze color thickened to a paste and pushed through a screen onto bisque, then glazed clear and fired. Best for a pattern that repeats.

- **Tile:** Flat bisque tile without glaze, wiped with a damp sponge. It also works on a glaze that does not run.
- **Firing, cone 06/05:** The paste keeps the properties of the color in it: Stroke & Coat with Mayco AC-310 medium matures at cone 06/05. (998 to 1031 °C) [Mayco, Stroke & Coat](https://maycocolors.com/color/fired/stroke-coat/)
- **Firing, cone 05 to 10:** AMACO Velvet can be dried to a thick screening ink, and fires at cone 05 to 10. (1031 to 1285 °C) [AMACO, Velvet Underglaze](https://amaco.com/asset/6650a99ec56e8)
- **Finest line:** unknown, no page gives a width.
- **Hard colors:** Light colors such as pinks, tans and light yellow come out weaker than dark ones.
- **Wear:** Under a clear glaze it wears as that glaze does. Glazes for floors differ, and dark ones show wear sooner. [Pratt + Larson, Usage + Installation Guide (8.28.2025)](https://prattandlarson.com/wp-content/uploads/2025/09/Pratt-Larson-Usage-Installation-Guide-9.2025.pdf)
- **Water:** The clear glaze keeps water out as long as it does not craze. Crackled glaze has to be sealed before and after grouting. [Pratt + Larson, Usage + Installation Guide (8.28.2025)](https://prattandlarson.com/wp-content/uploads/2025/09/Pratt-Larson-Usage-Installation-Guide-9.2025.pdf)
- **Water:** Tile that takes up water can break in frost. That is decided by the blank, not by the color on it. [Pratt + Larson, Usage + Installation Guide (8.28.2025)](https://prattandlarson.com/wp-content/uploads/2025/09/Pratt-Larson-Usage-Installation-Guide-9.2025.pdf)
- **Heat:** Hand-glazed tile is made for fireplaces too: one maker says the heat does not harm it. [Motawi Tileworks, questions and answers](https://motawi.com/pages/faq)
- **Sun:** What the sun does to it is unknown: no page we read says.
- **Cleaners:** Cleaners without grit and without acid. [Pratt + Larson, Usage + Installation Guide (8.28.2025)](https://prattandlarson.com/wp-content/uploads/2025/09/Pratt-Larson-Usage-Installation-Guide-9.2025.pdf)
- **Food:** Velvet is approved for food under AMACO LG-10 or HF-9 clear. [AMACO, Velvet Underglaze](https://amaco.com/asset/6650a99ec56e8)
- **Slip:** A level floor indoors that is walked on wet needs a measured wet DCOF of 0.42 or more, unless its maker declares it fit; outdoors 0.55 is the usual least. No page says what a painted or printed face does to that number, so a finished sample has to be measured. [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf)

Pages: [Mayco, Designer Silkscreens instructions](https://glaserceramics.com/document/Mayco_Designer_Silk_Screens_Instructions.pdf), [Mayco, Stroke & Coat](https://maycocolors.com/color/fired/stroke-coat/), [AMACO, Velvet Underglaze](https://amaco.com/asset/6650a99ec56e8), [Digitalfire, Silk Screen Printing](https://digitalfire.com/glossary/silk+screen+printing), [Pratt + Larson, Usage + Installation Guide (8.28.2025)](https://prattandlarson.com/wp-content/uploads/2025/09/Pratt-Larson-Usage-Installation-Guide-9.2025.pdf), [Motawi Tileworks, questions and answers](https://motawi.com/pages/faq), [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf). All read 2026-12-26.

## Fired-on decals

Printed with ceramic color or iron toner on decal paper, slid wet onto glazed tile, dried and fired on.

- **Tile:** Glazed and fired tile, finished wall tile too. White or light, because most decal colors are somewhat see-through.
- **Firing, cone 018 to 016:** Milestone decals, standard: 30 °C an hour to 120 °C and hold 20 minutes, 120 °C an hour to 370 °C and hold 15, then 540 °C an hour to 800 °C (1470 °F) and hold 15. (800 °C) [Milestone Decal Art, firing instructions for ceramic](https://theceramicshop.com/Decal_Info/Ceramic_Firing_Instructions_MDA.pdf)
- **Firing, cone 019:** Milestone digital decals that are safe for food: the same two steps, then as fast as possible to 770 °C (1420 °F) without a hold. (770 °C) [Milestone Decal Art, firing instructions for ceramic](https://theceramicshop.com/Decal_Info/Ceramic_Firing_Instructions_MDA.pdf)
- **Firing, cone 08 to 05:** Iron toner from a black laser printer on Fired On Images paper, on ceramic wall tile: cone 08 to 05. (942 to 1031 °C) [Clay-King, Fired On Images laser decal paper](https://www.clay-king.com/product/fired-on-images-laser-decal-paper)
- **Firing, cone 03 to 1:** The same on porcelain, stoneware and floor tile: cone 03 to 1. (1086 to 1137 °C) [Clay-King, Fired On Images laser decal paper](https://www.clay-king.com/product/fired-on-images-laser-decal-paper)
- **Finest line:** unknown, no page gives a width.
- **Hard colors:** Iron toner only gives sepia brown, and only a toner with iron oxide or ferrite leaves anything after firing. Ceramic colors are somewhat see-through, so they need a white or light tile.
- **Wear:** It lies on top, takes all the wear, and is worn and attacked sooner than the glaze under it. [Digitalfire, Ceramic Decals](https://digitalfire.com/glossary/ceramic+decals)
- **Water:** No page speaks of showers.
- **Heat:** It was fired far hotter than a wall by a range gets, but no page speaks of ranges.
- **Sun:** What the sun does to it is unknown: no page we read says.
- **Cleaners:** Nothing that scratches: the picture is worn sooner than glaze. [Digitalfire, Ceramic Decals](https://digitalfire.com/glossary/ceramic+decals)
- **Food:** The seller of Fired On Images paper calls its prints food safe once fired. For other decals the label decides: lead is used in some. [Bath Potters, Decal Paper for Fired On Images](https://www.bathpotters.co.uk/decal-paper-for-fired-on-images/p1020)
- **Slip:** A level floor indoors that is walked on wet needs a measured wet DCOF of 0.42 or more, unless its maker declares it fit; outdoors 0.55 is the usual least. No page says what a painted or printed face does to that number, so a finished sample has to be measured. [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf)

Pages: [Digitalfire, Ceramic Decals](https://digitalfire.com/glossary/ceramic+decals), [Digitalfire, Decals (older page)](https://digitalfire.com/glossary/29), [Milestone Decal Art, firing instructions for ceramic](https://theceramicshop.com/Decal_Info/Ceramic_Firing_Instructions_MDA.pdf), [Clay-King, Fired On Images laser decal paper](https://www.clay-king.com/product/fired-on-images-laser-decal-paper), [Bath Potters, Decal Paper for Fired On Images](https://www.bathpotters.co.uk/decal-paper-for-fired-on-images/p1020), [21 CFR 109.16, ornamental and decorative ceramicware](https://www.law.cornell.edu/cfr/text/21/109.16), [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf). All read 2026-12-26.

## Printed with ceramic ink by a print shop

A shop prints ceramic pigment on tile, glazes it and fires it, so the picture is in the glaze.

- **Tile:** The shop’s own ceramic or porcelain tile. Ask before you send yours: a piece has to be tested first.
- **Firing:** Fired by the shop at over 1600 °F (871 °C). [PicturedTile, kiln-fired tile printing](https://www.picturedtile.com)
- **Finest line:** unknown, no page gives a width.
- **Hard colors:** An exact match to a screen, a paper print or a tile you have cannot be promised.
- **Wear:** Resists scratches but is not proof against them: tile, finish and cleaning all count. [PicturedTile, questions and answers](https://picturedtile.com/?p=34)
- **Water:** The shop sells it for showers and wet rooms. The waterproofing behind it is still needed. [PicturedTile, questions and answers](https://picturedtile.com/?p=34)
- **Heat:** One shop calls its fired porcelain highly resistant to extremes of temperature. [Tile Muse, questions and answers](https://tilemuse.com/pages/faq)
- **Sun:** Porcelain for outdoors. One shop keeps its ceramic murals indoors because they are not protected from the sun. [Tile Muse, questions and answers](https://tilemuse.com/pages/faq)
- **Cleaners:** Unknown: the shop says to ask for the care of your order. [PicturedTile, questions and answers](https://picturedtile.com/?p=34)
- **Food:** Unknown: no page we read says.
- **Slip:** A level floor indoors that is walked on wet needs a measured wet DCOF of 0.42 or more, unless its maker declares it fit; outdoors 0.55 is the usual least. No page says what a painted or printed face does to that number, so a finished sample has to be measured. [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf)

Pages: [PicturedTile, kiln-fired tile printing](https://www.picturedtile.com), [PicturedTile, questions and answers](https://picturedtile.com/?p=34), [PicturedTile, outdoor and pool tile](https://picturedtile.com/outdoor-pool-tiles/), [Tile Muse, questions and answers](https://tilemuse.com/pages/faq), [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf). All read 2026-12-26.

## Dye sublimation on coated tile

Dye printed on paper and pressed hot into the plastic coating of a special tile. No kiln.

- **Tile:** Tile sold for sublimation, with its coating. Ordinary tile from the store does not take the dye.
- **Firing:** none in a kiln.
- **Finest line:** unknown, no page gives a width.
- **Hard colors:** On off-white matte porcelain colors come out muted.
- **Wear:** Can be scratched. The glossy kind is so soft that its seller advises against grouting it. [Johnson Plastics Plus, questions on sublimation tile](https://www.jpplus.com/mwdownloads/download/link/id/728/)
- **Water:** Matte ceramic is sold for shower walls and splashes, matte porcelain for everything wet. [Johnson Plastics Plus, questions on sublimation tile](https://www.jpplus.com/mwdownloads/download/link/id/728/)
- **Heat:** Above 200 degrees the dye can begin to wander over time (the page does not say °F or °C). Another shop allows up to 300 degrees at a fireplace. [Johnson Plastics Plus, questions on sublimation tile](https://www.jpplus.com/mwdownloads/download/link/id/728/)
- **Sun:** Not for outdoors or direct sun. [Johnson Plastics Plus, questions on sublimation tile](https://www.jpplus.com/mwdownloads/download/link/id/728/)
- **Cleaners:** A soft cloth and ordinary household cleaner. [Tile Mural Store, about the tiles](https://www.tilemuralstore.com/?p=170)
- **Food:** Unknown: no page we read says.
- **Slip:** A floor with a coating put on after firing may only be used where it can be kept dry, unless the maker of the coating says otherwise. [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf)

Pages: [Johnson Plastics Plus, questions on sublimation tile](https://www.jpplus.com/mwdownloads/download/link/id/728/), [Tile Mural Store, about the tiles](https://www.tilemuralstore.com/?p=170), [PicturedTile, kiln-fired tile printing](https://www.picturedtile.com), [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf). All read 2026-12-26.

## UV print on finished tile

A flatbed printer lays ink on finished tile and hardens it with UV light. No kiln.

- **Tile:** Finished tile, cleaned of grease. Glazed tile needs a primer first.
- **Firing:** none in a kiln.
- **Finest line:** unknown, no page gives a width.
- **Hard colors:** unknown.
- **Wear:** The ink lies on top. How long it lasts under wear on tile is unknown.
- **Water:** Of its hard UV ink Mimaki says rain gets in between the ink and what it is printed on. Its flexible ink holds up better. [Mimaki, weather resistance of UV ink](https://singapore.mimaki.com/support/faq/ink/entry-58452.html)
- **Heat:** Unknown: no page we read says.
- **Sun:** Roland gives its ink up to two years outdoors, with a layer of gloss over it. [Roland DG, ECO-UV ink](https://www.rolanddg.eu/en-em/products/inks/eco-uv-inks/features)
- **Cleaners:** It may need one more coating over it to stand up to cleaners. [Digital Output, Can You Print it All?](https://digitaloutput.net/can-you-print-it-all)
- **Food:** Unknown: no page we read says.
- **Slip:** A floor with a coating put on after firing may only be used where it can be kept dry, unless the maker of the coating says otherwise. [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf)

Pages: [Mimaki, weather resistance of UV ink](https://singapore.mimaki.com/support/faq/ink/entry-58452.html), [Roland DG, ECO-UV ink](https://www.rolanddg.eu/en-em/products/inks/eco-uv-inks/features), [Roland DG, UV printing guide, primer](https://downloadcenter.rolanddg.com/contents/manuals/UV-Guide_USE_EN_R1/pcc1604910104079.html), [Digital Output, Can You Print it All?](https://digitaloutput.net/can-you-print-it-all), [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf). All read 2026-12-26.

## Paint that is not fired in a kiln

Craft paint or tile paint on finished tile, dried in the air or baked in a kitchen oven.

- **Tile:** Finished tile without grease. Pébéo Porcelaine 150 needs a surface that stands 150 °C if it is baked.
- **Firing:** none in a kiln.
- **Finest line:** unknown, no page gives a width.
- **Hard colors:** unknown.
- **Wear:** Pébéo asks for light washing without soaking if it is only air-dried. Baked for 35 minutes at 150 °C it stands the dishwasher. [Pébéo, Porcelaine 150 product information (25/02/2020)](https://www.jerrysartarama.com/media/pdfs/pebeo/porcelaine-150-pdf.pdf)
- **Water:** One wall-tile paint is made for wet areas too, with two coats, but water must not stand on it. [SCHÖNER WOHNEN, pep up renovation paint for tiles](https://test.schoener-wohnen-farbe.com/fileadmin/redaktion/tm_sd-sprachen/tm_2496_pep_up_fliesen_eng.pdf)
- **Heat:** Baked at 150 °C. What it stands for years behind a range is unknown. [Pébéo, Porcelaine 150 product information (25/02/2020)](https://www.jerrysartarama.com/media/pdfs/pebeo/porcelaine-150-pdf.pdf)
- **Sun:** Pébéo calls its colors very lightfast, but says nothing of outdoors. [Pébéo, Porcelaine 150 product information (25/02/2020)](https://www.jerrysartarama.com/media/pdfs/pebeo/porcelaine-150-pdf.pdf)
- **Cleaners:** Only cleaners without grit. [SCHÖNER WOHNEN, pep up renovation paint for tiles](https://test.schoener-wohnen-farbe.com/fileadmin/redaktion/tm_sd-sprachen/tm_2496_pep_up_fliesen_eng.pdf)
- **Food:** Only for faces that are not meant to touch food. [Pébéo, Porcelaine 150 product information (25/02/2020)](https://www.jerrysartarama.com/media/pdfs/pebeo/porcelaine-150-pdf.pdf)
- **Slip:** A floor with a coating put on after firing may only be used where it can be kept dry, unless the maker of the coating says otherwise. [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf)

Pages: [Pébéo, Porcelaine 150 product information (25/02/2020)](https://www.jerrysartarama.com/media/pdfs/pebeo/porcelaine-150-pdf.pdf), [SCHÖNER WOHNEN, pep up renovation paint for tiles](https://test.schoener-wohnen-farbe.com/fileadmin/redaktion/tm_sd-sprachen/tm_2496_pep_up_fliesen_eng.pdf), [ANSI A326.3-2021, slip of hard floors](https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf). All read 2026-12-26.

## At the kiln

- Fumes and heat of the kiln go straight outdoors by an exhaust fan. Cadmium and selenium, which make bright reds and oranges, give off more fumes than most metals. (https://doh.wa.gov/node/17081)
- Decals are fired in a room with air to the outdoors, and the kiln stays well vented up to 1000 °F (535 °C) while their film burns off. (https://theceramicshop.com/Decal_Info/Ceramic_Firing_Instructions_MDA.pdf)
- Glaze and clay dust is taken up with a HEPA vacuum or wet, never swept. (https://doh.wa.gov/node/17081)
- A kiln that once fired lead glaze can put lead on lead-free ware. Ask what an older kiln was used for. (https://www.fda.gov/food/environmental-contaminants-food/questions-and-answers-lead-glazed-traditional-pottery)
- Tile stays 1 in from heating elements, walls and the sensor. Unglazed pieces may touch each other. (https://ceramicartsnetwork.org/daily/article/Ten-Basics-of-Firing-Electric-Kilns)
- Leave 1 in or more between a shelf and the wall, and 2 in all round the tip of the thermocouple. (https://skutt.com/?p=30494)
- Open the kiln only when it is down to room temperature: tile can break from the shock. (https://ceramicartsnetwork.org/daily/article/Ten-Basics-of-Firing-Electric-Kilns)
- Set witness cones beside the tile about 2 in from the edge of the shelf, in the same place every time: they show the heat the tile really had. (https://skutt.com/?p=30494)

### Cones

Orton self supporting cones, heated at 60 °C (108 °F) an hour over the last 100 °C. From Orton's own chart, [Temperature Equivalent Chart for Orton Pyrometric Cones (°C)](https://cdn.shopify.com/s/files/1/0010/1931/4239/files/wall_chart_degreeC.pdf). Where a maker names only a cone, the degrees above come from here; heated faster, the same cone falls hotter. The witness cone beside the tile counts, not the display.

| Cone | °C |
|---|---|
| 022 | 586 |
| 021 | 600 |
| 020 | 626 |
| 019 | 678 |
| 018 | 715 |
| 017 | 738 |
| 016 | 772 |
| 015 | 791 |
| 014 | 807 |
| 013 | 837 |
| 012 | 861 |
| 011 | 875 |
| 010 | 903 |
| 09 | 920 |
| 08 | 942 |
| 07 | 976 |
| 06 | 998 |
| 05 1/2 | 1015 |
| 05 | 1031 |
| 04 | 1063 |
| 03 | 1086 |
| 02 | 1102 |
| 01 | 1119 |
| 1 | 1137 |
| 2 | 1142 |
| 3 | 1152 |
| 4 | 1162 |
| 5 | 1186 |
| 5 1/2 | 1203 |
| 6 | 1222 |
| 7 | 1239 |
| 8 | 1249 |
| 9 | 1260 |
| 10 | 1285 |

### Test tiles that came out

A result typed in counts for another tile only with the same way of making, the same cone and nearly the same color (within 4 Lab units, **our own limit**, not a standard). Another kiln, blank or thickness of color can still come out differently.

### How a load is worked out

A post of 1 in under the lowest shelf (Skutt), then shelf after shelf, each with the shortest post or the height of the setter over it. One size of tile to a shelf, so a load of mixed sizes can only be better. Everything about the kiln is typed by its owner; what is missing is asked for. The heating elements are not in the plan, though Skutt wants one between any two shelves.

## Murals of our own

Five pictures for a wall of tile, drawn by us in flat colors (`core/muralArt*.ts`): Hill country, Koi, Wisteria, Flower jar and Kitchen garden. Each is drawn anew for the size of the wall, ends at whole tiles, and keeps heads and faces off the joints. Pick one under **Murals** where a wall gets its painted or printed tile, or `picture_on_tile` through MCP. `node tools/mural-sheet.ts <folder>` in `app/` makes pictures of all five to look at. **None has been painted, printed or fired.** Grades of a fresh critic are in `docs/REVIEWS.md`.

## Not known, or not read

- The finest line of every method. Pébéo sells a marker with a 0.7 mm tip, which is the tip and not a promise of the line.
- What painting, screening or a decal does to the slip of a floor tile. Only a measured sample tells.
- China paint and fired decals outdoors, in frost, in sun and in pools; whether either lasts in a shower.
- UV ink and unfired paint behind a range; how long UV ink wears on tile; colors that are hard for UV ink.
- Tube lining: its cone. Raised lines on a floor and in a pool.
- Whether a given finished wall tile survives a second firing. No tile maker was found that says so. Digitalfire tells of a thick piece that cracked in a decal firing heated too fast, and of glazes that soften at decal heat.
- Whether a given bisque and glaze fit without crazing: only a test tile tells.
- Refused our reader, so not used: nmclay.com (the full firing chart of Fired On Images) and rustoleum.com (Tub & Tile limits). bigceramicstore.com sends its kiln pages on to an unrelated site: not followed.
