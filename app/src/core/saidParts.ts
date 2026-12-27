// What people say stands in the space, “with a niche”, “a bench on the left”, “oak cabinets and a 36 inch range”, so that it can be drawn at once. saidSizes.ts reads how large the space is.
//
// Only what was really asked for: “no niche”, “the old one had a bench” and “maybe a bench” draw nothing. Every size and place nobody gave is one of ours and named as such.
import { usualSize } from './fitted.ts';
import type { Units } from './units.ts';
import { inches, tidy } from './units.ts';
import { woodColor } from './woods.ts';

export type SaidWall = 'back' | 'left' | 'right';
/** mm. What is null was not said. */
export type SaidNiche = { wall: SaidWall | null; width: number | null; height: number | null; depth: number | null; /** Its lower edge over the floor. */ up: number | null; long: boolean };
export type SaidSeat = { kind: 'bench' | 'corner'; at: SaidWall | null; depth: number | null; height: number | null };
/** A color with the words it was said in. */
export type SaidColor = { words: string; color: string };
export type SaidKitchen = { range: { at: 'left' | 'middle' | 'right' | null; width: number | null } | null; hood: SaidColor | boolean | null; /** Cabinets on the floor. */ cabinets: SaidColor | true | null; /** On the wall: null when nobody spoke of them. */ uppers: SaidColor | boolean | null; counter: SaidColor | null; metal: SaidColor | null };
export type SaidParts = { niches: SaidNiche[]; /** One over the other. */ stacked: boolean; seat: SaidSeat | null; kitchen: SaidKitchen | null; /** The sizes without those that belong to these parts, in digits, for readSizes. */ rest: string; /** Spoken of, but not as a wish that can be drawn: “maybe a bench”, “a fold-down seat”. */ open: ('niche' | 'seat')[] };

