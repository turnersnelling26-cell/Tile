// Furnishes the room round a job for the 3D view and pictures: a vanity with a mirror, a towel by the shower, bottles in the niche, a bowl on the counter. It is
// worked out from the room and from what is drawn already, as the room itself is (shell.ts), so it always fits and nothing remembers it. Nothing here is in a
// list, a drawing or a price. It keeps clear of the tile that is to be seen, of doors and of the way into the shower. The same search finds a place for a real
// toilet or basin that was chosen without one (`standAtWall`). Sizes and distances are our own, by eye: this is no plumbing plan.
import { area, bounds, poly, type Box, type Point } from '../core/geometry.ts';
import { contains } from '../core/layout.ts';
import { COUNTER, UNDER, type Stand } from '../core/fixtures.ts';
import { newId, type Job, type Surface, type Thing } from '../core/job.ts';
import { toRoom } from '../core/surface.ts';
import { backOf, faceOf, onSurface, PRESETS, withThings, type Preset } from '../core/things.ts';
import { inches, tidy } from '../core/units.ts';
import { photo, wholeRoom, type Look } from './camera.ts';
import { intoRoom, lookOf, shellOf, type Shell, type SideName } from './shell.ts';

/** mm: what is left free before a door, before the way into a shower, before a toilet or vanity, round a camera, and between two things. */
const DOOR = 850, WAY = 720, BEFORE = 540, ROUND = 330, APART = 30;
/** What is only for looks stays further from a camera, or a leaf fills the corner of the picture (mm). */
const NEAR = 900;
/** A toilet needs this much width in all (mm), 30 in: the usual space of a bathroom plan. */
const TOILET = 762;
/** What is lower than this hides no tile that matters (mm). */
const LOW = 620;
/** And over what is lower than this a camera looks (mm). */
const OVER = 1000;

type Spot = { side: SideName; /** From the left end of the wall, seen from inside. */ x: number; width: number; deep: number };
type Plan = {
  job: Job; shell: Shell; into: (p: readonly number[]) => Point; from: (p: Point) => Point;
  /** The space of the shower or tub, in the room's own directions. */ wet: Box | null; /** Where nothing can stand, and where nothing should because one walks there. */ taken: Box[]; ways: Box[];
  /** Cameras and the points of the tile they have to see.  The first counts most. */ sights: { at: Point; sees: Point[] }[]; /** The first view: where it stands, which way it looks, and half of how wide (cosine). */ first: { at: Point; way: Point; half: number };
  inner: [Point, Point][]; /** Tile on walls that stay dry, and how high it reaches. */ tile: { at: Box; low: number; high: number }[];
};

const SIDES: SideName[] = ['back', 'right', 'front', 'left'], TURN: Record<SideName, number> = { back: 0, right: -90, front: 180, left: 90 };
const ALONG: Record<SideName, Point> = { back: [1, 0], right: [0, -1], front: [-1, 0], left: [0, 1] }, IN: Record<SideName, Point> = { back: [0, -1], right: [-1, 0], front: [0, 1], left: [1, 0] };
const box = (points: readonly Point[]): Box => bounds([points as Point[]]);
const grown = (b: Box, by: number): Box => ({ x0: b.x0 - by, y0: b.y0 - by, x1: b.x1 + by, y1: b.y1 + by });
const meets = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const upright = (s: Surface) => Math.sin(s.place.tiltDeg * Math.PI / 180) > 0.9;
const wide = (b: Box) => b.x1 - b.x0;

/** Whether a line goes through a box. */
function through(a: Point, b: Point, r: Box): boolean {
  let from = 0, to = 1;
  for (const [p, d, low, high] of [[a[0], b[0] - a[0], r.x0, r.x1], [a[1], b[1] - a[1], r.y0, r.y1]]) {
    if (Math.abs(d) < 1e-9) { if (p <= low || p >= high) return false; continue; }
    const [m, n] = [(low - p) / d, (high - p) / d].sort((x, y) => x - y); from = Math.max(from, m); to = Math.min(to, n);
  }
  return from < to;
}
const crosses = (a: Point, b: Point, [c, d]: [Point, Point]): boolean => {
  const turn = (p: Point, q: Point, r: Point) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
};

const lengthOf = ({ box: b }: Shell, side: SideName) => side === 'back' || side === 'front' ? b.p1 - b.p0 : b.q1 - b.q0;
/** The left end of a side of the room. */
const startOf = ({ box: b }: Shell, side: SideName): Point => ({ back: [b.p0, b.q1], right: [b.p1, b.q1], front: [b.p1, b.q0], left: [b.p0, b.q0] } as Record<SideName, Point>)[side];
const at = (shell: Shell, side: SideName, x: number, out: number): Point => { const s = startOf(shell, side); return [s[0] + ALONG[side][0] * x + IN[side][0] * out, s[1] + ALONG[side][1] * x + IN[side][1] * out]; };
const foot = (shell: Shell, { side, x, width, deep }: Spot): Box => box([at(shell, side, x, 0), at(shell, side, x + width, deep)]);

