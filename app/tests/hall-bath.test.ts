// Faults an LLM met when it built a hall bath with a shower at the end and a tiled wainscot round the rest: trim over a door, the thermostat at the shower, a door as low as
// the tile, a toilet before the door, mosaic laid in brick bond with spacers, wainscot left out of the designs, and walls that moved when the curb was tiled.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bounds } from '../src/core/geometry.ts';
import { startWall } from '../src/core/heat.ts';
import { inDoorway } from '../src/core/inWay.ts';
import { readJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { spacedLayers } from '../src/core/spacing.ts';
import { buildSpace, newShape, type Room } from '../src/core/spaces.ts';
import { workIn } from '../src/core/price.ts';
import { lengthOf, sideIs, sidesOf, withEdge } from '../src/core/sides.ts';
import { newField, newJob } from '../src/core/starter.ts';
import { placesOf } from '../src/core/suggest.ts';
import { toRoom } from '../src/core/surface.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { newThing } from '../src/core/things.ts';
import { inches } from '../src/core/units.ts';
import { usualPattern } from '../src/core/wear.ts';
import { layTile } from '../server/tools.ts';
import { buildScene } from '../src/view/scene.ts';
import { doorRing, shellOf } from '../src/view/shell.ts';
import { furniture } from '../src/view/stage.ts';
const sample = (name: string): Job => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));

/** 5 x 8 ft, tile 42 in up on every wall, a 30 in door 15 in from the left in the front wall. */
function bath(high = 42): Job {
  const job = newJob('j', 'Hall bath', 'in'), shape = { ...newShape('room', 'in') as Room, width: inches(60), depth: inches(96), height: inches(high), walls: { back: true, left: true, right: true, front: true }, holes: [{ wall: 'front' as const, type: 'door' as const, across: inches(15), up: 0, width: inches(30), height: inches(80), depth: 0 }] };
  job.surfaces = buildSpace({ name: 'Bath', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape }).surfaces; job.layers = job.surfaces.map(s => newField(`t-${s.id}`, 'Tile', s.id)); return job;
}
const front = (job: Job) => job.surfaces.find(s => s.type === 'wall' && s.openings.some(o => o.type === 'door'))!, floorOf = (job: Job) => job.surfaces.find(s => s.type === 'floor')!;

test('trim along the top of a wainscot is not counted across the door', () => {
  const job = bath(), wall = front(job), top = sidesOf(wall).find(x => !x.opening && sideIs(x, 'top'))!; assert.ok(Math.abs(lengthOf(top) - inches(30)) < 0.1, `${lengthOf(top)}`);
  const strip = { ...job.materials.find(m => m.type === 'grout')!, id: 'cap', name: 'Cap', type: 'strip' as const, size: [inches(96), inches(1), 0] as never }, done: Job = { ...job, materials: [...job.materials, strip as never], surfaces: job.surfaces.map(s => s === wall ? { ...s, edges: withEdge(top, { strips: ['cap'], free: true }) } : s) };
  assert.ok(Math.abs(workIn(done).trim - inches(30)) < 0.1); assert.ok(Math.abs(jobTakeoff(done).items.find(i => i.material.id === 'cap')!.used - inches(30)) < 0.1);
  const lintel = sidesOf(wall).find(x => x.opening && sideIs(x, 'top'))!; assert.ok(lengthOf(lintel) < 1, 'the top of the door is no edge of the tile');
  const back = job.surfaces.find(s => s.type === 'wall' && !s.openings.length)!; for (const x of sidesOf(back)) assert.equal(lengthOf(x), x.length);
});

test('the door is as high as a door, the wall over the wainscot is cut for it, and nothing stands before it', () => {
  const job = bath(), wall = front(job), door = wall.openings[0], ring = bounds([doorRing(wall, door)]); assert.ok(ring.y1 > 2000); assert.ok(bounds([door.outline]).y1 < 1100);
  const paint = shellOf(job)!.beside.get(wall.id)!; assert.ok(paint.length); assert.ok(!paint.some(p => { const b = bounds([p.outer]); return p.outer.length === 4 && b.x0 < ring.x0 && b.x1 > ring.x1 && b.y0 < 1500; }), 'no paint across the door');
  const names: string[] = []; buildScene(job).scene.traverse(o => { if (o.name.startsWith(`${wall.id}/opening-`)) names.push(o.name); }); assert.ok(names.some(n => n.endsWith('/casing')) && names.some(n => n.endsWith('/handles')), names.join());
  const toilet = furniture(job, shellOf(job)!).find(t => t.kind === 'toilet'); assert.ok(toilet); assert.deepEqual(inDoorway({ ...job, things: [toilet] }), []);
});

