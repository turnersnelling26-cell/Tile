// The walk round a space on site: one size after the other, in the order a setter takes them, and what the tape says about the walls. Widths are taken at the bottom
// and the top and heights at both ends, so walls that lean, corners that are not square and ceilings that are not level come out of it and are drawn that way.
// The app's screen and the MCP tool `measure_space` both ask from this list, so they cannot differ.
import { rect, type Point, type Ring } from '../core/geometry.ts';
import type { Job } from '../core/job.ts';
import { angledMiddle, angledStart, buildShower, newShower, type Shower, type Wall } from '../core/shower.ts';
import { buildSpace, freePlace, newShape, type BuiltSpace, type Hole, type Room, type Tub, type WallName } from '../core/spaces.ts';
import { surfaceProblems } from '../core/surface.ts';
import { formatLength, inches, roundCut, tidy, type Units } from '../core/units.ts';
import { leanTo, swingTo, type Leaned } from './plumb.ts';

export const WALKS = [['shower', 'Shower'], ['tub', 'Tub surround'], ['backsplash', 'Backsplash'], ['room', 'Room or entryway']] as const;
export type WalkKind = typeof WALKS[number][0];
/** Lengths in mm, the name of a choice, or null for a size that was passed over. What is not in it was not asked yet. */
export type Answers = Record<string, number | string | null>;
export type Walk = { kind: WalkKind; name: string; answers: Answers };
export type Part = 'plan' | WallName | 'floor';
/** What the measure runs along on the picture: a side of the face, a diagonal, or a size of something in it. */
type Along = 'bottom' | 'top' | 'left' | 'right' | 'diagonal' | 'other diagonal' | 'across' | 'up' | 'width' | 'height' | 'depth';
export type Step = { key: string; part: Part; ask: string; how: string; /** What the button to pass it over says, null when the size is needed. */ skip: string | null;
  /** Another size this one should be close to. */ like?: { size: number; words: string }; along?: Along }
  & ({ type: 'length'; /** Taken when it is passed over, and drawn until it is known. Null when nothing can be taken. */ usual: number | null; /** Smaller than this is probably a slip. */ least: number; /** 0 is an answer. */ zero: boolean }
    | { type: 'choice'; usual: string; options: readonly (readonly [string, string])[] });

export const PARTS: Record<Part, string> = { plan: 'The space', back: 'Back wall', left: 'Left wall', right: 'Right wall', front: 'Front wall', floor: 'Floor' };
/** Two sizes closer than this are the same: 1/16 in, as fine as a tape is read on site. */
const SAME = inches(1 / 16);
/** Sizes further apart than this, where two should be close, are asked about. A choice of our own. */
const FAR = 25.4;
const KINDS = { niche: 'Niche', window: 'Window', outlet: 'Outlet', door: 'Door' } as const;
type Found = Hole['type'] | 'niche';
type Sized = { key: string; type: Found; wall: WallName; across: number; up: number; width: number; height: number; depth: number };

type Plan = { steps: Step[]; /** Sizes with what is taken where none was given yet. */ size: (key: string) => number; /** Null where it was not measured. */ got: (key: string) => number | null; pick: (key: string) => string; holes: Sized[] };