function planOf(job: Job, shell: Shell): Plan {
  const { to: into, from } = intoRoom(shell.turnDeg), b = shell.box, plan = (s: Surface) => box(s.outline.map(p => into(toRoom(s, p)))), heights = (s: Surface) => s.outline.map(p => toRoom(s, p)[2]);
  const edge = (r: Box) => (wide(r) < 40 && Math.min(Math.abs(r.x0 - b.p0), Math.abs(r.x1 - b.p1)) < 60) || (r.y1 - r.y0 < 40 && Math.min(Math.abs(r.y0 - b.q0), Math.abs(r.y1 - b.q1)) < 60);
  const taken: Box[] = [], ways: Box[] = [], inner: [Point, Point][] = [], wetOnes = job.surfaces.filter(s => s.wet).map(plan), tub = job.things.filter(t => t.kind === 'tub').map(t => footOf(t, into));
  const wetAll = [...wetOnes, ...tub], wet = wetAll.length ? box(wetAll.flatMap((r): Point[] => [[r.x0, r.y0], [r.x1, r.y1]])) : null;
  for (const s of job.surfaces) {
    const r = plan(s), z = heights(s), tall = upright(s) && Math.max(...z) - Math.min(...z) > 1400;
    if (s.type === 'floor' && !s.wet || edge(r) && upright(s)) continue;
    taken.push(grown(r, 12)); if (tall) inner.push(wide(r) > r.y1 - r.y0 ? [[r.x0, r.y0], [r.x1, r.y0]] : [[r.x0, r.y0], [r.x0, r.y1]]);
  }
  for (const t of job.things) if (t.at.z < 1900) { taken.push(footOf(t, into)); if (['toilet', 'vanity', 'base-cabinets', 'range', 'basin'].includes(t.kind)) ways.push(footOf({ ...t, size: [t.size[0], t.size[1] + BEFORE, t.size[2]] }, into)); }
  if (wet) {
    taken.push(wet);
    // Where no wall closes the shower or tub off, one walks in.
    const sides: [Point, Point, Box][] = [[[wet.x0, wet.y0], [wet.x1, wet.y0], { ...wet, y0: wet.y0 - WAY }], [[wet.x0, wet.y1], [wet.x1, wet.y1], { ...wet, y1: wet.y1 + WAY }], [[wet.x0, wet.y0], [wet.x0, wet.y1], { ...wet, x0: wet.x0 - WAY }], [[wet.x1, wet.y0], [wet.x1, wet.y1], { ...wet, x1: wet.x1 + WAY }]];
    const walls = job.surfaces.filter(s => { const z = heights(s); return upright(s) && Math.max(...z) > 1400 && s.type === 'wall'; }).map(plan);
    for (const [p, q, way] of sides) {
      const long = Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]), flat = p[1] === q[1], shut = walls.filter(r => flat ? r.y1 - r.y0 < 60 && Math.abs(r.y0 - p[1]) < 160 : wide(r) < 60 && Math.abs(r.x0 - p[0]) < 160).reduce((n, r) => n + Math.max(0, flat ? Math.min(r.x1, q[0]) - Math.max(r.x0, p[0]) : Math.min(r.y1, q[1]) - Math.max(r.y0, p[1])), 0);
      if (shut < long * 0.6) ways.push(way);
    }
  }
  if (shell.recess) { const { side, from: a, to: c } = shell.recess, o = startOf(shell, side), i = side === 'back' || side === 'front' ? 0 : 1; ways.push(foot(shell, { side, x: Math.min(Math.abs(a - o[i]), Math.abs(c - o[i])), width: c - a, deep: WAY })); }
  for (const w of shell.walls) for (const door of [...w.door ? [w.door] : [], ...w.more]) { const d = box(door); ways.push(foot(shell, { side: w.name, x: d.x0 - 90, width: wide(d) + 180, deep: DOOR })); }
  for (const s of job.surfaces) if (upright(s)) for (const o of s.openings) { const d = bounds([o.outline]), low = toRoom(s, [d.x0, d.y0])[2]; if (low < 60 && d.y1 - d.y0 > 1500) ways.push(box([[d.x0, 0], [d.x1, 0], [d.x0, DOOR], [d.x1, DOOR]].map(([x, out]) => into(toRoom(s, [x, d.y0], out))))); }

  // What the pictures are about: the shower or tub, or else the largest tiled wall. It may be hidden from none of the places a picture is taken from.
  const tiled = job.surfaces.filter(s => upright(s) && job.layers.some(l => l.surface === s.id)).sort((x, y) => area([poly(y.outline)]) - area([poly(x.outline)]))[0], about = wet ?? (tiled ? plan(tiled) : null);
  const inside = about && grown(about, -40), sees: Point[] = !about ? [] : wide(about) > 100 && about.y1 - about.y0 > 100 ? [0, 0.5, 1].flatMap(i => [0, 0.5, 1].map((j): Point => [inside!.x0 + i * wide(inside!), inside!.y0 + j * (inside!.y1 - inside!.y0)])) : [0.04, 0.3, 0.5, 0.7, 0.96].map((i): Point => [about.x0 + i * wide(about), about.y0 + i * (about.y1 - about.y0)]);
  const looks = [...job.views, wholeRoom(job, 1.5), photo(job, 'front', 1.5), photo(job, 'front', 0.8), photo(job, 'side', 1.5)].filter((l): l is Look => l !== null), main = looks[0], a = into([main.from.x, main.from.y]), c = into([main.to.x, main.to.y]), far = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
  const tile = job.surfaces.filter(s => upright(s) && !s.wet && job.layers.some(l => l.surface === s.id)).map(s => { const z = heights(s); return { at: grown(plan(s), 45), low: Math.min(...z), high: Math.max(...z) }; });
  return { job, shell, into, from, wet, taken, ways, inner, tile, sights: looks.map(l => ({ at: into([l.from.x, l.from.y]), sees })), first: { at: a, way: [(c[0] - a[0]) / far, (c[1] - a[1]) / far], half: Math.cos(Math.atan(Math.tan(main.fovDeg * Math.PI / 360) * 1.5) * 0.88) } };
}
function footOf(t: Pick<Thing, 'at' | 'turnDeg' | 'size'>, into: Plan['into']): Box { const b = backOf(t); return box([[0, 0], [t.size[0], 0], [0, t.size[1]], [t.size[0], t.size[1]]].map(([x, out]) => into(toRoom(b, [x, 0], out)))); }

