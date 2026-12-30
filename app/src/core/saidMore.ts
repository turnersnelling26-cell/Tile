// Parts of a space that only some speak of: a corner shower, a half wall, a corner shelf, a fold-down seat, a tiled ceiling, one wall outdoors, an apron, a counter round a corner. saidParts.ts reads the usual ones, saidSpace.ts draws both.
import { USUAL_PAINT, type Surface, type Thing } from './job.ts';
import { mentions, mmOf, NUM, wallIn, wished, type SaidWall } from './saidParts.ts';
import { bounds } from './geometry.ts';
import { PRESETS } from './things.ts';
import { formatLength, inches, tidy, type Units } from './units.ts';
import { woodColor } from './woods.ts';

type Side = 'left' | 'right';
export type SaidMore = {
  /** Two walls in a corner of the room, glass on the other two sides; `ours` when nobody said which side is open. */ corner: { open: Side; ours: boolean } | null;
  half: { side: Side; ours: boolean; height: number | null; glass: boolean } | null; /** A corner shelf, or a floating one over a backsplash. */ shelf: { at: Side | null; many: number; /** One in each corner. */ each?: boolean; glass?: boolean } | null; /** Something to put a foot on. */ foot: boolean; fold: { wall: SaidWall | null } | null;
  /** A bench that hangs. */ floating: { wall: SaidWall | null; depth: number | null } | null; ceiling: boolean; steam: boolean; /** Only the wall in front of one is tiled. */ one: boolean; outdoors: boolean; apron: boolean; /** The fridge stands along this counter. */ fridge: Side | true | null; /** A powder room or the wall over a vanity: no kitchen. */ basin: boolean; /** Only the part behind the range. */ only: boolean; /** A shower head at each end. */ heads: boolean; /** Two benches. */ benches: boolean;
};
const has = (text: string, find: RegExp): RegExpExecArray | null => { const m = new RegExp(find.source, 'g'); for (let x = m.exec(text); x; x = m.exec(text)) if (wished(text, x.index, x.index + x[0].length) === 'yes') return x; return null; };
const sideIn = (s: string): Side | null => /\bleft\b/.test(s) ? 'left' : /\bright\b(?! (?:next|by|at|in|there|away|now))/.test(s) ? 'right' : null;

