// What somebody who understood the customer says is there: an AI in start_session (`understood`), or a person who puts the reading right in the form. It wins over the rules that read the words (saidParts.ts, saidMore.ts); they fill in only what is not given here.
//
// A part is taken whole: what is left out inside it gets our usual value and not that of the words. `false`, or an empty list, says that there is none.
import type { SaidMore } from './saidMore.ts';
import type { SaidParts, SaidWall } from './saidParts.ts';
import { SPOTS, USES, limits, type Spot } from './saidSizes.ts';
import { formatLength, inches, parseLength, tidy, type Units } from './units.ts';

type Side = 'left' | 'right';
export type At = Side | 'middle';
/** `L`: as it was typed, a bare number in the units of the job; or in mm. */
export type Understood<L = string | number, Yes = never> = {
  width?: L; depth?: L; height?: L; /** Steps. */ count?: number; curb?: boolean;
  niches?: { wall?: SaidWall; width?: L; height?: L; depth?: L; up?: L }[]; windows?: { wall?: SaidWall; at?: At; width?: L; height?: L; up?: L }[];
  bench?: false | Yes | { along?: SaidWall | 'both'; depth?: L; up?: L }; corner_seat?: false | Yes | { corner?: Side; side?: L; up?: L }; half_wall?: false | Yes | { side?: Side; height?: L; glass?: boolean };
  /** The side without a tiled wall. */ glass_side?: Side | false; /** With the shower head and valve. */ wet_wall?: SaidWall | false; drain?: SaidWall | 'middle'; ceiling?: boolean;
  range?: false | Yes | { at?: At; width?: L }; hood?: boolean; sink?: false | Yes | { at?: At; under_window?: boolean }; uppers?: boolean;
};
export type Given = Understood<number>;
type Field = keyof Understood;
/** As it is given: `true` for a part of which no more was said. */
export type AsGiven = Understood<string | number, true>;
/** The space as it stands: what was said of it (what is missing in it was not said), and what was drawn. A niche or window that could not be drawn is null there. */
export type SpaceNow = { /** The tub stands free: the sizes are those of the wall behind it. */ free?: true; said: Given; drawn: Omit<Given, 'niches' | 'windows'> & { niches: (NonNullable<Given['niches']>[number] | null)[]; windows: (NonNullable<Given['windows']>[number] | null)[] } };

const BATH: Field[] = ['niches', 'windows', 'wet_wall', 'ceiling'];
/** What can be said of each place, beside its sizes. */
export const PARTS: Record<Spot, readonly Field[]> = { shower: [...BATH, 'bench', 'corner_seat', 'half_wall', 'glass_side', 'drain', 'curb'], tub: BATH, backsplash: ['windows', 'range', 'hood', 'sink', 'uppers'], floor: [], entry: [], patio: [], fireplace: [], steps: ['count'] };
export const fieldsOf = (spot: Spot): Field[] => [...USES[spot], ...PARTS[spot]];

const NAMES: Partial<Record<Field, string>> = { corner_seat: 'corner seat', half_wall: 'half wall', wet_wall: 'wall with the shower head', glass_side: 'glass side' };
/** Whether any length in it was said in metric units. */
export const metricIn = (u: AsGiven): boolean => /\d\s*(?:mm|cm|m)\b/.test(JSON.stringify(u));