type Want = { width: number; /** Of the thing itself, in the middle of the width it needs. */ body?: number; deep: number; high: number; /** Hangs on the wall from here up. */ up?: number; /** Needs this much free floor before it. */ before?: number; /** May stand in the way into the shower: it is flat, or hangs. */ inWay?: boolean; /** Better places give more. */ likes?: (r: Box, s: Spot) => number; must?: (r: Box) => boolean; /** May hide tile of a dry wall when there is no better place, as a vanity does in a tiled bathroom. */ overTile?: boolean; /** Only for looks, so never where it spoils one of the pictures. */ extra?: boolean };
/** The best place along the walls of the room, or null. */
function place(p: Plan, w: Want, others: { foot: Box; up: number; high: number; before: Box | null }[]): Spot | null {
  const { shell, first } = p, b = shell.box, inRoom = (r: Box) => r.x0 > b.p0 - 1 && r.x1 < b.p1 + 1 && r.y0 > b.q0 - 1 && r.y1 < b.q1 + 1; let best: Spot | null = null, most = -Infinity;
  for (const side of SIDES) {
    const wall = shell.walls.find(x => x.name === side), long = lengthOf(shell, side), low = w.up ?? 0, top = low + w.high;
    // Windows and doors of this wall, whether it is one of the room or of the job: nothing hangs over them, and nothing higher than the sill stands before them.
    const gaps: [number, number][] = [wall?.window, wall?.door, ...wall?.more ?? []].filter(r => !!r).map(r => box(r as Point[])).filter(b => b.y0 < top && b.y1 > low).map(b => [b.x0 - 80, b.x1 + 80]);
    for (const s of p.job.surfaces) if (upright(s)) for (const o of s.openings) if (o.type !== 'pipe' && o.type !== 'niche') {
      const b = bounds([o.outline]), ends = [b.x0, b.x1].map(x => p.into(toRoom(s, [x, 0]))), start = at(shell, side, 0, 0), [q, r] = ends.map(e => ({ x: (e[0] - start[0]) * ALONG[side][0] + (e[1] - start[1]) * ALONG[side][1], out: (e[0] - start[0]) * IN[side][0] + (e[1] - start[1]) * IN[side][1] }));
      if (Math.abs(q.out) < 60 && Math.abs(r.out) < 60 && b.y0 + s.place.z < top && b.y1 + s.place.z > low) gaps.push([Math.min(q.x, r.x) - 30, Math.max(q.x, r.x) + 30]);
    }
    for (let x = APART; x + w.width <= long - APART + 0.01; x += 25) {
      const spot = { side, x, width: w.width, deep: w.deep }, r = foot(shell, spot), mid: Point = at(shell, side, x + w.width / 2, w.deep), before = w.before ? foot(shell, { ...spot, deep: w.deep + w.before }) : null;
      if (!inRoom(r) || before && !inRoom(before) || gaps.some(([a, b]) => x < b && x + w.width > a) || p.taken.some(t => meets(r, t)) || !w.inWay && p.ways.some(t => meets(r, t)) || w.must && !w.must(r)) continue;
      if (others.some(o => (low < o.up + o.high && top > o.up) && meets(grown(r, APART), o.foot) || !w.inWay && o.before && meets(r, o.before) || before && meets(before, o.foot) && o.up < LOW) || before && p.taken.some(t => meets(before, t))) continue;
      if (shell.recess && side === shell.recess.side && meets(r, foot(shell, { side, x: Math.min(...[shell.recess.from, shell.recess.to].map(v => Math.abs(v - startOf(shell, side)[side === 'back' || side === 'front' ? 0 : 1]))) - 40, width: shell.recess.to - shell.recess.from + 80, deep: 50 }))) continue;
      // Never before the first view. One looks over a toilet or vanity from the other places, so there it is only worse.
      const own = foot(shell, { ...spot, x: x + (w.width - (w.body ?? w.width)) / 2, width: w.body ?? w.width }), spoils = (n: Plan['sights'][number], miss: number) => meets(grown(own, w.extra ? NEAR : ROUND), { x0: n.at[0], y0: n.at[1], x1: n.at[0] + 0.01, y1: n.at[1] + 0.01 }) || n.sees.filter(q => through(n.at, q, own)).length > n.sees.length * miss;
      const matters = top > LOW && w.deep > 60, [main, ...more] = p.sights, worse = matters && more.some(n => spoils(n, 0.25)); if (matters && spoils(main, 0) || worse && (top > OVER || w.extra)) continue;
      const hides = p.tile.some(t => meets(r, t.at) && t.high > low + 20 && t.low < top - 20); if (hides && !w.overTile) continue;
      const look: Point = [mid[0] - first.at[0], mid[1] - first.at[1]], away = Math.hypot(...look) || 1; if (p.inner.some(i => crosses(first.at, mid, i))) continue; // on the far side of a wall
      const ends = [r.x0, r.x1].flatMap(u => [r.y0, r.y1].map(v => ((u - first.at[0]) * first.way[0] + (v - first.at[1]) * first.way[1]) / (Math.hypot(u - first.at[0], v - first.at[1]) || 1))), shown = ends.filter(c => c > first.half).length / 4;
      const corner = Math.min(x, long - x - w.width), score = 4 * shown + 0.5 * (look[0] * first.way[0] + look[1] * first.way[1]) / away - 0.0002 * Math.min(corner, 800) + (w.likes?.(r, spot) ?? 0) - (hides ? 2 : 0) - (worse ? 1.5 : 0);
      if (score > most + 1e-9) { most = score; best = spot; }
    }
  }
  return best;
}