/** `text`: sizes and words in digits. `plumbing`: the wall with the shower head, which stays. */
export function readMore(place: string, text: string, units: Units, plumbing: SaidWall | null): SaidMore {
  const out: SaidMore = { corner: null, half: null, shelf: null, foot: false, fold: null, floating: null, ceiling: false, steam: false, one: false, outdoors: false, apron: false, fridge: null, basin: false, only: false, heads: false, benches: false }, shower = place === 'shower', bath = shower || place === 'tub';
  if (bath) {
    if (shower) {
      const two = has(text, /\bglass on (?:2|both|the other 2) sides\b|\b(?:2|two) of (?:the |its )?sides (?:(?:will be|are|is|in|to be|of|all) )*glass\b|\b2 (?:glass sides|sides (?:of |in |are )?(?:all )?glass)\b/), stall = has(text, /\bcorner shower\b|\bshower (?:is |goes |sits )?(?:in|into) (?:the|a) corner\b|\b(?:on|only|just) 2 walls\b|\b2 (?:tiled )?walls (?:of tile|only|get tile|are tiled)\b/), m = !/\bneo[- ]?angle\b/.test(text) && (two || stall);
      if (m) { const said = /\bglass (?:wall |panel |side )?(?:is )?(?:on|at|along) (?:the )?(?:front and (?:the )?)?(left|right)\b/.exec(text)?.[1] as Side | undefined; out.corner = { open: said ?? (plumbing === 'right' ? 'left' : 'right'), ours: !said }; }
      const half = mentions(text, /\b(?:half|pony|knee)[- ]?walls?\b/g).find(m => m.is === 'yes');
      if (half) { const near = `${text.slice(half.start, half.to)}${/^[^.;]{0,90}/.exec(text.slice(half.to))![0]}`, said = sideIn(near), n = new RegExp(`${NUM}\\s*(?:tall|high)\\b`).exec(near); out.half = { side: said ?? (plumbing === 'right' ? 'left' : 'right'), ours: !said, height: n && mmOf(n[1], n[2], units), glass: /\bglass (?:above|over|on (?:top|it))\b|\bglass\b[^.;]{0,12}\b(?:above|over|on top)\b|\b(?:half|pony|knee)[- ]?wall\b[^.;]{0,30}\b(?:with|and) (?:a )?(?:clear |fixed )?glass\b/.test(text) }; out.corner = null; }
      for (const m of mentions(text, /\b(?:bench(?:es)?|seats?)\b/g)) if (m.is === 'yes') { const lead = text.slice(m.start, m.from); if (/\b(?:fold\w*|flip\w*|drop)(?:[- ](?:down|up|away))?\s*(?:teak |wood(?:en)? )?$/.test(lead)) out.fold = { wall: wallIn(m.near) as SaidWall | null }; else if (/\bfloating\b/.test(lead)) { const n = new RegExp(`${NUM}\\s*deep\\b`).exec(m.near), w = wallIn(m.near); out.floating = { wall: w === 'both' ? null : w, depth: n && mmOf(n[1], n[2], units) }; } }
      const outside = /\b(?:outdoors?|outside|garden|poolside)\s+(?:rinse |hot )?shower\b|\bshower (?:is )?(?:outside|outdoors|in the (?:garden|yard)|by the pool)\b/.test(text); out.outdoors = outside; out.one = outside && /\bon (?:the|a|our) (?:[a-z]+ )?wall\b/.test(text) || /\b(?:only|just) (?:1|the back) wall\b|\b1 (?:tiled )?wall only\b/.test(text);
    }
    out.benches = shower && /\b(?:2|two) (?:[a-z]+ )?benches\b|\b(?:another|a second) bench\b/.test(text) && !/\b(?:no|not|without) (?:2|two) benches\b/.test(text);
    out.foot = shower && (/\bfoot ?(?:rest|ledge|step|perch)\b/.test(text) || /\b(?:ledge|step|place|spot|somewhere)\b[^.;]{0,24}(?<!\d |\d)\b(?:foot|leg|legs)\b(?! (?:wide|by|long|x))/.test(text) || /\bsha(?:v|ving)\w* (?:ledge|step)\b/.test(text)) && !/\bno (?:foot ?rest|ledge)\b/.test(text);
    out.heads = /\b(?:2|double|dual) shower ?heads?\b[^.;\d]{0,14}(?:1 )?(?:on |at |in )?(?:the )?(?:each|either|both|opposite)(?: of the)? (?:end|side|wall)s?\b|\bshower ?heads? (?:on|at|in) (?:both|each|either|opposite) (?:end|side|wall)s?\b/.test(text);
    const steam = shower && has(text, /\bsteam\b(?! ?(?:radiat|clean|iron|heat|mop|train|engine))/); out.steam = !!steam; out.ceiling = !!steam || !!has(text, /\btiled? (?:on |over )?(?:the |a )?ceiling\b|\bceiling (?:is |to be |gets |should be )?(?:tiled|in tile|too|as well)\b|\bceiling and all\b|\btile (?:the )?(?:walls and (?:the )?ceiling|everything including the ceiling)\b/);
    const shelf = mentions(text, /(?<!\brecessed )\bshel(?:f|ves)\b/g).find(m => m.is === 'yes' && !/\bnich(?:e|es)\b[^.;]{0,30}$/.test(text.slice(0, m.from)) && !/^[^.;,]{0,20}\b(?:in|inside) (?:the |each |both )?(?:niches?|it)\b/.test(text.slice(m.to)) && !/\b(?:toilet|vanity|towels?)\b/.test(m.near)); if (shelf) out.shelf = { at: sideIn(shelf.near), many: /ves/.test(text.slice(shelf.from, shelf.to)) ? Math.min(3, Number(/\b([23])\s+(?:[a-z]+ ){0,2}$/.exec(text.slice(shelf.start, shelf.from))?.[1] ?? 2)) : 1, each: /\b(?:in )?(?:the |both |each |2 )?corners\b/.test(shelf.near) };
    if (place === 'tub') out.apron = !!has(text, /\btiled? (?:the )?(?:apron|skirt|front)\b|\b(?:apron|skirt)\b[^.;,]{0,14}\btiled?\b|\btiled (?:tub )?(?:apron|deck)\b/);
  } else if (place === 'backsplash') {
    const shelf = mentions(text, /\b(?:floating|open|wood(?:en)?|oak|walnut|display|long|glass|metal|brass)\s+(?:floating |wood(?:en)? |oak |walnut )?shel(?:f|ves)\b/g).find(m => m.is === 'yes'); if (shelf) out.shelf = { at: sideIn(shelf.near), many: /ves/.test(text.slice(shelf.from, shelf.to)) ? 2 : 1, glass: /glass/.test(text.slice(shelf.from, shelf.to)) };
    const f = mentions(text, /\b(?:fridge|refrigerator)\b/g).find(m => m.is === 'yes'); if (f) out.fridge = sideIn(f.near) ?? true;
    out.basin = /\b(?:powder ?room|half bath|vanity|bathroom (?:sink|wall)|wash ?basin)\b/.test(text) && !/\bkitchen\b/.test(text); out.only = !out.basin && /\b(?:behind|over|above) (?:the |our |my )?(?:\d+ ?(?:in|inch|")? )?(?:range|stove|cook ?top) only\b|\b(?:only|just) (?:the (?:part|wall|bit|area) )?(?:behind|over|above) (?:the |our |my )?(?:\d+ ?(?:in|inch|")? )?(?:range|stove|cook ?top)\b/.test(text);
  }
  return out;
}