/** The list of steps as far as the answers so far decide it: a niche brings its own sizes, walls that differ bring a diagonal. */
export function planWalk({ kind, answers: a }: Walk, units: Units): Plan {
  const steps: Step[] = [], holes: Sized[] = [], n = (inch: number, mm: number) => units === 'in' ? inches(inch) : mm;
  const step = (key: string) => steps.find(s => s.key === key), got = (key: string) => step(key)?.type === 'length' && typeof a[key] === 'number' ? a[key] as number : null;
  const size = (key: string) => got(key) ?? (step(key)?.usual as number | null | undefined) ?? 0;
  const pick = (key: string) => { const s = step(key); return s?.type === 'choice' ? s.options.some(([v]) => v === a[key]) ? a[key] as string : s.usual : ''; };
  const ask = (part: Part, key: string, words: string, how: string, usual: number | null, more: { skip?: string; like?: Step['like']; along?: Along; least?: number; zero?: boolean } = {}) => {
    steps.push({ type: 'length', part, key, ask: words, how, usual, skip: more.skip ?? null, like: more.like, along: more.along, least: more.least ?? inches(6), zero: more.zero ?? false }); return size(key); };
  const choose = (part: Part, key: string, words: string, how: string, usual: string, options: readonly (readonly [string, string])[]) => { steps.push({ type: 'choice', part, key, ask: words, how, usual, options, skip: null }); return pick(key); };
  const like = (size: number | null, words: string): Step['like'] => size === null ? undefined : { size, words };

  /** Everything in one wall, one after the other, until there is nothing more. */
  const inWall = (wall: WallName, kinds: readonly Found[], from: string) => {
    for (let i = 1; i <= 12; i++) {
      const at = `${wall}.${i}`, what = choose(wall, at, i === 1 ? 'Is there anything in this wall?' : 'Anything else in this wall?', 'What the tile has to go round.', 'none', [['none', i === 1 ? 'Nothing' : 'Nothing more'], ...kinds.map(k => [k, KINDS[k]] as const)]) as Found | 'none';
      if (what === 'none') break;
      const it = what === 'outlet' ? 'the box' : `the ${what}`, start = { niche: [24, 575, 24, 600], window: [18, 450, 24, 600], outlet: [12, 300, 5, 125], door: [24, 600, 0, 0] }[what], usual = { niche: [12, 300, 12, 300], window: [24, 600, 24, 600], outlet: [2.25, 57, 3.75, 95], door: [32, 800, 80, 2000] }[what];
      holes.push({ key: at, type: what, wall, across: ask(wall, `${at}.across`, `From the left end of the wall to ${it}`, 'As you stand facing the wall.', n(start[0], start[1]), { along: 'across', least: 0, zero: true }),
        up: what === 'door' ? 0 : ask(wall, `${at}.up`, `From ${from} up to ${it}`, 'To its lower edge.', n(start[2], start[3]), { along: 'up', least: 0, zero: true }),
        width: ask(wall, `${at}.width`, `Width of ${it}`, what === 'outlet' ? 'The box itself, with the cover plate off. The plate hides the cut, so it has to be larger.' : 'The opening as it is now, before tile.', n(usual[0], usual[1]), { along: 'width', least: inches(1), ...what === 'outlet' ? { skip: 'Usual box' } : {} }),
        height: ask(wall, `${at}.height`, `Height of ${it}`, what === 'door' ? 'From the floor.' : what === 'outlet' ? 'The box itself, without the plate.' : 'At its lowest place.', n(usual[2], usual[3]), { along: 'height', least: inches(1), ...what === 'outlet' ? { skip: 'Usual box' } : {} }),
        depth: what === 'outlet' ? 0 : what === 'niche' ? ask(wall, `${at}.depth`, 'Depth of the niche', 'From the face of the board to its back.', n(3.5, 90), { along: 'depth', least: inches(1), skip: 'Usual depth' })
          : ask(wall, `${at}.depth`, `How far does tile go into the ${what}?`, '0 when it has its own trim.', 0, { along: 'depth', least: 0, zero: true, skip: 'Not at all' }) });
    }
  };

  if (kind === 'shower' || kind === 'tub') {
    const tub = kind === 'tub', from = tub ? 'the tub' : 'the floor', which = choose('plan', 'walls', 'Which walls get tile?', 'As you stand at the entrance, facing in.', 'all', [['all', 'All three'], ['left', 'Back and left'], ['right', 'Back and right']]);
    const ceiling = choose('plan', 'top', 'Where does the tile stop?', 'At the ceiling, both ends of each wall are measured, because ceilings are seldom level.', 'line', [['line', 'At a level line'], ['ceiling', 'At the ceiling']]) === 'ceiling';
    if (tub) { ask('plan', 'rim', 'Height of the tub', 'From the floor up to the rim.', n(20, 500)); ask('plan', 'tub', 'Width of the tub', 'From the back wall to the front of the tub.', n(30, 750)); }
    const W = ask('back', 'back.bottom', 'Width at the bottom', tub ? 'From wall to wall, just above the tub.' : 'From wall to wall, just above the floor.', n(60, 1500), { along: 'bottom' });
    const T = ask('back', 'back.top', 'Width at the top', which === 'all' ? 'The same wall, where the tile stops.' : 'Where the tile stops, to the same upright line at the open end.', W, { along: 'top', like: like(got('back.bottom'), 'at the bottom'), skip: 'Same as at the bottom' });
    const H = ask('back', 'back.left', ceiling ? 'Height at the left end' : 'Height of the tile', tub ? 'From the rim of the tub up to where the tile stops.' : 'From the level of the floor at the entrance up to where the tile stops.', tub ? n(64, 1600) : n(84, 2100), { along: 'left' });
    if (ceiling) ask('back', 'back.right', 'Height at the right end', 'From the same level as at the left end.', H, { along: 'right', like: like(got('back.left'), 'at the left end'), skip: 'Same as at the left' });
    if (which === 'all' && got('back.top') !== null && Math.abs(W - T) >= SAME - 1e-6) ask('back', 'back.diagonal', 'From the lower left to the upper right corner', 'The width differs, so a side wall leans. This tells which one. Passed over, half goes to each.', null, { along: 'diagonal', skip: 'Share it between both' });
    inWall('back', ['niche', 'window'], from);
    let depth = n(tub ? 30 : 36, tub ? 750 : 900);
    for (const w of ['left', 'right'] as const) {
      if (which !== 'all' && which !== w) continue;
      const second = !tub && w === 'right' && which === 'all', other = steps.some(s => s.key === 'left.bottom') ? got('left.bottom') : null;
      // The two side walls of a shower are drawn equally deep; past a tub each stops where it does.
      const d = second ? depth : ask(w, `${w}.bottom`, tub ? 'Length at the bottom' : 'Depth at the bottom', tub ? 'From the back corner to where the tile ends, just above the tub. It may go on past the tub.' : 'From the back corner to the inside of the curb, or to where the floor ends.', depth, { along: 'bottom', ...w === 'right' && tub ? { skip: 'Same as the left wall', like: like(other, 'on the left wall') } : {} });
      depth = d;
      ask(w, `${w}.top`, tub ? 'Length at the top' : 'Depth at the top', `From the back corner to the same upright line at the front.`, d, { along: 'top', like: like(got(`${w}.bottom`) ?? (second ? got('left.bottom') : null), 'at the bottom'), skip: 'Same as at the bottom' });
      const near = size(w === 'left' ? 'back.left' : 'back.right');
      if (ceiling) ask(w, `${w}.front`, 'Height at the front end', `From the same level up to where the tile stops.`, near, { along: w === 'left' ? 'left' : 'right', like: like(near, 'in the back corner'), skip: 'Same as in the corner' });
      inWall(w, ['niche', 'window'], from);
    }
    if (!tub) {
      // Only a corner with two walls can have its entrance cut off at a slant.
      const slanted = which !== 'all' && choose('floor', 'entrance', 'Is the entrance straight or slanted?', 'Slanted across the open corner makes a neo-angle shower, with five sides.', 'straight', [['straight', 'Straight'], ['slanted', 'Slanted']]) === 'slanted', wall = which === 'right' ? 'right' : 'left';
      const angled = slanted ? { side: ask('floor', 'slant.side', `Straight part at the open ${which === 'left' ? 'right' : 'left'} side`, 'Along the floor, from the back wall to where the slant begins.', angledStart(depth, units), { least: inches(4) }), front: ask('floor', 'slant.front', 'Straight part at the front', `Along the floor, from the ${wall} wall to where the slant begins.`, angledStart(W, units), { least: inches(4) }) } : null;
      const drain = choose('floor', 'drain', 'Where is the drain?', `A linear drain gives one slope. One in the middle gives ${slanted ? 'five' : 'four'}.`, slanted ? 'point' : 'back', ([['back', 'Linear, along the back'], ['front', 'Linear, at the entrance'], ['left', 'Linear, at the left'], ['right', 'Linear, at the right'], ['point', 'Square or round, on its own']] as const).filter(([at]) => !slanted || at === 'back' || at === wall || at === 'point'));
      const middle = angled && angledMiddle({ width: W, depth, angled });
      if (drain === 'point') { ask('floor', 'drain.left', which === 'right' ? 'From the open left end to the middle of the drain' : 'From the left wall to the middle of the drain', 'Along the back wall.', middle ? wall === 'left' ? middle : tidy(W - middle) : tidy(W / 2), { along: 'across', least: inches(3), skip: middle ? 'As far as from the entrance' : undefined }); ask('floor', 'drain.back', 'From the back wall to the middle of the drain', '', middle || tidy(depth / 2), { along: 'up', least: inches(3), skip: middle ? 'As far as from the entrance' : undefined }); ask('floor', 'drain.size', 'Size of the drain', 'Across the grate.', n(4, 100), { least: inches(1), skip: 'Usual size' }); }
      else ask('floor', 'drain.width', 'Width of the drain', 'It is drawn from wall to wall.', n(2.5, 65), { least: inches(0.5), skip: 'Usual width' });
      // Only a floor that falls to the back in one plane can be drawn out of square: its low edge stays level.
      if (drain === 'back' && which === 'all') {
        const F = ask('floor', 'floor.front', 'Width at the entrance', 'From wall to wall, just above the floor.', W, { along: 'bottom', like: like(got('back.bottom'), 'along the back wall'), skip: 'Same as at the back' });
        if (got('floor.front') !== null && Math.abs(W - F) >= SAME - 1e-6) ask('floor', 'floor.diagonal', 'Across the floor, from back left to front right', 'The width differs, so a side wall is not square to the back. This tells which one. Passed over, half goes to each.', null, { along: 'other diagonal', skip: 'Share it between both' });
      }
      if (choose('floor', 'curb', 'Is there a curb?', 'At the entrance.', 'yes', [['yes', 'Curb'], ['no', 'No curb']]) === 'yes') { ask('floor', 'curb.height', 'Height of the curb', 'Before tile, from the floor.', n(4, 100), { least: inches(1), skip: 'Usual height' }); ask('floor', 'curb.width', 'Thickness of the curb', 'Before tile.', n(5, 125), { least: inches(1), skip: 'Usual thickness' }); }
      if (!slanted && choose('floor', 'bench', 'Is there a bench?', 'From wall to wall.', 'none', [['none', 'No bench'], ['back', 'Along the back'], ...(['left', 'right'] as const).filter(w => which === 'all' || which === w).map(w => [w, `At the ${w}`] as const)]) !== 'none') { ask('floor', 'bench.depth', 'Depth of the bench', 'From the wall to its front.', n(15, 380), { least: inches(4) }); ask('floor', 'bench.height', 'Height of the seat', 'From the level of the floor at the entrance.', n(18, 460), { least: inches(4) }); }
    }
  } else if (kind === 'backsplash') {
    ask('back', 'back.bottom', 'Width along the counter', 'From one end of the tile to the other.', n(96, 2400), { along: 'bottom' });
    const H = ask('back', 'back.left', 'Height at the left end', 'From the counter up to the cabinets, or to where the tile stops.', n(18, 450), { along: 'left', least: inches(2) });
    ask('back', 'back.right', 'Height at the right end', 'Counters and cabinets are seldom quite level.', H, { along: 'right', least: inches(2), like: like(got('back.left'), 'at the left end'), skip: 'Same as at the left' });
    if (choose('back', 'range', 'Does the tile go higher somewhere?', 'Behind a range or a window over the sink, for example.', 'no', [['no', 'No'], ['yes', 'Yes']]) === 'yes') {
      ask('back', 'range.across', 'From the left end to the higher part', '', n(33, 825), { along: 'across', least: 0, zero: true }); ask('back', 'range.width', 'Width of the higher part', '', n(30, 760), { along: 'width' });
      ask('back', 'range.top', 'Height of the higher part', 'From the counter up to the hood, or to where the tile stops.', n(30, 750), { along: 'height' }); ask('back', 'range.below', 'How far does it go below the counter there?', 'Behind a range that stands on the floor.', 0, { least: 0, zero: true, skip: 'Not at all' });
    }
    inWall('back', ['outlet', 'window'], 'the counter');
    for (const w of ['left', 'right'] as const) if (ask(w, w, `Tile along the ${w} wall`, 'From the back corner to where it ends. 0 when there is none.', 0, { along: 'bottom', least: 0, zero: true, skip: 'None there' }) > 0) inWall(w, ['outlet', 'window'], 'the counter');
    ask('plan', 'counter', 'Height of the counter', 'From the floor.', n(36, 900), { skip: 'Usual height' });
  } else {
    const where = choose('plan', 'walls', 'Is tile going on the walls too?', 'As you stand at the entrance, facing in.', 'none', [['none', 'Only the floor'], ['all', 'All four walls']]);
    const F = ask('floor', 'front', 'Along the front wall', 'From corner to corner, on the side you came in.', n(120, 3000), { along: 'bottom' }), L = ask('floor', 'left', 'Along the left wall', 'From the front corner to the back one.', n(96, 2400), { along: 'left' });
    ask('floor', 'back', 'Along the back wall', '', F, { along: 'top', like: like(got('front'), 'along the front wall'), skip: 'Same as the front' });
    ask('floor', 'right', 'Along the right wall', '', L, { along: 'right', like: like(got('left'), 'along the left wall'), skip: 'Same as the left' });
    ask('floor', 'diagonal', 'From the front left to the back right corner', 'This one tells whether the room is square. Passed over, the front left corner is taken as square.', null, { along: 'diagonal', skip: 'I cannot reach it' });
    if (where === 'all') { ask('plan', 'height', 'Height of the wall tile', 'From the floor.', n(48, 1200)); for (const w of ['front', 'left', 'back', 'right'] as const) inWall(w, ['door', 'window', 'outlet'], 'the floor'); }
  }
  return { steps, size, got, pick, holes };
}
export const stepsOf = (w: Walk, units: Units) => planWalk(w, units).steps;
/** The next step without an answer. */
export const nextOf = (w: Walk, units: Units): Step | null => stepsOf(w, units).find(s => w.answers[s.key] === undefined) ?? null;
/** Sizes that cannot be done without and are not there. */
export const neededOf = (w: Walk, units: Units): Step[] => stepsOf(w, units).filter(s => s.type === 'length' && s.skip === null && typeof w.answers[s.key] !== 'number');