/** How far the face of the tile stands off a side of the room over a stretch of it (mm). */
function faceAt(p: Plan, s: Spot): number {
  const strip = grown(foot(p.shell, { ...s, deep: 1 }), 45);
  return Math.max(0, ...p.job.surfaces.filter(x => upright(x) && meets(box(x.outline.map(q => p.into(toRoom(x, q)))), strip)).map(x => faceOf(p.job, x)));
}
/** The top of the floor there: that of its tile where the job lays one (mm). */
function floorAt(p: Plan, at: Point): number {
  const [x, y] = p.from(at), on = p.job.surfaces.filter(s => s.type === 'floor' && Math.abs(s.place.tiltDeg) < 5).flatMap(s => { const [u, v] = onSurface(s, [x, y, s.place.z]); return contains([s.outline], [u, v]) ? [toRoom(s, [u, v], faceOf(p.job, s))[2]] : []; });
  return Math.max(0, ...on);
}
/** A thing against a side of the room, its back on the face of what is there. */
function against(p: Plan, spot: Spot, preset: Preset, size: Thing['size'], up: number | null, more: Partial<Thing> = {}): Thing {
  const { words, kind, color, finish } = PRESETS[preset], [x, y] = p.from(at(p.shell, spot.side, spot.x + (spot.width - size[0]) / 2, faceAt(p, spot))), z = up ?? floorAt(p, at(p.shell, spot.side, spot.x + spot.width / 2, spot.deep / 2));
  return { id: `stood-${preset}`, name: words, kind, at: { x: tidy(x), y: tidy(y), z: tidy(z) }, size: size.map(tidy) as Thing['size'], turnDeg: tidy(((p.shell.turnDeg + TURN[spot.side] + 180) % 360 + 360) % 360 - 180), color, finish, ...more };
}