/** “8 feet on the sink side and 5 feet on the stove side”: the counter goes round a corner. The run with the range is the one in front, for the tile goes higher only there. */
export type SaidCorner = { main: string; other: string; /** What is on the other run. */ sink: boolean; range: boolean; side: Side; ours: boolean };
export function readCorner(text: string): { corner: SaidCorner; /** The text with only the run in front left in it. */ rest: string } | null {
  const N = String.raw`(\d*\.?\d+\s*(?:feet|foot|ft\.?|'|inch(?:es)?|in\b\.?|"|cm|mm|m\b)?(?:\s*\d{1,2}(?:\.\d+)?\s*(?:"|in\b|inch(?:es)?))?)`, ON = String.raw`\s*(?:long )?(?:on|along|for|of) (?:the |1 |a )?([a-z]+(?: [a-z]+)?)(?: (?:side|wall|run|leg|end))?`;
  const ways = new RegExp(`${N}\\s*(?:on |along |down |for )?(?:the )?1 (?:way|side|wall|leg|direction)?\\W*(?:and |by |then )?${N}\\s*(?:on |along |down |for )?the other(?: way| side| wall| leg| direction)?`).exec(text);
  if (ways) { const cook = /\b(?:range|stove|cook ?top)\b/.test(text), at = ways.index; return { corner: { main: ways[1], other: ways[2], sink: false, range: cook, side: 'left', ours: true }, rest: `${text.slice(0, at)} ${ways[1]} wide , ${text.slice(at + ways[0].length)}` }; }
  const m = new RegExp(`${N}${ON}\\s*(?:,|and|,? ?by|with|plus)+\\s*(?:then |about |another )*${N}${ON}`).exec(text), shaped = /\bL[- ]?shaped?\b|\bgoes (?:a)?round (?:the|a) corner\b|\bcorner (?:counter|kitchen)\b/i.test(text), bare = !m && shaped ? new RegExp(`${N}\\s*(?:x|by|and|\\+|plus)\\s*(?:about )?${N}`).exec(text) : null;
  if (!m && !bare || m && !shaped && !/\bother\b|\breturn\b/.test(`${m[2]} ${m[4]}`)) return null;
  const [a, oa, b, ob] = m ? [m[1], m[2], m[3], m[4]] : [bare![1], '', bare![2], ''], cook = /range|stove|cook|hood/, unit = /[a-z'"]/.exec(b) && !/[a-z'"]/.test(a) ? b.replace(/^[\d.\s]+/, '') : '', first = !cook.test(ob), other = first ? ob : oa, hit = m ?? bare!, rest = `${text.slice(0, hit.index)} ${first ? `${a}${unit}` : b} wide ${cook.test(oa + ob) ? ', range ,' : ''} ${text.slice(hit.index + hit[0].length)}`;
  const side = sideIn(other) ?? (sideIn(first ? oa : ob) === 'left' ? 'right' : sideIn(first ? oa : ob) === 'right' ? 'left' : null);
  return { corner: { main: first ? `${a}${unit}` : b, other: first ? b : `${a}${unit}`, sink: /\bsink\b/.test(other), range: cook.test(oa + ob), side: side ?? 'left', ours: !side }, rest };
}
export const lengthOf = (s: string, units: Units): number => { const m = new RegExp(`^${NUM}(?:\\s*(\\d+(?:\\.\\d+)?))?`).exec(s.trim())!; return tidy((!m[2] && units === 'in' && Number(m[1]) <= 24 ? Number(m[1]) * 304.8 : mmOf(m[1], m[2], units)) + (m[3] ? inches(Number(m[3])) : 0)); };

const wood = () => woodColor('oak') ?? '#b98f60';
/** A thing on a wall: from its left end, over the floor of the room, standing out from it. */
export function onWall(w: Surface, id: string, name: string, kind: Thing['kind'], a: number, up: number, [wide, deep, high]: [number, number, number], color: string, more: Partial<Thing> = {}, out = 0): Thing {
  const t = w.place.turnDeg * Math.PI / 180; return { id, name, kind, at: { x: tidy(w.place.x + a * Math.cos(t) + out * Math.sin(t)), y: tidy(w.place.y + a * Math.sin(t) - out * Math.cos(t)), z: tidy(up) }, size: [tidy(wide), tidy(deep), tidy(high)], turnDeg: w.place.turnDeg, color, finish: 'satin', ...more };
}
export type Added = { things: Thing[]; read: string[]; assumed: string[]; not: string[] };
const wallAt = (all: Surface[], side: string) => all.find(s => s.type === 'wall' && s.id.endsWith(`-${side}-wall`)), size = (inch: number, u: Units) => u === 'in' ? inches(inch) : Math.round(inch * 2.5) * 10;
const clear = (w: Surface, x: number, z: number, wide: number, high: number) => w.openings.every(o => { const b = bounds([o.outline]); return b.x1 <= x || b.x0 >= x + wide || b.y1 <= z || b.y0 >= z + high; });
/** The wall of a fold-down seat: the one that was said, or across from the shower head. */
export const foldAt = (m: SaidMore, head: SaidWall | null): SaidWall | null => m.fold && (m.fold.wall ?? (head === 'left' ? 'right' : 'left'));
/** Corner shelves and the fold-down seat of a shower or tub. */
export function hang(m: SaidMore, surfaces: Surface[], units: Units, seatUp: number, head: SaidWall | null): Added {
  const out: Added = { things: [], read: [], assumed: [], not: [] }, f = (n: number) => formatLength(n, units), back = wallAt(surfaces, 'back');
  if (m.shelf) {
    const sides = ([m.shelf.at, head === 'right' ? 'left' : 'right', head === 'right' ? 'right' : 'left'] as (Side | null)[]).filter((s): s is Side => !!s && !!wallAt(surfaces, s)), at = sides[0], leg = size(8, units);
    if (!back || !at) out.not.push('a corner shelf (seat_or_shelf)');
    else { /* a corner shelf hangs on the wall whose left end lies in the corner */ for (let i = 0; i < m.shelf.many; i++) { const each = m.shelf.each && sides.length > 1 && m.shelf.many === 2, end = each && i ? sides.find(s => s !== at)! : at, on = end === 'left' ? back : wallAt(surfaces, 'right')!, up = size(m.shelf.many > 1 && !each ? 38 + i * 14 : 46, units), x = 0; if (!clear(on, x, up - on.place.z, leg, inches(1))) { out.not.push(`a corner shelf, whose place an opening takes (seat_or_shelf)`); break; } out.things.push(onWall(on, 'corner-shelf', 'Corner shelf', 'corner-shelf', x, up, [leg, leg, inches(0.5)], '#cfc9bd')); }
      if (out.things.length) out.assumed.push(`${m.shelf.many > 1 ? `${m.shelf.many} corner shelves` : 'the corner shelf'} at ${m.shelf.each && m.shelf.many === 2 && sides.length > 1 ? 'both ends' : `the ${at} end`} of the back wall, ${f(leg)} along each wall, ${f(size(m.shelf.many > 1 && !(m.shelf.each && m.shelf.many === 2) ? 38 : 46, units))} over the floor; seat_or_shelf puts a real one in its place`); }
  }
  if (m.fold) {
    const want = foldAt(m, head)!, w = wallAt(surfaces, want) ?? back, wide = size(18, units), deep = size(15, units);
    if (!w) out.not.push('a fold-down seat (seat_or_shelf)');
    else { const b = bounds([w.outline]), x = (b.x0 + b.x1 - wide) / 2, side = w === back ? 'back' : want; out.things.push(onWall(w, 'fold-down-seat', 'Fold-down seat', 'box', x, seatUp, [wide, deep, inches(1.5)], wood())); (m.fold.wall && side === want ? out.read : out.assumed).push(m.fold.wall && side === want ? `Fold-down seat on the ${side} wall.` : `the fold-down seat on the ${side} wall, ${f(seatUp)} over the floor`); out.not.push('solid wood in the wall behind the fold-down seat, and which seat it is (choose_fixtures, accessible)'); }
  }
  return out;
}
/** A side wall that only goes up part of the way. What stands over it is glass, or nothing. */
export function halved(m: NonNullable<SaidMore['half']>, surfaces: Surface[], units: Units, high: number): { surfaces: Surface[]; made: Added } {
  const made: Added = { things: [], read: [], assumed: [], not: [] }, w = wallAt(surfaces, m.side), up = m.height ?? size(42, units), f = (n: number) => formatLength(n, units);
  if (!w) return { surfaces, made: { ...made, not: ['a half wall (add_space, “block”)'] } };
  /* the foot of the wall lies lower than the floor at the entrance, from which heights are said */ const b = bounds([w.outline]), top = tidy(up - w.place.z); if (w.openings.some(o => bounds([o.outline]).y1 > top - 25) || top > b.y1 - inches(6)) return { surfaces, made: { ...made, not: [`a half wall on the ${m.side}: an opening or its height is in the way (add_space, “block”)`] } };
  const cut = { ...w, outline: w.outline.map(([x, y]): [number, number] => [x, Math.min(y, top)]).filter((p, i, all) => !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 0.5) };
  // Its body, so that a picture does not show a wall as thin as its tile: studs and a board on each side.
  made.things.push(onWall(w, 'half-wall-body', 'Half wall', 'box', b.x0, 0, [b.x1 - b.x0, inches(4.5) - 1, up], USUAL_PAINT, { finish: 'matte' }, -inches(4.5)));
  if (m.glass) made.things.push(onWall(w, 'glass-over-half-wall', 'Glass over the half wall', 'glass', b.x0, up, [b.x1 - b.x0, inches(0.375), Math.min(high, inches(84)) - up], PRESETS.glass.color, { finish: 'gloss' }, -inches(1.5)));
  made.read.push(`Half wall on the ${m.side}${m.glass ? ', glass over it' : ''}.`); made.assumed.push(`${m.ours ? `the half wall on the ${m.side}` : 'the half wall'}${m.height ? '' : `${m.ours ? ',' : ''} ${f(up)} high`}, tiled on the inside`); made.not.push('the top and the outside of the half wall (add_space, “block”): the pictures show it 4 1/2 in thick and painted, on no list');
  return { surfaces: surfaces.map(s => s === w ? cut : s), made };
}
/** The other run of a kitchen counter, with its cabinets, sink and window. `wall` is the bare wall of that run; `sink` and `window` were said to be there. */
export function otherRun(wall: Surface, side: Side, counter: number, tile: number, sink: boolean, window: { width: number; up: number; height: number } | null, base: string, top: string): Added & { hole: { across: number; up: number; width: number; height: number } | null } {
  const out: Added & { hole: { across: number; up: number; width: number; height: number } | null } = { things: [], read: [], assumed: [], not: [], hole: null }, b = bounds([wall.outline]), long = b.x1, thick = inches(PRESETS.counter.size[2]), deep = inches(25.5), from = side === 'left' ? 0 : deep, to = side === 'left' ? long - deep : long;
  if (to - from > inches(9)) out.things.push(onWall(wall, 'base-cabinets', 'Base cabinets, other run', 'base-cabinets', from, 0, [to - from, inches(24), counter - thick], base), onWall(wall, 'counter', 'Countertop, other run', 'box', from, counter - thick, [to - from, deep, thick], top));
  const mid = (from + to) / 2;
  if (sink) { const [w, d, h] = PRESETS.sink.size.map(inches); if (to - from > w + inches(6)) { out.things.push(onWall(wall, 'sink', PRESETS.sink.words, 'sink', mid - w / 2, counter + inches(PRESETS.sink.on), [w, d, h], PRESETS.sink.color, {}, inches(4)), onWall(wall, 'faucet', PRESETS.faucet.words, 'faucet', mid - inches(2), counter, [inches(4), inches(8), inches(12)], PRESETS.faucet.color, { finish: 'gloss' }, inches(1))); out.assumed.push('the sink in the middle of the other run'); } else out.not.push('the sink on the other run, which has no room for it (choose_fixtures)'); }
  if (window) { if (window.up < tile - 1 && window.width < to - from) { out.hole = { across: tidy(mid - window.width / 2), up: window.up, width: window.width, height: window.height }; } else out.not.push('the window on the other run (put_in_wall)'); }
  return out;
}
