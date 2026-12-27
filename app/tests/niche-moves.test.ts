// A niche goes to another wall in one step, with its inside, sill, tile, trim and sealant.
import test from 'node:test';
import assert from 'node:assert/strict';
import { findings } from '../src/core/findings.ts';
import { fitIn, moveTo, readInside } from '../src/core/fitted.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { meetings } from '../src/core/sides.ts';
import { newField, startedJob } from '../src/core/starter.ts';
import { findSurface, toRoom } from '../src/core/surface.ts';
import { inWall } from '../server/tools.ts';

const shower = (turnDeg = 0): Job => { const b = buildShower({ ...newShower('in', 2), width: 1500, depth: 900, place: { x: 100, y: 50, z: 0, turnDeg } }), job = { ...startedJob('t', 'T', 'mm'), surfaces: b.surfaces }; return { ...job, layers: ['back', 'left', 'right'].map(w => ({ ...newField(`${w}-tile`, 'Tile', `shower-${w}-wall`), origin: [0, 37] as [number, number] })) }; };

test('a niche goes from the right wall to the left and the back, and back again', () => {
  for (const turn of [0, 90, 37]) {
    let job = fitIn(shower(turn), 'shower-right-wall', 'niche', [450, 1300], { width: 300, height: 400, depth: 90 }).job; const sill = job.surfaces.find(s => /sill/.test(s.name))!, stone = job.materials.filter(m => m.type === 'tile' || m.type === 'stone').at(-1)!;
    job = { ...job, layers: job.layers.map(l => l.surface === sill.id && l.type === 'field' ? { ...l, material: stone.id, joint: 3 } : l) };
    for (const to of ['shower-left-wall', 'shower-back-wall']) {
      const { job: next, opening } = moveTo(job, 'shower-right-wall', 'niche', to, { x: 200 }), wall = findSurface(next, to), o = wall.openings.find(x => x.id === opening)!, is = readInside(next, wall, o), was = findSurface(job, 'shower-right-wall');
      assert.ok(is && is !== 'other', `${to}, turned ${turn}`); assert.equal(is.ids.size, 5); assert.ok(Math.abs(is.depth - 90) < 0.1); assert.equal(findSurface(next, 'shower-right-wall').openings.length, 0);
      assert.ok(Math.abs(toRoom(wall, o.outline[0])[2] - toRoom(was, was.openings[0].outline[0])[2]) < 0.05, 'as high in the room'); assert.equal(bounds([o.outline]).x0, 200);
      assert.deepEqual(next.surfaces.map(s => s.id), job.surfaces.map(s => s.id)); assert.deepEqual(next.layers.find(l => l.surface === sill.id), job.layers.find(l => l.surface === sill.id), 'the sill keeps its stone');
      assert.equal(meetings(next).length, meetings(job).length); assert.deepEqual(readJob(writeJob(next)), next);
      const back = moveTo(next, to, opening, 'shower-right-wall', { x: 300 }).job; for (const s of job.surfaces) s.outline.forEach((p, i) => toRoom(findSurface(back, s.id), findSurface(back, s.id).outline[i]).forEach((v, k) => assert.ok(Math.abs(v - toRoom(s, p)[k]) < 0.1, s.id)));
    }
  }
});

test('through the tool it takes a new size on the way, with nothing new wrong; what cannot be is said', () => {
  const job = fitIn(shower(), 'shower-right-wall', 'niche', [450, 1300], { width: 300, height: 400, depth: 90 }).job, ask = (a: object) => inWall(job, { surface: 'shower-right-wall', opening: 'niche', ...a } as never);
  const r = ask({ to_wall: 'shower-left-wall', left: 300, up: 1100, height: 500 }); assert.match(r.said.join('\n'), /went from Shower right wall to Shower left wall/); assert.match(r.said.join('\n'), /500 mm high/);
  const wrong = (j: Job) => j.surfaces.flatMap(s => findings(j, s).wrong).length; assert.ok(wrong(r.job) <= wrong(job));
  assert.throws(() => ask({ to_wall: 'shower-left-wall' }), /Say where on/); assert.throws(() => ask({ to_wall: 'shower-left-wall', left: 800 }), /past the edge[^]*runs from/); assert.throws(() => ask({ to_wall: 'nowhere', left: 1 }), /There is no surface “nowhere”/); assert.throws(() => ask({ to_wall: 'shower-right-wall', left: 1 }), /in that wall already/); assert.throws(() => ask({ to_wall: 'shower-floor-back', left: 1 }), /no surface|plumb/);
});
