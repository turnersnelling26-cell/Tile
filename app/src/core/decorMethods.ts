// How a picture gets onto tile, and where a tile made that way may go. Every fact was read on the page named with it; docs/DECORATED.md has the same at length. What no page settles is said to be
// unknown. Where we refuse or warn without a page that does, the words say "our own caution" and the source is null.
import { coneRange } from './kiln.ts';

/** Those the owner can fire in their own kiln come first. */
export const METHOD_IDS = ['glaze-paint', 'overglaze', 'raised-line', 'screen', 'decal', 'ceramic-ink', 'sublimation', 'uv', 'cold-paint'] as const;
export type MethodId = typeof METHOD_IDS[number];
export type Place = { floor: boolean; /** Gets wet in use: shower, tub wall. */ wet: boolean; outdoors: boolean; /** Behind or beside a range or fireplace. */ heat: boolean; /** Under water all the time. */ pool?: boolean };
export type Verdict = { ok: 'yes' | 'care' | 'no' | 'unknown'; /** One or two plain sentences for a contractor. */ why: string; source: string | null };
export type Firing = { cone: string | null; celsius: [number, number] | null; words: string; source: string };
export type Limit = { about: 'wear' | 'water' | 'heat' | 'sun' | 'cleaners' | 'food' | 'slip'; says: string; source: string | null };
export type Method = {
  id: MethodId; name: string; /** How it is done, in a line. */ short: string; ownKiln: boolean;
  /** True: the picture lies under or in the face of the tile and takes its shine. False: it lies on top and has a shine of its own. */ under: boolean;
  blank: string; firing: Firing[]; finestLine: { mm: number; source: string } | null; hardColors: string | null; limits: Limit[]; sources: { title: string; url: string; read: string }[];
};
export const READ_ON = '2026-12-26';