const sizeOf = (preset: Preset): Thing['size'] => PRESETS[preset].size.map(inches) as Thing['size'];
/** Something put on a flat top: `x` from its left end to the middle of the thing, and `out` from its back. */
const onTop = (preset: Preset, back: Surface, x: number, up: number, out: number, by = 1): Thing => {
  const size = sizeOf(preset).map(n => tidy(n * by)) as Thing['size'], { words, kind, color, finish } = PRESETS[preset], [px, py, pz] = toRoom(back, [x - size[0] / 2, up], out);
  return { id: `stood-${preset}`, name: words, kind, at: { x: tidy(px), y: tidy(py), z: tidy(pz) }, size, turnDeg: back.place.turnDeg, color, finish };
};

/** Bottles on the sill of every niche in a wet wall that is deep and high enough. */
function inNiches(job: Job): Thing[] {
  return job.surfaces.filter(s => s.wet && upright(s) && s.type === 'wall').flatMap(s => s.openings.filter(o => o.type === 'niche').flatMap(o => {
    const b = bounds([o.outline]), size = sizeOf('bottles'), inside = job.surfaces.filter(x => x !== s).map(x => ({ x, at: x.outline.map(q => onSurface(s, toRoom(x, q))) })).filter(({ at: q }) => q.every(([u, v, out]) => u > b.x0 - 1 && u < b.x1 + 1 && v > b.y0 - 1 && v < b.y1 + 1 && out < 1));
    const back = inside.find(({ x, at: q }) => upright(x) && Math.max(...q.map(v => v[2])) < -30 && Math.max(...q.map(v => v[2])) - Math.min(...q.map(v => v[2])) < 5), sill = inside.find(({ x, at: q }) => Math.abs(Math.cos(x.place.tiltDeg * Math.PI / 180)) > 0.9 && Math.max(...q.map(v => v[1])) < (b.y0 + b.y1) / 2);
    if (!back || !sill) return [];
    const deep = -back.at[0][2] - faceOf(job, back.x), up = Math.max(...sill.at.map(q => q[1])) + faceOf(job, sill.x), shelves = job.things.filter(t => t.kind === 'shelf').map(t => onSurface(s, [t.at.x, t.at.y, t.at.z])).filter(([u, v]) => u > b.x0 && u < b.x1 && v > up && v < b.y1).map(q => q[1]), room = Math.min(b.y1, ...shelves) - up - 40, by = Math.min(1, (wide(b) - 60) * 0.6 / size[0], room * 0.75 / size[2], (deep - 8) / size[1]);
    return by < 0.55 ? [] : [onTop('bottles', s, b.x0 + 25 + size[0] * by / 2 + (wide(b) - 50) * 0.08, up, -deep + 4, by)];
  }));
}

const named = (made: Thing[]): Thing[] => made.map((t, i) => ({ ...t, id: made.findIndex(o => o.id === t.id) === i ? t.id : `${t.id}-${i}` }));
/** What tiled work is built against, in the picture also where the room is not furnished: a backsplash stands between a counter and wall cabinets, a tub surround on its
 *  tub. Only where the job has none of its own. */
export function fitted(job: Job, shell: Shell): Thing[] {
  const has = (...kinds: Thing['kind'][]) => job.things.some(t => kinds.includes(t.kind)), wet = job.surfaces.filter(s => s.wet), { to: into } = intoRoom(shell.turnDeg), made: Thing[] = [];
  const one = (preset: Preset, back: Surface, x: number, up: number, size: Thing['size']): Thing => { const { words, kind, color, finish } = PRESETS[preset], [px, py] = toRoom(back, [x, 0]); return { id: `stood-${preset}`, name: words, kind, at: { x: tidy(px), y: tidy(py), z: tidy(up) }, size: size.map(tidy) as Thing['size'], turnDeg: back.place.turnDeg, color, finish }; };
  const low = (s: Surface) => s.place.z + bounds([s.outline]).y0;
  if (!wet.length && !has('tub', 'range', 'base-cabinets') && !job.surfaces.some(s => s.type === 'countertop')) {
    const clear = (t: Thing) => { const r = grown(footOf(t, into), -20); return r.x0 > shell.box.p0 - 60 && r.x1 < shell.box.p1 + 60 && !job.things.some(o => o.at.z < 800 && meets(footOf(o, into), r)); };
    // A backsplash that starts at the height of a counter, with nothing drawn below it yet.
    for (const s of job.surfaces.filter(s => s.type === 'wall' && upright(s) && low(s) > 800 && low(s) < 1000)) {
      const b = bounds([s.outline]), thick = inches(PRESETS.counter.size[2]), top = s.place.z + b.y1, cabinets = one('base-cabinets', s, b.x0, 0, [wide(b), inches(24), low(s) - thick]); if (!clear(cabinets)) continue;
      made.push(cabinets, one('counter', s, b.x0, low(s) - thick, [wide(b), inches(25.5), thick]));
      // A strip as high as is usual between the two, with a level top and no window that reaches it.
      const over = Math.min(inches(30), shell.ceiling - top), strip = s.outline.length === 4 && s.outline.every(p => Math.min(Math.abs(p[1] - b.y0), Math.abs(p[1] - b.y1)) < 5);
      if (strip && b.y1 - b.y0 > 380 && b.y1 - b.y0 < 620 && over > 400 && !has('hood', 'wall-cabinets') && !s.openings.some(o => o.type === 'window')) made.push(one('wall-cabinets', s, b.x0, top, [wide(b), inches(13), over]));
    }
  }
  const back = wet.filter(s => s.type === 'wall' && upright(s) && low(s) > 250 && low(s) < 800).sort((a, b) => wide(bounds([b.outline])) - wide(bounds([a.outline])))[0];
  if (back && !has('tub') && !wet.some(s => s.type === 'floor')) {
    const b = bounds([back.outline]), out = Math.max(...wet.filter(s => s !== back && s.type === 'wall').flatMap(s => s.outline.map(p => onSurface(back, toRoom(s, p))[2])), 0);
    if (wide(b) > 1000) made.push(one('tub', back, b.x0, 0, [wide(b), Math.min(inches(32), out > 500 ? out : inches(30)), low(back)]));
  }
  return named(made);
}

