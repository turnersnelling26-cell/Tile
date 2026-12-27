// Draws the space a customer described: its sizes (saidSizes.ts) and the niches, the seat or the kitchen they asked for (saidParts.ts). What nobody said is one of our usual choices and is named among the assumed ones.
import type { Job, Surface, Thing } from './job.ts';
import { digits, readSizes, SPOTS, spokenOf, type SaidSizes, type Spot } from './saidSizes.ts';
import { nicheSize, readParts, type SaidColor, type SaidNiche, type SaidParts, type SaidWall } from './saidParts.ts';
import { addSeat } from './seats.ts';
import { buildShower, newShower, type Niche, type Shower } from './shower.ts';
import { buildSpace, newShape, type Backsplash, type Fireplace, type Shape, type Tub } from './spaces.ts';
import { curbTurned } from './stand.ts';
import { startedJob } from './starter.ts';
import { PRESETS, type Preset } from './things.ts';
import { formatLength, inches, tidy, type Units } from './units.ts';

export type DrawnSpace = { surfaces: Surface[]; things: Thing[]; sizes: SaidSizes; /** Spoken of and not drawn, with the tool that adds it. */ spoken: string[]; notes: string[] };
const PLACE = { x: 0, y: 0, z: 0, turnDeg: 0 }, NICHE = 'a niche (put_in_wall)', SEAT = 'a bench or seat (seat_or_shelf)', RANGE = 'the part behind the range (add_space, “range”)';
/** in: ours. The middle of a niche over the floor, lower where one also sits in a tub; the least and most of its edges; between two of them and to a corner. */
const MIDDLE = { shower: 54, tub: 48 }, LOWEST = 30, HIGHEST = 76, APART = 4;
/** in: a bench that leaves less floor than this makes way for a corner seat. */
const STANDING = 30, BENCH = { depth: 15, height: 18 }, CORNER = { leg: 20, up: 18, thick: 4 };

