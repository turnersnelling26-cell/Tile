// Draws the space a customer described: its sizes (saidSizes.ts) and the niches, the seat or the kitchen they asked for (saidParts.ts). What nobody said is one of our usual choices and is named among the assumed ones.
import type { Job, Surface, Thing } from './job.ts';
import { digits, FREE_TUB, readSizes, SPOTS, spokenOf, withoutElse, type SaidSizes, type Spot } from './saidSizes.ts';
import { nicheSize, readParts, type SaidColor, type SaidNiche, type SaidParts, type SaidWall, type SaidWindow } from './saidParts.ts';
import { usualSize } from './fitted.ts';
import { bounds } from './geometry.ts';
import { foldAt, halved, hang, lengthOf, onWall, otherRun, readCorner, readMore, type SaidCorner, type SaidMore } from './saidMore.ts';
import { givenOf, givenWords, metricIn, putRight, settledBy, toldBy, type At, type Given, type AsGiven, type SpaceNow } from './saidGiven.ts';
import { addBench, addSeat } from './seats.ts';
import { CEILING_FALL } from './ceiling.ts';
import { withSteam, STEAM_NOTE } from './steam.ts';
import { angledStart, buildShower, newShower, type Niche, type Shower } from './shower.ts';
import { buildSpace, newShape, type Backsplash, type Fireplace, type Hole, type Shape, type Tub } from './spaces.ts';
import { curbTurned } from './stand.ts';
import { startedJob } from './starter.ts';
import { newThing, PRESETS, type Preset } from './things.ts';
import { formatLength, inches, tidy, type Units } from './units.ts';

export type DrawnSpace = { surfaces: Surface[]; things: Thing[]; sizes: SaidSizes; /** Spoken of and not drawn, with the tool that adds it. */ spoken: string[]; notes: string[]; /** What was given by somebody who understood it, in words. */ given: string[]; /** Each part as it was read and as it was drawn, to be put right. */ now: SpaceNow };
const PLACE = { x: 0, y: 0, z: 0, turnDeg: 0 }, NICHE = 'a niche (put_in_wall)', SEAT = 'a bench or seat (seat_or_shelf)', WINDOW = 'a window (put_in_wall)', HEAD = 'the shower head and valve (choose_fixtures)', RANGE = 'the part behind the range (add_space, “range”)';
/** in: ours. The middle of a niche over the floor, lower where one also sits in a tub; the least and most of its edges; between two of them and to a corner. */
const MIDDLE = { shower: 54, tub: 48 }, LOWEST = 30, HIGHEST = 76, APART = 4;
/** in: a bench that leaves less floor than this makes way for a corner seat. */
const STANDING = 30, BENCH = { depth: 15, height: 18 }, CORNER = { leg: 20, up: 18, thick: 4 };

/** in: ours. The top of a window over the floor where nobody said its sill, the wall that is left over it and beside it, and its sill over a counter. */
const LINTEL = 80, REST = 2, BESIDE = 3, SILL = 4;