const PAGES = {
  strokeCoat: ['Mayco, Stroke & Coat', 'https://maycocolors.com/color/fired/stroke-coat/'],
  specialty: ['Mayco, Specialty Glazes & Accessories (2026)', 'https://www.maycocolors.com/wp-content/uploads/2026/03/Specialty_web.pdf'],
  silkscreens: ['Mayco, Designer Silkscreens instructions', 'https://glaserceramics.com/document/Mayco_Designer_Silk_Screens_Instructions.pdf'],
  overglazes: ['Mayco, Overglazes Information Guide', 'https://cdn.shopify.com/s/files/1/1023/7667/files/Mayco-Overglazes-Info-Guide.pdf'],
  overglazePage: ['Mayco, Overglazes', 'https://www.maycocolors.com/color/fired/overglazes/'],
  velvet: ['AMACO, Velvet Underglaze', 'https://amaco.com/asset/6650a99ec56e8'],
  dfUnderglaze: ['Digitalfire, Underglaze', 'https://digitalfire.com/glossary/underglaze'],
  dfMajolica: ['Digitalfire, Majolica', 'https://digitalfire.com/glossary/majolica'],
  dfOverglaze: ['Digitalfire, Overglaze', 'https://digitalfire.com/glossary/overglaze'],
  dfCuerda: ['Digitalfire, Cuerda Seca', 'https://digitalfire.com/glossary/cuerda+seca'],
  dfScreen: ['Digitalfire, Silk Screen Printing', 'https://digitalfire.com/glossary/silk+screen+printing'],
  dfDecals: ['Digitalfire, Ceramic Decals', 'https://digitalfire.com/glossary/ceramic+decals'],
  dfToner: ['Digitalfire, Decals (older page)', 'https://digitalfire.com/glossary/29'],
  tubeLining: ['Clay and Stone, Tube lining', 'https://www.clayandstone.co.uk/encyclopedia-ceramic-tiling/glossary/tube-lining'],
  chinaTests: ['Ceramics Monthly, Techno File: China Paint Tests', 'https://ceramicartsnetwork.org/ceramics-monthly/ceramics-monthly-article/techno-file-china-paint-tests'],
  chinaBook: ['Ceramic Arts Network, chapter on china paint', 'https://ceramicartsnetwork.org/docs/default-source/uploadedfiles/wp-content/uploads/2018/02/chinapaintchapter5.pdf'],
  milestone: ['Milestone Decal Art, firing instructions for ceramic', 'https://theceramicshop.com/Decal_Info/Ceramic_Firing_Instructions_MDA.pdf'],
  firedOn: ['Clay-King, Fired On Images laser decal paper', 'https://www.clay-king.com/product/fired-on-images-laser-decal-paper'],
  firedOnUk: ['Bath Potters, Decal Paper for Fired On Images', 'https://www.bathpotters.co.uk/decal-paper-for-fired-on-images/p1020'],
  handmade: ['Pratt + Larson, Usage + Installation Guide (8.28.2025)', 'https://prattandlarson.com/wp-content/uploads/2025/09/Pratt-Larson-Usage-Installation-Guide-9.2025.pdf'],
  motawi: ['Motawi Tileworks, questions and answers', 'https://motawi.com/pages/faq'],
  picturedHome: ['PicturedTile, kiln-fired tile printing', 'https://www.picturedtile.com'],
  picturedFaq: ['PicturedTile, questions and answers', 'https://picturedtile.com/?p=34'],
  picturedOut: ['PicturedTile, outdoor and pool tile', 'https://picturedtile.com/outdoor-pool-tiles/'],
  tilemuse: ['Tile Muse, questions and answers', 'https://tilemuse.com/pages/faq'],
  blanks: ['Johnson Plastics Plus, questions on sublimation tile', 'https://www.jpplus.com/mwdownloads/download/link/id/728/'],
  muralStore: ['Tile Mural Store, about the tiles', 'https://www.tilemuralstore.com/?p=170'],
  mimaki: ['Mimaki, weather resistance of UV ink', 'https://singapore.mimaki.com/support/faq/ink/entry-58452.html'],
  roland: ['Roland DG, ECO-UV ink', 'https://www.rolanddg.eu/en-em/products/inks/eco-uv-inks/features'],
  rolandPrimer: ['Roland DG, UV printing guide, primer', 'https://downloadcenter.rolanddg.com/contents/manuals/UV-Guide_USE_EN_R1/pcc1604910104079.html'],
  printAll: ['Digital Output, Can You Print it All?', 'https://digitaloutput.net/can-you-print-it-all'],
  pebeo: ['Pébéo, Porcelaine 150 product information (25/02/2020)', 'https://www.jerrysartarama.com/media/pdfs/pebeo/porcelaine-150-pdf.pdf'],
  pepup: ['SCHÖNER WOHNEN, pep up renovation paint for tiles', 'https://test.schoener-wohnen-farbe.com/fileadmin/redaktion/tm_sd-sprachen/tm_2496_pep_up_fliesen_eng.pdf'],
  slip: ['ANSI A326.3-2021, slip of hard floors', 'https://cdn.shopify.com/s/files/1/0019/0123/2185/files/ANSI_A326.3_2021_February_2022_Locked.pdf'],
  lead: ['21 CFR 109.16, ornamental and decorative ceramicware', 'https://www.law.cornell.edu/cfr/text/21/109.16'],
} as const;
const at = (p: keyof typeof PAGES): string => PAGES[p][1];
const pages = (...ids: (keyof typeof PAGES)[]) => ids.map(id => ({ title: PAGES[id][0], url: PAGES[id][1], read: READ_ON }));
/** A firing named by its cones: the degrees are those of Orton's chart (kiln.ts), so that they agree with the order of firings. */
const byCone = (cone: string, words: string, page: keyof typeof PAGES): Firing => ({ cone, celsius: coneRange(cone), words, source: at(page) });

