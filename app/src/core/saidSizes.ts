// Rough sizes the way people say them, “about 5 by 3, eight foot ceiling”, “a normal tub”, “ten feet of counter”, for the space a design starts with.
//
// Asks for no more than a design needs (`NEEDED`). What nobody said gets the usual size the app starts such a space with and is named as ours; a number that could not be placed is named too.
import { formatLength, tidy, type Units } from './units.ts';

export const SPOTS = { shower: 'Shower', tub: 'Tub surround', backsplash: 'Backsplash', floor: 'Floor', entry: 'Entry', patio: 'Patio', fireplace: 'Fireplace', steps: 'Steps' } as const;
export type Spot = keyof typeof SPOTS;
type Key = 'width' | 'depth' | 'height';
/** What a design really turns on: which cuts fall where, and how large a pattern may be. The rest can wait for the tape. A tub is nearly always the same, so nothing is asked for. */
export const NEEDED: Record<Spot, Key[]> = { shower: ['width', 'depth'], tub: [], backsplash: ['width'], floor: ['width', 'depth'], entry: ['width', 'depth'], patio: ['width', 'depth'], fireplace: ['width', 'height'], steps: ['width'] };
export const USES: Record<Spot, Key[]> = { shower: ['width', 'depth', 'height'], tub: ['width', 'depth', 'height'], backsplash: ['width', 'height'], floor: ['width', 'depth'], entry: ['width', 'depth'], patio: ['width', 'depth'], fireplace: ['width', 'height'], steps: ['width'] };
const NAME: Record<Spot, Partial<Record<Key, string>>> = { shower: { width: 'width along the back wall', depth: 'depth to the entrance', height: 'height of the tile' }, tub: { width: 'length of the tub', depth: 'width of the tub', height: 'top of the tile from the floor' }, backsplash: { width: 'length along the counter', height: 'height of the tile over the counter' }, floor: {}, entry: {}, patio: {}, fireplace: {}, steps: {} };
/** Inches. Our own usual sizes; those of a shower, tub, backsplash, room and fireplace are what the app starts such a space with. */
const USUAL: Record<Spot, Partial<Record<Key, [number, number]>>> = { shower: { width: [60, 1500], depth: [36, 900], height: [84, 2100] }, tub: { width: [60, 1500], depth: [30, 750], height: [84, 2100] }, backsplash: { width: [96, 2400], height: [18, 450] }, floor: { width: [120, 3000], depth: [96, 2400] }, entry: { width: [72, 1800], depth: [60, 1500] }, patio: { width: [144, 3600], depth: [120, 3000] }, fireplace: { width: [60, 1500], height: [54, 1350] }, steps: { width: [48, 1200] } };
/** mm: a tub longer than this is hardly ever sold, so such a length is asked about. A wall lower than the second does not reach a ceiling. Our own limits. */
const LONG_TUB = 1880, LOW_CEILING = 1950;
/** Before a number that says how high the tile goes: “to the ceiling, 8 feet”, “tiled to 8 feet”, “goes up 7 feet”. */
const TO_CEILING = /\b(?:ceilings?|height|roof)\b([^\d;]{0,24})$/, UP_TO = /(?:\bup(?: to)?|\b(?:tiled?|walls?|goes|going|runs?|running|reach\w*)\b[^\d,;.]{0,24}\bto) (?:about |around |roughly |maybe |almost |the )*$/;
/** Words that turn to another part of the room, so that what follows is no longer the height. */
const ANOTHER = /\b(tub|bath|shower|floor|room|wide|width|long|length|deep|depth|walls?|counter|niches?|bench|seat|window|door|curb|across|by|pan)\b/;
/** mm: smaller or larger than this is another thing, or a slip. */
const LIMITS: Record<Key, [number, number]> = { width: [300, 30000], depth: [300, 30000], height: [75, 6000] }, BATH: Record<Key, [number, number]> = { width: [600, 30000], depth: [600, 30000], height: [1200, 6000] };
/** A tub that stands free before a wall: then the wall is measured, not the tub. */
export const FREE_TUB = /\b(?:free ?-?standing|claw ?-?foot|stand-?alone) (?:[a-z]+ )?(?:bath)?tub\b/i;
export const limits = (spot: Spot) => spot === 'shower' || spot === 'tub' ? BATH : LIMITS;