/** A refusal just before the word it is about: “no niche”, “we don't want a bench”, “no niche or bench”, “without any built-in niches”. “No gray, a niche” refuses the gray only. */
const REFUSED = /(?:\b(?:no|not|without|never|skip|minus|hates?|nor|instead of|get rid of|remove|losing|lose|(?:not|n't) (?:a |really a |a big )?(?:fan of|into|keen on|crazy about|fond of)|(?:don't|don’t|dont|do not|doesn't|does not|didn't|won't|wouldn't) (?:really )?(?:want|need|like|love|care for|have|use)))\s+(?:(?:a|an|any|the|our|need|want|like|for|to|have|really|extra|more|built ?-?in|recessed|shampoo|soap|shower|wall|corner|tiled?|big|small|separate|kind of|sort of|(?:the )?(?:room|space|money) for)\s+)*(?:(?:curbs?|niches?|bench(?:es)?|seats?|windows?|doors?|glass|hoods?|range|stove|cabinets?|uppers|shel(?:f|ves))\s*(?:,\s*)?(?:or|nor|and(?= (?:niche|bench|seat|cabinet|hood)))\s+(?:(?:a|an|any|the|upper|wall|corner)\s+)*)*$/;
/** “A bench is not needed”, “niche: no”. */
const REFUSED_AFTER = /^\s*(?:(?:is|are|we|i|they|would)\s+)*(?:not\b|n't|don't|do not|isn't|aren't|never|unnecessary|[:?]\s*no\b)(?!\s+(?:too|very|so|sure|far|in|on)\b)/;
/** Somebody else's, or what is there now. */
const THERE = /\b(?:(?:old|current|existing|former) (?:shower|tub|bathroom|one|kitchen)|(?:sister|mother|friend|neighbor|parent|hotel)\w*(?:'s)?)\b[^,.;]*\b(?:has|had|have|with)\b[^,.;]*$/, UNSURE = /\b(?:maybe|perhaps|possibly|not sure|unsure|undecided|might|thinking (?:about|of)|wonder\w*|if there(?:'s| is) room|either|whether)\b[^,.;]*$/;
const wished = (text: string, from: number, to: number): 'yes' | 'no' | 'open' => { const before = text.slice(Math.max(0, from - 90), from), after = text.slice(to, to + 40); return REFUSED.test(before) || REFUSED_AFTER.test(after) || THERE.test(before) ? 'no' : UNSURE.test(before) || /^\s*(?:,?\s*(?:maybe|perhaps|if there(?:'s| is) room|if (?:it|one) fits|\?))/.test(after) ? 'open' : 'yes'; };

const NUM = String.raw`(\d*\.?\d+)\s*(feet\b|foot\b|ft\b\.?|'|inch(?:es)?\b|in\b\.?(?!\s+(?:the|a|my|our)\b)|"|cm\b|centimet\w+|mm\b|m\b|met(?:er|re)s?\b)?`, SIDE = String.raw`(?:\s*(wide|across|long|tall|high|deep))?`;
const PAIR = new RegExp(`${NUM}${SIDE}\\s*(?:x|×|by)\\s*(?:about )?${NUM}${SIDE}(?:\\s*(?:x|×|by)\\s*${NUM}(?:\\s*deep)?)?`, 'g'), ONE = new RegExp(`${NUM}\\s*(?:-\\s*)?(wide|across|long|tall|high|deep)?`, 'g');
/** mm of a number beside a part. Without a unit such a thing is said in inches, or in centimeters where the job is metric. */
const mmOf = (v: string, unit: string | undefined, units: Units, other?: string): number => { const u = unit ?? other ?? (units === 'in' ? 'in' : Number(v) > 100 ? 'mm' : 'cm'); return tidy(Number(v) * (/^(f|')/.test(u) ? 304.8 : /^(in|")/.test(u) ? 25.4 : /^c/.test(u) ? 10 : /^mm/.test(u) ? 1 : 1000)); };
const wallIn = (s: string): SaidWall | 'both' | null => /\b(?:both|each|either|opposite) (?:side|end|wall)s?\b/.test(s) ? 'both' : /\bleft\b/.test(s) ? 'left' : /\bright\b(?! (?:next|by|under|above|over|at|in|there|away|now|size|height))/.test(s) ? 'right' : /\b(?:back|rear|far|long|main)[- ](?:wall|end|side)\b|\b(?:at|in|on|along|across) the (?:whole |entire |full )?(?:back|rear)\b|\bopposite the (?:door|entrance|entry)\b/.test(s) ? 'back' : null;
const NOUN = /\b(?:niches?|bench(?:es)?|seat(?:s|ing)?|curb|windows?|doors?|tubs?|range|stove|hood|cabinets?|counters?|walls? tile|floor|drain|glass|ceiling)\b/;

type Mention = { from: number; to: number; is: 'yes' | 'no' | 'open'; /** The words round it that are about it and nothing else. */ near: string; start: number };
/** Every place a part is spoken of, with the words that belong to it: from the last stop or other part to the next. */
function mentions(text: string, find: RegExp): Mention[] {
  return [...text.matchAll(find)].map(m => {
    const from = m.index, to = from + m[0].length, before = text.slice(Math.max(0, from - 70), from), stops = [...before.matchAll(new RegExp(`[.;!](?=\\s)|,|\\b(?:and|with|plus|but|no|without)\\b|${NOUN.source}`, 'g'))], last = stops.at(-1), start = from - before.length + (last ? last.index + last[0].length : 0);
    // A stop inside “12 in. x 24 in.” is no end of the sentence.
    const after = text.slice(to, to + 90), end = /[.;!](?=\s+(?!x\b)|$)|\b(?:with(?! (?:a |1 |2 )?(?:glass )?shel)|plus|but|no|without)\b|,(?!\s*(?:about|\d+\s*(?:x|by|"|in\b|inch|cm)|(?:in|on|at) the ))|\band\b(?!\s+\d+\s*(?:"|in\b|inch\w*|cm)?\s*(?:tall|high|wide|deep))/.exec(after), cut = after.slice(0, end?.index ?? after.length), other = NOUN.exec(cut.replace(/^\W*/, x => ' '.repeat(x.length)));
    return { from, to, is: wished(text, from, to), start, near: text.slice(start, to) + (other ? cut.slice(0, other.index) : cut) };
  });
}
type Sized = { width: number | null; height: number | null; depth: number | null; spans: [number, number][] };
/** The sizes said beside a part. Of a pair the first is the width, as the trade says it, unless the words tell otherwise. */
function sizeIn(m: Mention, units: Units): Sized {
  const out: Sized = { width: null, height: null, depth: null, spans: [] }, put = (label: string | undefined, usual: 'width' | 'height', v: number) => { out[label === undefined ? usual : /tall|high/.test(label) ? 'height' : label === 'deep' ? 'depth' : 'width'] = v; }, span = (x: RegExpMatchArray) => out.spans.push([m.start + x.index!, m.start + x.index! + x[0].length]);
  const pair = [...m.near.matchAll(PAIR)][0];
  if (pair) { const [, a, ua, la, b, ub, lb, c, uc] = pair; const flip = /tall|high/.test(la ?? '') && !lb; put(la, 'width', mmOf(a, ua, units, ub)); put(lb, flip ? 'width' : 'height', mmOf(b, ub, units, ua)); if (c) out.depth = mmOf(c, uc, units, ub ?? ua); span(pair); return out; }
  for (const x of m.near.matchAll(ONE)) { if (!x[2] && !x[3]) continue; if (/^\s*(?:up|off|from|above|over)\b/.test(m.near.slice(x.index + x[0].length))) { span(x); continue; } put(x[3], 'width', mmOf(x[1], x[2], units)); span(x); }
  return out;
}

const PAINTS: [RegExp, string][] = [[/sage(?: green)?/, '#a3ad94'], [/(?:dark|deep|forest|hunter|bottle|emerald) green/, '#3c5445'], [/olive(?: green)?/, '#7b7c58'], [/(?:light|pale|soft|mint) green/, '#b9c4b1'], [/green/, '#6d8570'], [/navy(?: blue)?|(?:dark|deep) blue/, '#2c3c50'], [/(?:light|pale|soft|powder) blue/, '#b3c3cd'], [/blue/, '#5d7a90'], [/teal/, '#3f6f78'], [/black/, '#2b2c2d'], [/charcoal|(?:dark|deep) gr[ae]y/, '#4b4e50'], [/greige/, '#c3baab'], [/(?:light|pale|soft) gr[ae]y/, '#c9cac7'], [/gr[ae]y/, '#9b9e9e'], [/cream(?:y)?|ivory|off[- ]white|warm white|linen/, '#eae4d6'], [/beige|tan|taupe|sand/, '#cfc0a8'], [/white/, '#eeece6'], [/terra ?cotta|rust/, '#a9684a'], [/red|burgundy/, '#7c3a36'], [/pink|blush/, '#dcb9ae'], [/yellow|butter/, '#e3cf94'], [/brown|chocolate/, '#6b4e3b']];
const METALS: [RegExp, string][] = [[/brass|gold/, '#b8944f'], [/copper/, '#a9684a'], [/bronze/, '#5a4a3c'], [/black/, '#2b2c2d'], [/chrome|nickel|silver|stainless|steel/, '#b9bcbe']];
const WOOD = /(?:(?:white|red|natural|dark|smoked|fumed|light|rift|bleached) )?oak|walnut|maple|birch|cherry|hickory|pecan|ash|teak|mahogany|cedar|pine|wood(?:en)?/;
const OTHERS: [RegExp, string][] = [[/butcher ?block/, '#b98f60'], [/soap ?stone/, '#4d5250'], [/concrete/, '#a5a39e'], [/marble|quartz(?:ite)?|granite/, '#e6e3dc'], [/stainless(?: steel)?|steel/, '#b9bcbe'], [/plaster/, '#f2ecdf']];
const COLOR = new RegExp(`\\b(?:${WOOD.source}|${[...PAINTS, ...OTHERS].map(([r]) => r.source).join('|')})\\b`, 'g');
const colorOf = (words: string): string | null => new RegExp(`^(?:${WOOD.source})$`).test(words) ? woodColor(words) : [...PAINTS, ...OTHERS].find(([r]) => new RegExp(`^(?:${r.source})$`).test(words))?.[1] ?? null;
/** The color right before a word, “white oak cabinets”, or told of it after, “cabinets are sage green”, “cabinets in walnut”. */
function colored(text: string, from: number, to: number): SaidColor & { at: number } | null {
  const before = /(?:^|[^a-z])((?:[a-z'-]+\s+){0,5})$/.exec(text.slice(Math.max(0, from - 60), from))?.[1].split(/\b(?:and|with|no|not|or|the|a|our|have|to|tile)\b/).at(-1) ?? '', last = [...before.matchAll(COLOR)].at(-1), after = /^\s*(?:(?:will be|are|is|in|made of|painted|of)\s+)+(?:a |an |the )?((?:[a-z-]+\s*){1,3})/.exec(text.slice(to, to + 50))?.[1], next = after && [...after.matchAll(COLOR)][0], got = last?.[0] ?? (next && next.index < 12 ? next[0] : null), color = got && colorOf(got);
  return got && color ? { words: got, color, at: last ? text.lastIndexOf(got, from) : text.indexOf(got, to) } : null;
}
/** The words without the colors of cabinets, counters, hoods and the like: “green cabinets” ask for no green tile. */
export function withoutKitchen(words: string): string {
  const text = words.toLowerCase(); let out = words;
  for (const m of text.matchAll(/\b(?:(?:(?:upper|wall|lower|base|kitchen) )?(?:cabinets?|cabinetry|cupboards?|uppers|lowers|island)|(?:(?:range|vent) )?hoods?|counter ?tops?|counters?|worktops?|vanity|appliances?)\b/g)) { const c = colored(text, m.index, m.index + m[0].length); if (c) out = out.slice(0, c.at) + ' '.repeat(c.words.length) + out.slice(c.at + c.words.length); }
  return out;
}
function kitchenIn(text: string, units: Units): { kitchen: SaidKitchen | null; spans: [number, number][] } {
  const k: SaidKitchen = { range: null, hood: null, cabinets: null, uppers: null, counter: null, metal: null }, spans: [number, number][] = []; let any = false;
  for (const m of mentions(text, /\b(?:gas |induction |electric )?(?:range(?!s? of\b)(?! hood)|stove(?!pipe)(?: ?top)?|cook ?top|cooker(?! hood)|hob)\b/g)) {
    if (m.is !== 'yes' || /\b(?:price|cost|budget|in the|wide|whole|color|full) range$/.test(text.slice(0, m.to))) continue; const s = sizeIn({ ...m, near: text.slice(m.start, m.to) }, units), side = m.near; spans.push(...s.spans);
    k.range = { at: /\bleft\b/.test(side) ? 'left' : /\bright\b/.test(side) ? 'right' : /\b(?:middle|center|centre)(?:ed)?\b/.test(side) ? 'middle' : k.range?.at ?? null, width: s.width ?? k.range?.width ?? null }; any = true;
  }
  for (const m of mentions(text, /\b(?:(?:range|vent|cooker|extractor) )?hoods?\b/g)) if (m.is === 'yes') { k.hood = colored(text, m.from, m.to) ?? (k.hood || true); any = true; } else if (m.is === 'no') k.hood = false;
  for (const m of mentions(text, /\b(?:(?:upper|wall|lower|base|kitchen) )?(?:cabinets?|cabinetry|cupboards?|uppers|lowers)\b/g)) {
    const upper = /upper|wall/.test(text.slice(m.from, m.to)); if (m.is === 'no') { if (upper) { k.uppers = false; any = true; } continue; } if (m.is === 'open' || /\b(?:to|under|below|beneath|up to) (?:the |our |my )?$/.test(text.slice(0, m.from)) && !colored(text, m.from, m.to)) continue;
    const c = colored(text, m.from, m.to) ?? true; any ||= c !== true; if (upper) k.uppers = c === true && k.uppers ? k.uppers : c; else { if (c !== true || !k.cabinets) k.cabinets = c; }
  }
  if (/\b(?:open|floating) shel(?:f|ves|ving)\b/.test(text) && k.uppers === null) k.uppers = false;
  for (const m of mentions(text, /\b(?:counter ?tops?|counters?|worktops?)\b/g)) { const c = colored(text, m.from, m.to); if (m.is === 'yes' && c) { k.counter = c; any = true; } }
  const metal = [...text.matchAll(new RegExp(`\\b(${METALS.map(([r]) => r.source).join('|')})\\s+(?:hardware|handles?|pulls?|knobs?)\\b`, 'g'))].at(-1)?.[1]; if (metal) k.metal = { words: metal, color: METALS.find(([r]) => new RegExp(`^(?:${r.source})$`).test(metal))![1] };
  return { kitchen: any ? k : null, spans };
}

/** What was said of niches, seats and a kitchen, in the sizes and in the words. Both come in digits (`digits` of saidSizes.ts). */
export function readParts(place: string, sizes: string, words: string, units: Units): SaidParts {
  const text = `${sizes} ; ${words}`, spans: [number, number][] = [], out: SaidParts = { niches: [], stacked: false, seat: null, kitchen: null, rest: sizes, open: [] };
  if (place === 'shower' || place === 'tub') {
    const named: SaidNiche[] = []; let count = 0, unsure = false;
    for (const m of mentions(text, /\b(?:niches?|nooks? for (?:the )?(?:shampoo|bottles|soap)|recessed shel(?:f|ves)|cubb(?:y|ies))\b/g)) {
      if (m.is === 'no') continue; if (m.is === 'open') { unsure = true; continue; }
      const lead = text.slice(m.start, m.from), s = sizeIn(m, units), many = /s$/.test(text.slice(m.from, m.to)) ? Number(/^\s*(\d)\b(?!\s*(?:x|by|"|'|in\b|inch|ft|foot|cm|\.))/.exec(lead)?.[1] ?? 2) : 1, wall = wallIn(m.near), said = /^\s*(\d)\s/.exec(lead), high = new RegExp(`^[^.;]*?${NUM}\\s*(?:up )?(?:off|from|above|over) the (?:floor|ground)`).exec(text.slice(m.to, m.to + 110)), long = /\b(?:long|horizontal|wide|full[- ](?:width|length)|wall[- ]to[- ]wall)\b/.test(m.near.replace(/\d[^a-z]*(?:in|inch|inches|cm|mm|ft)?\.?\s*(?:wide|long)|\blong wall\b/g, '')); spans.push(...s.spans); if (said && many > 1) spans.push([m.start + said[0].indexOf(said[1]), m.start + said[0].indexOf(said[1]) + 1]);
      const one = { wall: wall === 'both' ? null : wall, width: s.width, height: s.height, depth: s.depth, up: high ? mmOf(high[1], high[2], units) : null, long: long || s.width !== null && s.height !== null && s.width > s.height };
      // “A niche in the back wall and one on the left.”
      const more = /^[^.;]{0,60}?\band (?:1|another(?: 1)?|a (?:second|smaller)(?: 1)?) (?:in|on) the (left|right|back)\b/.exec(text.slice(m.to, m.to + 110))?.[1] as SaidWall | undefined;
      const same = !/\b(?:another|a second|1 more|an extra)\b/.test(lead) && named.find(n => wall === null || n.wall === null || n.wall === wall); count = Math.max(count, wall === 'both' ? 2 : many);
      if (same) Object.assign(same, { wall: same.wall ?? one.wall, width: one.width ?? same.width, height: one.height ?? same.height, depth: one.depth ?? same.depth, up: one.up ?? same.up, long: same.long || one.long }); else named.push(one);
      if (wall === 'both') { named.at(-1)!.wall = 'left'; named.push({ ...named.at(-1)!, wall: 'right' }); } if (more) named.push({ ...one, wall: more, width: null, height: null, long: false });
    }
    while (named.length && named.length < Math.min(count, 4)) named.push({ ...named[0] }); out.niches = named.slice(0, 4); out.stacked = named.length > 1 && /\b(?:stacked|(?:above|over|on top of) (?:each|the|1) other|1 (?:above|over) the other|1 above another)\b/.test(text); if (!named.length && unsure) out.open.push('niche');
  }
  if (place === 'shower') {
    for (const m of mentions(text, /(?<!\b(?:toilet|window|love|car) )\b(?:bench(?:es)?|seat(?:s|ing)?|(?:somewhere|place|spot) to sit)\b/g)) {
      const s = sizeIn(m, units); if (m.is === 'no') continue; if (m.is === 'open' || /\b(?:teak|wood(?:en)?|fold\w*(?:[- ]down)?|flip\w*(?:[- ]down)?|portable|free ?standing|removable)\b/.test(text.slice(m.start, m.from))) { if (!out.seat && !out.open.includes('seat')) out.open.push('seat'); continue; }
      const wall = wallIn(m.near), corner = /\bcorner\b/.test(m.near) || /seat|sit/.test(text.slice(m.from, m.to)) && !/\b(?:along|across|whole|full|entire)\b/.test(m.near); spans.push(...s.spans);
      // A length of a bench is that of its wall; a number alone is how far it stands out.
      const lone = s.width !== null && s.width <= inches(24) ? s.width : null; out.seat = { kind: corner ? 'corner' : out.seat?.kind ?? 'bench', at: wall === 'both' ? null : wall ?? out.seat?.at ?? null, depth: s.depth ?? lone ?? out.seat?.depth ?? null, height: s.height ?? out.seat?.height ?? null };
    }
    if (out.seat) out.open = out.open.filter(x => x !== 'seat');
  }
  if (place === 'backsplash') { const k = kitchenIn(text, units); out.kitchen = k.kitchen; spans.push(...k.spans); }
  out.rest = spans.filter(([, to]) => to <= sizes.length).reduce((t, [a, b]) => t.slice(0, a) + ' '.repeat(b - a) + t.slice(b), sizes);
  return out;
}

/** How large a niche is that was said without its size or with half of it. */
export function nicheSize(n: SaidNiche, units: Units, wide: number): { width: number; height: number; depth: number } {
  const u = usualSize('niche', units), step = units === 'in' ? inches(1) : 10, most = Math.floor((wide - (units === 'in' ? inches(12) : 300)) / step) * step, long = Math.max(u.width, u.height), short = Math.min(u.width, u.height);
  const [w, h] = n.long && n.width === null && n.height === null ? [Math.max(short, Math.min(units === 'in' ? inches(36) : 900, most)), short] : [n.width ?? (n.long ? long : short), n.height ?? (n.long ? short : long)];
  return { width: tidy(n.width === null ? Math.min(w, most) : w), height: h, depth: n.depth ?? u.depth };
}