/** Why a size cannot be, or null. */
export const refuse = (s: Step, size: number): string | null => s.type !== 'length' ? null : size < 0 || !s.zero && size < 1 ? 'A size must be more than zero.' : size > 5e4 ? 'That is more than 160 ft. Look at the unit.' : null;
/** What looks like a slip of the tape or the keyboard, and is asked about once. */
export function doubt(s: Step, size: number, units: Units): string | null {
  if (s.type !== 'length') return null;
  const say = (mm: number) => formatLength(mm, units);
  if (s.like && Math.abs(size - s.like.size) > FAR + 0.01) return `That is ${say(tidy(Math.abs(size - s.like.size)))} ${size > s.like.size ? 'more' : 'less'} than ${s.like.words}.`;
  return size < s.least && !(s.zero && size === 0) ? `Only ${say(size)}?${units === 'in' ? ' For feet, type 5\'.' : ''}` : null;
}

/** How far each side leans in at the far end of a face that is `near` wide at one end and `far` wide at the other, `rise` away. `cross` runs from the left corner of
 *  the near end to the right one of the far end. Null when no face has these sizes. */
export function share(near: number, far: number, rise: number, cross: number | null, sides: { left: boolean; right: boolean }): { left: number; right: number } | null {
  const by = near - far;
  if (!sides.left || !sides.right) return { left: sides.left ? by : 0, right: sides.right ? by : 0 };
  if (cross === null) return { left: by / 2, right: by / 2 };
  if (cross <= rise) return null;
  const left = Math.sqrt(cross ** 2 - rise ** 2) - far, most = 0.1 * rise;
  return Math.abs(left) > most || Math.abs(by - left) > most ? null : { left, right: by - left };
}
/** The four corners of a floor from its sides, from the front left one. Without the diagonal the front left corner is taken as square. */
export function fourSided(front: number, right: number, back: number, left: number, cross: number | null): [Point, Point, Point, Point] | null {
  /** The point this far from two others, on the left of the way from the first to the second. */
  const meet = ([ax, ay]: Point, r: number, [bx, by]: Point, q: number): Point | null => { const d = Math.hypot(bx - ax, by - ay), t = (d * d + r * r - q * q) / (2 * d), h = r * r - t * t; return !(d > 0) || h <= 0 ? null : [ax + ((bx - ax) * t - (by - ay) * Math.sqrt(h)) / d, ay + ((by - ay) * t + (bx - ax) * Math.sqrt(h)) / d]; };
  const a: Point = [0, 0], b: Point = [front, 0], c = cross === null ? meet([0, left], back, b, right) : meet(a, cross, b, right), d = cross === null ? [0, left] as Point : c && meet(a, left, c, back);
  if (!c || !d) return null;
  const ring = [a, b, c, d] as [Point, Point, Point, Point];
  return ring.every((p, i) => { const q = ring[(i + 1) % 4], r = ring[(i + 2) % 4]; return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]) > 1; }) ? ring.map(p => p.map(tidy)) as typeof ring : null;
}