const step = (units: Units) => units === 'in' ? inches(1) : 10, whole = (mm: number, units: Units) => tidy(Math.round(mm / step(units)) * step(units)), size = (inch: number, units: Units) => units === 'in' ? inches(inch) : Math.round(inch * 2.5) * 10;
/** `bare`: “12 x 24 in the back wall” needs no other “in”. */
const pair = (w: number, h: number, units: Units, bare = false) => { const [a, b] = [formatLength(w, units), formatLength(h, units)], unit = / ?(?:in|mm|")$/.exec(a)?.[0]; return `${unit && b.endsWith(unit) ? a.slice(0, -unit.length) : a} x ${bare && units === 'in' && unit ? b.slice(0, -unit.length) : b}`; }, capital = (s: string) => s[0].toUpperCase() + s.slice(1);

type Panes = { holes: (Hole & { wall: SaidWall })[]; /** Which of the windows each is. */ of: SaidWindow[]; read: string[]; assumed: string[]; not: string[] };
/** Where the windows go. Tile stops at them; how deep the wall is and what lines it, nobody said. */
function setWindows(all: SaidWindow[], long: Record<SaidWall, number>, high: number, floor: number, units: Units, usual: SaidWall): Panes {
  const out: Panes = { holes: [], of: [], read: [], assumed: [], not: [] }, u = usualSize('window', units);
  for (const wall of ['back', 'left', 'right'] as const) {
    const here = all.filter(w => (w.wall ?? usual) === wall);
    here.forEach((w, i) => {
      const width = w.width ?? Math.min(u.width, whole(Math.min(long[wall] / 2, long[wall] / here.length - 2 * inches(BESIDE)), units)), height = w.height ?? (w.small ? u.width : u.height), slot = long[wall] / here.length, up = w.up ?? whole(Math.max(Math.min(w.high ? high : inches(LINTEL), high - inches(REST)) - height, floor + inches(6)), units), size = pair(width, height, units, true);
      if (width > slot - inches(BESIDE) || up < floor || up + height > high + 0.5) { out.not.push(`a window of ${pair(width, height, units)}${w.up === null ? '' : ` with its sill at ${formatLength(up, units)}`}, ${width > slot - inches(BESIDE) ? `too wide for the ${wall} wall` : 'which does not lie within the tile'} (put_in_wall)`); return; }
      out.of.push(w); out.holes.push({ type: 'window', wall, across: tidy(whole(slot * (i + 0.5) - width / 2, units)), up, width, height, depth: 0 });
      // Two that are alike are told of once.
      const twin = here.length > 1 && here.every(x => x.width === w.width && x.height === w.height && x.up === w.up); if (twin && i) return;
      if (twin) { out.assumed.push(`${here.length} windows ${size} in the ${wall} wall, side by side, their sills ${formatLength(up, units)} over the floor`); return; }
      const words = `indow ${size} in the ${wall} wall, its sill ${formatLength(up, units)} over the floor`, sure = w.width !== null && w.height !== null && w.wall !== null && w.up !== null;
      if (sure) out.read.push(`W${words}.`); else { if (w.width !== null && w.height !== null) out.read.push(`Window ${size}${w.wall ? ` in the ${wall} wall` : ''}${w.up === null ? '' : `, its sill ${formatLength(up, units)} over the floor`}.`); out.assumed.push(w.width !== null && w.height !== null ? `the window${w.wall ? '' : ` in the ${wall} wall`}${w.up === null ? `${w.wall ? ' with its' : ', its'} sill ${formatLength(up, units)} over the floor` : ''}` : `a w${words}`); }
    });
  }
  if (out.holes.length) out.assumed.push('the tile stops at the window');
  return out;
}

type Set = { niches: (Niche & { wall: SaidWall })[]; /** Which of the niches each is. */ of: SaidNiche[]; read: string[]; assumed: string[]; /** Why one is left out. */ not: string[] };
/** Where the niches go: in the middle of their wall, side by side, or one over the other where the wall is too narrow for that. `start`: how far the end of that wall is from the corner of the space. */
function setNiches(p: SaidParts, spot: 'shower' | 'tub', long: Record<SaidWall, number>, start: Record<SaidWall, number>, high: number, floor: number, units: Units, panes: Panes['holes'], /** Walls that are not tiled. */ none: SaidWall[] = []): Set {
  const out: Set = { niches: [], of: [], read: [], assumed: [], not: [] }, f = (n: number) => formatLength(n, units), apart = inches(APART);
  // The widest stretch of a wall beside its windows, and whether a niche goes into it.
  const free = (wall: SaidWall): [number, number] => { let at = 0, best: [number, number] = [0, 0]; for (const x of [...panes.filter(h => h.wall === wall).sort((a, b) => a.across - b.across), { across: long[wall], width: 0 }]) { if (x.across - at > best[1] - best[0] + 1) best = [at, x.across]; at = x.across + x.width; } return best; };
  const paned = (wall: SaidWall) => panes.some(h => h.wall === wall), goes = (n: SaidNiche, wall: SaidWall) => { const [a, b] = free(wall); return b - a >= nicheSize(n, units, long[wall]).width + 2 * inches(BESIDE); };
  // Where nobody said the wall: the back one, or, where a window takes it, a side without the shower head.
  const side: SaidWall = p.plumbing?.wall === 'right' ? 'left' : 'right', crowded = paned('back') && p.niches.some(n => !n.wall && (!goes(n, 'back') || p.niches.length > 1)), own = crowded && !none.includes(side) ? side : 'back';
  if (own !== 'back' && p.niches.some(n => !n.wall)) out.assumed.push(`no niche in the back wall, because the window is there`);
  for (const wall of ['back', 'left', 'right'] as const) {
    const said = p.niches.filter(n => (n.wall ?? own) === wall), all = said.map((n: SaidNiche) => ({ n, ...nicheSize(p.stacked && n.height === null ? { ...n, height: size(12, units) } : n, units, long[wall]) })).filter(x => { const fits = x.width <= long[wall] - 2 * apart && x.height <= high - floor - inches(12); if (!fits) out.not.push(`a niche of ${pair(x.width, x.height, units)}, too large for the ${wall} wall (put_in_wall)`); return fits; });
    if (!all.length) continue;
    if (none.includes(wall)) { out.not.push(`a niche in the ${wall} wall, which is not tiled (put_in_wall)`); continue; }
    // Beside a window there is room for one, and beside the shower head too, next to the back corner.
    const byWindow = paned(wall), byHead = p.plumbing?.wall === wall && wall !== 'back', [from0, to0] = free(wall);
    if (byWindow && (all.length > 1 || !goes(all[0].n, wall))) { out.not.push(`${all.length > 1 ? `${all.length} niches` : 'a niche'} in the ${wall} wall, where the window leaves no room (put_in_wall)`); continue; }
    const widest = Math.max(...all.map(x => x.width)), middleOf = byWindow ? (from0 + to0) / 2 : byHead && long[wall] >= widest + inches(APART + 12) ? wall === 'left' ? long[wall] - inches(APART) - widest / 2 : inches(APART) + widest / 2 : null;
    const slot = long[wall] / (all.length + 1), beside = !(byHead && all.length > 1) && !p.stacked && all.every((x, i) => { const left = slot * (i + 1) - x.width / 2, before = i ? slot * i + all[i - 1].width / 2 : 0; return left - before >= apart && long[wall] - slot * (i + 1) - x.width / 2 >= apart; }), tall = all.reduce((sum, x) => sum + x.height, 0) + apart * 1.5 * (all.length - 1);
    const lowest = Math.max(floor + inches(6), inches(LOWEST)), top = Math.min(inches(HIGHEST), high - inches(6)), from = (h: number) => whole(Math.max(Math.min(inches(MIDDLE[spot]) - h / 2, top - h), Math.min(lowest, high - inches(4) - h)), units);
    let up = from(tall);
    if (!beside && up + tall > high - inches(4)) { out.not.push(`${all.length} niches in the ${wall} wall, which has no room for them (put_in_wall)`); continue; }
    all.forEach(({ n, width, height, depth }, i) => {
      const middle = middleOf ?? (beside ? slot * (i + 1) : long[wall] / 2), asked = (beside || !!p.exact) && n.up !== null && n.up >= floor + inches(2) && n.up + height <= high - inches(2), at = asked ? n.up! : beside ? from(height) : up; up = tidy(up + height + apart * 1.5);
      out.of.push(n); out.niches.push({ wall, across: tidy(start[wall] + whole(middle - width / 2, units)), up: at, width, height, depth });
      // Two that are alike are told of once.
      const same = beside && all.length > 1 && all.every(x => x.width === width && x.height === height && x.n.up === n.up); if (same && i) return;
      const sized = n.width !== null && n.height !== null && !n.ours, two = same ? all.length : 1, what = two > 1 ? `${two} niches ` : 'niche ', where = `the ${wall} wall`, stands = `${f(at)} over the floor`, it = two > 1 ? 'the niches' : p.niches.length > 1 ? `niche ${out.niches.length}` : 'the niche';
      if (sized) out.read.push(`${capital(what)}${pair(width, height, units, !!n.wall)}${n.wall ? ` in ${where}` : ''}${asked ? `, ${stands}` : ''}.`);
      // What was not said of it.
      if (!sized) out.assumed.push(`${what}${pair(width, height, units, true)} in ${where}, ${stands}`); else if (!n.wall || !asked) out.assumed.push(`${it}${n.wall ? '' : ` in ${where}`}${asked ? '' : `${n.wall ? '' : ','} ${stands}`}`);
    });
  }
  return out;
}

/** The shower head and the valve on the wall that was said, beside a niche if there is one. Their own fittings are chosen later (fixtures.ts), and stay on this wall. */
function setHead(p: SaidParts, surfaces: Surface[], units: Units, name: string, tub: boolean): { things: Thing[]; read: string[]; assumed: string[]; not: string[] } {
  const out = { things: [] as Thing[], read: [] as string[], assumed: [] as string[], not: [] as string[] }, at = p.plumbing; if (!at) return out;
  const wall = surfaces.find(s => s.type === 'wall' && s.id.endsWith(`-${at.wall}-wall`)); if (!wall) { out.not.push(at.ours ? HEAD : `${HEAD.split(' (')[0]} on the ${at.wall} wall, which is not tiled (choose_fixtures)`); return out; }
  const b = bounds([wall.outline]), job: Job = { ...startedJob('new', name, units), surfaces }, gaps = [...wall.openings.map(o => bounds([o.outline])).sort((x, y) => x.x0 - y.x0), { x0: b.x1, x1: b.x1 }]; let from = b.x0, best = [b.x0, b.x0];
  for (const g of gaps) { if (g.x0 - from > best[1] - best[0]) best = [from, g.x0]; from = Math.max(from, g.x1); }
  if (best[1] - best[0] < inches(11)) { out.not.push(`${HEAD.split(' (')[0]} on the ${at.wall} wall, which has no room left (choose_fixtures)`); return out; }
  const by = (best[0] + best[1]) / 2 - (b.x0 + b.x1) / 2, turn = wall.place.turnDeg * Math.PI / 180;
  for (const preset of ['shower-head', 'shower-valve', ...tub ? ['tub-spout'] : []] as Preset[]) { const thing = newThing(job, preset, wall); job.things = [...job.things, { ...thing, at: { ...thing.at, x: tidy(thing.at.x + Math.cos(turn) * by), y: tidy(thing.at.y + Math.sin(turn) * by), z: tub && preset === 'shower-valve' ? tidy(thing.at.z - inches(12)) : thing.at.z } }]; }
  out.things = job.things; if (at.ours) out.assumed.push(`the shower head on the ${at.wall} wall`); else out.read.push(`Shower head on the ${at.wall} wall.`);
  return out;
}

type Kitchen = { holes: Hole[]; of: SaidWindow[]; range: Backsplash['range']; things: Thing[]; read: string[]; assumed: string[]; not: string[] };
/** The cabinets, counter, range and hood of a kitchen along a backsplash that starts at its left end. */
export function setKitchen(p: SaidParts, s: Backsplash, units: Units, round: 'left' | 'right' | null = null, only = false): Kitchen {
  const k = p.kitchen!, out: Kitchen = { holes: [], of: [], range: null, things: [], read: [], assumed: [], not: [] }, f = (n: number) => formatLength(n, units), W = s.width, ceiling = inches(96), over = inches(30), thick = inches(PRESETS.counter.size[2]);
  // Tile to the ceiling behind the range leaves no hood that nobody spoke of.
  const high = ceiling - s.counter, tall = p.toCeiling === 'range' && k.range !== null; if (tall && k.hood === null) k.hood = false;
  const add = (preset: Preset, x: number, up: number, [w, d, h]: [number, number, number], c: SaidColor | boolean | null | undefined, metal?: SaidColor | null, y = 0) => { const { words, kind, color, finish } = PRESETS[preset], chosen = c && c !== true ? c : null; out.things.push({ id: preset, name: chosen ? `${capital(chosen.words)} ${words.toLowerCase()}` : words, kind, at: { x: tidy(x), y: tidy(-y), z: tidy(up) }, size: [tidy(w), tidy(d), tidy(h)], turnDeg: 0, color: chosen?.color ?? color, finish, ...metal ? { metal: metal.color } : {} }); };
  let from = W, to = W;
  if (k.range || k.hood) {
    const wide = k.range?.width ?? size(30, units), at = k.range?.at ?? (p.sink?.at === 'middle' ? 'left' : 'middle'), side = Math.min(size(24, units), (W - wide) / 2);
    if (only) { // the part behind the range alone: as wide as it, up to the hood
      const hood = k.hood !== false; add('range', 0, 0, [W, inches(26), s.counter], null); if (hood) add('hood', 0, s.counter + s.height, [W, inches(20), Math.max(ceiling - s.counter - s.height, inches(12))], k.hood); out.read.push(`Only the part behind the range${hood ? ', up to the hood' : ''}.`); if (!k.range?.width) out.assumed.push(`the range as wide as the tile, ${f(W)}`); return out;
    }
    if (wide > W - inches(6)) out.not.push(`a range of ${f(wide)}, too wide for this counter`);
    else {
      from = whole(at === 'middle' ? (W - wide) / 2 : at === 'left' ? Math.max(side, W / 4 - wide / 2) : W - wide - Math.max(side, W / 4 - wide / 2), units); if (round === 'left') from = Math.max(from, Math.min(inches(27), W - wide)); if (round === 'right') from = Math.min(from, Math.max(0, W - wide - inches(27))); to = from + wide;
      add('range', from, 0, [wide, inches(26), s.counter], null); const hood = k.hood !== false, top = Math.min(over, ceiling - s.counter);
      if (hood) add('hood', from, s.counter + Math.max(top, 0), [wide, inches(20), ceiling - s.counter - top], k.hood);
      // The tile goes on up behind the range, to the hood.
      if (tall) { out.range = { across: from, width: wide, top: high, below: 0 }; out.read.push('Tile behind the range up to the ceiling.'); out.assumed.push(`the ceiling ${f(ceiling)} over the floor${hood ? '' : ', and no hood'}`); }
      else if (top > s.height + 1) { out.range = { across: from, width: wide, top, below: 0 }; out.assumed.push(`tile behind the range up to ${hood ? 'the hood' : f(top)}${hood ? `, ${f(top)} over the counter` : ' over the counter'}`); }
      const place = round && Math.abs(from - (W - wide) / 2) > inches(2) ? `clear of the corner, ${f(from)} from the left end` : at === 'middle' ? 'in the middle' : `towards the ${at}`; (k.range?.width && k.range.at ? out.read : out.assumed).push(k.range?.width && k.range.at ? `Range ${f(wide)} wide ${place}.` : `the range ${f(wide)} wide ${place}`); if (!k.hood && hood) out.assumed.push('a hood over it');
    }
  }
  const parts = [[0, from], [to, W]].filter(([a, b]) => b - a > inches(3)), uppers = k.uppers !== false && s.height <= inches(24);
  // The sink, in the middle of the counter or of the longer stretch beside the range, and a window over it.
  const ranged = from < W, place = (want: SaidWindow['at'], wide: number): number | null => { const long = !ranged ? [0, W] : [...parts].sort((a, b) => b[1] - b[0] - a[1] + a[0])[0] ?? [0, 0], mid = want === 'left' ? W / 4 : want === 'right' ? W * 3 / 4 : want === 'middle' ? W / 2 : (long[0] + long[1]) / 2, home = parts.find(([a, b]) => mid > a && mid < b); return home && home[1] - home[0] >= wide + inches(3) ? Math.min(Math.max(mid, home[0] + wide / 2 + inches(1.5)), home[1] - wide / 2 - inches(1.5)) : null; };
  const where = (x: number) => Math.abs(x - W / 2) < inches(3) ? 'in the middle' : `${f(whole(x, units))} from the left end`; let mid: number | null = null;
  if (p.sink) {
    const wide = inches(PRESETS.sink.size[0]); mid = place(p.sink.at ?? (p.sink.window ? p.windows[0]?.at : null) ?? null, wide); const asked = mid !== null && p.sink.at !== null; mid ??= place(null, wide);
    if (mid === null) out.not.push('a kitchen sink, which does not fit beside the range (choose_fixtures)');
    else { add('sink', mid - wide / 2, s.counter + inches(PRESETS.sink.on), [wide, inches(18), inches(9)], null, null, inches(4)); add('faucet', mid - inches(2), s.counter, [inches(4), inches(8), inches(12)], null, null, inches(1)); (asked ? out.read : out.assumed).push(asked ? `Sink ${where(mid)}.` : `the sink ${where(mid)}`); }
  }
  p.windows.forEach((w, i) => {
    const wide = w.width ?? size(36, units), high = w.height ?? size(36, units), up = w.up ?? size(SILL, units), x = i ? null : p.sink?.window && mid !== null ? mid : place(w.at, wide) ?? place(null, wide);
    if (x === null || x - wide / 2 < 0 || x + wide / 2 > W || up >= s.height - 1) { out.not.push(`a window of ${pair(wide, high, units)}, ${up >= s.height - 1 ? 'above the tile' : 'for which there is no room beside the rest'} (put_in_wall)`); return; }
    out.of.push(w); out.holes.push({ type: 'window', wall: 'back', across: tidy(x - wide / 2), up, width: wide, height: high, depth: 0 });
    // What is over the tile is no opening in it, so it is drawn as a pane with its frame: without it the window looks like a slit.
    const more = up + high - s.height, foot = s.counter + s.height, frame = inches(2.5); if (more > inches(3)) for (const [n, x0, z, wide1, deep, tall, color] of [['Window over the tile', x - wide / 2, foot, wide, 0.25, more, '#fafcfc'], ['Window frame, left', x - wide / 2 - frame, foot, frame, 1, more, '#f4f2ec'], ['Window frame, right', x + wide / 2, foot, frame, 1, more, '#f4f2ec'], ['Window frame, top', x - wide / 2 - frame, foot + more, wide + 2 * frame, 1, frame, '#f4f2ec']] as const) out.things.push({ id: 'window', name: n, kind: 'box', at: { x: tidy(x0), y: 0, z: tidy(z) }, size: [tidy(wide1), inches(deep), tidy(tall)], turnDeg: 0, color, finish: n === 'Window over the tile' ? 'gloss' : 'satin' });
    const sized = w.width !== null && w.height !== null, over = p.sink?.window && mid !== null ? 'over the sink' : where(x);
    if (sized) out.read.push(`Window ${pair(wide, high, units)} ${over}.`); if (!sized || w.up === null) out.assumed.push(`${sized ? 'the window with' : `a window ${pair(wide, high, units)} ${over},`} its sill ${f(up)} over the counter`);
  });
  const lit = out.holes.map(h => [h.across - inches(3), h.across + h.width + inches(3)]), hung = (a: number, b: number) => lit.reduce((all, [x, y]) => all.flatMap(([p, q]) => [[p, Math.min(q, x)], [Math.max(p, y), q]]), [[a, b]]).filter(([p, q]) => q - p >= inches(9));
  for (const [a, b] of parts) {
    add('base-cabinets', a, 0, [b - a, inches(24), s.counter - thick], k.cabinets, k.metal); add('counter', a, s.counter - thick, [b - a, inches(25.5), thick], k.counter);
    if (uppers) for (const [p, q] of hung(a, b)) add('wall-cabinets', p, s.counter + s.height, [q - p, inches(13), Math.min(over, ceiling - s.counter - s.height)], k.uppers || k.cabinets, k.metal);
  }
  const color = [k.cabinets && k.cabinets !== true ? `${k.cabinets.words} cabinets` : '', k.uppers && k.uppers !== true ? `${k.uppers.words} wall cabinets` : '', k.counter ? `${k.counter.words} counter` : '', k.hood && k.hood !== true ? `${k.hood.words} hood` : ''].filter(Boolean); if (color.length) out.read.push(`Drawn round it: ${color.join(', ')}.`);
  const plain = [!k.cabinets || k.cabinets === true ? 'white cabinets' : '', k.counter ? '' : 'a gray counter', uppers && k.uppers === null ? 'wall cabinets over the tile' : ''].filter(Boolean); if (plain.length) out.assumed.push(plain.join(', '));
  return out;
}

/** What was said of each part, after somebody put it right. */
function nowSaid(spot: Spot, p: SaidParts, m: SaidMore, given: Given): Given {
  const has = <T extends object>(x: T) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null && v !== undefined)) as { [K in keyof T]?: NonNullable<T[K]> }, bath = spot === 'shower' || spot === 'tub', { width, depth, height, count, curb, drain, uppers, hood } = given;
  return { ...has({ width, depth, height, count, curb, drain, uppers, hood }),
    ...bath ? { niches: p.niches.map(n => has({ wall: n.wall, width: n.width, height: n.height, depth: n.depth, up: n.up })), ceiling: m.ceiling, ...p.plumbing && !p.plumbing.ours ? { wet_wall: p.plumbing.wall } : {} } : {},
    ...bath || spot === 'backsplash' ? { windows: p.windows.map(w => has({ wall: w.wall, at: w.at, width: w.width, height: w.height, up: w.up })) } : {},
    ...spot === 'shower' ? { bench: p.seat?.kind === 'bench' && has({ along: p.second || m.benches ? 'both' as const : p.seat.at, depth: p.seat.depth, up: p.seat.height }), corner_seat: p.seat?.kind === 'corner' && has({ corner: p.seat.at === 'back' ? null : p.seat.at, side: p.seat.depth, up: p.seat.height }), half_wall: !!m.half && has({ side: m.half.ours ? null : m.half.side, height: m.half.height, glass: m.half.glass || null }), ...p.glass || m.corner && !m.corner.ours ? { glass_side: p.glass ?? m.corner!.open } : {} } : {},
    ...spot === 'backsplash' ? { range: !!p.kitchen?.range && has(p.kitchen.range), sink: !!p.sink && has({ at: p.sink.at, under_window: p.sink.window || null }) } : {} };
}

