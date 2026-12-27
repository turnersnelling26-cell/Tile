// A space that is drawn already gets another size. The measure is the same space built at that size from the start: every corner has to come out where it lies there.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job, type Surface } from '../src/core/job.ts';
import { buildShower, newShower, type Shower } from '../src/core/shower.ts';
import { meetings } from '../src/core/sides.ts';
import { buildSpace, newShape } from '../src/core/spaces.ts';
import { standIn, placeIn } from '../src/core/stand.ts';
import { newField, startedJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { cutHole, newThing } from '../src/core/things.ts';
import { inches } from '../src/core/units.ts';
import { resizeSpace, spaceAt, spacesIn, type SpaceSize } from '../src/install/resize.ts';

const near = (a: number, b: number, off: number, what = '') => assert.ok(Math.abs(a - b) <= off, `${what}: ${a} is not ${b}`);
const jobOf = (surfaces: Surface[]): Job => { const job = startedJob('t', 'T', 'in'); return readJob(writeJob({ ...job, surfaces, layers: surfaces.filter(s => s.type !== 'other').map(s => newField(`f-${s.id}`, 'Tile', s.id)) })); };
const base: Shower = { ...newShower('in', 2), width: inches(60), depth: inches(36), height: inches(96), curb: { height: inches(4.5), width: inches(4.5) } };
const point = (s: Shower): Shower => ({ ...s, drain: { type: 'point', fromLeft: s.width / 2, fromBack: s.depth / 2, size: inches(4) } }), linear = (s: Shower, along: 'back' | 'front' | 'left' | 'right'): Shower => ({ ...s, drain: { type: 'linear', along, length: along === 'back' || along === 'front' ? s.width : s.depth, width: 65 } });
const built = (s: Shower) => { const b = buildShower(s); assert.deepEqual(b.problems, []); return b.surfaces; };
/** Every corner and opening where it is in the other, whichever way they were made. */
function alike(got: Surface[], want: Surface[], off: number, words: string) {
  assert.deepEqual(got.map(s => s.id), want.map(s => s.id));
  got.forEach((s, k) => { const w = want[k]; assert.equal(s.outline.length, w.outline.length, `${words} ${s.id}`); s.outline.forEach((p, i) => toRoom(s, p).forEach((v, n) => near(v, toRoom(w, w.outline[i])[n], off, `${words}, ${s.id} corner ${i}, ${'xyz'[n]}`)));
    s.openings.forEach((o, i) => o.outline.forEach((p, j) => toRoom(s, p).forEach((v, n) => near(v, toRoom(w, w.openings[i].outline[j])[n], off, `${words}, ${s.id}/${o.id}`)))); });
}

test('a shower made shallower, wider and higher is the shower built at that size', () => {
  const kinds: [string, (s: Shower) => Shower][] = [['drain in the middle', point], ...(['back', 'front', 'left', 'right'] as const).map((a): [string, (s: Shower) => Shower] => [`drain along ${a}`, s => linear(s, a)]), ['no curb', s => ({ ...linear(s, 'back'), curb: null })],
    ['curb round the right', s => ({ ...point(s), walls: { back: true, left: true, right: false }, curb: { ...s.curb!, round: { right: true } } })], ['bench at the right', s => ({ ...linear({ ...s, bench: { along: 'right', depth: 300, height: 450 } }, 'left') })]];
  const sizes: [string, Partial<Shower>][] = [['shallower', { depth: inches(31.5) }], ['wider', { width: inches(72) }], ['narrower', { width: inches(48) }], ['deeper', { depth: inches(48) }], ['lower', { height: inches(84) }], ['all three', { width: inches(66), depth: inches(42), height: inches(90) }]];
  for (const [kind, make] of kinds) for (const turnDeg of [0, 90, -90, 180, 37]) for (const [size, to] of sizes) {
    const place = { x: 500, y: -200, z: 20, turnDeg }, job = jobOf(built({ ...make(base), place })), want = built({ ...make({ ...base, ...to }), place }), words = `${kind}, turned ${turnDeg}, ${size}`;
    const { job: next, space } = resizeSpace(job, job.surfaces[0].id, { width: to.width, depth: to.depth, height: to.height });
    alike(next.surfaces, want, 0.12, words); near(space.width, to.width ?? base.width, 0.1, words); near(space.depth, to.depth ?? base.depth, 0.1, words);
    assert.equal(meetings(next).length, meetings(job).length, words); assert.deepEqual(readJob(writeJob(next)), next, words);
  }
});

test('the sizes of a space are read off the drawing, and the curb counts when asked', () => {
  const job = jobOf(built(point(base))), s = spaceAt(job, 'Shower') as SpaceSize; near(s.width, inches(60), 0.1); near(s.depth, inches(36), 0.1); near(s.height, inches(96), 0.1); near(s.curb, inches(4.5), 0.1); assert.deepEqual(s.can, ['width', 'depth', 'height']); assert.equal(spacesIn(job).length, 1);
  const { space } = resizeSpace(job, 'shower', { depthWithCurb: inches(36) }); near(space.depth, inches(31.5), 0.1); near(space.depth + space.curb, inches(36), 0.1);
  assert.equal(resizeSpace(job, 'Shower', { width: s.width }).changed.length, 0);
  // The other sides can move instead: the drain stays in the middle, the right wall and the entrance where they were.
  const other = resizeSpace(job, 'Shower', { width: inches(66), depth: inches(40), moves: { width: 'left', depth: 'back' } }).job, at = (j: Job, id: string) => toRoom(j.surfaces.find(x => x.id === id)!, [0, 0]);
  near(at(other, 'shower-right-wall')[0], at(job, 'shower-right-wall')[0], 0.05); near(at(other, 'shower-curb-outside')[1], at(job, 'shower-curb-outside')[1], 0.05); near(at(other, 'shower-left-wall')[0], at(job, 'shower-left-wall')[0] - inches(6), 0.05); near(at(other, 'shower-drain')[0], at(job, 'shower-drain')[0] - inches(3), 0.05);
});

test('what is refused says why, and leaves the job alone', () => {
  const job = jobOf(built({ ...point(base), niches: [{ wall: 'left', across: 200, up: 1100, width: 300, height: 300, depth: 90 }] })), no = (want: Parameters<typeof resizeSpace>[2], says: RegExp, from = job) => assert.throws(() => resizeSpace(from, 'Shower', want), says);
  no({ depth: 50 }, /too small/); no({ depth: 800, depthWithCurb: 900 }, /not both/); no({ depth: inches(14) }, /no longer fits[^]*left wall/i); no({ depthWithCurb: 900 }, /no curb/, jobOf(built({ ...linear(base, 'back'), curb: null })));
  const neo = jobOf(built({ ...point(base), walls: { back: true, left: true, right: false }, width: 1000, depth: 1000, angled: { side: 400, front: 400 }, drain: { type: 'point', fromLeft: 400, fromBack: 400, size: 100 } })); no({ width: 1100 }, /slant/, neo);
  assert.throws(() => resizeSpace(job, 'nothing', { width: 900 }), /not part of a whole space/);
});

test('niche, fittings and a drawing in the middle go along or stay, as they should', () => {
  let job = jobOf(built({ ...point(base), niches: [{ wall: 'right', across: 200, up: 1100, width: 300, height: 300, depth: 90 }] })); const wall = (j: Job, id: string) => j.surfaces.find(s => s.id === id)!;
  const valve = { ...newThing(job, 'shower-valve', wall(job, 'shower-right-wall')), id: 'valve' }; job = { ...job, things: [valve] }; job = { ...job, surfaces: cutHole(job, valve) };
  const size = (j: Job, id: string) => { const b = bounds([wall(j, id).outline]); return [b.x1 - b.x0, b.y1 - b.y0]; }, inside = job.surfaces.filter(s => /niche/.test(s.id)).map(s => s.id); assert.ok(inside.length > 3);
  const wide = resizeSpace(job, 'Shower', { width: inches(66) }).job; near(wide.things[0].at.x, valve.at.x + inches(6), 0.05); for (const id of inside) { size(wide, id).forEach((v, i) => near(v, size(job, id)[i], 0.05)); near(wall(wide, id).place.x, wall(job, id).place.x + inches(6), 0.05); }
  const made = resizeSpace(job, 'Shower', { depth: inches(33) }); near(made.job.things[0].at.y, valve.at.y, 0.01); assert.match(made.notes.join(), /stayed where it was/); for (const id of inside) assert.deepEqual(wall(made.job, id), wall(job, id));
});

test('a tub and a room, also standing in one another', () => {
  for (const kind of ['tub', 'room'] as const) {
    const shape = { ...newShape(kind, 'in') } as Extract<ReturnType<typeof newShape>, { kind: typeof kind }>, make = (w: number, d: number, h: number) => buildSpace({ name: 'Bath', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...shape, width: w, depth: d, height: h, walls: { back: true, left: true, right: true, front: false } } as never });
    const from = make(1600, 1400, 2200), want = make(1700, 1300, 2100); assert.deepEqual(from.problems, []); const got = resizeSpace(jobOf(from.surfaces), from.surfaces[0].id, { width: 1700, depth: 1300, height: 2100 });
    alike(got.job.surfaces, want.surfaces, 0.12, kind);
  }
  // A shower in the left corner of a bathroom: the floor and the back wall of the room follow its open side wall and its curb.
  const room = (w: number, d: number): Job => {
    const r = buildSpace({ name: 'Bathroom', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('room', 'in'), width: 3000, depth: 2500, height: 1200, walls: { back: true, left: true, right: true, front: true } } as never }); assert.deepEqual(r.problems, []);
    const job = jobOf(r.surfaces), floor = job.surfaces.find(s => s.type === 'floor')!, shape = { ...point({ ...base, width: w, depth: d }), kind: 'shower' as const }, stand = { floor: floor.id, wall: 'back' as const, across: 0 }, at = placeIn(job, stand, shape); assert.equal(at.problem, null);
    const b = buildShower({ ...shape, place: at.place! }, job.surfaces.map(s => s.id)), made = standIn(job, stand, shape, at.place!, b.surfaces, false); assert.deepEqual(made.problems, []); return { ...job, surfaces: made.surfaces, layers: [] };
  };
  const start = room(1500, 900), next = resizeSpace(start, 'Shower', { width: 1600, depth: 1000 }).job; alike(next.surfaces, room(1600, 1000).surfaces, 0.15, 'in a room');
});

test('the shower of the first trial: “the 3 feet includes the curb”', () => {
  const job = readJob(readFileSync(new URL('../samples/hill-country-shower.json', import.meta.url), 'utf8')), s = spacesIn(job)[0]; assert.ok(s);
  const { job: next, space } = resizeSpace(job, s.name, { depth: s.depth - 50 }); near(space.depth, s.depth - 50, 0.1); assert.equal(meetings(next).length, meetings(job).length); assert.equal(next.layers.length, job.layers.length);
});
