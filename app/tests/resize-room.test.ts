// A room with doorways, a tile base, a drain and machines gets another size. Whatever moves, everything is measured from the wall that stays, and doorway and gap in the base stay one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bounds, rect, type Point } from '../src/core/geometry.ts';
import { openProblems } from '../src/core/checks.ts';
import { doorsOf } from '../src/core/doorways.ts';
import { readJob, writeJob, type Job, type Surface, type Thing } from '../src/core/job.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { sidesOf } from '../src/core/sides.ts';
import { placeIn, standIn } from '../src/core/stand.ts';
import { buildSpace, newShape, type Hole } from '../src/core/spaces.ts';
import { newField, startedJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { backOf, cutHole, newThing } from '../src/core/things.ts';
import { inches } from '../src/core/units.ts';
import { baseGaps, isFoot, layBase } from '../src/core/wallBase.ts';
import { resizeSpace, spaceAt, type NewSize, type SpaceSize } from '../src/install/resize.ts';
import { translator } from '../src/install/spanish.ts';
import { checked } from '../server/say.ts';

const near = (a: number, b: number, what = '', off = 0.1) => assert.ok(Math.abs(a - b) <= off, `${what}: ${a / 25.4} in is not ${b / 25.4} in`);
const door = (wall: 'left' | 'front', across: number, width: number): Hole => ({ type: 'door', wall, across: inches(across), width: inches(width), up: 0, height: inches(40), depth: 0 }) as Hole;
const NAMES: Record<string, string> = { 'Door 1': 'Garage', 'Door 2': 'Kitchen' };
const thing = (job: Job, preset: Parameters<typeof newThing>[1], id: string, x: number, y: number, turnDeg: number, size?: [number, number, number]): Thing => { const t = newThing(job, preset); return { ...t, id, name: id, at: { x: inches(x), y: inches(y), z: 0 }, turnDeg, size: size ? size.map(inches) as Thing['size'] : t.size }; };
/** The mudroom of the trial, 86 x 126 in, its front left corner at 0, 0: a door in the front, one in the left wall 47 in from the back, washer and dryer at the right wall from the back on, a drain. */
function mudroom(turnDeg = 0, more: (job: Job) => Job = j => j, walls?: { height: number }): Job {
  const shape = { ...newShape('room', 'in'), width: inches(86), depth: inches(126), height: inches(walls?.height ?? 48), walls: { back: !!walls, left: !!walls, right: !!walls, front: !!walls }, holes: [door('front', 25, 36), door('left', 47, 32)] }, made = buildSpace({ name: 'Mudroom', place: { x: 0, y: inches(126), z: 0, turnDeg: 0 }, shape: shape as never }); assert.deepEqual(made.problems, []);
  const start = startedJob('t', 'T', 'in'), floor = made.surfaces.find(s => s.type === 'floor')!; const [x0, y0] = toRoom(floor, [bounds([floor.outline]).x0, bounds([floor.outline]).y0]);
  const surfaces = made.surfaces.map(s => ({ ...s, openings: s.openings.map(o => ({ ...o, name: NAMES[o.name] ?? o.name })), edges: s.edges.map(e => ({ ...e, ...e.doors ? { doors: e.doors.map(d => ({ ...d, name: NAMES[d.name] })) } : {} })), place: { ...s.place, x: s.place.x - x0, y: s.place.y - y0 } })).map(s => s.type !== 'floor' ? s : { ...s, openings: [...s.openings, { id: 'drain', name: 'Floor drain', type: 'drain' as const, outline: rect(bounds([s.outline]).x0 + inches(41), bounds([s.outline]).y0 + inches(109), inches(4), inches(4)) } as Surface['openings'][number]] });
  let job: Job = { ...start, surfaces, layers: surfaces.map(s => newField(`f-${s.id}`, 'Tile', s.id)) }; const tile = job.materials.find(m => m.id === (job.layers[0] as { material: string }).material)!;
  job = layBase(job, { floor: floor.id, tile, high: inches(3) }).job;
  job = { ...job, things: [thing(job, 'washer', 'washer', 85, 124, -90), thing(job, 'dryer', 'dryer', 85, 96, -90)] }; job = more(job);
  if (turnDeg) { const c = [1, 0, -1, 0][turnDeg / 90], s = [0, 1, 0, -1][turnDeg / 90], at = <P extends { x: number; y: number }>(p: P): P => ({ ...p, x: p.x * c - p.y * s, y: p.x * s + p.y * c }); job = { ...job, surfaces: job.surfaces.map(x => ({ ...x, place: { ...at(x.place), turnDeg: (x.place.turnDeg + turnDeg) % 360 } })), things: job.things.map(t => ({ ...t, at: at(t.at), turnDeg: t.turnDeg + turnDeg })) }; }
  return readJob(writeJob(job));
}
const floorOf = (j: Job) => j.surfaces.find(s => s.type === 'floor')!, room = (j: Job) => spaceAt(j, floorOf(j).id) as SpaceSize, resized = (j: Job, want: NewSize) => resizeSpace(j, floorOf(j).id, want);
/** Seen from over the floor as it was drawn first: where things are from its fixed corner. */
const back = (turnDeg: number, p: number[]): Point => { const c = [1, 0, -1, 0][turnDeg / 90], s = [0, 1, 0, -1][turnDeg / 90]; return [p[0] * c + p[1] * s, -p[0] * s + p[1] * c]; };
function places(j: Job, turnDeg = 0) {
  const f = floorOf(j), at = (s: Surface, r: Point[]) => bounds([r.map(p => back(turnDeg, toRoom(s, p)))]), out: Record<string, ReturnType<typeof bounds>> = {};
  out.floor = at(f, f.outline); for (const o of f.openings) out[o.id] = at(f, o.outline);
  for (const { side, door: d } of doorsOf(f)) out[d.name] = at(f, [d.from, d.from + d.width].map((n): Point => [side.a[0] + (side.b[0] - side.a[0]) * n / side.length, side.a[1] + (side.b[1] - side.a[1]) * n / side.length]));
  for (const s of j.surfaces) if (s.type === 'wall') for (const o of s.openings) out[`gap ${o.name}`] = at(s, o.outline);
  for (const t of j.things) { const b = backOf(t); out[t.id] = bounds([[0, t.size[0]].flatMap(x => [0, t.size[1]].map(y => back(turnDeg, toRoom(b, [x, 0], y))))]); }
  return out;
}
const one = (j: Job, turn: number, words: string) => { const p = places(j, turn), doors = Object.keys(p).filter(k => `gap ${k}` in p); assert.equal(doors.length, 2, words); for (const d of doors) for (const k of ['x0', 'x1', 'y0', 'y1'] as const) near(p[`gap ${d}`][k], p[d][k], `${words}, ${d} ${k}`); assert.deepEqual(j.surfaces.flatMap(s => baseGaps(j, s)), [], words); };

test('every side of a mudroom with a base, whichever moves, in and out, however it is turned', () => {
  for (const walls of [undefined, { height: 48 }]) for (const turn of [0, 90, 180, 270]) {
    const job = mudroom(turn, j => j, walls), was = places(job, turn), words = `turned ${turn}${walls ? ', tiled' : ''}`; one(job, turn, words); near(room(job).depth, inches(126), words); near(room(job).width, inches(86), words);
    for (const by of [4, 16, -4]) for (const side of ['front', 'back', 'left', 'right'] as const) {
      const d = inches(by), deep = side === 'front' || side === 'back', made = resized(job, deep ? { depth: inches(126) + d, moves: { depth: side } } : { width: inches(86) + d, moves: { width: side } }), now = places(made.job, turn), w = `${words}, ${side} by ${by}`; one(made.job, turn, w);
      const [k0, k1, sign] = deep ? ['y0', 'y1', side === 'back' ? 1 : -1] as const : ['x0', 'x1', side === 'right' ? 1 : -1] as const; near(now.floor[sign > 0 ? k1 : k0], was.floor[sign > 0 ? k1 : k0] + sign * d, w); near(now.floor[sign > 0 ? k0 : k1], was.floor[sign > 0 ? k0 : k1], w);
      const goes = side === 'back' || side === 'right' ? ['washer', 'dryer'] : []; goes.push(side === 'front' ? 'Garage' : side === 'left' ? 'Kitchen' : '');
      for (const id of ['washer', 'dryer', 'drain', 'Garage', 'Kitchen']) near(now[id][k0], was[id][k0] + (goes.includes(id) ? sign * d : 0), `${w}, ${id}`);
      assert.doesNotMatch(made.notes.join(' '), /NOT DECIDED/, w); assert.deepEqual(readJob(writeJob(made.job)), made.job, w);
    }
  }
});

test('the front moves when nobody says, and the answer names where everything is', () => {
  const job = mudroom(), { job: next, notes } = resized(job, { depth: inches(130) }); near(places(next).floor.y0, -inches(4)); assert.match(notes[0], /^The front side moved out by 4 in, and the back side stayed\. All of it keeps its distance from the back side: Kitchen 47 in, Floor drain 15 in to its middle, washer 2 in, dryer 30 in\.$/);
  const other = resized(job, { depth: inches(130), moves: { depth: 'back' } }); assert.match(other.notes[0], /With the back side went what stands there: washer, dryer\. The rest keeps its distance from the front side: Kitchen 47 in, Floor drain 111 in/);
  // Both at once, and there and back again.
  const both = resized(job, { width: inches(90), depth: inches(120), moves: { width: 'left', depth: 'back' } }).job; one(both, 0, 'both'); const again = places(resized(both, { width: inches(86), depth: inches(126), moves: { width: 'left', depth: 'back' } }).job), was = places(job); for (const k of Object.keys(was)) for (const n of ['x0', 'y0', 'x1', 'y1'] as const) near(again[k][n], was[k][n], `${k} ${n}`);
  assert.deepEqual(room(job).can, ['width', 'depth']); assert.throws(() => resized(job, { height: inches(60) }), /wall_base/);
});

test('base without a back wall still knows its back', () => {
  const job = mudroom(), at = job.surfaces.find(s => /back$/.test(s.name))!, less: Job = { ...job, surfaces: job.surfaces.filter(s => s !== at), layers: job.layers.filter(l => l.surface !== at.id) }, made = resized(less, { depth: inches(130) }); near(room(less).depth, inches(126)); near(places(made.job).floor.y0, -inches(4)); one(made.job, 0, 'no back');
});

test('a row from wall to wall, and what runs into something, is named', () => {
  const job = mudroom(0, j => ({ ...j, things: [...j.things, thing(j, 'base-cabinets', 'cabinets', 85, 68, -90, [66, 24, 34])] })), out = resized(job, { depth: inches(130), moves: { depth: 'back' } }), said = out.notes.join('\n'), now = places(out.job);
  assert.match(said, /NOT DECIDED: washer and dryer stood side by side in a row that reaches both the back and the front side\. washer went with the back side and dryer stayed; 5 in are now open between them\. washer is 101 in from the front side, dryer is 69 in from the front side: move one of them/); near(now.dryer.y1, inches(96)); near(now.washer.y1, inches(128));
  assert.match(resized(job, { depth: inches(120), moves: { depth: 'back' } }).notes.join('\n'), /they now stand 5 in into each other/);
  // Alone before the wall: moved into a doorway, it says so. A door that no longer fits stops it.
  const plant = mudroom(0, j => ({ ...j, surfaces: j.surfaces.map(s => ({ ...s, openings: s.openings.filter(o => o.type !== 'drain') })), things: [thing(j, 'plant', 'plant', 2, 126, 0, [12, 12, 30])] })); assert.match(resized(plant, { depth: inches(90), moves: { depth: 'back' } }).notes.join('\n'), /plant now stands in front of Kitchen\. plant is 78 in from the front side: move it/);
  assert.throws(() => resized(job, { depth: inches(70), moves: { depth: 'back' } }), /no longer fits/); assert.throws(() => resized(job, { width: inches(50) }), /no longer fits/);
});

test('the hole of a fixture goes with it, a baseboard gets longer, and the door leaf stays in its doorway', () => {
  const job = mudroom(0, j => {
    const wall = j.surfaces.find(s => /right wall$/.test(s.name))!, valve = { ...newThing(j, 'shower-valve', wall), id: 'valve', name: 'valve' }, by = inches(80) - valve.at.y, at = { ...valve, at: { ...valve.at, y: valve.at.y + by } }, next = { ...j, things: [...j.things, at, thing(j, 'baseboard', 'board', 0, 0, 90, [126, 0.625, 5.5]), thing(j, 'door', 'leaf', 0, 47, 90, [32, 0.75, 80])] }; return { ...next, surfaces: cutHole(next, at) };
  }, { height: 48 }), out = resized(job, { depth: inches(130), moves: { depth: 'back' } }).job, a = places(job), b = places(out), hole = (j: Job) => { const s = j.surfaces.find(x => x.openings.some(o => o.id === 'for-valve'))!, r = bounds([s.openings.find(o => o.id === 'for-valve')!.outline.map((p): Point => [toRoom(s, p)[1], 0])]); return (r.x0 + r.x1) / 2; };
  near(b.leaf.y0, a.leaf.y0, 'leaf'); near(b.board.y0, 0, 'board'); near(b.board.y1, inches(130), 'board'); const went = b.valve.y0 - a.valve.y0; near(hole(out) - hole(job), went, 'hole'); near(went, a.valve.y1 > a.dryer.y0 - inches(6) ? inches(4) : 0, 'valve');
});

test('a shower that stands in the room stays with all that is in it, and is named', () => {
  const room = buildSpace({ name: 'Bathroom', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('room', 'in'), width: 3000, depth: 2500, height: 1200, walls: { back: true, left: true, right: true, front: true } } as never }), floor = room.surfaces.find(s => s.type === 'floor')!, start: Job = { ...startedJob('t', 'T', 'in'), surfaces: room.surfaces, layers: [] };
  const shape = { ...newShower('in', 2), kind: 'shower' as const, width: 1500, depth: 900, height: 2400 }, stand = { floor: floor.id, wall: 'back' as const, across: 0 }, at = placeIn(start, stand, shape); assert.equal(at.problem, null); const b = buildShower({ ...shape, place: at.place! }, start.surfaces.map(s => s.id)), made = standIn(start, stand, shape, at.place!, b.surfaces, false); assert.deepEqual(made.problems, []);
  const bare: Job = { ...start, surfaces: made.surfaces }, valve = { ...newThing(bare, 'shower-valve', bare.surfaces.find(s => /^Shower back wall$/.test(s.name))), id: 'valve' }, job = readJob(writeJob({ ...bare, things: [valve] })), out = resizeSpace(job, 'Bathroom', { depth: 2700, moves: { depth: 'back' } });
  assert.deepEqual(out.job.things, job.things); for (const s of job.surfaces.filter(s => /^Shower/.test(s.name))) assert.deepEqual(out.job.surfaces.find(x => x.id === s.id), s); assert.match(out.notes.join('\n'), /NOT DECIDED: Shower stands at the back side and stayed as it is/);
  const front = resizeSpace(job, 'Bathroom', { depth: 2700 }); assert.deepEqual(front.job.things, job.things); assert.doesNotMatch(front.notes.join('\n'), /NOT DECIDED|no longer touch/);
});

