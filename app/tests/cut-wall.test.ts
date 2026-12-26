// A wall left out of a picture so that one can look in: its foot stands there cut off, and the curb that met it is solid. Against sizes worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Mesh, type Scene } from 'three';
import { area, intersect, poly, rect } from '../src/core/geometry.ts';
import { readFileSync } from 'node:fs';

import { readJob, type Job } from '../src/core/job.ts';
import { meetings } from '../src/core/sides.ts';
import { newJob, newSurface } from '../src/core/starter.ts';
import { bodyUnder, footOf } from '../src/view/cut.ts';
import { buildScene, closedIn, openTowards } from '../src/view/scene.ts';

const near = (a: number, b: number, by = 1, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a}, not ${b}`);
const marble = (): Job => readJob(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8'));
/** Millimetres of the room: x right, y away, z up. */
const box = (scene: Scene, name: string) => { const o = scene.getObjectByName(name); assert.ok(o instanceof Mesh, name); const { min, max } = new Box3().setFromObject(o, true); return { x0: min.x * 1000, x1: max.x * 1000, y0: -max.z * 1000, y1: -min.z * 1000, z0: min.y * 1000, z1: max.y * 1000 }; };
const shown = (scene: Scene, re: RegExp) => scene.children.filter(o => o.visible && re.test(o.name)).map(o => o.name);

test('marble bathroom: the wall between shower and vanity is seen as its cut foot, as thick as the strip the floor leaves', () => {
  const job = marble(), { scene, dispose } = buildScene(job), foot = box(scene, 'cut:shower-right-wall/foot');
  assert.deepEqual(shown(scene, /^cut:/), [], 'nothing of it before a wall is left out');
  // The wall stands at x = 1524; the floor of the room begins 4 1/2 in further on, at 1638.3. It reaches from the back wall to the end of its tile, 1028.7 mm.
  near(foot.x0, 1524); near(foot.x1, 1638.3); near(foot.y1, 0); near(foot.y0, -1028.7);
  // Its tile begins at 18.2 mm over the floor of the room, and 40 mm of it stand.
  near(foot.z1, 58.2); assert.ok(foot.z0 < 0);
  // Looked at from the vanity, that wall alone goes, and its foot and tile show. From in front of the shower all is there.
  openTowards(scene, job, { x: 3000, y: -2000, z: 1700 });
  assert.deepEqual(shown(scene, /^shower-right-wall\//), []); assert.deepEqual(shown(scene, /^cut:/), ['cut:shower-right-wall/foot', 'cut:shower-right-wall/tile']);
  assert.ok(closedIn(scene), 'a wall left out inside the room opens nothing');
  openTowards(scene, job, { x: 700, y: -2000, z: 1700 }); assert.deepEqual(shown(scene, /^cut:/), []); assert.ok(shown(scene, /^shower-right-wall\//).length > 2);
  // Tile is not left standing behind the curb, where the wall has none: 12.7 to 127 mm from the end, as its outline has it.
  const own = box(scene, 'cut:shower-right-wall/tile'); near(own.y1, 0, 3); near(own.y0, -914.4, 3);
  dispose();
});

test('the end of a curb is solid down to the floor, and keeps behind its tile', () => {
  const job = marble(), top = job.surfaces.find(s => s.id === 'shower-curb-top')!, { scene, dispose } = buildScene(job), core = box(scene, 'shower-curb-top/core');
  // The bare curb: 1524 long, 4 1/2 in deep, its lower edge 148.9 mm up. 0.3 mm more all round covers the ends of its boards.
  near(bodyUnder(top, meetings(job))!, 148.9, 0.1); near(core.x0, 0); near(core.x1, 1524); near(core.y0, -1028.7); near(core.y1, -914.4); near(core.z0, 0, 3); near(core.z1, 151.2, 2);
  dispose();
  // The sill of a niche has nothing solid under it, nor has a wall or floor.
  for (const s of job.surfaces) if (s !== top) assert.equal(bodyUnder(s, meetings(job)), null, s.id);
});

test('the foot of a wall leaves its doorway open, and there is none under tile over a counter out of a room', () => {
  const job = newJob('t', 'T', 'mm'), wall = { ...newSurface('w', 'W', 'wall', 3000, 2400), place: { x: 0, y: 0, z: 0, turnDeg: 0, tiltDeg: 90 } }, door = rect(1000, 0, 800, 2000); job.surfaces = [wall];
  const { shapes, from, to } = footOf(job, wall, [poly(wall.outline)], [], [door], false, 120)!;
  assert.equal(shapes.length, 2); near(area(shapes), (1000 + 1200) * 120, 5); near(area(intersect(shapes, [poly(rect(1001, -500, 798, 1000))])), 0); assert.deepEqual([from, to], [0, 50]);
  const high = { ...wall, place: { ...wall.place, z: 915 } }; assert.equal(footOf(job, high, [], [], [], false, 120), null); assert.equal(footOf(job, high, [], [], [], true, 120)!.to, 50);
  // A floor on the other side, 150 mm behind: the foot is as thick as that.
  job.surfaces = [wall, { ...newSurface('f', 'F', 'floor', 3000, 1000), place: { x: 0, y: 150, z: 0, turnDeg: 0, tiltDeg: 0 } }]; near(area(footOf(job, wall, [], [], [], false, 120)!.shapes), 3000 * 150, 5);
});
