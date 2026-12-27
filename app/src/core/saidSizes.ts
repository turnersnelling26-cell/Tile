// Rough sizes the way people say them, “about 5 by 3, eight foot ceiling”, “a normal tub”, “ten feet of counter”, for the space a design starts with.
//
// Asks for no more than a design needs (`NEEDED`). What nobody said gets the usual size the app starts such a space with and is named as ours; a number that could not be placed is named too.
import { formatLength, tidy, type Units } from './units.ts';

export const SPOTS = { shower: 'Shower', tub: 'Tub surround', backsplash: 'Backsplash', floor: 'Floor', entry: 'Entry', patio: 'Patio', fireplace: 'Fireplace', steps: 'Steps' } as const;
export type Spot = keyof typeof SPOTS;
type Key = 'width' | 'depth' | 'height';
/** What a design really turns on: which cuts fall where, and how large a pattern may be. The rest can wait for the tape. A tub is nearly always the same, so nothing is asked for. */
export const NEEDED: Record<Spot, Key[]> = { shower: ['width', 'depth'], tub: [], backsplash: ['width'], floor: ['width', 'depth'], entry: ['width', 'depth'], patio: ['width', 'depth'], fireplace: ['width', 'height'], steps: ['width'] };
const USES: Record<Spot, Key[]> = { shower: ['width', 'depth', 'height'], tub: ['width', 'depth', 'height'], backsplash: ['width', 'height'], floor: ['width', 'depth'], entry: ['width', 'depth'], patio: ['width', 'depth'], fireplace: ['width', 'height'], steps: ['width'] };
const NAME: Record<Spot, Partial<Record<Key, string>>> = { shower: { width: 'width along the back wall', depth: 'depth to the entrance', height: 'height of the tile' }, tub: { width: 'length of the tub', depth: 'width of the tub', height: 'top of the tile from the floor' }, backsplash: { width: 'length along the counter', height: 'height of the tile over the counter' }, floor: {}, entry: {}, patio: {}, fireplace: {}, steps: {} };
/** Inches. Our own usual sizes; those of a shower, tub, backsplash, room and fireplace are what the app starts such a space with. */
const USUAL: Record<Spot, Partial<Record<Key, [number, number]>>> = { shower: { width: [60, 1500], depth: [36, 900], height: [84, 2100] }, tub: { width: [60, 1500], depth: [30, 750], height: [84, 2100] }, backsplash: { width: [96, 2400], height: [18, 450] }, floor: { width: [120, 3000], depth: [96, 2400] }, entry: { width: [72, 1800], depth: [60, 1500] }, patio: { width: [144, 3600], depth: [120, 3000] }, fireplace: { width: [60, 1500], height: [54, 1350] }, steps: { width: [48, 1200] } };
/** mm: a tub longer than this is hardly ever sold, so such a length is asked about. A wall lower than the second does not reach a ceiling. Our own limits. */
const LONG_TUB = 1880, LOW_CEILING = 1950;
/** Before a number that says how high the tile goes: “to the ceiling, 8 feet”, “tiled to 8 feet”, “goes up 7 feet”. */
const TO_CEILING = /\b(?:ceilings?|height)\b([^\d;]{0,24})$/, UP_TO = /(?:\bup(?: to)?|\b(?:tiled?|walls?|goes|going|runs?|running|reach\w*)\b[^\d,;.]{0,24}\bto) (?:about |around |roughly |maybe |almost |the )*$/;
/** Words that turn to another part of the room, so that what follows is no longer the height. */
const ANOTHER = /\b(tub|bath|shower|floor|room|wide|width|long|length|deep|depth|walls?|counter|niches?|bench|seat|window|door|curb|across|by|pan)\b/;
/** mm: smaller or larger than this is another thing, or a slip. */
const LIMITS: Record<Key, [number, number]> = { width: [300, 30000], depth: [300, 30000], height: [75, 6000] };