/** Parts that are drawn by saidMore.ts and need no word that they are left out. */
function drawnBy(m: SaidMore, corner: SaidCorner | null, x: string): boolean {
  return !!m.corner && /^(?:a neo-angle|the sides with glass)/.test(x) || !!m.shelf && /^a shelf/.test(x) || m.foot && /^a foot rest/.test(x) || !!m.half && /^a half wall/.test(x) || m.ceiling && /^(?:a steam shower|tile on the ceiling)/.test(x) || !!corner && /^the other run/.test(x);
}

/** The space, from what was said. Throws in words when it cannot be built. A part that does not fit is left out and named; the space is drawn all the same. */
export function drawnSpace(spot: Spot, said: string, words: string, asked: Units | undefined, fall: number, understood: AsGiven = {}): DrawnSpace {
  const units = asked ?? (metricIn(understood) ? 'mm' : undefined);
  const turned = spot === 'backsplash' ? { said: readCorner(digits(said)), words: readCorner(digits(words)) } : null, round = turned?.said ?? turned?.words ?? null, own0 = withoutElse(spot, turned?.said?.rest ?? digits(said)), talk = withoutElse(spot, turned?.words && !turned.said ? turned.words.rest : digits(words)), plain = own0.text, metric = units ?? readSizes(spot, plain, undefined, talk.text).units, parts = readParts(spot, plain, talk.text, metric), given = givenOf(spot, understood, metric), found = readSizes(spot, parts.rest, metric, parts.restWords, given), sizes: SaidSizes = { ...found, unused: [...new Set([...own0.named, ...talk.named, ...found.unused])] }, u = sizes.units, all = `${said}. ${words}`;
  const { kind: _, curb, ...measured } = sizes.space as Record<string, unknown>, own = Object.fromEntries(Object.entries(measured).map(([k, v]) => [k, typeof v === 'string' ? parseFloat(v) : v])), f = (n: number) => formatLength(n, u), name = SPOTS[spot];
  const more = readMore(spot, `${digits(said)} ; ${digits(words)}`, u, parts.plumbing?.ours === false ? parts.plumbing.wall : null); if (more.fold || more.floating) parts.open = parts.open.filter(x => x !== 'seat');
  putRight(given, parts, more); sizes.unused = sizes.unused.filter(x => !settledBy(given, x));
  const now: SpaceNow = { said: nowSaid(spot, parts, more, given), drawn: { ...Object.fromEntries(Object.entries(own).filter(([k]) => k === 'width' || k === 'depth' || k === 'height' || k === 'count')), ...spot === 'shower' ? { curb: curb !== null } : {}, niches: [], windows: [] } }, box4 = <T extends { across: number; width: number; height: number; up: number; wall?: string }>(all: T[]) => all.map(x => ({ wall: x.wall as SaidWall, width: x.width, height: x.height, up: x.up }));
  /** The niches and windows that were drawn, in the order they were said. */
  const stand = (niches: Set | null, windows: Panes | Kitchen | null) => { const n = niches ? box4(niches.niches) : [], w = windows ? box4(windows.holes as (Hole & { wall: SaidWall })[]) : []; now.drawn.niches = parts.niches.map(x => n[niches?.of.indexOf(x) ?? -1] ?? null); now.drawn.windows = allWindows.map(x => w[windows?.of.indexOf(x) ?? -1] ?? null); }, allWindows = [...parts.windows];
  const spoken = spokenOf(spot, all.replace(/\b(?:no|not|without|never|(?:do not|don['’]t) (?:want|need|like))\s+(?:a |an |any |the )?(?:corner shower|neo[- ]?angle|steam|island|outlets?|half wall|glass (?:door|panel)|shower door|body (?:sprays?|jets?)|rain (?:head|shower)|foot ?rest)s?\b/gi, ' ')).filter(x => !drawnBy(more, round?.corner ?? null, x)).filter(x => x !== NICHE && x !== SEAT && x !== RANGE && x !== WINDOW || x === WINDOW && !['shower', 'tub', 'backsplash'].includes(spot)).filter(x => !settledBy(given, x)); if (parts.open.includes('window')) spoken.push(WINDOW); if (parts.open.includes('sink')) spoken.push('a kitchen sink (choose_fixtures)'); if (more.floating) spoken.push(`${SEAT}, floating${more.floating.wall ? ` along the ${more.floating.wall} wall` : ''}: the app draws benches that stand, or a corner seat that hangs`); if (more.fridge) spoken.push(`the fridge${more.fridge === true ? '' : ` at the ${more.fridge} end`}: the tile is drawn along the whole wall, also behind it (resize_space)`); if (parts.open.includes('niche')) spoken.push(NICHE); if (parts.open.includes('seat')) spoken.push(SEAT);
  const done = (surfaces: Surface[], things: Thing[], notes: string[], read: string[] = [], assumed: string[] = []): DrawnSpace => ({ surfaces, things, notes, spoken, given: givenWords(given, u), now, sizes: { ...sizes, read: [...sizes.read, ...read].filter(x => !toldBy(given, x)), assumed: [...sizes.assumed, ...assumed] } });
  const sound = <T extends { problems: string[] }>(b: T): T => { if (b.problems.length) throw new Error(b.problems.join(' ')); return b; };

  /** The wall over the basin of a powder room or bath: a vanity and a mirror, and no kitchen. A height of a room is that of the wall, from the floor. */
  const washWall = (s: Backsplash): DrawnSpace => {
    const tall = s.height >= inches(60), high = tall ? s.height : s.counter + s.height; if (tall) { s.counter = 0; sizes.read = sizes.read.map(x => x.replace('height of the tile over the counter', 'height of the tile from the floor').replace('length along the counter', 'width of the wall')); }
    const built = sound(buildSpace({ name, place: PLACE, shape: s })), back = built.surfaces[0], wide = Math.min(size(30, u), s.width - inches(4)), at = (s.width - wide) / 2, things = [onWall(back, 'vanity', 'Vanity with basin and faucet', 'vanity', at, 0, [wide, inches(21), inches(34.5)], PRESETS.vanity.color)];
    if (high > inches(78)) things.push(onWall(back, 'mirror', 'Mirror', 'mirror', (s.width - inches(24)) / 2, inches(42), [inches(24), inches(1), inches(32)], PRESETS.mirror.color)); return done(built.surfaces, things, built.notes, ['The wall behind the basin.'], [`a vanity ${f(wide)} wide in the middle${high > inches(78) ? ' and a mirror over it' : ''}`]);
  };
  if (spot === 'shower') {
    const s: Shower = { ...newShower(u, fall), ...own, name, place: PLACE }, read: string[] = [], assumed: string[] = []; s.curb = curb === null ? null : curbTurned(startedJob('new', name, u), null, s);
    // Two walls that meet in a corner of the room, and the entrance slanted across the corner of the floor.
    const angled = given.glass_side === undefined && /\bneo[- ]?angle\b/i.test(all); if (angled) { spoken.splice(0, spoken.length, ...spoken.filter(x => !/^a neo-angle/.test(x))); s.walls = { back: true, left: true, right: false }; s.angled = { side: angledStart(s.depth, u), front: angledStart(s.width, u) }; assumed.push('its two walls meet in the left corner, seen from the room; the slanted entrance as in usual pans'); }
    else if (more.one) { s.walls = { back: true, left: false, right: false }; if (s.curb) s.curb = { ...s.curb, round: { left: true, right: true } }; read.push('One tiled wall.'); }
    else if (more.corner && !parts.glass) { const { open, ours } = more.corner, shut = open === 'left' ? 'right' : 'left'; parts.glass = open; s.walls = { ...s.walls, [open]: false }; if (s.curb) s.curb = { ...s.curb, round: { [open]: true } }; read.push(`Corner shower: tile on the back wall and the ${shut} wall, the front and the ${open} side open for glass.`); if (ours) assumed.push(`that it stands in the ${shut} corner, seen from the room`); }
    else if (parts.glass) { s.walls = { ...s.walls, [parts.glass]: false }; if (s.curb) s.curb = { ...s.curb, round: { [parts.glass]: true } }; read.push(`No tile on the ${parts.glass} side, which has glass or is open.`); }
    if (more.half && parts.seat && !parts.seat.at && !given.bench && !given.corner_seat && /\bbench (?:is |sits |goes )?(?:against|along|on|by|behind) (?:it|the (?:half|pony|knee)[- ]?wall)\b/.test(digits(all))) parts.seat.at = more.half.side;
    const seat = parts.seat; let corner: 'left' | 'right' | null = null;
    if (seat) {
      const depth = seat.depth ?? size(BENCH.depth, u), height = seat.height ?? size(BENCH.height, u), room = (at: SaidWall) => (at === 'back' ? s.depth : s.width) - depth >= inches(STANDING), at = seat.at ?? (room('left') ? 'left' : room('back') ? 'back' : 'left');
      if (seat.kind === 'bench' && !angled && room(at)) { s.bench = { along: at, depth, height }; (seat.at ? read : assumed).push(seat.at ? `Bench along the ${at} wall${seat.depth ? `, ${f(seat.depth)} deep` : ''}.` : `bench along the ${at} wall`); if (!seat.depth || !seat.height) assumed.push(`the bench ${[seat.depth ? '' : `${f(depth)} deep`, seat.height ? '' : `${f(height)} high`].filter(Boolean).join(' and ')}`); }
      else { corner = !angled && (seat.at === 'right' || parts.glass === 'left') ? 'right' : 'left'; if (seat.kind === 'bench') read.push(angled ? 'A neo-angle shower has no room for a bench, so a corner seat is drawn.' : `A bench along the ${at} wall would leave less than ${f(size(STANDING, u))} of floor, so a corner seat is drawn.`); }
    }
    if (more.half && !angled && !more.one) { if (!s.walls[more.half.side]) { spoken.push('a half wall (add_space, “block”)'); more.half = null; } } else more.half = null;
    if (more.ceiling) { s.ceiling = more.steam ? { towards: 'back', perFoot: CEILING_FALL } : { towards: null, perFoot: 0 }; read.push(more.steam ? 'Steam shower with a tiled ceiling.' : 'Tile on the ceiling too.'); if (more.steam) assumed.push(`the ceiling falls to the back wall by ${CEILING_FALL} in per foot, and the height said is that of its low side`); }
    const pan = s.width - (s.bench && s.bench.along !== 'back' ? s.bench.depth : 0); s.drain = { ...s.drain, length: pan } as Shower['drain'];
    if (given.drain ? given.drain === 'middle' : /\bdrain (?:is )?(?:in|at) the (?:middle|cent(?:er|re))\b|\b(?:cent(?:er|re)(?:ed)?|round|square|point) drain\b/i.test(all)) {
      const b = s.bench; s.drain = { type: 'point', fromLeft: tidy(b?.along === 'left' ? b.depth + (s.width - b.depth) / 2 : b?.along === 'right' ? (s.width - b.depth) / 2 : s.width / 2), fromBack: tidy(b?.along === 'back' ? b.depth + (s.depth - b.depth) / 2 : s.depth / 2), size: u === 'in' ? inches(4.25) : 110 };
      read.push('Drain in the middle of the floor.'); sizes.assumed = sizes.assumed.map(x => x.replace(', a linear drain at the back', ''));
    }
    const beside = given.drain ? given.drain === 'left' || given.drain === 'right' ? given.drain : undefined : /\bdrain (?:is )?(?:(?:on|at|along) the )?(left|right)\b/i.exec(all)?.[1].toLowerCase() as 'left' | 'right' | undefined;
    if (given.drain && beside && (s.bench || angled || !s.walls[beside])) spoken.push(`a drain along the ${beside} wall${s.bench ? ', which does not go with this bench' : ', which is not there'} (edit_job)`);
    if (beside && !s.bench && !angled && s.walls[beside] && s.drain.type === 'linear') { s.drain = { ...s.drain, along: beside, length: s.depth }; read.push(`Linear drain along the ${beside} wall.`); sizes.assumed = sizes.assumed.map(x => x.replace(', a linear drain at the back', '')); }
    const out = s.curb?.width ?? 0, long = { back: s.width, left: s.depth, right: s.depth }, none = (['left', 'right'] as const).filter(w => !s.walls[w]), panes = setWindows(parts.windows.filter(w => !w.wall || s.walls[w.wall]), long, s.height, s.bench ? s.bench.height : 0, u, 'back'), set = setNiches(parts, 'shower', long, { back: 0, left: out, right: 0 }, s.height, 0, u, panes.holes, none); s.niches = set.niches; s.windows = panes.holes.map(h => ({ ...h, across: tidy(h.across + (h.wall === 'left' ? out : 0)) }));
    if (parts.windows.some(w => w.wall && !s.walls[w.wall])) spoken.push(WINDOW);
    let built = buildShower(s); if (built.problems.length && s.ceiling) { const flat = buildShower({ ...s, ceiling: null }); if (!flat.problems.length) { s.ceiling = null; built = flat; spoken.push('tile on the ceiling (add_space)'); } }
    if (built.problems.length && (s.niches.length || s.bench || s.windows.length)) { const bare = buildShower({ ...s, niches: [], windows: [], bench: null, drain: s.drain.type === 'point' ? { ...s.drain, fromLeft: s.width / 2, fromBack: s.depth / 2 } : { ...s.drain, along: 'back', length: s.width } }); if (!bare.problems.length) { if (s.niches.length) spoken.push(NICHE); if (s.bench) spoken.push(SEAT); if (panes.holes.length) spoken.push(WINDOW); panes.read = []; panes.assumed = []; panes.of = []; set.of = []; s.bench = null; built = bare; read.length = assumed.length = 0; set.read = []; set.assumed = []; } }
    sound(built); spoken.push(...set.not, ...panes.not); let { surfaces } = built;
    stand(set, panes); Object.assign(now.drawn, { bench: s.bench ? { along: s.bench.along, depth: s.bench.depth, up: s.bench.height } : false, corner_seat: corner ? { corner } : false, glass_side: none[0] ?? false, drain: s.drain.type === 'point' ? 'middle' : s.drain.along, ceiling: !!s.ceiling, half_wall: more.half ? { side: more.half.side, height: more.half.height ?? size(42, u), glass: more.half.glass } : false });
    if (corner) {
      const leg = parts.seat!.depth ?? size(CORNER.leg, u), up = parts.seat!.height ?? size(CORNER.up, u), job: Job = { ...startedJob('new', name, u), surfaces };
      // It hangs, so that the drain along the back wall runs on under it.
      try { const back = surfaces.find(x => x.type === 'wall' && /back/.test(x.id))!; surfaces = addSeat(job, back.id, corner, 'seat', { leg: Math.min(leg, whole(s.depth * 0.6, u)), up, thick: size(CORNER.thick, u) }).job.surfaces; assumed.push(`corner seat hung at the ${corner} end of the back wall, ${f(Math.min(leg, whole(s.depth * 0.6, u)))} along each wall and ${f(up)} high`); } catch { spoken.push(SEAT); }
    }
    if (more.benches) parts.second = true;
    if (parts.second && s.bench && s.bench.along !== 'back') {
      const far = s.bench.along === 'left' ? 'right' : 'left', wall = surfaces.find(x => x.type === 'wall' && x.id.endsWith(`-${far}-wall`));
      try { if (!wall || s.width - 2 * s.bench.depth < inches(STANDING)) throw new Error(); surfaces = addBench({ ...startedJob('new', name, u), surfaces }, wall.id, { depth: s.bench.depth, up: s.bench.height }).job.surfaces; read.push(`A second bench along the ${far} wall.`); } catch { spoken.push('a second bench (seat_or_shelf)'); }
    }
    if (more.foot) { const want = (['left', 'right'] as const).filter(w => s.walls[w] && w !== corner && s.bench?.along !== w && foldAt(more, parts.plumbing?.wall ?? null) !== w).sort((a, b) => Number(a === parts.plumbing?.wall) - Number(b === parts.plumbing?.wall)), back = surfaces.find(x => x.type === 'wall' && /-back-wall$/.test(x.id)); let made = false; for (const end of want) try { surfaces = addSeat({ ...startedJob('new', name, u), surfaces }, back!.id, end, 'footrest').job.surfaces; assumed.push(`a footrest in the ${end} back corner, ${f(size(14, u))} high`); made = true; break; } catch { /* the next corner */ } if (!made) spoken.push('a foot rest (seat_or_shelf)'); }
    const head = setHead(parts, surfaces, u, name, false), hung = hang(more, surfaces, u, size(BENCH.height, u), parts.plumbing?.wall ?? null); spoken.push(...head.not, ...hung.not);
    if (more.heads && s.walls.left && s.walls.right && !angled) { const both = (['left', 'right'] as const).filter(w => w !== parts.plumbing?.wall || !head.things.length).map(wall => setHead({ ...parts, plumbing: { wall, ours: false } }, surfaces, u, name, false)); hung.things.push(...both.flatMap(b => b.things)); if (both.every(b => b.things.length)) { read.push('A shower head at each end.'); spoken.splice(0, spoken.length, ...spoken.filter(x => !/^a second, rain/.test(x) || /\b(?:rain|hand ?(?:held|shower)|body)\b/i.test(all))); } }
    if (more.half) { const h = halved(more.half, surfaces, u, s.height); surfaces = h.surfaces; hung.things.push(...h.made.things); read.push(...h.made.read); assumed.push(...h.made.assumed); spoken.push(...h.made.not); }
    if (more.outdoors) { surfaces = surfaces.map(x => ({ ...x, outdoors: true })); read.push('Outdoors: only tile and mortar for frost and weather come into question.'); }
    if (more.steam) { surfaces = withSteam({ ...startedJob('new', name, u), surfaces }, true).surfaces; built.notes.push(STEAM_NOTE); }
    if (none.length) sizes.assumed = sizes.assumed.map(x => x.replace('tile on three walls', none.length > 1 ? 'tile on the back wall alone' : 'tile on two walls'));
    if (given.glass_side === undefined && !none.length && /\b2 (?:tiled )?walls\b/.test(`${plain} ${talk.text}`)) sizes.ask = [...sizes.ask, 'which side of the shower has no tiled wall'];
    now.drawn.wet_wall = head.things.length ? parts.plumbing!.wall : false; if (given.drain) sizes.assumed = sizes.assumed.map(x => x.replace(/, a linear drain at the back|^a linear drain at the back, and /, ''));
    return done(surfaces, [...head.things, ...hung.things], built.notes, [...read, ...head.read, ...hung.read, ...panes.read, ...set.read], [...assumed, ...head.assumed, ...hung.assumed, ...panes.assumed, ...set.assumed]);
  }
  if (spot === 'tub') {
    // Before a tub that stands free the wall is tiled down to the floor, and only that wall.
    if (FREE_TUB.test(all) && !/\b(?:3|three|all) (?:tiled )?walls\b|\bsurround\b/i.test(all)) {
      now.free = true; delete now.drawn.depth; const built = sound(buildSpace({ name, place: PLACE, shape: { ...newShape('backsplash', u) as Backsplash, width: own.width as number, height: own.height as number, counter: 0 } })), long = Math.min(size(60, u), (own.width as number) - inches(6)), wide = size(30, u), back = built.surfaces[0]; spoken.push(...parts.niches.length ? [NICHE] : [], ...parts.windows.length ? [WINDOW] : []);
      sizes.read = sizes.read.map(x => x.replace('length of the tub', 'width of the wall').replace('top of the tile from the floor', 'height of the wall')); sizes.assumed = sizes.assumed.filter(x => !/^(?:tile on three walls|width of the tub)/.test(x)).map(x => x.replace('length of the tub', 'width of the wall').replace('top of the tile from the floor', 'height of the tile from the floor'));
      return done(built.surfaces.map(x => ({ ...x, wet: true })), [onWall(back, 'tub', 'Freestanding tub', 'tub', ((own.width as number) - long) / 2, 0, [long, wide, inches(22)], PRESETS.tub.color, { finish: 'gloss' }, inches(5))], built.notes, ['Only the wall behind the freestanding tub, down to the floor.'], [`the tub ${f(long)} long in the middle`]);
    }
    const s = { ...newShape('tub', u) as Tub, ...own, apron: more.apron, ...more.ceiling ? { ceiling: { towards: null, perFoot: 0 } } : {} }, long = { back: s.width, left: s.depth, right: s.depth }, panes = setWindows(parts.windows, long, s.height, s.rim, u, 'back'), set = setNiches(parts, 'tub', long, { back: 0, left: 0, right: 0 }, s.height, s.rim, u, panes.holes); spoken.push(...set.not, ...panes.not);
    let built = buildSpace({ name, place: PLACE, shape: { ...s, niches: set.niches, holes: panes.holes } }); if (built.problems.length && set.niches.length + panes.holes.length) { built = buildSpace({ name, place: PLACE, shape: s }); if (set.niches.length) spoken.push(NICHE); if (panes.holes.length) spoken.push(WINDOW); panes.read = []; panes.assumed = []; panes.of = []; set.of = []; set.read = []; set.assumed = []; }
    sound(built); stand(set, panes); const head = setHead(parts, built.surfaces, u, name, true), hung = hang(more, built.surfaces, u, 0, parts.plumbing?.wall ?? null), extra = [...more.apron ? ['Tiled apron in front of the tub.'] : [], ...more.ceiling ? ['Tile on the ceiling too.'] : []]; spoken.push(...head.not, ...hung.not); Object.assign(now.drawn, { wet_wall: head.things.length ? parts.plumbing!.wall : false, ceiling: more.ceiling }); return done(built.surfaces, [...built.things ?? [], ...head.things, ...hung.things], built.notes, [...extra, ...head.read, ...panes.read, ...set.read], [...head.assumed, ...hung.assumed, ...panes.assumed, ...set.assumed]);
  }
  if (spot === 'backsplash') {
    const s = { ...newShape('backsplash', u) as Backsplash, ...own }, full = parts.toCeiling === 'all' && s.height < inches(30); if (full) { s.height = inches(96) - s.counter; sizes.read = [...sizes.read, 'Tile up to the ceiling.']; sizes.assumed = [...sizes.assumed.filter(x => !/^height of/.test(x)), `the ceiling ${f(inches(96))} over the floor, so the tile is ${f(s.height)} high`]; } else if (parts.toCeiling === 'range' && !parts.kitchen?.range) spoken.push(RANGE);
    if (more.basin) return washWall(s);
    const c = round?.corner; if (c && given.sink === false) c.sink = false; const away = c?.sink ? { window: parts.sink?.window ? parts.windows[0] ?? null : null } : null; if (away) { parts.sink = null; if (away.window) parts.windows = parts.windows.slice(1); }
    if (c?.range && given.range !== false) (parts.kitchen ??= { range: null, hood: null, cabinets: null, uppers: null, counter: null, metal: null }).range ??= { at: null, width: null };
    if (c) { s[c.side] = lengthOf(c.other, u); parts.away = false; sizes.read = [...sizes.read, `Round the corner: the other run ${f(s[c.side])} long, on the ${c.side}.`]; if (c.ours) sizes.assumed = [...sizes.assumed, `the other run on the ${c.side}`]; }
    if (parts.away) spoken.push('the sink in the other counter (add_space)');
    const k = parts.kitchen && setKitchen(parts, s, u, c?.side ?? null, more.only); if (k) spoken.push(...k.not);
    stand(null, k); const part = (id: string) => k?.things.find(t => t.id === id), at = (t: Thing | undefined): { at: At; width: number } | false => !!t && { at: ((x: number): At => x < s.width * 0.4 ? 'left' : x > s.width * 0.6 ? 'right' : 'middle')(t.at.x + t.size[0] / 2), width: t.size[0] };
    Object.assign(now.drawn, { range: at(part('range')), hood: !!part('hood'), sink: c?.sink ? {} : at(part('sink')), uppers: !!part('wall-cabinets') });
    const shape = { ...s, range: k?.range ?? null, holes: k?.holes ?? [] }; let built = sound(buildSpace({ name, place: PLACE, shape })); const things = [...k?.things ?? []], read = [...k?.read ?? []], assumed = [...k?.assumed ?? []];
    if (c) {
      const wall = built.surfaces.find(x => x.id.endsWith(`-${c.side}-wall`))!, w = away?.window, pane = w ? { width: w.width ?? size(36, u), height: w.height ?? size(36, u), up: w.up ?? size(SILL, u) } : null, run = otherRun(wall, c.side, s.counter, s.height, c.sink, pane, things.find(t => t.kind === 'base-cabinets')?.color ?? PRESETS['base-cabinets'].color, things.find(t => t.id === 'counter')?.color ?? PRESETS.counter.color);
      if (run.hole) { const with1 = buildSpace({ name, place: PLACE, shape: { ...shape, holes: [...shape.holes, { ...run.hole, type: 'window', wall: c.side, depth: 0 }] } }); if (with1.problems.length) spoken.push('the window on the other run (put_in_wall)'); else { built = with1; assumed.push(`a window ${pair(run.hole.width, run.hole.height, u)} over the sink, its sill ${f(run.hole.up)} over the counter`); now.drawn.windows[0] = { width: run.hole.width, height: run.hole.height, up: run.hole.up }; const more1 = run.hole.up + run.hole.height - s.height; if (more1 > inches(3)) things.push(onWall(wall, 'window', 'Window over the tile', 'box', run.hole.across, s.counter + s.height, [run.hole.width, inches(0.25), more1], '#fafcfc', { finish: 'gloss' })); } }
      things.push(...run.things); assumed.push(...run.assumed); spoken.push(...run.not);
    }
    if (more.shelf && !more.only) { const wide = whole(s.width * 0.75, u), back = built.surfaces[0], many = more.shelf.many; if (parts.kitchen?.hood || parts.kitchen?.range) spoken.push(`${many > 1 ? 'open shelves' : 'a floating shelf'} beside the range (add_thing)`); else { for (let i = 0; i < many; i++) things.push(onWall(back, 'floating-shelf', `${more.shelf.glass ? 'Glass' : 'Floating'} shelf`, 'box', (s.width - wide) / 2, s.counter + s.height + inches(2 + i * 12), [wide, inches(9), inches(more.shelf.glass ? 0.5 : 1.75)], more.shelf.glass ? PRESETS.glass.color : '#b98f60')); assumed.push(`${many > 1 ? `${many} floating shelves` : 'the floating shelf'} ${f(wide)} long, just over the tile`); } }
    return done(built.surfaces, things, built.notes, read, assumed);
  }
  const shape = { ...newShape((_ as Shape['kind']), u), ...own } as Shape;
  if (shape.kind === 'steps') { const t = `${digits(said)} ; ${digits(words)}`, L = String.raw`(\d*\.?\d+)\s*("|in(?:ch(?:es)?)?\b|cm\b|mm\b)?\s*`, mmx = (m: RegExpExecArray) => tidy(Number(m[1]) * (m[2] ? /^c/.test(m[2]) ? 10 : /^m/.test(m[2]) ? 1 : 25.4 : u === 'in' ? 25.4 : 10)), up = new RegExp(`${L}(?:high|tall|rise)\\b`).exec(t) ?? new RegExp(`\\brise(?:r|rs)?\\s*(?:of |is |are |: ?)?${L}`).exec(t), on = new RegExp(`${L}(?:deep|treads?|run)\\b`).exec(t) ?? new RegExp(`\\btreads?\\s*(?:of |is |are |: ?)?${L}`).exec(t);
    for (const [key, m, least, most, word] of [['rise', up, 75, 260, 'rise'], ['tread', on, 200, 1200, 'tread']] as const) if (m && mmx(m) >= least && mmx(m) <= most) { shape[key] = mmx(m); sizes.read = [...sizes.read, `Each ${word} ${f(shape[key])}.`]; sizes.unused = sizes.unused.filter(x => !(key === 'rise' ? /\b(?:high|tall|height|rise)$/ : /\b(?:deep|depth|tread|run)$/).test(x) && !x.endsWith(`(${key})`)); sizes.assumed = sizes.assumed.map(x => x.replace(/rise and tread of usual steps/, key === 'rise' ? 'tread of usual steps' : 'rise of usual steps').replace(key === 'rise' ? /^rise of usual steps, / : /^tread of usual steps, /, '')); }
    if (typeof own.count === 'number') sizes.read = [...sizes.read, `${own.count} steps.`]; }
  const box: string[] = [], mm = new RegExp(String.raw`\b(?:firebox|opening|insert)\b[^.;,\d]{0,20}([\d.]+)\s*("|in\w*|cm|mm)?\s*(?:wide )?(?:x|by)\s*([\d.]+)\s*("|in\w*|cm|mm)?`).exec(`${digits(said)} ; ${digits(words)}`), at = (v: string, unit?: string) => tidy(Number(v) * (unit ? /^c/.test(unit) ? 10 : /^m/.test(unit) ? 1 : 25.4 : u === 'in' ? 25.4 : 10));
  if (shape.kind === 'fireplace') { if (mm) { const width = at(mm[1], mm[2] ?? mm[4]), height = at(mm[3], mm[4] ?? mm[2]); if (width >= 300 && height >= 300 && width < shape.width && height < shape.height) { shape.opening = { ...shape.opening, width, height }; box.push(`Firebox ${pair(width, height, u)}.`); sizes.unused = sizes.unused.filter(x => !/^(?:firebox|(?:fire ?place )?opening|insert)\b/.test(x)); } } const o = (shape as Fireplace).opening; shape.opening = { ...o, across: tidy((shape.width - o.width) / 2) }; }
  if (shape.kind === 'fireplace' && shape.hearth) { const m = /\bhearth\b[^.;,\d]{0,24}?(\d*\.?\d+)\s*("|in\w*|cm|mm)?\s*(?:deep|out)?(?!\s*(?:x|by|high|wide|tall))/.exec(`${digits(said)} ; ${digits(words)}`), deep = m && at(m[1], m[2]); if (deep && deep >= 150 && deep <= 1500) { shape.hearth = { ...shape.hearth, depth: deep }; box.push(`Hearth ${f(deep)} deep.`); sizes.unused = sizes.unused.filter(x => !/^hearth\b/.test(x)); } if (/\bno hearth\b/i.test(all)) { shape.hearth = null; box.push('Without a hearth.'); } }
  if ((spot === 'floor' || spot === 'entry') && /\bshower\b/i.test(all)) spoken.push('the shower, a space of its own (add_space, “shower”)');
  // Low tile leaves less for the firebox that nobody measured.
  const low: string[] = []; if (shape.kind === 'fireplace') { const o = shape.opening, w = Math.min(o.width, shape.width - 2 * inches(6)), h = Math.min(o.height, shape.height - inches(6)); if ((w < o.width || h < o.height) && w > inches(8) && h > inches(8)) { shape.opening = { ...o, width: tidy(w), height: tidy(h), across: tidy((shape.width - w) / 2) }; low.push(`the firebox ${pair(tidy(w), tidy(h), u)}, so that tile is left round it: measure it`); } }
  const built = sound(buildSpace({ name, place: PLACE, shape })); return done(built.surfaces, built.things ?? [], built.notes, box, low);
}