/** In mm, and checked. Throws in words that say how to put it right. */
export function givenOf(spot: Spot, u: AsGiven, units: Units): Given {
  const can = fieldsOf(spot), out: Record<string, unknown> = {}, f = (n: number) => formatLength(n, units), /* in whole inches or centimeters */ near = (n: number, round: (n: number) => number) => { const step = units === 'in' ? inches(1) : 10; return f(round(tidy(n / step)) * step); };
  const mm = (v: string | number, what: string, least: number, most: number): number => {
    const n = parseLength(String(v), units); if (n === null) throw new Error(`${what}: “${v}” is not a length. Write it like ${units === 'in' ? '"60 in" or "5 ft"' : '"1500 mm" or "1.5 m"'}.`);
    if (n < least || n > most) throw new Error(`${what}: ${f(n)} is too ${n < least ? `small. It has to be at least ${near(least, Math.ceil)}` : `large. It can be at most ${near(most, Math.floor)}`}. Say the unit with it, like ${units === 'in' ? '"5 ft"' : '"1.5 m"'}.`); return n;
  };
  const LENGTHS = ['width', 'height', 'depth', 'up', 'side'], part = (v: object, what: string): object => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && x !== null).map(([k, x]) => [k, LENGTHS.includes(k) && !(what === 'half wall' && k === 'side') ? mm(x, `${what}, ${k === 'up' ? 'height over the floor or counter' : k}`, k === 'up' ? 0 : inches(2), inches(k === 'up' ? 240 : 400)) : x]));
  for (const [k, v] of Object.entries(u) as [Field, unknown][]) {
    if (v === undefined || v === null) continue; const what = NAMES[k] ?? k;
    if (!can.includes(k)) { if (v === false || Array.isArray(v) && !v.length) continue; throw new Error(`“${k}” does not go with the place “${spot}”. For it there is: ${can.join(', ')}. Leave “${k}” out, or build a space of its own for it afterwards.`); }
    if (k === 'width' || k === 'depth' || k === 'height') { const [a, b] = limits(spot)[k]; out[k] = mm(v as string, `${SPOTS[spot]}, ${k}`, a, b); }
    else if (k === 'niches' || k === 'windows') { const all = v as object[], most = k === 'niches' ? 4 : 3; if (all.length > most) throw new Error(`${k}: ${all.length} are too many to draw at once. Give at most ${most}, and add the others with put_in_wall.`); out[k] = all.map((x, i) => part(x, `${k === 'niches' ? 'niche' : 'window'}${all.length > 1 ? ` ${i + 1}` : ''}`)); }
    else out[k] = typeof v === 'object' ? part(v, what) : v === true && ['bench', 'corner_seat', 'half_wall', 'range', 'sink'].includes(k) ? {} : v;
  }
  const g = out as Given; if (g.bench && g.corner_seat) throw new Error('bench and corner_seat: only one of the two is drawn at once. Give the one that matters more, and add the other with seat_or_shelf.');
  return g;
}