export type SaidSizes = { units: Units; /** What add_space takes for it, in the units of `space`, every length as “1524 mm”. */ space: Record<string, unknown>; /** How it was read. */ read: string[]; /** Ours, because nobody said it. */ assumed: string[]; /** Named or meant for something else, and used for nothing. */ unused: string[]; /** Worth asking the customer, because the design turns on it. */ ask: string[] };

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
/** Numbers in words, fractions and curly quotes as plain digits. */
export function digits(s: string): string {
  const small = ONES.slice(1, 10).join('|'), all = ONES.slice(1).join('|'), tens = TENS.slice(2).join('|');
  return s.toLowerCase().replace(/[′’]/g, "'").replace(/[″”“]/g, '"').replace(new RegExp(`\\b(${tens})(?:[ -](${small}))?\\b`, 'g'), (_, t: string, o?: string) => String(TENS.indexOf(t) * 10 + (o ? ONES.indexOf(o) : 0)))
    .replace(new RegExp(`\\b(${all})(?=[ -](?!of\\b|piece\\b|wall\\b|side\\b))`, 'g'), w => String(ONES.indexOf(w))).replace(new RegExp(`\\b(${all})(?=[,.;]|$)`, 'g'), w => String(ONES.indexOf(w)))
    .replace(/(\d+) (feet|foot|ft|inches|inch|in|meters?) and a half/g, '$1.5 $2').replace(/(\d+) and a half/g, '$1.5').replace(/(\d+) and a quarter/g, '$1.25').replace(/(\d)-(?=[a-z])/g, '$1 ').replace(/(\d+)[ -](\d+)\/(\d+)/g, (_, a, b, c) => String(+a + +b / +c)).replace(/½/g, '.5').replace(/(\d+),(\d{3})\b/g, '$1$2');
}
type Said = { v: number; unit: string | null; from: number; to: number; label?: string; words: string };
const MM: Record<string, number> = { ft: 304.8, in: 25.4, m: 1000, cm: 10, mm: 1 };
const unitOf = (u?: string) => !u ? null : /^(ft|foot|feet|')/.test(u) ? 'ft' : /^(in|")/.test(u) ? 'in' : /^cm|^cent/.test(u) ? 'cm' : /^mm|^mill/.test(u) ? 'mm' : 'm';
const UNIT = String.raw`(ft\b\.?|foot\b|feet\b|'|inch(?:es)?\b|in\b\.?(?!\s+(?:the|a|my|our)\b)|"|cm\b|centimet\w+|mm\b|millimet\w+|m\b|met(?:er|re)s?\b)`;

export function readSizes(spot: Spot, sizes: string, asked?: Units, words = ''): SaidSizes {
  const text = digits(sizes), all: Said[] = [], unused: string[] = [], read: string[] = [], assumed: string[] = [], find = new RegExp(String.raw`(\d*\.?\d+)\s*${UNIT}?(?:\s*(\d*\.?\d+)\s*(?:inch(?:es)?\b|in\b\.?|")|(?<=ft|foot|feet|')\s*(\d{1,2}(?:\.\d+)?)(?!\s*(?:${UNIT}|\d|\.|to\b|steps?|stairs?)))?`, 'g');
  for (const m of text.matchAll(find)) {
    let unit = unitOf(m[2]), v = Number(m[1]); const inch = m[3] ?? m[4], more = inch !== undefined && unit === 'ft';
    if (more) v += Number(inch) / 12;
    all.push({ v, unit, from: m.index, to: m.index + (inch !== undefined && !more ? m[1].length : m[0].length), words: m[0].trim() });
    if (inch !== undefined && !more) { const at = m.index + m[0].lastIndexOf(inch); all.push({ v: Number(inch), unit: 'in', from: at, to: m.index + m[0].length, words: m[0].slice(m[0].lastIndexOf(inch)).trim() }); }
  }
  // “5 to 6 feet”: the middle of it.
  for (let i = 0; i + 1 < all.length; i++) { const [a, b] = [all[i], all[i + 1]]; if (/^\s*(?:to|or|-|–)\s*(?:maybe |even )?$/.test(text.slice(a.to, b.from)) && b.v > a.v) { const mid = { ...b, v: (a.v + b.v) / 2, from: a.from, words: text.slice(a.from, b.to).trim() }; all.splice(i, 2, mid); read.push(`“${mid.words}” is taken in the middle.`); } }
  const joined = (i: number) => i + 1 < all.length && /^\s*(?:wide|across|deep|long|high|tall)?\s*,?\s*(?:by|x|×)\s*(?:about |maybe |roughly |around )?$/.test(text.slice(all[i].to, all[i + 1].from));
  // What stands beside a number says what it measures.
  let free = 0;
  for (const [i, s] of all.entries()) {
    const after = text.slice(s.to, all[i + 1]?.from ?? text.length), before = text.slice(free, s.from);
    const up = USES[spot].includes('height') && !joined(i) && !(i && joined(i - 1)), mmOf = s.v * MM[s.unit ?? (s.v <= 14 ? asked === 'mm' ? 'm' : 'ft' : s.v < 120 ? 'in' : s.v < 1000 ? 'cm' : 'mm')], past = up && TO_CEILING.exec(before);
    const own = /^\s*(?:all the way )?(?:up )?to the (ceiling)\b/.exec(after) ?? /^\s*(?:or so |roughly |of )?(wide|width|across|deep|depth|long|length|tall|high|height|ceilings?|counters?|run|walls?\b|steps?|stairs?|sq(?:uare)?\.? ?(?:f(?:ee|oo)?t|m(?:et\w+)?)\b|sqft|sf\b|m2|niches?|bench(?:es)?|seat|window|doors?|tiles?|curb|drain|shel(?:f|ves)|hood|range|rise|tread|opening|vanity|(?:bath ?)?tubs?\b)/.exec(after), led = /\b(ceilings?|height|high|width|wide|depth|deep|length|long|niches?|bench|window|door|tile|hood|opening|rise|tread)\b[^\d,;.]{0,18}$/.exec(before);
    s.label = own?.[1] ?? (past && !ANOTHER.test(past[1]) && mmOf >= LOW_CEILING ? 'ceiling' : up && UP_TO.test(before) ? 'high' : led?.[1]); free = s.to + (own ? own[0].length : 0);
  }
  const OTHER = /^(niche|bench|seat|window|door|tile|curb|drain|shel|hood|range|rise|tread|opening|vanity)/;
  for (let i = all.length - 2; i >= 0; i--) if (joined(i)) { if (all[i + 1].label && OTHER.test(all[i + 1].label!) && !all[i].label) all[i].label = all[i + 1].label; if (!all[i].unit) all[i].unit = all[i + 1].unit === 'in' && all[i].v < 12 && all[i + 1].v >= 12 ? 'ft' : all[i + 1].unit; }
  for (let i = 1; i < all.length; i++) if (joined(i - 1) && !all[i].unit && all[i - 1].unit) all[i].unit = all[i - 1].unit === 'ft' && all[i].v > 20 ? 'in' : all[i - 1].unit;
  const units: Units = asked ?? (all.some(s => s.unit === 'm' || s.unit === 'cm' || s.unit === 'mm') ? 'mm' : 'in'), show = (mm: number) => formatLength(mm, units);
  const got: Partial<Record<Key, number>> = {}, guessed = new Set<string>(); let count: number | null = null, ceiling: number | null = null, area: number | null = null;
  const mm = (s: Said, key: Key): number => {
    if (s.unit) return tidy(s.v * MM[s.unit]);
    const unit = units === 'mm' ? s.v < 10 ? 'm' : s.v < 1000 ? 'cm' : 'mm' : s.v <= (key === 'height' && spot === 'backsplash' ? 5 : key === 'height' || spot === 'shower' || spot === 'tub' || spot === 'steps' ? 14 : 40) ? 'ft' : 'in'; guessed.add(`${s.words} as ${{ ft: 'feet', in: 'inches', m: 'meters', cm: 'centimeters', mm: 'millimeters' }[unit]}`); return tidy(s.v * MM[unit]);
  };
  const put = (key: Key, s: Said): boolean => { if (got[key] !== undefined || !USES[spot].includes(key)) return false; const v = mm(s, key); if (v < LIMITS[key][0] || v > LIMITS[key][1]) return false; got[key] = v; return true; };
  const rest: Said[] = [];
  for (const s of all) {
    const l = s.label ?? '';
    if (OTHER.test(l)) unused.push(`${s.words} (${l})`);
    else if (/^sq|^sf|^m2/.test(l)) area = s.v * (/m/.test(l.replace('square', '')) ? 1e6 : 304.8 ** 2);
    else if (/^(step|stair)/.test(l)) { if (spot === 'steps' && Number.isInteger(s.v) && s.v > 0 && s.v <= 100) count = s.v; else unused.push(`${s.words} ${l}`); }
    else if (/^ceiling/.test(l) || l === 'walls' && (spot === 'tub' || spot === 'shower') && got.height === undefined && mm(s, 'height') >= LOW_CEILING) { if (l === 'walls') put('height', s); else ceiling = mm(s, 'height'); }
    else if (/^(wide|width|across)/.test(l) || spot === 'tub' && /tub|^long|^length/.test(l)) { if (!put('width', s)) rest.push(s); }
    else if (/^(deep|depth)/.test(l)) { if (!put('depth', s)) unused.push(`${s.words} ${l}`); }
    else if (/^(tall|high|height)/.test(l)) { if (!put('height', s)) unused.push(`${s.words} ${l}`); }
    else rest.push(s);
  }
  // The rest in the order people say it. A shower or tub lies with its long side along the back wall.
  const free2 = USES[spot].filter(k => got[k] === undefined), two = (spot === 'shower' || spot === 'tub') && free2.includes('width') && free2.includes('depth') && rest.length > 1;
  if (two) { const [a, b] = rest.splice(0, 2), swap = mm(b, 'width') > mm(a, 'width'), [w, d] = swap ? [b, a] : [a, b]; for (const [k, s] of [['width', w], ['depth', d]] as const) if (!put(k, s)) unused.push(s.words); if (got.width !== got.depth) read.push('The longer side is taken as the back wall.'); }
  for (const s of rest) { const key = USES[spot].find(k => got[k] === undefined && (k !== 'height' || spot === 'backsplash' || spot === 'fireplace' || got.width !== undefined && got.depth !== undefined)); if (!key || !put(key, s)) unused.push(s.words); }
  const ask: string[] = [];
  // A long tub is mostly a height or the room, read wrongly. It is only kept when it was said to be the length, and asked about in any case.
  if (spot === 'tub' && got.width !== undefined && got.width > LONG_TUB) {
    const long = show(got.width), meant = all.some(s => /^(wide|width|across|long|length)|tub/.test(s.label ?? '') && mm(s, 'width') === got.width); ask.push(`length of the tub (${long} was said, and tubs are seldom over ${units === 'in' ? '72 in' : '1800 mm'}: is that the height of the tile, or the room?)`);
    if (!meant) { unused.push(`${long}, too long for a tub`); if (two && got.depth !== undefined) { unused.push(`${show(got.depth)} beside it`); delete got.depth; } delete got.width; read.splice(0, read.length, ...read.filter(r => !/longer side/.test(r))); }
  }
  if (area !== null) {
    if (got.width === undefined && got.depth === undefined && USES[spot].includes('depth')) { const side = spot === 'shower' || spot === 'tub' ? USUAL[spot].depth![units === 'in' ? 0 : 1] * (units === 'in' ? 25.4 : 1) : Math.sqrt(area), round = units === 'in' ? 25.4 : 10; got.depth = tidy(Math.round(side / round) * round); got.width = tidy(Math.round(area / side / round) * round); assumed.push(`only its area was said, so it is drawn ${show(got.width)} x ${show(got.depth)}`); }
    else if (spot === 'backsplash' && got.width === undefined) { const high = got.height ?? (units === 'in' ? 457.2 : 450); got.width = tidy(Math.round(area / high / 25.4) * 25.4); assumed.push(`only its area was said, so it is drawn ${show(got.width)} long`); } else unused.push('the area');
  }
  if (ceiling !== null) { if (USES[spot].includes('height') && (spot === 'shower' || spot === 'tub' || spot === 'fireplace' && /\bto (?:the|our|my|a)?[^,;.]*ceiling/.test(text)) && got.height === undefined && ceiling >= 1500 && ceiling <= LIMITS.height[1]) { got.height = ceiling; assumed.push(`tile goes up to the ceiling, ${show(ceiling)}`); } else unused.push(`the ceiling of ${show(ceiling)}, which is not needed here`); }
  if (guessed.size) read.push(`No unit was said: ${[...guessed].join(', ')}.`);
  const said = USES[spot].filter(k => got[k] !== undefined).map(k => `${NAME[spot][k] ?? k} ${show(got[k]!)}`); if (said.length) read.unshift(`${said.join(', ')}.`);
  const normal = /\b(normal|standard|usual|regular|typical|average)\b/i.test(sizes);
  for (const k of USES[spot]) if (got[k] === undefined) { const [i, m] = USUAL[spot][k]!; got[k] = units === 'in' ? tidy(i * 25.4) : m; assumed.push(`${NAME[spot][k] ?? k} ${show(got[k]!)}`); if (NEEDED[spot].includes(k) && !normal) ask.push(NAME[spot][k] ?? k); }
  if (spot === 'steps' && count === null) { assumed.push('3 steps'); ask.push('how many steps'); }
  const sized = Object.fromEntries(USES[spot].map(k => [k, `${got[k]} mm`])), flat = /\b(curb ?-?less|no curb|without (?:a |any )?curb|zero[- ]?(?:threshold|entry)|walk straight in|flush entrance)\b/i.test(`${sizes} ${words}`);
  const space = spot === 'shower' ? { kind: 'shower', ...sized, ...flat ? { curb: null } : {} } : spot === 'floor' || spot === 'entry' ? { kind: 'room', ...sized } : spot === 'patio' ? { kind: 'room', ...sized, outdoors: true, fall: 2 } : spot === 'steps' ? { kind: 'steps', ...sized, ...count ? { count } : {}, outdoors: !/\b(indoors?|inside|basement|stairs? up|upstairs|hallway)\b/i.test(`${sizes} ${words}`) } : { kind: spot, ...sized };
  if (spot === 'shower') { if (flat) read.push('Without a curb.'); else assumed.push(`a curb, a linear drain at the back, and tile on three walls`); }
  if (spot === 'tub') assumed.push('tile on three walls'); if (spot === 'patio') assumed.push('a fall of 2 percent away from the house'); if (spot === 'fireplace') assumed.push('the usual firebox in the middle and a hearth'); if (spot === 'steps') assumed.push(`rise and tread of usual steps, ${(space as { outdoors: boolean }).outdoors ? 'outdoors' : 'indoors'}`);
  return { units, space, read, assumed, unused: [...new Set(unused)], ask };
}

/** Parts of a space that were spoken of, and the tool that adds each; they are not drawn from words alone. */
export function spokenOf(spot: Spot, text: string): string[] {
  const say: [RegExp, string, Spot[]?][] = [[/\bniches?\b/i, 'a niche (put_in_wall)', ['shower', 'tub']], [/\b(bench|seat)\b/i, 'a bench or seat (seat_or_shelf)', ['shower']], [/\bwindows?\b/i, 'a window (put_in_wall)'], [/(?<!\b(?:no|recessed) )\bshel(?:f|ves)\b/i, 'a shelf (seat_or_shelf)', ['shower', 'tub']], [/\b(heated|warm(?:ed)?|radiant) (?:tile )?floors?\b/i, 'a warmed floor (floor_warming)'], [/\bsteam\b/i, 'a steam shower, with its tiled ceiling (steam_shower)', ['shower']], [/\bneo.?angle\b|\bcorner shower\b/i, 'a neo-angle or corner shower: build it anew with add_space', ['shower']], [/\boutlets?\b/i, 'outlets (put_in_wall)', ['backsplash']], [/\b(range|hood|stove)\b/i, 'the part behind the range (add_space, “range”)', ['backsplash']], [/\b(wheelchair|walker|grab bars?|roll.?in)\b/i, 'easy access (accessible)', ['shower', 'tub']]];
  return say.flatMap(([r, words, only]) => r.test(text) && (!only || only.includes(spot)) ? [words] : []);
}