// What several methods share. A fired glaze over the color is the same glaze whoever drew under it.
const SLIP: Limit = { about: 'slip', says: 'A level floor indoors that is walked on wet needs a measured wet DCOF of 0.42 or more, unless its maker declares it fit; outdoors 0.55 is the usual least. No page says what a painted or printed face does to that number, so a finished sample has to be measured.', source: at('slip') };
const COATED: Limit = { about: 'slip', says: 'A floor with a coating put on after firing may only be used where it can be kept dry, unless the maker of the coating says otherwise.', source: at('slip') };
const CARE: Limit = { about: 'cleaners', says: 'Cleaners without grit and without acid.', source: at('handmade') };
const LEAD: Limit = { about: 'food', says: 'Lead is used in some glazes and decals and can get into food. Use color its maker calls lead-free and safe for food on a counter or near one.', source: at('lead') };
const FROST: Limit = { about: 'water', says: 'Tile that takes up water can break in frost. That is decided by the blank, not by the color on it.', source: at('handmade') };
const NO_SUN: Limit = { about: 'sun', says: 'What the sun does to it is unknown: no page we read says.', source: null };

export const METHODS: Record<MethodId, Method> = {
  'glaze-paint': {
    id: 'glaze-paint', name: 'Painted under or in the glaze', short: 'Underglaze on bisque with a clear glaze over it, or glaze color painted on bisque or on a raw white glaze, fired once more.', ownKiln: true, under: true,
    blank: 'Unglazed bisque tile, fired to the cone the glaze maker names, or your own clay. Not finished wall tile, which is glazed already.',
    firing: [
      byCone('06/05', 'Mayco Stroke & Coat matures at cone 06/05. It can go as hot as cone 10, where colors shift.', 'strokeCoat'),
      byCone('05 to 10', 'AMACO Velvet underglaze, cone 05 to cone 10, most vibrant between 05 and 5. Its samples have LG-10 clear over it at cone 05, and HF-9 clear at 5 and 10.', 'velvet'),
      byCone('05', 'Majolica: color brushed on a raw white glaze, fired at cone 05. Its bisque is fired at cone 06 or 04.', 'dfMajolica'),
    ],
    finestLine: null, hardColors: 'Pinks and purples often shift or fade when Stroke & Coat is fired hotter than cone 06/05. Some Velvet colors burn out toward cone 10.',
    limits: [
      { about: 'wear', says: 'Glazes for floors differ: a maker of hand-glazed tile allows most of its own on house floors and rules some out, and dark ones show wear sooner.', source: at('handmade') },
      { about: 'water', says: 'The clear glaze keeps water out as long as it does not craze. Crackled glaze has to be sealed before and after grouting, and again over the years.', source: at('handmade') }, FROST,
      { about: 'heat', says: 'Hand-glazed tile is made for fireplaces too: one maker says the heat does not harm it.', source: at('motawi') }, NO_SUN, CARE,
      { about: 'food', says: 'Velvet is approved for food under AMACO LG-10 or HF-9 clear.', source: at('velvet') }, { about: 'food', says: 'Stroke & Coat is suitable for dinnerware when fired as Mayco says.', source: at('strokeCoat') }, SLIP,
    ],
    sources: pages('strokeCoat', 'velvet', 'dfUnderglaze', 'dfMajolica', 'handmade', 'motawi', 'slip'),
  },
  overglaze: {
    id: 'overglaze', name: 'China paint over the glaze', short: 'Painted on tile that is glazed and fired already, then fired again much cooler. Often in several thin coats, each with a firing of its own.', ownKiln: true, under: false,
    blank: 'Glazed and fired tile, finished wall tile too. A glaze that softens at the cone of the paint spoils it, so fire one test tile of the same box.',
    firing: [
      { cone: '018', celsius: [704, 732], words: 'China paints, lusters and metals fire at cone 018, about 1300 to 1350 °F.', source: at('dfOverglaze') },
      { cone: '021 to 012', celsius: [600, 852], words: 'China paint as a whole runs from cone 021 (600 °C) to cone 012 (852 °C). The label of the paint decides.', source: at('chinaTests') },
      byCone('019 to 018', 'Mayco gold, over a fired glaze: cone 019 to 018. Mayco says since September 2024 that it is giving these up.', 'overglazePage'),
    ],
    finestLine: null, hardColors: 'Bright reds and oranges come from cadmium and hardly ever mix with other colors. Pinks and purples come from gold.',
    limits: [
      { about: 'wear', says: 'The color is a thin layer on top. Of its gold and luster Mayco says hard scrubbing can take it off and that it wears away in the dishwasher in the end.', source: at('overglazes') },
      { about: 'water', says: 'No page speaks of showers. Mayco lets its overglazes be washed again and again, without hard scrubbing.', source: at('overglazes') },
      { about: 'heat', says: 'It was fired far hotter than a wall by a range gets, but no page speaks of ranges.', source: null }, NO_SUN,
      { about: 'cleaners', says: 'No hard scrubbing.', source: at('overglazes') }, LEAD, SLIP,
    ],
    sources: pages('dfOverglaze', 'chinaTests', 'chinaBook', 'overglazes', 'overglazePage', 'lead', 'slip'),
  },
  'raised-line': {
    id: 'raised-line', name: 'Lines that hold the glazes apart', short: 'Cuerda seca: lines of wax or oil with black stain on bisque, glaze filled in between. Tube lining: raised lines of slip, fired, then filled with glaze and fired again.', ownKiln: true, under: true,
    blank: 'Unglazed bisque tile that lies flat. Terra cotta is what cuerda seca is mostly made on.',
    firing: [
      byCone('04', 'Cuerda seca is most often fired at cone 04. The wax or oil burns away and the black line melts onto the tile.', 'dfCuerda'),
      byCone('06 to 10', 'Mayco Designer Liner, for drawn lines, cone 06 to 10. Left without glaze it stays matte.', 'specialty'),
      { cone: null, celsius: null, words: 'Tube lining is fired once to harden the lines and again with the glaze. The page names no cone: take the one of your slip and glaze.', source: at('tubeLining') },
    ],
    finestLine: null, hardColors: null,
    limits: [
      { about: 'wear', says: 'How the lines stand up to feet is unknown. Raised ones take the wear first, which is our own caution.', source: null },
      { about: 'water', says: 'The black line has to be melted fast: with too little frit in it, it does not bond to the tile, and with too much it bleeds into the colors.', source: at('dfCuerda') }, FROST,
      { about: 'heat', says: 'Hand-glazed tile is made for fireplaces too: one maker says the heat does not harm it.', source: at('motawi') }, NO_SUN, CARE,
      { about: 'food', says: 'Designer Liner is safe for dinnerware only with a clear glaze over it.', source: at('specialty') }, SLIP,
    ],
    sources: pages('dfCuerda', 'tubeLining', 'specialty', 'handmade', 'motawi', 'slip'),
  },
  screen: {
    id: 'screen', name: 'Silk screen with ceramic color', short: 'Underglaze or glaze color thickened to a paste and pushed through a screen onto bisque, then glazed clear and fired. Best for a pattern that repeats.', ownKiln: true, under: true,
    blank: 'Flat bisque tile without glaze, wiped with a damp sponge. It also works on a glaze that does not run.',
    firing: [
      byCone('06/05', 'The paste keeps the properties of the color in it: Stroke & Coat with Mayco AC-310 medium matures at cone 06/05.', 'strokeCoat'),
      byCone('05 to 10', 'AMACO Velvet can be dried to a thick screening ink, and fires at cone 05 to 10.', 'velvet'),
    ],
    finestLine: null, hardColors: 'Light colors such as pinks, tans and light yellow come out weaker than dark ones.',
    limits: [
      { about: 'wear', says: 'Under a clear glaze it wears as that glaze does. Glazes for floors differ, and dark ones show wear sooner.', source: at('handmade') },
      { about: 'water', says: 'The clear glaze keeps water out as long as it does not craze. Crackled glaze has to be sealed before and after grouting.', source: at('handmade') }, FROST,
      { about: 'heat', says: 'Hand-glazed tile is made for fireplaces too: one maker says the heat does not harm it.', source: at('motawi') }, NO_SUN, CARE,
      { about: 'food', says: 'Velvet is approved for food under AMACO LG-10 or HF-9 clear.', source: at('velvet') }, SLIP,
    ],
    sources: pages('silkscreens', 'strokeCoat', 'velvet', 'dfScreen', 'handmade', 'motawi', 'slip'),
  },
  decal: {
    id: 'decal', name: 'Fired-on decals', short: 'Printed with ceramic color or iron toner on decal paper, slid wet onto glazed tile, dried and fired on.', ownKiln: true, under: false,
    blank: 'Glazed and fired tile, finished wall tile too. White or light, because most decal colors are somewhat see-through.',
    firing: [
      { cone: '018 to 016', celsius: [800, 800], words: 'Milestone decals, standard: 30 °C an hour to 120 °C and hold 20 minutes, 120 °C an hour to 370 °C and hold 15, then 540 °C an hour to 800 °C (1470 °F) and hold 15.', source: at('milestone') },
      { cone: '019', celsius: [770, 770], words: 'Milestone digital decals that are safe for food: the same two steps, then as fast as possible to 770 °C (1420 °F) without a hold.', source: at('milestone') },
      byCone('08 to 05', 'Iron toner from a black laser printer on Fired On Images paper, on ceramic wall tile: cone 08 to 05.', 'firedOn'),
      byCone('03 to 1', 'The same on porcelain, stoneware and floor tile: cone 03 to 1.', 'firedOn'),
    ],
    finestLine: null, hardColors: 'Iron toner only gives sepia brown, and only a toner with iron oxide or ferrite leaves anything after firing. Ceramic colors are somewhat see-through, so they need a white or light tile.',
    limits: [
      { about: 'wear', says: 'It lies on top, takes all the wear, and is worn and attacked sooner than the glaze under it.', source: at('dfDecals') },
      { about: 'water', says: 'No page speaks of showers.', source: null },
      { about: 'heat', says: 'It was fired far hotter than a wall by a range gets, but no page speaks of ranges.', source: null }, NO_SUN,
      { about: 'cleaners', says: 'Nothing that scratches: the picture is worn sooner than glaze.', source: at('dfDecals') },
      { about: 'food', says: 'The seller of Fired On Images paper calls its prints food safe once fired. For other decals the label decides: lead is used in some.', source: at('firedOnUk') }, SLIP,
    ],
    sources: pages('dfDecals', 'dfToner', 'milestone', 'firedOn', 'firedOnUk', 'lead', 'slip'),
  },
  'ceramic-ink': {
    id: 'ceramic-ink', name: 'Printed with ceramic ink by a print shop', short: 'A shop prints ceramic pigment on tile, glazes it and fires it, so the picture is in the glaze.', ownKiln: false, under: true,
    blank: 'The shop’s own ceramic or porcelain tile. Ask before you send yours: a piece has to be tested first.',
    firing: [{ cone: null, celsius: null, words: 'Fired by the shop at over 1600 °F (871 °C).', source: at('picturedHome') }],
    finestLine: null, hardColors: 'An exact match to a screen, a paper print or a tile you have cannot be promised.',
    limits: [
      { about: 'wear', says: 'Resists scratches but is not proof against them: tile, finish and cleaning all count.', source: at('picturedFaq') },
      { about: 'water', says: 'The shop sells it for showers and wet rooms. The waterproofing behind it is still needed.', source: at('picturedFaq') },
      { about: 'heat', says: 'One shop calls its fired porcelain highly resistant to extremes of temperature.', source: at('tilemuse') },
      { about: 'sun', says: 'Porcelain for outdoors. One shop keeps its ceramic murals indoors because they are not protected from the sun.', source: at('tilemuse') },
      { about: 'cleaners', says: 'Unknown: the shop says to ask for the care of your order.', source: at('picturedFaq') },
      { about: 'food', says: 'Unknown: no page we read says.', source: null }, SLIP,
    ],
    sources: pages('picturedHome', 'picturedFaq', 'picturedOut', 'tilemuse', 'slip'),
  },
  sublimation: {
    // The dye goes into the coating of the blank, which keeps the shine it was bought with. That is why it counts as `under`, though no glaze lies over it.
    id: 'sublimation', name: 'Dye sublimation on coated tile', short: 'Dye printed on paper and pressed hot into the plastic coating of a special tile. No kiln.', ownKiln: false, under: true,
    blank: 'Tile sold for sublimation, with its coating. Ordinary tile from the store does not take the dye.',
    firing: [], finestLine: null, hardColors: 'On off-white matte porcelain colors come out muted.',
    limits: [
      { about: 'wear', says: 'Can be scratched. The glossy kind is so soft that its seller advises against grouting it.', source: at('blanks') },
      { about: 'water', says: 'Matte ceramic is sold for shower walls and splashes, matte porcelain for everything wet.', source: at('blanks') },
      { about: 'heat', says: 'Above 200 degrees the dye can begin to wander over time (the page does not say °F or °C). Another shop allows up to 300 degrees at a fireplace.', source: at('blanks') },
      { about: 'sun', says: 'Not for outdoors or direct sun.', source: at('blanks') },
      { about: 'cleaners', says: 'A soft cloth and ordinary household cleaner.', source: at('muralStore') },
      { about: 'food', says: 'Unknown: no page we read says.', source: null }, COATED,
    ],
    sources: pages('blanks', 'muralStore', 'picturedHome', 'slip'),
  },
  uv: {
    id: 'uv', name: 'UV print on finished tile', short: 'A flatbed printer lays ink on finished tile and hardens it with UV light. No kiln.', ownKiln: false, under: false,
    blank: 'Finished tile, cleaned of grease. Glazed tile needs a primer first.',
    firing: [], finestLine: null, hardColors: null,
    limits: [
      { about: 'wear', says: 'The ink lies on top. How long it lasts under wear on tile is unknown.', source: null },
      { about: 'water', says: 'Of its hard UV ink Mimaki says rain gets in between the ink and what it is printed on. Its flexible ink holds up better.', source: at('mimaki') },
      { about: 'heat', says: 'Unknown: no page we read says.', source: null },
      { about: 'sun', says: 'Roland gives its ink up to two years outdoors, with a layer of gloss over it.', source: at('roland') },
      { about: 'cleaners', says: 'It may need one more coating over it to stand up to cleaners.', source: at('printAll') },
      { about: 'food', says: 'Unknown: no page we read says.', source: null }, COATED,
    ],
    sources: pages('mimaki', 'roland', 'rolandPrimer', 'printAll', 'slip'),
  },
  'cold-paint': {
    id: 'cold-paint', name: 'Paint that is not fired in a kiln', short: 'Craft paint or tile paint on finished tile, dried in the air or baked in a kitchen oven.', ownKiln: false, under: false,
    blank: 'Finished tile without grease. Pébéo Porcelaine 150 needs a surface that stands 150 °C if it is baked.',
    firing: [], finestLine: null, hardColors: null,
    limits: [
      { about: 'wear', says: 'Pébéo asks for light washing without soaking if it is only air-dried. Baked for 35 minutes at 150 °C it stands the dishwasher.', source: at('pebeo') },
      { about: 'water', says: 'One wall-tile paint is made for wet areas too, with two coats, but water must not stand on it.', source: at('pepup') },
      { about: 'heat', says: 'Baked at 150 °C. What it stands for years behind a range is unknown.', source: at('pebeo') },
      { about: 'sun', says: 'Pébéo calls its colors very lightfast, but says nothing of outdoors.', source: at('pebeo') },
      { about: 'cleaners', says: 'Only cleaners without grit.', source: at('pepup') },
      { about: 'food', says: 'Only for faces that are not meant to touch food.', source: at('pebeo') }, COATED,
    ],
    sources: pages('pebeo', 'pepup', 'slip'),
  },
};