test('a toilet drawn in the doorway is named, one beside it is not', () => {
  const job = bath(), floor = floorOf(job), t = newThing(job, 'toilet', floor), [x, y] = toRoom(floor, [inches(20), inches(28)]); const at = { ...t, at: { x, y, z: 0 }, turnDeg: 0 };
  assert.match(inDoorway({ ...job, things: [at] })[0]?.text ?? '', /stands in the way of .*doorway/); assert.deepEqual(inDoorway({ ...job, things: [{ ...at, at: { x, y: y + inches(40), z: 0 } }] }), []);
});

test('the thermostat never starts at the curb of a shower, nor in a doorway', () => {
  const job = bath(), floor = floorOf(job), b = bounds([floor.outline]), hung = startWall(job, floor, []), side = sidesOf(floor).find(x => x.side === hung.side)!; assert.ok(!sideIs(side, 'front') || hung.along < 300 || hung.along > inches(45));
  // The back wall gone, and a curb 4 in high in its place; cabinets along both long walls.
  const back = job.surfaces.find(s => s.type === 'wall' && !s.openings.length && Math.abs(toRoom(s, [0, 0])[1] - toRoom(floor, [0, b.y1])[1]) < 5 && Math.abs(s.place.turnDeg) < 1)!, curbed: Job = { ...job, surfaces: job.surfaces.map(s => s === back ? { ...s, type: 'other' as const, wet: false, name: 'Curb, outside', outline: [[0, 0], [inches(60), 0], [inches(60), inches(4)], [0, inches(4)]] } : s) };
  const zones = [0, 1].map(i => ({ name: 'Vanity', kind: 'cabinet' as const, clear: [] as never, shape: [[b.x0 + i * inches(40), b.y0 + inches(20)], [b.x0 + i * inches(40) + inches(20), b.y0 + inches(20)], [b.x0 + i * inches(40) + inches(20), b.y0 + inches(76)], [b.x0 + i * inches(40), b.y0 + inches(76)]] as [number, number][] }));
  const now = startWall(curbed, floor, zones); assert.ok(!sideIs(sidesOf(floor).find(x => x.side === now.side)!, 'back'), 'not on the curb');
});

test('square mosaic on sheets lies in line and takes no spacers; a brick joint sheet keeps its brick bond', () => {
  const job = bath(), base = job.materials.find(m => m.id === 'white-gloss-3x6')!, sheet = { ...base, id: 'mosaic', name: 'Marble, straight joint mosaic, 2 x 2', size: [50.8, 50.8] as [number, number], pack: { ...base.pack, kind: 'sheet' as const } };
  assert.equal(usualPattern(sheet), 'grid'); assert.equal(usualPattern({ ...sheet, name: 'Brick joint mosaic, 2 x 4' }), 'running-bond'); assert.equal(usualPattern(base), 'running-bond');
  const floor = floorOf(job), one: Job = { ...job, surfaces: [floor], materials: [...job.materials, sheet], layers: [{ ...newField('m', 'Mosaic', floor.id, 'mosaic'), pattern: { type: 'grid' } }] }; const [l] = spacedLayers(one); assert.equal(l.meets, 0); assert.match(l.not ?? '', /sheets/);
});

test('designs are for the wainscot as well, but not for tall walls that get paint', () => {
  const bare = (high: number): Job => ({ ...bath(high), layers: [] }); assert.equal(placesOf(bare(42)).places.walls?.length, 4); assert.equal(placesOf(bare(96)).places.walls, undefined);
});

test('tiling the curb afterwards moves no wall that is laid already', () => {
  const was = sample('hill-country-shower'), tile = 'white-gloss-3x6', walls = was.surfaces.filter(s => s.type === 'wall').map(s => s.id), curb = was.surfaces.filter(s => /curb/.test(s.id)).map(s => s.id); assert.ok(walls.length > 1 && curb.length > 1);
  const start: Job = { ...was, materials: was.materials.some(m => m.id === tile) ? was.materials : [...was.materials, newJob('x', 'X', 'in').materials.find(m => m.id === tile)!], layers: [] }, grout = start.materials.find(m => m.type === 'grout')!.id;
  let job = layTile(start, { surfaces: walls, tile, grout } as never).job; job = { ...job, layers: job.layers.map(l => ({ ...l, origin: [(l as FieldLayer).origin[0], (l as FieldLayer).origin[1] + 11] }) as FieldLayer) }; // settled by hand
  const after = layTile(job, { surfaces: curb, tile, grout } as never).job; for (const l of job.layers) assert.deepEqual((after.layers.find(x => x.id === l.id) as FieldLayer).origin, (l as FieldLayer).origin, l.surface); assert.equal(after.layers.length, walls.length + curb.length);

});