/** Everything that furnishes the room. What is there already is not added again. */
export function furniture(job: Job, shell: Shell): Thing[] {
  const p = planOf(job, shell), has = (...kinds: Thing['kind'][]) => job.things.some(t => kinds.includes(t.kind)), made: Thing[] = fitted(job, shell), others: Parameters<typeof place>[2] = [], tile = (s: Surface) => job.layers.some(l => l.surface === s.id);
  const put = (t: Thing, before = 0) => { made.push(t); others.push({ foot: footOf(t, p.into), up: t.at.z, high: t.size[2], before: before ? footOf({ ...t, size: [t.size[0], t.size[1] + before, t.size[2]] }, p.into) : null }); return t; };
  const stand = (preset: Preset, size: Thing['size'], w: Partial<Want> = {}, more: Partial<Thing> = {}) => { const spot = place(p, { width: size[0], deep: size[1], high: size[2], ...w }, others); return spot && put(against(p, spot, preset, size, w.up ?? null, more), w.before); };
  const steel = job.things.find(t => t.kind === 'shower-valve' || t.kind === 'shower-head' || t.kind === 'faucet')?.color ?? PRESETS.faucet.color;

  const kitchen = has('range', 'base-cabinets', 'hood') || job.surfaces.some(s => s.type === 'countertop') || made.some(t => t.kind === 'base-cabinets'), mantel = job.things.filter(t => t.kind === 'mantel'), hearth = mantel.length > 0 || job.surfaces.some(s => s.openings.some(o => /firebox/i.test(o.name)));
  if (p.wet) {
    // The largest vanity that leaves room for a toilet, or the largest that fits at all.
    const vanity = (width: number): Thing['size'] => [inches(width), inches(21), inches(34.5)], wash = !has('vanity', 'basin', 'base-cabinets', 'sink'), wc = !has('toilet'), seat = sizeOf('toilet');
    const find = (width: number) => place(p, { width: inches(width), deep: inches(21), high: inches(34.5), before: BEFORE, overTile: true }, others), seatAt = () => place(p, { width: TOILET, body: seat[0], deep: seat[1], high: seat[2], before: BEFORE, overTile: true, likes: r => p.wet ? 0.3 * Math.min(1, gap(r, p.wet) / 800) : 0 }, others);
    if (wash) {
      const fits = [48, 42, 36, 30, 24].flatMap(w => { const spot = find(w); if (!spot) return []; const t = against(p, spot, 'vanity', vanity(w), null, { metal: steel }); others.push({ foot: footOf(t, p.into), up: 0, high: t.size[2], before: footOf({ ...t, size: [t.size[0], t.size[1] + BEFORE, t.size[2]] }, p.into) }); const both = !wc || seatAt() !== null; others.pop(); return [{ t, both }]; });
      const best = fits.find(f => f.both) ?? fits[0]; if (best) put(best.t, BEFORE);
    }
    const under = [...made, ...job.things].find(t => t.kind === 'vanity' || t.kind === 'basin');
    if (under && !has('mirror')) mirror(under);
    if (wc) { const spot = seatAt(); if (spot) put(against(p, spot, 'toilet', seat, null), BEFORE); }
    const wet = p.wet; if (!has('towel')) stand('towel', sizeOf('towel'), { up: inches(24), inWay: true, likes: r => -gap(r, wet) / 700 }, { metal: steel });
    made.push(...inNiches(job));
    // On a tiled floor a mat would lie on what is to be seen.
    if (!has('mat') && !job.surfaces.some(s => s.type === 'floor' && !s.wet && tile(s))) mat(wet);
  } else if (kitchen) counters();
  else if (hearth) {
    for (const m of mantel.slice(0, 1)) if (m.size[0] > 900 && m.size[1] > 130) { const by = Math.min(1, (m.size[1] - 10) / sizeOf('vase')[0], (shell.ceiling - m.at.z - m.size[2]) * 0.6 / sizeOf('vase')[2]); if (by > 0.4) put(onTop('vase', backOf(m), m.size[0] * 0.12, m.size[2], (m.size[1] - sizeOf('vase')[1] * by) / 2, by)); }
  } else if (!has('bench')) { const b = stand('bench', sizeOf('bench'), { extra: true, likes: (_, s) => shell.walls.some(w => w.name === s.side) ? 0.5 : 0 }); if (b && !has('mirror')) mirror(b); }
  if (!has('plant') && !kitchen) for (const by of [1, 0.75]) { const size = sizeOf('plant').map(n => n * by) as Thing['size']; if (stand('plant', size, { extra: true, likes: (_, s) => -Math.min(s.x, lengthOf(shell, s.side) - s.x - s.width) / 1500 })) break; }
  return named(made);

  /** Over a basin or a bench, where the wall is free up there. */
  function mirror(under: Thing) {
    const width = tidy(Math.min(inches(36), Math.max(inches(16), under.size[0] * 0.78))), up = tidy(Math.max(under.at.z + under.size[2] + inches(8), 1030)), high = tidy(Math.min(inches(36), shell.ceiling - 250 - up)); if (high < 400) return;
    const own = footOf(under, p.into), mid = (a: Box): Point => [(a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2], c = mid(own);
    const spot = place(p, { width, deep: inches(1), high, up, inWay: true, must: r => meets(r, grown(own, 40)), likes: (r, s) => (s.side === sideOf(under) ? 0 : -50) - Math.hypot(mid(r)[0] - c[0], mid(r)[1] - c[1]) / 20 }, others.filter(o => o.up > 900));
    if (spot && spot.side === sideOf(under)) put(against(p, spot, 'mirror', [width, inches(1), high], up, { color: steel }));
  }
  function sideOf(t: Thing): SideName { return SIDES.find(s => Math.abs((((t.turnDeg - shell.turnDeg - TURN[s]) % 360) + 540) % 360 - 180) < 5) ?? 'back'; }
  /** Before the open side of the shower or tub that has the most room. */
  function mat(wet: Box) {
    const [w, d, h] = sizeOf('mat'), c: Point = [(wet.x0 + wet.x1) / 2, (wet.y0 + wet.y1) / 2], b = shell.box, out = d / 2 + 70;
    const ends: [SideName, Point][] = [['back', [c[0], wet.y0 - out]], ['front', [c[0], wet.y1 + out]], ['right', [wet.x0 - out, c[1]]], ['left', [wet.x1 + out, c[1]]]];
    for (const [side, m] of ends) { // its back to the shower: as a thing at the wall across from the way in
      const flat = side === 'back' || side === 'front', r: Box = flat ? { x0: m[0] - w / 2, x1: m[0] + w / 2, y0: m[1] - d / 2, y1: m[1] + d / 2 } : { x0: m[0] - d / 2, x1: m[0] + d / 2, y0: m[1] - w / 2, y1: m[1] + w / 2 };
      if (!p.ways.some(q => m[0] > q.x0 && m[0] < q.x1 && m[1] > q.y0 && m[1] < q.y1) || r.x0 < b.p0 + 20 || r.x1 > b.p1 - 20 || r.y0 < b.q0 + 20 || r.y1 > b.q1 - 20 || p.taken.some(t => meets(r, t)) || others.some(o => o.up < 50 && meets(r, o.foot))) continue;
      const corner: Point = side === 'back' ? [r.x0, r.y1] : side === 'front' ? [r.x1, r.y0] : side === 'right' ? [r.x1, r.y1] : [r.x0, r.y0], [x, y] = p.from(corner), { words, kind, color, finish } = PRESETS.mat;
      put({ id: 'stood-mat', name: words, kind, at: { x: tidy(x), y: tidy(y), z: tidy(floorAt(p, m)) }, size: [w, d, tidy(h)], turnDeg: tidy(((shell.turnDeg + TURN[side] + 180) % 360 + 360) % 360 - 180), color, finish }); return;
    }
  }
  /** On the counters, near their ends and at the front, so that they stand before little of the backsplash. */
  function counters() {
    const tops = [...[...job.things, ...made].filter(t => t.kind === 'box' && t.size[1] > 400 && t.size[2] < 80 && t.at.z > 600 && t.at.z < 1000).map(t => ({ back: backOf(t), wide: t.size[0], deep: t.size[1], up: t.size[2], from: 0 })),
      ...job.surfaces.filter(s => s.type === 'countertop' && Math.abs(s.place.tiltDeg) < 1 && s.place.z > 600 && s.place.z < 1000).map(s => { const b = bounds([s.outline]), [x, y, z] = toRoom(s, [b.x0, b.y1], faceOf(job, s)); return { back: backOf({ at: { x, y, z }, turnDeg: s.place.turnDeg, size: [wide(b), b.y1 - b.y0, 1] }), wide: wide(b), deep: b.y1 - b.y0, up: 0, from: 0 }; })].filter(t => t.wide > 450).sort((a, b) => b.wide - a.wide);
    const free = (t: Thing) => !job.things.some(o => o.at.z + o.size[2] > t.at.z + 20 && o.at.z < t.at.z + t.size[2] && meets(grown(footOf(o, p.into), 20), footOf(t, p.into)) && o.kind !== 'hood' && o.kind !== 'wall-cabinets') && others.every(o => !meets(grown(o.foot, 60), footOf(t, p.into)));
    for (const [preset, ends] of [['bowl', [0.24, 0.76, 0.5]], ['vase', [0.9, 0.1]]] as const) {
      search: for (const t of tops) for (const e of ends) { const size = sizeOf(preset); if (t.deep < size[1] + 60 || t.wide < size[0] * 1.5) continue; const x = Math.max(size[0] / 2 + 20, Math.min(t.wide - size[0] / 2 - 20, t.wide * e)), one = onTop(preset, t.back, x, t.up, preset === 'bowl' ? (t.deep - size[1]) * 0.55 : 40, preset === 'vase' ? 0.8 : 1); if (free(one)) { put(one); break search; } }
    }
  }
}
const gap = (a: Box, b: Box): number => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.y0 - b.y1, b.y0 - a.y1));

