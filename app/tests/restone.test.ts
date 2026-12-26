// Other stones for a design by name (core/restone.ts and "stones" of stone_art).
import test from 'node:test';
import assert from 'node:assert/strict';
import { artReport, putArt } from '../server/art.ts';
import { stonesUsed } from '../src/core/restone.ts';
import { readJob, writeJob, type InlayLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';

const IN = 25.4;
const floor = (): Job => { const job = newJob('t', 'T', 'in'); job.surfaces = [newSurface('floor', 'Hall', 'floor', 60 * IN, 48 * IN)]; job.layers = [newField('f', 'Field', 'floor', 'sand-matte-12x12', job.materials.find(m => m.type === 'grout')!.id)]; return job; };
const names = (job: Job, id: string) => stonesUsed(job, job.layers.find(l => l.id === id)!).map(u => u.stone);

test('a vine is laid with white flowers in one call, and only its flowers change', () => {
  const plain = putArt(floor(), { surface: 'floor', design: 'vine-blue-court' }, []), white = putArt(floor(), { surface: 'floor', design: 'vine-blue-court', stones: { shell: 'petal' } }, []);
  const [a, b] = [plain, white].map(x => names(x.job, x.layers[0])); assert.equal(a[0], 'bluestone'); assert.ok(a.includes('shell') && !b.includes('shell') && b.includes('petal')); assert.deepEqual(b.filter(n => n !== 'petal'), a.filter(n => n !== 'shell'));
  assert.match(white.said.join(' '), /Pearl marble, striped: now White marble, striped/); assert.match(artReport(white.job, white.layers[0]), /Cut from: bluestone \(Blue-gray marble, the ground\).*petal \(White marble, striped\).*“stones”/);
  assert.ok(!white.job.materials.some(m => m.id === 'stone-shell'), 'the stone nobody uses is not bought'); assert.deepEqual(readJob(writeJob(white.job)), white.job);
  const cut = (x: typeof plain) => layoutSurface(x.job, 'floor').layers.find(l => l.layer.id === x.layers[0])!.pieces.length; assert.equal(cut(white), cut(plain), 'the same pieces');
});
test('one that is there gets other stones in place, a border too, and a tile of the job can be one', () => {
  const start = putArt(floor(), { surface: 'floor', design: 'vine-blue-court', width: 36 * IN, height: 36 * IN }, []), id = start.layers[0], before = start.job.layers.find(l => l.id === id) as InlayLayer;
  const job = { ...start.job, materials: [...start.job.materials, { ...newMaterial('tile'), id: 'my-slate', name: 'My slate', color: '#30343a' }] }, next = putArt(job, { surface: 'floor', replace: id, stones: { ground: 'my-slate', 'Tan marble': 'silver' } }, []), after = next.job.layers.find(l => l.id === id) as InlayLayer;
  assert.deepEqual(next.layers, [id]); assert.deepEqual(after.design.parts, before.design.parts); assert.equal(after.stones.find(s => s.code === after.design.ground)?.material ?? stonesUsed(next.job, after)[0].material.id, 'my-slate'); assert.ok(names(next.job, id).includes('silver')); assert.deepEqual(readJob(writeJob(next.job)), next.job);
  const band = putArt(floor(), { surface: 'floor', as: 'border', design: 'vine-night', stones: { shell: 'snow' } }, []); assert.ok(names(band.job, band.layers[0]).includes('snow') && !names(band.job, band.layers[0]).includes('shell')); assert.equal(writeJob(readJob(writeJob(band.job))), writeJob(band.job));
});
test('what cannot be done says how, and stones that vanish into the ground are told', () => {
  const start = putArt(floor(), { surface: 'floor', design: 'vine-blue-court' }, []), id = start.layers[0], put = (a: object) => putArt(start.job, { surface: 'floor', ...a } as Parameters<typeof putArt>[1], []);
  assert.throws(() => put({ replace: id, stones: { gold: 'petal' } }), /Nothing in .* is cut from “gold”\. It uses bluestone/); assert.throws(() => put({ replace: id, stones: { shell: 'white' } }), /no stone called “white”\. .*petal \(White marble, striped\)/);
  assert.throws(() => put({ stones: { shell: 'petal' } }), new RegExp(`“replace”.*${id}`)); assert.throws(() => put({ replace: id, width: 100, stones: { shell: 'petal' } }), /only changes the stones.*“width”/); assert.throws(() => put({ replace: id, stones: {} }), /empty/);
  assert.match(put({ replace: id, stones: { shell: 'bluestone' } }).said.join(' '), /stone of its ground/); assert.match(put({ replace: id, stones: { shell: 'mist' } }).said.join(' '), /close in color to the ground/);
});