test('check_job says when doorway and gap do not coincide, and the call that mends it', () => {
  const job = mudroom(), floor = floorOf(job), shift = (s: Surface): Surface => ({ ...s, edges: s.edges.map(e => ({ ...e, ...e.doors ? { doors: e.doors.map(d => d.name === 'Kitchen' ? { ...d, from: d.from + inches(4) } : d) } : {} })) }), off: Job = { ...job, surfaces: job.surfaces.map(s => s === floor ? shift(s) : s) };
  assert.deepEqual(baseGaps(job, floor), []); assert.doesNotMatch(checked(job), /coincide|WHAT TO DO: wall_base/);
  const [found, ...more] = baseGaps(off, floorOf(off)); assert.equal(more.length, 0); assert.match(found.text, /^Kitchen: the doorway in the floor and the gap in the tile base of Mudroom base, left do not coincide\..* so base runs across 4 in of the doorway\. Lay the base again/); assert.ok(openProblems(off, floorOf(off), null, []).includes(found.text));
  const said = checked(off), call = JSON.parse(/WHAT TO DO: wall_base with (\{.*?\}): it lays/.exec(said)![1]); assert.deepEqual(call, { floor: floor.id, tile: job.layers.find(isFoot)!.material, height: '3 in' });
  const mended = layBase(off, { floor: call.floor, tile: off.materials.find(m => m.id === call.tile)!, high: inches(3) }).job; assert.deepEqual(baseGaps(mended, floorOf(mended)), []); assert.equal(mended.surfaces.length, off.surfaces.length);
  const none: Job = { ...job, surfaces: job.surfaces.map(s => s === floor ? { ...s, edges: s.edges.map(({ doors: _, ...e }) => e) } : s) }; assert.equal(baseGaps(none, floorOf(none)).length, 2); assert.match(baseGaps(none, floorOf(none))[0].text, /the floor has no doorway there/);
  // A side without base is left without when it is laid again.
  const tile = off.materials.find(m => m.id === call.tile)!, some = layBase(off, { floor: floor.id, tile, high: inches(3), without: ['back'] }).job, worse: Job = { ...some, surfaces: some.surfaces.map(s => s.type === 'floor' ? shift(s) : s) }; assert.match(checked(worse), /wall_base with \{[^}]*"without":\["back"\]\}/); assert.equal(sidesOf(floor).length > 3, true);
});

