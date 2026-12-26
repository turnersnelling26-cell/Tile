// Our own murals: drawn for the size they get, in few plain colors, with heads off the joints; laid as any other picture, on screen and by a program.
import test from 'node:test';
import assert from 'node:assert/strict';
import { putPrint, muralList } from '../server/prints.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { drawMural, MURALS } from '../src/core/muralArt.ts';
import { layMural, muralIn, outOfShape } from '../src/core/muralArtLay.ts';
import { decorated, layersOf, printFindings, readSvg } from '../src/core/prints.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { drawingOf } from '../src/make/printShop.ts';

const IN = 25.4;
/** A wall of 6 x 6 in tile. */
function wall(pattern: object = { type: 'grid' }, size: [number, number] = [6 * IN, 6 * IN]): Job {
  const job = newJob('trial', 'Trial', 'in'), tile = { ...newMaterial('tile'), id: 'six', name: 'White tile', size, color: '#f4f3ee' }, w = { ...job, surfaces: [newSurface('wall', 'Range wall', 'wall', 120 * IN, 60 * IN)], materials: [...job.materials, tile] };
  return { ...w, layers: [{ ...newField('field', 'Tile', 'wall', 'six', w.materials.find(m => m.type === 'grout')!.id), pattern, joint: IN / 8, edgeJoint: 0, origin: [0, 0] }] } as Job;
}
const near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);

test('every mural is drawn for wide and tall panels, the same each time, in a few plain colors that can be taken apart', () => {
  for (const m of MURALS) for (const [w, h] of [[36, 24], [48, 30], [30, 60], [60, 36], [60, 24]]) {
    const a = drawMural(m.id, w * IN, h * IN); assert.equal(a.svg, drawMural(m.id, w * IN, h * IN).svg); near(a.size[0] / a.size[1], w / h, 0.002);
    assert.ok(!/NaN|Infinity|undefined/.test(a.svg), `${m.id} ${w} x ${h}`); assert.ok(a.svg.length < 1.1e6, `${m.id}: ${a.svg.length}`); assert.ok(new Set(a.svg.match(/fill="#[0-9a-f]{6}"/g)).size <= 10, m.id);
    for (const { box: [x, y, u, v], name } of a.spots) assert.ok(x >= 0 && y >= 0 && x + u <= 1.0001 && y + v <= 1.0001, `${m.id}: ${name}`);
  }
  for (const m of MURALS) { assert.equal(m.ways.length, 2); for (const w of m.ways) { assert.deepEqual(Object.keys(w.colors).sort(), Object.keys(m.ways[0].colors).sort()); const { svg } = drawMural(m.id, ...m.best, w.id), read = readSvg(svg); assert.ok(read); assert.notEqual(typeof drawingOf({ id: 'a', name: 'A', ...read, source: '', spots: [] }), 'string', m.id); } }
  assert.throws(() => drawMural('sunset', 100, 100), /no mural/); assert.throws(() => drawMural('koi-pond', 100, 100, 'pink'), /color ways: jade, blue/);
});

test('a mural ends at whole tiles, is not stretched, and no joint runs through a head', () => {
  for (const id of ['koi-pond', 'wisteria', 'flower-jar']) for (const size of [[48, 30], [60, 36], [36, 48]]) {
    const { job, id: print } = layMural(wall(), ['field'], { id }, { size: [size[0] * IN, size[1] * IN] }), p = job.prints!.find(p => p.id === print)!, art = job.artworks![0], own = decorated(job, p, layersOf(job, p)[0]);
    assert.ok(own.every(o => o.piece.whole.every(([x, y]) => x > p.at[0] - 0.01 && x < p.at[0] + p.size[0] + 0.01 && y > p.at[1] - 0.01 && y < p.at[1] + p.size[1] + 0.01)), 'whole tiles only'); near(art.size[0] / art.size[1], p.size[0] / p.size[1], 0.002);
    if (id !== 'flower-jar' || size[0] > size[1]) assert.ok(art.spots.length > 0, `${id}: heads are marked`); assert.deepEqual(printFindings(job), [], `${id} ${size}`); assert.deepEqual(readJob(writeJob(job)).prints, job.prints);
  }
  // On small tile in brick pattern a head is cut wherever it lies, and that is no news.
  assert.deepEqual(printFindings(layMural(wall({ type: 'running-bond', offset: 0.5 }, [6 * IN, 3 * IN]), ['field'], { id: 'koi-pond' }).job), []);
});

test('a program names a mural, gives it other colors and another size, and it is drawn anew in its place', () => {
  assert.match(muralList(), /koi-pond\/blue/); let { job, id, said } = putPrint(wall(), { art: 'koi-pond', surfaces: ['wall'], width: 48 * IN, height: 30 * IN, method: 'glaze-paint' }); assert.match(said[0], /Koi pond is drawn for/);
  const first = job.prints![0]; assert.deepEqual(muralIn(job.artworks![0]), { id: 'koi-pond', way: 'jade' }); assert.equal(first.method, 'glaze-paint');
  ({ job, id } = putPrint(job, { change: id!, art: 'koi-pond/blue' })); assert.equal(job.artworks!.length, 1); assert.equal(muralIn(job.artworks![0])!.way, 'blue'); assert.equal(job.prints![0].id, first.id); assert.equal(job.prints![0].method, 'glaze-paint'); near(job.prints![0].at[0], first.at[0], 0.5); near(job.prints![0].size[0], first.size[0], 0.5);
  ({ job, id } = putPrint(job, { change: id!, height: 48 * IN })); const p = job.prints![0]; near(p.size[0], first.size[0], 0.5); assert.ok(p.size[1] > 45 * IN); assert.ok(!outOfShape(job, p), 'not stretched');
  ({ job } = putPrint(job, { change: id!, left: 0 })); assert.equal(job.prints![0].at[0], 0, 'moved as any picture'); assert.throws(() => putPrint(wall(), { art: 'sunset', surfaces: ['wall'] }), /hill-country/); assert.throws(() => putPrint(wall(), { art: 'koi-pond', surfaces: ['wall'], repeat: 'grid' }), /lies there once/);
});