export type Taped = BuiltSpace & { /** What the sizes say about the walls. */ found: string[] };
/** Turns the answers into surfaces, with the usual size for what is not known yet: `neededOf` says whether they can be used. */
export function buildWalk(walk: Walk, job: Job, place = freePlace(job)): Taped {
  const { units } = job, { steps, size, got, pick, holes } = planWalk(walk, units), { kind, name } = walk, found: string[] = [], taken = job.surfaces.map(s => s.id), has = (key: string) => steps.some(s => s.key === key);
  const fail = (...problems: string[]): Taped => ({ surfaces: [], problems, notes: [], found }), say = (mm: number) => formatLength(roundCut(Math.abs(mm), units), units), told = (mm: number) => Math.abs(mm) >= SAME - 1e-6;
  const misread = (which: string) => fail(`${which} does not fit the other sizes. One of them is probably misread: measure again.`);
  /** A size of a hole from the corner of its wall as it is drawn, whose foot stands elsewhere when the wall in the corner leans. */
  const cutOuts = (base: number, shift: (h: Sized) => number) => holes.map(h => ({ ...h, across: tidy(h.across + shift(h)), up: tidy(base + h.up) }));
  const finish = (built: BuiltSpace, changes: (j: Job) => { next: Job; problem: string | null }): Taped => {
    if (built.problems.length) return { ...built, found };
    const { next, problem } = changes({ ...job, surfaces: built.surfaces, layers: [], things: [] }), problems = problem ? [problem] : next.surfaces.flatMap(s => surfaceProblems(s).map(p => `${s.name}: ${p}`));
    return { surfaces: problems.length ? [] : next.surfaces, problems, notes: built.notes, found };
  };
  /** Gives the tile of a wall its height at both ends, measured from `base`. Everything was built up to the higher one. */
  const tops = (j: Job, wall: WallName, high: number, base: number, left: number, right: number): Job => ({ ...j, surfaces: j.surfaces.map(s => {
    if (s.name !== `${name} ${wall} wall`) return s;
    const low = s.place.z - place.z - base, long = Math.max(...s.outline.map(p => p[0]));
    return { ...s, outline: s.outline.map(([x, y]): Point => Math.abs(y + low - high) < 0.01 ? [x, tidy(left + (right - left) * x / long - low)] : [x, y]) };
  }) });

  if (kind === 'room') {
    const corners = fourSided(size('front'), size('right'), size('back'), size('left'), got('diagonal'));
    if (!corners) return misread(got('diagonal') === null ? 'One side' : 'The diagonal');
    const cross = (i: number) => Math.hypot(corners[i + 2 & 3][0] - corners[i][0], corners[i + 2 & 3][1] - corners[i][1]), off = cross(0) - cross(1), on = pick('walls') === 'all';
    if (told(off)) found.push(`The room is out of square: one diagonal is ${say(off)} longer than the other.`);
    else if (got('diagonal') !== null) found.push('The room is square.');
    if (got('diagonal') === null) found.push('Without the diagonal, the front left corner was taken as square.');
    const shape: Room = { ...newShape('room', units) as Room, corners, height: on ? size('height') : 1, walls: { back: on, left: on, right: on, front: on }, holes: on ? cutOuts(0, () => 0) as Hole[] : [] };
    return { ...buildSpace({ name, place, shape }, taken), found };
  }
  if (kind === 'backsplash') {
    const l = size('back.left'), r = size('back.right'), high = Math.max(l, r), base = size('counter');
    if (told(r - l)) found.push(`The right end is ${say(r - l)} ${r > l ? 'higher' : 'lower'} than the left: the cuts along the top taper.`);
    return finish(buildSpace({ name, place, shape: { kind, width: size('back.bottom'), left: size('left'), right: size('right'), counter: base, height: high, top: null, holes: cutOuts(0, () => 0) as Hole[],
      range: pick('range') === 'yes' ? { across: size('range.across'), width: size('range.width'), top: size('range.top'), below: size('range.below') } : null } }, taken),
    j => ({ next: tops(tops(tops(j, 'back', high, base, l, r), 'left', high, base, l, l), 'right', high, base, r, r), problem: null }));
  }

  const tub = kind === 'tub', which = pick('walls'), sides = { left: which !== 'right', right: which !== 'left' }, base = tub ? size('rim') : 0, W = size('back.bottom'), foot = tub ? 'from the tub to the top of the tile' : 'from the floor to the top of the tile';
  const l = size('back.left'), r = has('back.right') ? size('back.right') : l, front = { left: has('left.front') ? size('left.front') : l, right: has('right.front') ? size('right.front') : r }, high = Math.max(l, r, ...(sides.left ? [front.left] : []), ...(sides.right ? [front.right] : []));
  const lean = share(W, size('back.top'), r, got('back.diagonal'), sides);
  if (!lean) return misread('The diagonal of the back wall');
  // The back wall is one plane, so what both side walls say of it is brought together.
  const long = { left: size(has('left.bottom') ? 'left.bottom' : 'right.bottom'), right: size(has('right.bottom') ? 'right.bottom' : 'left.bottom') }, says = (['left', 'right'] as const).flatMap(w => sides[w] && got(`${w}.top`) !== null ? [long[w] - got(`${w}.top`)!] : []), back = says.reduce((n, x) => n + x, 0) / (says.length || 1);
  const swing = has('floor.front') ? share(W, size('floor.front'), long.left, got('floor.diagonal'), sides) : { left: 0, right: 0 };
  if (!swing) return misread('The diagonal of the floor');
  const leans = (wall: string, by: number) => { if (told(by)) found.push(`The ${wall} wall leans ${by > 0 ? 'in' : 'out'} by ${say(by)} ${foot}. The cuts beside it taper.`); };
  leans('left', lean.left); leans('right', lean.right); leans('back', back);
  if (got('back.diagonal') === null && has('back.diagonal')) found.push('Which side wall leans was not measured, so half was given to each. A level held against one of them settles it.');
  if (says.length > 1 && told(says[0] - says[1])) found.push(`The side walls do not agree about the back wall: by the left one it leans ${say(says[0])}, by the right one ${say(says[1])}. The drawing takes the middle, so measure those cuts on the wall.`);
  for (const w of ['left', 'right'] as const) if (told(swing[w])) found.push(`The ${w} wall is not square to the back wall: the entrance is ${say(swing[w])} ${swing[w] > 0 ? 'narrower' : 'wider'} on that side.`);
  if (told(r - l)) found.push(`The tile is ${say(r - l)} ${r > l ? 'higher' : 'lower'} at the right end of the back wall than at the left.`);
  for (const w of ['left', 'right'] as const) { const by = front[w] - (w === 'left' ? l : r); if (sides[w] && told(by)) found.push(`On the ${w} wall the tile is ${say(by)} ${by > 0 ? 'higher' : 'lower'} at the front.`); }
  if (!found.length && [got('back.top'), ...says].some(x => x !== null)) found.push('The walls are plumb and square, as far as they were measured.');
  const cuts = cutOuts(base, h => (h.wall === 'back' ? lean.left / l : h.wall === 'right' ? back / r : 0) * (h.up + h.height / 2)), niches = cuts.filter(h => h.type === 'niche') as Shower['niches'], windows = cuts.filter(h => h.type === 'window'), walls = { back: true, ...sides }, plain = ({ wall, across, up, width, height, depth }: { wall: WallName; across: number; up: number; width: number; height: number; depth: number }) => ({ wall: wall as Wall, across, up, width, height, depth });
  let built: BuiltSpace;
  if (tub) {
    const shape: Tub = { ...newShape('tub', units) as Tub, width: W, depth: size('tub'), rim: base, height: tidy(base + high), walls, ends: long, niches: niches.map(plain), holes: windows.map(h => ({ ...plain(h), type: 'window' as const })) };
    built = buildSpace({ name, place, shape }, taken);
  } else {
    const start = newShower(units, job.rules.minFall), D = sides.left ? long.left : long.right, on = pick('drain') as WallName | 'point', bench = pick('bench') || 'none', seat = { depth: size('bench.depth'), height: size('bench.height') };
    const run = on === 'left' || on === 'right' ? D - (bench === 'back' ? seat.depth : 0) : W - (bench === 'left' || bench === 'right' ? seat.depth : 0);
    built = buildShower({ ...start, name, place, width: W, depth: D, height: high, walls, ...pick('entrance') === 'slanted' ? { angled: { side: size('slant.side'), front: size('slant.front') } } : {}, curb: pick('curb') === 'yes' ? { height: size('curb.height'), width: size('curb.width') } : null, bench: bench === 'none' ? null : { along: bench as Wall, ...seat }, niches: niches.map(plain), windows: windows.map(plain),
      drain: on === 'point' ? { type: 'point', fromLeft: size('drain.left'), fromBack: size('drain.back'), size: size('drain.size') } : { type: 'linear', along: on, length: tidy(run), width: size('drain.width') } }, taken);
  }
  return finish(built, start => {
    let next = tops(tops(tops(start, 'back', high, base, l, r), 'left', high, base, front.left, l), 'right', high, base, r, front.right), problem: string | null = null;
    const put = (wall: Wall, how: (j: Job, id: string, /** Where the sizes count from, on the wall. */ from: number) => Leaned | null) => { const s = next.surfaces.find(x => x.name === `${name} ${wall} wall`), done = s && how(next, s.id, place.z + base - s.place.z); if (s && !done) problem ??= `The ${wall} wall leans too far to be a wall. Measure again.`; if (done) next = { ...next, ...done.patch }; };
    if (Math.abs(swing.left) > 0.01) put('left', (j, id) => swingTo(j, id, 'right', -swing.left, long.left));
    if (Math.abs(swing.right) > 0.01) put('right', (j, id) => swingTo(j, id, 'left', -swing.right, long.left));
    // The outside of the curb touches the walls only at its upper corners, so it does not go along by itself.
    if (swing.left || swing.right) { const k = 1 + size('curb.width') / long.left; next = { ...next, surfaces: next.surfaces.map(s => s.name === `${name} curb, outside` ? { ...s, outline: s.outline.map(([x, y]): Point => [tidy(x < W / 2 ? swing.left * k : W - swing.right * k), y]) } : s) }; }
    if (Math.abs(lean.left) > 0.01) put('left', (j, id, from) => leanTo(j, id, lean.left, l, from));
    if (Math.abs(lean.right) > 0.01) put('right', (j, id, from) => leanTo(j, id, lean.right, r, from));
    if (Math.abs(back) > 0.01) put('back', (j, id, from) => leanTo(j, id, back, Math.max(l, r), from));
    return { next, problem };
  });
}