export type SaidSizes = { units: Units; /** What add_space takes for it, in the units of `space`, every length as “1524 mm”. */ space: Record<string, unknown>; /** How it was read. */ read: string[]; /** Ours, because nobody said it. */ assumed: string[]; /** Named or meant for something else, and used for nothing. */ unused: string[]; /** Worth asking the customer, because the design turns on it. */ ask: string[] };

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
/** Numbers in words, fractions and curly quotes as plain digits. */
export function digits(s: string): string {
  const small = ONES.slice(1, 10).join('|'), all = ONES.slice(1).join('|'), tens = TENS.slice(2).join('|');
  return s.toLowerCase().replace(/[′’]/g, "'").replace(/[″”“]/g, '"').replace(new RegExp(`\\b(${tens})(?:[ -](${small}))?\\b`, 'g'), (_, t: string, o?: string) => String(TENS.indexOf(t) * 10 + (o ? ONES.indexOf(o) : 0)))
    .replace(new RegExp(`\\b(${all})(?=[ -](?!of\\b|piece\\b|wall\\b|side\\b))`, 'g'), w => String(ONES.indexOf(w))).replace(new RegExp(`\\b(${all})(?=[,.;]|$)`, 'g'), w => String(ONES.indexOf(w)))
    .replace(/(\d+) (feet|foot|ft|inches|inch|in|meters?) and a half/g, '$1.5 $2').replace(/(\d+) and a half/g, '$1.5').replace(/(\d+) and a quarter/g, '$1.25').replace(/(\d)-(?=[a-z])/g, '$1 ').replace(/(\d+)[ -](\d+)\/(\d+)/g, (_, a, b, c) => String(+a + +b / +c)).replace(/½/g, '.5').replace(/\ban? (?=(?:foot|inch) (?:wide|tall|high|deep|long|and|by|square|off|up)\b)/g, '1 ').replace(/\((\d+)\)/g, ' $1 ').replace(/(\d\s*(?:"|'|in\b|cm\b|mm\b)?)\s*([wdhl])\b(?!['’])/g, (_, n: string, l: string) => `${n} ${{ w: 'wide', d: 'deep', h: 'high', l: 'long' }[l]}`).replace(/(\d+),(\d{3})\b/g, '$1$2')
    // “The ceiling is nine two”, “seven ten”.
    .replace(/\b(ceilings?(?: height)?(?: is| are|:|,| at| of)*) (\d) (\d{1,2})(?=\s*(?:[.,;]|and\b|$))/g, '$1 $2 ft $3 in');
}
// ---- Numbers that measure something else ----
const N = String.raw`\d*\.?\d+`, U = String.raw`(?:ft\b\.?|foot\b|feet\b|'|inch(?:es)?\b|in\b\.?(?!\s+(?:the|a|my|our)\b)|"|cm\b|mm\b|m\b|met(?:er|re)s?\b)`, LONG = String.raw`${N}\s*${U}?(?:\s*${N}\s*(?:"|inch(?:es)?\b|in\b))?`, TIMES = String.raw`(?:${LONG}\s*(?:x|×|by)\s*${LONG}(?:\s*(?:x|×|by)\s*${LONG})?)`, SOME = String.raw`(?:about |around |roughly |only |just |now |almost |nearly |over |under )*`;
const TILE = String.raw`(?:(?:floor |wall |field )?tiles?|porcelains?|ceramics?|mosaics?|subways?|zellige|hex(?:es|agons?)?|penn(?:y|ies)|pickets?|bricks?|planks?|slabs?|marbles?|travertine|limestone|slate|terrazzo|bullnose|herringbone|chevron|sheets?|pebbles?|[a-z]+[- ]look)\b`, OF_SPACE = 'showers?|tubs?|bath\\w*|spaces?|rooms?|floors?|walls?|niches?|bench|window|with|and|in|on|for|of|to|by|x|the|a|wide|deep|tall|high|long|stall|pan|area|alcove|surround|counter|backsplash|kitchen|ceilings?|foot|feet|ft|tile';
const ELSE: [RegExp, boolean][] = [
  // Phone numbers, money, years, ages, how tall somebody is, how many of what is not measured.
  [/\b\d{3}[-. ]\d{3}[-. ]\d{4}\b|\b\d{3}-\d{4}\b/g, false], [/\$\s*[\d.,]+\s*(?:k\b|thousand\b|grand\b)?/g, false], [new RegExp(`\\bbudget (?:of |is |was )?${SOME}${N}`, 'g'), false], [/\b(?:built|house|home|from|since|circa|in|the|of|a|early|late|around)\s+(?:in |about |around )?(?:18|19|20)\d\d(?:'?s)?\b(?!\s*(?:x|by|×|mm|cm|"|wide|deep|long|high))/g, false],
  [new RegExp(String.raw`\b(?:i am|i'm|he is|he's|she is|she's|we are|we're|(?:husband|wife|son|daughter|dad|father|mom|mother|partner|kid|tallest|client|customer)\w*(?: is| are|'s)?)\s+${SOME}${LONG}(?!\s*(?:x|by)\b)(?: tall)?`, 'g'), false],
  [new RegExp(String.raw`\b${N}\s*(?:%|(?:(?:small|little|young|big|old|teenage|grown|full|half|shower|rain|more|other|different|light|grab|business|happy) )*(?:percent|dollars?|bucks|grand|k\b|kids?|child(?:ren)?|boys?|girls?|sons?|daughters?|people|persons?|adults?|teens?|teenagers?|dogs?|cats?|days?|weeks?|months?|years?|yrs?|hours?|minutes?|times?|(?:bed|bath)rooms|baths|outlets?|heads?|showerheads?|colou?rs?|options?|designs?|ideas?|gallons?|gpm|sprays?|bars?|burners?|bottles?|boxes|coats?|corners|cabinets?|drawers?|tones?|kinds?|patterns?|sides?|lights?|stor(?:y|ies)|floors? up)\b)(?!['’]s? (?:wide|deep))`, 'g'), false],
  [new RegExp(String.raw`\b(?:both|couple|we|people|family)\b[^.;,\d]{0,20}${LONG}\s*tall\b`, 'g'), false], [/(?<![\d.])\d+\/\d+\b(?:\s*(?:inch(?:es)?\b|in\b|"))?/g, false],
  [/\b(?:[2-4] (?:tiled )?walls|1 corner)\b/g, false], [/\b[1-9] (?=(?:for|of|over|near|per|each|(?:on|at) (?:each|either|both))\b)/g, false], [/\b[1-9] (?=(?:(?!in\b|inch|ft\b|foot|feet|cm|mm|m\b|x\b|by\b)[a-z]+ ){0,2}(?:bench(?:es)?|drains?|doors?|shel(?:f|ves)|curbs?|seats?|ranges?|sinks?|stoves?|hoods?|steps? down)\b)/g, false], [new RegExp(String.raw`\bcounter\w*(?: ?tops?)?\s+(?:is |are |sits? |stands? )?(?:at )?${SOME}${LONG}\s*(?:high|tall|off the floor)\b`, 'g'), true],
  // Tile, by its size.
  [new RegExp(String.raw`(?:${N}\s*(?:sq(?:uare)?\.? ?(?:ft|feet|foot|m)|sqft|sf|m2)\s+of\s+)?\b(?:${TIMES}|${N}\s*(?:inch|in\b|"|cm|mm)?)\s*(?:(?!(?:${OF_SPACE})\b)[a-z-]+\s+){0,3}${TILE}(?!\s+(?:shower|tub|wall|surround|niche|bench))`, 'g'), true],
  [new RegExp(String.raw`\b${TILE}\s*(?:(?:size|in|is|are|around|about|maybe|like|will be|white|:)\s*)*${TIMES}(?!\s*(?:shower|tub|niche|bath\w*|space|room|stall|alcove|feet|foot|ft|wall|window)\b)`, 'g'), true], [new RegExp(String.raw`\b${N}\s*(?:sq(?:uare)?\.? ?(?:ft|feet|foot|m)|sqft|sf|m2)\s+of\s+${TIMES}`, 'g'), true],
];
const ROOM = new RegExp(String.raw`\b(?:(?:bath ?room|room|house|kitchen|hall(?:way)?|whole bath(?:room)?)\s+(?:itself\s+)?(?:is|measures|size|:|=)\s*${SOME}${TIMES}|${TIMES}\s*${U}?\s*(?:(?:hall|guest|master|kids|small|whole) )?(?:bath ?room|room|bath)\b)`, 'g');
/** The words (as `digits` gives them) without the numbers that measure nothing here: a year, three kids, 4x12 tile, the bathroom round a shower. They keep their places. What a designer may still want to know is named. */
export function withoutElse(spot: Spot, text: string): { text: string; named: string[] } {
  let left = text.replace(/\blinear (feet|foot|ft)\b/g, (s, u: string) => `${u} run`.padEnd(s.length)).replace(/\brough opening\b|\b(?:framed )?opening (?=(?:for the shower )?(?:is|of|measures)\b)/g, s => spot === 'shower' || spot === 'tub' ? 'space'.padEnd(s.length) : s); const named: string[] = [], blank = (find: RegExp, tell: boolean, by = ' ') => { left = left.replace(find, s => { /* “5' x 3' subway tile” is a shower, not a tile. */ if (tell && /\btile|subway|zellige|look\b/.test(s) && Number(/(\d*\.?\d+)\s*(?:'|ft\b|foot\b|feet\b)\s*(?:x|by|×)/.exec(s)?.[1] ?? 0) >= 2.5) return s; if (tell) named.push(s.trim().replace(/^of /, '')); return by.padEnd(s.length); }); };
  // “3.5 ft. Two benches”: the count goes, and the length before it is not that of the benches.
  for (const [find, tell] of ELSE) blank(find, tell, /bench/.test(find.source) && /shel/.test(find.source) ? ';' : ' ');
  // The height of a half wall, a shelf or a mirror is not that of the tile.
  blank(new RegExp(String.raw`\b(?:half|pony|knee)[- ]?walls?\s+(?:(?:is|of|about|at)\s+)*${LONG}(?:\s*(?:high|tall))?|\b(?:half|pony|knee)[- ]?walls?\b[^.;\d]{0,40}${LONG}\s*(?:high|tall)|\b${LONG}\s*(?:-\s*)?(?:high |tall )?(?:half|pony|knee)[- ]?walls?\b`, 'g'), false);
  // A bath in which only the room was measured: a tub asks about it (readSizes), a shower takes its usual size.
  if (spot === 'shower' || spot === 'tub' && /\d/.test(left.replace(ROOM, ' '))) blank(ROOM, true);
  // Of a shower a “bath” is the room round it; of a tub it is the tub.
  if (spot === 'shower') blank(new RegExp(String.raw`\b(?:(?:master|guest|hall|main|kids|primary) )?bath\s+(?:is|measures|size|:|=)\s*${SOME}${TIMES}`, 'g'), true); if (spot === 'backsplash') blank(new RegExp(String.raw`\bislands?\b[^.;,\d]{0,24}${TIMES}|\bislands?\b[^.;,\d]{0,24}${LONG}|\b(?:${TIMES}|${LONG})\s*(?:long |kitchen )?island\b`, 'g'), true);
  if (spot === 'fireplace') left = left.replace(/\b(?:from )?(?:the )?(?:floor )?(?:up )?to (?:the )?mantel(?: shelf)?(?: at| is|,)?/g, s => 'height'.padEnd(s.length));
  if (spot === 'fireplace') blank(new RegExp(String.raw`\b(?:firebox|(?:fire ?place )?opening|insert|hearth|mantel|tv)\b[^.;,\d]{0,20}(?:${LONG}\s*(?:wide|high|tall)\s*(?:x|by|and|,)?\s*${LONG}(?:\s*(?:wide|high|tall))?|${TIMES}|${LONG})`, 'g'), true);
  return { text: left, named };
}
type Said = { v: number; /** From the customer's words and not from the sizes: only taken when it says what it measures. */ loose?: boolean; unit: string | null; from: number; to: number; label?: string; words: string };
const MM: Record<string, number> = { ft: 304.8, in: 25.4, m: 1000, cm: 10, mm: 1 };
const unitOf = (u?: string) => !u ? null : /^(ft|foot|feet|')/.test(u) ? 'ft' : /^(in|")/.test(u) ? 'in' : /^cm|^cent/.test(u) ? 'cm' : /^mm|^mill/.test(u) ? 'mm' : 'm';
const UNIT = String.raw`(ft\b\.?|foot\b|feet\b|'|inch(?:es)?\b|in\b\.?(?!\s+(?:the|a|my|our)\b)|"|cm\b|centimet\w+|mm\b|millimet\w+|m\b|met(?:er|re)s?\b)`;

export function readSizes(spot: Spot, sizes: string, asked?: Units, words = '', /** Sizes that somebody who understood it gives, in mm: they win over what is read here. */ given: { width?: number; depth?: number; height?: number; count?: number; curb?: boolean } = {}): SaidSizes {
  const own = withoutElse(spot, digits(sizes)), talk = withoutElse(spot, digits(words)), text = `${own.text} ; ${talk.text}`, all: Said[] = [], unused: string[] = [...own.named, ...talk.named], read: string[] = [], assumed: string[] = [], find = new RegExp(String.raw`(\d*\.?\d+)\s*${UNIT}?(?:\s*(\d*\.?\d+)\s*(?:inch(?:es)?\b|in\b\.?|")|(?<=ft|foot|feet|')\s*(\d{1,2}(?:\.\d+)?)(?!\s*(?:${UNIT}|\d|\.\d|to\b|steps?|stairs?)))?`, 'g');
  for (const m of text.matchAll(find)) {
    let unit = unitOf(m[2]), v = Number(m[1]); const inch = m[3] ?? m[4], more = inch !== undefined && unit === 'ft';
    if (more) v += Number(inch) / 12;
    all.push({ v, unit, from: m.index, to: m.index + (inch !== undefined && !more ? m[1].length : m[0].length), words: m[0].trim() });
    if (inch !== undefined && !more) { const at = m.index + m[0].lastIndexOf(inch); all.push({ v: Number(inch), unit: 'in', from: at, to: m.index + m[0].length, words: m[0].slice(m[0].lastIndexOf(inch)).trim() }); }
  }
  // “5 to 6 feet”: the middle of it.
  for (let i = 0; i + 1 < all.length; i++) { const [a, b] = [all[i], all[i + 1]]; if (/^\s*(?:to|or|-|–)\s*(?:maybe |even )?$/.test(text.slice(a.to, b.from)) && b.v > a.v) { const mid = { ...b, v: (a.v + b.v) / 2, from: a.from, words: text.slice(a.from, b.to).trim() }; all.splice(i, 2, mid); read.push(`“${mid.words}” is taken in the middle.`); } }
  for (const s of all) if (s.from > own.text.length) s.loose = true;
  const joined = (i: number) => i + 1 < all.length && /^\s*(?:wide|across|deep|long|high|tall)?\s*,?\s*(?:by|x|×)\s*(?:about |maybe |roughly |around )?$/.test(text.slice(all[i].to, all[i + 1].from));
  // A pair that is a usual size of tile, after the size of the space or in passing: “60 by 32, 12x24 stacked”.
  for (let i = all.length - 2; i >= 0; i--) if (joined(i) && (i || all[i].loose) && !joined(i + 1) && !(i && joined(i - 1)) && !all[i].unit && !all[i + 1].unit && /^(?:2x[48]|2x10|3x(?:6|8|9|12)|4x1[26]|6x(?:24|36)|8x48|12x(?:24|48)|24x48)$/.test(`${all[i].v}x${all[i + 1].v}`) && !/^\s*(?:niche|window|shower|tub|bench)/.test(text.slice(all[i + 1].to))) { unused.push(`${text.slice(all[i].from, all[i + 1].to).trim()}, taken as tile`); all.splice(i, 2); }
  // What stands beside a number says what it measures.
  let free = 0;
  for (const [i, s] of all.entries()) {
    const after = text.slice(s.to, all[i + 1]?.from ?? text.length), before = text.slice(free, s.from);
    const up = USES[spot].includes('height') && !joined(i) && !(i && joined(i - 1)), mmOf = s.v * MM[s.unit ?? (s.v <= 14 ? asked === 'mm' ? 'm' : 'ft' : s.v < 120 ? 'in' : s.v < 1000 ? 'cm' : 'mm')], led0 = up && TO_CEILING.exec(before);
    const each = /^\s*(?:(?:x|by)\s*)?(square\b(?!\s*(?:f|m))|(?:on |along )?(?:each|both|either) (?:wall|side|way|direction)s?\b)/.exec(after), gap = spot === 'backsplash' ? /^\s*(?:up |high )?(?:(?:from|between|off|above|over) )?(?:(?:the |our |my )?counter\w*(?: ?tops?)? )?(?:up )?(?:to|and|under|below) (?:the |our |my )?(?:bottom of the )?(?:upper|wall|hanging)?\s*(?:cabinets?|uppers|cupboards?|hood|shel\w+)/.exec(after) ?? (/\bcounter\w*(?: ?tops?)? (?:to|and) (?:the |our )?(?:upper |wall )?(?:cabinets?|uppers|cupboards|hood)[^\d.;]{0,16}$/.test(before) || /\b(?:uppers|cabinets?|cupboards?) (?:are |is |hang |start |sit )?(?:about )?$/.test(before) && /^\s*(?:up )?(?:off|above|over|from) (?:the |our |my )?(?:counter|granite|quartz|marble|worktop|stone|bar)/.test(after) ? [''] : null) : null, past = spot === 'tub' ? /^\s*(?:of (?:wall )?tile )?(?:up )?(?:above|over|past|off|from) (?:the |our )?(?:tub|rim|deck)\b/.exec(after) : null;
    // “9 feet on one wall”, “the counter is 11 feet”, “a tub 5 foot”.
    const run = spot === 'backsplash' && !gap && (/\b(?:walls?|sides?|runs?|counters?)\b[^.;\d]{0,12}\beach (?:is |are |about |of them )*$/.test(before) || /(?:^|[\s,])each (?:is |are |about )*$/.test(before) && s.unit === 'ft' || /^\s*on (?:1|one|the (?:long|main|back|first|sink|range|stove)) (?:wall|side)\b/.test(after) || /\bwall\s+(?:is |of )?(?:about )?$/.test(before) || /\b(?:counter\w*(?: ?tops?)?(?: run)?|run)\s+(?:is |are |of |measures |runs |: ?)?(?:about |around |roughly )?$/.test(before)), long = spot === 'tub' && !joined(i) && !(i && joined(i - 1)) && (/\btubs?(?: is| of|:)?\s*(?:about )?$/.test(before) || mmOf >= 1200 && mmOf <= LONG_TUB && /\btubs?,\s*(?:about )?$/.test(before) && !/^\s*(?:ceiling|of tile|up\b|walls?)/.test(after)) && !/^\s*(?:wide|deep|high|tall)/.test(after);
    const way = /^\s*(?:from )?(?:(front to back)|side to side|wall to wall|left to right|along the (?:house|back|street|front|facade)|(?:out(?! of)|away from the house|into the (?:yard|garden|room)))\b/.exec(after); if (way) { s.label = way[1] || /^\s*(?:from )?(?:out|away|into)\b/.test(way[0]) ? 'deep' : 'wide'; free = s.to + way[0].length; continue; }
    // “Back wall 60, side walls 32”, “curb to back wall is 34”.
    const wall = (spot === 'shower' || spot === 'tub') && /\b(?:(?:(back|long|main) walls?)|(?:side|short|end) walls?|sides|(?:curb|front|entrance|door) to (?:the )?(?:back )?wall|(?:back|wall) to (?:the )?curb)\s*(?:is |are |:|of |measures? )*\s*(?:about |around |roughly )?$/.exec(before); if (wall && !/^\s*(?:high|tall)/.test(after) && !joined(i)) { s.label = wall[1] && !/\bto (?:the )?back wall/.test(wall[0]) ? 'wide' : 'deep'; free = s.to; continue; }
    if (spot === 'backsplash' && /^\s*gap\b/.test(after)) { s.label = 'high'; free = s.to; continue; }
    if (run && !/^\s*(?:high|tall)/.test(after) || long) { s.label = 'length'; free = s.to; continue; }
    if (up && !past && (/^\s*(?:of (?:wall )?tile\b|tile (?:height|high)\b)/.test(after) || /^\s*(?:up\b|high\b|from the floor|off the floor|above the floor)/.test(after) && /\btiled?\b[^.;\d]{0,20}$/.test(before))) { s.label = 'high'; free = s.to; continue; }
    if (each || gap || past) { s.label = each ? 'square' : gap ? 'high' : 'over the tub'; free = s.to + (each ?? gap ?? past)![0].length; continue; }
    const own = /^\s*(?:all the way )?(?:up )?to the (ceiling)\b/.exec(after) ?? /^\s*(?:or so |roughly |of )?(wide|width|across|deep|depth|long|length|tall|high|height|ceilings?|counters?|run|walls?\b|(?:(?:front|back|porch|brick|concrete|stone|outside|outdoor|entry)\s+)?(?:steps?|stairs?)|sq(?:uare)?\.? ?(?:f(?:ee|oo)?t|m(?:et\w+)?)\b|sqft|sf\b|m2|niches?|bench(?:es)?|seat|window|doors?|tiles?|curb|drain|shel(?:f|ves)|hood|range|rise|tread|opening|vanity|(?:(?:soaking|alcove|cast[- ]iron|steel|acrylic|standard|drop[- ]?in|new|old|jetted)\s+){0,2}(?:bath ?)?tubs?\b)/.exec(after), led = /\b(ceilings?|height|high|width|wide|depth|deep|length|long|niches?|bench|window|door|tile|hood|opening|rise|tread)\b(?!(?: [a-z]+)? (?:tub|shower|surround|backsplash|floor|patio|bath)\b)[^\d,;.]{0,18}$/.exec(before);
    s.label = own?.[1] ?? (led0 && !ANOTHER.test(led0[1]) && mmOf >= LOW_CEILING ? 'ceiling' : up && UP_TO.test(before) ? 'high' : led?.[1]); free = s.to + (own ? own[0].length : 0);
  }
  const OTHER = /^(niche|bench|seat|window|door|tile|curb|drain|shel|hood|range|rise|tread|opening|vanity)/;
  for (let i = all.length - 2; i >= 0; i--) if (joined(i)) { if (all[i + 1].label && OTHER.test(all[i + 1].label!) && !all[i].label) all[i].label = all[i + 1].label; if (!all[i].unit) all[i].unit = all[i + 1].unit === 'in' && all[i].v < 12 && all[i + 1].v >= 12 ? 'ft' : all[i + 1].unit; }
  for (let i = 1; i < all.length; i++) if (joined(i - 1) && !all[i].unit && all[i - 1].unit) all[i].unit = all[i - 1].unit === 'ft' && all[i].v > 20 ? 'in' : all[i - 1].unit;
  // “Drop-in tub along the window wall, five and a half feet”: nothing else of a tub is that long.
  if (spot === 'tub' && !all.some((s, i) => joined(i) || /^(?:long|length|wid|across)|tub$/.test(s.label ?? ''))) { const lone = all.filter(s => !s.label && s.unit === 'ft' && s.v * 304.8 >= 1200 && s.v * 304.8 <= LONG_TUB); if (lone.length === 1) lone[0].label = 'length'; }
  // What was only said in passing counts when it says what it measures, or when two go together as a floor does.
  for (let i = all.length - 1; i >= 0; i--) if (all[i].loose && !all[i].label && !joined(i) && !(i && joined(i - 1))) { if (all[i].unit) unused.push(all[i].words); all.splice(i, 1); }
  const units: Units = asked ?? ((all.some(s => !s.loose) ? all.filter(s => !s.loose) : all).some(s => s.unit === 'm' || s.unit === 'cm' || s.unit === 'mm') ? 'mm' : 'in'), show = (mm: number) => formatLength(mm, units);
  const got: Partial<Record<Key, number>> = {}, guessed = new Set<string>(); let count: number | null = null, ceiling: number | null = null, area: number | null = null;
  const mm = (s: Said, key: Key): number => {
    if (s.unit) return tidy(s.v * MM[s.unit]);
    const unit = units === 'mm' ? s.v < 10 ? 'm' : s.v < 1000 ? 'cm' : 'mm' : s.v <= (key === 'height' && spot === 'backsplash' ? /\b(?:powder ?room|half bath|vanity|accent wall|whole wall)\b/.test(text) ? 12 : 5 : spot === 'backsplash' && s.label ? 23 : key === 'height' || spot === 'shower' || spot === 'tub' || spot === 'steps' ? 14 : 40) ? 'ft' : 'in'; guessed.add(`${s.words} as ${{ ft: 'feet', in: 'inches', m: 'meters', cm: 'centimeters', mm: 'millimeters' }[unit]}`); return tidy(s.v * MM[unit]);
  };
  const put = (key: Key, s: Said): boolean => { if (got[key] !== undefined || !USES[spot].includes(key)) return false; const v = mm(s, key); if (v < limits(spot)[key][0] || v > limits(spot)[key][1]) return false; got[key] = v; return true; };
  const rest: Said[] = [];
  for (const s of all) {
    const l0 = s.label ?? '', /* “A 32 inch tub” is how wide it is. */ l = spot === 'tub' && /tub$|^tub|^wid|^across/.test(l0) && l0 !== 'over the tub' && mm(s, 'width') < 1100 ? 'deep' : l0;
    if (l === 'square') { const a = put('width', s), b = put('depth', s); if (!a && !b) unused.push(s.words); }
    else if (l === 'over the tub') { const rim = units === 'in' ? 508 : 500; got.height ??= tidy(mm(s, 'height') + rim); assumed.push(`the tub ${show(rim)} high`); }
    else if (OTHER.test(l)) unused.push(`${s.words} (${l})`);
    else if (/^sq|^sf|^m2/.test(l)) area = s.v * (/m/.test(l.replace('square', '')) ? 1e6 : 304.8 ** 2);
    else if (/(step|stair)s?$/.test(l)) { if (spot === 'steps' && Number.isInteger(s.v) && s.v > 0 && s.v <= 100) count = s.v; else unused.push(`${s.words} ${l}`); }
    else if (/^ceiling/.test(l) || l === 'walls' && (spot === 'tub' || spot === 'shower') && got.height === undefined && mm(s, 'height') >= LOW_CEILING) { if (l === 'walls') put('height', s); else ceiling = mm(s, 'height'); }
    else if (/^(wide|width|across)/.test(l) || spot === 'backsplash' && l === 'length' || spot === 'tub' && /tub|^long|^length/.test(l)) { if (!put('width', s)) rest.push(s); }
    else if (/^(long|length)/.test(l) && USES[spot].includes('depth') && all.some(o => /^(wide|width|across)/.test(o.label ?? '')) && put('depth', s)) { /* “5 wide 7 long” */ }
    else if (/^(deep|depth)/.test(l)) { if (!put('depth', s)) unused.push(`${s.words} ${l}`); }
    else if (/^(tall|high|height)/.test(l)) { if (!put('height', s)) unused.push(`${s.words} ${l}`); }
    else rest.push(s);
  }
  // Said in passing: a floor, once, and never a height.
  for (let i = rest.length - 1; i >= 0; i--) if (rest[i].loose && (got.width !== undefined || rest.some(s => !s.loose))) { const [s] = rest.splice(i, 1), same = Object.values(got).some(v => Math.abs(v - mm(s, 'width')) < 1) || rest.some(o => !o.loose && Math.abs(mm(o, 'width') - mm(s, 'width')) < 1); if (!same) unused.push(s.words); }
  // The rest in the order people say it. A shower or tub lies with its long side along the back wall.
  const free2 = USES[spot].filter(k => got[k] === undefined), two = (spot === 'shower' || spot === 'tub') && free2.includes('width') && free2.includes('depth') && rest.length > 1;
  if (two) { const [a, b] = rest.splice(0, 2), swap = mm(b, 'width') > mm(a, 'width'), [w, d] = swap ? [b, a] : [a, b]; for (const [k, s] of [['width', w], ['depth', d]] as const) if (!put(k, s)) unused.push(s.words); if (got.width !== got.depth) read.push('The longer side is taken as the back wall.'); }
  for (const s of rest) { const key = USES[spot].find(k => got[k] === undefined && (k !== 'height' || spot === 'backsplash' || spot === 'fireplace' || got.width !== undefined && got.depth !== undefined)); if (!key || !put(key, s)) unused.push(s.words); }
  const ask: string[] = [];
  // A long tub is mostly a height or the room, read wrongly. It is only kept when it was said to be the length, and asked about in any case.
  if (spot === 'tub' && got.width !== undefined && got.width > LONG_TUB && !FREE_TUB.test(text)) {
    const long = show(got.width), meant = all.some(s => /^(wide|width|across|long|length)|tub/.test(s.label ?? '') && mm(s, 'width') === got.width); ask.push(`length of the tub (${long} was said, and tubs are seldom over ${units === 'in' ? '72 in' : '1800 mm'}: is that the height of the tile, or the room?)`);
    if (!meant) { unused.push(`${long}, too long for a tub`); if (two && got.depth !== undefined) { unused.push(`${show(got.depth)} beside it`); delete got.depth; } delete got.width; read.splice(0, read.length, ...read.filter(r => !/longer side/.test(r))); }
  }
  if (area !== null) {
    if (got.width === undefined && got.depth === undefined && USES[spot].includes('depth')) { const side = spot === 'shower' || spot === 'tub' ? USUAL[spot].depth![units === 'in' ? 0 : 1] * (units === 'in' ? 25.4 : 1) : Math.sqrt(area), round = units === 'in' ? 25.4 : 10; got.depth = tidy(Math.round(side / round) * round); got.width = tidy(Math.round(area / side / round) * round); assumed.push(`only its area was said, so it is drawn ${show(got.width)} x ${show(got.depth)}`); }
    else if (spot === 'backsplash' && got.width === undefined) { const high = got.height ?? (units === 'in' ? 457.2 : 450); got.width = tidy(Math.round(area / high / 25.4) * 25.4); assumed.push(`only its area was said, so it is drawn ${show(got.width)} long`); } else unused.push('the area');
  }
  if (ceiling !== null) { if (USES[spot].includes('height') && (spot === 'shower' || spot === 'tub' || spot === 'fireplace' && /\bto (?:the|our|my|a)?[^,;.]*ceiling/.test(text)) && got.height === undefined && ceiling >= 1500 && ceiling <= LIMITS.height[1]) { got.height = ceiling; assumed.push(`tile goes up to the ceiling, ${show(ceiling)}`); } else if (Math.abs((got.height ?? 0) - ceiling) > 1) unused.push(`the ceiling of ${show(ceiling)}, which is not needed here`); }
  // What is given stands. What was read of the same size, and why, is told no more.
  const fixed = USES[spot].filter(k => given[k] !== undefined); for (const k of fixed) got[k] = given[k];
  if (fixed.length) {
    const drop = (list: string[], find: RegExp) => list.splice(0, list.length, ...list.filter(x => !find.test(x)));
    if (fixed.length === USES[spot].length) { read.length = ask.length = 0; assumed.length = 0; guessed.clear(); unused.splice(0, unused.length, ...unused.filter(x => !/too long for a tub| beside it$|^the (?:area|ceiling of)/.test(x))); }
    if (fixed.some(k => k !== 'height')) { drop(read, /longer side/); drop(assumed, /^only its area/); drop(ask, /^length of the tub/); } if (fixed.includes('height')) drop(assumed, /^tile goes up to the ceiling|^the tub .* high$/);
  }
  if (given.count !== undefined) count = given.count;
  if (guessed.size) read.push(`No unit was said: ${[...guessed].join(', ')}.`);
  const said = USES[spot].filter(k => got[k] !== undefined && !fixed.includes(k)).map(k => `${NAME[spot][k] ?? k} ${show(got[k]!)}`); if (said.length) read.unshift(`${said.join(', ')}.`);
  const normal = /\b(normal|standard|usual|regular|typical|average)\b/i.test(sizes);
  for (const k of USES[spot]) if (got[k] === undefined) { const [i, m] = USUAL[spot][k]!; got[k] = units === 'in' ? tidy(i * 25.4) : m; assumed.push(`${NAME[spot][k] ?? k} ${show(got[k]!)}`); if (NEEDED[spot].includes(k) && !normal) ask.push(NAME[spot][k] ?? k); }
  if (spot === 'steps' && count === null) { assumed.push('3 steps'); ask.push('how many steps'); }
  const sized = Object.fromEntries(USES[spot].map(k => [k, `${got[k]} mm`])), flat = given.curb !== undefined ? !given.curb : /\b(curb ?-?less|no curb|without (?:a |any )?curb|zero[- ]?(?:threshold|entry)|walk straight in|flush entrance|no (?:lip|step|threshold|sill)|roll[- ]?in|wet ?room|(?:level|step-?free|barrier-?free) (?:entry|access|entrance|shower)?)\b/i.test(`${sizes} ${words}`);
  const space = spot === 'shower' ? { kind: 'shower', ...sized, ...flat ? { curb: null } : {} } : spot === 'floor' || spot === 'entry' ? { kind: 'room', ...sized } : spot === 'patio' ? { kind: 'room', ...sized, outdoors: true, fall: 2 } : spot === 'steps' ? { kind: 'steps', ...sized, ...count ? { count } : {}, outdoors: !/\b(indoors?|inside|basement|stairs? up|upstairs|hallway)\b/i.test(`${sizes} ${words}`) } : { kind: spot, ...sized };
  if (spot === 'shower') { if (flat) { if (given.curb === undefined) read.push('Without a curb.'); else assumed.push('a linear drain at the back, and tile on three walls'); } else assumed.push(`${given.curb ? '' : 'a curb, '}a linear drain at the back, and tile on three walls`); }
  if (spot === 'tub') assumed.push('tile on three walls'); if (spot === 'patio') assumed.push('a fall of 2 percent away from the house'); if (spot === 'fireplace') assumed.push('the usual firebox in the middle and a hearth'); if (spot === 'steps') assumed.push(`rise and tread of usual steps, ${(space as { outdoors: boolean }).outdoors ? 'outdoors' : 'indoors'}`);
  return { units, space, read, assumed, unused: [...new Set(unused)], ask };
}

/** Parts of a space that were spoken of, and the tool that adds each; they are not drawn from words alone. */
export function spokenOf(spot: Spot, text: string): string[] {
  const say: [RegExp, string, Spot[]?][] = [[/\bniches?\b/i, 'a niche (put_in_wall)', ['shower', 'tub']], [/\b(bench|seat)\b/i, 'a bench or seat (seat_or_shelf)', ['shower']], [/\bwindows?\b/i, 'a window (put_in_wall)'], [/(?<!\b(?:no|recessed) )\bshel(?:f|ves)\b/i, 'a shelf (seat_or_shelf)', ['shower', 'tub']], [/\b(heated|warm(?:ed)?|radiant) (?:tile )?floors?\b/i, 'a warmed floor (floor_warming)'], [/\bsteam\b(?! ?(?:radiat|clean|iron|heat|mop|train|engine))/i, 'a steam shower, with its tiled ceiling (steam_shower)', ['shower']], [/\bneo.?angle\b|\bcorner shower\b/i, 'a neo-angle or corner shower: build it anew with add_space', ['shower']], [/\boutlets?\b/i, 'outlets (put_in_wall)', ['backsplash']], [/\b(range|hood|stove)\b/i, 'the part behind the range (add_space, “range”)', ['backsplash']], [/(?<!\bno )\b(?:island|peninsula)\b/i, 'the island (add_space)', ['backsplash']], [/\b(?:L|U)[- ]?shaped?\b|\b(?:on|along) the other(?: wall| side)?(?=\W|$)/, 'the other run of the counter (add_space)', ['backsplash']], [/\b(?:2|two|double|second|dual) shower ?heads?\b|\bbody (?:sprays?|jets?)\b|\brain (?:head|shower)\b|\bshower ?heads?\b[^.;]{0,24}\b(?:out of|from|in|on) the ceiling\b|\bhand ?(?:held|shower)\b/i, 'a second, rain or hand shower (choose_fixtures)', ['shower', 'tub']], [/\bfoot ?(?:rest|ledge|step|perch)\b|\b(?:ledge|step|place|spot|somewhere)\b[^.;]{0,24}(?<!\d |\d)\b(?:foot|leg|legs)\b(?! (?:wide|by|long|x))|\bsha(?:v|ving)\w* (?:ledge|step|shelf)\b/i, 'a foot rest (seat_or_shelf)', ['shower', 'tub']], [/\b(?:acrylic|fiberglass|existing|old|bought|ready-?made|prefab\w*|cast) (?:shower )?(?:pan|base|tray|receptor)\b|\b(?:pan|base|tray)\b[^.;]{0,30}\b(?:we keep|stays?|is staying|already in|keeping)\b/i, 'a bought or kept shower base: the floor and curb are drawn as tile', ['shower']], [/\b(?:L|U)[- ]?shaped?\b/, 'the other part of the floor (add_space, or a corner left out of the room)', ['floor', 'entry', 'patio']], [/\b(?:glass|sliding|frameless|shower) (?:slider|door|panel|screen|enclosure)s?\b|\bframeless glass\b/i, 'the glass or door (choose_fixtures)', ['shower', 'tub']], [/\b(?:steps|stairs)\b/i, 'the steps (add_space)', ['patio', 'entry', 'floor']], [/\bglass on (?:2|3|two|three|both|all) sides\b/i, 'the sides with glass in place of tile (add_space)', ['shower']], [/\b(?:roof|ceiling)s? (?:slopes?|slants?|is sloped)|\b(?:slop(?:ed|ing)|slanted|angled|vaulted) (?:ceiling|roof)/i, 'the sloping ceiling: the walls are drawn level at the top (edit the outline of the walls)', ['shower', 'tub']], [/\bgalley\b/i, 'the other wall of the kitchen (add_space)', ['backsplash']], [/\b(?:half|pony|knee) wall\b/i, 'a half wall (add_space, “block”)', ['shower', 'tub']], [/\b(?:tiled? (?:on )?(?:the )?ceiling|ceiling (?:tiled|in tile))\b/i, 'tile on the ceiling (add_space)', ['shower', 'tub']], [/\b(wheelchair|walker|grab bars?|roll.?in)\b/i, 'grab bars or easy access (accessible)', ['shower', 'tub']]];
  return say.flatMap(([r, words, only]) => r.test(text) && (!only || only.includes(spot)) ? [words] : []);
}