/** Thickness of the counter over a basin that hangs under it (mm). */
const TOP = 28;
/** A place for a real toilet or basin that was chosen and is not drawn yet: along a free wall, out of the way and out of the picture’s sight lines. A basin stands on a plain
 *  cabinet that is on no list. Null where there is no room for it. */
function standFixture(job: Job, shell: Shell | null, kind: 'toilet' | 'basin', size: Thing['size'], hung: boolean): Thing[] | null {
  if (!shell) return null;
  const p = planOf(job, shell), named = (t: Thing, taken: Thing[]): Thing => ({ ...t, id: newId(t.name, [...job.things, ...taken].map(x => x.id)) });
  if (kind === 'toilet') { const spot = place(p, { width: Math.max(TOILET, size[0]), body: size[0], deep: size[1], high: size[2], before: BEFORE, overTile: true }, []); return spot && [named(against(p, spot, 'toilet', size, null), [])]; }
  const width = Math.max(inches(24), size[0] + inches(6)), deep = Math.max(inches(21), size[1] + inches(5)), low = hung ? inches(34) - TOP : Math.max(inches(20), inches(34) - size[2]), spot = place(p, { width, deep, high: inches(34), before: BEFORE, overTile: true }, []);
  if (!spot) return null;
  const cabinet = named({ ...against(p, spot, 'base-cabinets', [width, deep, low], null, { color: PRESETS.vanity.color }), name: UNDER }, []), back = backOf(cabinet), [x, y, z] = toRoom(back, [(width - size[0]) / 2, hung ? low - size[2] : low], deep - size[1] - inches(hung ? 2 : 1));
  const over = hung ? [named({ ...cabinet, name: COUNTER, kind: 'box', at: { ...cabinet.at, z: tidy(cabinet.at.z + low) }, size: [width, deep, TOP], color: '#efece6', finish: 'satin' }, [cabinet])] : [];
  return [{ ...cabinet }, ...over, named({ ...cabinet, name: 'Wash basin', kind: 'basin', at: { x: tidy(x), y: tidy(y), z: tidy(z) }, size, color: PRESETS.basin.color, finish: PRESETS.basin.finish }, [cabinet, ...over])];
}
export const standAtWall: Stand = (job, kind, size, under) => standFixture(job, shellOf(job), kind, size, under);
/** The job with its furniture as things of its own, which can be moved, changed and taken out one by one. */
export function keptFurniture(job: Job): Pick<Job, 'things' | 'room'> {
  const shell = shellOf(job), { furnished: _, ...room } = lookOf(job);
  return { things: shell ? withThings(job.things, furniture(job, shell)) : job.things, room };
}