/** For a space built at the height of the room's floor. The face that is being measured, seen from in front (a floor from above, the entrance at the bottom), with the line of the tape. */
export type Sketch = { ring: Ring; inside: { ring: Ring; type: Found | 'drain' | 'bench'; now: boolean }[]; tape: [Point, Point] | null;
  /** The tub or the counter the tile stands on. */ under: Ring | null; /** Sides that are measured, with what was found. */ known: { from: Point; to: Point; size: number; side: 'bottom' | 'top' | 'left' | 'right' }[] };
export function sketchOf(walk: Walk, job: Job, built: Taped, step: Step | null): Sketch {
  const { size, pick, holes, steps } = planWalk(walk, job.units), { kind, name } = walk, part = !step || step.part === 'plan' ? kind === 'room' ? 'floor' : 'back' : step.part, inside: Sketch['inside'] = [], known: Sketch['known'] = [], given = (key: string) => typeof walk.answers[key] === 'number' ? walk.answers[key] as number : null;
  const measured = (keys: Partial<Record<'bottom' | 'top' | 'left' | 'right', string>>, [a, b, c, d]: Ring) => { for (const [side, from, to] of [['bottom', a, b], ['top', d, c], ['left', a, d], ['right', b, c]] as const) { const size = keys[side] ? given(keys[side]) : null; if (size && keys[side] !== step?.key) known.push({ from, to, size, side }); } };
  const of = step?.key.slice(0, step.key.lastIndexOf('.')), mark = (hole: Ring): [Point, Point] | null => {
    const [[x0, y0], , [x1, y1]] = hole, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    return step?.along === 'across' ? [[0, my], [x0, my]] : step?.along === 'up' ? [[mx, 0], [mx, y0]] : step?.along === 'width' ? [[x0, my], [x1, my]] : step?.along === 'height' ? [[mx, y0], [mx, y1]] : null; };
  let ring: Ring, tape: Sketch['tape'] = null;
  const along = (a: Point, b: Point, c: Point, d: Point): Sketch['tape'] => { switch (step?.along) { case 'bottom': return [a, b]; case 'top': return [d, c]; case 'left': return [a, d]; case 'right': return [b, c]; case 'diagonal': return [a, c]; case 'other diagonal': return [d, b]; default: return null; } };
  if (part === 'floor') {
    if (kind === 'room') { const F = size('front'), L = size('left'); ring = fourSided(F, size('right'), size('back'), L, typeof walk.answers.diagonal === 'number' ? walk.answers.diagonal : null) ?? rect(0, 0, F, L); }
    else {
      const W = size('back.bottom'), D = steps.some(s => s.key === 'left.bottom') ? size('left.bottom') : size('right.bottom'), F = steps.some(s => s.key === 'floor.front') ? size('floor.front') : W, cross = walk.answers['floor.diagonal'], s = share(W, F, D, typeof cross === 'number' ? cross : null, { left: true, right: true }) ?? { left: 0, right: 0 };
      ring = [[s.left, 0], [W - s.right, 0], [W, D], [0, D]];
      const square = ring, slanted = pick('entrance') === 'slanted', side = size('slant.side'), front = size('slant.front'), left = pick('walls') === 'left';
      if (slanted) ring = left ? [[0, 0], [front, 0], [W, D - side], [W, D], [0, D]] : [[W - front, 0], [W, 0], [W, D], [0, D], [0, D - side]];
      if (step?.key === 'slant.side') tape = left ? [[W, D], [W, D - side]] : [[0, D], [0, D - side]];
      if (step?.key === 'slant.front') tape = left ? [[0, 0], [front, 0]] : [[W, 0], [W - front, 0]];
      const drain = pick('drain'), wide = size('drain.width'), about = step?.key.startsWith('drain') ?? false, bench = pick('bench'), deep = size('bench.depth');
      if (steps.some(x => x.key === 'bench') && bench !== 'none') inside.push({ type: 'bench', now: step?.key.startsWith('bench') ?? false, ring: bench === 'back' ? rect(0, D - deep, W, deep) : rect(bench === 'left' ? 0 : W - deep, 0, deep, D) });
      if (drain === 'point') { const x = size('drain.left'), y = D - size('drain.back'), d = size('drain.size'); inside.push({ type: 'drain', now: about, ring: rect(x - d / 2, y - d / 2, d, d) }); if (step?.key === 'drain.left') tape = [[0, y], [x, y]]; if (step?.key === 'drain.back') tape = [[x, D], [x, y]]; }
      else if (drain) inside.push({ type: 'drain', now: about, ring: drain === 'back' ? rect(0, D - wide, W, wide) : drain === 'front' ? rect(0, 0, W, wide) : rect(drain === 'left' ? 0 : W - wide, slanted ? D - (drain === 'left' ? left ? D : side : left ? side : D) : 0, wide, D) });
      if (slanted) { measured({ top: 'back.bottom', left: 'left.bottom', right: 'right.bottom' }, square); return { ring, inside, tape, under: null, known }; }
    }
    if (kind === 'room' || step?.key.startsWith('floor')) tape = along(ring[0], ring[1], ring[2], ring[3]);
    measured(kind === 'room' ? { bottom: 'front', right: 'right', top: 'back', left: 'left' } : { top: 'back.bottom', bottom: 'floor.front', left: 'left.bottom', right: 'right.bottom' }, ring);
    return { ring, inside, tape, under: null, known };
  }
  const base = kind === 'tub' ? size('rim') : kind === 'backsplash' ? size('counter') : 0, face = built.surfaces.find(s => s.name === `${name} ${part} wall`);
  const wide = part === 'back' ? size('back.bottom') : kind === 'backsplash' ? Math.max(size(part), 1) : steps.some(s => s.key === `${part}.bottom`) ? size(`${part}.bottom`) : size('left.bottom'), tall = kind === 'room' ? size('height') : size('back.left');
  // Heights on the picture count from where they are measured: the tub, the counter or the floor.
  ring = face ? face.outline.map(([x, y]): Point => [x, y + face.place.z - base]) : rect(0, 0, wide, tall);
  const right = Math.max(...ring.map(p => p[0])), top = Math.max(...ring.map(p => p[1])), near = (x: number, y: number) => ring.reduce((p, q) => Math.hypot(q[0] - x, q[1] - y) < Math.hypot(p[0] - x, p[1] - y) ? q : p);
  const corners: Ring = [[0, 0], [right, 0], near(right, top), near(0, top)], tub = size('tub');
  tape = along(corners[0], corners[1], corners[2], corners[3]);
  measured(kind === 'room' ? { bottom: part } : kind === 'backsplash' && part !== 'back' ? { bottom: part } : { bottom: `${part}.bottom`, top: `${part}.top`, left: part === 'left' ? 'left.front' : part === 'back' ? 'back.left' : 'back.right', right: part === 'right' ? 'right.front' : part === 'back' ? 'back.right' : 'back.left' }, corners);
  const under = kind === 'tub' ? rect(part === 'left' ? right - tub : 0, -base, part === 'back' ? right : tub, base) : kind === 'backsplash' ? rect(0, -inches(1.5), right, inches(1.5)) : null;
  for (const h of holes) if (h.wall === part) { const r = rect(h.across, h.up, h.width, h.height), now = h.key === of; inside.push({ ring: r, type: h.type, now }); if (now) tape = mark(r); }
  if (of === 'range') tape = mark(rect(size('range.across'), 0, size('range.width'), size('range.top')));
  return { ring, inside, tape, under, known };
}