const step = (units: Units) => units === 'in' ? inches(1) : 10, whole = (mm: number, units: Units) => tidy(Math.round(mm / step(units)) * step(units)), size = (inch: number, units: Units) => units === 'in' ? inches(inch) : Math.round(inch * 2.5) * 10;
/** `bare`: “12 x 24 in the back wall” needs no other “in”. */
const pair = (w: number, h: number, units: Units, bare = false) => { const [a, b] = [formatLength(w, units), formatLength(h, units)], unit = / ?(?:in|mm|")$/.exec(a)?.[0]; return `${unit && b.endsWith(unit) ? a.slice(0, -unit.length) : a} x ${bare && units === 'in' && unit ? b.slice(0, -unit.length) : b}`; }, capital = (s: string) => s[0].toUpperCase() + s.slice(1);

type Set = { niches: (Niche & { wall: SaidWall })[]; read: string[]; assumed: string[]; /** Why one is left out. */ not: string[] };
/** Where the niches go: in the middle of their wall, side by side, or one over the other where the wall is too narrow for that. `start`: how far the end of that wall is from the corner of the space. */
function setNiches(p: SaidParts, spot: 'shower' | 'tub', long: Record<SaidWall, number>, start: Record<SaidWall, number>, high: number, floor: number, units: Units): Set {
  const out: Set = { niches: [], read: [], assumed: [], not: [] }, f = (n: number) => formatLength(n, units), apart = inches(APART);
  for (const wall of ['back', 'left', 'right'] as const) {
    const said = p.niches.filter(n => (n.wall ?? 'back') === wall), all = said.map((n: SaidNiche) => ({ n, ...nicheSize(p.stacked && n.height === null ? { ...n, height: size(12, units) } : n, units, long[wall]) })).filter(x => { const fits = x.width <= long[wall] - 2 * apart && x.height <= high - floor - inches(12); if (!fits) out.not.push(`a niche of ${pair(x.width, x.height, units)}, too large for the ${wall} wall (put_in_wall)`); return fits; });
    if (!all.length) continue;
    const slot = long[wall] / (all.length + 1), beside = !p.stacked && all.every((x, i) => { const left = slot * (i + 1) - x.width / 2, before = i ? slot * i + all[i - 1].width / 2 : 0; return left - before >= apart && long[wall] - slot * (i + 1) - x.width / 2 >= apart; }), tall = all.reduce((sum, x) => sum + x.height, 0) + apart * 1.5 * (all.length - 1);
    const lowest = Math.max(floor + inches(6), inches(LOWEST)), top = Math.min(inches(HIGHEST), high - inches(6)), from = (h: number) => whole(Math.max(Math.min(inches(MIDDLE[spot]) - h / 2, top - h), Math.min(lowest, high - inches(4) - h)), units);
    let up = from(tall);
    if (!beside && up + tall > high - inches(4)) { out.not.push(`${all.length} niches in the ${wall} wall, which has no room for them (put_in_wall)`); continue; }
    all.forEach(({ n, width, height, depth }, i) => {
      const middle = beside ? slot * (i + 1) : long[wall] / 2, asked = beside && n.up !== null && n.up >= floor + inches(2) && n.up + height <= high - inches(2), at = asked ? n.up! : beside ? from(height) : up; up = tidy(up + height + apart * 1.5);
      out.niches.push({ wall, across: tidy(start[wall] + whole(middle - width / 2, units)), up: at, width, height, depth });
      // Two that are alike are told of once.
      const same = beside && all.length > 1 && all.every(x => x.width === width && x.height === height && x.n.up === n.up); if (same && i) return;
      const sized = n.width !== null && n.height !== null, two = same ? all.length : 1, what = two > 1 ? `${two} niches ` : 'niche ', where = `the ${wall} wall`, stands = `${f(at)} over the floor`, it = two > 1 ? 'the niches' : p.niches.length > 1 ? `niche ${out.niches.length}` : 'the niche';
      if (sized) out.read.push(`${capital(what)}${pair(width, height, units, !!n.wall)}${n.wall ? ` in ${where}` : ''}${asked ? `, ${stands}` : ''}.`);
      // What was not said of it.
      if (!sized) out.assumed.push(`${what}${pair(width, height, units, true)} in ${where}, ${stands}`); else if (!n.wall || !asked) out.assumed.push(`${it}${n.wall ? '' : ` in ${where}`}${asked ? '' : `${n.wall ? '' : ','} ${stands}`}`);
    });
  }
  return out;
}

type Kitchen = { range: Backsplash['range']; things: Thing[]; read: string[]; assumed: string[]; not: string[] };
/** The cabinets, counter, range and hood of a kitchen along a backsplash that starts at its left end. */
function setKitchen(p: SaidParts, s: Backsplash, units: Units): Kitchen {
  const k = p.kitchen!, out: Kitchen = { range: null, things: [], read: [], assumed: [], not: [] }, f = (n: number) => formatLength(n, units), W = s.width, ceiling = inches(96), over = inches(30), thick = inches(PRESETS.counter.size[2]);
  const add = (preset: Preset, x: number, up: number, [w, d, h]: [number, number, number], c: SaidColor | boolean | null | undefined, metal?: SaidColor | null) => { const { words, kind, color, finish } = PRESETS[preset], chosen = c && c !== true ? c : null; out.things.push({ id: preset, name: chosen ? `${capital(chosen.words)} ${words.toLowerCase()}` : words, kind, at: { x: tidy(x), y: 0, z: tidy(up) }, size: [tidy(w), tidy(d), tidy(h)], turnDeg: 0, color: chosen?.color ?? color, finish, ...metal ? { metal: metal.color } : {} }); };
  let from = W, to = W;
  if (k.range || k.hood) {
    const wide = k.range?.width ?? size(30, units), at = k.range?.at ?? 'middle', side = Math.min(size(24, units), (W - wide) / 2);
    if (wide > W - inches(6)) out.not.push(`a range of ${f(wide)}, too wide for this counter`);
    else {
      from = whole(at === 'middle' ? (W - wide) / 2 : at === 'left' ? Math.max(side, W / 4 - wide / 2) : W - wide - Math.max(side, W / 4 - wide / 2), units); to = from + wide;
      add('range', from, 0, [wide, inches(26), s.counter], null); const hood = k.hood !== false, top = Math.min(over, ceiling - s.counter);
      if (hood) add('hood', from, s.counter + Math.max(top, 0), [wide, inches(20), ceiling - s.counter - top], k.hood);
      // The tile goes on up behind the range, to the hood.
      if (top > s.height + 1) { out.range = { across: from, width: wide, top, below: 0 }; out.assumed.push(`tile behind the range up to ${hood ? 'the hood' : f(top)}${hood ? `, ${f(top)} over the counter` : ' over the counter'}`); }
      const place = at === 'middle' ? 'in the middle' : `towards the ${at}`; (k.range?.width && k.range.at ? out.read : out.assumed).push(k.range?.width && k.range.at ? `Range ${f(wide)} wide ${place}.` : `the range ${f(wide)} wide ${place}`); if (!k.hood && hood) out.assumed.push('a hood over it');
    }
  }
  const parts = [[0, from], [to, W]].filter(([a, b]) => b - a > inches(3)), uppers = k.uppers !== false && s.height <= inches(24);
  for (const [a, b] of parts) {
    add('base-cabinets', a, 0, [b - a, inches(24), s.counter - thick], k.cabinets, k.metal); add('counter', a, s.counter - thick, [b - a, inches(25.5), thick], k.counter);
    if (uppers) add('wall-cabinets', a, s.counter + s.height, [b - a, inches(13), Math.min(over, ceiling - s.counter - s.height)], k.uppers || k.cabinets, k.metal);
  }
  const color = [k.cabinets && k.cabinets !== true ? `${k.cabinets.words} cabinets` : '', k.uppers && k.uppers !== true ? `${k.uppers.words} wall cabinets` : '', k.counter ? `${k.counter.words} counter` : '', k.hood && k.hood !== true ? `${k.hood.words} hood` : ''].filter(Boolean); if (color.length) out.read.push(`Drawn round it: ${color.join(', ')}.`);
  const plain = [!k.cabinets || k.cabinets === true ? 'white cabinets' : '', k.counter ? '' : 'a gray counter', uppers && k.uppers === null ? 'wall cabinets over the tile' : ''].filter(Boolean); if (plain.length) out.assumed.push(plain.join(', '));
  return out;
}

/** The space, from what was said. Throws in words when it cannot be built. A part that does not fit is left out and named; the space is drawn all the same. */
export function drawnSpace(spot: Spot, said: string, words: string, units: Units | undefined, fall: number): DrawnSpace {
  const plain = digits(said), metric = units ?? readSizes(spot, plain, undefined, words).units, parts = readParts(spot, plain, digits(words), metric), sizes = readSizes(spot, parts.rest, metric, words), u = sizes.units, all = `${said}. ${words}`;
  const { kind: _, curb, ...given } = sizes.space as Record<string, unknown>, own = Object.fromEntries(Object.entries(given).map(([k, v]) => [k, typeof v === 'string' ? parseFloat(v) : v])), f = (n: number) => formatLength(n, u), name = SPOTS[spot];
  const spoken = spokenOf(spot, all).filter(x => x !== NICHE && x !== SEAT && x !== RANGE); if (parts.open.includes('niche')) spoken.push(NICHE); if (parts.open.includes('seat')) spoken.push(SEAT);
  const done = (surfaces: Surface[], things: Thing[], notes: string[], read: string[] = [], assumed: string[] = []): DrawnSpace => ({ surfaces, things, notes, spoken, sizes: { ...sizes, read: [...sizes.read, ...read], assumed: [...sizes.assumed, ...assumed] } });
  const sound = <T extends { problems: string[] }>(b: T): T => { if (b.problems.length) throw new Error(b.problems.join(' ')); return b; };

  if (spot === 'shower') {
    const s: Shower = { ...newShower(u, fall), ...own, name, place: PLACE }, read: string[] = [], assumed: string[] = []; s.curb = curb === null ? null : curbTurned(startedJob('new', name, u), null, s);
    const seat = parts.seat; let corner: 'left' | 'right' | null = null;
    if (seat) {
      const depth = seat.depth ?? size(BENCH.depth, u), height = seat.height ?? size(BENCH.height, u), room = (at: SaidWall) => (at === 'back' ? s.depth : s.width) - depth >= inches(STANDING), at = seat.at ?? (room('left') ? 'left' : room('back') ? 'back' : 'left');
      if (seat.kind === 'bench' && room(at)) { s.bench = { along: at, depth, height }; (seat.at ? read : assumed).push(seat.at ? `Bench along the ${at} wall.` : `bench along the ${at} wall`); if (!seat.depth || !seat.height) assumed.push(`the bench ${[seat.depth ? '' : `${f(depth)} deep`, seat.height ? '' : `${f(height)} high`].filter(Boolean).join(' and ')}`); }
      else { corner = seat.at === 'right' ? 'right' : 'left'; if (seat.kind === 'bench') read.push(`A bench along the ${at} wall would leave less than ${f(size(STANDING, u))} of floor, so a corner seat is drawn.`); }
    }
    const pan = s.width - (s.bench && s.bench.along !== 'back' ? s.bench.depth : 0); s.drain = { ...s.drain, length: pan } as Shower['drain'];
    const out = s.curb?.width ?? 0, set = setNiches(parts, 'shower', { back: s.width, left: s.depth, right: s.depth }, { back: 0, left: out, right: 0 }, s.height, 0, u); s.niches = set.niches;
    let built = buildShower(s); if (built.problems.length && (s.niches.length || s.bench)) { const bare = buildShower({ ...s, niches: [], bench: null, drain: { ...s.drain, length: s.width } as Shower['drain'] }); if (!bare.problems.length) { if (s.niches.length) spoken.push(NICHE); if (s.bench) spoken.push(SEAT); built = bare; read.length = assumed.length = 0; set.read = []; set.assumed = []; } }
    sound(built); spoken.push(...set.not); let { surfaces } = built;
    if (corner) {
      const leg = parts.seat!.depth ?? size(CORNER.leg, u), up = parts.seat!.height ?? size(CORNER.up, u), job: Job = { ...startedJob('new', name, u), surfaces };
      // It hangs, so that the drain along the back wall runs on under it.
      try { const back = surfaces.find(x => x.type === 'wall' && /back/.test(x.id))!; surfaces = addSeat(job, back.id, corner, 'seat', { leg: Math.min(leg, whole(s.depth * 0.6, u)), up, thick: size(CORNER.thick, u) }).job.surfaces; assumed.push(`corner seat hung at the ${corner} end of the back wall, ${f(Math.min(leg, whole(s.depth * 0.6, u)))} along each wall and ${f(up)} high`); } catch { spoken.push(SEAT); }
    }
    return done(surfaces, [], built.notes, [...read, ...set.read], [...assumed, ...set.assumed]);
  }
  if (spot === 'tub') {
    const s = { ...newShape('tub', u) as Tub, ...own }, set = setNiches(parts, 'tub', { back: s.width, left: s.depth, right: s.depth }, { back: 0, left: 0, right: 0 }, s.height, s.rim, u); spoken.push(...set.not);
    let built = buildSpace({ name, place: PLACE, shape: { ...s, niches: set.niches } }); if (built.problems.length && set.niches.length) { built = buildSpace({ name, place: PLACE, shape: s }); spoken.push(NICHE); set.read = []; set.assumed = []; }
    sound(built); return done(built.surfaces, built.things ?? [], built.notes, set.read, set.assumed);
  }
  if (spot === 'backsplash') {
    const s = { ...newShape('backsplash', u) as Backsplash, ...own }, k = parts.kitchen && setKitchen(parts, s, u); if (k) spoken.push(...k.not);
    const built = sound(buildSpace({ name, place: PLACE, shape: { ...s, range: k?.range ?? null } })); return done(built.surfaces, k?.things ?? [], built.notes, k?.read, k?.assumed);
  }
  const shape = { ...newShape((_ as Shape['kind']), u), ...own } as Shape;
  if (shape.kind === 'fireplace') { const o = (shape as Fireplace).opening; shape.opening = { ...o, across: tidy((shape.width - o.width) / 2) }; }
  const built = sound(buildSpace({ name, place: PLACE, shape })); return done(built.surfaces, built.things ?? [], built.notes);
}