// ---- Where it may go ----

type On = 'dry' | 'wet' | 'floor' | 'wetFloor' | 'outdoors' | 'heat' | 'pool';
const say = (ok: Verdict['ok'], why: string, page: keyof typeof PAGES | null = null): Verdict => ({ ok, why, source: page && at(page) });
const GLAZED: Record<Exclude<On, 'dry'>, Verdict> = {
  wet: say('yes', 'The color lies under a fired glaze, and makers of hand-glazed tile sell such glazes for shower walls. If your glaze crazes, seal it.', 'handmade'),
  floor: say('care', 'Only with a glaze that is made for floors: a maker of hand-glazed tile rules some of its own out, and dark ones show wear.', 'handmade'),
  wetFloor: say('care', 'A floor walked on wet needs a measured wet DCOF of 0.42 or more, outdoors usually 0.55. Have a finished tile measured, yours has no number yet.', 'slip'),
  outdoors: say('care', 'Only on a blank that stands frost, where it freezes: a maker of hand-glazed tile rules its own out there.', 'handmade'),
  heat: say('yes', 'Fired glaze is not harmed by the heat: one maker of hand-glazed tile makes it for fireplaces.', 'motawi'),
  pool: say('care', 'Only where it never freezes, and only with a glaze that acid does not etch.', 'handmade'),
};
const RULES: Record<MethodId, Record<On, Verdict>> = {
  'glaze-paint': { dry: say('yes', 'The color lies under a fired glaze.', 'dfUnderglaze'), ...GLAZED },
  overglaze: {
    dry: say('yes', 'The color is fired onto the glaze. Clean it without hard scrubbing.', 'overglazes'),
    wet: say('care', 'The color lies on top of the glaze. Its maker lets it be washed, but hard scrubbing takes gold and luster off, and showers get scrubbed.', 'overglazes'),
    floor: say('no', 'The color lies on top of the glaze, where feet and grit wear it off. No page we read rules it out: this is our own caution.'),
    wetFloor: say('no', 'The color lies on top of the glaze, where feet and grit wear it off. No page we read rules it out: this is our own caution.'),
    outdoors: say('unknown', 'No page we read says how china paint stands sun, rain and frost.'),
    heat: say('care', 'The heat of a range is far below its firing, but grease gets scrubbed there and hard scrubbing can take the color off.', 'overglazes'),
    pool: say('unknown', 'No page we read says how china paint stands pool water.'),
  },
  'raised-line': {
    dry: say('yes', 'The colors are fired glaze, held apart by the lines.', 'dfCuerda'), ...GLAZED,
    wet: say('care', 'The glaze stands water, but a black line with too little frit does not bond to the tile. Scrub a fired test tile first.', 'dfCuerda'),
    pool: say('unknown', 'No page we read says how the lines between the glazes stand pool water.'),
  },
  screen: { dry: say('yes', 'The color is fired with the tile, best under a clear glaze.', 'silkscreens'), ...GLAZED },
  decal: {
    dry: say('yes', 'The picture is fired onto the glaze. Clean it with nothing that scratches.', 'dfDecals'),
    wet: say('care', 'The picture lies on top of the glaze and is worn and attacked sooner than glaze. No page speaks of showers, so try one tile first.', 'dfDecals'),
    floor: say('no', 'The picture lies on top of the glaze, where feet and grit wear it off. No page we read rules it out: this is our own caution.'),
    wetFloor: say('no', 'The picture lies on top of the glaze, where feet and grit wear it off. No page we read rules it out: this is our own caution.'),
    outdoors: say('unknown', 'No page we read says how a fired decal stands sun, rain and frost.'),
    heat: say('care', 'The heat of a range is far below its firing, but grease gets scrubbed there and the picture is worn sooner than glaze.', 'dfDecals'),
    pool: say('unknown', 'No page we read says how a fired decal stands pool water.'),
  },
  'ceramic-ink': {
    dry: say('yes', 'The picture is fired into the glaze.', 'picturedHome'),
    wet: say('yes', 'The picture is fired into the glaze, and the shop sells it for showers.', 'picturedHome'),
    floor: say('care', 'Only on porcelain the shop sells for floors. Tell it where the tile goes.', 'picturedHome'),
    wetFloor: say('care', 'A floor walked on wet needs a measured wet DCOF of 0.42 or more, outdoors usually 0.55. Ask the shop for the number of the printed tile.', 'slip'),
    outdoors: say('care', 'Only on porcelain made for outdoors: one shop keeps its ceramic murals indoors.', 'tilemuse'),
    heat: say('yes', 'The picture is fired in, and one shop calls its porcelain highly resistant to extremes of temperature.', 'tilemuse'),
    pool: say('care', 'Only tile the shop makes for pools: water, sun and cleaners ask much more of a print there.', 'picturedOut'),
  },
  sublimation: {
    dry: say('yes', 'Good on a dry wall. Take the matte kind: the glossy one is scratched by grouting.', 'blanks'),
    wet: say('care', 'Only the matte kinds are sold for showers. The glossy one is scratched by grout and by cleaning.', 'blanks'),
    floor: say('no', 'Its seller calls the matte kind a wall tile, and the glossy one is too soft even to grout. It sells only its glass tile for floors.', 'blanks'),
    wetFloor: say('no', 'It has a coating put on after firing. The floor standard allows that only where it can be kept dry, unless the maker of the coating says otherwise.', 'slip'),
    outdoors: say('no', 'Its seller does not recommend it outdoors or in direct sun.', 'blanks'),
    heat: say('care', 'Its seller says the dye can begin to wander above 200 degrees. Fine for cooking on a wall, not close to a fire or a burner.', 'blanks'),
    pool: say('unknown', 'No page we read speaks of pools.'),
  },
  uv: {
    dry: say('yes', 'Good on a dry wall, with a primer under the ink on glazed tile.', 'printAll'),
    wet: say('no', 'Mimaki says of its hard UV ink that rain gets in between the ink and what it is printed on, and a shower is wet every day. Only if the printer promises it for showers in writing.', 'mimaki'),
    floor: say('no', 'The ink lies on top of the tile, where feet and grit wear it off. No page we read rules it out: this is our own caution.'),
    wetFloor: say('no', 'It is a coating put on after firing. The floor standard allows that only where it can be kept dry, unless the maker of the coating says otherwise.', 'slip'),
    outdoors: say('no', 'Mimaki says its hard UV ink has very little resistance to weather.', 'mimaki'),
    heat: say('unknown', 'No page we read says how the ink stands the heat behind a range.'),
    pool: say('no', 'Mimaki says of its hard UV ink that rain already gets in between the ink and what it is printed on.', 'mimaki'),
  },
  'cold-paint': {
    dry: say('yes', 'Good on a dry wall that is not scrubbed. Baked paint holds better than air-dried.', 'pebeo'),
    wet: say('care', 'Only a tile paint whose maker names wet walls, in two coats, and where no water stands. Craft paint that is only air-dried must not be soaked.', 'pepup'),
    floor: say('no', 'The maker of a paint for wall tile says it is not suitable for floor tile.', 'pepup'),
    wetFloor: say('no', 'It is a coating put on after firing. The floor standard allows that only where it can be kept dry, unless the maker of the coating says otherwise.', 'slip'),
    outdoors: say('no', 'The tile paint we read about is made for rooms indoors, and no page names one of these paints for outdoors.', 'pepup'),
    heat: say('unknown', 'It is baked at 150 °C at most. No page we read says how it stands years behind a range.'),
    pool: say('no', 'Water must not stand on it, says the maker of a tile paint.', 'pepup'),
  },
};
const RANK: Record<Verdict['ok'], number> = { yes: 0, care: 1, unknown: 2, no: 3 };