/** Puts what is given in place of what the rules read. */
export function putRight(g: Given, parts: SaidParts, more: SaidMore): void {
  const or = <T>(v: T | undefined): T | null => v ?? null, open = (...x: string[]) => { parts.open = parts.open.filter(o => !x.includes(o)); };
  if (g.niches) { parts.niches = g.niches.map(n => ({ wall: or(n.wall), width: or(n.width), height: or(n.height), depth: or(n.depth), up: or(n.up), long: n.width !== undefined && n.height !== undefined && n.width > n.height })); parts.exact = apart(g.niches); parts.stacked = parts.exact || parts.stacked && g.niches.length > 1; open('niche'); }
  if (g.windows) { parts.windows = g.windows.map(w => ({ wall: or(w.wall), width: or(w.width), height: or(w.height), up: or(w.up), small: false, at: or(w.at) })); if (!g.windows.length && parts.sink) parts.sink.window = false; open('window'); }
  if (g.bench === false && parts.seat?.kind !== 'corner' || g.bench || g.corner_seat || g.corner_seat === false && parts.seat?.kind === 'corner') { parts.seat = null; }
  if (g.bench !== undefined || g.corner_seat) { parts.second = false; more.benches = false; more.floating = null; more.fold = null; open('seat'); } else if (g.corner_seat === false) open('seat');
  if (g.bench) { const both = g.bench.along === 'both'; parts.seat = { kind: 'bench', at: both ? 'left' : or(g.bench.along) as SaidWall | null, depth: or(g.bench.depth), height: or(g.bench.up) }; parts.second = both; }
  if (g.corner_seat) parts.seat = { kind: 'corner', at: or(g.corner_seat.corner), depth: or(g.corner_seat.side), height: or(g.corner_seat.up) };
  if (g.half_wall !== undefined) { more.half = g.half_wall ? { side: g.half_wall.side ?? (parts.plumbing?.wall === 'right' ? 'left' : 'right'), ours: !g.half_wall.side, height: or(g.half_wall.height), glass: g.half_wall.glass ?? false } : null; if (g.half_wall && g.glass_side === undefined) { more.corner = null; parts.glass = null; } }
  if (g.glass_side !== undefined) { parts.glass = g.glass_side || null; more.corner = null; more.one = false; }
  if (g.wet_wall !== undefined) { parts.plumbing = g.wet_wall ? { wall: g.wet_wall, ours: false } : null; more.heads = false; }
  if (g.ceiling !== undefined) { more.ceiling = g.ceiling; if (!g.ceiling) more.steam = false; }
  if (g.range !== undefined || g.hood !== undefined || g.sink || g.uppers !== undefined || g.windows?.length && !more.basin) {
    if (g.range || g.hood || g.sink) more.basin = false; const k = parts.kitchen ??= { range: null, hood: null, cabinets: null, uppers: null, counter: null, metal: null };
    if (g.range !== undefined) { k.range = g.range ? { at: or(g.range.at), width: or(g.range.width) } : null; if (!g.range) { k.hood = null; more.only = false; if (parts.toCeiling === 'range') parts.toCeiling = null; } }
    if (g.hood !== undefined) k.hood = g.hood && (k.hood || true); if (g.uppers !== undefined) k.uppers = g.uppers && (k.uppers || true);
  }
  if (g.sink !== undefined) { parts.away = false; parts.sink = g.sink ? { at: or(g.sink.at), window: g.sink.under_window ?? false } : null; if (g.sink && g.sink.under_window && !parts.windows.length) parts.windows.push({ wall: null, width: null, height: null, up: null, small: false, at: null }); open('sink'); }
}
/** Two niches in one wall whose heights are both given, one clear over the other. */
const apart = (all: NonNullable<Given['niches']>): boolean => all.some((a, i) => all.slice(i + 1).some(b => a.wall === b.wall && a.up !== undefined && b.up !== undefined && a.height !== undefined && b.height !== undefined && (a.up + a.height < b.up || b.up + b.height < a.up)));