test('the installer reads all of it in Spanish', () => {
  const job = mudroom(), off = (o: Surface['openings'][number]) => o.type === 'door', all: string[] = [];
  const cases: Job[] = [
    // The gap has moved, the gap is gone, and the floor has lost its doorways.
    { ...job, surfaces: job.surfaces.map(s => s.type !== 'wall' ? s : { ...s, openings: s.openings.map(o => off(o) ? { ...o, outline: o.outline.map(([x, y]): Point => [x + 100, y]) } : o) }) },
    { ...job, surfaces: job.surfaces.map(s => s.type !== 'wall' ? s : { ...s, openings: s.openings.filter(o => !off(o)) }) },
    { ...job, surfaces: job.surfaces.map(s => s.type !== 'floor' ? s : { ...s, edges: s.edges.map(e => ({ ...e, doors: [] })) }) }];
  for (const j of [...cases, { ...cases[0], layers: [...job.layers, ...job.surfaces.filter(s => s.type === 'wall').map(s => newField(`more-${s.id}`, 'Tile', s.id))] }, { ...cases[1], layers: [...job.layers, ...job.surfaces.filter(s => s.type === 'wall').map(s => newField(`more-${s.id}`, 'Tile', s.id))] }]) {
    const texts = j.surfaces.flatMap(s => baseGaps(j, s)).map(x => x.text), t = translator(j); assert.ok(texts.length > 0); all.push(...texts.map(t)); assert.deepEqual([...t.left], []);
  }
  for (const words of [/no coinciden/, /cruza este vano sin dejar hueco/, /el piso no tiene vano ahí/, /Ponga la puerta en la pared/, /Recorte ahí la puerta/]) assert.match(all.join('\n'), words);
});