/** Everything the place asks of the tile, the worst first. A floor outdoors, in a pool or in a shower is walked on wet. */
export function reasons(id: MethodId, place: Place): Verdict[] {
  const r = RULES[id], soaked = place.wet || !!place.pool, on: On[] = [];
  if (place.floor) on.push(...soaked || place.outdoors ? ['wetFloor', 'floor'] as const : ['floor'] as const);
  if (place.pool) on.push('pool');
  if (soaked) on.push('wet');
  if (place.outdoors) on.push('outdoors');
  if (place.heat) on.push('heat');
  return (on.length ? on : ['dry'] as const).map(o => r[o]).toSorted((a, b) => RANK[b.ok] - RANK[a.ok]); // equal ones stay in the order above
}
/** Whether tile made this way may go there: the worst of all that applies. */
export const judge = (id: MethodId, place: Place): Verdict => reasons(id, place)[0];
/** All methods for a place: those that suit first, then those with care, not known and ruled out, and the ones for the own kiln first within each. */
export const suits = (place: Place): { method: Method; verdict: Verdict }[] => METHOD_IDS.map(id => ({ method: METHODS[id], verdict: judge(id, place) }))
  .toSorted((a, b) => RANK[a.verdict.ok] - RANK[b.verdict.ok] || +b.method.ownKiln - +a.method.ownKiln);