/** What the rules still say of a part that is given, and which is therefore no longer true. */
const ABOUT: [Field[], RegExp][] = [[['niches'], /^a niche|\(niche/], [['windows'], /^a window|\(window/], [['bench', 'corner_seat'], /^a bench or seat|\((?:bench|seat)/], [['half_wall'], /^a half wall/], [['glass_side'], /^the sides with glass|^a neo-angle/], [['wet_wall'], /^the shower head and valve/], [['ceiling'], /^tile on the ceiling|^a steam shower/], [['range', 'hood'], /^the part behind the range|\((?:range|hood)/], [['sink'], /^a kitchen sink|^the sink in the other/], [['drain'], /\(drain/]];
export const settledBy = (g: Given, x: string): boolean => ABOUT.some(([keys, r]) => keys.some(k => g[k] !== undefined) && r.test(x));
/** Lines on how a part was read, of a part that is given: `givenWords` tells of it. */
const LINES: [Field[], RegExp][] = [[['niches'], /^(?:Niche|\d niches)/], [['windows'], /^Window/], [['bench'], /^(?:Bench|A second bench)/], [['half_wall'], /^Half wall/], [['glass_side'], /^No tile on the/], [['wet_wall'], /^Shower head on/], [['drain'], /^(?:Linear d|D)rain /], [['ceiling'], /^Tile on the ceiling/], [['range'], /^Range /], [['sink'], /^Sink /]];
export const toldBy = (g: Given, line: string): boolean => LINES.some(([keys, r]) => keys.some(k => g[k]) && r.test(line));

/** Each length as it is typed, to be shown and changed. */
export const typed = (g: SpaceNow['said'] | SpaceNow['drawn'], units: Units): Understood => JSON.parse(JSON.stringify(g), (k, v) => typeof v === 'number' && k !== 'count' ? formatLength(v, units).replace('≈ ', '') : v);

/** What was given, in words, for the answer. */
export function givenWords(g: Given, units: Units): string[] {
  const f = (n: number) => formatLength(n, units), out: string[] = [], but = (a: (string | false | undefined)[]) => a.filter(Boolean).join(', ');
  for (const k of ['width', 'depth', 'height'] as const) if (g[k] !== undefined) out.push(`${k} ${f(g[k])}`); if (g.count !== undefined) out.push(`${g.count} steps`); if (g.curb !== undefined) out.push(g.curb ? 'a curb' : 'no curb');
  const opening = (what: string, x: { wall?: string; at?: string; width?: number; height?: number; depth?: number; up?: number }) => but([`a ${what}${x.width !== undefined && x.height !== undefined ? ` ${f(x.width)} x ${f(x.height)}` : x.width !== undefined ? ` ${f(x.width)} wide` : x.height !== undefined ? ` ${f(x.height)} high` : ''}${x.wall ? ` in the ${x.wall} wall` : ''}`, x.at && `at the ${x.at}`, x.depth !== undefined && `${f(x.depth)} deep`, x.up !== undefined && `${f(x.up)} up`]);
  for (const [k, one] of [['niches', 'niche'], ['windows', 'window']] as const) if (g[k]) out.push(...g[k].length ? g[k].map(x => opening(one, x)) : [`no ${one}`]);
  if (g.bench !== undefined) out.push(g.bench ? but([`a bench${g.bench.along ? g.bench.along === 'both' ? ' along both sides' : ` along the ${g.bench.along} wall` : ''}`, g.bench.depth !== undefined && `${f(g.bench.depth)} deep`, g.bench.up !== undefined && `${f(g.bench.up)} high`]) : 'no bench');
  if (g.corner_seat !== undefined) out.push(g.corner_seat ? but([`a corner seat${g.corner_seat.corner ? ` in the ${g.corner_seat.corner} corner` : ''}`, g.corner_seat.side !== undefined && `${f(g.corner_seat.side)} along each wall`, g.corner_seat.up !== undefined && `${f(g.corner_seat.up)} high`]) : 'no corner seat');
  if (g.half_wall !== undefined) out.push(g.half_wall ? but([`a half wall${g.half_wall.side ? ` on the ${g.half_wall.side}` : ''}`, g.half_wall.height !== undefined && `${f(g.half_wall.height)} high`, g.half_wall.glass && 'glass over it']) : 'no half wall');
  if (g.glass_side !== undefined) out.push(g.glass_side ? `no tiled wall on the ${g.glass_side}` : 'tiled walls on both sides'); if (g.wet_wall !== undefined) out.push(g.wet_wall ? `the shower head on the ${g.wet_wall} wall` : 'no wall named for the shower head');
  if (g.drain) out.push(g.drain === 'middle' ? 'a drain in the middle of the floor' : `a linear drain along the ${g.drain} wall`); if (g.ceiling !== undefined) out.push(g.ceiling ? 'tile on the ceiling' : 'no tile on the ceiling');
  if (g.range !== undefined) out.push(g.range ? but([`a range${g.range.width !== undefined ? ` ${f(g.range.width)} wide` : ''}`, g.range.at && `at the ${g.range.at}`]) : 'no range'); if (g.hood !== undefined) out.push(g.hood ? 'a hood' : 'no hood'); if (g.sink !== undefined) out.push(g.sink ? but([`a sink${g.sink.under_window ? ' under the window' : ''}`, g.sink.at && `at the ${g.sink.at}`]) : 'no sink'); if (g.uppers !== undefined) out.push(g.uppers ? 'wall cabinets' : 'no wall cabinets');
  return out;
}
